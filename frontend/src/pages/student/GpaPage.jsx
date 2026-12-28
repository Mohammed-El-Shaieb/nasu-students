import { useState } from "react";
import ConfirmDialog from "../../components/ConfirmDialog.jsx";
import GoalPlanner from "../../components/GoalPlanner.jsx";
import LevelTabs from "../../components/LevelTabs.jsx";
import { Alert } from "../../components/FormControls.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { pluralize } from "../../lib/format.js";
import { gpa, readMark, showGpa, splitSubjects } from "../../lib/gpa.js";
import { GRADE_SCALE, SCALE_IS_PLACEHOLDER } from "../../lib/gradeScale.js";
import { levelName } from "../../lib/levels.js";
import { PLAN, PLAN_IS_PLACEHOLDER } from "../../lib/studyPlan.js";
import { useSavedGpa } from "../../lib/useSavedGpa.js";

const LEVELS_IN_PLAN = [...new Set(PLAN.map((semester) => semester.level))];
const ALL_SUBJECTS = PLAN.flatMap((semester) => semester.subjects);

function SubjectRow({ subject, value, onChange }) {
  const row = readMark(value, GRADE_SCALE);
  const invalid = row === undefined;
  const id = `mark-${subject.id}`;
  return (
    <li className="border-b border-slate-200 py-3">
      <div className="flex items-center gap-3 sm:gap-4">
        <label htmlFor={id} className="min-w-0 flex-1">
          <span className="wrap-anywhere block font-medium">{subject.name}</span>
          <span className="block text-[15px] text-slate-500">
            {pluralize(subject.credits, "credit hour")}
          </span>
        </label>
        <input
          id={id}
          type="text"
          autoComplete="off"
          autoCapitalize="characters"
          maxLength={6}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className={`field-input !w-24 shrink-0 text-center ${invalid ? "field-input-error" : ""}`}
          aria-invalid={invalid ? "true" : undefined}
          aria-describedby={`${id}-result`}
        />
        <span id={`${id}-result`} className="w-14 shrink-0 text-right">
          {row ? (
            <>
              <span className="block text-[19px] font-semibold leading-tight">{row.grade}</span>
              <span className="block text-[15px] text-slate-500">{row.points.toFixed(1)}</span>
            </>
          ) : (
            <span className="sr-only">{invalid ? "Not a valid mark" : "No grade yet"}</span>
          )}
        </span>
      </div>
      {invalid ? (
        <p className="field-error text-right">Enter a mark from 0 to 100, or a grade like B+.</p>
      ) : null}
    </li>
  );
}

function Semester({ semester, marks, onMark }) {
  const { done } = splitSubjects(semester.subjects, marks, GRADE_SCALE);
  const value = gpa(done);
  const title = `Semester ${semester.semester}`;
  return (
    <section aria-label={title} className="mb-10">
      <div className="flex items-end justify-between gap-4 border-b-2 border-rule pb-3">
        <h2 className="text-[22px] font-semibold leading-snug">{title}</h2>
        <p className="text-right">
          <span className="text-slate-500">GPA </span>
          <span className="text-[26px] font-semibold leading-none">
            {value === null ? "—" : showGpa(value)}
          </span>
        </p>
      </div>
      <ul>
        {semester.subjects.map((subject) => (
          <SubjectRow
            key={subject.id}
            subject={subject}
            value={marks[subject.id] ?? ""}
            onChange={(mark) => onMark(subject.id, mark)}
          />
        ))}
      </ul>
    </section>
  );
}

function ScaleTable() {
  return (
    <details className="border-t-2 border-rule pt-2">
      <summary className="cursor-pointer py-2.5 font-medium text-brand-600">Grade scale</summary>
      <table className="data-table mt-2">
        <thead>
          <tr>
            <th scope="col">Grade</th>
            <th scope="col">Mark from</th>
            <th scope="col">Points</th>
          </tr>
        </thead>
        <tbody>
          {GRADE_SCALE.map((row) => (
            <tr key={row.grade}>
              <th scope="row">{row.grade}</th>
              <td>
                {row.min}%{row.placeholder === "all" ? " (placeholder)" : ""}
              </td>
              <td>
                {row.points.toFixed(1)}
                {row.placeholder ? " (placeholder)" : ""}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

export default function GpaPage() {
  const { user } = useAuth();
  const [saved, change, clear] = useSavedGpa(user.student_id);
  const [tab, setTab] = useState(() => Math.max(0, LEVELS_IN_PLAN.indexOf(user.level)));
  const [confirming, setConfirming] = useState(false);

  const { marks } = saved;
  const { done, remaining } = splitSubjects(ALL_SUBJECTS, marks, GRADE_SCALE);
  const cumulative = gpa(done);
  const credits = done.reduce((sum, subject) => sum + subject.credits, 0);
  const hasMarks = Object.values(marks).some(Boolean);

  return (
    <>
      <div className="bg-brand-50">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-4 px-4 pt-8 sm:px-10 sm:pt-14">
          <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
            <div>
              <h1 className="page-title">GPA calculator</h1>
              <p className="mt-2 max-w-[52ch]">
                Enter your final mark out of 100, or your grade, for each subject you&apos;ve
                finished. Leave the rest empty.
              </p>
            </div>
            <div aria-live="polite">
              <p className="font-medium">Cumulative GPA</p>
              <p className="text-[52px] font-semibold leading-[1.1] tracking-[-0.02em]">
                {cumulative === null ? "—" : showGpa(cumulative)}
              </p>
              <p className="text-slate-500">
                {done.length === 0
                  ? "No grades entered yet"
                  : `${pluralize(done.length, "subject")}, ${pluralize(credits, "credit hour")}`}
              </p>
            </div>
          </div>
          <LevelTabs labels={LEVELS_IN_PLAN.map(levelName)} selected={tab} onSelect={setTab} />
        </div>
      </div>
      <main className="mx-auto max-w-[1200px] px-4 pb-16 pt-8 sm:px-10">
        {PLAN_IS_PLACEHOLDER || SCALE_IS_PLACEHOLDER ? (
          <Alert tone="warning" className="mb-8">
            Test version. {PLAN_IS_PLACEHOLDER ? "The subjects and credit hours are placeholders. " : ""}
            {SCALE_IS_PLACEHOLDER
              ? "In the grade scale, only 97% for A+ and 94% for A are real. "
              : ""}
            Don&apos;t rely on these results yet.
          </Alert>
        ) : null}
        <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_400px]">
          <div>
            <div role="tabpanel" id="level-panel" aria-labelledby={`level-tab-${tab}`}>
              {PLAN.filter((semester) => semester.level === LEVELS_IN_PLAN[tab]).map((semester) => (
                <Semester
                  key={`${semester.level}-${semester.semester}`}
                  semester={semester}
                  marks={marks}
                  onMark={(id, mark) => change({ marks: { ...marks, [id]: mark } })}
                />
              ))}
            </div>
            <p className="text-slate-500">
              What you enter is saved in this browser only. It doesn&apos;t change your grades on
              this site.
            </p>
            {hasMarks ? (
              <button
                type="button"
                className="text-action text-action-danger -ml-2.5"
                onClick={() => setConfirming(true)}
              >
                Clear everything I entered
              </button>
            ) : null}
          </div>
          <div className="flex flex-col gap-8">
            <GoalPlanner
              done={done}
              remaining={remaining}
              scale={GRADE_SCALE}
              target={saved.target}
              floor={saved.floor}
              onChange={change}
            />
            <ScaleTable />
          </div>
        </div>
      </main>
      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={() => {
          clear();
          setConfirming(false);
        }}
        title="Clear everything you entered?"
        confirmLabel="Clear everything"
      >
        <p>This removes every mark and your goal from the calculator. You can&apos;t undo it.</p>
      </ConfirmDialog>
    </>
  );
}
