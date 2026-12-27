export default function EmptyState({ title, children, action }) {
  return (
    <div className="flex flex-col items-start gap-2 bg-brand-50 p-7">
      <h2 className="text-[21px] font-semibold leading-snug">{title}</h2>
      <p className="max-w-[52ch]">{children}</p>
      {action ? <div className="mt-2 flex flex-wrap gap-2.5">{action}</div> : null}
    </div>
  );
}
