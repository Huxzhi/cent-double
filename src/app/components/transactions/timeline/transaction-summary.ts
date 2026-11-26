import type { EntryAccount } from "@/domain/account";
import type { Posting } from "@/domain/posting";
import type { TransactionProjection } from "@/domain/transaction-projection";

type Tone = "outgoing" | "incoming" | "neutral";
type Accounts = ReadonlyMap<string, EntryAccount>;

interface AmountGroup {
  postings: readonly Posting[];
  tone: Tone;
}

function categoryAmounts(side: readonly Posting[], category: readonly Posting[]) {
  const categorized = new Set(category.map(({ currency }) => currency));
  return [...category, ...side.filter(({ currency }) => !categorized.has(currency))];
}

export function summarizeTransaction(row: TransactionProjection, accounts: Accounts) {
  const debits = row.postings.filter(({ side }) => side === "debit");
  const credits = row.postings.filter(({ side }) => side === "credit");
  const matching = (postings: readonly Posting[], ...types: EntryAccount["type"][]) =>
    postings.filter(({ accountKey }) => {
      const type = accounts.get(accountKey)?.type;
      return type && types.includes(type);
    });
  const funding = (postings: readonly Posting[]) => {
    const preferred = matching(postings, "asset", "liability");
    return preferred.length ? preferred : postings;
  };
  const money = (postings: readonly Posting[], tone: Tone): AmountGroup => ({ postings, tone });

  switch (row.kind) {
    case "expense":
    case "depreciation": {
      const category = matching(debits, "expense");
      return { category, from: funding(credits), to: [], amounts: [money(categoryAmounts(debits, category), "outgoing")] };
    }
    case "income": {
      const category = matching(credits, "income");
      return { category, from: [], to: funding(debits), amounts: [money(categoryAmounts(credits, category), "incoming")] };
    }
    case "transfer": {
      const from = funding(credits);
      const to = funding(debits);
      return { category: [], from, to, amounts: [money(from, "outgoing"), money(to, "incoming")] };
    }
    case "refund": {
      const expenses = matching(credits, "expense");
      const incomes = matching(debits, "income");
      const recognized = new Set([...expenses, ...incomes].map(({ currency }) => currency));
      const other = debits.filter(({ currency }) => !recognized.has(currency));
      const amounts: AmountGroup[] = [];
      if (expenses.length) amounts.push(money(expenses, "incoming"));
      if (incomes.length) amounts.push(money(incomes, "outgoing"));
      if (other.length) amounts.push(money(other, "neutral"));
      return {
        category: [...expenses, ...incomes],
        from: incomes.length ? funding(credits) : [],
        to: expenses.length || other.length ? funding(debits) : [],
        amounts,
      };
    }
    case "other":
      return { category: [], from: [], to: funding(debits), amounts: [money(debits, "neutral")] };
  }
}
