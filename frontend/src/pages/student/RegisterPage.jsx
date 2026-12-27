import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import AuthShell from "../../components/AuthShell.jsx";
import { Alert, PasswordField, Spinner } from "../../components/FormControls.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { errorMessage } from "../../lib/format.js";
import { usePortalStatus } from "../../lib/usePortalStatus.js";

const REQUIREMENTS = [
  {
    title: "Your Student ID",
    text: "It has to be on your administrator's class list. The name on that list is the name you will see here.",
  },
  {
    title: "A registration code",
    text: "Ask your administrator for it. It works once, and only for you.",
  },
  {
    title: "A password",
    text: "Pick one you don't use anywhere else. You don't need an email address.",
  },
];

function WhatYouNeed() {
  return (
    <div className="flex max-w-[440px] flex-col gap-7">
      <h2 className="text-[26px] font-semibold leading-tight">What you need</h2>
      {REQUIREMENTS.map(({ title, text }) => (
        <div key={title}>
          <h3 className="mb-1 text-lg font-semibold">{title}</h3>
          <p className="text-slate-500">{text}</p>
        </div>
      ))}
    </div>
  );
}

export default function RegisterPage() {
  const { user, registerStudent } = useAuth();
  const navigate = useNavigate();
  const portal = usePortalStatus();
  const registrationDisabled = portal.loaded && !portal.student_registration_enabled;

  const [studentId, setStudentId] = useState("");
  const [registrationCode, setRegistrationCode] = useState("");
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
    if (!registrationCode.trim()) nextErrors.registrationCode = "Registration code is required.";
    if (!password) nextErrors.password = "Password is required.";
    else if (password.length < 8) nextErrors.password = "Password must be at least 8 characters.";
    if (!confirmPassword) nextErrors.confirmPassword = "Please confirm your password.";
    else if (password !== confirmPassword) nextErrors.confirmPassword = "Passwords do not match.";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    setServerError("");
    try {
      await registerStudent(studentId.trim(), registrationCode.trim(), password, confirmPassword);
      navigate("/dashboard", { replace: true });
    } catch (error) {
      setServerError(errorMessage(error));
      setSubmitting(false);
    }
  };

  return (
    <AuthShell aside={<WhatYouNeed />}>
      <div className="animate-fade-up">
        <h1 className="page-title">Create your account</h1>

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

          <div>
            <label htmlFor="register-code" className="field-label">
              Registration code
            </label>
            <input
              id="register-code"
              name="registration_code"
              type="text"
              value={registrationCode}
              onChange={(event) => {
                setRegistrationCode(event.target.value);
                clearError("registrationCode");
              }}
              className={`field-input font-mono uppercase placeholder:normal-case ${errors.registrationCode ? "field-input-error" : ""}`}
              placeholder="e.g. ABCD-2345-EFGH"
              autoComplete="one-time-code"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              maxLength={50}
              disabled={formDisabled}
              aria-invalid={errors.registrationCode ? "true" : undefined}
              aria-describedby={
                errors.registrationCode ? "register-code-error" : "register-code-hint"
              }
            />
            {errors.registrationCode ? (
              <p id="register-code-error" className="field-error">
                {errors.registrationCode}
              </p>
            ) : (
              <p id="register-code-hint" className="field-hint">
                12 letters and numbers. Capitals and dashes don&apos;t matter.
              </p>
            )}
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
            label="Password again"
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

          <button type="submit" className="btn btn-primary w-full" disabled={formDisabled}>
            {submitting ? (
              <>
                <Spinner size={16} />
                Creating account...
              </>
            ) : (
              <>
                Create account
              </>
            )}
          </button>
        </form>

        <Link to="/login" className="text-link mt-4">
          I already have an account
        </Link>
      </div>
    </AuthShell>
  );
}
