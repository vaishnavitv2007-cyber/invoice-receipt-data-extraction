/**
 * Phase 2: Authenticated Invoice History & Search Page (/history).
 *
 * Security Rules:
 *   - Credentials are NEVER hardcoded in frontend code.
 *   - Supports runtime HTTP Basic Auth login, plus an inline first-run admin
 *     credential setup form if backend ADMIN_USERNAME/ADMIN_PASSWORD are unset.
 */

import {
  AlertCircle,
  Clock,
  ExternalLink,
  Lock,
  LogOut,
  RefreshCw,
  Search,
  ShieldPlus,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useAppContext } from "../App";
import {
  deleteInvoice,
  getApiErrorMessage,
  getAuthStatus,
  getHistory,
  setupInitialAdmin,
} from "../services/api";
import type { AuthStatusResponse, InvoiceRecord } from "../types/invoice";
import { formatDecimal, formatPercent } from "../utils/normalize";

export default function HistoryPage() {
  const navigate = useNavigate();
  const { authCredentials, setAuthCredentials, addToast } = useAppContext();

  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);
  const [authStatusError, setAuthStatusError] = useState<string | null>(null);
  const [usernameInput, setUsernameInput] = useState("");
  const [passwordInput, setPasswordInput] = useState("");
  const [vendorFilter, setVendorFilter] = useState("");
  const [invoiceNumberFilter, setInvoiceNumberFilter] = useState("");
  const [dateFilter, setDateFilter] = useState("");

  const [records, setRecords] = useState<InvoiceRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const loadAuthStatus = useCallback(() => {
    setAuthStatusError(null);
    getAuthStatus()
      .then(setAuthStatus)
      .catch((err) => {
        setAuthStatusError(getApiErrorMessage(err));
      });
  }, []);

  useEffect(() => {
    loadAuthStatus();
  }, [loadAuthStatus]);

  const fetchRecords = useCallback(
    async (creds = authCredentials) => {
      if (!creds) return;
      setIsLoading(true);
      setHistoryError(null);
      setConfirmDeleteId(null);
      try {
        const res = await getHistory(creds, {
          vendor: vendorFilter,
          invoice_number: invoiceNumberFilter,
          date: dateFilter,
        });
        setRecords(Array.isArray(res.items) ? res.items : []);
        setTotal(res.total ?? 0);
      } catch (err) {
        const message = getApiErrorMessage(err);
        setHistoryError(message);
        addToast(message, "error");
        const lower = message.toLowerCase();
        if (lower.includes("invalid") || lower.includes("authentication") || lower.includes("configured")) {
          setAuthCredentials(null);
        }
      } finally {
        setIsLoading(false);
      }
    },
    [authCredentials, vendorFilter, invoiceNumberFilter, dateFilter, addToast, setAuthCredentials]
  );

  useEffect(() => {
    if (authCredentials) {
      fetchRecords(authCredentials);
    }
  }, [authCredentials, fetchRecords]);

  const handleInitialSetup = async (e: FormEvent) => {
    e.preventDefault();
    if (usernameInput.trim().length < 3 || passwordInput.length < 6) {
      addToast("Username must be at least 3 chars and password at least 6 chars.", "warning");
      return;
    }
    setIsLoading(true);
    try {
      await setupInitialAdmin(usernameInput.trim(), passwordInput);
      const creds = { username: usernameInput.trim(), password: passwordInput };
      setAuthStatus({ configured: true, mode: "claimed" });
      setAuthCredentials(creds);
      const res = await getHistory(creds, {});
      setRecords(Array.isArray(res.items) ? res.items : []);
      setTotal(res.total ?? 0);
      setPasswordInput("");
      addToast("Admin credentials created and History unlocked.", "success");
    } catch (err) {
      addToast(getApiErrorMessage(err), "error");
    } finally {
      setIsLoading(false);
    }
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (!usernameInput.trim() || !passwordInput) {
      addToast("Enter both username and password.", "warning");
      return;
    }
    const creds = { username: usernameInput.trim(), password: passwordInput };
    setIsLoading(true);
    try {
      const res = await getHistory(creds, {});
      setAuthCredentials(creds);
      setRecords(Array.isArray(res.items) ? res.items : []);
      setTotal(res.total ?? 0);
      setPasswordInput("");
      addToast("Authenticated successfully.", "success");
    } catch (err) {
      addToast(getApiErrorMessage(err), "error");
    } finally {
      setIsLoading(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!authCredentials) return;
    try {
      await deleteInvoice(id, authCredentials);
      setConfirmDeleteId(null);
      addToast(`Deleted invoice #${id}.`, "success");
      fetchRecords(authCredentials);
    } catch (err) {
      addToast(getApiErrorMessage(err), "error");
    }
  };

  if (!authCredentials) {
    if (authStatusError) {
      return (
        <div className="mx-auto mt-8 max-w-md rounded-xl border border-rose-200 bg-white p-6 text-center dark:border-rose-900/70 dark:bg-slate-900">
          <AlertCircle className="mx-auto mb-3 h-6 w-6 text-rose-500" />
          <p className="text-sm text-slate-700 dark:text-slate-200">{authStatusError}</p>
          <button
            type="button"
            onClick={loadAuthStatus}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Retry</span>
          </button>
        </div>
      );
    }

    if (authStatus === null) {
      return (
        <div className="flex h-48 items-center justify-center text-sm text-slate-500 dark:text-slate-400">
          Checking authentication status...
        </div>
      );
    }

    const isUnclaimed = authStatus.mode === "unclaimed";

    return (
      <div className="animate-fade-slide-up mx-auto mt-8 max-w-md rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-400">
            {isUnclaimed ? <ShieldPlus className="h-5 w-5" /> : <Lock className="h-5 w-5" />}
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">
              {isUnclaimed ? "Configure Admin Access" : "Protected Invoice History"}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isUnclaimed
                ? "Create your first-run Basic Auth credentials to protect History & Delete"
                : "HTTP Basic Authentication required"}
            </p>
          </div>
        </div>

        <form onSubmit={isUnclaimed ? handleInitialSetup : handleLogin} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              Admin Username
            </label>
            <input
              type="text"
              value={usernameInput}
              onChange={(e) => setUsernameInput(e.target.value)}
              autoComplete="username"
              placeholder={isUnclaimed ? "Choose username (min 3 chars)" : "Enter username"}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              Admin Password
            </label>
            <input
              type="password"
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              autoComplete={isUnclaimed ? "new-password" : "current-password"}
              placeholder={isUnclaimed ? "Choose password (min 6 chars)" : "Enter password"}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>
          <button
            type="submit"
            disabled={isLoading}
            className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-60"
          >
            {isLoading
              ? "Please wait..."
              : isUnclaimed
              ? "Set Credentials & Unlock"
              : "Unlock History"}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="animate-fade-slide-up space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Saved Invoice History
          </h1>
          <p className="text-sm tabular-nums text-slate-500 dark:text-slate-400">
            Showing {records.length} of {total} persisted record(s)
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setAuthCredentials(null);
            setRecords([]);
            setHistoryError(null);
          }}
          className="inline-flex whitespace-nowrap shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Lock Session</span>
        </button>
      </div>

      {/* Search Filters */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          fetchRecords();
        }}
        className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-4 dark:border-slate-800 dark:bg-slate-900"
      >
        <input
          type="text"
          value={vendorFilter}
          onChange={(e) => setVendorFilter(e.target.value)}
          placeholder="Search by vendor..."
          className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
        />
        <input
          type="text"
          value={invoiceNumberFilter}
          onChange={(e) => setInvoiceNumberFilter(e.target.value)}
          placeholder="Search invoice number..."
          className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-mono dark:border-slate-700 dark:bg-slate-950 dark:text-white"
        />
        <input
          type="text"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          placeholder="Date (YYYY-MM-DD)..."
          className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-mono dark:border-slate-700 dark:bg-slate-950 dark:text-white"
        />
        <button
          type="submit"
          disabled={isLoading}
          className="inline-flex whitespace-nowrap items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          <Search className="h-4 w-4" />
          <span>Search</span>
        </button>
      </form>

      {historyError && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900 dark:border-rose-900/70 dark:bg-rose-950/60 dark:text-rose-200">
          <span>{historyError}</span>
          <button
            type="button"
            onClick={() => fetchRecords()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Results Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm dark:divide-slate-800">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-500 dark:bg-slate-950 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3">Invoice #</th>
                <th className="px-4 py-3">Vendor</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3 text-right">Grand Total</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Confidence</th>
                <th className="px-4 py-3 text-right">Processing</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {isLoading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                    Loading invoice history...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                    No saved invoices match your search criteria.
                  </td>
                </tr>
              ) : (
                records.map((rec) => {
                  const status = rec.validation_report?.overall_status ?? "WARNING";
                  const statusColor =
                    status === "PASS"
                      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300"
                      : status === "FAIL"
                      ? "bg-rose-50 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300"
                      : "bg-amber-50 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300";

                  const formattedTotal = formatDecimal(rec.invoice_data?.grand_total, 2, "null");

                  return (
                    <tr
                      key={rec.id}
                      className="transition hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900 dark:text-white">
                        {rec.invoice_data?.invoice_number ?? "null"}
                      </td>
                      <td className="px-4 py-3 text-slate-700 dark:text-slate-200">
                        {rec.invoice_data?.vendor_name ?? "null"}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">
                        {rec.invoice_data?.invoice_date ?? "null"}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-medium tabular-nums text-slate-900 dark:text-white">
                        {rec.invoice_data?.currency && formattedTotal !== "null"
                          ? `${rec.invoice_data.currency} `
                          : ""}
                        {formattedTotal}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${statusColor}`}>
                          {status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                        {formatPercent(rec.confidence?.final_confidence_score, 1)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5" />
                          {rec.processing_time_ms ?? 0} ms
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => navigate(`/review/${rec.id}`)}
                            className="inline-flex whitespace-nowrap items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            <ExternalLink className="h-3 w-3" />
                            <span>Open</span>
                          </button>

                          {confirmDeleteId === rec.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleDelete(rec.id)}
                                className="rounded-lg bg-rose-600 px-2 py-1 text-xs font-semibold text-white hover:bg-rose-700"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded-lg border border-slate-300 px-2 py-1 text-xs text-slate-600 dark:border-slate-700 dark:text-slate-300"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(rec.id)}
                              aria-label={`Delete invoice ${rec.id}`}
                              className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
