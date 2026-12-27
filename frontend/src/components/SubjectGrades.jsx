import { formatNumber } from "../lib/format.js";

// Grades appear in reading order, but nobody waits longer than this to see the last one.
const MAX_DELAY = 500;

function GradeTile({ activity, delay }) {
  const published = activity.grade !== null;
  return (
    <li
      style={{ animationDelay: `${delay}ms` }}
      className={`flex animate-fade-up min-h-[124px] flex-col justify-between gap-3 p-4 shadow-[0_0_0_1px_var(--color-brand-300)] ${
        published ? "bg-white" : "bg-slate-50"
      }`}
    >
      <span className="wrap-anywhere font-medium">{activity.activity_name}</span>
      {published ? (
        <span className="flex flex-wrap items-baseline gap-x-1.5">
          <span className="text-[40px] font-semibold leading-[1.1] tracking-[-0.02em]">
            {formatNumber(activity.grade)}
          </span>
          <span className="text-[17px] text-slate-500">/ {formatNumber(activity.max_grade)}</span>
        </span>
      ) : (
        <span className="text-[15px] leading-snug text-slate-500">
          Not published
          <br />
          Out of {formatNumber(activity.max_grade)}
        </span>
      )}
    </li>
  );
}

export default function SubjectGrades({ subject, order }) {
  const { activities } = subject;
  const published = activities.filter((activity) => activity.grade !== null).length;
  return (
    <section className="flex flex-col gap-x-10 gap-y-4 border-t-2 border-brand-600 py-8 md:flex-row">
      <div className="md:w-[30%] md:shrink-0">
        <h2 className="wrap-anywhere text-[22px] font-semibold leading-snug">
          {subject.subject_name}
        </h2>
        <p className="mt-1.5 text-slate-500">
          {activities.length === 0
            ? "No graded activities yet"
            : `${published} of ${activities.length} grades published`}
        </p>
        {subject.retaking ? (
          <p className="chip chip-attention mt-2">Retaking from Level {subject.level}</p>
        ) : null}
      </div>
      {activities.length > 0 ? (
        <ul className="grid min-w-0 flex-1 grid-cols-[repeat(auto-fill,minmax(145px,1fr))] content-start gap-px p-px">
          {activities.map((activity, index) => (
            <GradeTile
              key={activity.id}
              activity={activity}
              delay={Math.min(order * 90 + index * 45, MAX_DELAY)}
            />
          ))}
        </ul>
      ) : null}
    </section>
  );
}
