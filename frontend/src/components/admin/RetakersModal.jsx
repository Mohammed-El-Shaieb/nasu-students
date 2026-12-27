import { useEffect, useState } from "react";
import LoadError from "../LoadError.jsx";
import Modal from "../Modal.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { api } from "../../lib/api.js";
import { errorMessage } from "../../lib/format.js";
import { levelName } from "../../lib/levels.js";

/** Ticks students from other levels who take this subject again. Each tick saves at once. */
export default function RetakersModal({ subject, onClose, onChanged }) {
  const toast = useToast();
  const [students, setStudents] = useState(null);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [search, setSearch] = useState("");
  const [first] = useState(() => new Set(subject.retaker_ids));
  const [ticked, setTicked] = useState(() => new Set(subject.retaker_ids));
  const [saving, setSaving] = useState(() => new Set());

  useEffect(() => {
    let active = true;
    setError("");
    api("/admin/students")
      .then((data) => {
        if (active) setStudents(data.filter((student) => student.level !== subject.level));
      })
      .catch((requestError) => {
        if (active) setError(errorMessage(requestError));
      });
    return () => {
      active = false;
    };
  }, [subject.level, reloadKey]);

  const mark = (setter, id, on) =>
    setter((current) => {
      const next = new Set(current);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  const toggle = async (id, on) => {
    mark(setTicked, id, on);
    mark(setSaving, id, true);
    try {
      await api(`/admin/subjects/${subject.id}/retakers/${id}`, { method: on ? "PUT" : "DELETE" });
      onChanged();
    } catch (requestError) {
      mark(setTicked, id, !on);
      toast.error(errorMessage(requestError));
    } finally {
      mark(setSaving, id, false);
    }
  };

  const term = search.trim().toLowerCase();
  const visible = students
    ?.filter(
      (student) =>
        student.full_name.toLowerCase().includes(term) ||
        student.student_id.toLowerCase().includes(term)
    )
    // Those who already retake it come first. The order holds while ticking.
    .sort(
      (a, b) =>
        first.has(b.id) - first.has(a.id) ||
        a.full_name.localeCompare(b.full_name)
    );

  return (
    <Modal
      open
      onClose={onClose}
      disableClose={saving.size > 0}
      title={<span className="wrap-anywhere">Students retaking {subject.subject_name}</span>}
      description="Tick anyone from another level. They see it next to their own level's subjects."
      footer={
        <button
          type="button"
          className="btn btn-primary"
          onClick={onClose}
          disabled={saving.size > 0}
        >
          Done
        </button>
      }
    >
      {error ? (
        <LoadError
          title="Couldn't load students"
          message={error}
          onRetry={() => setReloadKey((key) => key + 1)}
        />
      ) : students === null ? (
        <div role="status" aria-label="Loading students" className="space-y-3">
          {[0, 1, 2].map((row) => (
            <div key={row} className="skeleton h-12" />
          ))}
        </div>
      ) : (
        <>
          <label htmlFor="retaker-search" className="field-label">
            Find a student
          </label>
          <input
            id="retaker-search"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Name or Student ID"
            autoComplete="off"
            spellCheck={false}
            className="field-input"
          />
          {visible.length === 0 ? (
            <p className="py-6 text-slate-500">
              {term ? "No student matches that." : "There are no students in other levels."}
            </p>
          ) : (
            <ul className="mt-2">
              {visible.map((student) => (
                <li key={student.id} className="border-b border-slate-200">
                  <label className="flex min-h-12 cursor-pointer flex-wrap items-center gap-x-3 py-2">
                    <input
                      type="checkbox"
                      className="size-5 shrink-0 accent-brand-600"
                      checked={ticked.has(student.id)}
                      disabled={saving.has(student.id)}
                      onChange={(event) => toggle(student.id, event.target.checked)}
                    />
                    <span className="wrap-anywhere min-w-0 flex-1 font-medium">
                      {student.full_name}
                    </span>
                    <span className="text-[15px] text-slate-500">
                      {levelName(student.level)}, {student.student_id}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Modal>
  );
}
