// ==UserScript==
// @version 1.3
// ==/UserScript==

const labels = ctx.locale === "en"
  ? { expense: "Expense", income: "Income", empty: "No income or expenses" }
  : { expense: "支出", income: "收入", empty: "暂无收支" };

ctx.views(null);
const rows = await ctx.report({ type: "accountTotals" });
const number = new Intl.NumberFormat(ctx.locale);

function formatAmount({ units, scale }) {
  const base = 10n ** BigInt(scale);
  const absolute = units < 0n ? -units : units;
  const fraction = String(absolute % base).padStart(scale, "0").replace(/0+$/, "");
  return (units < 0n ? "−" : "") + number.format(absolute / base) + (fraction ? `.${fraction}` : "");
}

function expenseShare(expense, income) {
  const scale = Math.max(expense.scale, income.scale);
  const positiveUnits = (amount) => amount.units > 0n ? amount.units * 10n ** BigInt(scale - amount.scale) : 0n;
  const outgoing = positiveUnits(expense);
  const total = outgoing + positiveUnits(income);
  return total ? Number(outgoing * 10_000n / total) / 100 : null;
}

if (!rows.length) {
  ctx.render(`<p>${labels.empty}</p>`, "p { margin: 0; text-align: center; }");
  return;
}

ctx.render(`
  <ul aria-label="${ctx.escape(ctx.widgetTitle)}" role="list">
    ${rows.map(({ currency, expense, income }) => {
      const share = expenseShare(expense, income);
      return `<li${share === null ? "" : ` style="--expense-share: ${share}%"`}>
        <strong class="expense"><span class="sr-only">${labels.expense} </span>${ctx.escape(formatAmount(expense))}</strong>
        <span class="currency">${ctx.escape(currency)}</span>
        <strong class="income"><span class="sr-only">${labels.income} </span>${ctx.escape(formatAmount(income))}</strong>
      </li>`;
    }).join("")}
  </ul>`, `
  ul {
    --expense: light-dark(#a33438, #ffadae);
    --income: light-dark(#196247, #9be9c8);
    display: grid;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    position: relative;
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, auto) minmax(0, 1fr);
    align-items: center;
    gap: 6px;
    padding: 5px 10px;
    border-radius: 6px;
    background: color-mix(in srgb, CanvasText 8%, Canvas);
    line-height: 1.25;
  }
  li[style] {
    --expense-fill: color-mix(in srgb, var(--expense) 17%, Canvas);
    --income-fill: color-mix(in srgb, var(--income) 17%, Canvas);
    background: linear-gradient(to right, var(--expense-fill) var(--expense-share), var(--income-fill) var(--expense-share));
  }
  strong { font-variant-numeric: tabular-nums; }
  .expense { color: var(--expense); }
  .income { color: var(--income); text-align: right; }
  .currency { max-width: 8ch; color: CanvasText; font-size: .75rem; font-weight: 600; text-align: center; }
  .sr-only { position: absolute; width: 1px; height: 1px; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
`);
