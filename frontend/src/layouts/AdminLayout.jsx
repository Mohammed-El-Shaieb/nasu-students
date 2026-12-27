import { useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import Wordmark from "../components/Wordmark.jsx";
import { useAuth } from "../context/AuthContext.jsx";

const navItems = [
  { to: "/admin/students", label: "Students" },
  { to: "/admin/grades", label: "Grades" },
  { to: "/admin/settings", label: "Settings" },
];

const focusOnNavy = "focus:outline-none focus-visible:outline-3 focus-visible:outline-marker-line";

export default function AdminLayout() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    setLoggingOut(true);
    await logout();
    navigate("/admin/login", { replace: true });
  };

  return (
    <div className="min-h-screen bg-white">
      <header className="bg-brand-600">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center gap-x-8 gap-y-2 px-4 py-3 sm:px-10">
          <Link
            to="/admin/students"
            aria-label="NASU Students admin home"
            className={`rounded ${focusOnNavy}`}
          >
            <Wordmark variant="light" />
          </Link>
          <nav
            aria-label="Administrator"
            className="order-last flex w-full gap-1 md:order-none md:w-auto"
          >
            {navItems.map(({ to, label }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `flex min-h-11 items-center rounded-full px-[18px] font-medium ${focusOnNavy} focus-visible:outline-offset-2 ${
                    isActive ? "bg-white text-navy-900" : "text-white hover:bg-white/15"
                  }`
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>
          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className={`ml-auto rounded py-2.5 text-white underline underline-offset-2 disabled:opacity-60 ${focusOnNavy}`}
          >
            {loggingOut ? "Signing out..." : "Sign out"}
          </button>
        </div>
      </header>
      <main className="mx-auto max-w-[1280px] px-4 pb-16 pt-8 sm:px-10 sm:pt-12">
        <Outlet />
      </main>
    </div>
  );
}
