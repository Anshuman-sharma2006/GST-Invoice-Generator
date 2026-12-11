import { randomBytes } from "node:crypto";
import mongoose, { Schema, Types } from "mongoose";

export type UserRole = "owner" | "staff";
export type PaymentStatus = "unpaid" | "partly_paid" | "paid";

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ["owner", "staff"], required: true },
    businessId: { type: Schema.Types.ObjectId, ref: "Business", required: true },
  },
  { timestamps: true },
);

const businessSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 180 },
    gstin: { type: String, trim: true, uppercase: true, default: "" },
    state: { type: String, required: true, trim: true },
    logoUrl: { type: String, trim: true, default: "" },
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
  },
  { timestamps: true },
);

const customerSchema = new Schema(
  {
    businessId: { type: Schema.Types.ObjectId, ref: "Business", required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 180 },
    email: { type: String, trim: true, lowercase: true, default: "" },
    phone: { type: String, trim: true, default: "" },
    gstin: { type: String, trim: true, uppercase: true, default: "" },
    state: { type: String, required: true, trim: true },
    address: { type: String, trim: true, default: "" },
  },
  { timestamps: true },
);

const productSchema = new Schema(
  {
    businessId: { type: Schema.Types.ObjectId, ref: "Business", required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 180 },
    description: { type: String, trim: true, default: "" },
    hsnSac: { type: String, required: true, trim: true, maxlength: 20 },
    gstRate: { type: Number, required: true, min: 0, max: 100 },
    unitPrice: { type: Number, required: true, min: 0 },
    unit: { type: String, trim: true, default: "unit", maxlength: 32 },
  },
  { timestamps: true },
);

const invoiceItemSchema = new Schema(
  {
    description: { type: String, required: true, trim: true },
    hsnSac: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 0.001 },
    unitPrice: { type: Number, required: true, min: 0 },
    gstRate: { type: Number, required: true, min: 0, max: 100 },
    taxableAmount: { type: Number, required: true },
    cgstAmount: { type: Number, required: true },
    sgstAmount: { type: Number, required: true },
    igstAmount: { type: Number, required: true },
    totalAmount: { type: Number, required: true },
  },
  { _id: false },
);

const invoiceSchema = new Schema(
  {
    businessId: { type: Schema.Types.ObjectId, ref: "Business", required: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: "Customer", required: true },
    invoiceNumber: { type: String, required: true },
    invoiceDate: { type: Date, required: true },
    dueDate: { type: Date },
    placeOfSupply: { type: String, required: true },
    isInterState: { type: Boolean, required: true },
    items: { type: [invoiceItemSchema], required: true },
    subtotal: { type: Number, required: true },
    cgstTotal: { type: Number, required: true },
    sgstTotal: { type: Number, required: true },
    igstTotal: { type: Number, required: true },
    grandTotal: { type: Number, required: true },
    amountPaid: { type: Number, required: true, default: 0 },
    status: { type: String, enum: ["unpaid", "partly_paid", "paid"], required: true, default: "unpaid" },
    notes: { type: String, trim: true, default: "", maxlength: 2000 },
    shareToken: { type: String, required: true, unique: true, default: () => randomBytes(24).toString("hex") },
    seedKey: { type: String, trim: true, select: false },
  },
  { timestamps: true },
);

invoiceSchema.index({ businessId: 1, invoiceNumber: 1 }, { unique: true });
invoiceSchema.index(
  { businessId: 1, seedKey: 1 },
  { unique: true, partialFilterExpression: { seedKey: { $type: "string" } } },
);

const counterSchema = new Schema({
  businessId: { type: Schema.Types.ObjectId, ref: "Business", required: true },
  financialYear: { type: String, required: true },
  sequence: { type: Number, required: true, default: 0 },
});
counterSchema.index({ businessId: 1, financialYear: 1 }, { unique: true });

export const User = mongoose.models.User ?? mongoose.model("User", userSchema);
export const Business = mongoose.models.Business ?? mongoose.model("Business", businessSchema);
export const Customer = mongoose.models.Customer ?? mongoose.model("Customer", customerSchema);
export const Product = mongoose.models.Product ?? mongoose.model("Product", productSchema);
export const Invoice = mongoose.models.Invoice ?? mongoose.model("Invoice", invoiceSchema);
export const InvoiceCounter = mongoose.models.InvoiceCounter ?? mongoose.model("InvoiceCounter", counterSchema);

export function asObjectId(value: string): Types.ObjectId {
  return new Types.ObjectId(value);
}
