import type { ButtonHTMLAttributes } from "react";

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  selected?: boolean;
}

export function ChoiceChip({ selected, className = "", children, ...props }: Props) {
  return (
    <button {...props} type="button" aria-pressed={selected}
      className={`inline-flex min-h-11 min-w-0 max-w-full items-center gap-2 rounded-xl border px-3 py-2 text-left text-sm font-medium
        disabled:cursor-not-allowed disabled:opacity-50 ${selected
          ? "border-accent bg-accent text-on-accent"
          : "border-line bg-inset text-ink hover:border-control-line"} ${className}`}>
      {children}
    </button>
  );
}
