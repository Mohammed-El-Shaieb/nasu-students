import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useOutletContext, useParams } from "react-router-dom";
import ConfirmDialog from "../../components/ConfirmDialog.jsx";
import EmptyState from "../../components/EmptyState.jsx";
import LoadError from "../../components/LoadError.jsx";
import ActivityFormModal from "../../components/admin/ActivityFormModal.jsx";
import RetakersModal from "../../components/admin/RetakersModal.jsx";
import SubjectFormModal from "../../components/admin/SubjectFormModal.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { api } from "../../lib/api.js";
import { errorMessage, formatNumber, pluralize } from "../../lib/format.js";
import { LEVELS } from "../../lib/levels.js";

function LoadingBlocks({ label }) {
  return (
    <div role="status" aria-label={label} className="space-y-3">
      <div className="skeleton h-14" />
      <div className="skeleton h-14" />
      <div className="skeleton h-14" />
    </div>
  );
}

function ActivitiesTable({ subject, onEdit, onDelete }) {
  return (
    // On a phone each row stacks, so the actions stay in view.
    <table className="data-table block md:table">
      <thead className="hidden md:table-header-group">
        <tr>
          <th scope="col">Activity</th>
          <th scope="col">Out of</th>
          <th scope="col">Grades</th>
          <th scope="col" className="text-right">
            Actions
          </th>
        </tr>
      </thead>
      <tbody className="block md:table-row-group">
        {subject.activities.map((activity) => {
          const name = activity.activity_name;
          const hasGrades = activity.grades_count > 0;
          return (
            <tr key={activity.id} className="block border-b border-slate-200 py-3 md:table-row">
              <th
                scope="row"
                className="block !border-b-0 !px-0 !py-0 md:table-cell md:!border-b md:!px-4 md:!py-3"
              >
                <span className="wrap-anywhere font-medium">{name}</span>
              </th>
              <td className="block !border-b-0 !px-0 !py-0 md:table-cell md:!border-b md:!px-4 md:!py-3">
                <span className="md:hidden">Out of </span>
                {formatNumber(activity.max_grade)}
              </td>
              <td className="block !border-b-0 !px-0 !py-1.5 md:table-cell md:!border-b md:!px-4 md:!py-3">
                <span
                  className={`chip whitespace-nowrap ${hasGrades ? "chip-calm" : "chip-attention"}`}
                >
                  {hasGrades ? `${activity.grades_count} published` : "None yet"}
                </span>
              </td>
              <td className="block !border-b-0 !px-0 !py-0 md:table-cell md:!border-b md:!px-4 md:!py-3">
                <div className="flex flex-wrap items-center gap-0.5 md:-mr-2.5 md:flex-nowrap md:justify-end">
                  <Link
                    to={`/admin/grades/subjects/${subject.id}/activities/${activity.id}/upload`}
                    className="btn btn-secondary btn-sm whitespace-nowrap !font-medium"
                    aria-label={`${hasGrades ? "Update" : "Upload"} grades for ${name}`}
                  >
                    {hasGrades ? "Update grades" : "Upload grades"}
                  </Link>
                  <button
                    type="button"
                    className="text-action"
                    onClick={() => onEdit(activity)}
                    aria-label={`Edit ${name}`}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="text-action text-action-danger"
                    onClick={() => onDelete(activity)}
                    aria-label={`Delete ${name}`}
                  >
                    Delete
                  </button>
                </div>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export default function AdminGradesPage() {
  const { subjectId } = useParams();
  const { level, setLevel } = useOutletContext();
  const navigate = useNavigate();
  const toast = useToast();

  const [subjects, setSubjects] = useState(null);
  const [subjectsError, setSubjectsError] = useState("");
  const [subject, setSubject] = useState(null);
  const [subjectError, setSubjectError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [subjectForm, setSubjectForm] = useState(null); // { subject: object | null }
  const [activityForm, setActivityForm] = useState(null); // { activity: object | null }
  const [retakersOpen, setRetakersOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null); // { kind: "subject" | "activity", item }
  const [deleting, setDeleting] = useState(false);
  const headingRef = useRef(null);

  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  useEffect(() => {
    let active = true;
    setSubjectsError("");
    api("/admin/subjects")
      .then((data) => {
        if (active) setSubjects(data);
      })
      .catch((requestError) => {
        if (active) setSubjectsError(errorMessage(requestError));
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  useEffect(() => {
    if (!subjectId) return undefined;
    let active = true;
    setSubjectError(null);
    api(`/admin/subjects/${subjectId}`)
      .then((data) => {
        if (active) setSubject(data);
      })
      .catch((requestError) => {
        if (active) setSubjectError(requestError);
      });
    return () => {
      active = false;
    };
  }, [subjectId, reloadKey]);

  const handleDelete = async () => {
    const { kind, item } = deleteTarget;
    setDeleting(true);
    try {
      if (kind === "subject") {
        await api(`/admin/subjects/${item.id}`, { method: "DELETE" });
        toast.success("Subject deleted.");
        setSubjects((current) => current.filter((entry) => entry.id !== item.id));
        navigate("/admin/grades", { replace: true });
      } else {
        await api(`/admin/activities/${item.id}`, { method: "DELETE" });
        toast.success("Activity deleted.");
        reload();
      }
      setDeleteTarget(null);
      // The control that opened the dialog is about to disappear, so give focus a place to land.
      headingRef.current?.focus({ preventScroll: true });
    } catch (requestError) {
      toast.error(errorMessage(requestError));
    } finally {
      setDeleting(false);
    }
  };

  const handleSubjectSaved = (saved) => {
    reload();
    // Follow the subject to its level, so it doesn't seem to have disappeared.
    if (level) setLevel(saved.level);
    setSubjects((list) => [...list.filter((entry) => entry.id !== saved.id), saved]);
    if (!subjectForm.subject) navigate(`/admin/grades/subjects/${saved.id}`);
  };

  const inLevel = subjects?.filter((entry) => !level || entry.level === level) ?? [];
  const selectedSubject = subjects?.find((entry) => String(entry.id) === subjectId);
  if (subjects && (!subjectId || (level && selectedSubject && selectedSubject.level !== level))) {
    if (inLevel.length > 0) {
      return <Navigate to={`/admin/grades/subjects/${inLevel[0].id}`} replace />;
    }
    if (subjectId) return <Navigate to="/admin/grades" replace />;
  }

  // While another subject loads, don't show the previous one under the new selection.
  const current = subject && String(subject.id) === subjectId ? subject : null;

  const retakers = current?.retaker_ids.length ?? 0;

  const newSubjectButton = (className, label) => (
    <button type="button" className={className} onClick={() => setSubjectForm({ subject: null })}>
      {label}
    </button>
  );
  const addActivityButton = (
    <button
      type="button"
      className="btn btn-primary"
      onClick={() => setActivityForm({ activity: null })}
    >
      Add activity
    </button>
  );

  let content;
  if (subjectsError) {
    content = (
      <LoadError title="Couldn't load subjects" message={subjectsError} onRetry={reload} />
    );
  } else if (subjects === null) {
    content = <LoadingBlocks label="Loading subjects" />;
  } else if (!subjectId) {
    content = (
      <>
        <h1 ref={headingRef} tabIndex={-1} className="page-title mb-8">
          Grades
        </h1>
        <EmptyState
          title={level ? `No subjects in Level ${level} yet` : "No subjects yet"}
          action={newSubjectButton("btn btn-primary", "New subject")}
        >
          Create a subject, add its activities, then upload their grades from an Excel or CSV file.
        </EmptyState>
      </>
    );
  } else {
    content = (
      <div className="flex flex-col items-start gap-x-12 gap-y-8 lg:flex-row">
        <aside className="w-full shrink-0 bg-brand-50 p-5 lg:w-[270px]">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="text-xl font-semibold">Subjects</h2>
            {newSubjectButton("text-action whitespace-nowrap", "New subject")}
          </div>
          <nav aria-label="Subjects" className="flex flex-col gap-1">
            {LEVELS.map((group) => {
              const entries = inLevel.filter((entry) => entry.level === group);
              if (entries.length === 0) return null;
              return (
                <Fragment key={group}>
                  {level ? null : (
                    <h3 className="mt-3 px-3.5 text-[15px] font-medium text-slate-500 first:mt-0">
                      Level {group}
                    </h3>
                  )}
                  {entries.map((entry) => {
                    const selected = String(entry.id) === subjectId;
                    return (
                      <Link
                        key={entry.id}
                        to={`/admin/grades/subjects/${entry.id}`}
                        aria-current={selected ? "page" : undefined}
                        className={`wrap-anywhere flex min-h-[52px] items-center rounded-[10px] px-3.5 py-2.5 font-medium leading-snug focus:outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-navy-900 ${
                          selected ? "bg-brand-600 text-white" : "hover:bg-brand-100"
                        }`}
                      >
                        {entry.subject_name}
                      </Link>
                    );
                  })}
                </Fragment>
              );
            })}
          </nav>
        </aside>

        <section className="w-full min-w-0 flex-1">
          {subjectError ? (
            subjectError.status === 404 ? (
              <EmptyState title="Subject not found">
                It may have been deleted. Choose another one from the list.
              </EmptyState>
            ) : (
              <LoadError
                title="Couldn't load this subject"
                message={errorMessage(subjectError)}
                onRetry={reload}
              />
            )
          ) : !current ? (
            <LoadingBlocks label="Loading activities" />
          ) : (
            <>
              <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
                <div className="min-w-0">
                  <h1
                    ref={headingRef}
                    tabIndex={-1}
                    className="page-title wrap-anywhere !text-[1.75rem] sm:!text-[2.2rem]"
                  >
                    {current.subject_name}
                  </h1>
                  <div className="-ml-2.5 mt-1 flex flex-wrap gap-1">
                    <button
                      type="button"
                      className="text-action"
                      onClick={() => setSubjectForm({ subject: current })}
                    >
                      Edit subject
                    </button>
                    <button
                      type="button"
                      className="text-action text-action-danger"
                      onClick={() => setDeleteTarget({ kind: "subject", item: current })}
                    >
                      Delete subject
                    </button>
                  </div>
                </div>
                {current.activities.length > 0 ? addActivityButton : null}
              </div>

              <div className="mb-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-xl border-2 border-brand-200 px-4 py-3">
                <p>
                  <span className="font-medium">
                    Everyone in Level {current.level} takes this,{" "}
                    {pluralize(current.students_count, "student")}
                  </span>
                  <span className="block text-slate-500">
                    {retakers > 0
                      ? `Plus ${pluralize(retakers, "student")} from another level retaking it`
                      : "Nobody from another level is retaking it"}
                  </span>
                </p>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm !font-medium"
                  onClick={() => setRetakersOpen(true)}
                >
                  {retakers > 0 ? "Change who retakes it" : "Add someone retaking it"}
                </button>
              </div>

              {current.activities.length === 0 ? (
                <EmptyState title="No activities in this subject" action={addActivityButton}>
                  Add the first one, then upload its grades from an Excel or CSV file.
                </EmptyState>
              ) : (
                <>
                  <ActivitiesTable
                    subject={current}
                    onEdit={(activity) => setActivityForm({ activity })}
                    onDelete={(item) => setDeleteTarget({ kind: "activity", item })}
                  />
                  <p className="mt-5 max-w-[64ch] text-slate-500">
                    Use one file per activity. Uploading again updates grades and keeps anyone who
                    isn&apos;t in the new file.
                  </p>
                </>
              )}
            </>
          )}
        </section>
      </div>
    );
  }

  return (
    <>
      {content}

      {subjectForm ? (
        <SubjectFormModal
          subject={subjectForm.subject}
          level={level}
          onClose={() => setSubjectForm(null)}
          onSaved={handleSubjectSaved}
        />
      ) : null}

      {retakersOpen && current ? (
        <RetakersModal
          subject={current}
          onClose={() => setRetakersOpen(false)}
          onChanged={reload}
        />
      ) : null}

      {activityForm && current ? (
        <ActivityFormModal
          subjectId={current.id}
          activity={activityForm.activity}
          onClose={() => setActivityForm(null)}
          onSaved={reload}
        />
      ) : null}

      {deleteTarget ? (
        <ConfirmDialog
          open
          onClose={() => !deleting && setDeleteTarget(null)}
          onConfirm={handleDelete}
          loading={deleting}
          title={deleteTarget.kind === "subject" ? "Delete subject?" : "Delete activity?"}
          confirmLabel={deleteTarget.kind === "subject" ? "Delete subject" : "Delete activity"}
        >
          {deleteTarget.kind === "subject" ? (
            <p>
              This permanently deletes{" "}
              <strong className="font-semibold text-navy-900">
                {deleteTarget.item.subject_name}
              </strong>
              , its {pluralize(deleteTarget.item.activities.length, "activity", "activities")}, and
              every grade in it, including those of students who are now in another level.
            </p>
          ) : (
            <p>
              This permanently deletes{" "}
              <strong className="font-semibold text-navy-900">
                {deleteTarget.item.activity_name}
              </strong>{" "}
              and {pluralize(deleteTarget.item.grades_count, "published grade")}
              {deleteTarget.item.past_grades_count > 0
                ? `, plus ${pluralize(deleteTarget.item.past_grades_count, "grade")} of students who are now in another level`
                : ""}
              .
            </p>
          )}
          <p className="mt-2">This cannot be undone.</p>
        </ConfirmDialog>
      ) : null}
    </>
  );
}
