import assert from "node:assert/strict";
import { after, beforeEach, test } from "node:test";
import { loadSource } from "../../../test/load-source.mjs";

const records = new Map();
const previousWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
const storage = {
  getItem: (key) => records.get(key) ?? null,
  setItem: (key, value) => { records.set(key, value); },
  removeItem: (key) => { records.delete(key); },
};
Object.defineProperty(globalThis, "window", { configurable: true, value: { localStorage: storage } });
after(() => {
  if (previousWindow) Object.defineProperty(globalThis, "window", previousWindow);
  else delete globalThis.window;
});

const [{ usePreference: first }] = await loadSource("/src/app/store/preference.ts");
const [{ usePreference: reopened }] = await loadSource("/src/app/store/preference.ts");
const key = "cent-double:preferences";
beforeEach(() => {
  first.setState(first.getInitialState(), true);
  reopened.setState(reopened.getInitialState(), true);
  records.clear();
});

test("同步网址、用户名、密码与用户偏好一起保存，新实例可从 localStorage 恢复", async () => {
  assert.notStrictEqual(first, reopened);
  const preference = first.getState();
  preference.setLanguage("en");
  preference.setRoot("生活", "https://example.invalid/webdav/");
  preference.setSyncCredentials("生活", { username: "test-user" });
  preference.setSyncCredentials("生活", { password: "  test-only 密码 + :  " });
  const saved = JSON.parse(records.get(key)).state;
  assert.equal(saved.language, "en");
  assert.equal(saved.roots.生活, "https://example.invalid/webdav/");
  assert.deepEqual(saved.syncCredentials.生活, { username: "test-user", password: "  test-only 密码 + :  " });
  assert.equal("setSyncCredentials" in saved, false);
  await reopened.persist.rehydrate();
  assert.equal(reopened.getState().roots.生活, saved.roots.生活);
  assert.deepEqual(reopened.getState().syncCredentials.生活, saved.syncCredentials.生活);
});

test("不同账本分别保留连接凭据，清空字段在重新打开后仍为空", async () => {
  const preference = first.getState();
  preference.setRoot("生活", "https://example.invalid/home/");
  preference.setSyncCredentials("生活", { username: "home-user", password: "home-test-password" });
  preference.setRoot("旅行", "https://example.invalid/travel/");
  preference.setSyncCredentials("旅行", { username: "travel-user", password: "travel-test-password" });
  preference.setSyncCredentials("constructor", { password: "prototype-name-test" });
  assert.deepEqual(first.getState().syncCredentials.constructor, { username: "", password: "prototype-name-test" });
  preference.setRoot("生活", "");
  preference.setSyncCredentials("生活", { password: "" });
  preference.setBook("旅行");
  await reopened.persist.rehydrate();
  const restored = reopened.getState();
  assert.equal(restored.book, "旅行");
  assert.equal(restored.roots.生活, "");
  assert.deepEqual(restored.syncCredentials.生活, { username: "home-user", password: "" });
  assert.equal(restored.roots.旅行, "https://example.invalid/travel/");
  assert.deepEqual(restored.syncCredentials.旅行, { username: "travel-user", password: "travel-test-password" });
});

test("已有只保存网址的偏好直接兼容，新增凭据不会丢失原网址和语言", async () => {
  records.set(key, JSON.stringify({ version: 0, state: {
    language: "en", book: "旧账本", roots: { 旧账本: "https://example.invalid/legacy/" },
  } }));
  await reopened.persist.rehydrate();
  assert.deepEqual(reopened.getState().syncCredentials, {});
  reopened.getState().setSyncCredentials("旧账本", { username: "legacy-user", password: "legacy-test-password" });
  const saved = JSON.parse(records.get(key)).state;
  assert.equal(saved.language, "en");
  assert.equal(saved.roots.旧账本, "https://example.invalid/legacy/");
  assert.deepEqual(saved.syncCredentials.旧账本, { username: "legacy-user", password: "legacy-test-password" });
});
