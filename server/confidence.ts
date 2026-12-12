/**
 * Documented Heuristic Confidence Score Calculator.
 * Formula: 0.40 * OCR Quality + 0.40 * Field Completeness + 0.20 * Validation Rules Passed
 * Explicitly documented as an engineering heuristic, NOT an ML probability.
 */

import type {
  ConfidenceBreakdown,
  InvoiceData,
  ValidationReport,
} from "../src/types/invoice.ts";
import { cleanFiniteNumber, normalizeInvoiceData, normalizeValidationReport } from "./normalize.ts";

const TRACKED_FIELDS: Array<keyof InvoiceData> = [
  "vendor_name",
  "vendor_address",
  "gst_number",
  "invoice_number",
  "invoice_date",
  "due_date",
  "customer_name",
  "currency",
  "subtotal",
  "tax",
  "discount",
  "shipping",
  "grand_total",
  "payment_method",
];

export function calculateConfidenceScore(
  ocrQualityScore: number,
  rawInvoice: InvoiceData,
  rawReport: ValidationReport
): ConfidenceBreakdown {
  const invoice = normalizeInvoiceData(rawInvoice);
  const validationReport = normalizeValidationReport(rawReport);

  const safeOcr = cleanFiniteNumber(ocrQualityScore, 0);
  const clampedOcr = Number(Math.max(0, Math.min(100, safeOcr)).toFixed(2));

  const totalSlots = TRACKED_FIELDS.length + 1;
  let populated = 0;
  for (const field of TRACKED_FIELDS) {
    const val = invoice[field];
    if (val !== null && val !== undefined && val !== "") {
      populated += 1;
    }
  }
  if (Array.isArray(invoice.items) && invoice.items.length > 0) {
    populated += 1;
  }

  const completeness = Number(((populated / totalSlots) * 100).toFixed(2));
  const totalRules = validationReport.rules.length;
  const rulesPct =
    totalRules > 0
      ? Number(((validationReport.passed_count / totalRules) * 100).toFixed(2))
      : 0;

  const finalScore = Number(
    (0.4 * clampedOcr + 0.4 * completeness + 0.2 * rulesPct).toFixed(2)
  );

  return {
    ocr_quality_score: clampedOcr,
    field_completeness_score: completeness,
    validation_rules_score: rulesPct,
    final_confidence_score: finalScore,
    formula_explanation: `(0.40 × ${clampedOcr.toFixed(2)}% OCR) + (0.40 × ${completeness.toFixed(2)}% Completeness) + (0.20 × ${rulesPct.toFixed(2)}% Rules Passed) = ${finalScore.toFixed(2)}%`,
    is_heuristic_note:
      "This confidence score is a deterministic heuristic (40% OCR Quality + 40% Field Completeness + 20% Validation Rules Passed), NOT a machine learning probability.",
  };
}
