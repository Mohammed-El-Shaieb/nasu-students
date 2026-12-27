import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { ArrowRight, ShieldCheck } from "lucide-react";
import AuthShell from "../../components/AuthShell.jsx";
import { Alert, PasswordField, Spinner } from "../../components/FormControls.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { errorMessage } from "../../lib/format.js";
import { usePortalStatus } from "../../lib/usePortalStatus.js";

export default function RegisterPage() {
  const { user, registerStudent } = useAuth();
  const navigate = useNavigate();
  const portal = usePortalStatus();
  const registrationDisabled = portal.loaded && !portal.student_registration_enabled;

  const [studentId, setStudentId] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const formDisabled = submitting || registrationDisabled;

  if (user) {
    return <Navigate to={user.role === "admin" ? "/admin/students" : "/dashboard"} replace />;
  }

  const clearError = (field) => {
    if (errors[field]) setErrors((current) => ({ ...current, [field]: undefined }));
    if (serverError) setServerError("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (registrationDisabled || submitting) return;
    const nextErrors = {};
    if (!studentId.trim()) nextErrors.studentId = "Student ID is required.";
    if (!password) nextErrors.password = "Password is required.";
    else if (password.length < 8) nextErrors.password = "Password must be at least 8 characters.";
    if (!confirmPassword) nextErrors.confirmPassword = "Please confirm your password.";
    else if (password !== confirmPassword) nextErrors.confirmPassword = "Passwords do not match.";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    setServerError("");
    try {
      await registerStudent(studentId.trim(), password, confirmPassword);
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
          Student registration
        </span>
        <h2 className="mt-4 font-display text-[2rem] font-bold leading-tight tracking-tight text-navy-900">
          Create your account
        </h2>
        <p className="mt-2 text-[15px] leading-relaxed text-slate-500">
          Use the Student ID authorized by your class administrator. No email address is needed.
        </p>

        <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm text-slate-600">
          <ShieldCheck size={17} className="mt-0.5 shrink-0 text-brand-600" />
          <span>
            Your Student ID must be on your administrator&apos;s uploaded student list. Your
            registered name appears on your dashboard.
          </span>
        </div>

        {registrationDisabled ? (
          <Alert className="mt-5" tone="warning">
            New student registration is currently closed by the administrator. Please try again
            later.
          </Alert>
        ) : null}

        {!registrationDisabled && serverError ? (
          <Alert className="mt-5" tone="error">
            {serverError}
          </Alert>
        ) : null}

        <form className="mt-6 space-y-5" onSubmit={handleSubmit} noValidate>
          <div>
            <label htmlFor="register-student-id" className="field-label">
              Student ID
            </label>
            <input
              id="register-student-id"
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
              disabled={formDisabled}
              aria-invalid={errors.studentId ? "true" : undefined}
              aria-describedby={errors.studentId ? "register-student-id-error" : undefined}
            />
            {errors.studentId ? (
              <p id="register-student-id-error" className="field-error">
                {errors.studentId}
              </p>
            ) : null}
          </div>

          <PasswordField
            id="register-password"
            label="Password"
            value={password}
            onChange={(value) => {
              setPassword(value);
              clearError("password");
              if (errors.confirmPassword) clearError("confirmPassword");
            }}
            error={errors.password}
            hint="At least 8 characters."
            placeholder="Create a password"
            autoComplete="new-password"
            disabled={formDisabled}
          />

          <PasswordField
            id="register-confirm-password"
            label="Confirm Password"
            value={confirmPassword}
            onChange={(value) => {
              setConfirmPassword(value);
              clearError("confirmPassword");
            }}
            error={errors.confirmPassword}
            placeholder="Re-enter your password"
            autoComplete="new-password"
            disabled={formDisabled}
          />

          <button type="submit" className="btn btn-primary w-full !py-3" disabled={formDisabled}>
            {submitting ? (
              <>
                <Spinner size={16} />
                Creating account...
              </>
            ) : (
              <>
                Create account
                <ArrowRight size={17} />
              </>
            )}
          </button>
        </form>

        <p className="mt-7 text-center text-sm text-slate-500">
          Already registered?{" "}
          <Link
            to="/login"
            className="font-semibold text-brand-600 underline-offset-4 hover:text-brand-700 hover:underline"
          >
            Sign in
          </Link>
        </p>
      </div>
    </AuthShell>
  );
}
