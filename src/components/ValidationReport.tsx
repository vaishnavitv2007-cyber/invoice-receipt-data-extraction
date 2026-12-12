/**
 * Rule-Based Validation Report Display (PASS / FAIL / WARNING).
 */

import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import type { ValidationReport as ValidationReportType, ValidationStatus } from "../types/invoice";
import { normalizeValidationReport } from "../utils/normalize";

function StatusLabel({ status }: { status: ValidationStatus }) {
  if (status === "PASS") {
    return (
      <span className="inline-flex whitespace-nowrap shrink-0 items-center gap-1.5 rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
        <CheckCircle2 className="h-3.5 w-3.5" />
        PASS
      </span>
    );
  }
  if (status === "FAIL") {
    return (
      <span className="inline-flex whitespace-nowrap shrink-0 items-center gap-1.5 rounded-md bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 dark:bg-rose-950/70 dark:text-rose-300">
        <XCircle className="h-3.5 w-3.5" />
        FAIL
      </span>
    );
  }
  return (
    <span className="inline-flex whitespace-nowrap shrink-0 items-center gap-1.5 rounded-md bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 dark:bg-amber-950/70 dark:text-amber-300">
      <AlertTriangle className="h-3.5 w-3.5" />
      WARNING
    </span>
  );
}

export default function ValidationReport({
  report,
}: {
  report: ValidationReportType | null | undefined;
}) {
  const safeReport = normalizeValidationReport(report);
  const rules = Array.isArray(safeReport.rules) ? safeReport.rules : [];

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-800">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Rule-Based Validation Report
          </h2>
          <p className="mt-0.5 text-xs tabular-nums text-slate-500 dark:text-slate-400">
            {safeReport.passed_count} passed · {safeReport.warning_count} warnings ·{" "}
            {safeReport.failed_count} failed
          </p>
        </div>
        <StatusLabel status={safeReport.overall_status} />
      </div>

      {rules.length === 0 ? (
        <p className="rounded-lg bg-slate-50 p-4 text-center text-xs text-slate-500 dark:bg-slate-950 dark:text-slate-400">
          No validation rule results are available. Click &ldquo;Revalidate&rdquo; to run all financial checks.
        </p>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {rules.map((rule) => (
            <div
              key={rule.rule_id}
              className="flex items-start justify-between gap-4 py-3 first:pt-1 last:pb-1"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-medium text-slate-500 dark:text-slate-400">
                    {rule.rule_id}
                  </span>
                  <span className="text-sm font-medium text-slate-900 dark:text-white">
                    {rule.rule_name}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {rule.message}
                </p>
              </div>
              <StatusLabel status={rule.status} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
