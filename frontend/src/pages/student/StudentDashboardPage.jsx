import { useEffect, useState } from "react";
import EmptyState from "../../components/EmptyState.jsx";
import LevelTabs from "../../components/LevelTabs.jsx";
import LoadError from "../../components/LoadError.jsx";
import SubjectGrades from "../../components/SubjectGrades.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { api } from "../../lib/api.js";
import { errorMessage } from "../../lib/format.js";
import { groupByLevel, levelName } from "../../lib/levels.js";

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

/** One tab for this year and one for each older level with grades. */
function tabLabel(group) {
  return group.current && group.level ? `${levelName(group.level)}, now` : levelName(group.level);
}

export default function StudentDashboardPage() {
  const { user } = useAuth();
  const [subjects, setSubjects] = useState(null);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [tab, setTab] = useState(0);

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

  const groups = subjects ? groupByLevel(subjects, user.level) : [];
  const hasTabs = groups.length > 1;
  const group = groups[tab];
  const panelProps = hasTabs
    ? { role: "tabpanel", id: "level-panel", "aria-labelledby": `level-tab-${tab}` }
    : {};

  return (
    <>
      <div className="bg-brand-50">
        <div
          className={`mx-auto flex max-w-[1200px] flex-col gap-4 px-4 pt-8 sm:px-10 sm:pt-14 ${
            hasTabs ? "" : "pb-8 sm:pb-14"
          }`}
        >
          <h1 className="page-title wrap-anywhere">{user.full_name}</h1>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <StudentId value={user.student_id} />
            <p className="text-[17px] font-medium">{levelName(user.level)}</p>
          </div>
          {hasTabs ? (
            <LevelTabs labels={groups.map(tabLabel)} selected={tab} onSelect={setTab} />
          ) : null}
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
        ) : !group ? (
          <EmptyState title="Your level isn't set yet">
            Ask your administrator to set it. Your subjects appear here after that.
          </EmptyState>
        ) : (
          <div key={tab} {...panelProps}>
            {group.subjects.length === 0 ? (
              <EmptyState title="No subjects yet">
                Subjects appear here once your administrator adds them.
              </EmptyState>
            ) : (
              group.subjects.map((subject, index) => (
                <SubjectGrades key={subject.id} subject={subject} order={index} />
              ))
            )}
            {group.retaken.length > 0 ? (
              <p className="border-t-2 border-rule pt-5 text-slate-500">
                You&apos;re retaking {group.retaken.map((s) => s.subject_name).join(" and ")}, so
                its grades are under {levelName(user.level)}.
              </p>
            ) : null}
          </div>
        )}
      </main>
    </>
  );
}
