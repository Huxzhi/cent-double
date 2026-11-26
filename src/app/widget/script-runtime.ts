import { z } from "zod";
import { transactionActionSchema } from "../../domain/transaction-action";
import type { TransactionAction } from "@/domain/transaction-action";
import { widgetChartOutputSchema, widgetControlsSchema, widgetTableSchema, widgetTitleSchema, widgetViewsSchema } from "../store/widget-output";
import type { ChartTable, WidgetChartOutput, WidgetControl, WidgetView, WidgetViews } from "../store/widget-output";
import type { WidgetScriptHeader } from "@/app/store/widget-script";
import frameDocument from "./script-frame.html?raw";
import workerSource from "./script-worker.js?raw";

const scriptViewsSchema = widgetViewsSchema.nullable();

export type ScriptRunResult = {
  chart?: WidgetChartOutput;
  table?: ChartTable;
  controls?: WidgetControl[];
  title?: string | null;
  views?: WidgetViews | null;
  hasMarkup?: boolean;
  write?: TransactionAction;
  error?: string;
};

export function runWidgetScript(container: HTMLElement, request: {
  title: string;
  script: string;
  header: WidgetScriptHeader;
  scope: object;
  selection: Readonly<Record<string, string>>;
  readReport: (query: unknown) => unknown;
  view: WidgetView;
  mode: "render" | "write";
  newTransactionId?: string;
}, onResult: (result: ScriptRunResult) => void) {
  const { title, script, header, mode } = request;
  const canWrite = mode === "write" && header.grants.includes("write:transactions");
  const canFetch = header.grants.includes("network");
  const frame = document.createElement("iframe");
  frame.title = title;
  frame.setAttribute("sandbox", "allow-scripts");
  frame.className = "block w-full min-w-0 border-0";
  frame.style.height = "0px";
  const channel = new MessageChannel();
  const abort = new AbortController();
  let completed = false;
  let requests = 0;
  let reports = 0;
  const deadline = window.setTimeout(() => {
    dispose();
    onResult({ error: "timeout" });
  }, canFetch ? 12_000 : 4500);

  function dispose() {
    completed = true;
    window.clearTimeout(deadline);
    abort.abort();
    channel.port1.close();
    frame.remove();
  }

  channel.port1.onmessage = ({ data }) => {
    if (data?.type === "height") {
      if (Number.isFinite(data.height)) frame.style.height = `${Math.min(1200, Math.max(0, data.height))}px`;
      return;
    }
    if (completed) return;
    if (data?.type === "report") {
      const { id, query } = data;
      if (!Number.isSafeInteger(id)) return;
      try {
        if (reports++ >= 8) throw new Error("Widget report request limit exceeded.");
        channel.port1.postMessage({ type: "report-result", id, response: request.readReport(query) });
      } catch (error) {
        channel.port1.postMessage({ type: "report-result", id, error: String(error).slice(0, 500) });
      }
      return;
    }
    if (data?.type === "fetch") {
      const { id, url, options } = data;
      if (!Number.isSafeInteger(id)) return;
      if (!canFetch || requests++ >= 8) {
        channel.port1.postMessage({ type: "fetch-result", id, error: "Widget network request not allowed." });
        return;
      }
      void fetchWidgetData({ url, options }, header.origins, location.origin, abort.signal).then(
        (response) => { if (!completed) channel.port1.postMessage({ type: "fetch-result", id, response }); },
        (error: unknown) => { if (!completed) channel.port1.postMessage({ type: "fetch-result", id, error: String(error).slice(0, 500) }); },
      );
      return;
    }

    completed = true;
    window.clearTimeout(deadline);
    abort.abort();
    if (data?.type === "result") {
      const chart = widgetChartOutputSchema.safeParse(data.chart).data;
      const table = widgetTableSchema.safeParse(data.table).data;
      const controls = widgetControlsSchema.safeParse(data.controls).data;
      const title = widgetTitleSchema.safeParse(data.title).data;
      const views = scriptViewsSchema.safeParse(data.views).data;
      const write = canWrite ? transactionActionSchema.safeParse(data.write).data : undefined;
      if ((data.chart !== undefined && !chart) || (data.table !== undefined && !table) ||
        (data.title !== undefined && title === undefined) || (data.views !== undefined && views === undefined) ||
        !controls || (data.write !== undefined && !write)) {
        onResult({ error: "output" });
      } else {
        onResult({ chart, table, controls, write, title, views, hasMarkup: data.hasMarkup === true });
      }
    } else {
      onResult({ error: data?.type === "timeout" ? "timeout" : String(data?.message || "output").slice(0, 500) });
    }
  };
  frame.addEventListener("load", () => {
    frame.contentWindow?.postMessage({
      type: "run", script, workerSource,
      scope: { ...request.scope, widgetTitle: title, mode, view: request.view, network: canFetch, version: header.version, newTransactionId: request.newTransactionId,
        selection: request.selection },
    }, "*", [channel.port2]);
  }, { once: true });
  frame.srcdoc = frameDocument;
  container.append(frame);
  return dispose;
}

const networkRequest = z.strictObject({
  url: z.string().max(2048),
  options: z.strictObject({
    method: z.enum(["GET", "POST"]).optional(),
    headers: z.record(z.string().max(80), z.string().max(1024)).optional(),
    body: z.string().max(65_536).optional(),
  }).optional(),
});

export async function fetchWidgetData(input: unknown, origins: readonly string[], appOrigin: string, signal: AbortSignal) {
  const { url: address, options } = networkRequest.parse(input);
  const url = new URL(address);
  if ((url.protocol !== "http:" && url.protocol !== "https:") || !origins.includes(url.origin) ||
    url.origin === appOrigin || url.username || url.password) {
    throw new Error("Network destination is outside the approved @connect origins.");
  }
  const response = await fetch(url, {
    ...options, mode: "cors", credentials: "omit", redirect: "error", referrerPolicy: "no-referrer", signal,
  });
  const reader = response.body?.getReader();
  const decoder = new TextDecoder();
  let body = "";
  let size = 0;
  if (reader) {
    try {
      for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
        size += chunk.value.byteLength;
        if (size > 262_144) {
          await reader.cancel();
          throw new Error("Widget network response is too large.");
        }
        body += decoder.decode(chunk.value, { stream: true });
      }
      body += decoder.decode();
    } finally {
      reader.releaseLock();
    }
  }
  return { ok: response.ok, status: response.status, body };
}
