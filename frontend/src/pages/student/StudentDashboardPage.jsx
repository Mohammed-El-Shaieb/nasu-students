import { useEffect, useState } from "react";
import EmptyState from "../../components/EmptyState.jsx";
import LoadError from "../../components/LoadError.jsx";
import SubjectGrades from "../../components/SubjectGrades.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { api } from "../../lib/api.js";
import { errorMessage } from "../../lib/format.js";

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
