import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  BookOpen,
  CircleAlert,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import ConfirmDialog from "../../components/ConfirmDialog.jsx";
import SubjectFormModal from "../../components/admin/SubjectFormModal.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { api } from "../../lib/api.js";
import { errorMessage, formatDate, pluralize } from "../../lib/format.js";

function CardsSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-label="Loading subjects">
      {[0, 1, 2].map((item) => (
        <div key={item} className="card p-5">
          <div className="skeleton h-11 w-11 rounded-xl" />
          <div className="skeleton mt-4 h-5 w-2/3" />
          <div className="skeleton mt-2.5 h-4 w-1/3" />
          <div className="mt-5 border-t border-slate-100 pt-4">
            <div className="skeleton h-4 w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function AdminGradesPage() {
  const toast = useToast();

  const [subjects, setSubjects] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const [formState, setFormState] = useState(null); // { subject: object | null }
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const headingRef = useRef(null);

  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  useEffect(() => {
    let active = true;
    setError("");
    setLoading(true);
    api("/admin/subjects")
      .then((data) => {
        if (!active) return;
        setSubjects(data);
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

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api(`/admin/subjects/${deleteTarget.id}`, { method: "DELETE" });
      toast.success("Subject deleted.");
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
    setSubjects(null);
    reload();
  };

  const showSkeleton = subjects === null && loading && !error;

  return (
    <div className="animate-fade-up">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow text-brand-600">Grades management</p>
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="mt-1.5 font-display text-2xl font-bold tracking-tight text-navy-900 sm:text-[1.75rem] outline-none"
          >
            Grades
          </h1>
          <p className="mt-1.5 text-sm text-slate-500">
            Manage subjects, graded activities, and Excel grade uploads.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setFormState({ subject: null })}
          >
            <Plus size={17} />
            New Subject
          </button>
        </div>
      </div>

      <div className="mt-7 flex items-center justify-between gap-3">
        <h2 className="font-display text-base font-bold tracking-tight text-navy-900">Subjects</h2>
        {subjects !== null && !error ? (
          <span className="text-xs font-medium text-slate-500">
            {pluralize(subjects.length, "subject")}
          </span>
        ) : null}
      </div>

      <div className="mt-3">
        {error ? (
          <div className="card flex flex-col items-center px-6 py-14 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-500">
              <CircleAlert size={22} />
            </span>
            <h3 className="mt-4 font-display text-base font-bold text-navy-900">
              Couldn&apos;t load subjects
            </h3>
            <p className="mt-1.5 max-w-sm text-sm text-slate-500">{error}</p>
            <button type="button" className="btn btn-secondary btn-sm mt-5" onClick={retry}>
              <RefreshCw size={14} />
              Try again
            </button>
          </div>
        ) : showSkeleton ? (
          <CardsSkeleton />
        ) : subjects !== null && subjects.length === 0 ? (
          <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-14 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 text-brand-600">
              <BookOpen size={22} />
            </span>
            <h3 className="mt-4 font-display text-base font-bold text-navy-900">No subjects yet</h3>
            <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-slate-500">
              Create a subject to start adding graded activities and uploading grades from Excel.
            </p>
            <button
              type="button"
              className="btn btn-primary btn-sm mt-5"
              onClick={() => setFormState({ subject: null })}
            >
              <Plus size={15} />
              New Subject
            </button>
          </div>
        ) : subjects !== null ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {subjects.map((subject, index) => (
              <article
                key={subject.id}
                style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}
                className="card group flex animate-fade-up flex-col p-5 transition duration-200 hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-card-hover"
              >
                <div className="flex items-start justify-between gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-inset ring-brand-100">
                    <BookOpen size={20} />
                  </span>
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      className="icon-button"
                      onClick={() => setFormState({ subject })}
                      aria-label={`Edit ${subject.subject_name}`}
                      title="Edit subject"
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      type="button"
                      className="icon-button icon-button-danger"
                      onClick={() => setDeleteTarget(subject)}
                      aria-label={`Delete ${subject.subject_name}`}
                      title="Delete subject"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>

                <Link
                  to={`/admin/grades/subjects/${subject.id}`}
                  className="mt-4 rounded-lg focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/15"
                >
                  <h3 className="font-display text-lg font-bold leading-snug tracking-tight text-navy-900 transition group-hover:text-brand-700">
                    {subject.subject_name}
                  </h3>
                </Link>
                <p className="mt-1 text-sm font-medium text-slate-500">
                  {pluralize(subject.activity_count, "graded activity", "graded activities")}
                </p>

                <div className="mt-5 flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
                  <span className="text-xs text-slate-500">
                    Created {formatDate(subject.created_at)}
                  </span>
                  <Link
                    to={`/admin/grades/subjects/${subject.id}`}
                    className="inline-flex items-center gap-1 rounded-lg text-sm font-semibold text-brand-600 transition hover:text-brand-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/15"
                  >
                    Manage activities
                    <ArrowRight size={15} />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        ) : null}
      </div>

      {formState ? (
        <SubjectFormModal
          subject={formState.subject}
          onClose={() => setFormState(null)}
          onSaved={reload}
        />
      ) : null}

      {deleteTarget ? (
        <ConfirmDialog
          open
          onClose={() => !deleting && setDeleteTarget(null)}
          onConfirm={handleDelete}
          loading={deleting}
          title="Delete subject?"
          confirmLabel="Delete subject"
        >
          <p>
            This permanently deletes{" "}
            <strong className="font-semibold text-navy-900">{deleteTarget.subject_name}</strong>
            , its {pluralize(deleteTarget.activity_count, "graded activity", "graded activities")},
            and every uploaded grade recorded under it.
          </p>
          <p className="mt-2">This cannot be undone.</p>
        </ConfirmDialog>
      ) : null}
    </div>
  );
}
