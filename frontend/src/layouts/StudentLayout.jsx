import { useState } from "react";
import { Link, Outlet, useNavigate } from "react-router-dom";
import { LogOut } from "lucide-react";
import Wordmark from "../components/Wordmark.jsx";
import { Spinner } from "../components/FormControls.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { initials } from "../lib/format.js";

export default function StudentLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    setLoggingOut(true);
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="relative min-h-screen bg-white">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-gradient-to-b from-brand-50/80 via-brand-50/25 to-white"
        aria-hidden="true"
      />

      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/85 backdrop-blur-md">
        <div className="relative mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Link
            to="/dashboard"
            aria-label="NASU Students dashboard"
            className="rounded-lg focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/15"
          >
            <Wordmark />
          </Link>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-[13px] font-bold text-brand-700 ring-1 ring-inset ring-brand-100">
                {initials(user.full_name)}
              </div>
              <div className="hidden text-right leading-tight md:block">
                <p className="max-w-[220px] truncate text-sm font-semibold text-navy-900">
                  {user.full_name}
                </p>
                <p className="text-xs font-medium text-slate-500">ID {user.student_id}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="btn btn-secondary btn-sm"
            >
              {loggingOut ? <Spinner size={14} /> : <LogOut size={15} />}
              <span>{loggingOut ? "Signing out..." : "Log out"}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="relative mx-auto w-full max-w-6xl px-4 pb-20 pt-8 sm:px-6 sm:pt-10 lg:px-8">
        <Outlet />
      </main>
    </div>
  );
}
