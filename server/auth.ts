/**
 * HTTP Basic Authentication & First-Run Admin Claim Guard.
 *
 * Security Rules:
 *   - No hardcoded credentials or default passcodes in source code.
 *   - If ADMIN_USERNAME and ADMIN_PASSWORD env vars are configured, verifies
 *     against them using constant-time `crypto.timingSafeEqual`.
 *   - Otherwise, checks the first-run claimed admin hash stored in SQLite
 *     (hashed via `crypto.scryptSync` + 16-byte random salt).
 */

import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import type { AuthStatusResponse } from "../src/types/invoice.ts";
import { getDatabase } from "./db.ts";

function constantTimeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export function hashPassword(password: string, saltHex?: string): { hashHex: string; saltHex: string } {
  const salt = saltHex ?? crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return { hashHex: derived, saltHex: salt };
}

export function getAuthStatus(): AuthStatusResponse {
  const envUser = process.env.ADMIN_USERNAME?.trim() ?? "";
  const envPass = process.env.ADMIN_PASSWORD ?? "";
  if (envUser && envPass) {
    return { configured: true, mode: "env" };
  }
  const claimed = getDatabase().getClaimedAdmin();
  if (claimed) {
    return { configured: true, mode: "claimed" };
  }
  return { configured: false, mode: "unclaimed" };
}

export function claimInitialAdmin(username: string, password: string): boolean {
  const status = getAuthStatus();
  if (status.configured) {
    return false;
  }
  const { hashHex, saltHex } = hashPassword(password);
  return getDatabase().claimAdminCredentials(username.trim(), hashHex, saltHex);
}

export function requireBasicAuth(req: Request, res: Response, next: NextFunction): void {
  const status = getAuthStatus();
  if (!status.configured) {
    res.status(503).json({
      detail: "Admin credentials have not been configured yet. Complete initial setup on the History page.",
    });
    return;
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Basic ")) {
    res.setHeader("WWW-Authenticate", 'Basic realm="LedgerLens History"');
    res.status(401).json({ detail: "Authentication required to access this resource." });
    return;
  }

  let decoded = "";
  try {
    decoded = Buffer.from(authHeader.slice(6).trim(), "base64").toString("utf8");
  } catch {
    res.status(401).json({ detail: "Malformed Authorization header." });
    return;
  }

  const sepIdx = decoded.indexOf(":");
  if (sepIdx === -1) {
    res.status(401).json({ detail: "Invalid Basic Authentication format." });
    return;
  }

  const providedUser = decoded.slice(0, sepIdx);
  const providedPass = decoded.slice(sepIdx + 1);

  if (status.mode === "env") {
    const expectedUser = process.env.ADMIN_USERNAME?.trim() ?? "";
    const expectedPass = process.env.ADMIN_PASSWORD ?? "";
    if (constantTimeMatch(providedUser, expectedUser) && constantTimeMatch(providedPass, expectedPass)) {
      next();
      return;
    }
  } else {
    const claimed = getDatabase().getClaimedAdmin();
    if (claimed) {
      const { hashHex } = hashPassword(providedPass, claimed.salt);
      if (constantTimeMatch(providedUser, claimed.username) && constantTimeMatch(hashHex, claimed.password_hash)) {
        next();
        return;
      }
    }
  }

  res.setHeader("WWW-Authenticate", 'Basic realm="LedgerLens History"');
  res.status(401).json({ detail: "Invalid username or password." });
}
