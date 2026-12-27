import { useEffect } from "react";
import {
  BrowserRouter,
  Link,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { AuthProvider, useAuth } from "./context/AuthContext.jsx";
import { ToastProvider } from "./context/ToastContext.jsx";
import ConnectionError from "./components/ConnectionError.jsx";
import FullPageLoader from "./components/FullPageLoader.jsx";
import Wordmark from "./components/Wordmark.jsx";
import StudentLayout from "./layouts/StudentLayout.jsx";
import AdminLayout from "./layouts/AdminLayout.jsx";
import StudentLoginPage from "./pages/student/StudentLoginPage.jsx";
import RegisterPage from "./pages/student/RegisterPage.jsx";
import StudentDashboardPage from "./pages/student/StudentDashboardPage.jsx";
import AdminLoginPage from "./pages/admin/AdminLoginPage.jsx";
import AdminStudentsPage from "./pages/admin/AdminStudentsPage.jsx";
import AdminGradesPage from "./pages/admin/AdminGradesPage.jsx";
import AdminUploadGradesPage from "./pages/admin/AdminUploadGradesPage.jsx";
import AdminSettingsPage from "./pages/admin/AdminSettingsPage.jsx";

function homeFor(user) {
  if (!user) return "/login";
  return user.role === "admin" ? "/admin/students" : "/dashboard";
}

function RequireConnection() {
  const { connectionError } = useAuth();
  return connectionError ? <ConnectionError /> : <Outlet />;
}

function RequireRole({ role }) {
  const { user, loading } = useAuth();
  if (loading) return <FullPageLoader />;
  if (!user) {
    return <Navigate to={role === "admin" ? "/admin/login" : "/login"} replace />;
  }
  if (user.role !== role) {
    return <Navigate to={homeFor(user)} replace />;
  }
  return <Outlet />;
}

function RootRedirect() {
  const { user, loading } = useAuth();
  if (loading) return <FullPageLoader />;
  return <Navigate to={homeFor(user)} replace />;
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function NotFoundPage() {
  const { user } = useAuth();
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-white px-6 py-12 text-center">
      <Wordmark />
      <p className="mt-10 font-display text-6xl font-bold tracking-tight text-navy-900">404</p>
      <h1 className="mt-3 font-display text-xl font-bold tracking-tight text-navy-900">
        Page not found
      </h1>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-slate-500">
        The page you&apos;re looking for doesn&apos;t exist or has been moved.
      </p>
      <Link to={homeFor(user)} className="btn btn-primary btn-sm mt-6">
        <ArrowLeft size={15} />
        {user ? "Back to your home page" : "Go to sign in"}
      </Link>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <ScrollToTop />
          <Routes>
            <Route element={<RequireConnection />}>
              <Route path="/" element={<RootRedirect />} />
              <Route path="/login" element={<StudentLoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/admin/login" element={<AdminLoginPage />} />

              <Route element={<RequireRole role="student" />}>
                <Route element={<StudentLayout />}>
                  <Route path="/dashboard" element={<StudentDashboardPage />} />
                  <Route path="/subjects/:subjectId" element={<Navigate to="/dashboard" replace />} />
                </Route>
              </Route>

              <Route element={<RequireRole role="admin" />}>
                <Route path="/admin" element={<AdminLayout />}>
                  <Route index element={<Navigate to="/admin/students" replace />} />
                  <Route path="students" element={<AdminStudentsPage />} />
                  <Route path="grades" element={<AdminGradesPage />} />
                  <Route path="grades/subjects/:subjectId" element={<AdminGradesPage />} />
                  <Route
                    path="grades/subjects/:subjectId/activities/:activityId/upload"
                    element={<AdminUploadGradesPage />}
                  />
                  <Route path="settings" element={<AdminSettingsPage />} />
                </Route>
              </Route>
            </Route>

            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
