const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

self.addEventListener("message", async ({ data: { script, scope } }) => {
  const output = { html: "", css: "", controls: [] };
  const requests = new Map();
  let nextRequestId = 0;
  self.addEventListener("message", ({ data }) => {
    if (data?.type !== "fetch-result" && data?.type !== "report-result") return;
    const request = requests.get(data.id);
    if (!request) return;
    requests.delete(data.id);
    if (data.error) request.reject(new Error(data.error));
    else request.resolve(data.response);
  });
  function request(type, payload) {
    const id = ++nextRequestId;
    return new Promise((resolve, reject) => {
      self.postMessage({ type, id, ...payload });
      requests.set(id, { resolve, reject });
    });
  }
  const ctx = Object.freeze({
    locale: scope.locale,
    widgetTitle: scope.widgetTitle,
    version: scope.version,
    mode: scope.mode,
    view: scope.view,
    newTransactionId: scope.newTransactionId,
    transactions: scope.transactions,
    accounts: scope.accounts,
    tags: scope.tags,
    async fetch(url, options) {
      if (!scope.network) throw new Error("Permission required: network");
      const { ok, status, body } = await request("fetch", { url, options });
      return { ok, status, text: async () => body, json: async () => JSON.parse(body) };
    },
    report(query) {
      return request("report", { query });
    },
    writeTransaction(change) {
      if (scope.mode !== "write" || !scope.newTransactionId) throw new Error("Start a write run to change a transaction.");
      if (Object.hasOwn(output, "write")) throw new Error("A write run accepts one transaction change.");
      output.write = change;
    },
    escape(value) {
      return String(value).replace(/[&<>"']/g, (character) => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
      })[character]);
    },
    render(html, css = "") {
      if (typeof html !== "string" || typeof css !== "string") throw new Error("ctx.render expects HTML and optional CSS strings.");
      if (html.length > 32_768 || css.length > 8_192) throw new Error("Widget markup is too large.");
      output.html = html;
      output.css = css;
    },
    chart(option, presentation = {}) {
      output.chart = { ...presentation, option };
    },
    table(table) {
      output.table = table;
    },
    title(text) {
      output.title = text;
    },
    views(views) {
      output.views = views;
    },
    select({ key, label, options, initial, display = "select" }) {
      if (!Array.isArray(options) || !options.length) throw new Error("A select control needs at least one option.");
      const saved = scope.selection && Object.hasOwn(scope.selection, key) ? scope.selection[key] : initial;
      const value = options.some((option) => option.value === saved) ? saved : options[0].value;
      output.controls.push({ key, label, display, value, options });
      return value;
    },
  });

  try {
    await new AsyncFunction("ctx", '"use strict";\n' + script)(ctx);
    self.postMessage({ type: "result", ...output });
  } catch (error) {
    self.postMessage({ type: "error", message: String(error).slice(0, 500) });
  }
}, { once: true });
