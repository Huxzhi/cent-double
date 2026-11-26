import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { loadSource } from "../../../test/load-source.mjs";

const [{ useWorkspace }] = await loadSource("/src/app/store/workspace.ts");
afterEach(() => useWorkspace.setState(useWorkspace.getInitialState(), true));

test("从弹窗查看账户会切换到流水并设置筛选，清除筛选保留当前页面", () => {
  useWorkspace.getState().selectPage("analysis");
  useWorkspace.getState().notify("saved");
  useWorkspace.getState().viewAccount("bank");
  const state = useWorkspace.getState();
  assert.equal(state.page, "ledger");
  assert.equal(state.accountKey, "bank");
  assert.equal(state.feedback, undefined);
  assert.equal(state.hasOpenedAnalysis, true);
  state.clearAccount();
  assert.equal(useWorkspace.getState().accountKey, undefined);
  assert.equal(useWorkspace.getState().page, "ledger");
});

test("切换账本清除旧账户和反馈，并保留已打开的分析页面状态", () => {
  useWorkspace.getState().viewAccount("cash");
  useWorkspace.getState().selectPage("analysis");
  useWorkspace.getState().notify("previous book saved");
  useWorkspace.getState().resetBook();
  const state = useWorkspace.getState();
  assert.equal(state.page, "analysis");
  assert.equal(state.hasOpenedAnalysis, true);
  assert.equal(state.accountKey, undefined);
  assert.equal(state.feedback, undefined);
});

test("重复点击当前导航仍发出回到顶部的导航变化", () => {
  const before = useWorkspace.getState().navigationVersion;
  useWorkspace.getState().selectPage("ledger");
  const once = useWorkspace.getState().navigationVersion;
  useWorkspace.getState().selectPage("ledger");
  assert(once > before);
  assert(useWorkspace.getState().navigationVersion > once);
});
