import { useBookMeta } from "@/app/store/ledger";
import type { Posting } from "@/domain/posting";
import { useIntl } from "@/app/locale";
import { accountLabel } from "../../accounts/account-labels";

export function PostingList({ postings, className = "" }: { postings: readonly Posting[]; className?: string }) {
  const { t } = useIntl();
  const accounts = useBookMeta("accounts");

  return (
    <ul className={`grid min-w-0 gap-1.5 rounded-lg bg-inset px-3 py-2 text-sm ${className}`}>
      {postings.map((posting, index) => (
        <li key={index} className="flex flex-wrap justify-between gap-x-3 text-soft">
          <span className="break-all">{t(posting.side)} · {accountLabel(accounts.find(({ key }) => key === posting.accountKey) ?? { key: posting.accountKey }, t)}</span>
          <span className="font-mono break-all text-ink">{posting.currency} {posting.amount}</span>
        </li>
      ))}
    </ul>
  );
}
