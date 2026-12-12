/**
 * Clean 3-zone Top Navigation Bar with Dark Mode toggle.
 */

import { Moon, Sun } from "lucide-react";
import { NavLink } from "react-router-dom";
import { useAppContext } from "../App";

export default function Navbar() {
  const { darkMode, toggleDarkMode, reviewSession } = useAppContext();

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `whitespace-nowrap shrink-0 border-b-2 py-1 text-sm font-medium transition-colors ${
      isActive
        ? "border-indigo-600 text-slate-900 dark:border-indigo-400 dark:text-white"
        : "border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:text-slate-400 dark:hover:border-slate-700 dark:hover:text-white"
    }`;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6 lg:px-8">
        <NavLink
          to="/"
          className="whitespace-nowrap shrink-0 text-lg font-bold tracking-tight text-slate-900 dark:text-white"
        >
          LedgerLens
        </NavLink>

        <nav className="flex items-center gap-6 overflow-x-auto">
          <NavLink to="/" end className={navLinkClass}>
            Upload
          </NavLink>
          {reviewSession && (
            <NavLink to="/review" className={navLinkClass}>
              Review
            </NavLink>
          )}
          <NavLink to="/history" className={navLinkClass}>
            History
          </NavLink>
          <NavLink to="/dashboard" className={navLinkClass}>
            Dashboard
          </NavLink>
        </nav>

        <div className="flex shrink-0 items-center">
          <button
            type="button"
            onClick={toggleDarkMode}
            aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            {darkMode ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </header>
  );
}
