import assert from "node:assert/strict";
import { test } from "node:test";
import { loadSource } from "../../../test/load-source.mjs";

const [{ calculateAmount, editAmountExpression }] = await loadSource("/src/app/components/amount-expression.ts");
const amount = (source, decimals) => {
  const result = calculateAmount(source, decimals);
  assert.equal(result.error, undefined, source);
  return result.value;
};

test("金额四则运算遵循先乘除后加减，支持键盘符号与负数中间值", () => {
  assert.equal(amount("12+3×4-8÷2"), "20");
  assert.equal(amount("12 / 3 * 2"), "8");
  assert.equal(amount("-2+5"), "3");
  assert.equal(amount("2*-3+8"), "2");
  assert.equal(amount("5-8+3"), "0");
  assert.equal(amount(".5+1."), "1.5");
});

test("金额使用精确十进制计算，最终按币种精度四舍五入且不丢失大整数", () => {
  assert.equal(amount("0.1+0.2"), "0.3");
  assert.equal(amount("1/3*3"), "1");
  assert.equal(amount("1/6"), "0.17");
  assert.equal(amount("1.005"), "1.01");
  assert.equal(amount("1/2", 0), "1");
  assert.equal(amount("1/3", 3), "0.333");
  assert.equal(amount("9007199254740993+1"), "9007199254740994");
  assert.equal(amount("100.00"), "100");
});

test("除零、负金额及不完整或非算式内容均无法保存为金额", () => {
  assert.equal(calculateAmount("1/0").error, "amountDivisionByZero");
  assert.equal(calculateAmount("2-3").error, "amountNegative");
  for (const value of ["", " ", "1+", "1**2", "1 2", "1..2", "1e3", "(1+2)", "Infinity", "alert(1)", "1".repeat(201)]) {
    assert.equal(calculateAmount(value).error, "amountExpressionInvalid", value);
  }
});

test("模拟键盘在光标或选区编辑算式，每个数字独立校验小数位", () => {
  assert.deepEqual(editAmountExpression("12+34", "5", 3, 5, 2), { value: "12+5", caret: 4 });
  assert.deepEqual(editAmountExpression("12+34", "backspace", 3, 3, 2), { value: "1234", caret: 2 });
  assert.deepEqual(editAmountExpression("12+", "×", 3, 3, 2), { value: "12×", caret: 3 });
  assert.deepEqual(editAmountExpression("12+", ".", 3, 3, 2), { value: "12+0.", caret: 5 });
  assert.equal(editAmountExpression("12.34+0.56", "7", 10, 10, 2), undefined);
  assert.equal(editAmountExpression("", "÷", 0, 0, 2), undefined);
  assert.equal(editAmountExpression("12", ".", 2, 2, 0), undefined);
  assert.deepEqual(editAmountExpression("2×", "-", 2, 2, 2), { value: "2×-", caret: 3 });
});
