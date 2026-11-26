import { useId, useState } from "react";
import type { ComponentProps } from "react";
import { useIntl } from "@/app/locale";
import { calculateAmount } from "./amount-expression";

type Props = Omit<ComponentProps<"input">, "value" | "onChange" | "type"> & {
  value: string;
  decimals?: number;
  onValueChange: (value: string) => void;
};

export function AmountInput({ value, decimals, onValueChange, onKeyDown, ...props }: Props) {
  const { t } = useIntl();
  const hintId = useId();
  const [failure, setFailure] = useState<{ input: string; message: string }>();
  const error = failure?.input === value ? failure.message : "";
  const expression = /[+×÷*/-]/.test(value);
  const result = expression ? calculateAmount(value, decimals) : undefined;
  return <div className="min-w-0">
    <input {...props} type="text" inputMode="none" value={value} aria-label={props["aria-label"] ?? t("amount")}
      aria-describedby={hintId} aria-invalid={!!error || undefined}
      onChange={(event) => { setFailure(undefined); onValueChange(event.target.value); }}
      onKeyDown={(event) => {
        if (event.key === "=" || (event.key === "Enter" && expression)) {
          event.preventDefault();
          const calculation = calculateAmount(value, decimals);
          if (calculation.error) setFailure({ input: value, message: t(calculation.error) });
          else { setFailure(undefined); onValueChange(calculation.value); }
        }
        onKeyDown?.(event);
      }} />
    <div id={hintId} className="text-xs tabular-nums">
      {error ? <p role="alert" className="text-danger">{error}</p>
        : result?.value !== undefined && <output className="block break-all text-soft">= {result.value}</output>}
    </div>
  </div>;
}
