import { useState } from "react";
import Modal from "../Modal.jsx";
import { Alert, Spinner } from "../FormControls.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { api } from "../../lib/api.js";
import { errorMessage } from "../../lib/format.js";

export default function SubjectFormModal({ subject, onClose, onSaved }) {
  const isEdit = Boolean(subject?.id);
  const toast = useToast();

  const [subjectName, setSubjectName] = useState(subject?.subject_name || "");
  const [error, setError] = useState("");
  const [serverError, setServerError] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!subjectName.trim()) {
      setError("Subject name is required.");
      return;
    }
    setError("");
    setSaving(true);
    setServerError("");
    try {
      if (isEdit) {
        await api(`/admin/subjects/${subject.id}`, {
          method: "PUT",
          body: { subject_name: subjectName.trim() },
        });
        toast.success("Subject updated.");
      } else {
        await api("/admin/subjects", {
          method: "POST",
          body: { subject_name: subjectName.trim() },
        });
        toast.success("Subject created.");
      }
      onSaved();
      onClose();
    } catch (requestError) {
      setServerError(errorMessage(requestError));
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      disableClose={saving}
      title={isEdit ? "Edit subject" : "New subject"}
      description={
        isEdit
          ? "Rename this subject. Its activities and grades stay connected."
          : "Create a subject to start adding its graded activities."
      }
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" form="subject-form" className="btn btn-primary" disabled={saving}>
            {saving ? <Spinner size={15} /> : null}
            {saving ? "Saving..." : isEdit ? "Save changes" : "Create subject"}
          </button>
        </>
      }
    >
      <form id="subject-form" className="space-y-5" onSubmit={handleSubmit} noValidate>
        {serverError ? <Alert tone="error">{serverError}</Alert> : null}
        <div>
          <label htmlFor="subject-name-input" className="field-label">
            Subject Name
          </label>
          <input
            id="subject-name-input"
            type="text"
            value={subjectName}
            onChange={(event) => {
              setSubjectName(event.target.value);
              if (error) setError("");
              if (serverError) setServerError("");
            }}
            className={`field-input ${error ? "field-input-error" : ""}`}
            placeholder="e.g. Database Management Systems"
            autoComplete="off"
            maxLength={120}
            autoFocus
            disabled={saving}
            aria-invalid={error ? "true" : undefined}
            aria-describedby={error ? "subject-name-error" : undefined}
          />
          {error ? (
            <p id="subject-name-error" className="field-error">
              {error}
            </p>
          ) : null}
        </div>
      </form>
    </Modal>
  );
}
