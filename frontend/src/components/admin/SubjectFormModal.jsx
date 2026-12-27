import { useState } from "react";
import LevelPicker from "../LevelPicker.jsx";
import Modal from "../Modal.jsx";
import { Alert, Spinner } from "../FormControls.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { api } from "../../lib/api.js";
import { errorMessage } from "../../lib/format.js";

export default function SubjectFormModal({ subject, level: workingLevel, onClose, onSaved }) {
  const isEdit = Boolean(subject?.id);
  const toast = useToast();

  const [subjectName, setSubjectName] = useState(subject?.subject_name || "");
  const [level, setLevel] = useState(isEdit ? subject.level : workingLevel);
  const [levelError, setLevelError] = useState("");
  const [error, setError] = useState("");
  const [serverError, setServerError] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError(subjectName.trim() ? "" : "Subject name is required.");
    setLevelError(level ? "" : "Choose a level.");
    if (!subjectName.trim() || !level) return;
    setSaving(true);
    setServerError("");
    const body = { subject_name: subjectName.trim(), level };
    let saved;
    try {
      if (isEdit) {
        saved = await api(`/admin/subjects/${subject.id}`, { method: "PUT", body });
        toast.success("Subject updated.");
      } else {
        saved = await api("/admin/subjects", { method: "POST", body });
        toast.success("Subject created.");
      }
      onSaved(saved);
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
          ? "Its activities and grades stay connected. Every student in the level sees it."
          : "Every student in the level sees it."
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
        <LevelPicker
          value={level}
          onChange={(value) => {
            setLevel(value);
            setLevelError("");
          }}
          error={levelError}
          disabled={saving}
        />
      </form>
    </Modal>
  );
}
