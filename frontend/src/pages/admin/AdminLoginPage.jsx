import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, ShieldCheck } from "lucide-react";
import AuthShell from "../../components/AuthShell.jsx";
import { Alert, PasswordField, Spinner } from "../../components/FormControls.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { errorMessage } from "../../lib/format.js";

export default function AdminLoginPage() {
  const { user, sessionExpired, loginAdmin } = useAuth();
  const navigate = useNavigate();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (user?.role === "admin") {
    return <Navigate to="/admin/students" replace />;
  }

  const clearError = (field) => {
    if (errors[field]) setErrors((current) => ({ ...current, [field]: undefined }));
    if (serverError) setServerError("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const nextErrors = {};
    if (!username.trim()) nextErrors.username = "Username is required.";
    if (!password) nextErrors.password = "Password is required.";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    setServerError("");
    try {
      await loginAdmin(username.trim(), password);
      navigate("/admin/students", { replace: true });
    } catch (error) {
      setServerError(errorMessage(error));
      setSubmitting(false);
    }
  };

  return (
    <AuthShell audience="admin">
      <div className="animate-fade-up">
        <span className="badge bg-navy-900 text-white">
          <ShieldCheck size={13} className="text-brand-300" />
          Administrator access
        </span>
        <h2 className="mt-4 font-display text-[2rem] font-bold leading-tight tracking-tight text-navy-900">
          Admin sign in
        </h2>
        <p className="mt-2 text-[15px] leading-relaxed text-slate-500">
          Sign in with the administrator account to manage students, subjects, and grades.
        </p>

        {user?.role === "student" ? (
          <Alert className="mt-5" tone="warning">
            You are currently signed in as a student. Signing in here will switch to an
            administrator session.
          </Alert>
        ) : null}

        {sessionExpired && !serverError ? (
          <Alert className="mt-5" tone="warning">
            Your session has expired. Please sign in again.
          </Alert>
        ) : null}

        {serverError ? (
          <Alert className="mt-5" tone="error">
            {serverError}
          </Alert>
        ) : null}

        <form className="mt-7 space-y-5" onSubmit={handleSubmit} noValidate>
          <div>
            <label htmlFor="admin-username" className="field-label">
              Username
            </label>
            <input
              id="admin-username"
              name="username"
              type="text"
              value={username}
              onChange={(event) => {
                setUsername(event.target.value);
                clearError("username");
              }}
              className={`field-input ${errors.username ? "field-input-error" : ""}`}
              placeholder="Enter your username"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              maxLength={80}
              autoFocus
              disabled={submitting}
              aria-invalid={errors.username ? "true" : undefined}
              aria-describedby={errors.username ? "admin-username-error" : undefined}
            />
            {errors.username ? (
              <p id="admin-username-error" className="field-error">
                {errors.username}
              </p>
            ) : null}
          </div>

          <PasswordField
            id="admin-password"
            label="Password"
            value={password}
            onChange={(value) => {
              setPassword(value);
              clearError("password");
            }}
            error={errors.password}
            autoComplete="current-password"
            disabled={submitting}
          />

          <button type="submit" className="btn btn-primary w-full !py-3" disabled={submitting}>
            {submitting ? (
              <>
                <Spinner size={16} />
                Signing in...
              </>
            ) : (
              <>
                Sign in to admin
                <ArrowRight size={17} />
              </>
            )}
          </button>
        </form>

        <div className="mt-8 border-t border-slate-100 pt-5 text-center">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-medium text-slate-500 transition hover:text-navy-900 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/15"
          >
            <ArrowLeft size={15} />
            Student sign in
          </Link>
        </div>
      </div>
    </AuthShell>
  );
}
