/**
 * Shared TypeScript types for LedgerLens backend and frontend.
 */

export type ValidationStatus = "PASS" | "FAIL" | "WARNING";

export type ExtractionMethod =
  | "pdfplumber"
  | "tesseract"
  | "gemini_vision"
  | "pasted_text";

export interface InvoiceItem {
  name: string | null;
  quantity: number | null;
  unit_price: number | null;
  amount: number | null;
}

export interface InvoiceData {
  vendor_name: string | null;
  vendor_address: string | null;
  gst_number: string | null;
  invoice_number: string | null;
  invoice_date: string | null;
  due_date: string | null;
  customer_name: string | null;
  currency: string | null;
  subtotal: number | null;
  tax: number | null;
  tax_rate_percent: number | null;
  is_tax_inclusive: boolean;
  discount: number | null;
  shipping: number | null;
  grand_total: number | null;
  purchase_order_number: string | null;
  payment_method: string | null;
  items: InvoiceItem[];
}

export interface ValidationRuleResult {
  rule_id: string;
  rule_name: string;
  status: ValidationStatus;
  message: string;
  field_name: string | null;
}

export interface ValidationReport {
  overall_status: ValidationStatus;
  passed_count: number;
  warning_count: number;
  failed_count: number;
  rules: ValidationRuleResult[];
}

export interface ConfidenceBreakdown {
  ocr_quality_score: number;
  field_completeness_score: number;
  validation_rules_score: number;
  final_confidence_score: number;
  formula_explanation: string;
  is_heuristic_note: string;
}

export interface ExtractionResponse {
  source_filename: string;
  extraction_method: ExtractionMethod;
  ocr_quality_score: number;
  raw_text: string;
  extracted_data: InvoiceData;
  validation_report: ValidationReport;
  confidence: ConfidenceBreakdown;
  processing_time_ms: number;
  preview_data_url: string | null;
}

export interface ValidateResponse {
  invoice_data: InvoiceData;
  validation_report: ValidationReport;
  confidence: ConfidenceBreakdown;
}

export interface InvoiceRecord {
  id: number;
  source_filename: string;
  extraction_method: ExtractionMethod;
  raw_text: string;
  invoice_data: InvoiceData;
  validation_report: ValidationReport;
  confidence: ConfidenceBreakdown;
  processing_time_ms: number;
  human_approved: boolean;
  created_at: string;
  updated_at: string;
}

export interface HistoryResponse {
  total: number;
  items: InvoiceRecord[];
}

export interface ConfidenceTrendPoint {
  id: number;
  label: string;
  vendor: string;
  confidence: number;
  status: ValidationStatus;
}

export interface DashboardStatsResponse {
  total_invoices: number;
  correct_invoices: number;
  incorrect_invoices: number;
  warning_invoices: number;
  average_confidence: number;
  average_processing_time_ms: number;
  validation_failure_breakdown: Record<string, number>;
  status_distribution: Record<string, number>;
  recent_confidence_trend: ConfidenceTrendPoint[];
}

export interface BasicAuthCredentials {
  username: string;
  password: string;
}

export interface AuthStatusResponse {
  configured: boolean;
  mode: "env" | "claimed" | "unclaimed";
}

export interface ReviewSessionState {
  recordId: number | null;
  sourceFilename: string;
  extractionMethod: ExtractionMethod;
  ocrQualityScore: number;
  rawText: string;
  invoiceData: InvoiceData;
  validationReport: ValidationReport;
  confidence: ConfidenceBreakdown;
  processingTimeMs: number;
  previewDataUrl: string | null;
  humanApproved: boolean;
}
