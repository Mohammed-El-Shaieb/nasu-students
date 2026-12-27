import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import LoadError from "../../components/LoadError.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { api } from "../../lib/api.js";
import { errorMessage, pluralize } from "../../lib/format.js";

function AccessRow({ titleId, title, description, checked, onChange, saving, disabled }) {
  return (
    <div className="flex items-start justify-between gap-6 border-b border-slate-200 py-7">
      <div className="min-w-0">
        <h2 id={titleId} className="mb-1.5 text-xl font-semibold leading-snug">
          {title}
        </h2>
        <p className="max-w-[60ch] text-slate-500">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={titleId}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className="flex min-h-11 shrink-0 items-center gap-2.5 rounded-full font-semibold focus:outline-none focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-navy-900 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <span aria-hidden="true">{saving ? "Saving" : checked ? "On" : "Off"}</span>
        <span
          aria-hidden="true"
          className={`flex h-[34px] w-[60px] items-center rounded-full p-1 transition-colors ${
            checked ? "bg-brand-600" : "bg-slate-400"
          }`}
        >
          <span
            className={`h-[26px] w-[26px] rounded-full bg-white transition-transform ${
              checked ? "translate-x-[26px]" : ""
            }`}
          />
        </span>
      </button>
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
    <div>
      <h1 className="page-title">Settings</h1>

      <div className="mt-8 max-w-[860px]">
        {error ? (
          <LoadError title="Couldn't load settings" message={error} onRetry={retry} />
        ) : loading && !settings ? (
          <div role="status" aria-label="Loading settings" className="space-y-4">
            <div className="skeleton h-24" />
            <div className="skeleton h-24" />
          </div>
        ) : settings ? (
          <div className="border-t-2 border-brand-600">
            <AccessRow
              titleId="setting-login-label"
              title="Students can sign in"
              description={
                settings.student_login_enabled
                  ? "Turning this off signs out every student right away. Their accounts and grades are kept."
                  : "No student can sign in. Their accounts and grades are kept."
              }
              checked={settings.student_login_enabled}
              onChange={(value) => updateSetting("student_login_enabled", value)}
              saving={savingKey === "student_login_enabled"}
              disabled={busy}
            />
            <AccessRow
              titleId="setting-registration-label"
              title="New students can register"
              description={
                settings.student_registration_enabled
                  ? "Anyone on the class list who has a registration code can create an account."
                  : "Nobody can create a new account. Students who already have one are not affected."
              }
              checked={settings.student_registration_enabled}
              onChange={(value) => updateSetting("student_registration_enabled", value)}
              saving={savingKey === "student_registration_enabled"}
              disabled={busy}
            />
          </div>
        ) : null}
        <p className="mt-5 text-slate-500">
          These settings never affect administrator sign-in. Add students and create their codes on
          the{" "}
          <Link to="/admin/students" className="text-link !py-0">
            Students page
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
