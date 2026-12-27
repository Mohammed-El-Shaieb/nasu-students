import { useRef, useState } from "react";
import { FileSpreadsheet, LoaderCircle, Upload } from "lucide-react";

export default function FileDropzone({ accept, onFile, busy = false, helperText, disabled = false }) {
  const inputRef = useRef(null);
  const [dragging, setDragging] = useState(false);

  const pick = (fileList) => {
    const file = fileList && fileList[0];
    if (file && !busy && !disabled) onFile(file);
  };

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        if (!busy && !disabled) setDragging(true);
      }}
      onDragLeave={(event) => {
        event.preventDefault();
        setDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        pick(event.dataTransfer.files);
      }}
      className={`rounded-2xl border-2 border-dashed px-5 py-7 text-center transition sm:px-8 sm:py-9 ${
        dragging
          ? "border-brand-400 bg-brand-50"
          : "border-slate-200 bg-slate-50/70 hover:border-brand-300 hover:bg-brand-50/40"
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="sr-only"
        onChange={(event) => {
          pick(event.target.files);
          event.target.value = "";
        }}
        disabled={busy || disabled}
        tabIndex={-1}
        aria-label="Spreadsheet file"
      />
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-white text-brand-600 shadow-sm ring-1 ring-slate-200">
        {busy ? (
          <LoaderCircle size={22} className="animate-spin" />
        ) : (
          <FileSpreadsheet size={22} />
        )}
      </div>
      <p className="mt-4 text-sm font-semibold text-navy-900">
        {busy ? "Reading your file..." : "Drag and drop your spreadsheet here"}
      </p>
      <p className="mt-1 text-xs text-slate-500">or</p>
      <button
        type="button"
        className="btn btn-secondary btn-sm mt-3"
        onClick={() => inputRef.current?.click()}
        disabled={busy || disabled}
      >
        <Upload size={14} />
        Choose file
      </button>
      {helperText ? <p className="mt-3 text-xs text-slate-500">{helperText}</p> : null}
    </div>
  );
}
