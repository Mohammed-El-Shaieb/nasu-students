import { useCallback, useEffect, useRef, useState } from "react";
import { useOutletContext } from "react-router-dom";
import ConfirmDialog from "../../components/ConfirmDialog.jsx";
import ExportDataModal from "../../components/admin/ExportDataModal.jsx";
import EmptyState from "../../components/EmptyState.jsx";
import LevelBubble from "../../components/LevelBubble.jsx";
import LoadError from "../../components/LoadError.jsx";
import MoveStudentsModal from "../../components/admin/MoveStudentsModal.jsx";
import StudentFormModal from "../../components/admin/StudentFormModal.jsx";
import StudentGradesModal from "../../components/admin/StudentGradesModal.jsx";
import StudentPasswordModal from "../../components/admin/StudentPasswordModal.jsx";
import ImportStudentsModal from "../../components/admin/ImportStudentsModal.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { api } from "../../lib/api.js";
import { errorMessage, pluralize } from "../../lib/format.js";
import { levelName } from "../../lib/levels.js";

const FILTERS = [
  { key: "all", label: "Everyone" },
  { key: "registered", label: "Registered" },
  { key: "unregistered", label: "Not registered" },
];

export default function AdminStudentsPage() {
  const toast = useToast();
  const { level } = useOutletContext();

  const [found, setFound] = useState(null); // everyone who matches the search, in any level
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [reloadKey, setReloadKey] = useState(0);

  const [formState, setFormState] = useState(null); // { student: object | null }
  const [importOpen, setImportOpen] = useState(false);
  const [selected, setSelected] = useState(() => new Set()); // ids, kept while searching
  const [moveState, setMoveState] = useState(null); // { students, staying }
  const [openingMove, setOpeningMove] = useState(false);
  const [exportIds, setExportIds] = useState(null); // ids to export, empty for everyone
  const [gradesTarget, setGradesTarget] = useState(null);
  const [passwordTarget, setPasswordTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const headingRef = useRef(null);

  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  useEffect(() => {
    let active = true;
    setError("");
    setLoading(true);
    const delay = search.trim() ? 220 : 0;
    const timer = window.setTimeout(() => {
      api(`/admin/students?search=${encodeURIComponent(search.trim())}`)
        .then((data) => {
          if (!active) return;
          setFound(data);
          setLoading(false);
        })
        .catch((requestError) => {
          if (!active) return;
          setError(errorMessage(requestError));
          setLoading(false);
        });
    }, delay);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [search, reloadKey]);

  // What is ticked belongs to the level on screen, so nobody out of view gets moved.
  useEffect(() => setSelected(new Set()), [level]);

  const select = (ids, on) =>
    setSelected((current) => {
      const next = new Set(current);
      ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
      return next;
    });

  const openMove = async () => {
    setOpeningMove(true);
    try {
      // Ticks survive a search, so the ticked students may not all be in the list on screen.
      const everyone = await api("/admin/students");
      setMoveState({
        students: everyone.filter((student) => selected.has(student.id)),
        staying: everyone.filter((s) => s.level === level && !selected.has(s.id)),
      });
    } catch (requestError) {
      toast.error(errorMessage(requestError));
    } finally {
      setOpeningMove(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api(`/admin/students/${deleteTarget.id}`, { method: "DELETE" });
      toast.success("Student deleted.");
      select([deleteTarget.id], false);
      setDeleteTarget(null);
      reload();
      // The row that opened the dialog is about to disappear, so give focus a place to land.
      headingRef.current?.focus({ preventScroll: true });
    } catch (requestError) {
      toast.error(errorMessage(requestError));
    } finally {
      setDeleting(false);
    }
  };

  const retry = () => {
    setFound(null);
    reload();
  };

  const trimmedSearch = search.trim();
  const students = found && (level ? found.filter((s) => s.level === level) : found);
  const noLevel = level ? 0 : (students?.filter((s) => !s.level).length ?? 0);
  const waiting = students?.filter((student) => !student.is_registered).length ?? 0;
  const visible = students?.filter(
    (student) => filter === "all" || student.is_registered === (filter === "registered")
  );
  const visibleIds = visible?.map((student) => student.id) ?? [];
  const visibleSelected = visibleIds.filter((id) => selected.has(id)).length;
  const clearFilters = () => {
    setSearch("");
    setFilter("all");
  };

  let summary = "Loading students...";
  if (error) summary = "";
  else if (students !== null) {
    summary = trimmedSearch
      ? `${pluralize(students.length, "student")} found`
      : `${students.length} on the class list, ${waiting} still to register` +
        (noLevel > 0 ? `, ${noLevel} with no level yet` : "");
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <h1 ref={headingRef} tabIndex={-1} className="page-title">
            {level ? `Level ${level} students` : "Students"}
          </h1>
          <p role="status" className="mt-1.5 text-slate-500">
            {summary}
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button type="button" className="btn btn-secondary" onClick={() => setExportIds([])}>
            {level ? `Export Level ${level}` : "Export all data"}
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => setImportOpen(true)}>
            Import list
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setFormState({ student: null })}
          >
            Add student
          </button>
        </div>
      </div>

      <div className="mb-4 mt-8 flex flex-wrap items-end gap-x-6 gap-y-4">
        <div className="w-full max-w-[460px]">
          <label htmlFor="student-search" className="field-label">
            Find a student
          </label>
          <input
            id="student-search"
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Name or Student ID"
            autoComplete="off"
            spellCheck={false}
            className="field-input"
          />
        </div>
        <div role="group" aria-label="Show" className="flex flex-wrap gap-1.5">
          {FILTERS.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
              className={`btn !px-[18px] !font-medium ${
                filter === key ? "btn-primary" : "btn-secondary"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {visibleIds.length > 0 || selected.size > 0 ? (
        <div className="mb-2 flex min-h-14 flex-wrap items-center gap-x-4 bg-brand-50 px-4 py-1.5">
          <label className="mr-auto flex min-h-11 cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              className="size-5 shrink-0 accent-brand-600"
              checked={visibleSelected > 0 && visibleSelected === visibleIds.length}
              ref={(box) => {
                if (box) {
                  box.indeterminate = visibleSelected > 0 && visibleSelected < visibleIds.length;
                }
              }}
              disabled={visibleIds.length === 0}
              onChange={(event) => select(visibleIds, event.target.checked)}
            />
            Select all shown
          </label>
          <p role="status" className="text-slate-500">
            {selected.size > 0
              ? `${pluralize(selected.size, "student")} selected`
              : "Tick students to move or export them"}
          </p>
          {selected.size > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={openMove}
                disabled={openingMove}
              >
                {level && level < 4 ? `Move to Level ${level + 1}` : "Change level"}
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setExportIds([...selected])}
              >
                Export selected
              </button>
              <button
                type="button"
                className="text-action"
                onClick={() => setSelected(new Set())}
              >
                Clear
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {error ? (
        <LoadError title="Couldn't load students" message={error} onRetry={retry} />
      ) : students === null ? (
        <div role="status" aria-label="Loading students" className="space-y-3">
          {[0, 1, 2, 3, 4].map((row) => (
            <div key={row} className="skeleton h-14" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        level && !trimmedSearch && filter === "all" ? (
          <EmptyState title={`Nobody is in Level ${level} yet`}>
            Tick students in another level to move them here, or import a list.
          </EmptyState>
        ) : trimmedSearch || filter !== "all" ? (
          <EmptyState
            title="No matching students"
            action={
              <button type="button" className="btn btn-secondary" onClick={clearFilters}>
                Show everyone
              </button>
            }
          >
            Check the spelling, or show everyone.
          </EmptyState>
        ) : (
          <EmptyState
            title="No students yet"
            action={
              <>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setImportOpen(true)}
                >
                  Import list
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setFormState({ student: null })}
                >
                  Add student
                </button>
              </>
            }
          >
            Import your class list from Excel, or add students one at a time.
          </EmptyState>
        )
      ) : (
        // On a phone each row stacks, so the actions stay in view.
        <table className={`data-table block md:table ${loading ? "opacity-60" : ""}`}>
          <thead className="hidden md:table-header-group">
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Student ID</th>
              <th scope="col">Level</th>
              <th scope="col">Account</th>
              <th scope="col" className="text-right">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="block md:table-row-group">
            {visible.map((student) => (
              <tr key={student.id} className="block border-b border-slate-200 py-3 md:table-row">
                <th
                  scope="row"
                  className="block !border-b-0 !px-0 !py-0 md:table-cell md:!border-b md:!px-4 md:!py-3"
                >
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 md:min-h-0">
                    <input
                      type="checkbox"
                      className="size-5 shrink-0 accent-brand-600"
                      checked={selected.has(student.id)}
                      onChange={(event) => select([student.id], event.target.checked)}
                      aria-label={`Select ${student.full_name}`}
                    />
                    <span className="wrap-anywhere font-medium">{student.full_name}</span>
                  </label>
                </th>
                <td className="wrap-anywhere block !border-b-0 !px-0 !py-0 md:table-cell md:!border-b md:!px-4 md:!py-3">
                  {student.student_id}
                </td>
                <td className="block !border-b-0 !px-0 !pb-0 !pt-1 md:table-cell md:!border-b md:!px-4 md:!py-3">
                  {student.level ? (
                    <span className="flex items-center gap-2 whitespace-nowrap">
                      <LevelBubble small>{student.level}</LevelBubble>
                      {levelName(student.level)}
                    </span>
                  ) : (
                    <span className="whitespace-nowrap text-slate-500">No level yet</span>
                  )}
                </td>
                <td className="block !border-b-0 !px-0 !py-1.5 md:table-cell md:!border-b md:!px-4 md:!py-3">
                  <span
                    className={`chip ${student.is_registered ? "chip-calm" : "chip-attention"}`}
                  >
                    {student.is_registered ? "Registered" : "Not registered"}
                  </span>
                </td>
                <td className="block !border-b-0 !px-0 !py-0 md:table-cell md:!border-b md:!px-4 md:!py-3">
                  <div className="-ml-2.5 flex flex-wrap gap-0.5 md:-mr-2.5 md:ml-0 md:flex-nowrap md:justify-end">
                    <button
                      type="button"
                      className="text-action whitespace-nowrap"
                      onClick={() => setGradesTarget(student)}
                      aria-label={`View grades of ${student.full_name}`}
                    >
                      View grades
                    </button>
                    <button
                      type="button"
                      className="text-action whitespace-nowrap"
                      onClick={() => setPasswordTarget(student)}
                      aria-label={`Set password for ${student.full_name}`}
                    >
                      Set password
                    </button>
                    <button
                      type="button"
                      className="text-action"
                      onClick={() => setFormState({ student })}
                      aria-label={`Edit ${student.full_name}`}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="text-action text-action-danger"
                      onClick={() => setDeleteTarget(student)}
                      aria-label={`Delete ${student.full_name}`}
                    >
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {formState ? (
        <StudentFormModal
          student={formState.student}
          level={level}
          onClose={() => setFormState(null)}
          onSaved={reload}
        />
      ) : null}

      {gradesTarget ? (
        <StudentGradesModal student={gradesTarget} onClose={() => setGradesTarget(null)} />
      ) : null}

      {passwordTarget ? (
        <StudentPasswordModal
          student={passwordTarget}
          onClose={() => setPasswordTarget(null)}
          onSaved={reload}
        />
      ) : null}

      {moveState ? (
        <MoveStudentsModal
          {...moveState}
          from={level}
          onClose={() => setMoveState(null)}
          onMoved={() => {
            setSelected(new Set());
            reload();
          }}
        />
      ) : null}

      {importOpen ? (
        <ImportStudentsModal level={level} onClose={() => setImportOpen(false)} onImported={reload} />
      ) : null}

      {exportIds ? (
        <ExportDataModal studentIds={exportIds} level={level} onClose={() => setExportIds(null)} />
      ) : null}

      {deleteTarget ? (
        <ConfirmDialog
          open
          onClose={() => !deleting && setDeleteTarget(null)}
          onConfirm={handleDelete}
          loading={deleting}
          title="Delete student?"
          confirmLabel="Delete student"
        >
          <p>
            This permanently deletes{" "}
            <strong className="font-semibold text-navy-900">{deleteTarget.full_name}</strong>{" "}
            <span className="whitespace-nowrap">
              ({deleteTarget.student_id})
            </span>
            .
          </p>
          <p className="mt-2">
            Their registration access is revoked, their account is removed, and all of their
            uploaded grades are deleted. This cannot be undone.
          </p>
        </ConfirmDialog>
      ) : null}
    </div>
  );
}
