import { useState } from "react";
import { Link, Outlet, useNavigate } from "react-router-dom";
import Wordmark from "../components/Wordmark.jsx";
import { useAuth } from "../context/AuthContext.jsx";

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
    <div className="min-h-screen bg-white">
      <header className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-4 py-4 sm:px-10">
        <Link to="/dashboard" aria-label="NASU Students, my grades">
          <Wordmark />
        </Link>
        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          className="text-link font-medium"
        >
          {loggingOut ? "Signing out..." : "Sign out"}
        </button>
      </header>
      <Outlet />
    </div>
  );
}
