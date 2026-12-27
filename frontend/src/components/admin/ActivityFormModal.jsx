import { useState } from "react";
import Modal from "../Modal.jsx";
import { Alert, Spinner } from "../FormControls.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { api } from "../../lib/api.js";
import { errorMessage, formatNumber } from "../../lib/format.js";

const MAX_PATTERN = /^\d+(\.\d{1,2})?$/;

export default function ActivityFormModal({ subjectId, activity, onClose, onSaved }) {
  const isEdit = Boolean(activity?.id);
  const toast = useToast();

  const [activityName, setActivityName] = useState(activity?.activity_name || "");
  const [maxGrade, setMaxGrade] = useState(
    activity?.max_grade !== undefined && activity?.max_grade !== null
      ? formatNumber(activity.max_grade)
      : ""
  );
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const nextErrors = {};
    const trimmedName = activityName.trim();
    const trimmedMax = maxGrade.trim();

    if (!trimmedName) nextErrors.activityName = "Activity name is required.";
    if (!trimmedMax) {
      nextErrors.maxGrade = "Maximum grade is required.";
    } else if (!MAX_PATTERN.test(trimmedMax)) {
      nextErrors.maxGrade = "Enter a valid number with up to 2 decimal places.";
    } else if (Number(trimmedMax) <= 0) {
      nextErrors.maxGrade = "Maximum grade must be greater than 0.";
    } else if (Number(trimmedMax) > 999999.99) {
      nextErrors.maxGrade = "Maximum grade is too large.";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSaving(true);
    setServerError("");
    try {
      const payload = { activity_name: trimmedName, max_grade: trimmedMax };
      if (isEdit) {
        await api(`/admin/activities/${activity.id}`, { method: "PUT", body: payload });
        toast.success("Activity updated.");
      } else {
        await api(`/admin/subjects/${subjectId}/activities`, { method: "POST", body: payload });
        toast.success("Activity added.");
      }
      onSaved();
      onClose();
    } catch (error) {
      setServerError(errorMessage(error));
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      disableClose={saving}
      title={isEdit ? "Edit activity" : "Add activity"}
      description={
        isEdit
          ? "Update the activity name or maximum grade."
          : "Create a graded activity for this subject. You can upload its grades next."
      }
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" form="activity-form" className="btn btn-primary" disabled={saving}>
            {saving ? <Spinner size={15} /> : null}
            {saving ? "Saving..." : isEdit ? "Save changes" : "Add activity"}
          </button>
        </>
      }
    >
      <form id="activity-form" className="space-y-5" onSubmit={handleSubmit} noValidate>
        {serverError ? <Alert tone="error">{serverError}</Alert> : null}

        <div>
          <label htmlFor="activity-name-input" className="field-label">
            Activity Name
          </label>
          <input
            id="activity-name-input"
            type="text"
            value={activityName}
            onChange={(event) => {
              setActivityName(event.target.value);
              if (errors.activityName) {
                setErrors((current) => ({ ...current, activityName: undefined }));
              }
              if (serverError) setServerError("");
            }}
            className={`field-input ${errors.activityName ? "field-input-error" : ""}`}
            placeholder="e.g. Lab 1, Quiz 1, Midterm"
            autoComplete="off"
            maxLength={120}
            autoFocus
            disabled={saving}
            aria-invalid={errors.activityName ? "true" : undefined}
            aria-describedby={errors.activityName ? "activity-name-error" : undefined}
          />
          {errors.activityName ? (
            <p id="activity-name-error" className="field-error">
              {errors.activityName}
            </p>
          ) : null}
        </div>

        <div>
          <label htmlFor="activity-max-grade" className="field-label">
            Maximum Grade
          </label>
          <input
            id="activity-max-grade"
            type="text"
            inputMode="decimal"
            value={maxGrade}
            onChange={(event) => {
              setMaxGrade(event.target.value);
              if (errors.maxGrade) setErrors((current) => ({ ...current, maxGrade: undefined }));
              if (serverError) setServerError("");
            }}
            className={`field-input ${errors.maxGrade ? "field-input-error" : ""}`}
            placeholder="e.g. 10 or 20.5"
            autoComplete="off"
            disabled={saving}
            aria-invalid={errors.maxGrade ? "true" : undefined}
            aria-describedby={
              errors.maxGrade ? "activity-max-grade-error" : "activity-max-grade-hint"
            }
          />
          {errors.maxGrade ? (
            <p id="activity-max-grade-error" className="field-error">
              {errors.maxGrade}
            </p>
          ) : (
            <p id="activity-max-grade-hint" className="field-hint">
              {isEdit
                ? "It can't be set lower than the highest grade already uploaded for this activity."
                : "Uploaded grades must be between 0 and this maximum."}
            </p>
          )}
        </div>
      </form>
    </Modal>
  );
}
