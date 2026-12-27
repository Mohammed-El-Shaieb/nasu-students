import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, BookOpen, CircleAlert, IdCard, RefreshCw } from "lucide-react";
import { useAuth } from "../../context/AuthContext.jsx";
import { api } from "../../lib/api.js";
import { errorMessage, pluralize } from "../../lib/format.js";

function SubjectCard({ subject, index }) {
  return (
    <Link
      to={`/subjects/${subject.id}`}
      style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}
      className="group relative flex animate-fade-up flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-6 shadow-card transition duration-200 hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-card-hover focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/15"
    >
      <div className="flex items-start justify-between gap-4">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-1 ring-inset ring-brand-100 transition duration-200 group-hover:bg-brand-600 group-hover:text-white group-hover:ring-brand-600">
          <BookOpen size={20} />
        </span>
        <span className="flex h-8 w-8 items-center justify-center rounded-full text-slate-300 transition duration-200 group-hover:bg-brand-50 group-hover:text-brand-600">
          <ArrowUpRight size={19} />
        </span>
      </div>

      <div className="mt-8">
        <h3 className="font-display text-lg font-bold leading-snug tracking-tight text-navy-900">
          {subject.subject_name}
        </h3>
        <p className="mt-1.5 text-sm font-medium text-slate-500">
          {pluralize(subject.activity_count, "graded activity", "graded activities")}
        </p>
      </div>
    </Link>
  );
}

function DashboardSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Loading subjects">
      {[0, 1, 2].map((item) => (
        <div key={item} className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card">
          <div className="skeleton h-11 w-11 rounded-xl" />
          <div className="mt-8 space-y-2.5">
            <div className="skeleton h-5 w-3/4" />
            <div className="skeleton h-4 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function StudentDashboardPage() {
  const { user } = useAuth();
  const [subjects, setSubjects] = useState(null);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    setError("");
    api("/student/subjects")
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
    setSubjects(null);
    setReloadKey((key) => key + 1);
  };

  return (
    <div>
      <section className="animate-fade-up">
        <p className="eyebrow text-brand-600">Student dashboard</p>
        <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-navy-900 sm:text-[2.15rem]">
          {user.full_name}
        </h1>
        <p className="mt-2.5 inline-flex items-center gap-2 text-sm text-slate-500">
          <IdCard size={16} className="text-slate-400" />
          <span>
            Student ID{" "}
            <span className="ml-0.5 font-semibold tracking-wide text-navy-900">
              {user.student_id}
            </span>
          </span>
        </p>
      </section>

      <section className="mt-10 sm:mt-12" aria-labelledby="subjects-heading">
        <div>
          <h2
            id="subjects-heading"
            className="font-display text-xl font-bold tracking-tight text-navy-900"
          >
            Your subjects
          </h2>
          <p className="mt-1 text-sm text-slate-500">Select a subject to view your grades.</p>
        </div>

        <div className="mt-5">
          {subjects === null && !error ? <DashboardSkeleton /> : null}

          {error ? (
            <div className="card flex flex-col items-center px-6 py-12 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-500">
                <CircleAlert size={22} />
              </span>
              <h3 className="mt-4 font-display text-base font-bold text-navy-900">
                Couldn&apos;t load your subjects
              </h3>
              <p className="mt-1.5 max-w-sm text-sm text-slate-500">{error}</p>
              <button type="button" className="btn btn-secondary btn-sm mt-5" onClick={retry}>
                <RefreshCw size={14} />
                Try again
              </button>
            </div>
          ) : null}

          {subjects !== null && !error && subjects.length === 0 ? (
            <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-6 py-14 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-brand-600 shadow-sm ring-1 ring-slate-200">
                <BookOpen size={22} />
              </span>
              <h3 className="mt-4 font-display text-base font-bold text-navy-900">
                No subjects yet
              </h3>
              <p className="mt-1.5 max-w-sm text-sm text-slate-500">
                Your class administrator hasn&apos;t added any subjects yet. Please check back
                later.
              </p>
            </div>
          ) : null}

          {subjects !== null && !error && subjects.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {subjects.map((subject, index) => (
                <SubjectCard key={subject.id} subject={subject} index={index} />
              ))}
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}
