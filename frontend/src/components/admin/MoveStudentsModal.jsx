import { useState } from "react";
import LevelPicker from "../LevelPicker.jsx";
import Modal from "../Modal.jsx";
import { Alert, Spinner } from "../FormControls.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { api } from "../../lib/api.js";
import { errorMessage, pluralize } from "../../lib/format.js";
import { LEVELS } from "../../lib/levels.js";

function names(students) {
  const shown = students.length <= 6 ? students : students.slice(0, 5);
  const more = students.length - shown.length;
  return shown.map((student) => student.full_name).join(", ") + (more ? ` and ${more} more` : "");
}

/** Puts the chosen students in another level. `from` is the level being worked in, if any. */
export default function MoveStudentsModal({ students, from, staying, onClose, onMoved }) {
  const toast = useToast();
  const [level, setLevel] = useState(from && from < 4 ? from + 1 : null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const moving = level ? students.filter((student) => student.level !== level) : students;
  const count = pluralize(moving.length, "student");

  const undo = async () => {
    try {
      for (const previous of new Set(moving.map((student) => student.level))) {
        const ids = moving.filter((s) => s.level === previous).map((s) => s.id);
        await api("/admin/students/move", { method: "POST", body: { ids, level: previous } });
      }
      toast.success("Move undone.");
    } catch (requestError) {
      toast.error(errorMessage(requestError));
    }
    onMoved();
  };

  const move = async () => {
    setSaving(true);
    setError("");
    try {
      const ids = moving.map((student) => student.id);
      await api("/admin/students/move", { method: "POST", body: { ids, level } });
      toast.success(`${count} moved to Level ${level}.`, { label: "Undo", run: undo });
      onMoved();
      onClose();
    } catch (requestError) {
      setError(errorMessage(requestError));
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      disableClose={saving}
      title={level ? `Move ${count} to Level ${level}?` : `Move ${count}`}
      description={
        level
          ? `They see Level ${level} subjects from now on. Their older grades are kept, with a tab for each level.`
          : "Choose the level they are in now."
      }
      footer={
        <>
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={move}
            disabled={saving || !level || moving.length === 0}
          >
            {saving ? <Spinner size={15} /> : null}
            {saving ? "Moving..." : `Move ${count}`}
          </button>
        </>
      }
    >
      <div className="space-y-5">
        {error ? <Alert tone="error">{error}</Alert> : null}
        <LevelPicker
          value={level}
          onChange={setLevel}
          levels={LEVELS.filter((option) => option !== from)}
          disabled={saving}
        />
        <div className="rounded-[10px] bg-slate-50 px-4 py-3.5">
          <p className="wrap-anywhere font-medium">
            {moving.length > 0
              ? names(moving)
              : `Everyone you ticked is already in Level ${level}.`}
          </p>
          {from ? (
            <p className="wrap-anywhere mt-1.5 text-[15px] text-slate-500">
              {staying.length > 0
                ? `Staying in Level ${from}: ${names(staying)}`
                : `Nobody stays in Level ${from}.`}
            </p>
          ) : null}
        </div>
      </div>
    </Modal>
  );
}
