import { useEffect, useState } from "react";
import EmptyState from "../../components/EmptyState.jsx";
import LoadError from "../../components/LoadError.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { api } from "../../lib/api.js";
import { errorMessage, formatNumber } from "../../lib/format.js";

// Grades appear in reading order, but nobody waits longer than this to see the last one.
const MAX_DELAY = 500;

function StudentId({ value }) {
  if (!/^\d{1,12}$/.test(value)) return <p className="text-lg">Student ID {value}</p>;
  return (
    <p className="flex flex-wrap gap-1.5">
      <span className="sr-only">Student ID {value}</span>
      {[...value].map((digit, index) => (
        <span
          key={index}
          aria-hidden="true"
          style={{ animationDelay: `${index * 45}ms` }}
          className="flex animate-mark h-[30px] w-[30px] items-center justify-center rounded-full bg-brand-600 text-[15px] font-medium text-white"
        >
          {digit}
        </span>
      ))}
    </p>
  );
}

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

function SubjectGrades({ subject, order }) {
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

export default function StudentDashboardPage() {
  const { user } = useAuth();
  const [subjects, setSubjects] = useState(null);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    api("/student/grades")
      .then((data) => {
        if (active) setSubjects(data);
      })
      .catch((requestError) => {
        if (active) setError(errorMessage(requestError));
      });
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const retry = () => {
    setError("");
    setReloadKey((key) => key + 1);
  };

  return (
    <>
      <div className="bg-brand-50">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-4 px-4 py-8 sm:px-10 sm:py-14">
          <h1 className="page-title wrap-anywhere">{user.full_name}</h1>
          <StudentId value={user.student_id} />
        </div>
      </div>
      <main className="mx-auto max-w-[1200px] px-4 pb-16 pt-10 sm:px-10">
        {error ? (
          <LoadError title="Couldn't load your grades" message={error} onRetry={retry} />
        ) : subjects === null ? (
          <div role="status" aria-label="Loading your grades" className="space-y-8">
            {[0, 1, 2].map((row) => (
              <div key={row} className="skeleton h-32" />
            ))}
          </div>
        ) : subjects.length === 0 ? (
          <EmptyState title="No subjects yet">
            Subjects appear here once your administrator adds them.
          </EmptyState>
        ) : (
          subjects.map((subject, index) => (
            <SubjectGrades key={subject.id} subject={subject} order={index} />
          ))
        )}
      </main>
    </>
  );
}
