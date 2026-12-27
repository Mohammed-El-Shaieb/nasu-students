import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  CircleAlert,
  Info,
  LoaderCircle,
  RefreshCw,
  Settings2,
  UserCheck,
  UserPlus,
} from "lucide-react";
import { useToast } from "../../context/ToastContext.jsx";
import { api } from "../../lib/api.js";
import { errorMessage, pluralize } from "../../lib/format.js";

function Switch({ id, checked, onChange, disabled, labelledBy }) {
  return (
    <button
      type="button"
      id={id}
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelledBy}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors duration-200 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/20 disabled:cursor-not-allowed disabled:opacity-60 ${
        checked ? "bg-brand-600" : "bg-slate-300"
      }`}
    >
      <span
        className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
          checked ? "translate-x-6" : "translate-x-1"
        }`}
      />
    </button>
  );
}

function AccessRow({
  icon: Icon,
  titleId,
  switchId,
  title,
  description,
  checked,
  onChange,
  saving,
  disabled,
}) {
  return (
    <div className="flex items-start gap-4 px-5 py-5 sm:px-6">
      <span
        className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset ${
          checked
            ? "bg-brand-50 text-brand-600 ring-brand-100"
            : "bg-slate-100 text-slate-500 ring-slate-200"
        }`}
      >
        <Icon size={19} />
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 id={titleId} className="font-display text-base font-bold tracking-tight text-navy-900">
            {title}
          </h3>
          <span
            className={`badge ${
              checked
                ? "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/10"
                : "bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-500/10"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${checked ? "bg-emerald-500" : "bg-slate-400"}`}
            />
            {checked ? "Enabled" : "Disabled"}
          </span>
        </div>
        <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-slate-500">{description}</p>
      </div>

      <div className="flex shrink-0 items-center gap-2 pt-1">
        {saving ? <LoaderCircle size={15} className="animate-spin text-brand-600" /> : null}
        <Switch
          id={switchId}
          checked={checked}
          onChange={onChange}
          disabled={disabled}
          labelledBy={titleId}
        />
      </div>
    </div>
  );
}

function SettingsSkeleton() {
  return (
    <div className="card mt-7 overflow-hidden" aria-label="Loading settings">
      {[0, 1].map((row) => (
        <div
          key={row}
          className="flex items-center gap-4 border-b border-slate-100 px-5 py-6 last:border-0 sm:px-6"
        >
          <div className="skeleton h-10 w-10 rounded-xl" />
          <div className="flex-1 space-y-2.5">
            <div className="skeleton h-5 w-44" />
            <div className="skeleton h-4 w-full max-w-md" />
          </div>
          <div className="skeleton h-7 w-12 rounded-full" />
        </div>
      ))}
    </div>
  );
}

export default function AdminSettingsPage() {
  const toast = useToast();

  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [savingKey, setSavingKey] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setError("");
    setLoading(true);
    api("/admin/settings")
      .then((data) => {
        if (!active) return;
        setSettings(data);
        setLoading(false);
      })
      .catch((requestError) => {
        if (!active) return;
        setError(errorMessage(requestError));
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const retry = useCallback(() => {
    setSettings(null);
    setReloadKey((key) => key + 1);
  }, []);

  const updateSetting = async (key, nextValue) => {
    if (!settings || savingKey) return;
    const next = {
      student_login_enabled: settings.student_login_enabled,
      student_registration_enabled: settings.student_registration_enabled,
      [key]: nextValue,
    };

    setSavingKey(key);
    try {
      const data = await api("/admin/settings", {
        method: "PUT",
        body: {
          student_login_enabled: next.student_login_enabled,
          student_registration_enabled: next.student_registration_enabled,
        },
      });
      setSettings(data);
      if (key === "student_login_enabled") {
        if (data.student_login_enabled) {
          toast.success("Student sign-in is now enabled.");
        } else {
          const revoked = data.revoked_sessions || 0;
          toast.success(
            revoked > 0
              ? `Student sign-in disabled. ${pluralize(revoked, "active student session")} signed out.`
              : "Student sign-in is now disabled."
          );
        }
      } else if (data.student_registration_enabled) {
        toast.success("New student registration is now open.");
      } else {
        toast.success("New student registration is now closed.");
      }
    } catch (requestError) {
      toast.error(errorMessage(requestError));
    } finally {
      setSavingKey(null);
    }
  };

  const busy = savingKey !== null;

  return (
    <div className="animate-fade-up">
      <div>
        <p className="eyebrow text-brand-600">Portal settings</p>
        <h1 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-navy-900 sm:text-[1.75rem]">
          Settings
        </h1>
        <p className="mt-1.5 text-sm text-slate-500">
          Control whether students can sign in and create new accounts.
        </p>
      </div>

      {error ? (
        <div className="card mt-7 flex flex-col items-center px-6 py-14 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-500">
            <CircleAlert size={22} />
          </span>
          <h2 className="mt-4 font-display text-base font-bold text-navy-900">
            Couldn&apos;t load settings
          </h2>
          <p className="mt-1.5 max-w-sm text-sm text-slate-500">{error}</p>
          <button type="button" className="btn btn-secondary btn-sm mt-5" onClick={retry}>
            <RefreshCw size={14} />
            Try again
          </button>
        </div>
      ) : loading && !settings ? (
        <SettingsSkeleton />
      ) : settings ? (
        <div className="card mt-7 animate-fade-up overflow-hidden">
          <div className="flex items-center gap-2.5 border-b border-slate-100 px-5 py-4 sm:px-6">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
              <Settings2 size={16} />
            </span>
            <h2 className="font-display text-base font-bold tracking-tight text-navy-900">
              Student access
            </h2>
          </div>

          <div className="divide-y divide-slate-100">
            <AccessRow
              icon={UserCheck}
              titleId="setting-login-label"
              switchId="setting-login-switch"
              title="Allow student sign-in"
              description="When turned off, students cannot sign in with their Student ID and password. Anyone currently signed in as a student is signed out immediately. Their accounts and grades are kept."
              checked={settings.student_login_enabled}
              onChange={(value) => updateSetting("student_login_enabled", value)}
              saving={savingKey === "student_login_enabled"}
              disabled={busy}
            />
            <AccessRow
              icon={UserPlus}
              titleId="setting-registration-label"
              switchId="setting-registration-switch"
              title="Allow new student registration"
              description="When turned off, students cannot create new accounts — even with a Student ID on the authorized list. Existing students can still sign in when sign-in is enabled."
              checked={settings.student_registration_enabled}
              onChange={(value) => updateSetting("student_registration_enabled", value)}
              saving={savingKey === "student_registration_enabled"}
              disabled={busy}
            />
          </div>
        </div>
      ) : null}

      <div className="mt-4 space-y-2.5">
        <p className="flex items-start gap-1.5 text-xs leading-relaxed text-slate-400">
          <Info size={14} className="mt-px shrink-0" />
          Administrator sign-in is never affected by these settings.
        </p>
        <p className="flex items-start gap-1.5 text-xs leading-relaxed text-slate-400">
          <Info size={14} className="mt-px shrink-0" />
          <span>
            Only Student IDs on the authorized list can register, each with a one-time
            registration code. Upload students and create codes under{" "}
            <Link
              to="/admin/students"
              className="font-semibold text-brand-600 underline-offset-2 hover:text-brand-700 hover:underline"
            >
              Students
            </Link>
            .
          </span>
        </p>
      </div>
    </div>
  );
}
