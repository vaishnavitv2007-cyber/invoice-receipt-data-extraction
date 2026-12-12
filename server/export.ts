/**
 * Server-side JSON & Formula-Injection-Safe CSV Export Helpers.
 */

import type { InvoiceRecord } from "../src/types/invoice.ts";
import { normalizeConfidenceBreakdown, normalizeInvoiceData, normalizeValidationReport } from "./normalize.ts";

const DANGEROUS_PREFIXES = ["=", "+", "-", "@", "\t", "\r"];

export function sanitizeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "";
  }
  if (typeof value === "boolean") return String(value);

  const text = String(value);
  const trimmedLeft = text.replace(/^ +/, "");
  const safeText = DANGEROUS_PREFIXES.some(
    (p) => text.startsWith(p) || trimmedLeft.startsWith(p)
  )
    ? `'${text}`
    : text;

  return `"${safeText.replace(/"/g, '""')}"`;
}

export function exportRecordToCsv(record: InvoiceRecord): string {
  const inv = normalizeInvoiceData(record?.invoice_data);
  const report = normalizeValidationReport(record?.validation_report);
  const confidence = normalizeConfidenceBreakdown(record?.confidence);

  const headers = [
    "Record ID",
    "Source Filename",
    "Extraction Method",
    "Vendor Name",
    "Vendor Address",
    "GST Number",
    "Invoice Number",
    "Invoice Date",
    "Due Date",
    "Customer Name",
    "Currency",
    "Subtotal",
    "Tax",
    "Tax Rate (%)",
    "Tax Inclusive",
    "Discount",
    "Shipping",
    "Grand Total",
    "PO Number",
    "Payment Method",
    "Validation Status",
    "Confidence Score (%)",
    "Human Approved",
    "Line #",
    "Item Name",
    "Quantity",
    "Unit Price",
    "Line Amount",
  ];

  const baseCols = [
    sanitizeCsvCell(record?.id),
    sanitizeCsvCell(record?.source_filename),
    sanitizeCsvCell(record?.extraction_method),
    sanitizeCsvCell(inv.vendor_name),
    sanitizeCsvCell(inv.vendor_address),
    sanitizeCsvCell(inv.gst_number),
    sanitizeCsvCell(inv.invoice_number),
    sanitizeCsvCell(inv.invoice_date),
    sanitizeCsvCell(inv.due_date),
    sanitizeCsvCell(inv.customer_name),
    sanitizeCsvCell(inv.currency),
    sanitizeCsvCell(inv.subtotal),
    sanitizeCsvCell(inv.tax),
    sanitizeCsvCell(inv.tax_rate_percent),
    sanitizeCsvCell(inv.is_tax_inclusive),
    sanitizeCsvCell(inv.discount),
    sanitizeCsvCell(inv.shipping),
    sanitizeCsvCell(inv.grand_total),
    sanitizeCsvCell(inv.purchase_order_number),
    sanitizeCsvCell(inv.payment_method),
    sanitizeCsvCell(report.overall_status),
    sanitizeCsvCell(confidence.final_confidence_score),
    sanitizeCsvCell(Boolean(record?.human_approved)),
  ];

  const rows: string[] = [headers.join(",")];
  if (inv.items.length > 0) {
    inv.items.forEach((item, index) => {
      rows.push(
        [
          ...baseCols,
          sanitizeCsvCell(index + 1),
          sanitizeCsvCell(item.name),
          sanitizeCsvCell(item.quantity),
          sanitizeCsvCell(item.unit_price),
          sanitizeCsvCell(item.amount),
        ].join(",")
      );
    });
  } else {
    rows.push([...baseCols, "", "", "", "", ""].join(","));
  }

  return rows.join("\n");
}
