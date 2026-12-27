import { useState } from "react";
import { Copy, Download, Ticket } from "lucide-react";
import Modal from "../Modal.jsx";
import { Alert, Spinner } from "../FormControls.jsx";
import { useToast } from "../../context/ToastContext.jsx";
import { api } from "../../lib/api.js";
import { errorMessage, formatDate, pluralize } from "../../lib/format.js";

function csvCell(value) {
  const text = String(value);
  // A leading =, +, -, or @ would run as a formula in Excel.
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

function downloadCsv(codes) {
  const rows = [
    ["Student ID", "Full Name", "Registration Code", "Expires"],
    ...codes.map((row) => [row.student_id, row.full_name, row.code, formatDate(row.expires_at)]),
  ];
  // The byte order mark makes Excel read Arabic names correctly.
  const text = `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "registration-codes.csv";
  link.click();
  URL.revokeObjectURL(url);
}

/** Issues one-time registration codes: for one student, or for the class when `student` is null. */
export default function RegistrationCodesModal({ student, onClose, onIssued }) {
  const toast = useToast();
  const [replaceActive, setReplaceActive] = useState(false);
  const [result, setResult] = useState(null); // { codes, skipped_active }
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const codes = result?.codes ?? [];

  const handleCreate = async () => {
    setBusy(true);
    setError("");
    try {
      if (student) {
        const code = await api(`/admin/students/${student.id}/registration-code`, {
          method: "POST",
        });
        setResult({ codes: [code], skipped_active: 0 });
      } else {
        setResult(
          await api("/admin/students/registration-codes", {
            method: "POST",
            body: { replace_active: replaceActive },
          })
        );
      }
      onIssued();
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setBusy(false);
    }
  };

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(codes[0].code);
      toast.success("Registration code copied.");
    } catch {
      toast.error("Couldn't copy. Select the code and copy it manually.");
    }
  };

  const createLabel = student ? "Create code" : "Create codes";

  return (
    <Modal
      open
      onClose={onClose}
      disableClose={busy}
      size={student ? "sm:max-w-md" : "sm:max-w-2xl"}
      title={student ? "Registration code" : "Registration codes"}
      description={
        student
          ? `${student.full_name} (${student.student_id})`
          : "One-time codes for students who haven't registered yet."
      }
      footer={
        result ? (
          <>
            {!student && codes.length > 0 ? (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => downloadCsv(codes)}
              >
                <Download size={15} />
                Download CSV
              </button>
            ) : null}
            <button type="button" className="btn btn-primary" onClick={onClose}>
              Done
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={busy}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" onClick={handleCreate} disabled={busy}>
              {busy ? <Spinner size={15} /> : <Ticket size={15} />}
              {busy ? "Creating..." : createLabel}
            </button>
          </>
        )
      }
    >
      {error ? (
        <Alert className="mb-4" tone="error">
          {error}
        </Alert>
      ) : null}

      {!result ? (
        <div className="space-y-4 text-sm leading-relaxed text-slate-600">
          <p>
            {student
              ? "The student needs this code, together with their Student ID, to create an account. It works once."
              : "Each student needs their own code, together with their Student ID, to create an account. A code works once. Give each student only their own."}
          </p>
          {student?.registration_code_status === "active" ? (
            <Alert tone="warning">
              This student already has a code. Creating a new one stops the old one from working.
            </Alert>
          ) : null}
          {!student ? (
            <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 px-3.5 py-3">
              <input
                type="checkbox"
                checked={replaceActive}
                onChange={(event) => setReplaceActive(event.target.checked)}
                disabled={busy}
                className="mt-0.5 h-4 w-4 shrink-0 accent-brand-600"
              />
              <span>
                <span className="block font-medium text-navy-900">
                  Replace codes that still work
                </span>
                Use this if you lost the list. Codes you already gave out will stop working.
              </span>
            </label>
          ) : null}
        </div>
      ) : codes.length === 0 ? (
        <Alert tone="info">
          {result.skipped_active > 0
            ? "No new codes were created. Every unregistered student already has a working code."
            : "No codes were created. Every student on the list is already registered."}
        </Alert>
      ) : (
        <div className="space-y-4">
          <Alert tone="warning">
            {student
              ? "Give this code to the student now. It can't be shown again after you close this window."
              : "Download or copy these codes now. They can't be shown again after you close this window."}
          </Alert>
          {student ? (
            <div className="flex items-center gap-2">
              <code className="min-w-0 flex-1 select-all rounded-xl bg-slate-50 px-3.5 py-2.5 font-mono text-[15px] text-navy-900">
                {codes[0].code}
              </code>
              <button type="button" className="btn btn-secondary" onClick={copyCode}>
                <Copy size={15} />
                Copy
              </button>
            </div>
          ) : (
            <div className="scrollbar-thin max-h-72 overflow-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-sm">
                <thead className="table-head sticky top-0 bg-slate-50">
                  <tr>
                    <th scope="col" className="px-3 py-2.5">Student</th>
                    <th scope="col" className="px-3 py-2.5">Code</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {codes.map((row) => (
                    <tr key={row.id}>
                      <td className="px-3 py-2.5">
                        <span className="block font-medium text-navy-900">{row.full_name}</span>
                        <span className="font-mono text-xs text-slate-500">{row.student_id}</span>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[13px] text-navy-900">
                        {row.code}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="text-sm text-slate-500">
            {student ? "Expires" : `${pluralize(codes.length, "code")}, expiring`}{" "}
            {formatDate(codes[0].expires_at)}.
            {result.skipped_active > 0
              ? ` ${pluralize(result.skipped_active, "student")} kept the code they already have.`
              : ""}
          </p>
        </div>
      )}
    </Modal>
  );
}
