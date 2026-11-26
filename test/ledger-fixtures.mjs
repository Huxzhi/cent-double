export function id(number) {
  return `01a1eceb-3540-7a01-8b22-${number.toString(16).padStart(12, "0")}`;
}

export function setTransaction(transaction, { amount = "35.00", related, description = "Lunch" } = {}) {
  return {
    action: "set",
    payload: {
      transactionId: id(transaction),
      kind: "expense",
      time: "2026-11-18T12:30:00+08:00",
      description,
      postings: [
        { accountKey: "food", currency: "CNY", side: "debit", amount },
        { accountKey: "bank", currency: "CNY", side: "credit", amount },
      ],
      tags: [],
      attachmentIds: [],
      ...(related ? { relatedTransactionIds: related.map(id) } : {}),
    },
  };
}

export function event(number, change, index = null) {
  return { id: id(number), changes: [change], index, status: index === null ? "pending" : "uploaded" };
}
