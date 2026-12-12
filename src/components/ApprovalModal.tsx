/**
 * Human Approval Gate Modal required before exporting failed-validation invoices.
 */

import { ShieldAlert } from "lucide-react";

interface ApprovalModalProps {
  open: boolean;
  failedCount: number;
  exportFormat: "json" | "csv";
  onCancel: () => void;
  onApproveAndExport: () => void;
}

export default function ApprovalModal({
  open,
  failedCount,
  exportFormat,
  onCancel,
  onApproveAndExport,
}: ApprovalModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <div className="animate-fade-slide-up w-full max-w-md rounded-xl border border-rose-200 bg-white p-6 shadow-xl dark:border-rose-900 dark:bg-slate-900">
        <div className="mb-3 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-rose-50 text-rose-600 dark:bg-rose-950 dark:text-rose-400">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            Human Approval Required
          </h3>
        </div>

        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          This invoice currently has <strong>{failedCount} failed validation rule(s)</strong>.
          Confirm that you have reviewed the discrepancies and explicitly approve exporting
          it as <span className="font-mono uppercase">{exportFormat}</span>.
        </p>

        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="whitespace-nowrap shrink-0 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onApproveAndExport}
            className="whitespace-nowrap shrink-0 rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-700"
          >
            Approve &amp; Export {exportFormat.toUpperCase()}
          </button>
        </div>
      </div>
    </div>
  );
}
