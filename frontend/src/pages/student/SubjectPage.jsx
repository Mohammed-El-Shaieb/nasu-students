import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  BookOpen,
  CircleAlert,
  ClipboardList,
  Info,
  RefreshCw,
} from "lucide-react";
import { api } from "../../lib/api.js";
import { errorMessage, formatNumber, pluralize } from "../../lib/format.js";

function SubjectSkeleton() {
  return (
    <div className="animate-pulse">
      <div className="skeleton h-4 w-28" />
      <div className="skeleton mt-6 h-9 w-2/3 max-w-md" />
      <div className="card mt-7 overflow-hidden">
        <div className="border-b border-slate-100 px-6 py-4">
          <div className="skeleton h-5 w-40" />
        </div>
        {[0, 1, 2, 3].map((row) => (
          <div
            key={row}
            className="flex items-center justify-between border-b border-slate-100 px-6 py-4 last:border-0"
          >
            <div className="skeleton h-4 w-36" />
            <div className="skeleton h-7 w-20 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function SubjectPage() {
  const { subjectId } = useParams();
  const [subject, setSubject] = useState(null);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setSubject(null);
    setError(null);
    api(`/student/subjects/${subjectId}`)
      .then((data) => {
        if (active) setSubject(data);
      })
      .catch((requestError) => {
        if (active) setError(requestError);
      });
    return () => {
      active = false;
    };
  }, [subjectId, reloadKey]);

  if (error) {
    const notFound = error.status === 404;
    return (
      <div className="flex animate-fade-up flex-col items-center px-4 py-16 text-center">
        <span
          className={`flex h-14 w-14 items-center justify-center rounded-2xl ${
            notFound ? "bg-slate-100 text-slate-500" : "bg-red-50 text-red-500"
          }`}
        >
          {notFound ? <BookOpen size={25} /> : <CircleAlert size={25} />}
        </span>
        <h1 className="mt-5 font-display text-2xl font-bold tracking-tight text-navy-900">
          {notFound ? "Subject not found" : "Couldn't load this subject"}
        </h1>
        <p className="mt-2 max-w-sm text-sm leading-relaxed text-slate-500">
          {notFound
            ? "This subject doesn't exist or may have been removed by your administrator."
            : errorMessage(error)}
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          {!notFound ? (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setReloadKey((key) => key + 1)}
            >
              <RefreshCw size={14} />
              Try again
            </button>
          ) : null}
          <Link to="/dashboard" className="btn btn-primary btn-sm">
            <ArrowLeft size={15} />
            Back to subjects
          </Link>
        </div>
      </div>
    );
  }

  if (!subject) return <SubjectSkeleton />;

  return (
    <div>
      <Link
        to="/dashboard"
        className="inline-flex items-center gap-1.5 rounded-lg text-sm font-medium text-slate-500 transition hover:text-navy-900 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/15"
      >
        <ArrowLeft size={16} />
        All subjects
      </Link>

      <header className="mt-5 animate-fade-up">
        <p className="eyebrow text-brand-600">Subject</p>
        <h1 className="mt-1.5 font-display text-3xl font-bold tracking-tight text-navy-900 sm:text-[2.15rem]">
          {subject.subject_name}
        </h1>
        <p className="mt-2 text-[15px] text-slate-500">Your grades for this subject.</p>
      </header>

      {subject.activities.length === 0 ? (
        <div className="mt-7 flex animate-fade-up flex-col items-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-6 py-14 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-brand-600 shadow-sm ring-1 ring-slate-200">
            <ClipboardList size={22} />
          </span>
          <h2 className="mt-4 font-display text-base font-bold text-navy-900">
            No graded activities yet
          </h2>
          <p className="mt-1.5 max-w-sm text-sm text-slate-500">
            Your class administrator hasn&apos;t added any activities for this subject yet.
          </p>
        </div>
      ) : (
        <div className="card mt-7 animate-fade-up overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                <ClipboardList size={16} />
              </span>
              <h2 className="font-display text-base font-bold tracking-tight text-navy-900">
                Graded activities
              </h2>
            </div>
            <span className="badge bg-slate-100 text-slate-600">
              {pluralize(subject.activities.length, "activity", "activities")}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="table-head">
                <tr>
                  <th scope="col" className="px-5 py-3.5 sm:px-6">
                    Activity
                  </th>
                  <th scope="col" className="px-5 py-3.5 text-right sm:px-6">
                    Grade
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {subject.activities.map((activity) => (
                  <tr key={activity.id} className="transition hover:bg-slate-50/60">
                    <td className="px-5 py-4 sm:px-6">
                      <span className="text-[15px] font-medium text-navy-900">
                        {activity.activity_name}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-right sm:px-6">
                      {activity.grade !== null ? (
                        <span className="inline-flex items-baseline gap-1 rounded-full bg-brand-50 px-3.5 py-1.5 text-sm font-bold tabular-nums text-brand-700 ring-1 ring-inset ring-brand-100">
                          {formatNumber(activity.grade)}
                          <span className="font-medium text-brand-600">
                            / {formatNumber(activity.max_grade)}
                          </span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-500">
                          Not Published
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <p className="mt-4 flex items-start gap-1.5 text-xs leading-relaxed text-slate-500">
        <Info size={14} className="mt-px shrink-0" />
        Grades are published by your class administrator. If a grade hasn&apos;t been uploaded
        yet, it appears as Not Published.
      </p>
    </div>
  );
}
