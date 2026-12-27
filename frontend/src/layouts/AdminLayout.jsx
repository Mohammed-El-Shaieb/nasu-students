import { useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { BookOpen, LogOut, Settings2, ShieldCheck, UserRound, Users } from "lucide-react";
import Wordmark from "../components/Wordmark.jsx";
import { Spinner } from "../components/FormControls.jsx";
import { useAuth } from "../context/AuthContext.jsx";

const navItems = [
  { to: "/admin/students", label: "Students", icon: Users },
  { to: "/admin/grades", label: "Grades", icon: BookOpen },
  { to: "/admin/settings", label: "Settings", icon: Settings2 },
];

function sidebarLinkClass({ isActive }) {
  return `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-400/25 ${
    isActive
      ? "bg-brand-600 text-white shadow-[0_10px_22px_-10px_rgba(47,111,237,0.9)]"
      : "text-slate-300 hover:bg-white/[0.06] hover:text-white"
  }`;
}

function mobileTabClass({ isActive }) {
  return `inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl px-1.5 py-2.5 text-sm font-semibold transition focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/15 sm:gap-2 sm:px-3.5 ${
    isActive ? "bg-brand-600 text-white shadow-sm" : "bg-slate-50 text-slate-600 hover:bg-slate-100"
  }`;
}

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    setLoggingOut(true);
    await logout();
    navigate("/admin/login", { replace: true });
  };

  return (
    <div className="min-h-screen bg-[#f5f7fb]">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col bg-navy-950 text-white lg:flex">
        <div className="flex h-16 shrink-0 items-center border-b border-white/10 px-6">
          <Link
            to="/admin/students"
            aria-label="NASU Students admin home"
            className="rounded-lg focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-400/25"
          >
            <Wordmark variant="light" />
          </Link>
        </div>

        <div className="px-6 pt-6">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.08] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-200 ring-1 ring-inset ring-white/10">
            <ShieldCheck size={12} />
            Administrator
          </span>
        </div>

        <nav aria-label="Admin navigation" className="mt-6 flex-1 space-y-1 px-3">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} className={sidebarLinkClass}>
              <Icon size={18} />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="shrink-0 border-t border-white/10 p-4">
          <div className="flex items-center gap-3 px-2 py-1.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/10 text-brand-100">
              <UserRound size={17} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-white">{user.username}</p>
              <p className="text-xs text-slate-400">Administrator</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="mt-2 flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-300 transition hover:bg-white/[0.06] hover:text-white focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-400/25 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loggingOut ? <Spinner size={16} /> : <LogOut size={17} />}
            {loggingOut ? "Signing out..." : "Log out"}
          </button>
        </div>
      </aside>

      <div className="flex min-h-screen flex-col lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              to="/admin/students"
              aria-label="NASU Students admin home"
              className="rounded-lg focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/15 lg:hidden"
            >
              <Wordmark size="sm" />
            </Link>
            <p className="hidden text-sm font-medium text-slate-500 lg:block">
              NASU Students
              <span className="mx-2 text-slate-300">/</span>
              <span className="text-navy-900">Administration</span>
            </p>
          </div>

          <div className="flex items-center gap-2.5 lg:hidden">
            <span className="hidden items-center gap-1.5 text-xs font-medium text-slate-500 sm:inline-flex">
              <UserRound size={14} />
              {user.username}
            </span>
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="btn btn-secondary btn-sm"
            >
              {loggingOut ? <Spinner size={14} /> : <LogOut size={15} />}
              Log out
            </button>
          </div>
        </header>

        {/* Mobile tabs */}
        <nav
          aria-label="Admin navigation"
          className="flex gap-2 border-b border-slate-200/80 bg-white px-4 py-3 sm:px-6 lg:hidden"
        >
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} className={mobileTabClass}>
              <Icon size={16} />
              {label}
            </NavLink>
          ))}
        </nav>

        <main className="flex-1 px-4 py-7 sm:px-6 lg:px-8 lg:py-9">
          <div className="mx-auto w-full max-w-6xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
