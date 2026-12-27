import { useLayoutEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import Footer from "../components/Footer.jsx";
import Wordmark from "../components/Wordmark.jsx";
import { useAuth } from "../context/AuthContext.jsx";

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
          className="absolute inset-y-0 left-0 rounded-full bg-white transition-[transform,width] duration-300 ease-glide"
        />
      ) : null}
      {navItems.map(({ to, label }) => (
        <NavLink
          key={to}
          to={to}
          className={({ isActive }) =>
            `relative flex min-h-11 items-center rounded-full px-[18px] font-medium transition-colors duration-200 ${focusOnNavy} focus-visible:outline-offset-2 ${
              isActive ? "text-navy-900" : "text-white hover:bg-white/15"
            }`
          }
        >
          {label}
        </NavLink>
      ))}
    </nav>
  );
}

export default function AdminLayout() {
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
      <header className="bg-brand-600">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center gap-x-8 gap-y-2 px-4 py-3 sm:px-10">
          <Link
            to="/admin/students"
            aria-label="NASU Students admin home"
            className={`rounded ${focusOnNavy}`}
          >
            <Wordmark variant="light" />
          </Link>
          <AdminNav />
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
      <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 pb-16 pt-8 sm:px-10 sm:pt-12">
        <Outlet />
      </main>
      <Footer className="mx-auto w-full max-w-[1280px] px-4 sm:px-10" />
    </div>
  );
}
