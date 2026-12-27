import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  CircleAlert,
  ClipboardList,
  Info,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
} from "lucide-react";
import ConfirmDialog from "../../components/ConfirmDialog.jsx";
import SubjectFormModal from "../../components/admin/SubjectFormModal.jsx";
import ActivityFormModal from "../../components/admin/ActivityFormModal.jsx";
import ImportGradesModal from "../../components/admin/ImportGradesModal.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { api } from "../../lib/api.js";
import { errorMessage, formatDate, formatNumber, pluralize } from "../../lib/format.js";

function GradesBadge({ count }) {
  return count > 0 ? (
    <span className="badge bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-600/10">
      {pluralize(count, "grade")} uploaded
    </span>
  ) : (
    <span className="badge bg-slate-100 text-slate-500">0 grades uploaded</span>
  );
}

function SubjectPageSkeleton() {
  return (
    <div className="animate-pulse" aria-label="Loading subject">
      <div className="skeleton h-4 w-28" />
      <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="skeleton h-3.5 w-20" />
          <div className="skeleton mt-3 h-8 w-64 max-w-full" />
          <div className="skeleton mt-3 h-4 w-80 max-w-full" />
        </div>
        <div className="flex gap-2.5">
          <div className="skeleton h-10 w-32 rounded-xl" />
          <div className="skeleton h-10 w-36 rounded-xl" />
        </div>
      </div>
      <div className="card mt-7 overflow-hidden">
        <div className="border-b border-slate-100 px-6 py-4">
          <div className="skeleton h-5 w-40" />
        </div>
        {[0, 1, 2].map((row) => (
          <div
            key={row}
            className="flex items-center justify-between gap-6 border-b border-slate-100 px-6 py-4 last:border-0"
          >
            <div className="skeleton h-4 w-36" />
            <div className="skeleton h-4 w-16" />
            <div className="skeleton h-6 w-28 rounded-full" />
            <div className="skeleton h-8 w-32 rounded-lg" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function AdminSubjectPage() {
  const { subjectId } = useParams();
  const toast = useToast();

  const [subject, setSubject] = useState(null);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [subjectFormOpen, setSubjectFormOpen] = useState(false);
  const [activityForm, setActivityForm] = useState(null); // { activity: object | null }
  const [uploadActivity, setUploadActivity] = useState(null);
  const [deleteActivity, setDeleteActivity] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const headingRef = useRef(null);

  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  useEffect(() => {
    let active = true;
    setError(null);
    api(`/admin/subjects/${subjectId}`)
      .then((data) => {
        if (!active) return;
        setSubject(data);
      })
      .catch((requestError) => {
        if (!active) return;
        setError(requestError);
      });
    return () => {
      active = false;
    };
  }, [subjectId, reloadKey]);

  const handleDeleteActivity = async () => {
    if (!deleteActivity) return;
    setDeleting(true);
    try {
      await api(`/admin/activities/${deleteActivity.id}`, { method: "DELETE" });
      toast.success("Activity deleted.");
      setDeleteActivity(null);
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
    setSubject(null);
    reload();
  };

  if (error) {
    const notFound = error.status === 404;
    return (
      <div className="card flex animate-fade-up flex-col items-center px-6 py-16 text-center">
        <span
          className={`flex h-14 w-14 items-center justify-center rounded-2xl ${
            notFound ? "bg-slate-100 text-slate-500" : "bg-red-50 text-red-500"
          }`}
        >
          {notFound ? <ClipboardList size={25} /> : <CircleAlert size={25} />}
        </span>
        <h1 className="mt-5 font-display text-xl font-bold tracking-tight text-navy-900">
          {notFound ? "Subject not found" : "Couldn't load this subject"}
        </h1>
        <p className="mt-2 max-w-sm text-sm leading-relaxed text-slate-500">
          {notFound
            ? "This subject doesn't exist or may have been deleted."
            : errorMessage(error)}
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          {!notFound ? (
            <button type="button" className="btn btn-secondary btn-sm" onClick={retry}>
              <RefreshCw size={14} />
              Try again
            </button>
          ) : null}
          <Link to="/admin/grades" className="btn btn-primary btn-sm">
            <ArrowLeft size={15} />
            Back to Grades
          </Link>
        </div>
      </div>
    );
  }

  if (!subject) return <SubjectPageSkeleton />;

  return (
    <div>
      <Link
        to="/admin/grades"
        className="inline-flex items-center gap-1.5 rounded-lg text-sm font-medium text-slate-500 transition hover:text-navy-900 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/15"
      >
        <ArrowLeft size={16} />
        All subjects
      </Link>

      <div className="mt-5 flex animate-fade-up flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="eyebrow text-brand-600">Subject</p>
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="mt-1.5 break-words outline-none font-display text-2xl font-bold tracking-tight text-navy-900 sm:text-[1.9rem]"
          >
            {subject.subject_name}
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Create graded activities and upload grades from Excel files.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setSubjectFormOpen(true)}
          >
            <Pencil size={15} />
            Edit subject
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setActivityForm({ activity: null })}
          >
            <Plus size={17} />
            Add Activity
          </button>
        </div>
      </div>

      <div className="card mt-7 animate-fade-up overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
              <ClipboardList size={16} />
            </span>
            <h2 className="font-display text-base font-bold tracking-tight text-navy-900">
              Graded activities
            </h2>
          </div>
          <span className="badge bg-slate-100 text-slate-600">
            {pluralize(subject.activities.length, "activity", "activities")}
          </span>
        </div>

        {subject.activities.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-14 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 text-brand-600">
              <ClipboardList size={22} />
            </span>
            <h3 className="mt-4 font-display text-base font-bold text-navy-900">
              No graded activities yet
            </h3>
            <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-slate-500">
              Add the first activity for this subject, then upload its grades from an Excel or
              CSV file.
            </p>
            <button
              type="button"
              className="btn btn-primary btn-sm mt-5"
              onClick={() => setActivityForm({ activity: null })}
            >
              <Plus size={15} />
              Add Activity
            </button>
          </div>
        ) : (
          // Sized by the card, not the screen, because the sidebar also takes width. When it is
          // narrow, the middle columns fold under the activity name so the actions stay in view.
          <div className="@container overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="table-head">
                <tr>
                  <th scope="col" className="px-5 py-3.5 sm:px-6">Activity</th>
                  <th scope="col" className="hidden px-3 py-3.5 @min-[800px]:table-cell">Max Grade</th>
                  <th scope="col" className="hidden px-3 py-3.5 @min-[800px]:table-cell">Grades Uploaded</th>
                  <th scope="col" className="hidden px-3 py-3.5 @min-[800px]:table-cell">Created</th>
                  <th scope="col" className="px-5 py-3.5 text-right sm:px-6">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {subject.activities.map((activity) => (
                  <tr key={activity.id} className="transition hover:bg-slate-50/70">
                    <td className="px-5 py-4 sm:px-6">
                      <span className="wrap-anywhere font-semibold text-navy-900">
                        {activity.activity_name}
                      </span>
                      <div className="mt-1.5 space-y-1.5 @min-[800px]:hidden">
                        <p className="text-xs leading-relaxed text-slate-500">
                          Max grade {formatNumber(activity.max_grade)}
                          <br />
                          Created {formatDate(activity.created_at)}
                        </p>
                        <GradesBadge count={activity.grades_count} />
                      </div>
                    </td>
                    <td className="hidden whitespace-nowrap px-3 py-4 font-semibold tabular-nums text-navy-900 @min-[800px]:table-cell">
                      {formatNumber(activity.max_grade)}
                    </td>
                    <td className="hidden whitespace-nowrap px-3 py-4 @min-[800px]:table-cell">
                      <GradesBadge count={activity.grades_count} />
                    </td>
                    <td className="hidden whitespace-nowrap px-3 py-4 text-slate-500 @min-[800px]:table-cell">
                      {formatDate(activity.created_at)}
                    </td>
                    <td className="whitespace-nowrap py-4 pl-1 pr-5 align-top sm:pr-6 @min-[800px]:align-middle">
                      <div className="flex flex-col items-end gap-1.5 @min-[800px]:flex-row @min-[800px]:items-center @min-[800px]:justify-end">
                        <button
                          type="button"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-brand-100 bg-brand-50 px-2.5 py-1.5 text-xs font-semibold text-brand-700 transition hover:border-brand-200 hover:bg-brand-100 focus:outline-none focus-visible:outline-2 focus-visible:outline-brand-600 focus-visible:ring-4 focus-visible:ring-brand-500/15"
                          onClick={() => setUploadActivity(activity)}
                        >
                          <Upload size={13} />
                          {activity.grades_count > 0 ? "Update Grades" : "Upload Grades"}
                        </button>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            className="icon-button h-8 w-8"
                            onClick={() => setActivityForm({ activity })}
                            aria-label={`Edit ${activity.activity_name}`}
                            title="Edit activity"
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            type="button"
                            className="icon-button icon-button-danger h-8 w-8"
                            onClick={() => setDeleteActivity(activity)}
                            aria-label={`Delete ${activity.activity_name}`}
                            title="Delete activity"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="mt-4 flex items-start gap-1.5 text-xs leading-relaxed text-slate-500">
        <Info size={14} className="mt-px shrink-0" />
        Upload a separate Excel or CSV file for each activity. Uploading grades again updates
        existing records without creating duplicates and never removes grades missing from the
        new file.
      </p>

      {subjectFormOpen ? (
        <SubjectFormModal
          subject={subject}
          onClose={() => setSubjectFormOpen(false)}
          onSaved={reload}
        />
      ) : null}

      {activityForm ? (
        <ActivityFormModal
          subjectId={subject.id}
          activity={activityForm.activity}
          onClose={() => setActivityForm(null)}
          onSaved={reload}
        />
      ) : null}

      {uploadActivity ? (
        <ImportGradesModal
          activity={uploadActivity}
          onClose={() => setUploadActivity(null)}
          onDone={reload}
        />
      ) : null}

      {deleteActivity ? (
        <ConfirmDialog
          open
          onClose={() => !deleting && setDeleteActivity(null)}
          onConfirm={handleDeleteActivity}
          loading={deleting}
          title="Delete activity?"
          confirmLabel="Delete activity"
        >
          <p>
            Delete{" "}
            <strong className="font-semibold text-navy-900">{deleteActivity.activity_name}</strong>{" "}
            from{" "}
            <strong className="font-semibold text-navy-900">{subject.subject_name}</strong>?
          </p>
          <p className="mt-2">
            {deleteActivity.grades_count > 0
              ? `This will permanently remove ${pluralize(deleteActivity.grades_count, "uploaded grade")} for this activity. This cannot be undone.`
              : "No grades have been uploaded for this activity yet. This cannot be undone."}
          </p>
        </ConfirmDialog>
      ) : null}
    </div>
  );
}
