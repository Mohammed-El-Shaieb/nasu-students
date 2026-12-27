import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import AuthShell from "../../components/AuthShell.jsx";
import BubbleSheet from "../../components/BubbleSheet.jsx";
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
    <AuthShell aside={<BubbleSheet value={studentId.trim()} />}>
      <div className="animate-fade-up">
        <h1 className="page-title">See your grades</h1>
        <p className="mt-4 text-slate-500">
          Sign in with the Student ID your class administrator has on the list.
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
            className="btn btn-primary w-full"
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
              </>
            )}
          </button>
        </form>

        <div className="mt-4 flex flex-col items-start">
          {registrationDisabled ? (
            <p className="py-2.5 text-slate-500">New student registration is currently closed.</p>
          ) : (
            <Link to="/register" className="text-link">
              First time here? Create your account
            </Link>
          )}
          <Link to="/admin/login" className="text-link">
            Administrator sign in
          </Link>
        </div>
      </div>
    </AuthShell>
  );
}
