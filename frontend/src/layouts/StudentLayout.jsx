import { useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import Footer from "../components/Footer.jsx";
import ThemeToggle from "../components/ThemeToggle.jsx";
import Wordmark from "../components/Wordmark.jsx";
import { useAuth } from "../context/AuthContext.jsx";

const LINKS = [
  { to: "/dashboard", label: "My grades" },
  { to: "/gpa", label: "GPA calculator" },
];

export default function StudentLayout() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    setLoggingOut(true);
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <header className="mx-auto flex w-full max-w-[1200px] flex-wrap items-center justify-between gap-x-4 px-4 py-4 sm:px-10">
        <Link to="/dashboard" aria-label="NASU Students, my grades">
          <Wordmark />
        </Link>
        <nav
          aria-label="Main"
          className="-mx-4 flex gap-1.5 px-4 max-sm:order-last max-sm:w-full max-sm:pt-2 sm:ml-4 sm:mr-auto"
        >
          {LINKS.map(({ to, label }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `inline-flex min-h-11 items-center rounded-full px-4 font-medium text-brand-600 focus:outline-none focus-visible:outline-3 focus-visible:outline-navy-900 ${
                  isActive ? "bg-brand-50" : "hover:underline hover:underline-offset-4"
                }`
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="flex items-center gap-2 sm:gap-4">
          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="text-link font-medium"
          >
            {loggingOut ? "Signing out..." : "Sign out"}
          </button>
          <ThemeToggle className="icon-button -mr-2.5" />
        </div>
      </header>
      <div className="flex-1">
        <Outlet />
      </div>
      <Footer className="mx-auto w-full max-w-[1200px] px-4 sm:px-10" />
    </div>
  );
}
