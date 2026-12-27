import { useState } from "react";
import LevelPicker from "../LevelPicker.jsx";
import Modal from "../Modal.jsx";
import { Alert, Spinner } from "../FormControls.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { api } from "../../lib/api.js";
import { errorMessage } from "../../lib/format.js";

export default function StudentFormModal({ student, level: workingLevel, onClose, onSaved }) {
  const isEdit = Boolean(student?.id);
  const toast = useToast();

  const [fullName, setFullName] = useState(student?.full_name || "");
  const [studentId, setStudentId] = useState(student?.student_id || "");
  const [level, setLevel] = useState(isEdit ? student.level : workingLevel);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const nextErrors = {};
    if (!fullName.trim()) nextErrors.fullName = "Full name is required.";
    if (!studentId.trim()) nextErrors.studentId = "Student ID is required.";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSaving(true);
    setServerError("");
    try {
      const payload = {
        student_id: studentId.trim(),
        full_name: fullName.trim(),
        level,
      };
      if (isEdit) {
        await api(`/admin/students/${student.id}`, { method: "PUT", body: payload });
        toast.success("Student updated.");
      } else {
        await api("/admin/students", { method: "POST", body: payload });
        toast.success("Student added. They can now create their account.");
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
      title={isEdit ? "Edit student" : "Add student"}
      description={
        isEdit
          ? "Changing the level changes which subjects they see. Their grades are kept."
          : "Add a student to the authorized list. They can then create an account with their Student ID."
      }
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" form="student-form" className="btn btn-primary" disabled={saving}>
            {saving ? <Spinner size={15} /> : null}
            {saving ? "Saving..." : isEdit ? "Save changes" : "Add student"}
          </button>
        </>
      }
    >
      <form id="student-form" className="space-y-5" onSubmit={handleSubmit} noValidate>
        {serverError ? <Alert tone="error">{serverError}</Alert> : null}

        <div>
          <label htmlFor="student-full-name" className="field-label">
            Full Name
          </label>
          <input
            id="student-full-name"
            type="text"
            value={fullName}
            onChange={(event) => {
              setFullName(event.target.value);
              if (errors.fullName) setErrors((current) => ({ ...current, fullName: undefined }));
              if (serverError) setServerError("");
            }}
            className={`field-input ${errors.fullName ? "field-input-error" : ""}`}
            placeholder="e.g. Mohamed Mostafa Ahmed"
            autoComplete="off"
            maxLength={200}
            autoFocus
            disabled={saving}
            aria-invalid={errors.fullName ? "true" : undefined}
            aria-describedby={errors.fullName ? "student-full-name-error" : undefined}
          />
          {errors.fullName ? (
            <p id="student-full-name-error" className="field-error">
              {errors.fullName}
            </p>
          ) : null}
        </div>

        <div>
          <label htmlFor="student-id-input" className="field-label">
            Student ID
          </label>
          <input
            id="student-id-input"
            type="text"
            value={studentId}
            onChange={(event) => {
              setStudentId(event.target.value);
              if (errors.studentId) setErrors((current) => ({ ...current, studentId: undefined }));
              if (serverError) setServerError("");
            }}
            className={`field-input ${errors.studentId ? "field-input-error" : ""}`}
            placeholder="e.g. 2510210123"
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            maxLength={50}
            disabled={saving}
            aria-invalid={errors.studentId ? "true" : undefined}
            aria-describedby={errors.studentId ? "student-id-input-error" : "student-id-input-hint"}
          />
          {errors.studentId ? (
            <p id="student-id-input-error" className="field-error">
              {errors.studentId}
            </p>
          ) : (
            <p id="student-id-input-hint" className="field-hint">
              {isEdit
                ? "Changing the Student ID updates the student's sign-in ID. Their account and grades are kept."
                : "The student will use this exact ID to register and sign in."}
            </p>
          )}
        </div>

        <LevelPicker
          value={level}
          onChange={setLevel}
          optional
          hint={level ? undefined : "No level chosen. The student chooses it when they register."}
          disabled={saving}
        />
      </form>
    </Modal>
  );
}
