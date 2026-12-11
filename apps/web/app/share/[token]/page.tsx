import { notFound } from "next/navigation";
import { SERVER_API_URL, type Business, type Invoice } from "@/lib/api";
import SharedInvoiceClient from "./shared-invoice-client";

type SharedInvoice = { invoice: Invoice; business: Business };

export default async function SharedInvoicePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const response = await fetch(`${SERVER_API_URL}/api/public/invoices/${encodeURIComponent(token)}`, { cache: "no-store" });
  if (!response.ok) notFound();
  const { invoice, business } = await response.json() as SharedInvoice;
  return <SharedInvoiceClient invoice={invoice} business={business} />;
}
