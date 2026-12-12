/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import ErrorBoundary from "./components/ErrorBoundary";
import Navbar from "./components/Navbar";
import ToastContainer, { type ToastItem, type ToastVariant } from "./components/ToastContainer";
import DashboardPage from "./pages/DashboardPage";
import HistoryPage from "./pages/HistoryPage";
import NotFoundPage from "./pages/NotFoundPage";
import ReviewPage from "./pages/ReviewPage";
import UploadPage from "./pages/UploadPage";
import type { BasicAuthCredentials, ReviewSessionState } from "./types/invoice";

interface AppContextValue {
  darkMode: boolean;
  toggleDarkMode: () => void;
  addToast: (message: string, variant?: ToastVariant) => void;
  reviewSession: ReviewSessionState | null;
  setReviewSession: (session: ReviewSessionState | null) => void;
  authCredentials: BasicAuthCredentials | null;
  setAuthCredentials: (creds: BasicAuthCredentials | null) => void;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export function useAppContext(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error("useAppContext must be used inside AppProvider.");
  }
  return ctx;
}

function readDarkModePreference(): boolean {
  try {
    return window.localStorage.getItem("ledgerlens_dark_mode") === "true";
  } catch {
    return false;
  }
}

function writeDarkModePreference(value: boolean): void {
  try {
    window.localStorage.setItem("ledgerlens_dark_mode", String(value));
  } catch {
    // Ignore restricted storage environments
  }
}

function AppProvider({ children }: { children: ReactNode }) {
  const [darkMode, setDarkMode] = useState<boolean>(readDarkModePreference);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [reviewSession, setReviewSession] = useState<ReviewSessionState | null>(null);
  const [authCredentials, setAuthCredentials] = useState<BasicAuthCredentials | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    writeDarkModePreference(darkMode);
  }, [darkMode]);

  const toggleDarkMode = useCallback(() => {
    setDarkMode((prev) => !prev);
  }, []);

  const addToast = useCallback((message: string, variant: ToastVariant = "info") => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, message, variant }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  return (
    <AppContext.Provider
      value={{
        darkMode,
        toggleDarkMode,
        addToast,
        reviewSession,
        setReviewSession,
        authCredentials,
        setAuthCredentials,
      }}
    >
      <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors duration-200 dark:bg-slate-950 dark:text-slate-100">
        {children}
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </div>
    </AppContext.Provider>
  );
}

function AppRoutes() {
  const location = useLocation();
  return (
    <ErrorBoundary key={location.pathname}>
      <Routes>
        <Route path="/" element={<UploadPage />} />
        <Route path="/review" element={<ReviewPage />} />
        <Route path="/review/:id" element={<ReviewPage />} />
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </ErrorBoundary>
  );
}

export default function App() {
  return (
    <AppProvider>
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <AppRoutes />
      </main>
    </AppProvider>
  );
}
