import assert from "node:assert/strict";
import { test } from "node:test";
import { loadSource } from "../../../../../test/load-source.mjs";

const [{ accountCategoryGroups }] = await loadSource("/src/app/components/transactions/editor/account-category-groups.ts");
const account = (key, parentKey, extra = {}) => ({ key, name: key, type: "expense", parentKey, ...extra });

test("父账户和子账户分别保留自己的 key，子账户只出现在父账户的第二阶段", () => {
  const food = account("food");
  const breakfast = account("breakfast", "food");
  const lunch = account("lunch", "food");
  const transport = account("transport");
  const groups = accountCategoryGroups([food, breakfast, lunch, transport]);
  assert.deepEqual(groups.map(({ account }) => account.key), ["food", "transport"]);
  assert.strictEqual(groups[0].account, food);
  assert.deepEqual(groups[0].children.map(({ account }) => account.key), ["breakfast", "lunch"]);
  assert.strictEqual(groups[0].children[0].account, breakfast);
  assert.deepEqual(groups[1].children, []);
});

test("更深层账户仍在第二阶段可选，并保留层级路径区分同名账户", () => {
  const groups = accountCategoryGroups([
    account("food"), account("breakfast", "food"), account("coffee", "breakfast"), account("lunch", "food"),
  ]);
  assert.deepEqual(groups[0].children.map(({ account, parents }) => [account.key, parents.map(({ key }) => key)]), [
    ["breakfast", []], ["coffee", ["breakfast"]], ["lunch", []],
  ]);
});

test("归档账户不显示，缺失、归档或不同类型的父级不遮蔽可用账户", () => {
  const groups = accountCategoryGroups([
    account("archived", undefined, { archived: true }), account("child", "archived"), account("orphan", "missing"),
    account("salary", undefined, { type: "income" }), account("bonus", "salary", { type: "income" }),
    account("wrong-category", "salary"),
  ]);
  assert.deepEqual(groups.map(({ account }) => account.key), ["child", "orphan", "salary", "wrong-category"]);
  assert.deepEqual(groups[2].children.map(({ account }) => account.key), ["bonus"]);
});

test("异常导入的循环父级不会丢失账户或重复展示", () => {
  const groups = accountCategoryGroups([account("a", "b"), account("b", "a"), account("self", "self")]);
  const keys = groups.flatMap(({ account, children }) => [account.key, ...children.map(({ account }) => account.key)]);
  assert.deepEqual(keys.sort(), ["a", "b", "self"]);
  assert.deepEqual(accountCategoryGroups([]), []);
});
