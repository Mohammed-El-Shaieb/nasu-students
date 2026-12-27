import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import EmptyState from "../../components/EmptyState.jsx";
import FileDropzone from "../../components/FileDropzone.jsx";
import LoadError from "../../components/LoadError.jsx";
import { Alert } from "../../components/FormControls.jsx";
import { api } from "../../lib/api.js";
import { errorMessage, formatNumber, pluralize } from "../../lib/format.js";

const FILTERS = [
  { key: "all", label: "All rows" },
  { key: "add", label: "New grades" },
  { key: "update", label: "Changed grades" },
  { key: "invalid", label: "Skipped" },
];

const CHIPS = { add: "chip-calm", update: "chip-attention", invalid: "chip-problem" };

// Rows that need a decision come first.
const ORDER = { invalid: 0, update: 1, add: 2 };

function outcome(row) {
  if (row.status === "invalid") return `Skipped: ${row.reason || "this row isn't valid"}`;
  if (row.status === "update") {
    return row.existing_grade !== null && row.existing_grade !== undefined
      ? `Changes from ${formatNumber(row.existing_grade)} to ${formatNumber(row.grade)}`
      : "Replaces the current grade";
  }
  return "New grade";
}

function PreviewTable({ rows, onAdd, disabled }) {
  return (
    <div className="scrollbar-thin overflow-x-auto">
      <table className="data-table">
        <thead>
          <tr>
            <th scope="col" className="hidden md:table-cell">
              Row
            </th>
            <th scope="col">Student</th>
            <th scope="col">Grade</th>
            <th scope="col">What happens</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.row_number}>
              <td className="hidden !text-slate-500 md:table-cell">{row.row_number}</td>
              <th scope="row">
                <span className="wrap-anywhere block font-medium">
                  {row.full_name || "Unknown student"}
                </span>
                <span className="wrap-anywhere text-[15px] text-slate-500">
                  {row.student_id || "No Student ID"}
                  {row.retaking_level ? `, Level ${row.retaking_level}, retaking` : ""}
                </span>
              </th>
              <td className="text-[19px] !font-semibold">{row.grade || "—"}</td>
              <td>
                <span className={`chip ${CHIPS[row.status] || CHIPS.invalid}`}>{outcome(row)}</span>
                {row.add_student ? (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm my-1 ml-2 whitespace-nowrap !font-medium max-md:ml-0"
                    onClick={() => onAdd(row)}
                    disabled={disabled}
                    aria-label={`Add ${row.full_name} to this subject`}
                  >
                    Add to this subject
                  </button>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function AdminUploadGradesPage() {
  const { subjectId, activityId } = useParams();

  const [subject, setSubject] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);
  const [filter, setFilter] = useState("all");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoadError(null);
    api(`/admin/subjects/${subjectId}`)
      .then((data) => {
        if (active) setSubject(data);
      })
      .catch((requestError) => {
        if (active) setLoadError(requestError);
      });
    return () => {
      active = false;
    };
  }, [subjectId, reloadKey]);

  const activity = subject?.activities.find((item) => String(item.id) === activityId);
  const subjectUrl = `/admin/grades/subjects/${subjectId}`;

  const send = async (step, selected) => {
    const formData = new FormData();
    formData.append("file", selected);
    return api(`/admin/activities/${activityId}/grades/${step}`, { method: "POST", formData });
  };

  const chooseFile = async (selected) => {
    setBusy(true);
    setError("");
    try {
      setPreview(await send("preview", selected));
      setFile(selected);
      setFilter("all");
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  const addToSubject = async (row) => {
    setBusy(true);
    setError("");
    try {
      await api(`/admin/subjects/${subjectId}/retakers/${row.add_student}`, { method: "PUT" });
      setPreview(await send("preview", file));
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  const startOver = () => {
    setFile(null);
    setPreview(null);
    setResult(null);
    setError("");
  };

  const publish = async () => {
    setBusy(true);
    setError("");
    try {
      setResult(await send("commit", file));
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  if (loadError && loadError.status !== 404) {
    return (
      <LoadError
        title="Couldn't load this activity"
        message={errorMessage(loadError)}
        onRetry={() => setReloadKey((key) => key + 1)}
      />
    );
  }
  if (loadError || (subject && !activity)) {
    return (
      <EmptyState
        title="Activity not found"
        action={
          <Link to="/admin/grades" className="btn btn-primary">
            Back to grades
          </Link>
        }
      >
        It may have been deleted.
      </EmptyState>
    );
  }
  if (!subject) {
    return (
      <div role="status" aria-label="Loading activity" className="space-y-4">
        <div className="skeleton h-12 max-w-md" />
        <div className="skeleton h-52" />
      </div>
    );
  }

  const maxGrade = formatNumber(activity.max_grade);

  if (result) {
    const saved = result.added + result.updated;
    return (
      <div className="bg-brand-50 p-6 sm:p-14">
        {saved > 0 ? (
          <span
            aria-hidden="true"
            className="mb-5 flex h-14 w-14 animate-mark items-center justify-center rounded-full bg-brand-600 text-white"
          >
            <svg viewBox="0 0 24 24" fill="none" className="h-8 w-8">
              <path
                d="M5 12.5l4.5 4.5L19 7.5"
                pathLength="1"
                strokeDasharray="1"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="animate-draw"
              />
            </svg>
          </span>
        ) : null}
        <h1 className="page-title" role="status">
          {saved > 0 ? `${pluralize(saved, "grade")} published` : "No grades were published"}
        </h1>
        <p className="mb-6 mt-3 max-w-[56ch]">
          {saved > 0
            ? `${result.added} new and ${result.updated} updated in ${activity.activity_name}.`
            : "Nothing was changed."}{" "}
          {result.skipped > 0
            ? `${pluralize(result.skipped, "skipped row")} not saved. Fix the file and upload it again to add ${
                result.skipped === 1 ? "it" : "them"
              }.`
            : ""}
        </p>
        <div className="flex flex-wrap gap-3">
          <Link to={subjectUrl} className="btn btn-primary">
            Back to the subject
          </Link>
          <button type="button" className="btn btn-secondary" onClick={startOver}>
            Upload another file
          </button>
        </div>
      </div>
    );
  }

  const backLink = (
    <Link to={subjectUrl} className="text-link">
      Back to {subject.subject_name}
    </Link>
  );

  if (!preview) {
    return (
      <div className="max-w-[760px]">
        {backLink}
        <h1 className="page-title mt-2">Upload grades</h1>
        <p className="mb-7 mt-2 text-slate-500">
          Level {subject.level}, {activity.activity_name}, out of {maxGrade}
        </p>
        <FileDropzone
          accept=".xlsx,.xls,.csv"
          onFile={chooseFile}
          busy={busy}
          helperText="Excel (.xlsx, .xls) or CSV, up to 4 MB"
        />
        {error ? (
          <Alert className="mt-4" tone="error">
            {error}
          </Alert>
        ) : null}
        <h2 className="mb-2 mt-8 text-xl font-semibold">What the file needs</h2>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            A <strong className="font-semibold">Student ID</strong> column and a{" "}
            <strong className="font-semibold">Grade</strong> column. A Full Name column is optional.
          </li>
          <li>Grades from 0 to {maxGrade}.</li>
          <li>
            Students in Level {subject.level}, or retaking this subject. Anyone from another level is
            skipped, and you see who before you publish.
          </li>
        </ul>
        <p className="mt-4 text-slate-500">
          You can check every row before anything is published.
        </p>
      </div>
    );
  }

  const { summary } = preview;
  const counts = { all: summary.total, ...summary };
  const validCount = summary.add + summary.update;
  const rows = preview.rows
    .filter((row) => filter === "all" || row.status === filter)
    .sort((a, b) => ORDER[a.status] - ORDER[b.status] || a.row_number - b.row_number);

  return (
    <div>
      {backLink}
      <h1 className="page-title mt-2">Check before you publish</h1>
      <p className="mt-2 flex flex-wrap items-center text-slate-500">
        <span className="wrap-anywhere">
          Level {subject.level}, {activity.activity_name}, out of {maxGrade}. From{" "}
          <strong className="font-medium text-navy-900">{file.name}</strong>
        </span>
        <button type="button" className="text-action" onClick={startOver} disabled={busy}>
          Choose another file
        </button>
      </p>

      <div
        role="group"
        aria-label="Show rows"
        className="mb-5 mt-7 grid grid-cols-2 gap-3 md:grid-cols-4"
      >
        {FILTERS.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            aria-pressed={filter === key}
            onClick={() => setFilter(key)}
            className={`rounded-xl border-2 px-[18px] py-3.5 text-left focus:outline-none focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-navy-900 ${
              filter === key
                ? "border-brand-600 bg-brand-600 text-white"
                : "border-brand-300 hover:border-brand-600"
            }`}
          >
            <span className="block text-[32px] font-semibold leading-tight">{counts[key]}</span>
            {label}
          </button>
        ))}
      </div>

      {rows.length > 0 ? (
        <PreviewTable rows={rows} onAdd={addToSubject} disabled={busy} />
      ) : (
        <p className="border-y border-slate-200 px-4 py-8 text-slate-500">No rows here.</p>
      )}

      {error ? (
        <Alert className="mt-5" tone="error">
          {error}
        </Alert>
      ) : null}

      <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
        <button
          type="button"
          className="btn btn-primary"
          onClick={publish}
          disabled={busy || validCount === 0}
        >
          {busy
            ? "Publishing..."
            : validCount === 0
              ? "Nothing to publish"
              : `Publish ${pluralize(validCount, "grade")}`}
        </button>
        <Link to={subjectUrl} className="btn btn-secondary">
          Cancel
        </Link>
        <span className="text-slate-500">
          {summary.invalid > 0 ? `${pluralize(summary.invalid, "row")} will be skipped. ` : ""}
          {validCount > 0 ? "Students see the grades right away." : ""}
        </span>
      </div>
    </div>
  );
}
