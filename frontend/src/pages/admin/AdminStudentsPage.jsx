import { useCallback, useEffect, useState } from "react";
import {
  CircleAlert,
  LoaderCircle,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Ticket,
  Trash2,
  Upload,
  UserRound,
  Users,
  X,
} from "lucide-react";
import RegistrationCodesModal from "../../components/admin/RegistrationCodesModal.jsx";
import ConfirmDialog from "../../components/ConfirmDialog.jsx";
import StudentFormModal from "../../components/admin/StudentFormModal.jsx";
import ImportStudentsModal from "../../components/admin/ImportStudentsModal.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { api } from "../../lib/api.js";
import { errorMessage, formatDate, pluralize } from "../../lib/format.js";

function TableSkeleton() {
  return (
    <div className="divide-y divide-slate-100" aria-label="Loading students">
      {[0, 1, 2, 3, 4].map((row) => (
        <div key={row} className="flex items-center gap-6 px-5 py-4 sm:px-6">
          <div className="skeleton h-4 w-24" />
          <div className="skeleton h-4 flex-1 max-w-[240px]" />
          <div className="skeleton h-6 w-24 rounded-full" />
          <div className="ml-auto flex gap-1">
            <div className="skeleton h-8 w-8" />
            <div className="skeleton h-8 w-8" />
          </div>
        </div>
      ))}
    </div>
  );
}

function codeStatusText(student) {
  if (student.registration_code_status === "active") {
    return `Code expires ${formatDate(student.registration_code_expires_at)}`;
  }
  return student.registration_code_status === "expired" ? "Code expired" : "No code yet";
}

export default function AdminStudentsPage() {
  const toast = useToast();

  const [students, setStudents] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const [codesTarget, setCodesTarget] = useState(null); // { student: object | null }
  const [formState, setFormState] = useState(null); // { student: object | null }
  const [importOpen, setImportOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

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
          setStudents(data);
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

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api(`/admin/students/${deleteTarget.id}`, { method: "DELETE" });
      toast.success("Student deleted.");
      setDeleteTarget(null);
      reload();
    } catch (requestError) {
      toast.error(errorMessage(requestError));
    } finally {
      setDeleting(false);
    }
  };

  const retry = () => {
    setStudents(null);
    reload();
  };

  const trimmedSearch = search.trim();
  const showSkeleton = students === null && loading && !error;

  return (
    <div className="animate-fade-up">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow text-brand-600">Students management</p>
          <h1 className="mt-1.5 font-display text-2xl font-bold tracking-tight text-navy-900 sm:text-[1.75rem]">
            Students
          </h1>
          <p className="mt-1.5 text-sm text-slate-500">
            Authorize students and manage their accounts.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setCodesTarget({ student: null })}
          >
            <Ticket size={16} />
            Registration codes
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setImportOpen(true)}
          >
            <Upload size={16} />
            Import Excel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setFormState({ student: null })}
          >
            <Plus size={17} />
            Add Student
          </button>
        </div>
      </div>

      <div className="card mt-6 overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-4">
          <div className="relative w-full sm:max-w-xs">
            <Search
              size={16}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by name or Student ID"
              aria-label="Search by name or Student ID"
              autoComplete="off"
              spellCheck={false}
              className="field-input !py-2.5 !pl-10 !pr-10"
            />
            {search ? (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-navy-900 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/15"
              >
                <X size={15} />
              </button>
            ) : null}
          </div>

          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            {loading && students !== null ? (
              <LoaderCircle size={14} className="animate-spin text-brand-600" />
            ) : null}
            <span>
              {students === null || error
                ? loading
                  ? "Loading students..."
                  : ""
                : `${pluralize(students.length, "student")}${trimmedSearch ? " found" : ""}`}
            </span>
          </div>
        </div>

        {error ? (
          <div className="flex flex-col items-center px-6 py-14 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-500">
              <CircleAlert size={22} />
            </span>
            <h2 className="mt-4 font-display text-base font-bold text-navy-900">
              Couldn&apos;t load students
            </h2>
            <p className="mt-1.5 max-w-sm text-sm text-slate-500">{error}</p>
            <button type="button" className="btn btn-secondary btn-sm mt-5" onClick={retry}>
              <RefreshCw size={14} />
              Try again
            </button>
          </div>
        ) : showSkeleton ? (
          <TableSkeleton />
        ) : students !== null && students.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-14 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 text-brand-600">
              {trimmedSearch ? <Search size={22} /> : <Users size={22} />}
            </span>
            <h2 className="mt-4 font-display text-base font-bold text-navy-900">
              {trimmedSearch ? "No matching students" : "No authorized students yet"}
            </h2>
            <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-slate-500">
              {trimmedSearch
                ? `No student matches “${trimmedSearch}”. Try a different name or Student ID.`
                : "Add a student manually or import an Excel file so they can register and view their grades."}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              {trimmedSearch ? (
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSearch("")}>
                  Clear search
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setImportOpen(true)}
                  >
                    <Upload size={14} />
                    Import Excel
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => setFormState({ student: null })}
                  >
                    <Plus size={15} />
                    Add Student
                  </button>
                </>
              )}
            </div>
          </div>
        ) : students !== null ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="table-head">
                <tr>
                  <th scope="col" className="px-5 py-3.5 sm:px-6">Student ID</th>
                  <th scope="col" className="px-4 py-3.5">Full Name</th>
                  <th scope="col" className="px-4 py-3.5">Status</th>
                  <th scope="col" className="px-5 py-3.5 text-right sm:px-6">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {students.map((student) => (
                  <tr key={student.id} className="transition hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-5 py-3.5 sm:px-6">
                      <span className="font-mono text-[13px] font-medium text-navy-900">
                        {student.student_id}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="font-medium text-navy-900">{student.full_name}</span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      {student.is_registered ? (
                        <span className="badge bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/10">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                          Registered
                        </span>
                      ) : (
                        <>
                          <span className="badge bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-600/10">
                            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                            Not Registered
                          </span>
                          <span className="mt-1 block text-xs text-slate-500">
                            {codeStatusText(student)}
                          </span>
                        </>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right sm:px-6">
                      <div className="flex items-center justify-end gap-0.5">
                        {!student.is_registered ? (
                          <button
                            type="button"
                            className="icon-button"
                            onClick={() => setCodesTarget({ student })}
                            aria-label={`Create registration code for ${student.full_name}`}
                            title="Create registration code"
                          >
                            <Ticket size={16} />
                          </button>
                        ) : null}
                        <button
                          type="button"
                          className="icon-button"
                          onClick={() => setFormState({ student })}
                          aria-label={`Edit ${student.full_name}`}
                          title="Edit student"
                        >
                          <Pencil size={16} />
                        </button>
                        <button
                          type="button"
                          className="icon-button icon-button-danger"
                          onClick={() => setDeleteTarget(student)}
                          aria-label={`Delete ${student.full_name}`}
                          title="Delete student"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>

      {codesTarget ? (
        <RegistrationCodesModal
          student={codesTarget.student}
          onClose={() => setCodesTarget(null)}
          onIssued={reload}
        />
      ) : null}

      {formState ? (
        <StudentFormModal
          student={formState.student}
          onClose={() => setFormState(null)}
          onSaved={reload}
        />
      ) : null}

      {importOpen ? (
        <ImportStudentsModal onClose={() => setImportOpen(false)} onImported={reload} />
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
              (<span className="font-mono text-[13px]">{deleteTarget.student_id}</span>)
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
