/**
 * Multi-Stage Loading Animation displayed while OCR, Gemini, and Rules execute.
 */

import { Cpu, FileSearch, Loader2, ShieldCheck } from "lucide-react";

interface LoadingOverlayProps {
  visible: boolean;
  uploadPercent: number;
  isFileUpload: boolean;
}

export default function LoadingOverlay({
  visible,
  uploadPercent,
  isFileUpload,
}: LoadingOverlayProps) {
  if (!visible) return null;

  const activeStage = uploadPercent < 100 && isFileUpload ? 1 : 2;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <div className="animate-fade-slide-up w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-400">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Processing Document
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Running OCR, Gemini JSON extraction, and financial rule checks
            </p>
          </div>
        </div>

        <div className="mb-5">
          <div className="mb-1.5 flex justify-between text-xs font-medium text-slate-600 dark:text-slate-300">
            <span>{activeStage === 1 ? "Uploading payload..." : "Analyzing on server..."}</span>
            <span className="font-mono tabular-nums">{uploadPercent}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-indigo-600 transition-all duration-200"
              style={{ width: `${uploadPercent}%` }}
            />
          </div>
        </div>

        <ul className="space-y-2.5 text-sm">
          <li className="flex items-center gap-2.5 text-slate-700 dark:text-slate-200">
            <FileSearch className="h-4 w-4 shrink-0 text-indigo-500" />
            <span>1. File security &amp; adaptive OCR / Vision routing</span>
          </li>
          <li className="flex items-center gap-2.5 text-slate-700 dark:text-slate-200">
            <Cpu className="h-4 w-4 shrink-0 text-indigo-500" />
            <span>2. Strict Gemini schema extraction (zero estimation)</span>
          </li>
          <li className="flex items-center gap-2.5 text-slate-700 dark:text-slate-200">
            <ShieldCheck className="h-4 w-4 shrink-0 text-indigo-500" />
            <span>3. Rule-based math audit &amp; confidence heuristic</span>
          </li>
        </ul>
      </div>
    </div>
  );
}
