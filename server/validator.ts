/**
 * Deterministic Rule-Based Invoice Validator.
 * Uses integer-cent arithmetic to prevent floating-point rounding drift.
 * Fully null-safe and type-safe against malformed payloads.
 */

import type {
  InvoiceData,
  ValidationReport,
  ValidationRuleResult,
  ValidationStatus,
} from "../src/types/invoice.ts";
import { getDatabase } from "./db.ts";
import { normalizeInvoiceData } from "./normalize.ts";

const SUPPORTED_CURRENCIES = new Set([
  "USD",
  "INR",
  "EUR",
  "GBP",
  "AUD",
  "CAD",
  "SGD",
  "AED",
  "JPY",
]);

const CENTS_TOLERANCE = 5; // 0.05 currency units

function toCents(val: number | null | undefined): number | null {
  if (val === null || val === undefined || typeof val !== "number" || !Number.isFinite(val)) {
    return null;
  }
  return Math.round(val * 100);
}

function fromCents(cents: number): string {
  if (!Number.isFinite(cents)) return "0.00";
  return (cents / 100).toFixed(2);
}

function parseDateString(raw: string): Date | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    const d = new Date(Date.UTC(year, month - 1, day));
    if (
      d.getUTCFullYear() === year &&
      d.getUTCMonth() === month - 1 &&
      d.getUTCDate() === day
    ) {
      return d;
    }
    return null;
  }

  const dmyMatch = /^(\d{2})[/-](\d{2})[/-](\d{4})$/.exec(trimmed);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const year = Number(dmyMatch[3]);
    const d = new Date(Date.UTC(year, month - 1, day));
    if (
      d.getUTCFullYear() === year &&
      d.getUTCMonth() === month - 1 &&
      d.getUTCDate() === day
    ) {
      return d;
    }
  }
  return null;
}

export function validateInvoice(
  rawInvoice: InvoiceData,
  excludeInvoiceId: number | null = null
): ValidationReport {
  const invoice = normalizeInvoiceData(rawInvoice);
  const db = getDatabase();
  const rules: ValidationRuleResult[] = [];
  const now = new Date();
  const todayUtc = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );

  // R01: Required fields
  const missingRequired: string[] = [];
  if (!invoice.vendor_name) missingRequired.push("vendor_name");
  if (!invoice.invoice_number) missingRequired.push("invoice_number");
  if (!invoice.invoice_date) missingRequired.push("invoice_date");
  if (invoice.grand_total === null) {
    missingRequired.push("grand_total");
  }

  if (missingRequired.length > 0) {
    rules.push({
      rule_id: "R01",
      rule_name: "Required Fields",
      status: "FAIL",
      message: `Missing required field(s): ${missingRequired.join(", ")}.`,
      field_name: missingRequired[0],
    });
  } else {
    rules.push({
      rule_id: "R01",
      rule_name: "Required Fields",
      status: "PASS",
      message: "All core required fields (vendor, invoice number, date, grand total) are present.",
      field_name: null,
    });
  }

  // R02: Missing recommended fields
  const missingRecommended: string[] = [];
  if (!invoice.gst_number) missingRecommended.push("gst_number");
  if (!invoice.currency) missingRecommended.push("currency");
  if (!invoice.due_date) missingRecommended.push("due_date");
  if (invoice.items.length === 0) missingRecommended.push("items");

  if (missingRecommended.length > 0) {
    rules.push({
      rule_id: "R02",
      rule_name: "Missing Recommended Values",
      status: "WARNING",
      message: `Recommended field(s) missing or null: ${missingRecommended.join(", ")}.`,
      field_name: missingRecommended[0],
    });
  } else {
    rules.push({
      rule_id: "R02",
      rule_name: "Missing Recommended Values",
      status: "PASS",
      message: "All recommended fields (GST, currency, due date, line items) are populated.",
      field_name: null,
    });
  }

  // R03: Date format validation
  let parsedInvDate: Date | null = null;
  let parsedDueDate: Date | null = null;
  const dateErrors: string[] = [];

  if (invoice.invoice_date) {
    parsedInvDate = parseDateString(invoice.invoice_date);
    if (!parsedInvDate) {
      dateErrors.push(`invoice_date '${invoice.invoice_date}' is invalid`);
    }
  }
  if (invoice.due_date) {
    parsedDueDate = parseDateString(invoice.due_date);
    if (!parsedDueDate) {
      dateErrors.push(`due_date '${invoice.due_date}' is invalid`);
    }
  }

  if (dateErrors.length > 0) {
    rules.push({
      rule_id: "R03",
      rule_name: "Date Format Validation",
      status: "FAIL",
      message: `${dateErrors.join("; ")}. Expected YYYY-MM-DD.`,
      field_name: "invoice_date",
    });
  } else if (!invoice.invoice_date) {
    rules.push({
      rule_id: "R03",
      rule_name: "Date Format Validation",
      status: "WARNING",
      message: "Invoice date is missing; format could not be verified.",
      field_name: "invoice_date",
    });
  } else {
    rules.push({
      rule_id: "R03",
      rule_name: "Date Format Validation",
      status: "PASS",
      message: "Printed date value(s) parsed successfully.",
      field_name: "invoice_date",
    });
  }

  // R04: Future date detection
  if (parsedInvDate) {
    if (parsedInvDate.getTime() > todayUtc.getTime()) {
      rules.push({
        rule_id: "R04",
        rule_name: "Future Date Detection",
        status: "FAIL",
        message: `Invoice date (${invoice.invoice_date}) is in the future.`,
        field_name: "invoice_date",
      });
    } else if (parsedDueDate && parsedDueDate.getTime() < parsedInvDate.getTime()) {
      rules.push({
        rule_id: "R04",
        rule_name: "Future Date Detection",
        status: "WARNING",
        message: `Due date (${invoice.due_date}) is earlier than invoice date (${invoice.invoice_date}).`,
        field_name: "due_date",
      });
    } else {
      rules.push({
        rule_id: "R04",
        rule_name: "Future Date Detection",
        status: "PASS",
        message: "Invoice date is not in the future.",
        field_name: "invoice_date",
      });
    }
  } else {
    rules.push({
      rule_id: "R04",
      rule_name: "Future Date Detection",
      status: "WARNING",
      message: "Skipped future date check because invoice date is missing or unparseable.",
      field_name: "invoice_date",
    });
  }

  // R05: Currency validation
  if (!invoice.currency) {
    rules.push({
      rule_id: "R05",
      rule_name: "Currency Validation",
      status: "WARNING",
      message: "Currency code is missing.",
      field_name: "currency",
    });
  } else if (SUPPORTED_CURRENCIES.has(invoice.currency.trim().toUpperCase())) {
    rules.push({
      rule_id: "R05",
      rule_name: "Currency Validation",
      status: "PASS",
      message: `Currency '${invoice.currency.trim().toUpperCase()}' is a supported ISO 4217 code.`,
      field_name: "currency",
    });
  } else {
    rules.push({
      rule_id: "R05",
      rule_name: "Currency Validation",
      status: "FAIL",
      message: `Unsupported currency '${invoice.currency}'.`,
      field_name: "currency",
    });
  }

  // R06: Duplicate invoice number
  if (!invoice.invoice_number) {
    rules.push({
      rule_id: "R06",
      rule_name: "Duplicate Invoice Number",
      status: "WARNING",
      message: "Cannot check duplicates because invoice number is missing.",
      field_name: "invoice_number",
    });
  } else if (db.duplicateInvoiceExists(invoice.invoice_number, excludeInvoiceId)) {
    rules.push({
      rule_id: "R06",
      rule_name: "Duplicate Invoice Number",
      status: "FAIL",
      message: `Duplicate invoice number detected: '${invoice.invoice_number}' already exists in database.`,
      field_name: "invoice_number",
    });
  } else {
    rules.push({
      rule_id: "R06",
      rule_name: "Duplicate Invoice Number",
      status: "PASS",
      message: `Invoice number '${invoice.invoice_number}' is unique in the database.`,
      field_name: "invoice_number",
    });
  }

  // R07: Line item math
  if (invoice.items.length === 0) {
    rules.push({
      rule_id: "R07",
      rule_name: "Line Item Math",
      status: "WARNING",
      message: "No line items extracted to verify Quantity x Unit Price.",
      field_name: "items",
    });
  } else {
    const mismatches: string[] = [];
    let checked = 0;

    invoice.items.forEach((item, idx) => {
      const qty = item.quantity;
      const priceCents = toCents(item.unit_price);
      const amtCents = toCents(item.amount);
      if (qty !== null && Number.isFinite(qty) && priceCents !== null && amtCents !== null) {
        checked += 1;
        const expectedCents = Math.round(qty * priceCents);
        if (Math.abs(expectedCents - amtCents) > CENTS_TOLERANCE) {
          mismatches.push(
            `${item.name || `Item #${idx + 1}`}: ${qty} x ${fromCents(priceCents)} = ${fromCents(expectedCents)}, printed ${fromCents(amtCents)}`
          );
        }
      }
    });

    if (mismatches.length > 0) {
      rules.push({
        rule_id: "R07",
        rule_name: "Line Item Math",
        status: "FAIL",
        message: `Line item arithmetic mismatch: ${mismatches.join("; ")}`,
        field_name: "items",
      });
    } else if (checked === 0) {
      rules.push({
        rule_id: "R07",
        rule_name: "Line Item Math",
        status: "WARNING",
        message: "Line items lack complete quantity/unit_price/amount triplets.",
        field_name: "items",
      });
    } else {
      rules.push({
        rule_id: "R07",
        rule_name: "Line Item Math",
        status: "PASS",
        message: `All ${checked} line item(s) satisfy Quantity x Unit Price = Amount.`,
        field_name: "items",
      });
    }
  }

  // R08: Items sum vs Subtotal
  const itemCentsList = invoice.items
    .map((i) => toCents(i.amount))
    .filter((c): c is number => c !== null);
  const subtotalCents = toCents(invoice.subtotal);

  if (itemCentsList.length > 0 && subtotalCents !== null) {
    const itemsSumCents = itemCentsList.reduce((acc, c) => acc + c, 0);
    if (Math.abs(itemsSumCents - subtotalCents) > CENTS_TOLERANCE) {
      rules.push({
        rule_id: "R08",
        rule_name: "Items Sum vs Subtotal",
        status: "FAIL",
        message: `Sum of item amounts (${fromCents(itemsSumCents)}) does not equal subtotal (${fromCents(subtotalCents)}).`,
        field_name: "subtotal",
      });
    } else {
      rules.push({
        rule_id: "R08",
        rule_name: "Items Sum vs Subtotal",
        status: "PASS",
        message: `Sum of line items (${fromCents(itemsSumCents)}) matches subtotal (${fromCents(subtotalCents)}).`,
        field_name: "subtotal",
      });
    }
  } else {
    rules.push({
      rule_id: "R08",
      rule_name: "Items Sum vs Subtotal",
      status: "WARNING",
      message: "Skipped items sum check because items or subtotal is missing.",
      field_name: "subtotal",
    });
  }

  // R09: Grand total reconciliation
  const grandTotalCents = toCents(invoice.grand_total);
  const taxCents = toCents(invoice.tax) ?? 0;
  const shippingCents = toCents(invoice.shipping) ?? 0;
  const discountCents = toCents(invoice.discount) ?? 0;
  const baseSubtotalCents =
    subtotalCents !== null
      ? subtotalCents
      : itemCentsList.length > 0
      ? itemCentsList.reduce((acc, c) => acc + c, 0)
      : null;

  if (baseSubtotalCents !== null && grandTotalCents !== null) {
    const expectedTotalCents = invoice.is_tax_inclusive
      ? baseSubtotalCents + shippingCents - discountCents
      : baseSubtotalCents + taxCents + shippingCents - discountCents;
    const modeLabel = invoice.is_tax_inclusive
      ? "tax-inclusive (Subtotal + Shipping - Discount)"
      : "tax-exclusive (Subtotal + Tax + Shipping - Discount)";

    if (Math.abs(expectedTotalCents - grandTotalCents) > CENTS_TOLERANCE) {
      rules.push({
        rule_id: "R09",
        rule_name: "Grand Total Calculation",
        status: "FAIL",
        message: `Total mismatch using ${modeLabel}: expected ${fromCents(expectedTotalCents)}, printed ${fromCents(grandTotalCents)}.`,
        field_name: "grand_total",
      });
    } else {
      rules.push({
        rule_id: "R09",
        rule_name: "Grand Total Calculation",
        status: "PASS",
        message: `Grand Total (${fromCents(grandTotalCents)}) reconciles accurately under ${modeLabel}.`,
        field_name: "grand_total",
      });
    }
  } else {
    rules.push({
      rule_id: "R09",
      rule_name: "Grand Total Calculation",
      status: "WARNING",
      message: "Insufficient numeric fields to verify Grand Total.",
      field_name: "grand_total",
    });
  }

  // R10: Printed Tax Rate Check (ONLY when tax_rate_percent is printed)
  if (invoice.tax_rate_percent !== null && Number.isFinite(invoice.tax_rate_percent)) {
    const rate = invoice.tax_rate_percent;
    const printedTaxCents = toCents(invoice.tax);
    if (baseSubtotalCents !== null && printedTaxCents !== null && 100 + rate > 0) {
      const expectedTaxCents = invoice.is_tax_inclusive
        ? Math.round((baseSubtotalCents * rate) / (100 + rate))
        : Math.round((baseSubtotalCents * rate) / 100);

      if (Math.abs(expectedTaxCents - printedTaxCents) > CENTS_TOLERANCE) {
        rules.push({
          rule_id: "R10",
          rule_name: "Printed Tax Rate Check",
          status: "FAIL",
          message: `Printed tax (${fromCents(printedTaxCents)}) does not match ${rate}% rate expectation (${fromCents(expectedTaxCents)}).`,
          field_name: "tax",
        });
      } else {
        rules.push({
          rule_id: "R10",
          rule_name: "Printed Tax Rate Check",
          status: "PASS",
          message: `Printed tax (${fromCents(printedTaxCents)}) matches stated ${rate}% tax rate.`,
          field_name: "tax",
        });
      }
    } else {
      rules.push({
        rule_id: "R10",
        rule_name: "Printed Tax Rate Check",
        status: "WARNING",
        message: "Tax percentage was printed, but subtotal or tax amount is missing.",
        field_name: "tax",
      });
    }
  } else {
    rules.push({
      rule_id: "R10",
      rule_name: "Printed Tax Rate Check",
      status: "PASS",
      message: "No tax percentage printed on invoice; tax rate math check skipped.",
      field_name: "tax",
    });
  }

  const passedCount = rules.filter((r) => r.status === "PASS").length;
  const warningCount = rules.filter((r) => r.status === "WARNING").length;
  const failedCount = rules.filter((r) => r.status === "FAIL").length;
  const overallStatus: ValidationStatus =
    failedCount > 0 ? "FAIL" : warningCount > 0 ? "WARNING" : "PASS";

  return {
    overall_status: overallStatus,
    passed_count: passedCount,
    warning_count: warningCount,
    failed_count: failedCount,
    rules,
  };
}
