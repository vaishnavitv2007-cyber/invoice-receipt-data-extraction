/**
 * Phase 2: Analytics Dashboard (/dashboard) with Chart.js visualizations.
 * Protected against API errors, malformed stats, and Chart.js render failures.
 */

import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
} from "chart.js";
import {
  AlertCircle,
  CheckCircle2,
  FileSpreadsheet,
  Gauge,
  RefreshCw,
  UploadCloud,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Bar, Doughnut, Line } from "react-chartjs-2";
import { useNavigate } from "react-router-dom";
import { useAppContext } from "../App";
import ErrorBoundary from "../components/ErrorBoundary";
import { getApiErrorMessage, getDashboardStats } from "../services/api";
import type { DashboardStatsResponse } from "../types/invoice";
import { formatDecimal, formatPercent, normalizeDashboardStats } from "../utils/normalize";

ChartJS.register(
  ArcElement,
  BarElement,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Tooltip,
  Legend,
  Filler
);

export default function DashboardPage() {
  const navigate = useNavigate();
  const { darkMode, addToast } = useAppContext();
  const [stats, setStats] = useState<DashboardStatsResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadStats = useCallback(
    async (isCancelled: () => boolean = () => false) => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const res = await getDashboardStats();
        if (!isCancelled()) {
          setStats(normalizeDashboardStats(res));
        }
      } catch (err) {
        if (!isCancelled()) {
          const msg = getApiErrorMessage(err);
          setLoadError(msg);
          addToast(msg, "error");
        }
      } finally {
        if (!isCancelled()) {
          setIsLoading(false);
        }
      }
    },
    [addToast]
  );

  useEffect(() => {
    let cancelled = false;
    loadStats(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [loadStats]);

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((n) => (
          <div
            key={n}
            className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
          />
        ))}
      </div>
    );
  }

  if (loadError || !stats) {
    return (
      <div className="mx-auto max-w-lg rounded-xl border border-rose-200 bg-white p-8 text-center dark:border-rose-900/70 dark:bg-slate-900">
        <AlertCircle className="mx-auto mb-3 h-7 w-7 text-rose-500" />
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          Unable to Load Dashboard Analytics
        </h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          {loadError || "Dashboard metrics could not be retrieved."}
        </p>
        <button
          type="button"
          onClick={() => loadStats()}
          className="mt-5 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          <RefreshCw className="h-4 w-4" />
          <span>Retry</span>
        </button>
      </div>
    );
  }

  if (stats.total_invoices === 0) {
    return (
      <div className="mx-auto max-w-lg rounded-xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
        <h1 className="text-lg font-bold text-slate-900 dark:text-white">
          No Saved Invoices Yet
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Extract, review, and save at least one invoice to populate dashboard KPIs and charts.
        </p>
        <button
          type="button"
          onClick={() => navigate("/")}
          className="mt-5 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          <UploadCloud className="h-4 w-4" />
          <span>Upload First Invoice</span>
        </button>
      </div>
    );
  }

  const textColor = darkMode ? "#cbd5e1" : "#334155";
  const gridColor = darkMode ? "rgba(148, 163, 184, 0.14)" : "rgba(15, 23, 42, 0.08)";

  const statusDist = stats.status_distribution ?? { PASS: 0, WARNING: 0, FAIL: 0 };
  const doughnutData = {
    labels: ["Correct (PASS)", "Warnings (WARNING)", "Incorrect (FAIL)"],
    datasets: [
      {
        data: [statusDist.PASS ?? 0, statusDist.WARNING ?? 0, statusDist.FAIL ?? 0],
        backgroundColor: ["#10b981", "#f59e0b", "#f43f5e"],
        borderWidth: 0,
      },
    ],
  };

  const breakdown = stats.validation_failure_breakdown ?? {};
  const failureLabels = Object.keys(breakdown);
  const failureValues = Object.values(breakdown);

  const failureBarData = {
    labels: failureLabels.length > 0 ? failureLabels : ["No Failures Recorded"],
    datasets: [
      {
        label: "Failure Count",
        data: failureValues.length > 0 ? failureValues : [0],
        backgroundColor: "#f43f5e",
        borderRadius: 6,
      },
    ],
  };

  const trend = Array.isArray(stats.recent_confidence_trend)
    ? stats.recent_confidence_trend
    : [];
  const trendData = {
    labels: trend.length > 0 ? trend.map((pt) => pt.label) : ["No Data"],
    datasets: [
      {
        label: "Confidence Score (%)",
        data: trend.length > 0 ? trend.map((pt) => pt.confidence) : [0],
        borderColor: "#6366f1",
        backgroundColor: "rgba(99, 102, 241, 0.18)",
        fill: true,
        tension: 0.3,
      },
    ],
  };

  const commonAxisOptions = {
    plugins: { legend: { labels: { color: textColor } } },
    scales: {
      x: { ticks: { color: textColor }, grid: { color: gridColor } },
      y: { ticks: { color: textColor }, grid: { color: gridColor }, beginAtZero: true },
    },
  };

  const kpis = [
    {
      title: "Total Invoices",
      value: stats.total_invoices,
      icon: FileSpreadsheet,
      accent: "text-indigo-600 bg-indigo-50 dark:bg-indigo-950 dark:text-indigo-400",
    },
    {
      title: "Correct Invoices",
      value: stats.correct_invoices,
      icon: CheckCircle2,
      accent: "text-emerald-600 bg-emerald-50 dark:bg-emerald-950 dark:text-emerald-400",
    },
    {
      title: "Incorrect Invoices",
      value: stats.incorrect_invoices,
      icon: XCircle,
      accent: "text-rose-600 bg-rose-50 dark:bg-rose-950 dark:text-rose-400",
    },
    {
      title: "Average Confidence",
      value: formatPercent(stats.average_confidence, 1),
      icon: Gauge,
      accent: "text-sky-600 bg-sky-50 dark:bg-sky-950 dark:text-sky-400",
    },
  ];

  return (
    <div className="animate-fade-slide-up space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Analytics Dashboard
          </h1>
          <p className="text-sm tabular-nums text-slate-500 dark:text-slate-400">
            Average processing time: {formatDecimal(stats.average_processing_time_ms, 0, "0")} ms
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.title}
              className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {kpi.title}
                </span>
                <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${kpi.accent}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-3 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                {kpi.value}
              </p>
            </div>
          );
        })}
      </div>

      <ErrorBoundary fallbackTitle="Chart rendering error">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-4 text-sm font-semibold text-slate-900 dark:text-white">
              Validation Outcome Distribution
            </h2>
            <div className="mx-auto max-w-xs">
              <Doughnut
                data={doughnutData}
                options={{
                  plugins: { legend: { position: "bottom", labels: { color: textColor } } },
                }}
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-4 text-sm font-semibold text-slate-900 dark:text-white">
              Validation Failures by Rule
            </h2>
            <Bar data={failureBarData} options={commonAxisOptions} />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="mb-4 text-sm font-semibold text-slate-900 dark:text-white">
            Recent Invoice Confidence Trend
          </h2>
          <Line data={trendData} options={commonAxisOptions} />
        </div>
      </ErrorBoundary>
    </div>
  );
}
