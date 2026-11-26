const approvalGrants = ["write:transactions", "network"] as const;
const grants = ["read:transactions", "read:accounts", "read:tags", ...approvalGrants] as const;
type WidgetGrant = (typeof grants)[number];
export type WidgetApprovalGrant = (typeof approvalGrants)[number];

const start = "// ==UserScript==";
const end = "// ==/UserScript==";
export const widgetScriptVersion = "1.0";
export const widgetScriptLimit = 16_384;

export interface WidgetScriptHeader {
  version: string;
  grants: readonly WidgetApprovalGrant[];
  origins: readonly string[];
}

export type WidgetScriptApproval = {
  script: string;
  grants: readonly WidgetApprovalGrant[];
};

export function widgetScriptGrantKey(book: string, widgetKey: string) {
  return JSON.stringify([book, widgetKey]);
}

export function approvedWidgetGrants(approval: WidgetScriptApproval | undefined, script: string, requested: readonly WidgetApprovalGrant[]) {
  return approval?.script === script && Array.isArray(approval.grants)
    ? requested.filter((grant) => approval.grants.includes(grant))
    : [];
}

function connectOrigin(text: string) {
  try {
    const url = new URL(text);
    if ((url.protocol === "https:" || url.protocol === "http:") && url.pathname === "/" &&
      !url.search && !url.hash && !url.username && !url.password) return url.origin;
  } catch { /* Each destination must be an explicit HTTP origin. */ }
}

export function readWidgetScript(script: string): WidgetScriptHeader | undefined {
  const [first, ...lines] = script.split(/\r?\n/);
  if (first.trim() !== start) return;

  const closing = lines.findIndex((line) => line.trim() === end);
  if (closing < 0) return;
  let version: string | undefined;
  const permissions: WidgetGrant[] = [];
  const origins: string[] = [];
  let none = false;
  for (const line of lines.slice(0, closing)) {
    const text = line.trim();
    if (!text || text === "//") continue;
    const field = /^\/\/\s*@(\S+)\s+(.+)$/.exec(text);
    if (!field) return;
    const [, name, value] = field;
    switch (name) {
      case "version":
        if (version || !/^\d+(?:\.\d+){1,3}$/.test(value)) return;
        version = value;
        break;
      case "grant": {
        if (none) return;
        if (value === "none" && !permissions.length) {
          none = true;
          break;
        }
        const permission = grants.find((item) => item === value);
        if (!permission || permissions.includes(permission)) return;
        permissions.push(permission);
        break;
      }
      case "connect": {
        const origin = connectOrigin(value);
        if (!origin || origins.includes(origin)) return;
        origins.push(origin);
        break;
      }
      case "name":
      case "description":
        break;
      default:
        return;
    }
  }
  if (!version || permissions.includes("network") !== (origins.length > 0)) return;
  return { version, grants: approvalGrants.filter((grant) => permissions.includes(grant)), origins };
}

export function widgetScriptSource(body: string, permissions: readonly WidgetGrant[]) {
  const header = permissions.length ? permissions.map((permission) => `// @grant ${permission}`) : ["// @grant none"];
  return [start, `// @version ${widgetScriptVersion}`, ...header, end, "", body].join("\n");
}
