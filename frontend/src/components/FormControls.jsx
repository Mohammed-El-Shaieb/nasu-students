import { useState } from "react";
import {
  CheckCircle2,
  CircleAlert,
  Eye,
  EyeOff,
  Info,
  TriangleAlert,
} from "lucide-react";

const ALERT_TONES = {
  error: {
    wrap: "border-red-100 bg-red-50 text-red-700",
    icon: CircleAlert,
    iconClass: "text-red-500",
  },
  warning: {
    wrap: "border-amber-100 bg-amber-50 text-amber-800",
    icon: TriangleAlert,
    iconClass: "text-amber-500",
  },
  info: {
    wrap: "border-brand-100 bg-brand-50 text-brand-800",
    icon: Info,
    iconClass: "text-brand-500",
  },
  success: {
    wrap: "border-emerald-100 bg-emerald-50 text-emerald-800",
    icon: CheckCircle2,
    iconClass: "text-emerald-600",
  },
};

export function Alert({ tone = "error", children, className = "" }) {
  const config = ALERT_TONES[tone] || ALERT_TONES.error;
  const Icon = config.icon;
  return (
    <div
      role={tone === "error" || tone === "warning" ? "alert" : "status"}
      className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm font-medium leading-relaxed ${config.wrap} ${className}`}
    >
      <Icon size={17} className={`mt-0.5 shrink-0 ${config.iconClass}`} />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export function PasswordField({
  id,
  label,
  value,
  onChange,
  error,
  autoComplete,
  placeholder = "Enter your password",
  autoFocus = false,
  disabled = false,
  hint,
}) {
  const [visible, setVisible] = useState(false);
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;

  return (
    <div>
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          name={id}
          type={visible ? "text" : "password"}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className={`field-input pr-12 ${error ? "field-input-error" : ""}`}
          placeholder={placeholder}
          autoComplete={autoComplete}
          autoFocus={autoFocus}
          disabled={disabled}
          aria-invalid={error ? "true" : undefined}
          aria-describedby={describedBy}
          maxLength={128}
        />
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-navy-900 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/15"
          aria-label={visible ? "Hide password" : "Show password"}
          tabIndex={-1}
        >
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
      {error ? (
        <p id={`${id}-error`} className="field-error">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="field-hint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function Spinner({ size = 16, className = "" }) {
  return (
    <span
      className={`inline-block shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    />
  );
}
