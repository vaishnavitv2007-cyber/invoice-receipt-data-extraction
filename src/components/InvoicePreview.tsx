/**
 * Original Invoice Preview Panel (Visual Preview / Raw OCR Text / Extracted JSON).
 */

import { Code2, Eye, FileText } from "lucide-react";
import { useEffect, useState } from "react";
import type { ExtractionMethod, InvoiceData } from "../types/invoice";

interface InvoicePreviewProps {
  sourceFilename: string;
  extractionMethod: ExtractionMethod;
  previewDataUrl: string | null;
  rawText: string;
  invoiceData: InvoiceData;
}

function safePrettyJson(value: unknown): string {
  try {
    return JSON.stringify(value ?? {}, null, 2);
  } catch {
    return "{}";
  }
}

export default function InvoicePreview({
  sourceFilename,
  extractionMethod,
  previewDataUrl,
  rawText,
  invoiceData,
}: InvoicePreviewProps) {
  const [activeTab, setActiveTab] = useState<"visual" | "raw" | "json">(
    previewDataUrl ? "visual" : "raw"
  );
  const [imageLoadFailed, setImageLoadFailed] = useState(false);

  useEffect(() => {
    setImageLoadFailed(false);
    setActiveTab((prev) => {
      if (!previewDataUrl && prev === "visual") return "raw";
      return prev;
    });
  }, [previewDataUrl, sourceFilename]);

  const tabClass = (tab: "visual" | "raw" | "json") =>
    `inline-flex whitespace-nowrap shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
      activeTab === tab
        ? "bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white"
        : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
    }`;

  return (
    <div className="flex flex-col rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
        <div className="min-w-0">
          <h2 className="truncate text-sm font-semibold text-slate-900 dark:text-white">
            {sourceFilename || "invoice"}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Source engine: <span className="font-mono">{extractionMethod || "pasted_text"}</span>
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-950">
          {previewDataUrl && (
            <button type="button" onClick={() => setActiveTab("visual")} className={tabClass("visual")}>
              <Eye className="h-3.5 w-3.5" />
              <span>Preview</span>
            </button>
          )}
          <button type="button" onClick={() => setActiveTab("raw")} className={tabClass("raw")}>
            <FileText className="h-3.5 w-3.5" />
            <span>Raw Text</span>
          </button>
          <button type="button" onClick={() => setActiveTab("json")} className={tabClass("json")}>
            <Code2 className="h-3.5 w-3.5" />
            <span>JSON</span>
          </button>
        </div>
      </div>

      <div className="max-h-[580px] overflow-auto p-5">
        {activeTab === "visual" && previewDataUrl && (
          <div className="flex justify-center rounded-lg bg-slate-100 p-3 dark:bg-slate-950">
            {imageLoadFailed ? (
              <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                Visual preview could not be rendered for this file. View the Raw Text or JSON tab instead.
              </p>
            ) : (
              <img
                src={previewDataUrl}
                alt={`Preview of ${sourceFilename || "invoice"}`}
                onError={() => setImageLoadFailed(true)}
                className="max-h-[520px] w-auto rounded object-contain"
              />
            )}
          </div>
        )}

        {activeTab === "raw" && (
          <pre className="whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-800 dark:bg-slate-950 dark:text-slate-200">
            {rawText || "No raw text available."}
          </pre>
        )}

        {activeTab === "json" && (
          <pre className="whitespace-pre-wrap break-words rounded-lg bg-slate-950 p-4 font-mono text-xs leading-relaxed text-emerald-300">
            {safePrettyJson(invoiceData)}
          </pre>
        )}
      </div>
    </div>
  );
}
