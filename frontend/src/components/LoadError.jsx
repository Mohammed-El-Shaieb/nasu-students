/** Shown in place of content that failed to load. */
export default function LoadError({ title, message, onRetry }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-2 bg-alert p-7">
      <h2 className="text-[21px] font-semibold leading-snug">{title}</h2>
      <p>{message}</p>
      {onRetry ? (
        <button type="button" className="btn btn-secondary mt-2" onClick={onRetry}>
          Try again
        </button>
      ) : null}
    </div>
  );
}
