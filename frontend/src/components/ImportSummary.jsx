const TONES = {
  emerald: "border-emerald-100 bg-emerald-50/80 text-emerald-700",
  brand: "border-brand-100 bg-brand-50/80 text-brand-700",
  slate: "border-slate-200 bg-slate-50 text-slate-700",
  red: "border-red-100 bg-red-50/80 text-red-700",
  amber: "border-amber-100 bg-amber-50/80 text-amber-800",
};

export function SummaryTile({ label, value, tone = "slate" }) {
  return (
    <div className={`rounded-xl border px-3.5 py-3 ${TONES[tone] || TONES.slate}`}>
      <p className="font-display text-2xl font-bold leading-none tabular-nums">{value}</p>
      <p className="mt-1.5 text-xs font-semibold opacity-80">{label}</p>
    </div>
  );
}

export function SummaryRow({ children }) {
  return <div className="grid grid-cols-3 gap-2.5 sm:gap-3">{children}</div>;
}

export function FileChip({ file, onReplace, disabled = false }) {
  const sizeKb = file.size / 1024;
  const sizeLabel = sizeKb >= 1024 ? `${(sizeKb / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(sizeKb))} KB`;
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-3">
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-brand-600 shadow-sm ring-1 ring-slate-200">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-[18px] w-[18px]"
            aria-hidden="true"
          >
            <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
            <path d="M14 2v4a2 2 0 0 0 2 2h4" />
            <path d="M8 13h2" />
            <path d="M14 13h2" />
            <path d="M8 17h2" />
            <path d="M14 17h2" />
          </svg>
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-navy-900">{file.name}</p>
          <p className="text-xs text-slate-500">{sizeLabel}</p>
        </div>
      </div>
      {onReplace ? (
        <button
          type="button"
          onClick={onReplace}
          disabled={disabled}
          className="btn btn-ghost btn-sm shrink-0"
        >
          Choose another
        </button>
      ) : null}
    </div>
  );
}
