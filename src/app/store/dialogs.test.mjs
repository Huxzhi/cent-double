import assert from "node:assert/strict";
import { test } from "node:test";
import { loadSource } from "../../../test/load-source.mjs";

const [{ createDialogs, defineDialog }] = await loadSource("/src/app/store/dialogs.ts");
const definition = defineDialog({ component: () => null });
const entries = (dialogs) => dialogs.store.getState().stack;
const controller = (entry) => entry.render().props.dialog;

test("大中小弹窗可任意嵌套，尺寸不决定父子层级，默认使用大弹窗", async () => {
  const dialogs = createDialogs();
  const medium = defineDialog({ component: () => null, size: "medium" });
  const small = defineDialog({ component: () => null, size: "small" });
  assert.equal(definition.size, "large");
  const parent = dialogs.open(medium, {});
  const a = entries(dialogs)[0];
  const child = controller(a).open(definition, {});
  const b = entries(dialogs)[1];
  const grandchild = controller(b).open(small, {});
  const c = entries(dialogs)[2];
  assert.deepEqual(entries(dialogs).map(({ size }) => size), ["medium", "large", "small"]);
  assert.equal(b.parentId, a.id);
  assert.equal(c.parentId, b.id);
  dialogs.cancel(c.id, "backdrop");
  dialogs.finish(c.id);
  assert.deepEqual(await grandchild, { status: "cancelled", reason: "backdrop" });
  assert.deepEqual(entries(dialogs).map(({ id }) => id), [a.id, b.id]);
  dialogs.cancelAll("host-unmounted");
  await Promise.all([parent, child]);
});

test("时间草稿只有显式确认才返回，取消、返回、Esc 和遮罩均取消结果", async () => {
  for (const reason of ["cancelled", "back", "escape", "backdrop"]) {
    const dialogs = createDialogs();
    const result = dialogs.open(definition, { time: "2026-11-20T09:15:30+08:00" });
    const a = entries(dialogs)[0];
    dialogs.cancel(a.id, reason);
    controller(a).resolve("2026-11-21T10:20:30+08:00");
    dialogs.finish(a.id);
    assert.deepEqual(await result, { status: "cancelled", reason });
  }
  const dialogs = createDialogs();
  const result = dialogs.open(definition, { time: "2026-11-20T09:15:30+08:00" });
  const a = entries(dialogs)[0];
  controller(a).resolve("2026-11-21T10:20:30+08:00");
  dialogs.finish(a.id);
  assert.deepEqual(await result, { status: "confirmed", value: "2026-11-21T10:20:30+08:00" });
});

test("同一种弹窗每次打开都有独立参数、ID 和 Promise，退出后才返回结果", async () => {
  const dialogs = createDialogs();
  const first = dialogs.open(definition, { title: "first" });
  const second = dialogs.open(definition, { title: "second" });
  const [a, b] = entries(dialogs);
  assert.notEqual(a.id, b.id);
  assert.notStrictEqual(first, second);
  assert.deepEqual(a.render().props.params, { title: "first" });
  assert.deepEqual(b.render().props.params, { title: "second" });
  let settled = false;
  void second.then(() => { settled = true; });
  controller(b).resolve("saved");
  await Promise.resolve();
  assert.equal(settled, false);
  assert.equal(entries(dialogs)[1].phase, "closing");
  dialogs.finish(b.id);
  assert.deepEqual(await second, { status: "confirmed", value: "saved" });
  assert.strictEqual(entries(dialogs)[0], a);
  dialogs.cancelAll("host-unmounted");
  assert.deepEqual(await first, { status: "cancelled", reason: "host-unmounted" });
});

test("子弹窗绑定打开它的父会话，返回时保留父会话", async () => {
  const dialogs = createDialogs();
  const parent = dialogs.open(definition, {});
  const a = entries(dialogs)[0];
  const child = controller(a).open(definition, { nested: 1 });
  const b = entries(dialogs)[1];
  const unrelated = dialogs.open(definition, {});
  const grandchild = controller(b).open(definition, { nested: 2 });
  const c = entries(dialogs).at(-1);
  assert.equal(b.parentId, a.id);
  assert.equal(c.parentId, b.id);
  controller(c).cancel();
  dialogs.finish(c.id);
  assert.deepEqual(await grandchild, { status: "cancelled", reason: "cancelled" });
  assert.strictEqual(entries(dialogs)[1], b);
  dialogs.cancel(a.id, "back");
  dialogs.finish(a.id);
  assert.deepEqual(await child, { status: "cancelled", reason: "parent-closed" });
  assert.deepEqual(await parent, { status: "cancelled", reason: "back" });
  assert.equal(entries(dialogs).length, 1);
  dialogs.cancelAll("navigation");
  await unrelated;
});

test("提交期间阻止返回和遮罩关闭，强制切换账本仍能结束全部等待", async () => {
  const dialogs = createDialogs();
  const parent = dialogs.open(definition, {});
  const a = entries(dialogs)[0];
  const child = controller(a).open(definition, {});
  const b = entries(dialogs)[1];
  dialogs.setDismissible(b.id, false);
  assert.equal(dialogs.cancel(b.id, "escape"), false);
  assert.equal(dialogs.cancel(a.id), false);
  assert.equal(entries(dialogs).every(({ phase }) => phase === "open"), true);
  dialogs.cancelAll("book-changed");
  assert.deepEqual(await parent, { status: "cancelled", reason: "book-changed" });
  assert.deepEqual(await child, { status: "cancelled", reason: "book-changed" });
  assert.equal(entries(dialogs).length, 0);
});

test("结束的会话不能再次打开子层，迟到的保存结果不会影响新会话", async () => {
  const dialogs = createDialogs();
  const previous = dialogs.open(definition, {});
  const a = entries(dialogs)[0];
  const old = controller(a);
  dialogs.cancelAll("book-changed");
  await previous;
  const current = dialogs.open(definition, { book: "new" });
  old.resolve("late result");
  assert.deepEqual(await old.open(definition, {}), { status: "cancelled", reason: "parent-closed" });
  assert.equal(entries(dialogs).length, 1);
  assert.deepEqual(entries(dialogs)[0].render().props.params, { book: "new" });
  dialogs.cancelAll("host-unmounted");
  await current;
});

test("确认和取消只能生效一次，动画重复回调不重复完成 Promise", async () => {
  const dialogs = createDialogs();
  const result = dialogs.open(definition, {});
  const a = entries(dialogs)[0];
  const dialog = controller(a);
  dialogs.finish(a.id);
  assert.equal(entries(dialogs).length, 1);
  dialog.resolve(1);
  dialog.resolve(2);
  assert.equal(dialog.cancel(), false);
  dialogs.finish(a.id);
  dialogs.finish(a.id);
  assert.deepEqual(await result, { status: "confirmed", value: 1 });
  assert.equal(entries(dialogs).length, 0);
});

test("切换账本发生在退出动画中时，确认结果改为取消，避免旧调用方操作新账本", async () => {
  const dialogs = createDialogs();
  const result = dialogs.open(definition, {});
  const a = entries(dialogs)[0];
  controller(a).resolve({ saved: true });
  dialogs.cancelAll("book-changed");
  dialogs.finish(a.id);
  assert.deepEqual(await result, { status: "cancelled", reason: "book-changed" });
});
