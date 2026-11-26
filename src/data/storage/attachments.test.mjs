import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import { test } from "node:test";
import { loadSource } from "../../../test/load-source.mjs";
import { setTransaction } from "../../../test/ledger-fixtures.mjs";

const [{ openBook }, { prepareImageAttachments }] = await loadSource(
  "/src/data/storage/indexeddb.ts", "/src/data/storage/attachments.ts",
);
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9ZlWQAAAAASUVORK5CYII=", "base64");
const image = () => new File([png], "receipt.png", { type: "image/png" });

async function bookFor(context) {
  const book = await openBook(`attachment-test-${crypto.randomUUID()}`);
  context.after(() => book.close());
  return book;
}

test("图片、日志和交易引用一起持久化，重开账本后仍可读取原始图片", async (context) => {
  const book = await bookFor(context);
  const [attachment] = await prepareImageAttachments([image()]);
  const change = setTransaction(1);
  change.payload.attachmentIds = [attachment.id];
  const event = await book.save(change, undefined, [attachment]);
  assert.deepEqual(event.changes[0].payload.attachmentIds, [attachment.id]);
  assert.equal("blob" in event.changes[0].payload, false);
  book.close();
  const reopened = await openBook(book.name);
  context.after(() => reopened.close());
  assert.deepEqual((await reopened.readTransaction(change.payload.transactionId)).attachmentIds, [attachment.id]);
  const stored = await reopened.readAttachment(attachment.id);
  assert.equal(stored.name, "receipt.png");
  assert.equal(stored.size, png.length);
  assert.equal(stored.sha256.length, 64);
  assert.deepEqual(Buffer.from(await stored.blob.arrayBuffer()), png);
});

test("交易校验失败和图片写入冲突都不产生部分日志、投影或图片", async (context) => {
  const book = await bookFor(context);
  const [first, second] = await prepareImageAttachments([image(), image()]);
  const invalid = setTransaction(1);
  invalid.payload.postings[1].amount = "1.00";
  invalid.payload.attachmentIds = [first.id];
  await assert.rejects(book.save(invalid, undefined, [first]), /balance/);
  assert.equal(await book.readAttachment(first.id), undefined);
  assert.equal(await book.readTransaction(invalid.payload.transactionId), undefined);
  assert.equal((await book.read()).events.length, 0);

  const saved = setTransaction(1);
  saved.payload.attachmentIds = [first.id];
  await book.save(saved, undefined, [first]);
  const collision = setTransaction(2);
  collision.payload.attachmentIds = [second.id, first.id];
  await assert.rejects(book.save(collision, undefined, [second, first]), /exist|constraint/i);
  assert.equal(await book.readAttachment(second.id), undefined);
  assert.equal(await book.readTransaction(collision.payload.transactionId), undefined);
  assert.equal((await book.read()).events.length, 1);
});

test("解除关联只追加交易操作，不删除图片；其他账本无法读取本账本图片", async (context) => {
  const book = await bookFor(context);
  const other = await bookFor(context);
  const [attachment] = await prepareImageAttachments([image()]);
  const change = setTransaction(1);
  change.payload.attachmentIds = [attachment.id];
  await book.save(change, undefined, [attachment]);
  assert.equal(await other.readAttachment(attachment.id), undefined);
  const row = await book.readTransaction(change.payload.transactionId);
  const removeReference = structuredClone(change);
  removeReference.payload.attachmentIds = [];
  await book.save(removeReference, row);
  assert.deepEqual((await book.readTransaction(row.id)).attachmentIds, []);
  assert(await book.readAttachment(attachment.id));
  assert.equal((await book.read()).events.length, 2);
});

test("错误格式、空图片、伪装类型和损坏的完整性信息均被拒绝", async (context) => {
  const book = await bookFor(context);
  await assert.rejects(prepareImageAttachments([new File(["text"], "a.txt", { type: "text/plain" })]));
  await assert.rejects(prepareImageAttachments([new File([], "a.png", { type: "image/png" })]));
  await assert.rejects(prepareImageAttachments([new File(["not a png"], "a.png", { type: "image/png" })]));
  const [attachment] = await prepareImageAttachments([image()]);
  const change = setTransaction(1);
  change.payload.attachmentIds = [attachment.id];
  await assert.rejects(book.save(change, undefined, [{ ...attachment, sha256: "bad" }]), /checksum/);
  await assert.rejects(book.save(change, undefined, [{ ...attachment, size: 0 }]), /metadata/);
  await assert.rejects(book.save(setTransaction(1), undefined, [attachment]), /referenced/);
  assert.equal((await book.read()).events.length, 0);
});

test("只准备图片或编辑冲突失败，不留下本机附件或额外事件", async (context) => {
  const book = await bookFor(context);
  const [draft] = await prepareImageAttachments([image()]);
  assert.equal(await book.readAttachment(draft.id), undefined);
  const original = setTransaction(1);
  await book.save(original);
  const stale = await book.readTransaction(original.payload.transactionId);
  const changed = setTransaction(1, { description: "Changed in another tab" });
  await book.save(changed, stale);
  const edit = structuredClone(original);
  edit.payload.attachmentIds = [draft.id];
  await assert.rejects(book.save(edit, stale, [draft]), /changed elsewhere/);
  assert.equal(await book.readAttachment(draft.id), undefined);
  assert.equal((await book.read()).events.length, 2);
});
