import { useState } from "react";
import { CheckCircle2, Info, Upload } from "lucide-react";
import LevelPicker from "../LevelPicker.jsx";
import Modal from "../Modal.jsx";
import FileDropzone from "../FileDropzone.jsx";
import { Alert, Spinner } from "../FormControls.jsx";
import { FileChip, SummaryRow, SummaryTile } from "../ImportSummary.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { api } from "../../lib/api.js";
import { errorMessage, pluralize } from "../../lib/format.js";
import { levelName } from "../../lib/levels.js";

const STATUS_STYLES = {
  new: { label: "Will import", className: "chip-calm" },
  existing: { label: "Will skip", className: "bg-slate-50 text-slate-500" },
  invalid: { label: "Invalid", className: "chip-problem" },
};

function StatusBadge({ status }) {
  const style = STATUS_STYLES[status] || STATUS_STYLES.invalid;
  return (
    <span className={`chip whitespace-nowrap ${style.className}`}>
      {style.label}
    </span>
  );
}

export default function ImportStudentsModal({ level: workingLevel, onClose, onImported }) {
  const toast = useToast();
  const [step, setStep] = useState("select"); // select | preview | done
  const [level, setLevel] = useState(workingLevel);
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
    if (level) formData.append("level", level);
    try {
      const data = await api("/admin/students/import/preview", { method: "POST", formData });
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
    if (level) formData.append("level", level);
    try {
      const data = await api("/admin/students/import/commit", { method: "POST", formData });
      setResult(data);
      setStep("done");
      toast.success(
        data.imported > 0
          ? `Imported ${pluralize(data.imported, "student")}.`
          : "No new students were imported."
      );
      onImported?.();
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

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
            disabled={busy || preview.summary.new === 0}
          >
            {busy ? <Spinner size={15} /> : <Upload size={15} />}
            {busy
              ? "Importing..."
              : preview.summary.new === 0
                ? "Nothing new to import"
                : `Import ${pluralize(preview.summary.new, "student")}`}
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
      title={step === "done" ? "Import complete" : "Import students"}
      description={
        step === "done"
          ? undefined
          : "Upload an Excel or CSV file of students to authorize them to register."
      }
      footer={footer}
    >
      {step === "select" ? (
        <div>
          <div className="mb-5">
            <LevelPicker
              value={level}
              onChange={setLevel}
              optional
              hint={
                level
                  ? "Everyone in the file goes into this level."
                  : "No level chosen. Students choose their own when they register."
              }
              disabled={busy}
            />
          </div>
          <FileDropzone
            accept=".xlsx,.xls,.csv"
            onFile={handleFile}
            busy={busy}
            helperText="Excel (.xlsx, .xls) or CSV, up to 4 MB"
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
              <code className="rounded-md bg-white px-2 py-1 text-sm font-medium text-navy-900 ring-1 ring-slate-200">
                Student ID
              </code>
              <code className="rounded-md bg-white px-2 py-1 text-sm font-medium text-navy-900 ring-1 ring-slate-200">
                Full Name
              </code>
              <code className="rounded-md bg-white px-2 py-1 text-sm font-medium text-navy-900 ring-1 ring-slate-200">
                Level (optional)
              </code>
            </div>
            <ul className="mt-3 space-y-1 text-xs leading-relaxed text-slate-500">
              <li>Add a Level column with 1 to 4 if the file mixes levels.</li>
              <li>Existing Student IDs are skipped and never overwritten.</li>
              <li>Duplicate IDs within the file are reported as invalid.</li>
              <li>You will preview every row before anything is imported.</li>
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
              <SummaryTile label="New students" value={preview.summary.new} tone="emerald" />
              <SummaryTile label="Already on the list" value={preview.summary.existing} tone="slate" />
              <SummaryTile label="Invalid rows" value={preview.summary.invalid} tone="red" />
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
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead className="table-head sticky top-0 z-10 bg-slate-50">
                  <tr>
                    <th scope="col" className="w-14 px-3 py-2.5">Row</th>
                    <th scope="col" className="px-3 py-2.5">Student ID</th>
                    <th scope="col" className="px-3 py-2.5">Full Name</th>
                    <th scope="col" className="px-3 py-2.5">Level</th>
                    <th scope="col" className="px-3 py-2.5">Status</th>
                    <th scope="col" className="px-3 py-2.5">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {preview.rows.map((row) => (
                    <tr
                      key={row.row_number}
                      className={row.status === "invalid" ? "bg-alert/40" : undefined}
                    >
                      <td className="px-3 py-2.5 align-top text-xs tabular-nums text-slate-500">
                        {row.row_number}
                      </td>
                      <td className="px-3 py-2.5 align-top text-sm font-medium text-navy-900">
                        {row.student_id || <span className="font-sans italic text-slate-500">Missing</span>}
                      </td>
                      <td className="px-3 py-2.5 align-top text-slate-700">
                        {row.full_name || <span className="italic text-slate-500">Missing</span>}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 align-top text-slate-700">
                        {row.status === "new" ? levelName(row.level) : "—"}
                      </td>
                      <td className="px-3 py-2.5 align-top">
                        <StatusBadge status={row.status} />
                      </td>
                      <td
                        className={`px-3 py-2.5 align-top text-xs leading-relaxed ${
                          row.status === "invalid" ? "text-alert-ink" : "text-slate-500"
                        }`}
                      >
                        {row.reason || "Ready to import"}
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
              result.imported > 0 ? "bg-brand-50 text-brand-600" : "bg-slate-100 text-slate-500"
            }`}
          >
            {result.imported > 0 ? <CheckCircle2 size={28} /> : <Info size={28} />}
          </span>
          <h3 className="mt-4 font-display text-xl font-bold tracking-tight text-navy-900">
            {result.imported > 0
              ? `${pluralize(result.imported, "student")} imported`
              : "No new students imported"}
          </h3>
          <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-slate-500">
            {result.imported > 0
              ? "They can now create their accounts with their Student ID."
              : "Every valid Student ID in this file was already on the authorized list."}
          </p>

          <div className="mt-6 text-left">
            <SummaryRow>
              <SummaryTile label="Imported" value={result.imported} tone="emerald" />
              <SummaryTile label="Already on the list" value={result.skipped_existing} tone="slate" />
              <SummaryTile label="Invalid rows" value={result.invalid} tone="red" />
            </SummaryRow>
          </div>
        </div>
      ) : null}
    </Modal>
  );
}
