/**
 * Canonical Server-Side Data Normalizers.
 * Guarantees:
 *   - `items` is always an array of normalized line items.
 *   - Monetary & numeric fields are finite numbers or `null` (never `NaN`/`Infinity`).
 *   - Empty/whitespace strings become `null`.
 */

import type {
  ConfidenceBreakdown,
  ExtractionMethod,
  InvoiceData,
  InvoiceItem,
  ValidationReport,
  ValidationRuleResult,
  ValidationStatus,
} from "../src/types/invoice.ts";

const VALID_EXTRACTION_METHODS = new Set<ExtractionMethod>([
  "pdfplumber",
  "tesseract",
  "gemini_vision",
  "pasted_text",
]);

const VALID_STATUSES = new Set<ValidationStatus>(["PASS", "FAIL", "WARNING"]);

export function cleanNullableString(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "object") return null;
  const text = String(value).trim();
  return text.length > 0 ? text : null;
}

export function cleanNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "" || typeof value === "boolean") {
    return null;
  }
  if (typeof value === "number") {
    return Number.isFinite(value) && value >= 0 ? value : null;
  }
  if (typeof value === "string") {
    const cleaned = value.trim().replace(/,/g, "");
    if (!cleaned || !/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  }
  return null;
}

export function cleanFiniteNumber(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number(value.trim());
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

export function normalizeExtractionMethod(value: unknown): ExtractionMethod {
  if (typeof value === "string" && VALID_EXTRACTION_METHODS.has(value as ExtractionMethod)) {
    return value as ExtractionMethod;
  }
  return "pasted_text";
}

export function normalizeValidationStatus(value: unknown, fallback: ValidationStatus = "WARNING"): ValidationStatus {
  if (typeof value === "string" && VALID_STATUSES.has(value as ValidationStatus)) {
    return value as ValidationStatus;
  }
  return fallback;
}

export function normalizeInvoiceItem(raw: unknown): InvoiceItem {
  const obj = raw && typeof raw === "object" && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {};
  return {
    name: cleanNullableString(obj.name),
    quantity: cleanNullableNumber(obj.quantity),
    unit_price: cleanNullableNumber(obj.unit_price),
    amount: cleanNullableNumber(obj.amount),
  };
}

export function normalizeInvoiceData(raw: unknown): InvoiceData {
  const obj = raw && typeof raw === "object" && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {};

  const rawItems = Array.isArray(obj.items) ? obj.items : [];
  const items = rawItems
    .map(normalizeInvoiceItem)
    .filter(
      (item) =>
        item.name !== null ||
        item.quantity !== null ||
        item.unit_price !== null ||
        item.amount !== null
    );

  const currency = cleanNullableString(obj.currency);

  return {
    vendor_name: cleanNullableString(obj.vendor_name),
    vendor_address: cleanNullableString(obj.vendor_address),
    gst_number: cleanNullableString(obj.gst_number),
    invoice_number: cleanNullableString(obj.invoice_number),
    invoice_date: cleanNullableString(obj.invoice_date),
    due_date: cleanNullableString(obj.due_date),
    customer_name: cleanNullableString(obj.customer_name),
    currency: currency ? currency.toUpperCase() : null,
    subtotal: cleanNullableNumber(obj.subtotal),
    tax: cleanNullableNumber(obj.tax),
    tax_rate_percent: cleanNullableNumber(obj.tax_rate_percent),
    is_tax_inclusive: Boolean(obj.is_tax_inclusive),
    discount: cleanNullableNumber(obj.discount),
    shipping: cleanNullableNumber(obj.shipping),
    grand_total: cleanNullableNumber(obj.grand_total),
    purchase_order_number: cleanNullableString(obj.purchase_order_number),
    payment_method: cleanNullableString(obj.payment_method),
    items,
  };
}

export function normalizeValidationReport(raw: unknown): ValidationReport {
  const obj = raw && typeof raw === "object" && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {};

  const rulesRaw = Array.isArray(obj.rules) ? obj.rules : [];
  const rules: ValidationRuleResult[] = rulesRaw.map((entry, idx) => {
    const r = entry && typeof entry === "object" ? (entry as Record<string, unknown>) : {};
    return {
      rule_id: cleanNullableString(r.rule_id) ?? `R${String(idx + 1).padStart(2, "0")}`,
      rule_name: cleanNullableString(r.rule_name) ?? "Validation Check",
      status: normalizeValidationStatus(r.status, "WARNING"),
      message: cleanNullableString(r.message) ?? "No details recorded.",
      field_name: cleanNullableString(r.field_name),
    };
  });

  const passedCount = cleanFiniteNumber(
    obj.passed_count,
    rules.filter((r) => r.status === "PASS").length
  );
  const warningCount = cleanFiniteNumber(
    obj.warning_count,
    rules.filter((r) => r.status === "WARNING").length
  );
  const failedCount = cleanFiniteNumber(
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
  const obj = raw && typeof raw === "object" && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {};

  const clampPct = (v: unknown) =>
    Number(Math.max(0, Math.min(100, cleanFiniteNumber(v, 0))).toFixed(2));

  const ocr = clampPct(obj.ocr_quality_score);
  const completeness = clampPct(obj.field_completeness_score);
  const rules = clampPct(obj.validation_rules_score);
  const finalScore = clampPct(obj.final_confidence_score);

  return {
    ocr_quality_score: ocr,
    field_completeness_score: completeness,
    validation_rules_score: rules,
    final_confidence_score: finalScore,
    formula_explanation:
      cleanNullableString(obj.formula_explanation) ??
      `(0.40 × ${ocr.toFixed(2)}% OCR) + (0.40 × ${completeness.toFixed(2)}% Completeness) + (0.20 × ${rules.toFixed(2)}% Rules Passed) = ${finalScore.toFixed(2)}%`,
    is_heuristic_note:
      cleanNullableString(obj.is_heuristic_note) ??
      "This confidence score is a deterministic heuristic (40% OCR Quality + 40% Field Completeness + 20% Validation Rules Passed), NOT a machine learning probability.",
  };
}
