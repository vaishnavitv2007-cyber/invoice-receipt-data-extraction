/**
 * Express + Vite Full-Stack Server Entrypoint (Port 3000).
 *
 * Exposes all REST API endpoints under `/api/*`, enforces security controls
 * (CORS allowlist, HTTP Basic Auth on history/delete, safe error handling),
 * guarantees valid JSON responses on every API path, and serves the React SPA.
 */

import "dotenv/config";
import path from "node:path";
import express, { type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import { createServer as createViteServer } from "vite";
import { claimInitialAdmin, getAuthStatus, requireBasicAuth } from "./server/auth.ts";
import { calculateConfidenceScore } from "./server/confidence.ts";
import { getDatabase } from "./server/db.ts";
import { exportRecordToCsv } from "./server/export.ts";
import {
  AppHttpError,
  getGeminiModel,
  runFileExtractionPipeline,
  runTextExtractionPipeline,
} from "./server/extractor.ts";
import {
  cleanFiniteNumber,
  normalizeExtractionMethod,
  normalizeInvoiceData,
} from "./server/normalize.ts";
import { validateInvoice } from "./server/validator.ts";

function parsePositiveIntEnv(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const cleaned = raw.trim().replace(/^["']|["']$/g, "");
  if (!/^\d+$/.test(cleaned)) return fallback;
  const parsed = Number.parseInt(cleaned, 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function resolveServerPort(): number {
  const portArgIdx = process.argv.indexOf("--port");
  if (portArgIdx !== -1 && process.argv[portArgIdx + 1]) {
    const cliPort = parsePositiveIntEnv(process.argv[portArgIdx + 1], 0);
    if (cliPort > 0) return cliPort;
  }
  const envPort = parsePositiveIntEnv(process.env.PORT, 0);
  const nginxPort = parsePositiveIntEnv(process.env.NGINX_PORT, 0);
  const defaultAppPort = parsePositiveIntEnv(process.env.DEFAULT_APP_PORT, 3000);
  // If NGINX listens on PORT (e.g. 8080) and proxies to DEFAULT_APP_PORT (3000), bind DEFAULT_APP_PORT
  if (envPort > 0 && nginxPort > 0 && envPort === nginxPort) {
    return defaultAppPort;
  }
  return envPort > 0 ? envPort : defaultAppPort;
}

const PORT = resolveServerPort();
const MAX_FILE_SIZE_MB = parsePositiveIntEnv(process.env.MAX_FILE_SIZE_MB, 10);
const MAX_UPLOAD_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024 + 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize:
      Number.isSafeInteger(MAX_UPLOAD_BYTES) && MAX_UPLOAD_BYTES > 0
        ? MAX_UPLOAD_BYTES
        : 10 * 1024 * 1024 + 1024,
  },
});

function isAllowedCorsOrigin(origin: string, req: Request): boolean {
  const normalized = origin.trim().replace(/\/+$/, "");
  const extraCors = (process.env.CORS_ORIGINS || "")
    .split(",")
    .map((s) => s.trim().replace(/\/+$/, ""))
    .filter(Boolean);

  const allowed = [
    process.env.APP_URL?.replace(/\/+$/, ""),
    process.env.FRONTEND_URL?.replace(/\/+$/, ""),
    `http://localhost:${PORT}`,
    `http://127.0.0.1:${PORT}`,
    ...extraCors,
  ].filter(Boolean) as string[];

  if (allowed.includes(normalized)) return true;

  try {
    const originHost = new URL(normalized).host.toLowerCase();
    const forwardedHost = String(req.headers["x-forwarded-host"] || req.headers.host || "")
      .split(",")[0]
      .trim()
      .toLowerCase();
    if (forwardedHost && originHost === forwardedHost) {
      return true;
    }
    if (
      originHost.endsWith(".run.app") ||
      originHost === "aistudio.google.com" ||
      originHost === "makersuite.google.com"
    ) {
      return true;
    }
  } catch {
    return false;
  }

  return false;
}

async function startServer() {
  const app = express();
  app.set("trust proxy", true);
  const db = getDatabase();

  app.use(express.json({ limit: "2mb" }));

  // CORS middleware supporting AI Studio Preview, Cloud Run forwarded hosts, and configured origins
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && isAllowedCorsOrigin(origin, req)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Vary", "Origin");
      res.setHeader("Access-Control-Allow-Credentials", "true");
      res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");
      res.setHeader(
        "Access-Control-Allow-Headers",
        "Authorization,Content-Type,Accept,X-Requested-With"
      );
      res.setHeader("Access-Control-Max-Age", "600");
    }
    if (req.method === "OPTIONS") {
      res.sendStatus(204);
      return;
    }
    next();
  });

  // --- Health & Auth Bootstrap Endpoints ---
  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", model: getGeminiModel() });
  });

  app.get("/api/auth/status", (_req, res, next) => {
    try {
      res.json(getAuthStatus());
    } catch (err) {
      next(err);
    }
  });

  app.post("/api/auth/setup", (req, res, next) => {
    try {
      const username = typeof req.body?.username === "string" ? req.body.username.trim() : "";
      const password = typeof req.body?.password === "string" ? req.body.password : "";
      if (username.length < 3 || password.length < 6) {
        res.status(400).json({
          detail: "Username must be at least 3 characters and password at least 6 characters.",
        });
        return;
      }
      const ok = claimInitialAdmin(username, password);
      if (!ok) {
        res.status(409).json({ detail: "Admin credentials are already configured." });
        return;
      }
      res.status(201).json({ message: "Admin credentials configured successfully." });
    } catch (err) {
      next(err);
    }
  });

  // --- POST /api/extract ---
  app.post(
    "/api/extract",
    (req, res, next) => {
      upload.single("file")(req, res, (uploadErr) => {
        if (uploadErr) {
          // Drain unread multipart stream before replying so proxies/browsers don't see TCP RST
          if (!req.readableEnded) {
            req.resume();
          }
          next(uploadErr);
          return;
        }
        next();
      });
    },
    async (req, res, next) => {
    const startMs = Date.now();
    try {
      const file = req.file;
      const rawText = typeof req.body?.raw_text === "string" ? req.body.raw_text : "";

      if (!file && !rawText.trim()) {
        throw new AppHttpError(
          400,
          "Provide either an invoice file (PDF/PNG/JPG/JPEG) or pasted invoice text."
        );
      }

      const extracted = file
        ? await runFileExtractionPipeline(file.buffer, file.originalname)
        : await runTextExtractionPipeline(rawText);

      const cleanInvoice = normalizeInvoiceData(extracted.invoiceData);
      const validationReport = validateInvoice(cleanInvoice);
      const confidence = calculateConfidenceScore(
        extracted.ocrQualityScore,
        cleanInvoice,
        validationReport
      );
      const processingTimeMs = Math.max(1, Date.now() - startMs);

      res.json({
        source_filename: extracted.sourceFilename,
        extraction_method: extracted.extractionMethod,
        ocr_quality_score: extracted.ocrQualityScore,
        raw_text: extracted.rawText,
        extracted_data: cleanInvoice,
        validation_report: validationReport,
        confidence,
        processing_time_ms: processingTimeMs,
        preview_data_url: extracted.previewDataUrl,
      });
    } catch (err) {
      next(err);
    }
  });

  // --- POST /api/validate ---
  app.post("/api/validate", (req, res, next) => {
    try {
      const rawData = req.body?.invoice_data;
      if (!rawData || typeof rawData !== "object" || Array.isArray(rawData)) {
        throw new AppHttpError(400, "Missing invoice_data object.");
      }
      const invoiceData = normalizeInvoiceData(rawData);
      const ocrScore = Math.max(0, Math.min(100, cleanFiniteNumber(req.body?.ocr_quality_score, 100)));
      const rawExcludeId = Number(req.body?.exclude_invoice_id);
      const excludeId =
        Number.isInteger(rawExcludeId) && rawExcludeId > 0 ? rawExcludeId : null;

      const report = validateInvoice(invoiceData, excludeId);
      const confidence = calculateConfidenceScore(ocrScore, invoiceData, report);
      res.json({
        invoice_data: invoiceData,
        validation_report: report,
        confidence,
      });
    } catch (err) {
      next(err);
    }
  });

  // --- POST /api/invoices ---
  app.post("/api/invoices", (req, res, next) => {
    try {
      const body = req.body ?? {};
      if (!body.invoice_data || typeof body.invoice_data !== "object" || Array.isArray(body.invoice_data)) {
        throw new AppHttpError(400, "Missing invoice_data payload.");
      }
      const invoiceData = normalizeInvoiceData(body.invoice_data);
      const ocrScore = Math.max(0, Math.min(100, cleanFiniteNumber(body.ocr_quality_score, 100)));
      const report = validateInvoice(invoiceData);
      const confidence = calculateConfidenceScore(ocrScore, invoiceData, report);

      const created = db.createInvoice({
        sourceFilename: String(body.source_filename || "invoice"),
        extractionMethod: normalizeExtractionMethod(body.extraction_method),
        rawText: typeof body.raw_text === "string" ? body.raw_text : "",
        invoiceData,
        validationReport: report,
        confidence,
        processingTimeMs: Math.max(0, Math.round(cleanFiniteNumber(body.processing_time_ms, 0))),
        humanApproved: Boolean(body.human_approved),
      });

      res.status(201).json(created);
    } catch (err) {
      next(err);
    }
  });

  // --- PUT /api/invoice/:id ---
  app.put("/api/invoice/:id", (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        throw new AppHttpError(400, "Invalid invoice ID.");
      }
      const existing = db.getInvoiceById(id);
      if (!existing) {
        throw new AppHttpError(404, `Invoice with ID ${id} was not found.`);
      }

      const rawData = req.body?.invoice_data;
      if (!rawData || typeof rawData !== "object" || Array.isArray(rawData)) {
        throw new AppHttpError(400, "Missing invoice_data payload.");
      }
      const invoiceData = normalizeInvoiceData(rawData);
      const ocrScore = Math.max(
        0,
        Math.min(
          100,
          cleanFiniteNumber(req.body?.ocr_quality_score, existing.confidence.ocr_quality_score)
        )
      );

      const report = validateInvoice(invoiceData, id);
      const confidence = calculateConfidenceScore(ocrScore, invoiceData, report);

      const updated = db.updateInvoice(id, {
        invoiceData,
        validationReport: report,
        confidence,
        humanApproved: Boolean(req.body?.human_approved),
      });

      if (!updated) {
        throw new AppHttpError(404, `Invoice with ID ${id} was not found.`);
      }
      res.json(updated);
    } catch (err) {
      next(err);
    }
  });

  // --- GET /api/history (Protected by HTTP Basic Auth) ---
  app.get("/api/history", requireBasicAuth, (req, res, next) => {
    try {
      const limit = req.query.limit !== undefined ? cleanFiniteNumber(req.query.limit, 100) : 100;
      const offset = req.query.offset !== undefined ? cleanFiniteNumber(req.query.offset, 0) : 0;

      const result = db.searchHistory({
        vendor: typeof req.query.vendor === "string" ? req.query.vendor : undefined,
        invoiceNumber:
          typeof req.query.invoice_number === "string" ? req.query.invoice_number : undefined,
        date: typeof req.query.date === "string" ? req.query.date : undefined,
        limit,
        offset,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  // --- GET /api/invoice/:id ---
  app.get("/api/invoice/:id", (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        throw new AppHttpError(400, "Invalid invoice ID.");
      }
      const record = db.getInvoiceById(id);
      if (!record) {
        throw new AppHttpError(404, `Invoice with ID ${id} was not found.`);
      }
      res.json(record);
    } catch (err) {
      next(err);
    }
  });

  // --- DELETE /api/invoice/:id (Protected by HTTP Basic Auth) ---
  app.delete("/api/invoice/:id", requireBasicAuth, (req, res, next) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        throw new AppHttpError(400, "Invalid invoice ID.");
      }
      const deleted = db.deleteInvoice(id);
      if (!deleted) {
        throw new AppHttpError(404, `Invoice with ID ${id} was not found.`);
      }
      res.json({ message: `Invoice ${id} deleted successfully.`, id });
    } catch (err) {
      next(err);
    }
  });

  // --- GET /api/invoice/:id/export/:fmt ---
  app.get("/api/invoice/:id/export/:fmt", (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const fmt = req.params.fmt;
      if (!Number.isInteger(id) || id <= 0 || (fmt !== "json" && fmt !== "csv")) {
        throw new AppHttpError(400, "Invalid export parameters.");
      }
      const record = db.getInvoiceById(id);
      if (!record) {
        throw new AppHttpError(404, `Invoice with ID ${id} was not found.`);
      }
      if (record.validation_report.overall_status === "FAIL" && !record.human_approved) {
        throw new AppHttpError(
          409,
          "Export blocked: This invoice failed validation and requires explicit human approval before export."
        );
      }

      const safeSlug = (record.invoice_data.invoice_number || `invoice_${record.id}`).replace(
        /[^A-Za-z0-9_-]/g,
        "_"
      );

      if (fmt === "json") {
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.setHeader("Content-Disposition", `attachment; filename="${safeSlug}.json"`);
        res.send(JSON.stringify(record, null, 2));
        return;
      }

      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="${safeSlug}.csv"`);
      res.send(exportRecordToCsv(record));
    } catch (err) {
      next(err);
    }
  });

  // --- GET /api/dashboard/stats ---
  app.get("/api/dashboard/stats", (_req, res, next) => {
    try {
      res.json(db.getDashboardStats());
    } catch (err) {
      next(err);
    }
  });

  // Ensure unmatched /api/* endpoints always return valid JSON 404 (never Vite HTML fallback)
  app.all("/api/*", (_req, res) => {
    res.status(404).json({ detail: "API endpoint not found." });
  });

  // Global safe API error handler (never leaks stack traces)
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof SyntaxError && "body" in err) {
      res.status(400).json({ detail: "Malformed JSON request body." });
      return;
    }

    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") {
        res.status(413).json({
          detail: `File exceeds maximum allowed size of ${MAX_FILE_SIZE_MB} MB.`,
        });
        return;
      }
      res.status(400).json({ detail: `File upload error: ${err.message}` });
      return;
    }

    if (err instanceof AppHttpError) {
      res.status(err.statusCode).json({ detail: err.message });
      return;
    }

    console.error("Unhandled API error:", err);
    res.status(500).json({ detail: "An unexpected internal server error occurred." });
  });

  // Mount Vite in development, or serve built assets in production
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  const server = app.listen(PORT, "0.0.0.0", () => {
    console.log(`LedgerLens server running on http://0.0.0.0:${PORT}`);
  });

  // Keep-alive & request timeouts aligned above NGINX proxy timeouts to prevent upstream ECONNRESET
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;
  server.requestTimeout = 240_000;
}

process.on("unhandledRejection", (reason) => {
  console.error("Unhandled promise rejection intercepted:", reason);
});

process.on("uncaughtException", (err) => {
  console.error("Uncaught server exception intercepted:", err);
});

startServer().catch((err) => {
  console.error("Fatal server startup error:", err);
  process.exit(1);
});
