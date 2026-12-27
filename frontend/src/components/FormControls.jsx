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
    wrap: "bg-alert text-alert-ink",
    icon: CircleAlert,
    iconClass: "text-danger",
  },
  warning: {
    wrap: "bg-marker text-marker-ink",
    icon: TriangleAlert,
    iconClass: "text-marker-ink",
  },
  info: {
    wrap: "bg-brand-50 text-brand-600",
    icon: Info,
    iconClass: "text-brand-600",
  },
  success: {
    wrap: "bg-brand-50 text-brand-600",
    icon: CheckCircle2,
    iconClass: "text-brand-600",
  },
};

export function Alert({ tone = "error", children, className = "" }) {
  const config = ALERT_TONES[tone] || ALERT_TONES.error;
  const Icon = config.icon;
  return (
    <div
      role={tone === "error" || tone === "warning" ? "alert" : "status"}
      className={`flex items-start gap-2.5 rounded-[10px] px-4 py-3 text-[15px] leading-relaxed ${config.wrap} ${className}`}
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
          className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-navy-900 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/15"
          aria-label={visible ? "Hide password" : "Show password"}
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
