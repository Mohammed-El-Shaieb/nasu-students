import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import { CheckCircle2, CircleAlert, Info, X } from "lucide-react";

const ToastContext = createContext(null);

const TONES = {
  success: {
    icon: CheckCircle2,
    iconClass: "text-brand-600",
    iconWrap: "bg-brand-50",
  },
  error: {
    icon: CircleAlert,
    iconClass: "text-danger",
    iconWrap: "bg-alert",
  },
  info: {
    icon: Info,
    iconClass: "text-brand-600",
    iconWrap: "bg-brand-50",
  },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const push = useCallback(
    (message, tone = "success", action = null) => {
      const id = nextId.current++;
      setToasts((current) => [...current.slice(-3), { id, message, tone, action }]);
      window.setTimeout(() => dismiss(id), action ? 12_000 : 4500);
    },
    [dismiss]
  );

  const value = useMemo(
    () => ({
      // `action` is an optional button: { label, run }.
      success: (message, action) => push(message, "success", action),
      error: (message) => push(message, "error"),
      info: (message) => push(message, "info"),
    }),
    [push]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-[80] flex flex-col items-center gap-2 p-4 sm:inset-x-auto sm:bottom-5 sm:right-5 sm:items-end sm:p-0"
      >
        {toasts.map((toast) => {
          const tone = TONES[toast.tone] || TONES.info;
          const Icon = tone.icon;
          return (
            <div
              key={toast.id}
              role="status"
              className="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border border-slate-200 bg-raised px-3.5 py-3 shadow-modal animate-fade-up"
            >
              <span
                className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${tone.iconWrap} ${tone.iconClass}`}
              >
                <Icon size={16} />
              </span>
              <p className="flex-1 pt-1 text-sm font-medium leading-snug text-navy-900">
                {toast.message}
              </p>
              {toast.action ? (
                <button
                  type="button"
                  className="text-action -my-1.5 underline underline-offset-4"
                  onClick={() => {
                    dismiss(toast.id);
                    toast.action.run();
                  }}
                >
                  {toast.action.label}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                className="icon-button -mr-1.5 -mt-0.5 h-8 w-8 shrink-0"
                aria-label="Dismiss notification"
              >
                <X size={15} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used inside ToastProvider");
  return context;
}
