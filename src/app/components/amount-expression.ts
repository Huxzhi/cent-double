export type AmountCalculation = { value: string; error?: never } | {
  error: "amountExpressionInvalid" | "amountDivisionByZero" | "amountNegative";
  value?: never;
};

type Fraction = { numerator: bigint; denominator: bigint };

// Keep intermediate values exact; round only the final result to the currency's precision.
export function calculateAmount(expression: string, decimals = 2): AmountCalculation {
  const source = expression.trim().replaceAll("×", "*").replaceAll("÷", "/").replace(/\s*([+*/-])\s*/g, "$1");
  if (!source || source.length > 200 || !/^[\d.+*/-]+$/.test(source)) return { error: "amountExpressionInvalid" };
  let index = 0;
  let zeroDivision = false;
  function number(): Fraction {
    const token = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)/.exec(source.slice(index))?.[0];
    if (!token) throw new Error("Incomplete amount expression");
    index += token.length;
    const [whole, fraction = ""] = token.replace(/^[+-]/, "").split(".");
    return { numerator: BigInt((whole || "0") + fraction) * (token.startsWith("-") ? -1n : 1n), denominator: 10n ** BigInt(fraction.length) };
  }
  function product(): Fraction {
    let left = number();
    while (source[index] === "*" || source[index] === "/") {
      const operator = source[index++];
      const right = number();
      if (operator === "/" && right.numerator === 0n) { zeroDivision = true; throw new Error("Division by zero"); }
      left = operator === "*"
        ? { numerator: left.numerator * right.numerator, denominator: left.denominator * right.denominator }
        : { numerator: left.numerator * right.denominator, denominator: left.denominator * right.numerator };
      if (left.denominator < 0n) left = { numerator: -left.numerator, denominator: -left.denominator };
    }
    return left;
  }
  try {
    let result = product();
    while (source[index] === "+" || source[index] === "-") {
      const operator = source[index++];
      const right = product();
      result = {
        numerator: result.numerator * right.denominator + (operator === "+" ? 1n : -1n) * right.numerator * result.denominator,
        denominator: result.denominator * right.denominator,
      };
    }
    if (index !== source.length) return { error: "amountExpressionInvalid" };
    if (result.numerator < 0n) return { error: "amountNegative" };
    const scale = 10n ** BigInt(decimals);
    const scaled = result.numerator * scale;
    const rounded = scaled / result.denominator + (scaled % result.denominator * 2n >= result.denominator ? 1n : 0n);
    const digits = rounded.toString().padStart(decimals + 1, "0");
    const value = decimals ? `${digits.slice(0, -decimals)}.${digits.slice(-decimals)}`.replace(/\.?0+$/, "") : digits;
    return { value };
  } catch {
    return { error: zeroDivision ? "amountDivisionByZero" : "amountExpressionInvalid" };
  }
}

export function editAmountExpression(value: string, key: string, start = value.length, end = start, decimals?: number) {
  if (key === "." && decimals === 0) return;
  if (/^[+×÷]$/.test(key) && start === 0) return;
  if (key === "backspace" && start === end) start = Math.max(0, start - 1);
  let text = key === "backspace" ? "" : key;
  if (/^[+×÷-]$/.test(key) && start === end && /[+×÷*/-]$/.test(value.slice(0, start))
    && !(key === "-" && /[×÷*/]$/.test(value.slice(0, start)))) start--;
  if (key === "." && (start === 0 || /[+×÷*/-]$/.test(value.slice(0, start)))) text = "0.";
  const next = value.slice(0, start) + text + value.slice(end);
  if (key !== "backspace" && (next.length > 200 || !/^-?\d*(?:\.\d*)?(?:[+×÷*/-]-?\d*(?:\.\d*)?)*$/.test(next)
    || (decimals !== undefined && next.split(/[+×÷*/-]/).some((part) => (part.split(".")[1]?.length ?? 0) > decimals)))) return;
  return { value: next, caret: start + text.length };
}
