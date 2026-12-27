import { useState } from "react";
import { Copy, RefreshCw } from "lucide-react";
import Modal from "../Modal.jsx";
import { Alert, Spinner } from "../FormControls.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { api } from "../../lib/api.js";
import { errorMessage } from "../../lib/format.js";

// No look-alike characters (0/O, 1/l/I), so it can be read out or written down.
const ALPHABET = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generatePassword(length = 12) {
  const limit = 256 - (256 % ALPHABET.length);
  let password = "";
  while (password.length < length) {
    const [byte] = crypto.getRandomValues(new Uint8Array(1));
    if (byte < limit) password += ALPHABET[byte % ALPHABET.length];
  }
  return password;
}

export default function StudentPasswordModal({ student, onClose, onSaved }) {
  const toast = useToast();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await api(`/admin/students/${student.id}/password`, { method: "PUT", body: { password } });
      setSaved(true);
      onSaved();
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setSaving(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(password);
      toast.success("Password copied.");
    } catch {
      toast.error("Couldn't copy. Select the password and copy it manually.");
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      disableClose={saving}
      size="sm:max-w-md"
      title={saved ? "Password saved" : "Set password"}
      description={`${student.full_name} (${student.student_id})`}
      footer={
        saved ? (
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Done
          </button>
        ) : (
          <>
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
              Cancel
            </button>
            <button type="submit" form="student-password-form" className="btn btn-primary" disabled={saving}>
              {saving ? <Spinner size={15} /> : null}
              {saving ? "Saving..." : "Save password"}
            </button>
          </>
        )
      }
    >
      {saved ? (
        <div className="space-y-4">
          <Alert tone="warning">
            Give this password to the student now. It can&apos;t be shown again after you close this
            window.
          </Alert>
          <div className="flex items-center gap-2">
            <code className="min-w-0 flex-1 select-all break-all rounded-xl bg-slate-50 px-3.5 py-2.5 font-mono text-[15px] text-navy-900">
              {password}
            </code>
            <button type="button" className="btn btn-secondary" onClick={copy}>
              <Copy size={15} />
              Copy
            </button>
          </div>
        </div>
      ) : (
        <form id="student-password-form" className="space-y-4" onSubmit={handleSubmit} noValidate>
          <p className="text-sm leading-relaxed text-slate-600">
            {student.is_registered
              ? "This replaces the student's current password and signs them out everywhere. Current passwords are encrypted one-way, so they can't be displayed."
              : "This student hasn't registered yet. Saving a password creates their account, so they can sign in without registering."}
          </p>
          <div>
            <label htmlFor="student-new-password" className="field-label">
              New password
            </label>
            <div className="flex gap-2">
              <input
                id="student-new-password"
                type="text"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (error) setError("");
                }}
                className={`field-input font-mono ${error ? "field-input-error" : ""}`}
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                maxLength={128}
                autoFocus
                disabled={saving}
                aria-invalid={error ? "true" : undefined}
                aria-describedby={error ? "student-new-password-error" : "student-new-password-hint"}
              />
              <button
                type="button"
                className="btn btn-secondary shrink-0"
                onClick={() => {
                  setPassword(generatePassword());
                  setError("");
                }}
                disabled={saving}
              >
                <RefreshCw size={15} />
                Generate
              </button>
            </div>
            {error ? (
              <p id="student-new-password-error" className="field-error" role="alert">
                {error}
              </p>
            ) : (
              <p id="student-new-password-hint" className="field-hint">
                At least 8 characters.
              </p>
            )}
          </div>
        </form>
      )}
    </Modal>
  );
}
