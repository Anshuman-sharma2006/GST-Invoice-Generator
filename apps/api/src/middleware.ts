import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { Types } from "mongoose";
import { config } from "./config";
import type { UserRole } from "./models";

export interface AuthRequest extends Request {
  auth?: { userId: string; businessId: string; role: UserRole };
}

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  const token = req.cookies?.session;
  if (!token) {
    res.status(401).json({ error: "Please sign in to continue." });
    return;
  }

  try {
    const payload = jwt.verify(token, config.JWT_SECRET) as jwt.JwtPayload & {
      userId: string;
      businessId: string;
      role: UserRole;
    };
    if (!Types.ObjectId.isValid(payload.userId) || !Types.ObjectId.isValid(payload.businessId)) {
      res.status(401).json({ error: "Invalid session." });
      return;
    }
    req.auth = { userId: payload.userId, businessId: payload.businessId, role: payload.role };
    next();
  } catch {
    res.status(401).json({ error: "Your session has expired. Please sign in again." });
  }
}

export function requireOwner(req: AuthRequest, res: Response, next: NextFunction): void {
  if (req.auth?.role !== "owner") {
    res.status(403).json({ error: "Only the business owner can perform this action." });
    return;
  }
  next();
}

export function asyncHandler(
  handler: (req: AuthRequest, res: Response, next: NextFunction) => Promise<unknown>,
) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    void handler(req, res, next).catch(next);
  };
}
