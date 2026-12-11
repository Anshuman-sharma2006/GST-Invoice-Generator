import assert from "node:assert/strict";
import test from "node:test";
import { calculateLine, financialYear, paymentStatus, roundMoney } from "./invoice-utils";

test("GST is split equally for intra-state supplies", () => {
  assert.deepEqual(calculateLine(2, 100, 18, false), {
    taxableAmount: 200,
    cgstAmount: 18,
    sgstAmount: 18,
    igstAmount: 0,
    totalAmount: 236,
  });
});

test("inter-state supplies apply IGST only", () => {
  assert.deepEqual(calculateLine(1, 100, 18, true), {
    taxableAmount: 100,
    cgstAmount: 0,
    sgstAmount: 0,
    igstAmount: 18,
    totalAmount: 118,
  });
});

test("money rounds to paise and financial years start in April", () => {
  assert.equal(roundMoney(1.005), 1.01);
  assert.equal(financialYear(new Date("2026-03-31T12:00:00Z")), "2025-26");
  assert.equal(financialYear(new Date("2026-04-01T12:00:00Z")), "2026-27");
});

test("payment status reflects outstanding balance", () => {
  assert.equal(paymentStatus(0, 100), "unpaid");
  assert.equal(paymentStatus(40, 100), "partly_paid");
  assert.equal(paymentStatus(100, 100), "paid");
});
