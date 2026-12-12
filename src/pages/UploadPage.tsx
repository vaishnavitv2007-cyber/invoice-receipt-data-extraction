/**
 * Phase 1: Upload & Paste Page (/).
 * Supports Drag & Drop PDF/PNG/JPG/JPEG (max 10 MB), raw text paste,
 * quick SAMPLE invoice presets for instant testing, inline error recovery,
 * and upload progress tracking.
 */

import { AlertCircle, ClipboardPaste, FileUp, Sparkles, X } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAppContext } from "../App";
import FileDropzone from "../components/FileDropzone";
import LoadingOverlay from "../components/LoadingOverlay";
import {
  extractInvoiceFile,
  extractInvoiceText,
  getApiErrorMessage,
} from "../services/api";

const SAMPLE_PASS_TEXT = `SAMPLE Maple Leaf Apparel Co.
18 Commercial Street, Bengaluru 560001
GSTIN: 29AABCM1001A1Z2
Invoice No: RET-2026-001
Invoice Date: 2026-01-12
Due Date: 2026-01-27
Bill To: Rohan Verma
Currency: INR
PO Number: PO-1001

Items:
1. Cotton Kurta | Qty: 2 | Unit Price: 800.00 | Amount: 1600.00
2. Denim Jeans | Qty: 1 | Unit Price: 1400.00 | Amount: 1400.00

Subtotal: 3000.00
Tax (12%): 360.00
Discount: 100.00
Shipping: 40.00
Grand Total: 3300.00
Payment Method: Card`;

const SAMPLE_FAULTY_TEXT = `SAMPLE FreshBasket Hypermarket
55 Anna Salai, Chennai 600002
Invoice No: SUP-2026-412
Invoice Date: 2026-02-03
Bill To: Priya Menon
Currency: INR

Items:
1. Organic Rice 5kg | Qty: 1 | Unit Price: 450.00 | Amount: 450.00
2. Olive Oil 1L | Qty: 1 | Unit Price: 850.00 | Amount: 850.00
3. Whole Wheat Bread | Qty: 2 | Unit Price: 50.00 | Amount: 100.00

Subtotal: 1400.00
Tax (5%): 70.00
Discount: 50.00
Grand Total: 1520.00
Payment Method: Card`;

export default function UploadPage() {
  const navigate = useNavigate();
  const { addToast, setReviewSession } = useAppContext();

  const [mode, setMode] = useState<"file" | "text">("file");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [pastedText, setPastedText] = useState<string>("");
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleExtract = async () => {
    setErrorMessage(null);

    if (mode === "file" && !selectedFile) {
      const msg = "Please select a PDF, PNG, JPG, or JPEG file first.";
      setErrorMessage(msg);
      addToast(msg, "warning");
      return;
    }
    if (mode === "text" && pastedText.trim().length < 10) {
      const msg = "Please paste at least 10 characters of invoice text.";
      setErrorMessage(msg);
      addToast(msg, "warning");
      return;
    }

    setIsProcessing(true);
    setUploadProgress(0);

    try {
      const result =
        mode === "file" && selectedFile
          ? await extractInvoiceFile(selectedFile, (pct) => setUploadProgress(pct))
          : await extractInvoiceText(pastedText, (pct) => setUploadProgress(pct));

      if (!result?.extracted_data || !result?.validation_report || !result?.confidence) {
        throw new Error("Extraction returned an incomplete response. Please retry.");
      }

      setReviewSession({
        recordId: null,
        sourceFilename: result.source_filename ?? "invoice",
        extractionMethod: result.extraction_method ?? "pasted_text",
        ocrQualityScore: result.ocr_quality_score ?? 0,
        rawText: result.raw_text ?? "",
        invoiceData: result.extracted_data,
        validationReport: result.validation_report,
        confidence: result.confidence,
        processingTimeMs: result.processing_time_ms ?? 0,
        previewDataUrl: result.preview_data_url ?? null,
        humanApproved: false,
      });

      addToast(
        `Extracted via ${result.extraction_method} in ${result.processing_time_ms} ms.`,
        "success"
      );
      navigate("/review");
    } catch (err) {
      const msg = getApiErrorMessage(err);
      setErrorMessage(msg);
      addToast(msg, "error");
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="animate-fade-slide-up mx-auto max-w-3xl space-y-6">
      <LoadingOverlay
        visible={isProcessing}
        uploadPercent={uploadProgress}
        isFileUpload={mode === "file"}
      />

      <div className="space-y-2 text-center">
        <h1 className="text-balance text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
          Invoice &amp; Receipt Extraction
        </h1>
        <p className="mx-auto max-w-xl text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          Upload a PDF or receipt image, or paste raw text. Every extracted number is audited by
          deterministic financial rules before export.
        </p>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900 dark:border-rose-900/70 dark:bg-rose-950/60 dark:text-rose-200"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            aria-label="Dismiss error"
            className="rounded p-1 opacity-75 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-5 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-950">
          <button
            type="button"
            disabled={isProcessing}
            onClick={() => {
              setMode("file");
              setErrorMessage(null);
            }}
            className={`inline-flex whitespace-nowrap items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-colors disabled:opacity-60 ${
              mode === "file"
                ? "bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            }`}
          >
            <FileUp className="h-4 w-4" />
            <span>Upload File</span>
          </button>
          <button
            type="button"
            disabled={isProcessing}
            onClick={() => {
              setMode("text");
              setErrorMessage(null);
            }}
            className={`inline-flex whitespace-nowrap items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-colors disabled:opacity-60 ${
              mode === "text"
                ? "bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            }`}
          >
            <ClipboardPaste className="h-4 w-4" />
            <span>Paste Text</span>
          </button>
        </div>

        {mode === "file" ? (
          <FileDropzone
            selectedFile={selectedFile}
            onFileSelect={(file) => {
              setSelectedFile(file);
              setErrorMessage(null);
            }}
            onError={(msg) => {
              setErrorMessage(msg);
              addToast(msg, "error");
            }}
            uploadProgress={uploadProgress}
            isUploading={isProcessing}
          />
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="pasted-invoice-text"
                className="text-xs font-medium text-slate-600 dark:text-slate-400"
              >
                Raw invoice or receipt text
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={() => {
                    setPastedText(SAMPLE_PASS_TEXT);
                    setErrorMessage(null);
                  }}
                  className="whitespace-nowrap rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Load Clean Sample
                </button>
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={() => {
                    setPastedText(SAMPLE_FAULTY_TEXT);
                    setErrorMessage(null);
                  }}
                  className="whitespace-nowrap rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Load Faulty Sample
                </button>
              </div>
            </div>
            <textarea
              id="pasted-invoice-text"
              rows={11}
              disabled={isProcessing}
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              placeholder="Paste invoice text here, or load one of the SAMPLE presets above..."
              className="w-full rounded-lg border border-slate-300 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-4 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Digital PDFs extract text directly · Scanned images run Tesseract OCR with Gemini Vision fallback
          </p>
          <button
            type="button"
            disabled={isProcessing}
            onClick={handleExtract}
            className="inline-flex whitespace-nowrap shrink-0 items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Sparkles className="h-4 w-4" />
            <span>{isProcessing ? "Extracting..." : "Extract & Validate"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
