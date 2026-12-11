"use client";

import { ArrowDownToLine, BadgeIndianRupee, Check } from "lucide-react";
import { money, type Business, type Customer, type Invoice } from "@/lib/api";

export default function SharedInvoiceClient({ invoice, business }: { invoice: Invoice; business: Business }) {
  const customer = invoice.customerId as Customer;
  return <main className="shared-page">
    <header className="shared-header"><a href="/" className="brand"><div className="brand-mark">L</div><span>ledgerly</span></a><span className="secure-tag"><span /> Secure invoice link</span></header>
    <article className="shared-invoice">
      <div className="shared-business"><div className="shared-logo">{business.name.slice(0, 1).toUpperCase()}</div><div><h1>{business.name}</h1><p>{business.state} · GSTIN {business.gstin || "Not provided"}</p></div></div>
      <div className="shared-title-row"><div><span className="eyebrow">TAX INVOICE</span><h2>{invoice.invoiceNumber}</h2><p>Issued {new Date(invoice.invoiceDate).toLocaleDateString("en-IN", { day: "2-digit", month: "long", year: "numeric" })}</p></div><span className={`status status-${invoice.status}`}><i />{invoice.status === "paid" ? "Paid" : invoice.status === "partly_paid" ? "Partly paid" : "Payment due"}</span></div>
      <div className="shared-customer"><span>BILLED TO</span><strong>{customer.name}</strong><p>{customer.address || customer.state}</p>{customer.gstin && <p>GSTIN {customer.gstin}</p>}</div>
      <div className="table-scroll"><table><thead><tr><th>DESCRIPTION</th><th>HSN / SAC</th><th>QTY</th><th>RATE</th><th>AMOUNT</th></tr></thead><tbody>{invoice.items.map((item, index) => <tr key={`${item.hsnSac}-${index}`}><td><strong>{item.description}</strong><span className="cell-caption">GST {item.gstRate}%</span></td><td>{item.hsnSac}</td><td>{item.quantity}</td><td>{money(item.unitPrice)}</td><td><strong>{money(item.totalAmount)}</strong></td></tr>)}</tbody></table></div>
      <div className="shared-totals"><div><span>Taxable amount</span><strong>{money(invoice.subtotal)}</strong></div>{invoice.isInterState ? <div><span>IGST</span><strong>{money(invoice.igstTotal)}</strong></div> : <><div><span>CGST</span><strong>{money(invoice.cgstTotal)}</strong></div><div><span>SGST</span><strong>{money(invoice.sgstTotal)}</strong></div></>}<div className="invoice-grand"><span>Invoice total</span><strong>{money(invoice.grandTotal)}</strong></div><div><span>Amount paid</span><strong>{money(invoice.amountPaid)}</strong></div><div className="balance-due"><span>Balance due</span><strong>{money(invoice.grandTotal - invoice.amountPaid)}</strong></div></div>
      {invoice.notes && <div className="shared-notes"><strong>Notes</strong><p>{invoice.notes}</p></div>}
      <div className="shared-actions"><button className="button button-dark" onClick={() => window.print()}><ArrowDownToLine size={17} /> Print / save PDF</button><span><Check size={15} /> Shared securely by {business.name}</span></div>
    </article>
    <footer className="shared-footer"><BadgeIndianRupee size={16} /> A clear invoice, powered by Ledgerly</footer>
  </main>;
}
