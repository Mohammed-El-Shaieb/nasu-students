import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { ArrowRight, LockKeyhole } from "lucide-react";
import AuthShell from "../../components/AuthShell.jsx";
import { Alert, PasswordField, Spinner } from "../../components/FormControls.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { errorMessage } from "../../lib/format.js";
import { usePortalStatus } from "../../lib/usePortalStatus.js";

export default function StudentLoginPage() {
  const { user, sessionExpired, loginStudent } = useAuth();
  const navigate = useNavigate();
  const portal = usePortalStatus();
  const loginDisabled = portal.loaded && !portal.student_login_enabled;
  const registrationDisabled = portal.loaded && !portal.student_registration_enabled;

  const [studentId, setStudentId] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (user) {
    return <Navigate to={user.role === "admin" ? "/admin/students" : "/dashboard"} replace />;
  }

  const clearError = (field) => {
    if (errors[field]) setErrors((current) => ({ ...current, [field]: undefined }));
    if (serverError) setServerError("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (loginDisabled || submitting) return;
    const nextErrors = {};
    if (!studentId.trim()) nextErrors.studentId = "Student ID is required.";
    if (!password) nextErrors.password = "Password is required.";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    setServerError("");
    try {
      await loginStudent(studentId.trim(), password);
      navigate("/dashboard", { replace: true });
    } catch (error) {
      setServerError(errorMessage(error));
      setSubmitting(false);
    }
  };

  return (
    <AuthShell audience="student">
      <div className="animate-fade-up">
        <span className="badge bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-100">
          Student portal
        </span>
        <h2 className="mt-4 font-display text-[2rem] font-bold leading-tight tracking-tight text-navy-900">
          Welcome back
        </h2>
        <p className="mt-2 text-[15px] leading-relaxed text-slate-500">
          Sign in with your Student ID to view your grades.
        </p>

        {loginDisabled ? (
          <Alert className="mt-6" tone="warning">
            Student sign-in is currently disabled by the administrator. Please try again later.
          </Alert>
        ) : null}

        {!loginDisabled && sessionExpired && !serverError ? (
          <Alert className="mt-6" tone="warning">
            Your session has expired. Please sign in again.
          </Alert>
        ) : null}

        {!loginDisabled && serverError ? (
          <Alert className="mt-6" tone="error">
            {serverError}
          </Alert>
        ) : null}

        <form className="mt-7 space-y-5" onSubmit={handleSubmit} noValidate>
          <div>
            <label htmlFor="student-id" className="field-label">
              Student ID
            </label>
            <input
              id="student-id"
              name="student_id"
              type="text"
              value={studentId}
              onChange={(event) => {
                setStudentId(event.target.value);
                clearError("studentId");
              }}
              className={`field-input ${errors.studentId ? "field-input-error" : ""}`}
              placeholder="e.g. 20250123"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              maxLength={50}
              autoFocus
              disabled={submitting || loginDisabled}
              aria-invalid={errors.studentId ? "true" : undefined}
              aria-describedby={errors.studentId ? "student-id-error" : undefined}
            />
            {errors.studentId ? (
              <p id="student-id-error" className="field-error">
                {errors.studentId}
              </p>
            ) : null}
          </div>

          <PasswordField
            id="password"
            label="Password"
            value={password}
            onChange={(value) => {
              setPassword(value);
              clearError("password");
            }}
            error={errors.password}
            autoComplete="current-password"
            disabled={submitting || loginDisabled}
          />

          <button
            type="submit"
            className="btn btn-primary w-full !py-3"
            disabled={submitting || loginDisabled}
          >
            {submitting ? (
              <>
                <Spinner size={16} />
                Signing in...
              </>
            ) : (
              <>
                Sign in
                <ArrowRight size={17} />
              </>
            )}
          </button>
        </form>

        <p className="mt-7 text-center text-sm text-slate-500">
          {registrationDisabled ? (
            "New student registration is currently closed."
          ) : (
            <>
              New to NASU Students?{" "}
              <Link
                to="/register"
                className="font-semibold text-brand-600 underline-offset-4 hover:text-brand-700 hover:underline"
              >
                Create your student account
              </Link>
            </>
          )}
        </p>

        <div className="mt-8 border-t border-slate-100 pt-5 text-center">
          <Link
            to="/admin/login"
            className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-slate-400 transition hover:text-slate-600 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/15"
          >
            <LockKeyhole size={12} />
            Administrator sign in
          </Link>
        </div>
      </div>
    </AuthShell>
  );
}
