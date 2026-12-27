import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import LevelBubble from "../components/LevelBubble.jsx";
import Footer from "../components/Footer.jsx";
import ThemeToggle from "../components/ThemeToggle.jsx";
import Wordmark from "../components/Wordmark.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { LEVELS } from "../lib/levels.js";

const navItems = [
  { to: "/admin/students", label: "Students" },
  { to: "/admin/grades", label: "Grades" },
  { to: "/admin/settings", label: "Settings" },
];

const focusOnNavy = "focus:outline-none focus-visible:outline-3 focus-visible:outline-marker-line";

/** Navigation whose white marker slides to the section that is open. */
function AdminNav() {
  const { pathname } = useLocation();
  const navRef = useRef(null);
  const [marker, setMarker] = useState(null);

  useLayoutEffect(() => {
    const nav = navRef.current;
    const measure = () => {
      const link = nav.querySelector('[aria-current="page"]');
      setMarker(link ? { left: link.offsetLeft, width: link.offsetWidth } : null);
    };
    measure();
    // Links change width when the web font arrives or the text size changes.
    const observer = new ResizeObserver(measure);
    for (const link of nav.querySelectorAll("a")) observer.observe(link);
    return () => observer.disconnect();
  }, [pathname]);

  return (
    <nav
      ref={navRef}
      aria-label="Administrator"
      className="relative order-last flex w-full gap-1 md:order-none md:w-auto"
    >
      {marker ? (
        <span
          aria-hidden="true"
          style={{ width: marker.width, transform: `translateX(${marker.left}px)` }}
          className="absolute inset-y-0 left-0 rounded-full bg-chrome-pill transition-[transform,width] duration-300 ease-glide"
        />
      ) : null}
      {navItems.map(({ to, label }) => (
        <NavLink
          key={to}
          to={to}
          className={({ isActive }) =>
            `relative flex min-h-11 items-center rounded-full px-[18px] font-medium transition-colors duration-200 ${focusOnNavy} focus-visible:outline-offset-2 ${
              isActive ? "text-chrome-ink" : "text-on-chrome hover:bg-on-chrome/15"
            }`
          }
        >
          {label}
        </NavLink>
      ))}
    </nav>
  );
}

const LEVEL_KEY = "nasu-admin-level";

/** The level being worked in, or null for all of them. Kept until the tab is closed. */
function useWorkingLevel() {
  const [level, setLevel] = useState(() => {
    const saved = Number(window.sessionStorage.getItem(LEVEL_KEY));
    return LEVELS.includes(saved) ? saved : null;
  });
  useEffect(() => {
    window.sessionStorage.setItem(LEVEL_KEY, level ?? "");
  }, [level]);
  return [level, setLevel];
}

function LevelStrip({ level, onChange }) {
  const options = [
    ...LEVELS.map((value) => ({ value, label: `Level ${value}`, mark: value })),
    { value: null, label: "All levels", mark: "A" },
  ];
  return (
    <div className="bg-brand-50">
      <div
        role="group"
        aria-label="Level to work in"
        className="mx-auto flex max-w-[1280px] items-center gap-x-1 px-4 py-1.5 sm:px-10 md:gap-x-4"
      >
        <span className="mr-1 text-slate-500">
          <span className="md:hidden">Level</span>
          <span className="max-md:hidden">Working in</span>
        </span>
        {options.map(({ value, label, mark }) => {
          const chosen = level === value;
          return (
            <button
              key={label}
              type="button"
              aria-pressed={chosen}
              aria-label={label}
              onClick={() => onChange(value)}
              className={`flex min-h-12 min-w-10 items-center justify-center gap-2.5 whitespace-nowrap rounded-lg px-1.5 max-md:px-1 text-[17px] focus:outline-none focus-visible:outline-3 focus-visible:outline-navy-900 ${
                chosen ? "font-semibold" : "hover:underline hover:underline-offset-4"
              }`}
            >
              <LevelBubble filled={chosen}>{mark}</LevelBubble>
              {/* On a phone only the last name fits next to the bubbles. */}
              <span className={value ? "max-md:hidden" : "max-[380px]:hidden"}>{label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function AdminLayout() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [level, setLevel] = useWorkingLevel();
  const hasLevels = /^\/admin\/(students|grades)/.test(pathname) && !pathname.endsWith("/upload");
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    setLoggingOut(true);
    await logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <header className="bg-chrome">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center gap-x-3 gap-y-2 sm:gap-x-8 px-4 py-3 sm:px-10">
          <Link
            to="/admin/students"
            aria-label="NASU Students admin home"
            className={`rounded ${focusOnNavy}`}
          >
            <Wordmark variant="light" />
          </Link>
          <AdminNav />
          <div className="ml-auto flex items-center gap-1 sm:gap-3">
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className={`rounded py-2.5 text-on-chrome underline underline-offset-2 disabled:opacity-60 ${focusOnNavy}`}
            >
              {loggingOut ? "Signing out..." : "Sign out"}
            </button>
            <ThemeToggle
              className={`-mr-2.5 flex size-11 items-center justify-center rounded-full text-on-chrome hover:bg-on-chrome/15 ${focusOnNavy}`}
            />
          </div>
        </div>
      </header>
      {hasLevels ? <LevelStrip level={level} onChange={setLevel} /> : null}
      <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 pb-16 pt-8 sm:px-10 sm:pt-12">
        <Outlet context={{ level, setLevel }} />
      </main>
      <Footer className="mx-auto w-full max-w-[1280px] px-4 sm:px-10" />
    </div>
  );
}
