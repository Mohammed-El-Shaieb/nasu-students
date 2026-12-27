import { useState } from "react";
import Modal from "../Modal.jsx";
import { Alert, Spinner } from "../FormControls.jsx";
import { downloadFile } from "../../lib/api.js";
import { errorMessage, pluralize } from "../../lib/format.js";

const ORDERS = [
  { value: "marks", label: "Highest total first" },
  { value: "id", label: "Student ID" },
];

const FORMATS = [
  { value: "csv", label: "CSV, for Excel" },
  { value: "json", label: "JSON" },
];

function Choices({ legend, name, options, value, onChange, disabled }) {
  return (
    <fieldset disabled={disabled}>
      <legend className="field-label">{legend}</legend>
      <div className="grid gap-2.5 sm:grid-cols-2">
        {options.map((option) => (
          <label
            key={option.value}
            className="flex min-h-[52px] cursor-pointer items-center gap-3 rounded-[10px] border-2 border-brand-400 px-4 has-checked:border-brand-600 has-checked:bg-brand-50"
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="size-5 accent-brand-600"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * Downloads everything but passwords, for the students in `studentIds`, for everyone in `level`,
 * or for everyone.
 */
export default function ExportDataModal({ studentIds = [], level = null, onClose }) {
  const [order, setOrder] = useState("marks");
  const [format, setFormat] = useState("csv");
  const [error, setError] = useState("");
  const [downloading, setDownloading] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setDownloading(true);
    setError("");
    try {
      const params = new URLSearchParams({ format, order });
      if (studentIds.length === 0 && level) params.set("level", level);
      studentIds.forEach((id) => params.append("student", id));
      await downloadFile(`/admin/export?${params}`);
      onClose();
    } catch (requestError) {
      setError(errorMessage(requestError));
      setDownloading(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      disableClose={downloading}
      title={
        studentIds.length > 0 ? `Export ${pluralize(studentIds.length, "student")}` : level ? `Export Level ${level}` : "Export all data"
      }
      description={
        studentIds.length > 0
          ? "One file with the chosen students' names, IDs, levels, marks, totals and account status."
          : level
            ? `One file with every Level ${level} student's name, ID, marks, total and account status. Only this year's subjects are in it.`
            : "One file with every student's name, ID, level, marks, total and account status. To export only some students, tick them in the list first."
      }
      footer={
        <>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onClose}
            disabled={downloading}
          >
            Cancel
          </button>
          <button
            type="submit"
            form="export-form"
            className="btn btn-primary"
            disabled={downloading}
          >
            {downloading ? <Spinner size={15} /> : null}
            {downloading ? "Downloading..." : "Download"}
          </button>
        </>
      }
    >
      <form id="export-form" className="space-y-5" onSubmit={handleSubmit}>
        {error ? <Alert tone="error">{error}</Alert> : null}
        <Choices
          legend="Order by"
          name="order"
          options={ORDERS}
          value={order}
          onChange={setOrder}
          disabled={downloading}
        />
        <Choices
          legend="File type"
          name="format"
          options={FORMATS}
          value={format}
          onChange={setFormat}
          disabled={downloading}
        />
      </form>
    </Modal>
  );
}
