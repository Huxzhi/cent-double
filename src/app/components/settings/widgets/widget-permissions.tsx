import { useIntl } from "@/app/locale";
import { usePreference } from "@/app/store/preference";
import type { LedgerWidget } from "@/app/store/widget";
import { approvedWidgetGrants, widgetScriptGrantKey } from "@/app/store/widget-script";
import type { WidgetApprovalGrant, WidgetScriptHeader } from "@/app/store/widget-script";

const grantLabels = {
  "write:transactions": "widgetPermissionWrite",
  network: "widgetPermissionNetwork",
} as const satisfies Record<WidgetApprovalGrant, Parameters<ReturnType<typeof useIntl>["t"]>[0]>;

export function WidgetPermissions({ book, widget, header }: {
  book: string;
  widget: LedgerWidget;
  header: WidgetScriptHeader;
}) {
  const { t } = useIntl();
  const grantKey = widgetScriptGrantKey(book, widget.key);
  const approval = usePreference((state) => state.widgetScriptGrants[grantKey]);
  const setGrant = usePreference((state) => state.setWidgetScriptGrant);
  const granted = approvedWidgetGrants(approval, widget.script, header.grants);

  return (
    <details className="border-t border-line px-3">
      <summary className="min-h-11 cursor-pointer py-3 text-sm">
        <span className="font-medium">{t("widgetPermissions")}</span>
        <span className="ms-2 text-soft">{granted.length}/{header.grants.length}</span>
      </summary>
      <fieldset className="min-w-0 pb-2">
        <legend className="sr-only">{widget.title} · {t("widgetPermissions")}</legend>
        <p className="caption">{t("widgetPermissionsLocal")}</p>
        {header.grants.map((grant) => (
          <label className="flex min-h-11 cursor-pointer items-start gap-3 py-3 text-sm" key={grant}>
            <input
              type="checkbox"
              className="mt-0.5 size-4 shrink-0 accent-current"
              checked={granted.includes(grant)}
              onChange={(event) => setGrant(book, widget.key, widget.script, grant, event.target.checked)}
            />
            <span className="min-w-0">
              {t(grantLabels[grant])}
              {grant === "network" && header.origins.map((origin) => (
                <span className="block text-xs text-soft wrap-anywhere" key={origin}>{origin}</span>
              ))}
            </span>
          </label>
        ))}
      </fieldset>
    </details>
  );
}
