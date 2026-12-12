export const API_URL = process.env.NODE_ENV === "production"
  ? ""
  : process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
export const SERVER_API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_URL}/api${path}`, {
    ...options,
    credentials: "include",
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { error?: string } | null;
    throw new Error(body?.error || `Request failed (${response.status}).`);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export function money(value: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(value);
}

export type User = { id: string; name: string; email: string; role: "owner" | "staff" };
export type Business = { name: string; gstin: string; state: string; logoUrl?: string };
export type Customer = {
  _id: string; name: string; email: string; phone: string; gstin: string; state: string; address: string;
};
export type Product = {
  _id: string; name: string; description: string; hsnSac: string; gstRate: number; unitPrice: number; unit: string;
};
export type Invoice = {
  _id: string; invoiceNumber: string; invoiceDate: string; dueDate?: string; customerId: Customer | string;
  subtotal: number; cgstTotal: number; sgstTotal: number; igstTotal: number; grandTotal: number;
  amountPaid: number; status: "unpaid" | "partly_paid" | "paid"; isInterState: boolean; shareToken: string;
  items: Array<{ description: string; hsnSac: string; quantity: number; unitPrice: number; gstRate: number; totalAmount: number }>;
  notes: string;
};
