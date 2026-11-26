import type { RefObject } from "react";
import { useState } from "react";
import { Delete } from "lucide-react";
import { useIntl } from "@/app/locale";
import { calculateAmount, editAmountExpression } from "./amount-expression";

const keys = ["1", "2", "3", "+", "4", "5", "6", "-", "7", "8", "9", "×", ".", "0", "backspace", "÷", "="] as const;

interface Props {
  value: string;
  onChange: (value: string) => void;
  inputRef?: RefObject<HTMLInputElement | null>;
  maxFractionDigits?: number;
  disabled?: boolean;
}

export function NumericKeypad({ value, onChange, inputRef, maxFractionDigits, disabled }: Props) {
  const { t } = useIntl();
  const [failure, setFailure] = useState<{ input: string; message: string }>();
  const error = failure?.input === value ? failure.message : "";

  function press(key: (typeof keys)[number]) {
    const input = inputRef?.current;
    const selectionStart = input?.selectionStart;
    const start = selectionStart ?? value.length;
    const end = input?.selectionEnd ?? start;
    setFailure(undefined);
    if (key === "=") {
      const result = calculateAmount(value, maxFractionDigits);
      if (result.error) setFailure({ input: value, message: t(result.error) });
      else {
        if (input) { input.value = result.value; input.setSelectionRange(result.value.length, result.value.length); }
        onChange(result.value);
      }
      return;
    }
    const edited = editAmountExpression(value, key, start, end, maxFractionDigits);
    if (!edited) return;

    if (input && selectionStart != null) {
      input.value = edited.value;
      input.setSelectionRange(edited.caret, edited.caret);
    }
    onChange(edited.value);
  }

  return (
    <div role="group" aria-label={t("numericKeypad")} className="grid grid-cols-4 gap-2">
      {error && <p role="alert" className="col-span-4 text-sm text-danger">{error}</p>}
      {keys.map((key) => (
        <button
          key={key}
          type="button"
          className={`button text-lg tabular-nums ${key === "=" ? "button-primary col-span-4" : /[+×÷-]/.test(key) ? "bg-selection text-accent" : "bg-inset hover:bg-selection"}`}
          aria-label={key === "backspace" ? t("backspace") : key === "." ? t("decimalPoint")
            : key === "+" ? t("add") : key === "-" ? t("subtract") : key === "×" ? t("multiply") : key === "÷" ? t("divide") : key === "=" ? t("calculate") : key}
          disabled={disabled || (key === "." && maxFractionDigits === 0) || (key === "backspace" && value === "")}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => press(key)}
        >
          {key === "backspace" ? <Delete size={20} aria-hidden="true" /> : key}
        </button>
      ))}
    </div>
  );
}
