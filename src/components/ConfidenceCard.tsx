/**
 * Heuristic Confidence Score Card (40% OCR + 40% Completeness + 20% Validation Rules).
 */

import { Info } from "lucide-react";
import type { ConfidenceBreakdown } from "../types/invoice";
import { formatPercent, normalizeConfidenceBreakdown } from "../utils/normalize";

export default function ConfidenceCard({
  confidence,
}: {
  confidence: ConfidenceBreakdown | null | undefined;
}) {
  const safe = normalizeConfidenceBreakdown(confidence);

  const scoreColor =
    safe.final_confidence_score >= 80
      ? "text-emerald-600 dark:text-emerald-400"
      : safe.final_confidence_score >= 60
      ? "text-amber-600 dark:text-amber-400"
      : "text-rose-600 dark:text-rose-400";

  const bars = [
    {
      label: "OCR Quality (40% weight)",
      value: safe.ocr_quality_score,
      color: "bg-indigo-600",
    },
    {
      label: "Field Completeness (40% weight)",
      value: safe.field_completeness_score,
      color: "bg-sky-500",
    },
    {
      label: "Validation Rules Passed (20% weight)",
      value: safe.validation_rules_score,
      color: "bg-emerald-500",
    },
  ];

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Confidence Score
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Weighted engineering heuristic
          </p>
        </div>
        <span className={`font-mono text-2xl font-bold tabular-nums ${scoreColor}`}>
          {formatPercent(safe.final_confidence_score, 1)}
        </span>
      </div>

      <div className="space-y-3">
        {bars.map((bar) => (
          <div key={bar.label}>
            <div className="mb-1 flex justify-between text-xs font-medium text-slate-600 dark:text-slate-300">
              <span>{bar.label}</span>
              <span className="font-mono tabular-nums">{formatPercent(bar.value, 1)}</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
              <div
                className={`h-full rounded-full transition-all duration-300 ${bar.color}`}
                style={{ width: `${Math.min(100, Math.max(0, bar.value))}%` }}
              />
            </div>
          </div>
        ))}
      </div>

      <div className="mt-4 rounded-lg bg-slate-50 p-3 text-xs text-slate-700 dark:bg-slate-950 dark:text-slate-300">
        <p className="font-mono font-medium tabular-nums">{safe.formula_explanation}</p>
        <p className="mt-1.5 flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{safe.is_heuristic_note}</span>
        </p>
      </div>
    </div>
  );
}
