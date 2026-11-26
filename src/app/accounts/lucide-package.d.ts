declare const __LUCIDE_ICON_IDS__: readonly string[];

declare module "lucide-react/dist/esm/icons/index.js" {
  const icons: Readonly<Record<string, import("lucide-react").LucideIcon>>;
  export = icons;
}
