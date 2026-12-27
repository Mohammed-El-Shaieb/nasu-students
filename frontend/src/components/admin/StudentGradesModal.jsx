import { useEffect, useState } from "react";
import Modal from "../Modal.jsx";
import EmptyState from "../EmptyState.jsx";
import LoadError from "../LoadError.jsx";
import SubjectGrades from "../SubjectGrades.jsx";
import { api } from "../../lib/api.js";
import { errorMessage, formatNumber } from "../../lib/format.js";
import { groupByLevel, levelName } from "../../lib/levels.js";

/** The student's marks added up, out of the activities they have a mark for. */
function totalText(subjects) {
  const marked = subjects
    .flatMap((subject) => subject.activities)
    .filter((activity) => activity.grade !== null);
  if (marked.length === 0) return "No grades published yet";
  const sum = (key) => formatNumber(marked.reduce((total, activity) => total + activity[key], 0));
  return `Total ${sum("grade")} out of ${sum("max_grade")}`;
}

/** Shows an administrator every grade of one student. */
export default function StudentGradesModal({ student, onClose }) {
  const [subjects, setSubjects] = useState(null);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    api(`/admin/students/${student.id}/grades`)
      .then((data) => {
        if (active) setSubjects(data);
      })
      .catch((requestError) => {
        if (active) setError(errorMessage(requestError));
      });
    return () => {
      active = false;
    };
  }, [student.id, reloadKey]);

  const retry = () => {
    setError("");
    setReloadKey((key) => key + 1);
  };

  const groups = subjects ? groupByLevel(subjects, student.level) : [];

  return (
    <Modal
      open
      onClose={onClose}
      size="sm:max-w-4xl"
      title={<span className="wrap-anywhere">{student.full_name}</span>}
      description={`Student ID ${student.student_id}, ${levelName(student.level)}`}
      footer={
        <button type="button" className="btn btn-secondary" onClick={onClose}>
          Close
        </button>
      }
    >
      {error ? (
        <LoadError title="Couldn't load the grades" message={error} onRetry={retry} />
      ) : subjects === null ? (
        <div role="status" aria-label="Loading grades" className="space-y-4">
          {[0, 1].map((row) => (
            <div key={row} className="skeleton h-32" />
          ))}
        </div>
      ) : groups.length === 0 ? (
        <EmptyState title="No level yet">
          Give this student a level to see its subjects here.
        </EmptyState>
      ) : (
        groups.map((group) => (
          <section key={group.current ? "now" : group.level} className="mb-6">
            <h3 className="text-[19px] font-semibold">
              {group.current ? `${levelName(group.level)}, now` : levelName(group.level)}
            </h3>
            <p className="mb-5 mt-1">
              {group.subjects.length > 0 ? totalText(group.subjects) : "No subjects in this level yet"}
            </p>
            {group.subjects.map((subject, index) => (
              <SubjectGrades key={subject.id} subject={subject} order={index} />
            ))}
          </section>
        ))
      )}
    </Modal>
  );
}
