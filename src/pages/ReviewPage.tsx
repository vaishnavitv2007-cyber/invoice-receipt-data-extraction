/**
 * Phase 1: Invoice Review, Edit, Revalidate, Save & Export Page (/review & /review/:id).
 * Fully protected against invalid IDs, missing nested objects, and async failures.
 */

import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle,
  Download,
  RefreshCw,
  Save,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useAppContext } from "../App";
import ApprovalModal from "../components/ApprovalModal";
import ConfidenceCard from "../components/ConfidenceCard";
import EditableInvoiceForm from "../components/EditableInvoiceForm";
import InvoicePreview from "../components/InvoicePreview";
import ValidationReport from "../components/ValidationReport";
import {
  downloadInvoiceExport,
  getApiErrorMessage,
  getInvoiceById,
  revalidateInvoice,
  saveInvoice,
  updateInvoice,
} from "../services/api";
import type { InvoiceData } from "../types/invoice";
import {
  formatPercent,
  normalizeConfidenceBreakdown,
  normalizeInvoiceData,
  normalizeValidationReport,
} from "../utils/normalize";

export default function ReviewPage() {
  const { id } = useParams<{ id?: string }>();
  const navigate = useNavigate();
  const { reviewSession, setReviewSession, addToast } = useAppContext();

  const [isLoadingRecord, setIsLoadingRecord] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isRevalidating, setIsRevalidating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [pendingExportFormat, setPendingExportFormat] = useState<"json" | "csv" | null>(null);

  const loadRecordById = useCallback(
    async (numericId: number, isCancelled: () => boolean) => {
      setIsLoadingRecord(true);
      setLoadError(null);
      try {
        const rec = await getInvoiceById(numericId);
        if (isCancelled()) return;
        setReviewSession({
          recordId: rec.id,
          sourceFilename: rec.source_filename ?? "invoice",
          extractionMethod: rec.extraction_method ?? "pasted_text",
          ocrQualityScore: rec.confidence?.ocr_quality_score ?? 100,
          rawText: rec.raw_text ?? "",
          invoiceData: normalizeInvoiceData(rec.invoice_data),
          validationReport: normalizeValidationReport(rec.validation_report),
          confidence: normalizeConfidenceBreakdown(rec.confidence),
          processingTimeMs: rec.processing_time_ms ?? 0,
          previewDataUrl: null,
          humanApproved: Boolean(rec.human_approved),
        });
      } catch (err) {
        if (!isCancelled()) {
          const msg = getApiErrorMessage(err);
          setLoadError(msg);
          addToast(msg, "error");
        }
      } finally {
        if (!isCancelled()) setIsLoadingRecord(false);
      }
    },
    [addToast, setReviewSession]
  );

  useEffect(() => {
    if (!id) {
      setLoadError(null);
      return;
    }
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      setLoadError(`Invalid invoice ID '${id}'.`);
      return;
    }

    let cancelled = false;
    loadRecordById(numericId, () => cancelled);

    return () => {
      cancelled = true;
    };
  }, [id, loadRecordById]);

  if (isLoadingRecord) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-slate-500 dark:text-slate-400">
        Loading invoice record...
      </div>
    );
  }

  if (loadError) {
    const numericId = Number(id);
    const canRetry = Boolean(id && Number.isInteger(numericId) && numericId > 0);
    return (
      <div className="mx-auto max-w-lg rounded-xl border border-rose-200 bg-white p-8 text-center dark:border-rose-900/70 dark:bg-slate-900">
        <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-rose-50 text-rose-600 dark:bg-rose-950 dark:text-rose-400">
          <AlertCircle className="h-5 w-5" />
        </div>
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          Unable to Load Invoice
        </h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{loadError}</p>
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          {canRetry && (
            <button
              type="button"
              onClick={() => loadRecordById(numericId, () => false)}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Retry</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate("/history")}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to History</span>
          </button>
        </div>
      </div>
    );
  }

  if (!reviewSession) {
    return (
      <div className="mx-auto max-w-lg rounded-xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          No active invoice is loaded for review. Upload or paste an invoice first.
        </p>
        <button
          type="button"
          onClick={() => navigate("/")}
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Go to Upload</span>
        </button>
      </div>
    );
  }

  const safeInvoiceData = normalizeInvoiceData(reviewSession.invoiceData);
  const safeReport = normalizeValidationReport(reviewSession.validationReport);
  const safeConfidence = normalizeConfidenceBreakdown(reviewSession.confidence);

  const handleFieldChange = (updated: InvoiceData) => {
    setReviewSession({
      ...reviewSession,
      invoiceData: normalizeInvoiceData(updated),
      humanApproved: false,
    });
  };

  const handleRevalidate = async () => {
    setIsRevalidating(true);
    try {
      const res = await revalidateInvoice(
        safeInvoiceData,
        reviewSession.ocrQualityScore ?? 100,
        reviewSession.recordId
      );
      setReviewSession({
        ...reviewSession,
        invoiceData: res.invoice_data,
        validationReport: res.validation_report,
        confidence: res.confidence,
      });
      addToast(
        `Revalidated: ${res.validation_report.overall_status} (${formatPercent(
          res.confidence.final_confidence_score,
          1
        )})`,
        res.validation_report.overall_status === "FAIL" ? "warning" : "success"
      );
    } catch (err) {
      addToast(getApiErrorMessage(err), "error");
    } finally {
      setIsRevalidating(false);
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      if (reviewSession.recordId === null) {
        const created = await saveInvoice({
          source_filename: reviewSession.sourceFilename || "invoice",
          extraction_method: reviewSession.extractionMethod || "pasted_text",
          raw_text: reviewSession.rawText || "",
          invoice_data: safeInvoiceData,
          ocr_quality_score: reviewSession.ocrQualityScore ?? 100,
          processing_time_ms: reviewSession.processingTimeMs ?? 0,
          human_approved: Boolean(reviewSession.humanApproved),
        });
        setReviewSession({
          ...reviewSession,
          recordId: created.id,
          invoiceData: created.invoice_data,
          validationReport: created.validation_report,
          confidence: created.confidence,
          humanApproved: created.human_approved,
        });
        addToast(`Saved as invoice #${created.id}.`, "success");
      } else {
        const updated = await updateInvoice(reviewSession.recordId, {
          invoice_data: safeInvoiceData,
          ocr_quality_score: reviewSession.ocrQualityScore ?? 100,
          human_approved: Boolean(reviewSession.humanApproved),
        });
        setReviewSession({
          ...reviewSession,
          invoiceData: updated.invoice_data,
          validationReport: updated.validation_report,
          confidence: updated.confidence,
          humanApproved: updated.human_approved,
        });
        addToast(`Updated invoice #${updated.id}.`, "success");
      }
    } catch (err) {
      addToast(getApiErrorMessage(err), "error");
    } finally {
      setIsSaving(false);
    }
  };

  const requestExport = async (format: "json" | "csv") => {
    const failed = safeReport.overall_status === "FAIL";
    if (failed && !reviewSession.humanApproved) {
      setPendingExportFormat(format);
      return;
    }
    try {
      await downloadInvoiceExport(
        {
          ...reviewSession,
          invoiceData: safeInvoiceData,
          validationReport: safeReport,
          confidence: safeConfidence,
        },
        format
      );
      addToast(`Exported ${format.toUpperCase()} file.`, "success");
    } catch (err) {
      addToast(getApiErrorMessage(err), "error");
    }
  };

  const handleApproveAndExport = async () => {
    if (!pendingExportFormat) return;
    const format = pendingExportFormat;
    setPendingExportFormat(null);

    try {
      let activeSession = {
        ...reviewSession,
        invoiceData: safeInvoiceData,
        validationReport: safeReport,
        confidence: safeConfidence,
        humanApproved: true,
      };
      if (activeSession.recordId !== null) {
        const updated = await updateInvoice(activeSession.recordId, {
          invoice_data: activeSession.invoiceData,
          ocr_quality_score: activeSession.ocrQualityScore ?? 100,
          human_approved: true,
        });
        activeSession = {
          ...activeSession,
          invoiceData: updated.invoice_data,
          validationReport: updated.validation_report,
          confidence: updated.confidence,
          humanApproved: updated.human_approved,
        };
      }
      setReviewSession(activeSession);
      await downloadInvoiceExport(activeSession, format);
      addToast(`Human approval recorded. Exported ${format.toUpperCase()}.`, "success");
    } catch (err) {
      addToast(getApiErrorMessage(err), "error");
    }
  };

  const isFailed = safeReport.overall_status === "FAIL";

  return (
    <div className="animate-fade-slide-up space-y-6">
      <ApprovalModal
        open={pendingExportFormat !== null}
        failedCount={safeReport.failed_count}
        exportFormat={pendingExportFormat ?? "json"}
        onCancel={() => setPendingExportFormat(null)}
        onApproveAndExport={handleApproveAndExport}
      />

      {/* Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-5 py-4 dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white">
            Review &amp; Validate
          </h1>
          <p className="mt-0.5 text-xs tabular-nums text-slate-500 dark:text-slate-400">
            {reviewSession.recordId !== null ? `Record #${reviewSession.recordId} · ` : "Unsaved draft · "}
            {reviewSession.processingTimeMs ?? 0} ms processing
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRevalidate}
            disabled={isRevalidating}
            className="inline-flex whitespace-nowrap shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRevalidating ? "animate-spin" : ""}`} />
            <span>Revalidate</span>
          </button>

          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="inline-flex whitespace-nowrap shrink-0 items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{reviewSession.recordId ? "Update Record" : "Save Invoice"}</span>
          </button>

          <button
            type="button"
            onClick={() => requestExport("json")}
            className="inline-flex whitespace-nowrap shrink-0 items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100 dark:border-emerald-900 dark:bg-emerald-950/70 dark:text-emerald-300"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export JSON</span>
          </button>

          <button
            type="button"
            onClick={() => requestExport("csv")}
            className="inline-flex whitespace-nowrap shrink-0 items-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-3.5 py-2 text-xs font-semibold text-sky-800 transition hover:bg-sky-100 dark:border-sky-900 dark:bg-sky-950/70 dark:text-sky-300"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {isFailed && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-200">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
            <span>
              {reviewSession.humanApproved
                ? "Human approval has been granted for this failed-validation invoice."
                : "Validation failed. Fix the flagged fields and click Revalidate, or approve explicitly before exporting."}
            </span>
          </div>
          {!reviewSession.humanApproved && (
            <button
              type="button"
              onClick={() => setReviewSession({ ...reviewSession, humanApproved: true })}
              className="inline-flex whitespace-nowrap shrink-0 items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
            >
              <CheckCircle className="h-3.5 w-3.5" />
              <span>Mark Approved</span>
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-5">
          <InvoicePreview
            sourceFilename={reviewSession.sourceFilename ?? "invoice"}
            extractionMethod={reviewSession.extractionMethod ?? "pasted_text"}
            previewDataUrl={reviewSession.previewDataUrl ?? null}
            rawText={reviewSession.rawText ?? ""}
            invoiceData={safeInvoiceData}
          />
          <ConfidenceCard confidence={safeConfidence} />
        </div>

        <div className="space-y-6 lg:col-span-7">
          <EditableInvoiceForm data={safeInvoiceData} onChange={handleFieldChange} />
          <ValidationReport report={safeReport} />
        </div>
      </div>
    </div>
  );
}
