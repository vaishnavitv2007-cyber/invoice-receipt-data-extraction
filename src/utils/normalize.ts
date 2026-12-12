/**
 * Frontend Defensive Data Normalizers & Safe Formatters.
 * Guarantees:
 *   - `items` is always an array.
 *   - Numeric values are finite numbers or `null` (never `NaN`/`Infinity`).
 *   - Formatting helpers never throw `.toFixed()` TypeErrors.
 */

import type {
  AuthStatusResponse,
  ConfidenceBreakdown,
  ConfidenceTrendPoint,
  DashboardStatsResponse,
  ExtractionMethod,
  ExtractionResponse,
  HistoryResponse,
  InvoiceData,
  InvoiceItem,
  InvoiceRecord,
  ValidateResponse,
  ValidationReport,
  ValidationRuleResult,
  ValidationStatus,
} from "../types/invoice";

const VALID_METHODS = new Set<ExtractionMethod>([
  "pdfplumber",
  "tesseract",
  "gemini_vision",
  "pasted_text",
]);

const VALID_STATUSES = new Set<ValidationStatus>(["PASS", "FAIL", "WARNING"]);

export function safeNullableString(value: unknown): string | null {
  if (value === null || value === undefined || typeof value === "object") return null;
  const text = String(value).trim();
  return text.length > 0 ? text : null;
}

export function safeNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "" || typeof value === "boolean") {
    return null;
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value === "string") {
    const cleaned = value.trim().replace(/,/g, "");
    if (!cleaned || !/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function safeFiniteNumber(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number(value.trim());
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

export function formatDecimal(
  value: unknown,
  decimals = 2,
  fallback = "null"
): string {
  const num = safeNullableNumber(value);
  if (num === null) return fallback;
  return num.toFixed(decimals);
}

export function formatPercent(value: unknown, decimals = 1): string {
  const num = Math.max(0, Math.min(100, safeFiniteNumber(value, 0)));
  return `${num.toFixed(decimals)}%`;
}

export function normalizeExtractionMethod(value: unknown): ExtractionMethod {
  if (typeof value === "string" && VALID_METHODS.has(value as ExtractionMethod)) {
    return value as ExtractionMethod;
  }
  return "pasted_text";
}

export function normalizeValidationStatus(
  value: unknown,
  fallback: ValidationStatus = "WARNING"
): ValidationStatus {
  if (typeof value === "string" && VALID_STATUSES.has(value as ValidationStatus)) {
    return value as ValidationStatus;
  }
  return fallback;
}

export function normalizeInvoiceItem(raw: unknown): InvoiceItem {
  const obj =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  return {
    name: safeNullableString(obj.name),
    quantity: safeNullableNumber(obj.quantity),
    unit_price: safeNullableNumber(obj.unit_price),
    amount: safeNullableNumber(obj.amount),
  };
}

export function normalizeInvoiceData(raw: unknown): InvoiceData {
  const obj =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};

  const items = Array.isArray(obj.items) ? obj.items.map(normalizeInvoiceItem) : [];
  const currency = safeNullableString(obj.currency);

  return {
    vendor_name: safeNullableString(obj.vendor_name),
    vendor_address: safeNullableString(obj.vendor_address),
    gst_number: safeNullableString(obj.gst_number),
    invoice_number: safeNullableString(obj.invoice_number),
    invoice_date: safeNullableString(obj.invoice_date),
    due_date: safeNullableString(obj.due_date),
    customer_name: safeNullableString(obj.customer_name),
    currency: currency ? currency.toUpperCase() : null,
    subtotal: safeNullableNumber(obj.subtotal),
    tax: safeNullableNumber(obj.tax),
    tax_rate_percent: safeNullableNumber(obj.tax_rate_percent),
    is_tax_inclusive: Boolean(obj.is_tax_inclusive),
    discount: safeNullableNumber(obj.discount),
    shipping: safeNullableNumber(obj.shipping),
    grand_total: safeNullableNumber(obj.grand_total),
    purchase_order_number: safeNullableString(obj.purchase_order_number),
    payment_method: safeNullableString(obj.payment_method),
    items,
  };
}

export function normalizeValidationReport(raw: unknown): ValidationReport {
  const obj =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};

  const rules: ValidationRuleResult[] = Array.isArray(obj.rules)
    ? obj.rules.map((entry, idx) => {
        const r =
          entry && typeof entry === "object" ? (entry as Record<string, unknown>) : {};
        return {
          rule_id: safeNullableString(r.rule_id) ?? `R${String(idx + 1).padStart(2, "0")}`,
          rule_name: safeNullableString(r.rule_name) ?? "Validation Check",
          status: normalizeValidationStatus(r.status, "WARNING"),
          message: safeNullableString(r.message) ?? "No details recorded.",
          field_name: safeNullableString(r.field_name),
        };
      })
    : [];

  const passedCount = safeFiniteNumber(
    obj.passed_count,
    rules.filter((r) => r.status === "PASS").length
  );
  const warningCount = safeFiniteNumber(
    obj.warning_count,
    rules.filter((r) => r.status === "WARNING").length
  );
  const failedCount = safeFiniteNumber(
    obj.failed_count,
    rules.filter((r) => r.status === "FAIL").length
  );

  return {
    overall_status: normalizeValidationStatus(
      obj.overall_status,
      failedCount > 0 ? "FAIL" : warningCount > 0 ? "WARNING" : "PASS"
    ),
    passed_count: passedCount,
    warning_count: warningCount,
    failed_count: failedCount,
    rules,
  };
}

export function normalizeConfidenceBreakdown(raw: unknown): ConfidenceBreakdown {
  const obj =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};

  const clamp = (v: unknown) => Math.max(0, Math.min(100, safeFiniteNumber(v, 0)));
  const ocr = clamp(obj.ocr_quality_score);
  const comp = clamp(obj.field_completeness_score);
  const rules = clamp(obj.validation_rules_score);
  const finalScore = clamp(obj.final_confidence_score);

  return {
    ocr_quality_score: ocr,
    field_completeness_score: comp,
    validation_rules_score: rules,
    final_confidence_score: finalScore,
    formula_explanation:
      safeNullableString(obj.formula_explanation) ??
      `(0.40 × ${ocr.toFixed(2)}% OCR) + (0.40 × ${comp.toFixed(2)}% Completeness) + (0.20 × ${rules.toFixed(2)}% Rules Passed) = ${finalScore.toFixed(2)}%`,
    is_heuristic_note:
      safeNullableString(obj.is_heuristic_note) ??
      "This confidence score is a deterministic heuristic (40% OCR Quality + 40% Field Completeness + 20% Validation Rules Passed), NOT a machine learning probability.",
  };
}

export function normalizeExtractionResponse(raw: unknown): ExtractionResponse {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("Server returned an invalid extraction response.");
  }
  const obj = raw as Record<string, unknown>;
  if (!obj.extracted_data || typeof obj.extracted_data !== "object") {
    throw new Error("Extraction response is missing extracted invoice data.");
  }

  return {
    source_filename: safeNullableString(obj.source_filename) ?? "invoice",
    extraction_method: normalizeExtractionMethod(obj.extraction_method),
    ocr_quality_score: Math.max(0, Math.min(100, safeFiniteNumber(obj.ocr_quality_score, 0))),
    raw_text: typeof obj.raw_text === "string" ? obj.raw_text : "",
    extracted_data: normalizeInvoiceData(obj.extracted_data),
    validation_report: normalizeValidationReport(obj.validation_report),
    confidence: normalizeConfidenceBreakdown(obj.confidence),
    processing_time_ms: Math.max(0, Math.round(safeFiniteNumber(obj.processing_time_ms, 0))),
    preview_data_url:
      typeof obj.preview_data_url === "string" && obj.preview_data_url.startsWith("data:")
        ? obj.preview_data_url
        : null,
  };
}

export function normalizeValidateResponse(raw: unknown): ValidateResponse {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("Server returned an invalid validation response.");
  }
  const obj = raw as Record<string, unknown>;
  return {
    invoice_data: normalizeInvoiceData(obj.invoice_data),
    validation_report: normalizeValidationReport(obj.validation_report),
    confidence: normalizeConfidenceBreakdown(obj.confidence),
  };
}

export function normalizeInvoiceRecord(raw: unknown): InvoiceRecord {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("Server returned an invalid invoice record.");
  }
  const obj = raw as Record<string, unknown>;
  return {
    id: Math.max(0, Math.floor(safeFiniteNumber(obj.id, 0))),
    source_filename: safeNullableString(obj.source_filename) ?? "invoice",
    extraction_method: normalizeExtractionMethod(obj.extraction_method),
    raw_text: typeof obj.raw_text === "string" ? obj.raw_text : "",
    invoice_data: normalizeInvoiceData(obj.invoice_data),
    validation_report: normalizeValidationReport(obj.validation_report),
    confidence: normalizeConfidenceBreakdown(obj.confidence),
    processing_time_ms: Math.max(0, Math.round(safeFiniteNumber(obj.processing_time_ms, 0))),
    human_approved: Boolean(obj.human_approved),
    created_at: typeof obj.created_at === "string" ? obj.created_at : "",
    updated_at: typeof obj.updated_at === "string" ? obj.updated_at : "",
  };
}

export function normalizeHistoryResponse(raw: unknown): HistoryResponse {
  const obj =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  const items = Array.isArray(obj.items)
    ? obj.items.map((item) => normalizeInvoiceRecord(item))
    : [];
  return {
    total: Math.max(items.length, Math.floor(safeFiniteNumber(obj.total, items.length))),
    items,
  };
}

export function normalizeDashboardStats(raw: unknown): DashboardStatsResponse {
  const obj =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};

  const statusRaw =
    obj.status_distribution && typeof obj.status_distribution === "object"
      ? (obj.status_distribution as Record<string, unknown>)
      : {};

  const breakdownRaw =
    obj.validation_failure_breakdown && typeof obj.validation_failure_breakdown === "object"
      ? (obj.validation_failure_breakdown as Record<string, unknown>)
      : {};

  const failureBreakdown: Record<string, number> = {};
  for (const [k, v] of Object.entries(breakdownRaw)) {
    const count = safeFiniteNumber(v, 0);
    if (count >= 0) failureBreakdown[k] = count;
  }

  const trend: ConfidenceTrendPoint[] = Array.isArray(obj.recent_confidence_trend)
    ? obj.recent_confidence_trend.map((pt, idx) => {
        const p = pt && typeof pt === "object" ? (pt as Record<string, unknown>) : {};
        return {
          id: safeFiniteNumber(p.id, idx + 1),
          label: safeNullableString(p.label) ?? `#${idx + 1}`,
          vendor: safeNullableString(p.vendor) ?? "Unknown",
          confidence: Math.max(0, Math.min(100, safeFiniteNumber(p.confidence, 0))),
          status: normalizeValidationStatus(p.status, "WARNING"),
        };
      })
    : [];

  return {
    total_invoices: Math.max(0, Math.floor(safeFiniteNumber(obj.total_invoices, 0))),
    correct_invoices: Math.max(0, Math.floor(safeFiniteNumber(obj.correct_invoices, 0))),
    incorrect_invoices: Math.max(0, Math.floor(safeFiniteNumber(obj.incorrect_invoices, 0))),
    warning_invoices: Math.max(0, Math.floor(safeFiniteNumber(obj.warning_invoices, 0))),
    average_confidence: Math.max(0, Math.min(100, safeFiniteNumber(obj.average_confidence, 0))),
    average_processing_time_ms: Math.max(
      0,
      safeFiniteNumber(obj.average_processing_time_ms, 0)
    ),
    validation_failure_breakdown: failureBreakdown,
    status_distribution: {
      PASS: Math.max(0, safeFiniteNumber(statusRaw.PASS, 0)),
      WARNING: Math.max(0, safeFiniteNumber(statusRaw.WARNING, 0)),
      FAIL: Math.max(0, safeFiniteNumber(statusRaw.FAIL, 0)),
    },
    recent_confidence_trend: trend,
  };
}

export function normalizeAuthStatus(raw: unknown): AuthStatusResponse {
  const obj =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  const mode =
    obj.mode === "env" || obj.mode === "claimed" || obj.mode === "unclaimed"
      ? obj.mode
      : "env";
  return {
    configured: Boolean(obj.configured),
    mode,
  };
}
