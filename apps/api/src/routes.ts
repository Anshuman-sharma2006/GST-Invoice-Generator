import { Router, type Response } from "express";
import bcrypt from "bcryptjs";
import rateLimit from "express-rate-limit";
import jwt from "jsonwebtoken";
import PDFDocument from "pdfkit";
import { Types } from "mongoose";
import { config } from "./config";
import { asyncHandler, requireAuth, requireOwner, type AuthRequest } from "./middleware";
import {
  Business,
  Customer,
  Invoice,
  Product,
  User,
} from "./models";
import {
  businessSchema,
  customerSchema,
  invoiceSchema,
  loginSchema,
  paymentSchema,
  productSchema,
  registerSchema,
  staffSchema,
} from "./validation";
import { calculateLine, nextInvoiceNumber, paymentStatus, roundMoney } from "./invoice-utils";

export const router = Router();
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many sign-in attempts. Please try again in 15 minutes." },
});

function issueSession(user: { _id: Types.ObjectId; businessId: Types.ObjectId; role: string }, res: Response) {
  const token = jwt.sign(
    { userId: user._id.toString(), businessId: user.businessId.toString(), role: user.role },
    config.JWT_SECRET,
    { expiresIn: "7d" },
  );
  res.cookie("session", token, {
    httpOnly: true,
    secure: config.NODE_ENV === "production",
    sameSite: config.NODE_ENV === "production" ? "none" : "lax",
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: "/",
  });
}

router.post("/auth/register", authLimiter, asyncHandler(async (req, res) => {
  const input = registerSchema.parse(req.body);
  const existing = await User.exists({ email: input.email });
  if (existing) {
    res.status(409).json({ error: "An account with this email already exists." });
    return;
  }
  const passwordHash = await bcrypt.hash(input.password, 12);
  const owner = await User.create({
    name: input.name,
    email: input.email,
    passwordHash,
    role: "owner",
    businessId: new Types.ObjectId(),
  });
  try {
    const business = await Business.create({
      name: input.businessName,
      gstin: input.gstin,
      state: input.state,
      ownerId: owner._id,
    });
    owner.businessId = business._id;
    await owner.save();
    issueSession(owner, res);
    res.status(201).json({ user: { id: owner.id, name: owner.name, email: owner.email, role: owner.role }, business });
  } catch (error) {
    await User.deleteOne({ _id: owner._id });
    throw error;
  }
}));

router.post("/auth/login", authLimiter, asyncHandler(async (req, res) => {
  const input = loginSchema.parse(req.body);
  const user = await User.findOne({ email: input.email });
  if (!user || !(await bcrypt.compare(input.password, user.passwordHash))) {
    res.status(401).json({ error: "Email or password is incorrect." });
    return;
  }
  issueSession(user, res);
  const business = await Business.findById(user.businessId).select("name gstin state logoUrl");
  res.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role }, business });
}));

router.post("/auth/logout", (_req, res) => {
  res.clearCookie("session", {
    httpOnly: true,
    sameSite: config.NODE_ENV === "production" ? "none" : "lax",
    secure: config.NODE_ENV === "production",
    path: "/",
  });
  res.status(204).end();
});

router.get("/auth/me", requireAuth, asyncHandler(async (req, res) => {
  const user = await User.findById(req.auth!.userId).select("name email role");
  const business = await Business.findById(req.auth!.businessId).select("name gstin state logoUrl");
  if (!user || !business) {
    res.status(401).json({ error: "Account is no longer available." });
    return;
  }
  res.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role }, business });
}));

router.post("/team", requireAuth, requireOwner, asyncHandler(async (req, res) => {
  const input = staffSchema.parse(req.body);
  if (await User.exists({ email: input.email })) {
    res.status(409).json({ error: "An account with this email already exists." });
    return;
  }
  const staff = await User.create({
    name: input.name,
    email: input.email,
    passwordHash: await bcrypt.hash(input.password, 12),
    role: "staff",
    businessId: req.auth!.businessId,
  });
  res.status(201).json({ id: staff.id, name: staff.name, email: staff.email, role: staff.role });
}));

router.get("/business", requireAuth, asyncHandler(async (req, res) => {
  const business = await Business.findById(req.auth!.businessId);
  if (!business) {
    res.status(404).json({ error: "Business profile not found." });
    return;
  }
  res.json(business);
}));

router.patch("/business", requireAuth, requireOwner, asyncHandler(async (req, res) => {
  const input = businessSchema.parse(req.body);
  const business = await Business.findByIdAndUpdate(req.auth!.businessId, input, { returnDocument: "after", runValidators: true });
  res.json(business);
}));

router.get("/customers", requireAuth, asyncHandler(async (req, res) => {
  const customers = await Customer.find({ businessId: req.auth!.businessId }).sort({ name: 1 });
  res.json(customers);
}));

router.post("/customers", requireAuth, asyncHandler(async (req, res) => {
  const input = customerSchema.parse(req.body);
  const customer = await Customer.create({ ...input, businessId: req.auth!.businessId });
  res.status(201).json(customer);
}));

router.patch("/customers/:id", requireAuth, asyncHandler(async (req, res) => {
  const input = customerSchema.parse(req.body);
  const customer = await Customer.findOneAndUpdate(
    { _id: req.params.id, businessId: req.auth!.businessId },
    input,
    { returnDocument: "after", runValidators: true },
  );
  if (!customer) {
    res.status(404).json({ error: "Customer not found." });
    return;
  }
  res.json(customer);
}));

router.delete("/customers/:id", requireAuth, asyncHandler(async (req, res) => {
  const used = await Invoice.exists({ customerId: req.params.id, businessId: req.auth!.businessId });
  if (used) {
    res.status(409).json({ error: "This customer is used on an invoice and cannot be deleted." });
    return;
  }
  const result = await Customer.deleteOne({ _id: req.params.id, businessId: req.auth!.businessId });
  if (!result.deletedCount) {
    res.status(404).json({ error: "Customer not found." });
    return;
  }
  res.status(204).end();
}));

router.get("/products", requireAuth, asyncHandler(async (req, res) => {
  const products = await Product.find({ businessId: req.auth!.businessId }).sort({ name: 1 });
  res.json(products);
}));

router.post("/products", requireAuth, asyncHandler(async (req, res) => {
  const input = productSchema.parse(req.body);
  const product = await Product.create({ ...input, businessId: req.auth!.businessId });
  res.status(201).json(product);
}));

router.patch("/products/:id", requireAuth, asyncHandler(async (req, res) => {
  const input = productSchema.parse(req.body);
  const product = await Product.findOneAndUpdate(
    { _id: req.params.id, businessId: req.auth!.businessId },
    input,
    { returnDocument: "after", runValidators: true },
  );
  if (!product) {
    res.status(404).json({ error: "Product or service not found." });
    return;
  }
  res.json(product);
}));

router.delete("/products/:id", requireAuth, asyncHandler(async (req, res) => {
  const result = await Product.deleteOne({ _id: req.params.id, businessId: req.auth!.businessId });
  if (!result.deletedCount) {
    res.status(404).json({ error: "Product or service not found." });
    return;
  }
  res.status(204).end();
}));

router.get("/invoices", requireAuth, asyncHandler(async (req, res) => {
  const query: Record<string, unknown> = { businessId: req.auth!.businessId };
  if (["unpaid", "partly_paid", "paid"].includes(String(req.query.status))) query.status = req.query.status;
  const invoices = await Invoice.find(query)
    .populate("customerId", "name email state")
    .sort({ invoiceDate: -1, createdAt: -1 });
  res.json(invoices);
}));

router.post("/invoices", requireAuth, asyncHandler(async (req, res) => {
  const input = invoiceSchema.parse(req.body);
  const business = await Business.findById(req.auth!.businessId);
  const customer = await Customer.findOne({ _id: input.customerId, businessId: req.auth!.businessId });
  if (!business || !customer) {
    res.status(400).json({ error: "Select a customer from your business." });
    return;
  }
  const productIds = input.items.flatMap((item) => item.productId ? [item.productId] : []);
  const products = productIds.length
    ? await Product.find({ _id: { $in: productIds }, businessId: req.auth!.businessId })
    : [];
  if (products.length !== new Set(productIds).size) {
    res.status(400).json({ error: "One or more selected products are no longer available." });
    return;
  }
  const productById = new Map(products.map((product) => [product.id, product]));
  const isInterState = business.state.trim().toLowerCase() !== customer.state.trim().toLowerCase();
  const items = input.items.map((item) => {
    const product = item.productId ? productById.get(item.productId) : undefined;
    const description = product?.name ?? item.description;
    const hsnSac = product?.hsnSac ?? item.hsnSac;
    const unitPrice = roundMoney(product?.unitPrice ?? item.unitPrice);
    const gstRate = product?.gstRate ?? item.gstRate;
    return {
      description,
      hsnSac,
      quantity: item.quantity,
      unitPrice,
      gstRate,
      ...calculateLine(item.quantity, unitPrice, gstRate, isInterState),
    };
  });
  const subtotal = roundMoney(items.reduce((sum, item) => sum + item.taxableAmount, 0));
  const cgstTotal = roundMoney(items.reduce((sum, item) => sum + item.cgstAmount, 0));
  const sgstTotal = roundMoney(items.reduce((sum, item) => sum + item.sgstAmount, 0));
  const igstTotal = roundMoney(items.reduce((sum, item) => sum + item.igstAmount, 0));
  const grandTotal = roundMoney(items.reduce((sum, item) => sum + item.totalAmount, 0));
  const invoiceDate = new Date(input.invoiceDate);
  const invoiceNumber = await nextInvoiceNumber(req.auth!.businessId, invoiceDate);
  const invoice = await Invoice.create({
    businessId: req.auth!.businessId,
    customerId: customer._id,
    invoiceNumber,
    invoiceDate,
    dueDate: input.dueDate ? new Date(input.dueDate) : undefined,
    placeOfSupply: customer.state,
    isInterState,
    items,
    subtotal,
    cgstTotal,
    sgstTotal,
    igstTotal,
    grandTotal,
    notes: input.notes,
    amountPaid: 0,
    status: "unpaid",
  });
  res.status(201).json(invoice);
}));

router.patch("/invoices/:id/payment", requireAuth, asyncHandler(async (req, res) => {
  const input = paymentSchema.parse(req.body);
  const invoice = await Invoice.findOne({ _id: req.params.id, businessId: req.auth!.businessId });
  if (!invoice) {
    res.status(404).json({ error: "Invoice not found." });
    return;
  }
  if (input.amountPaid > invoice.grandTotal) {
    res.status(400).json({ error: "Paid amount cannot exceed the invoice total." });
    return;
  }
  invoice.amountPaid = roundMoney(input.amountPaid);
  invoice.status = paymentStatus(invoice.amountPaid, invoice.grandTotal);
  await invoice.save();
  res.json(invoice);
}));

router.get("/invoices/:id/pdf", requireAuth, asyncHandler(async (req, res) => {
  const invoice = await Invoice.findOne({ _id: req.params.id, businessId: req.auth!.businessId }).populate("customerId");
  const business = await Business.findById(req.auth!.businessId);
  if (!invoice || !business) {
    res.status(404).json({ error: "Invoice not found." });
    return;
  }
  const customer = invoice.customerId as unknown as { name: string; address: string; state: string; gstin: string };
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="${invoice.invoiceNumber.replace(/[\\/]/g, "-")}.pdf"`);
  const doc = new PDFDocument({ size: "A4", margin: 48 });
  doc.pipe(res);
  doc.fontSize(22).font("Helvetica-Bold").text(business.name);
  doc.fontSize(9).font("Helvetica").fillColor("#475569");
  doc.text(`GSTIN: ${business.gstin || "Not provided"}  |  ${business.state}`);
  doc.moveDown(1.5).fillColor("#0f172a").fontSize(18).font("Helvetica-Bold").text("TAX INVOICE");
  doc.fontSize(10).font("Helvetica").text(`Invoice: ${invoice.invoiceNumber}`, { continued: true }).text(`     Date: ${invoice.invoiceDate.toLocaleDateString("en-IN")}`);
  doc.moveDown().font("Helvetica-Bold").text("Bill to");
  doc.font("Helvetica").text(customer.name).text(customer.address || "").text(customer.state).text(`GSTIN: ${customer.gstin || "Unregistered"}`);
  doc.moveDown();
  const y = doc.y;
  doc.font("Helvetica-Bold").fontSize(9);
  doc.text("Description", 48, y, { width: 190 });
  doc.text("HSN/SAC", 240, y, { width: 55 });
  doc.text("Qty", 300, y, { width: 35, align: "right" });
  doc.text("Rate", 340, y, { width: 65, align: "right" });
  doc.text("GST", 410, y, { width: 45, align: "right" });
  doc.text("Amount", 460, y, { width: 85, align: "right" });
  doc.moveTo(48, y + 16).lineTo(547, y + 16).strokeColor("#cbd5e1").stroke();
  let rowY = y + 24;
  doc.font("Helvetica").fontSize(9);
  for (const item of invoice.items) {
    doc.text(item.description, 48, rowY, { width: 185 });
    doc.text(item.hsnSac, 240, rowY, { width: 55 });
    doc.text(String(item.quantity), 300, rowY, { width: 35, align: "right" });
    doc.text(`Rs. ${item.unitPrice.toFixed(2)}`, 340, rowY, { width: 65, align: "right" });
    doc.text(`${item.gstRate}%`, 410, rowY, { width: 45, align: "right" });
    doc.text(`Rs. ${item.totalAmount.toFixed(2)}`, 460, rowY, { width: 85, align: "right" });
    rowY += 22;
    if (rowY > 690) {
      doc.addPage();
      rowY = 60;
    }
  }
  rowY += 10;
  doc.moveTo(340, rowY).lineTo(547, rowY).stroke();
  rowY += 12;
  const totals: [string, number][] = [
    ["Taxable amount", invoice.subtotal],
    ...(invoice.isInterState ? [["IGST", invoice.igstTotal] as [string, number]] : [
      ["CGST", invoice.cgstTotal] as [string, number],
      ["SGST", invoice.sgstTotal] as [string, number],
    ]),
    ["Grand total", invoice.grandTotal],
    ["Amount paid", invoice.amountPaid],
    ["Balance due", roundMoney(invoice.grandTotal - invoice.amountPaid)],
  ];
  for (const [label, amount] of totals) {
    doc.font(label === "Grand total" ? "Helvetica-Bold" : "Helvetica").text(label, 350, rowY, { width: 95 });
    doc.text(`Rs. ${amount.toFixed(2)}`, 450, rowY, { width: 95, align: "right" });
    rowY += 16;
  }
  if (invoice.notes) doc.moveDown().font("Helvetica").fontSize(9).text(`Notes: ${invoice.notes}`, 48);
  doc.end();
}));

router.get("/public/invoices/:token", asyncHandler(async (req, res) => {
  const invoice = await Invoice.findOne({ shareToken: req.params.token }).populate("customerId", "name state address gstin");
  if (!invoice) {
    res.status(404).json({ error: "This invoice link is invalid or has expired." });
    return;
  }
  const business = await Business.findById(invoice.businessId).select("name gstin state logoUrl");
  res.json({ invoice, business });
}));

router.get("/summary", requireAuth, asyncHandler(async (req, res) => {
  const [invoices, customerCount, productCount] = await Promise.all([
    Invoice.find({ businessId: req.auth!.businessId }).select("grandTotal amountPaid status"),
    Customer.countDocuments({ businessId: req.auth!.businessId }),
    Product.countDocuments({ businessId: req.auth!.businessId }),
  ]);
  const pendingAmount = roundMoney(invoices.reduce((sum, invoice) => sum + invoice.grandTotal - invoice.amountPaid, 0));
  res.json({
    invoiceCount: invoices.length,
    customerCount,
    productCount,
    pendingAmount,
    paidAmount: roundMoney(invoices.reduce((sum, invoice) => sum + invoice.amountPaid, 0)),
  });
}));
