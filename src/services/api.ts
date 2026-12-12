/**
 * Frontend Axios API Client, Interceptors & Formula-Safe Export Helpers.
 * All requests target `/api/*` on the Express server and normalize responses defensively.
 */

import axios, { AxiosError, type InternalAxiosRequestConfig } from "axios";
import type {
  AuthStatusResponse,
  BasicAuthCredentials,
  DashboardStatsResponse,
  ExtractionResponse,
  HistoryResponse,
  InvoiceData,
  InvoiceRecord,
  ReviewSessionState,
  ValidateResponse,
} from "../types/invoice";
import {
  normalizeAuthStatus,
  normalizeDashboardStats,
  normalizeExtractionResponse,
  normalizeHistoryResponse,
  normalizeInvoiceData,
  normalizeInvoiceRecord,
  normalizeValidateResponse,
} from "../utils/normalize";

function resolveApiBaseUrl(): string {
  const configured = (import.meta.env.VITE_API_URL as string | undefined)?.trim();
  const isBrowser = typeof window !== "undefined" && Boolean(window.location?.origin);
  const browserOrigin = isBrowser ? window.location.origin.replace(/\/+$/, "") : "";
  const isBrowserLocal =
    isBrowser &&
    (window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1" ||
      window.location.hostname === "[::1]");

  if (configured) {
    const cleaned = configured.replace(/\/+$/, "");
    const pointsToLocal = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(\/|$)/i.test(
      cleaned
    );
    // In Google AI Studio Preview or any remote host, ignore accidental localhost VITE_API_URL
    if (isBrowser && !isBrowserLocal && pointsToLocal) {
      return `${browserOrigin}/api`;
    }
    if (cleaned.startsWith("/")) {
      return isBrowser ? `${browserOrigin}${cleaned}` : cleaned;
    }
    return cleaned.endsWith("/api") ? cleaned : `${cleaned}/api`;
  }

  return isBrowser ? `${browserOrigin}/api` : "/api";
}

export const API_BASE_URL = resolveApiBaseUrl();

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 180000,
  withCredentials: true,
  maxBodyLength: Infinity,
  maxContentLength: Infinity,
});

// Request Interceptor: ensure JSON Accept header and preserve FormData multipart boundary
apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    if (config.data instanceof FormData && config.headers) {
      // Let the browser/XHR attach the exact multipart/form-data boundary automatically
      if (typeof config.headers.delete === "function") {
        config.headers.delete("Content-Type");
      }
      delete config.headers["Content-Type"];
    }
    if (config.responseType !== "blob" && config.headers && !config.headers.Accept) {
      config.headers.Accept = "application/json";
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response Interceptor: reject unexpected HTML payloads & decode Blob error messages
apiClient.interceptors.response.use(
  (response) => {
    if (
      response.config.responseType !== "blob" &&
      typeof response.data === "string" &&
      response.data.trim().startsWith("<")
    ) {
      return Promise.reject(
        new Error(
          "Server returned an unexpected HTML response instead of JSON. Reload the preview and try again."
        )
      );
    }
    return response;
  },
  async (error: AxiosError) => {
    if (error.response?.data instanceof Blob) {
      try {
        const text = await error.response.data.text();
        if (text.trim().startsWith("<")) {
          error.response.data = {
            detail: `Server returned an unexpected HTML error page (HTTP ${error.response.status}).`,
          };
        } else {
          const parsed = JSON.parse(text) as { detail?: string; message?: string };
          if (parsed?.detail || parsed?.message) {
            error.response.data = parsed;
          }
        }
      } catch {
        // Ignore blob parse failure; fallback message handles status code
      }
    }
    return Promise.reject(error);
  }
);

function buildBasicAuthHeader(creds: BasicAuthCredentials): string {
  const raw = `${creds.username}:${creds.password}`;
  const utf8Bytes = new TextEncoder().encode(raw);
  let binary = "";
  utf8Bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return `Basic ${btoa(binary)}`;
}

export function getApiErrorMessage(err: unknown): string {
  if (axios.isAxiosError(err)) {
    const axiosErr = err as AxiosError<{ detail?: string; message?: string } | string>;
    const data = axiosErr.response?.data;

    if (data && typeof data === "object") {
      if (typeof data.detail === "string" && data.detail) {
        return data.detail;
      }
      if (typeof data.message === "string" && data.message) {
        return data.message;
      }
    } else if (typeof data === "string" && data.trim() && !data.trim().startsWith("<")) {
      return data.trim();
    }

    if (
      axiosErr.code === "ECONNABORTED" ||
      axiosErr.code === "ETIMEDOUT" ||
      /timeout/i.test(axiosErr.message || "")
    ) {
      return "Request timed out while uploading or extracting the invoice. Please retry or use a smaller file.";
    }
    if (axiosErr.code === "ERR_CANCELED") {
      return "Upload request was canceled before completion.";
    }
    if (!axiosErr.response) {
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        return "Your browser appears to be offline. Reconnect to the internet and retry.";
      }
      const codeHint = axiosErr.code ? ` [${axiosErr.code}]` : "";
      return `Upload connection was interrupted before receiving a server response${codeHint}. Ensure the file is under 10 MB, reload the page if the preview session expired, and retry.`;
    }
    if (axiosErr.response.status === 413) {
      return "Uploaded file exceeds the 10 MB size limit.";
    }
    if (axiosErr.response.status === 415) {
      return "Unsupported file format. Please upload a valid PDF, PNG, JPG, or JPEG file.";
    }
    if (axiosErr.response.status === 401) {
      return "Authentication failed. Please check your username and password.";
    }
    if (axiosErr.response.status === 408 || axiosErr.response.status === 504) {
      return "Extraction timed out on the server. Please retry.";
    }
    return `Server returned HTTP ${axiosErr.response.status}.`;
  }
  if (err instanceof Error && err.message) return err.message;
  return "An unexpected error occurred.";
}

export async function getAuthStatus(): Promise<AuthStatusResponse> {
  const res = await apiClient.get<unknown>("/auth/status");
  return normalizeAuthStatus(res.data);
}

export async function setupInitialAdmin(username: string, password: string): Promise<void> {
  await apiClient.post("/auth/setup", { username, password });
}

export async function extractInvoiceFile(
  file: File,
  onUploadProgress?: (percent: number) => void
): Promise<ExtractionResponse> {
  const formData = new FormData();
  formData.append("file", file, file.name);

  try {
    const response = await apiClient.post<unknown>("/extract", formData, {
      timeout: 180000,
      onUploadProgress: (event) => {
        if (event.total && onUploadProgress) {
          const pct = Math.round((event.loaded * 100) / event.total);
          onUploadProgress(Math.min(100, Math.max(0, pct)));
        }
      },
    });
    return normalizeExtractionResponse(response.data);
  } catch (err) {
    if (
      axios.isAxiosError(err) &&
      !err.response &&
      err.code !== "ECONNABORTED" &&
      err.code !== "ETIMEDOUT" &&
      err.code !== "ERR_CANCELED"
    ) {
      try {
        await apiClient.get("/health", { timeout: 5000 });
        throw new Error(
          "The upload connection was interrupted while sending the file (the API server is online). Please verify the file is a valid PDF/PNG/JPG/JPEG under 10 MB and try again."
        );
      } catch (healthErr) {
        if (
          healthErr instanceof Error &&
          healthErr.message.startsWith("The upload connection was interrupted")
        ) {
          throw healthErr;
        }
        throw new Error(
          `Unable to reach the extraction endpoint (${API_BASE_URL}/extract). Reload the AI Studio preview tab and retry.`
        );
      }
    }
    throw err;
  }
}

export async function extractInvoiceText(
  rawText: string,
  onUploadProgress?: (percent: number) => void
): Promise<ExtractionResponse> {
  const formData = new FormData();
  formData.append("raw_text", rawText);

  if (onUploadProgress) onUploadProgress(50);
  const response = await apiClient.post<unknown>("/extract", formData, {
    timeout: 180000,
  });
  if (onUploadProgress) onUploadProgress(100);
  return normalizeExtractionResponse(response.data);
}

export async function revalidateInvoice(
  invoiceData: InvoiceData,
  ocrQualityScore: number,
  excludeInvoiceId: number | null = null
): Promise<ValidateResponse> {
  const response = await apiClient.post<unknown>("/validate", {
    invoice_data: normalizeInvoiceData(invoiceData),
    ocr_quality_score: ocrQualityScore,
    exclude_invoice_id: excludeInvoiceId,
  });
  return normalizeValidateResponse(response.data);
}

export async function saveInvoice(payload: {
  source_filename: string;
  extraction_method: string;
  raw_text: string;
  invoice_data: InvoiceData;
  ocr_quality_score: number;
  processing_time_ms: number;
  human_approved: boolean;
}): Promise<InvoiceRecord> {
  const response = await apiClient.post<unknown>("/invoices", {
    ...payload,
    invoice_data: normalizeInvoiceData(payload.invoice_data),
  });
  return normalizeInvoiceRecord(response.data);
}

export async function updateInvoice(
  id: number,
  payload: {
    invoice_data: InvoiceData;
    ocr_quality_score: number;
    human_approved: boolean;
  }
): Promise<InvoiceRecord> {
  const response = await apiClient.put<unknown>(`/invoice/${id}`, {
    ...payload,
    invoice_data: normalizeInvoiceData(payload.invoice_data),
  });
  return normalizeInvoiceRecord(response.data);
}

export async function getInvoiceById(id: number): Promise<InvoiceRecord> {
  const response = await apiClient.get<unknown>(`/invoice/${id}`);
  return normalizeInvoiceRecord(response.data);
}

export async function getHistory(
  creds: BasicAuthCredentials,
  filters: { vendor?: string; invoice_number?: string; date?: string }
): Promise<HistoryResponse> {
  const response = await apiClient.get<unknown>("/history", {
    params: {
      vendor: filters.vendor?.trim() || undefined,
      invoice_number: filters.invoice_number?.trim() || undefined,
      date: filters.date?.trim() || undefined,
    },
    headers: {
      Authorization: buildBasicAuthHeader(creds),
    },
  });
  return normalizeHistoryResponse(response.data);
}

export async function deleteInvoice(id: number, creds: BasicAuthCredentials): Promise<void> {
  await apiClient.delete(`/invoice/${id}`, {
    headers: {
      Authorization: buildBasicAuthHeader(creds),
    },
  });
}

export async function getDashboardStats(): Promise<DashboardStatsResponse> {
  const response = await apiClient.get<unknown>("/dashboard/stats");
  return normalizeDashboardStats(response.data);
}

function sanitizeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "";
  if (typeof value === "boolean") return String(value);
  const text = String(value);
  const trimmedLeft = text.replace(/^ +/, "");
  const triggers = ["=", "+", "-", "@", "\t", "\r"];
  const safeText = triggers.some((p) => text.startsWith(p) || trimmedLeft.startsWith(p))
    ? `'${text}`
    : text;
  return `"${safeText.replace(/"/g, '""')}"`;
}

export async function downloadInvoiceExport(
  session: ReviewSessionState,
  format: "json" | "csv"
): Promise<void> {
  const inv = normalizeInvoiceData(session?.invoiceData);
  const slug = (inv.invoice_number || "invoice_export").replace(/[^A-Za-z0-9_-]/g, "_");

  if (session.recordId !== null) {
    const response = await apiClient.get<Blob>(
      `/invoice/${session.recordId}/export/${format}`,
      { responseType: "blob" }
    );
    const url = URL.createObjectURL(response.data);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${slug}.${format}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }

  let blob: Blob;
  if (format === "json") {
    const jsonPayload = {
      source_filename: session.sourceFilename,
      extraction_method: session.extractionMethod,
      invoice_data: inv,
      validation_report: session.validationReport,
      confidence: session.confidence,
      human_approved: session.humanApproved,
    };
    blob = new Blob([JSON.stringify(jsonPayload, null, 2)], { type: "application/json" });
  } else {
    const headers = [
      "Source Filename",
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
      "Discount",
      "Shipping",
      "Grand Total",
      "PO Number",
      "Payment Method",
      "Validation Status",
      "Confidence (%)",
      "Human Approved",
      "Line #",
      "Item Name",
      "Quantity",
      "Unit Price",
      "Line Amount",
    ];

    const baseCols = [
      sanitizeCsvCell(session.sourceFilename),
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
      sanitizeCsvCell(inv.discount),
      sanitizeCsvCell(inv.shipping),
      sanitizeCsvCell(inv.grand_total),
      sanitizeCsvCell(inv.purchase_order_number),
      sanitizeCsvCell(inv.payment_method),
      sanitizeCsvCell(session.validationReport?.overall_status ?? "WARNING"),
      sanitizeCsvCell(session.confidence?.final_confidence_score ?? 0),
      sanitizeCsvCell(Boolean(session.humanApproved)),
    ];

    const lines = [headers.join(",")];
    if (inv.items.length > 0) {
      inv.items.forEach((item, index) => {
        lines.push(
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
      lines.push([...baseCols, "", "", "", "", ""].join(","));
    }
    blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${slug}.${format}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
