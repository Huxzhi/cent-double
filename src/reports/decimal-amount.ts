export interface Decimal {
  units: bigint;
  scale: number;
}

export const zeroAmount: Decimal = { units: 0n, scale: 0 };

export function decimalAmount(amount: string, negative = false): Decimal {
  const [whole, fraction = ""] = amount.split(".");
  const units = BigInt(whole + fraction);
  return { units: negative ? -units : units, scale: fraction.length };
}

const atScale = ({ units, scale }: Decimal, target: number) => units * 10n ** BigInt(target - scale);

export function addAmounts(a: Decimal, b: Decimal): Decimal {
  const scale = Math.max(a.scale, b.scale);
  return { units: atScale(a, scale) + atScale(b, scale), scale };
}

export function compareAmounts(a: Decimal, b: Decimal) {
  const scale = Math.max(a.scale, b.scale);
  const difference = atScale(a, scale) - atScale(b, scale);
  return difference < 0n ? -1 : difference > 0n ? 1 : 0;
}

export function amountRatio(part: Decimal, total: Decimal) {
  if (!total.units) return 0;
  const scale = Math.max(part.scale, total.scale);
  return Number(atScale(part, scale) * 1_000_000n / atScale(total, scale)) / 1_000_000;
}

export function formatDecimal({ units, scale }: Decimal, formatter: Intl.NumberFormat) {
  const divisor = 10n ** BigInt(scale);
  const absolute = units < 0n ? -units : units;
  const whole = formatter.format(absolute / divisor);
  const fraction = String(absolute % divisor).padStart(scale, "0").replace(/0+$/, "");
  return (units < 0n ? "−" : "") + whole + (fraction ? `.${fraction}` : "");
}
