import { useEffect, useState } from "react";
import type { LucideIcon } from "lucide-react";

export const lucideIconIds = __LUCIDE_ICON_IDS__;
const knownIds = new Set(lucideIconIds);

type Catalog = ReadonlyMap<string, LucideIcon>;
let cached: Catalog | undefined;
let loading: Promise<Catalog> | undefined;

function loadCatalog() {
  // Use the canonical icon entry so importing the catalog keeps the main bundle small.
  loading ??= import("lucide-react/dist/esm/icons/index.js").then((icons) => {
    const components = icons as unknown as Readonly<Record<string, LucideIcon | undefined>>;
    const catalog = new Map<string, LucideIcon>();
    for (const id of lucideIconIds) {
      const exportName = id.split("-").map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join("");
      const Icon = components[exportName];
      if (Icon) catalog.set(id, Icon);
    }
    cached = catalog;
    return catalog;
  }).catch((error: unknown) => {
    loading = undefined;
    throw error;
  });
  return loading;
}

export function isLucideIconId(id: string | undefined) {
  return id !== undefined && knownIds.has(id);
}

export function useLucideCatalog(enabled: boolean) {
  const [catalog, setCatalog] = useState(cached);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!enabled || catalog) return;
    let active = true;
    setFailed(false);
    void loadCatalog().then(
      (icons) => { if (active) setCatalog(icons); },
      () => { if (active) setFailed(true); },
    );
    return () => { active = false; };
  }, [enabled, catalog]);

  return { catalog, failed };
}
