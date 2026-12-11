import { InvoiceCounter } from "./models";

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function calculateLine(
  quantity: number,
  unitPrice: number,
  gstRate: number,
  interState: boolean,
) {
  const taxableAmount = roundMoney(quantity * unitPrice);
  const totalTax = roundMoney(taxableAmount * gstRate / 100);
  const cgstAmount = interState ? 0 : roundMoney(totalTax / 2);
  const sgstAmount = interState ? 0 : roundMoney(totalTax - cgstAmount);
  const igstAmount = interState ? totalTax : 0;
  return {
    taxableAmount,
    cgstAmount,
    sgstAmount,
    igstAmount,
    totalAmount: roundMoney(taxableAmount + totalTax),
  };
}

export function financialYear(date: Date): string {
  const startYear = date.getMonth() >= 3 ? date.getFullYear() : date.getFullYear() - 1;
  return `${startYear}-${String(startYear + 1).slice(-2)}`;
}

export async function nextInvoiceNumber(businessId: string, date: Date): Promise<string> {
  const fy = financialYear(date);
  const counter = await InvoiceCounter.findOneAndUpdate(
    { businessId, financialYear: fy },
    { $inc: { sequence: 1 } },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
  );
  return `INV/${fy}/${String(counter.sequence).padStart(4, "0")}`;
}

export function paymentStatus(amountPaid: number, grandTotal: number): "unpaid" | "partly_paid" | "paid" {
  if (amountPaid <= 0) return "unpaid";
  if (amountPaid >= grandTotal) return "paid";
  return "partly_paid";
}
