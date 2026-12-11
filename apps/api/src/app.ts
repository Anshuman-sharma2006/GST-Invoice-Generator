import cookieParser from "cookie-parser";
import cors from "cors";
import express, { type ErrorRequestHandler } from "express";
import mongoose from "mongoose";
import { ZodError } from "zod";
import { config } from "./config";
import { router } from "./routes";

export const app = express();

app.disable("x-powered-by");
app.use(cors({
  origin(origin, callback) {
    callback(null, !origin || config.WEB_ORIGIN.includes(origin));
  },
  credentials: true,
}));
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());
app.get("/health", (_req, res) => {
  res.json({ status: "ok", database: mongoose.connection.readyState === 1 ? "connected" : "disconnected" });
});
app.use("/api", router);
app.use(((error: unknown, _req, res, _next) => {
  if (error instanceof ZodError) {
    res.status(400).json({ error: error.issues[0]?.message ?? "Invalid request." });
    return;
  }
  if (error && typeof error === "object" && "code" in error && error.code === 11000) {
    res.status(409).json({ error: "That record already exists. Check for duplicate values and retry." });
    return;
  }
  console.error(error);
  const status = error && typeof error === "object" && "status" in error && typeof error.status === "number"
    ? error.status
    : 500;
  const message = status < 500 && error instanceof Error ? error.message : "An unexpected server error occurred.";
  res.status(status).json({ error: message });
}) as ErrorRequestHandler);
