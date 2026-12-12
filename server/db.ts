/**
 * SQLite Persistence Layer using Node 22 built-in `node:sqlite` (`DatabaseSync`).
 * All SQL statements use strictly parameterized `?` placeholders and defensive JSON/type coercion.
 */

import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import type {
  ConfidenceBreakdown,
  DashboardStatsResponse,
  ExtractionMethod,
  InvoiceData,
  InvoiceRecord,
  ValidationReport,
} from "../src/types/invoice.ts";
import {
  cleanFiniteNumber,
  normalizeConfidenceBreakdown,
  normalizeExtractionMethod,
  normalizeInvoiceData,
  normalizeValidationReport,
  normalizeValidationStatus,
} from "./normalize.ts";

const DB_PATH = process.env.DATABASE_PATH || path.resolve(process.cwd(), "data", "invoices.db");

function ensureDbDir(): void {
  const dir = path.dirname(DB_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function safeJsonParse(raw: unknown): unknown {
  if (typeof raw !== "string" || !raw.trim()) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

class InvoiceDatabase {
  private db: DatabaseSync;

  constructor(dbPath: string) {
    ensureDbDir();
    this.db = new DatabaseSync(dbPath);
    this.initSchema();
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS invoices (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        source_filename TEXT NOT NULL,
        extraction_method TEXT NOT NULL,
        raw_text TEXT NOT NULL,
        vendor_name TEXT,
        invoice_number TEXT,
        invoice_date TEXT,
        grand_total REAL,
        currency TEXT,
        extracted_json TEXT NOT NULL,
        validation_json TEXT NOT NULL,
        validation_status TEXT NOT NULL,
        confidence_json TEXT NOT NULL,
        confidence_score REAL NOT NULL,
        ocr_quality_score REAL NOT NULL,
        processing_time_ms INTEGER NOT NULL DEFAULT 0,
        human_approved INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_invoices_number ON invoices(invoice_number);
      CREATE INDEX IF NOT EXISTS idx_invoices_vendor ON invoices(vendor_name);
      CREATE INDEX IF NOT EXISTS idx_invoices_date ON invoices(invoice_date);
      CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices(validation_status);

      CREATE TABLE IF NOT EXISTS admin_credentials (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        username TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        salt TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
    `);
  }

  private rowToRecord(row: Record<string, unknown>): InvoiceRecord {
    const invoiceData = normalizeInvoiceData(safeJsonParse(row.extracted_json));
    const validationReport = normalizeValidationReport(safeJsonParse(row.validation_json));
    const confidence = normalizeConfidenceBreakdown(safeJsonParse(row.confidence_json));

    return {
      id: cleanFiniteNumber(row.id, 0),
      source_filename: String(row.source_filename || "invoice"),
      extraction_method: normalizeExtractionMethod(row.extraction_method),
      raw_text: String(row.raw_text || ""),
      invoice_data: invoiceData,
      validation_report: validationReport,
      confidence,
      processing_time_ms: Math.max(0, Math.round(cleanFiniteNumber(row.processing_time_ms, 0))),
      human_approved: Boolean(row.human_approved),
      created_at: String(row.created_at || ""),
      updated_at: String(row.updated_at || ""),
    };
  }

  public getClaimedAdmin(): { username: string; password_hash: string; salt: string } | null {
    const row = this.db
      .prepare("SELECT username, password_hash, salt FROM admin_credentials WHERE id = 1;")
      .get() as Record<string, unknown> | undefined;
    if (!row) return null;
    return {
      username: String(row.username),
      password_hash: String(row.password_hash),
      salt: String(row.salt),
    };
  }

  public claimAdminCredentials(username: string, passwordHash: string, salt: string): boolean {
    const now = new Date().toISOString();
    const stmt = this.db.prepare(
      "INSERT OR IGNORE INTO admin_credentials (id, username, password_hash, salt, created_at) VALUES (1, ?, ?, ?, ?);"
    );
    const res = stmt.run(username, passwordHash, salt, now);
    return Number(res.changes) > 0;
  }

  public createInvoice(params: {
    sourceFilename: string;
    extractionMethod: ExtractionMethod;
    rawText: string;
    invoiceData: InvoiceData;
    validationReport: ValidationReport;
    confidence: ConfidenceBreakdown;
    processingTimeMs: number;
    humanApproved: boolean;
  }): InvoiceRecord {
    const now = new Date().toISOString();
    const cleanInvoice = normalizeInvoiceData(params.invoiceData);
    const cleanReport = normalizeValidationReport(params.validationReport);
    const cleanConfidence = normalizeConfidenceBreakdown(params.confidence);
    const cleanMethod = normalizeExtractionMethod(params.extractionMethod);
    const cleanTimeMs = Math.max(0, Math.round(cleanFiniteNumber(params.processingTimeMs, 0)));

    const stmt = this.db.prepare(`
      INSERT INTO invoices (
        source_filename, extraction_method, raw_text,
        vendor_name, invoice_number, invoice_date, grand_total, currency,
        extracted_json, validation_json, validation_status,
        confidence_json, confidence_score, ocr_quality_score,
        processing_time_ms, human_approved, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
    `);

    const info = stmt.run(
      String(params.sourceFilename || "invoice"),
      cleanMethod,
      String(params.rawText || ""),
      cleanInvoice.vendor_name,
      cleanInvoice.invoice_number,
      cleanInvoice.invoice_date,
      cleanInvoice.grand_total,
      cleanInvoice.currency,
      JSON.stringify(cleanInvoice),
      JSON.stringify(cleanReport),
      cleanReport.overall_status,
      JSON.stringify(cleanConfidence),
      cleanConfidence.final_confidence_score,
      cleanConfidence.ocr_quality_score,
      cleanTimeMs,
      params.humanApproved ? 1 : 0,
      now,
      now
    );

    const created = this.getInvoiceById(Number(info.lastInsertRowid));
    if (!created) {
      throw new Error("Failed to load newly inserted invoice.");
    }
    return created;
  }

  public getInvoiceById(id: number): InvoiceRecord | null {
    if (!Number.isInteger(id) || id <= 0) return null;
    const row = this.db
      .prepare("SELECT * FROM invoices WHERE id = ?;")
      .get(id) as Record<string, unknown> | undefined;
    return row ? this.rowToRecord(row) : null;
  }

  public updateInvoice(
    id: number,
    params: {
      invoiceData: InvoiceData;
      validationReport: ValidationReport;
      confidence: ConfidenceBreakdown;
      humanApproved: boolean;
    }
  ): InvoiceRecord | null {
    if (!Number.isInteger(id) || id <= 0) return null;
    const now = new Date().toISOString();
    const cleanInvoice = normalizeInvoiceData(params.invoiceData);
    const cleanReport = normalizeValidationReport(params.validationReport);
    const cleanConfidence = normalizeConfidenceBreakdown(params.confidence);

    const stmt = this.db.prepare(`
      UPDATE invoices
      SET vendor_name = ?,
          invoice_number = ?,
          invoice_date = ?,
          grand_total = ?,
          currency = ?,
          extracted_json = ?,
          validation_json = ?,
          validation_status = ?,
          confidence_json = ?,
          confidence_score = ?,
          ocr_quality_score = ?,
          human_approved = ?,
          updated_at = ?
      WHERE id = ?;
    `);

    const res = stmt.run(
      cleanInvoice.vendor_name,
      cleanInvoice.invoice_number,
      cleanInvoice.invoice_date,
      cleanInvoice.grand_total,
      cleanInvoice.currency,
      JSON.stringify(cleanInvoice),
      JSON.stringify(cleanReport),
      cleanReport.overall_status,
      JSON.stringify(cleanConfidence),
      cleanConfidence.final_confidence_score,
      cleanConfidence.ocr_quality_score,
      params.humanApproved ? 1 : 0,
      now,
      id
    );

    if (Number(res.changes) === 0) return null;
    return this.getInvoiceById(id);
  }

  public deleteInvoice(id: number): boolean {
    if (!Number.isInteger(id) || id <= 0) return false;
    const res = this.db.prepare("DELETE FROM invoices WHERE id = ?;").run(id);
    return Number(res.changes) > 0;
  }

  public duplicateInvoiceExists(invoiceNumber: string, excludeId?: number | null): boolean {
    if (typeof invoiceNumber !== "string") return false;
    const cleaned = invoiceNumber.trim().toLowerCase();
    if (!cleaned) return false;

    if (excludeId !== null && excludeId !== undefined && Number.isInteger(excludeId) && excludeId > 0) {
      const row = this.db
        .prepare(
          "SELECT id FROM invoices WHERE LOWER(TRIM(COALESCE(invoice_number, ''))) = ? AND id != ? LIMIT 1;"
        )
        .get(cleaned, excludeId);
      return Boolean(row);
    }

    const row = this.db
      .prepare(
        "SELECT id FROM invoices WHERE LOWER(TRIM(COALESCE(invoice_number, ''))) = ? LIMIT 1;"
      )
      .get(cleaned);
    return Boolean(row);
  }

  public searchHistory(filters: {
    vendor?: string;
    invoiceNumber?: string;
    date?: string;
    limit?: number;
    offset?: number;
  }): { total: number; items: InvoiceRecord[] } {
    const clauses: string[] = [];
    const params: Array<string | number> = [];

    if (typeof filters.vendor === "string" && filters.vendor.trim()) {
      clauses.push("LOWER(COALESCE(vendor_name, '')) LIKE ?");
      params.push(`%${filters.vendor.trim().toLowerCase()}%`);
    }
    if (typeof filters.invoiceNumber === "string" && filters.invoiceNumber.trim()) {
      clauses.push("LOWER(COALESCE(invoice_number, '')) LIKE ?");
      params.push(`%${filters.invoiceNumber.trim().toLowerCase()}%`);
    }
    if (typeof filters.date === "string" && filters.date.trim()) {
      clauses.push("COALESCE(invoice_date, '') LIKE ?");
      params.push(`%${filters.date.trim()}%`);
    }

    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
    const countRow = this.db
      .prepare(`SELECT COUNT(*) AS cnt FROM invoices ${whereSql};`)
      .get(...params) as { cnt: number } | undefined;

    const rawLimit = cleanFiniteNumber(filters.limit, 100);
    const rawOffset = cleanFiniteNumber(filters.offset, 0);
    const limit = Math.min(500, Math.max(1, Math.floor(rawLimit)));
    const offset = Math.max(0, Math.floor(rawOffset));

    const rows = this.db
      .prepare(`SELECT * FROM invoices ${whereSql} ORDER BY id DESC LIMIT ? OFFSET ?;`)
      .all(...params, limit, offset) as Array<Record<string, unknown>>;

    return {
      total: cleanFiniteNumber(countRow?.cnt, 0),
      items: rows.map((r) => this.rowToRecord(r)),
    };
  }

  public getDashboardStats(): DashboardStatsResponse {
    const rows = this.db
      .prepare(
        `SELECT id, invoice_number, vendor_name, validation_status,
                validation_json, confidence_score, processing_time_ms
         FROM invoices ORDER BY id DESC;`
      )
      .all() as Array<Record<string, unknown>>;

    const total = rows.length;
    if (total === 0) {
      return {
        total_invoices: 0,
        correct_invoices: 0,
        incorrect_invoices: 0,
        warning_invoices: 0,
        average_confidence: 0,
        average_processing_time_ms: 0,
        validation_failure_breakdown: {},
        status_distribution: { PASS: 0, WARNING: 0, FAIL: 0 },
        recent_confidence_trend: [],
      };
    }

    let correct = 0;
    let incorrect = 0;
    let warning = 0;
    let confSum = 0;
    let timeSum = 0;
    const failureCounts: Record<string, number> = {};

    for (const row of rows) {
      const status = normalizeValidationStatus(row.validation_status, "WARNING");
      if (status === "PASS") correct += 1;
      else if (status === "FAIL") incorrect += 1;
      else warning += 1;

      confSum += cleanFiniteNumber(row.confidence_score, 0);
      timeSum += cleanFiniteNumber(row.processing_time_ms, 0);

      const report = normalizeValidationReport(safeJsonParse(row.validation_json));
      for (const rule of report.rules) {
        if (rule.status === "FAIL") {
          failureCounts[rule.rule_name] = (failureCounts[rule.rule_name] ?? 0) + 1;
        }
      }
    }

    const recentTrend = rows
      .slice(0, 15)
      .reverse()
      .map((r) => {
        const conf = cleanFiniteNumber(r.confidence_score, 0);
        return {
          id: cleanFiniteNumber(r.id, 0),
          label: String(r.invoice_number || `#${r.id}`),
          vendor: String(r.vendor_name || "Unknown"),
          confidence: Number(conf.toFixed(2)),
          status: normalizeValidationStatus(r.validation_status, "WARNING"),
        };
      });

    return {
      total_invoices: total,
      correct_invoices: correct,
      incorrect_invoices: incorrect,
      warning_invoices: warning,
      average_confidence: Number((confSum / total).toFixed(2)),
      average_processing_time_ms: Number((timeSum / total).toFixed(2)),
      validation_failure_breakdown: failureCounts,
      status_distribution: { PASS: correct, WARNING: warning, FAIL: incorrect },
      recent_confidence_trend: recentTrend,
    };
  }
}

let singletonDb: InvoiceDatabase | null = null;

export function getDatabase(): InvoiceDatabase {
  if (!singletonDb) {
    singletonDb = new InvoiceDatabase(DB_PATH);
  }
  return singletonDb;
}
