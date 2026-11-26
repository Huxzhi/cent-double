import assert from "node:assert/strict";
import { test } from "node:test";
import { loadSource } from "../../../../../test/load-source.mjs";

const [{ transactionTimeInput, transactionTimeOffset, transactionTimeFromInput, currentTransactionTime, quickTransactionTimeLabel }] = await loadSource(
  "/src/app/components/transactions/editor/transaction-time.ts",
);

test("日期选择器使用记录的当地时间，编辑后保留原偏移和精度", () => {
  for (const time of ["2026-11-18T00:30:45.123+08:00", "2026-12-31T23:59:59-05:30", "2026-01-01T00:00:00Z"]) {
    assert.equal(transactionTimeFromInput(transactionTimeInput(time), transactionTimeOffset(time)), time);
  }
  assert.equal(transactionTimeInput("2026-11-18T00:30:00+08:00"), "2026-11-18T00:30:00");
  assert.equal(transactionTimeFromInput("2026-11-20T08:15", "+08:00"), "2026-11-20T08:15:00+08:00");
  assert.equal(transactionTimeFromInput("2026-11-20T08:15:42.123", "Z"), "2026-11-20T08:15:42.123Z");
  assert.equal(transactionTimeFromInput("", "+08:00"), "");
});

test("简易时间摘要同一天只显示时分，其他日期显示完整日期，并使用记录原当地时间", () => {
  const previous = process.env.TZ;
  process.env.TZ = "Asia/Shanghai";
  try {
    const now = new Date("2026-11-24T12:00:00+08:00");
    assert.equal(quickTransactionTimeLabel("2026-11-24T00:05:32+08:00", "zh", now), "00:05");
    assert.equal(quickTransactionTimeLabel("2026-11-24T09:20:00Z", "en", now), "09:20");
    assert.equal(quickTransactionTimeLabel("2026-11-23T23:59:00-05:00", "zh", now), "2026/11/23");
    assert.equal(quickTransactionTimeLabel("2025-11-24T12:00:00+08:00", "zh", now), "2025/11/24");
    assert.equal(quickTransactionTimeLabel("2026-11-23T23:59:00+08:00", "en", now), "11/23/2026");
    assert.equal(quickTransactionTimeLabel("2026-11-24T23:59:00+08:00", "zh", new Date("2026-11-25T00:00:00+08:00")), "2026/11/24");
    assert.equal(quickTransactionTimeLabel("", "zh", now), "");
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
});

test("设备时区不会改写已有记录；新建交易按所选时刻的当地偏移初始化", () => {
  const previous = process.env.TZ;
  try {
    for (const zone of ["UTC", "America/New_York", "Asia/Shanghai"]) {
      process.env.TZ = zone;
      const original = "2026-11-18T00:30:00+08:00";
      assert.equal(transactionTimeFromInput(transactionTimeInput(original), transactionTimeOffset(original)), original);
      for (const instant of ["2026-01-01T00:00:00Z", "2026-07-01T00:00:00Z"]) {
        const date = new Date(instant);
        const initialized = currentTransactionTime(date);
        assert.equal(Date.parse(initialized), date.getTime());
        assert.equal(Number(initialized.slice(11, 13)), date.getHours());
      }
    }
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
});
