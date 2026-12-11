import { z } from "zod";

const email = z.string().email().max(254).transform((value) => value.toLowerCase());
const gstin = z
  .string()
  .trim()
  .toUpperCase()
  .refine((value) => !value || /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(value), "Enter a valid GSTIN.");

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email,
  password: z.string().min(10).max(128),
  businessName: z.string().trim().min(2).max(180),
  gstin: gstin.optional().default(""),
  state: z.string().trim().min(2).max(80),
});

export const loginSchema = z.object({ email, password: z.string().min(1).max(128) });

export const customerSchema = z.object({
  name: z.string().trim().min(2).max(180),
  email: z.union([email, z.literal("")]).optional().default(""),
  phone: z.string().trim().max(32).optional().default(""),
  gstin: gstin.optional().default(""),
  state: z.string().trim().min(2).max(80),
  address: z.string().trim().max(500).optional().default(""),
});

export const productSchema = z.object({
  name: z.string().trim().min(2).max(180),
  description: z.string().trim().max(500).optional().default(""),
  hsnSac: z.string().trim().min(1).max(20),
  gstRate: z.number().min(0).max(100),
  unitPrice: z.number().min(0).max(100000000),
  unit: z.string().trim().max(32).optional().default("unit"),
});

export const businessSchema = z.object({
  name: z.string().trim().min(2).max(180),
  gstin: gstin.optional().default(""),
  state: z.string().trim().min(2).max(80),
  logoUrl: z.union([z.string().url().max(2000), z.literal("")]).optional().default(""),
});

export const staffSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email,
  password: z.string().min(10).max(128),
});

export const invoiceSchema = z.object({
  customerId: z.string().regex(/^[a-f\d]{24}$/i),
  invoiceDate: z.string().datetime({ offset: true }),
  dueDate: z.string().datetime({ offset: true }).optional(),
  notes: z.string().trim().max(2000).optional().default(""),
  items: z.array(
    z.object({
      productId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
      description: z.string().trim().min(1).max(180),
      hsnSac: z.string().trim().min(1).max(20),
      quantity: z.number().positive().max(1000000),
      unitPrice: z.number().min(0).max(100000000),
      gstRate: z.number().min(0).max(100),
    }),
  ).min(1).max(100),
});

export const paymentSchema = z.object({
  amountPaid: z.number().min(0).max(100000000000),
});
