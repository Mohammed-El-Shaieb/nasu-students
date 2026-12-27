import { useState } from "react";
import { CheckCircle2, Info, Upload } from "lucide-react";
import Modal from "../Modal.jsx";
import FileDropzone from "../FileDropzone.jsx";
import { Alert, Spinner } from "../FormControls.jsx";
import { FileChip, SummaryRow, SummaryTile } from "../ImportSummary.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { api } from "../../lib/api.js";
import { errorMessage, formatNumber, pluralize } from "../../lib/format.js";

const STATUS_STYLES = {
  add: { label: "New", className: "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/10" },
  update: { label: "Update", className: "bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-600/10" },
  invalid: { label: "Invalid", className: "bg-red-50 text-red-700 ring-1 ring-inset ring-red-600/10" },
};

function StatusBadge({ status }) {
  const style = STATUS_STYLES[status] || STATUS_STYLES.invalid;
  return (
    <span className={`badge whitespace-nowrap ${style.className}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
      {style.label}
    </span>
  );
}

function rowDetails(row) {
  if (row.status === "invalid") return row.reason || "Invalid row";
  if (row.status === "update") {
    if (row.existing_grade !== null && row.existing_grade !== undefined) {
      return `Currently ${formatNumber(row.existing_grade)} — will be replaced`;
    }
    return "Existing grade will be updated";
  }
  return "Ready to import";
}

export default function ImportGradesModal({ activity, onClose, onDone }) {
  const toast = useToast();
  const [step, setStep] = useState("select"); // select | preview | done
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const reset = () => {
    if (busy) return;
    setStep("select");
    setFile(null);
    setPreview(null);
    setResult(null);
    setError("");
  };

  const handleFile = async (selected) => {
    setError("");
    setPreview(null);
    setResult(null);
    setBusy(true);
    const formData = new FormData();
    formData.append("file", selected);
    try {
      const data = await api(`/admin/activities/${activity.id}/grades/preview`, {
        method: "POST",
        formData,
      });
      setFile(selected);
      setPreview(data);
      setStep("preview");
    } catch (requestError) {
      setFile(null);
      setError(errorMessage(requestError));
      setStep("select");
    } finally {
      setBusy(false);
    }
  };

  const handleCommit = async () => {
    if (!file || !preview) return;
    setBusy(true);
    setError("");
    const formData = new FormData();
    formData.append("file", file);
    try {
      const data = await api(`/admin/activities/${activity.id}/grades/commit`, {
        method: "POST",
        formData,
      });
      setResult(data);
      setStep("done");
      const parts = [`${data.added} added`, `${data.updated} updated`];
      if (data.skipped > 0) parts.push(`${data.skipped} skipped`);
      toast.success(`Grades saved: ${parts.join(", ")}.`);
      onDone?.();
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  const validCount = preview ? preview.summary.add + preview.summary.update : 0;
  const maxGrade = preview?.max_grade ?? activity.max_grade;

  const footer =
    step === "done" ? (
      <button type="button" className="btn btn-primary" onClick={onClose}>
        Done
      </button>
    ) : (
      <>
        <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy}>
          Cancel
        </button>
        {step === "preview" && preview ? (
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleCommit}
            disabled={busy || validCount === 0}
          >
            {busy ? <Spinner size={15} /> : <Upload size={15} />}
            {busy
              ? "Saving..."
              : validCount === 0
                ? "No valid grades to save"
                : `Import ${pluralize(validCount, "grade")}`}
          </button>
        ) : null}
      </>
    );

  return (
    <Modal
      open
      onClose={onClose}
      disableClose={busy}
      size="sm:max-w-3xl"
      title={step === "done" ? "Grade upload complete" : "Upload grades"}
      description={
        step === "done"
          ? undefined
          : `${activity.activity_name} · Maximum grade ${formatNumber(activity.max_grade)}`
      }
      footer={footer}
    >
      {step === "select" ? (
        <div>
          <FileDropzone
            accept=".xlsx,.xls,.csv"
            onFile={handleFile}
            busy={busy}
            helperText="Excel (.xlsx, .xls) or CSV · up to 5 MB"
          />

          {error ? (
            <Alert className="mt-4" tone="error">
              {error}
            </Alert>
          ) : null}

          <div className="mt-5 rounded-xl border border-slate-200/80 bg-slate-50/70 px-4 py-3.5">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <Info size={13} />
              Expected columns
            </p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              {["Student ID", "Full Name (optional)", "Grade"].map((column) => (
                <code
                  key={column}
                  className="rounded-md bg-white px-2 py-1 font-mono text-[11px] font-medium text-navy-900 ring-1 ring-slate-200"
                >
                  {column}
                </code>
              ))}
            </div>
            <ul className="mt-3 space-y-1 text-xs leading-relaxed text-slate-500">
              <li>Students are matched by Student ID only.</li>
              <li>
                Grades must be numbers between 0 and {formatNumber(activity.max_grade)}.
              </li>
              <li>
                Existing grades are updated without duplicates. Students missing from the file keep
                their current grade.
              </li>
              <li>You will preview every row, including invalid ones, before saving.</li>
            </ul>
          </div>
        </div>
      ) : null}

      {step === "preview" && preview && file ? (
        <div>
          {error ? (
            <Alert className="mb-4" tone="error">
              {error}
            </Alert>
          ) : null}

          <FileChip file={file} onReplace={reset} disabled={busy} />

          <div className="mt-4">
            <SummaryRow>
              <SummaryTile label="New grades" value={preview.summary.add} tone="emerald" />
              <SummaryTile label="Updates" value={preview.summary.update} tone="brand" />
              <SummaryTile label="Skipped (invalid)" value={preview.summary.invalid} tone="red" />
            </SummaryRow>
          </div>

          <div className="mt-5 flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-navy-900">Preview</h3>
            <span className="text-xs text-slate-500">
              {pluralize(preview.summary.total, "row")} in file
            </span>
          </div>

          <div className="mt-2 overflow-hidden rounded-xl border border-slate-200">
            <div
              className="scrollbar-thin max-h-72 overflow-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-600"
              tabIndex={0}
              role="region"
              aria-label="Row preview"
            >
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="table-head sticky top-0 z-10 bg-slate-50">
                  <tr>
                    <th scope="col" className="w-14 px-3 py-2.5">Row</th>
                    <th scope="col" className="px-3 py-2.5">Student ID</th>
                    <th scope="col" className="px-3 py-2.5">Student Name</th>
                    <th scope="col" className="px-3 py-2.5">Grade</th>
                    <th scope="col" className="px-3 py-2.5">Status</th>
                    <th scope="col" className="px-3 py-2.5">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {preview.rows.map((row) => (
                    <tr
                      key={row.row_number}
                      className={row.status === "invalid" ? "bg-red-50/30" : undefined}
                    >
                      <td className="px-3 py-2.5 align-top text-xs tabular-nums text-slate-500">
                        {row.row_number}
                      </td>
                      <td className="px-3 py-2.5 align-top font-mono text-xs font-medium text-navy-900">
                        {row.student_id || (
                          <span className="font-sans italic text-slate-500">Missing</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 align-top text-slate-700">
                        {row.full_name || (
                          <span className="italic text-slate-500">Unknown student</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 align-top tabular-nums">
                        <span
                          className={`font-semibold ${
                            row.status === "invalid" ? "text-slate-500" : "text-navy-900"
                          }`}
                        >
                          {row.grade || "—"}
                        </span>
                        <span className="text-slate-500"> / {formatNumber(maxGrade)}</span>
                      </td>
                      <td className="px-3 py-2.5 align-top">
                        <StatusBadge status={row.status} />
                      </td>
                      <td
                        className={`px-3 py-2.5 align-top text-xs leading-relaxed ${
                          row.status === "invalid"
                            ? "font-medium text-red-600"
                            : row.status === "update"
                              ? "text-brand-700"
                              : "text-slate-500"
                        }`}
                      >
                        {rowDetails(row)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}

      {step === "done" && result ? (
        <div className="py-2 text-center">
          <span
            className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full ${
              result.added + result.updated > 0
                ? "bg-emerald-50 text-emerald-600"
                : "bg-slate-100 text-slate-500"
            }`}
          >
            {result.added + result.updated > 0 ? (
              <CheckCircle2 size={28} />
            ) : (
              <Info size={28} />
            )}
          </span>
          <h3 className="mt-4 font-display text-xl font-bold tracking-tight text-navy-900">
            {result.added + result.updated > 0
              ? "Grades are published"
              : "No grades were saved"}
          </h3>
          <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-slate-500">
            {result.added + result.updated > 0
              ? "Updated grades replace previous values. Grades for students not listed in this file were left unchanged."
              : "Every row in this file was invalid, so nothing was changed."}
          </p>

          <div className="mt-6 text-left">
            <SummaryRow>
              <SummaryTile label="Added" value={result.added} tone="emerald" />
              <SummaryTile label="Updated" value={result.updated} tone="brand" />
              <SummaryTile label="Skipped (invalid)" value={result.skipped} tone="red" />
            </SummaryRow>
          </div>

          {result.skipped > 0 ? (
            <p className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-left text-xs leading-relaxed text-slate-500">
              Skipped rows were not saved. Close this dialog and upload a corrected file if you
              want to include those students.
            </p>
          ) : null}
        </div>
      ) : null}
    </Modal>
  );
}
