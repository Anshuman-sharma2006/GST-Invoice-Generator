import bcrypt from "bcryptjs";
import mongoose, { Types } from "mongoose";
import { connectDatabase } from "./db";
import {
  Business,
  Customer,
  Invoice,
  Product,
  User,
} from "./models";
import { calculateLine, financialYear, nextInvoiceNumber, paymentStatus } from "./invoice-utils";

const demoOwner = {
  name: "Riya Sharma",
  email: "owner@ledgerly.demo",
  password: "DemoPass123!",
};
const demoStaff = {
  name: "Arjun Mehta",
  email: "staff@ledgerly.demo",
  password: "DemoPass123!",
};

async function seed(): Promise<void> {
  await connectDatabase();

  try {
    const ownerId = (await User.findOne({ email: demoOwner.email }).select("_id"))?._id ?? new Types.ObjectId();
    const business = await Business.findOneAndUpdate(
      { ownerId },
      {
        $set: {
          ownerId,
          name: "Green Leaf Studio",
          gstin: "29ABCDE1234F1Z5",
          state: "Karnataka",
        },
      },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true, runValidators: true },
    );

    await User.findOneAndUpdate(
      { email: demoOwner.email },
      {
        $set: {
          name: demoOwner.name,
          email: demoOwner.email,
          passwordHash: await bcrypt.hash(demoOwner.password, 12),
          role: "owner",
          businessId: business._id,
        },
      },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true, runValidators: true },
    );

    await User.findOneAndUpdate(
      { email: demoStaff.email },
      {
        $set: {
          name: demoStaff.name,
          email: demoStaff.email,
          passwordHash: await bcrypt.hash(demoStaff.password, 12),
          role: "staff",
          businessId: business._id,
        },
      },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true, runValidators: true },
    );

    const customerInputs = [
      {
        name: "Cedar & Stone Cafe",
        email: "accounts@cedarstone.example",
        phone: "+91 90000 10001",
        gstin: "27FGHIJ5678K1Z2",
        state: "Karnataka",
        address: "18 Residency Road, Bengaluru, 560025",
      },
      {
        name: "Mango Grove Design Co.",
        email: "billing@mangogrove.example",
        phone: "+91 90000 10002",
        gstin: "",
        state: "Maharashtra",
        address: "42 Linking Road, Mumbai, 400050",
      },
      {
        name: "Bluebird Books",
        email: "hello@bluebirdbooks.example",
        phone: "+91 90000 10003",
        gstin: "",
        state: "Tamil Nadu",
        address: "7 Cathedral Road, Chennai, 600086",
      },
    ];
    const customers = await Promise.all(customerInputs.map((input) =>
      Customer.findOneAndUpdate(
        { businessId: business._id, email: input.email },
        { $set: { ...input, businessId: business._id } },
        { upsert: true, returnDocument: "after", setDefaultsOnInsert: true, runValidators: true },
      ),
    ));

    const productInputs = [
      { name: "Brand identity package", description: "Logo, visual direction, and brand guide", hsnSac: "998391", gstRate: 18, unitPrice: 45000, unit: "project" },
      { name: "Monthly bookkeeping", description: "Monthly bookkeeping and reconciliation", hsnSac: "998222", gstRate: 18, unitPrice: 12000, unit: "month" },
      { name: "Loose-leaf tea sampler", description: "Assorted small-batch tea sampler", hsnSac: "0902", gstRate: 5, unitPrice: 850, unit: "box" },
    ];
    const products = await Promise.all(productInputs.map((input) =>
      Product.findOneAndUpdate(
        { businessId: business._id, name: input.name },
        { $set: { ...input, businessId: business._id } },
        { upsert: true, returnDocument: "after", setDefaultsOnInsert: true, runValidators: true },
      ),
    ));

    const date = new Date();
    const fy = financialYear(date);
    const samples = [
      {
        key: "same-state",
        customer: customers[0],
        product: products[1],
        quantity: 1,
        amountPaid: 5000,
      },
      {
        key: "inter-state",
        customer: customers[1],
        product: products[0],
        quantity: 1,
        amountPaid: 0,
      },
    ];
    for (const sample of samples) {
      const seededInvoice = await Invoice.findOne({ businessId: business._id, seedKey: sample.key })
        .select("+seedKey invoiceNumber");
      let invoiceNumber = seededInvoice?.invoiceNumber;
      if (!invoiceNumber) {
        do {
          invoiceNumber = await nextInvoiceNumber(business.id, date);
        } while (await Invoice.exists({ businessId: business._id, invoiceNumber }));
      }
      const isInterState = sample.customer.state.toLowerCase() !== "karnataka";
      const line = {
        description: sample.product.name,
        hsnSac: sample.product.hsnSac,
        quantity: sample.quantity,
        unitPrice: sample.product.unitPrice,
        gstRate: sample.product.gstRate,
        ...calculateLine(sample.quantity, sample.product.unitPrice, sample.product.gstRate, isInterState),
      };
      const subtotal = line.taxableAmount;
      const grandTotal = line.totalAmount;
      await Invoice.findOneAndUpdate(
        { businessId: business._id, invoiceNumber },
        {
          $set: {
            customerId: sample.customer._id,
            invoiceDate: date,
            placeOfSupply: sample.customer.state,
            isInterState,
            items: [line],
            subtotal,
            cgstTotal: line.cgstAmount,
            sgstTotal: line.sgstAmount,
            igstTotal: line.igstAmount,
            grandTotal,
            amountPaid: sample.amountPaid,
            status: paymentStatus(sample.amountPaid, grandTotal),
            notes: "Thank you for your business.",
            seedKey: sample.key,
          },
          $setOnInsert: {
            businessId: business._id,
            invoiceNumber,
          },
        },
        { upsert: true, returnDocument: "after", setDefaultsOnInsert: true, runValidators: true },
      );
    }

    console.log("Demo data is ready.");
    console.log(`Owner: ${demoOwner.email} / ${demoOwner.password}`);
    console.log(`Staff: ${demoStaff.email} / ${demoStaff.password}`);
    console.log(`Created/updated ${customerInputs.length} customers, ${productInputs.length} products, and 2 invoices.`);
  } finally {
    await mongoose.disconnect();
  }
}

void seed().catch((error: unknown) => {
  console.error("Could not seed demo data:", error);
  process.exitCode = 1;
});
