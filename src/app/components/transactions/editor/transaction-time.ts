export function currentTransactionTime(now = new Date()) {
  const offset = -now.getTimezoneOffset();
  const part = (n: number) => String(n).padStart(2, "0");
  const wall = new Date(now.getTime() + offset * 60_000).toISOString().slice(0, 19);
  return `${wall}${offset < 0 ? "-" : "+"}${part(Math.floor(Math.abs(offset) / 60))}:${part(Math.abs(offset) % 60)}`;
}

export function transactionTimeOffset(time: string) {
  return time.match(/(Z|[+-]\d{2}:\d{2})$/)?.[0] ?? currentTransactionTime().slice(-6);
}

export function transactionTimeInput(time: string) {
  return time.replace(/(Z|[+-]\d{2}:\d{2})$/, "");
}

export function transactionTimeFromInput(wall: string, offset: string) {
  if (!wall) return "";
  return `${wall.length === 16 ? `${wall}:00` : wall}${offset}`;
}

export function quickTransactionTimeLabel(time: string, locale: string, now = new Date()) {
  const date = new Date(`${transactionTimeInput(time)}Z`);
  if (!Number.isFinite(date.getTime())) return "";
  const today = time.slice(0, 10) === currentTransactionTime(now).slice(0, 10);
  return new Intl.DateTimeFormat(locale, {
    timeZone: "UTC",
    ...(today ? { hour: "2-digit", minute: "2-digit", hourCycle: "h23" } as const
      : { year: "numeric", month: "2-digit", day: "2-digit" } as const),
  }).format(date);
}
