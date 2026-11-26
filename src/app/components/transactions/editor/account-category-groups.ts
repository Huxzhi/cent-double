import type { EntryAccount } from "@/domain/account";

interface AccountCategoryGroup {
  account: EntryAccount;
  children: { account: EntryAccount; parents: readonly EntryAccount[] }[];
}

export function accountCategoryGroups(options: readonly EntryAccount[]): AccountCategoryGroup[] {
  const available = options.filter((account) => !account.archived);
  const byKey = new Map(available.map((account) => [account.key, account]));
  const children = new Map<string, EntryAccount[]>();
  const roots: EntryAccount[] = [];

  for (const account of available) {
    const parent = account.parentKey ? byKey.get(account.parentKey) : undefined;
    if (!parent || parent.key === account.key || parent.type !== account.type) {
      roots.push(account);
      continue;
    }
    const siblings = children.get(parent.key) ?? [];
    siblings.push(account);
    children.set(parent.key, siblings);
  }

  const seen = new Set<string>();
  const groups: AccountCategoryGroup[] = [];
  function addGroup(root: EntryAccount) {
    seen.add(root.key);
    const group: AccountCategoryGroup = { account: root, children: [] };
    function collect(parent: EntryAccount, parents: readonly EntryAccount[]) {
      for (const child of children.get(parent.key) ?? []) {
        if (seen.has(child.key)) continue;
        seen.add(child.key);
        group.children.push({ account: child, parents });
        collect(child, [...parents, child]);
      }
    }
    collect(root, []);
    groups.push(group);
  }
  for (const root of roots) addGroup(root);
  // Incomplete or cyclic imported metadata must not make otherwise selectable accounts disappear.
  for (const account of available) if (!seen.has(account.key)) addGroup(account);
  return groups;
}
