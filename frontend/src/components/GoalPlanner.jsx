import { gpa, planGoal, readTarget, showGpa, showNeeded, usualGrade } from "../lib/gpa.js";
import { pluralize } from "../lib/format.js";

function Counts({ option, total }) {
  if (option.fewest === null) {
    return <span className="text-slate-500">{total === 1 ? "Not enough" : `Not enough, even in all ${total}`}</span>;
  }
  if (option.fewest === total) {
    return <span className="font-semibold">{total === 1 ? "Your last subject" : `All ${total}`}</span>;
  }
  return (
    <span>
      <span className="font-semibold">{pluralize(option.fewest, "subject")}</span>
      {option.anyOf > option.fewest ? (
        <span className="block text-[15px] text-slate-500">
          with the most credit hours, or any {option.anyOf}
        </span>
      ) : null}
    </span>
  );
}

function Answer({ target, done, remaining, floor, scale, floorSelect }) {
  if (remaining.length === 0) {
    const final = gpa(done);
    return (
      <p>
        Every subject has a grade, and your cumulative GPA is <strong>{showGpa(final)}</strong>.{" "}
        {final >= target - 1e-9 ? "You reached your goal." : "That is below your goal."}
      </p>
    );
  }

  const goal = planGoal({ done, remaining, target, floor, scale });
  const [top] = scale;
  if (!goal.possible) {
    return (
      <p className="rounded-[10px] bg-marker px-4 py-3 text-marker-ink">
        This goal is out of reach. With {top.grade} in{" "}
        {remaining.length === 1 ? "your last subject" : `all ${remaining.length} remaining subjects`},
        your cumulative GPA would be <strong>{showGpa(goal.best)}</strong>.
      </p>
    );
  }

  return (
    <>
      <p>
        You need an average of <strong>{showNeeded(goal.average)}</strong> in your{" "}
        {remaining.length === 1 ? "last subject" : `${remaining.length} remaining subjects`}.
      </p>
      {floorSelect}
      {goal.floorIsEnough ? (
        <p>
          That is enough: with at least <strong>{floor.grade}</strong> in every remaining subject,
          you reach your goal.
        </p>
      ) : (
        <div>
          <h3 className="font-medium">Then you also need one of these</h3>
          <ul className="mt-2 border-t-2 border-rule">
            {goal.options.map((option) => (
              <li
                key={option.grade}
                className="flex items-baseline justify-between gap-4 border-b border-slate-200 py-3"
              >
                <span className="shrink-0">
                  <span className="text-[19px] font-semibold">{option.grade}</span>
                  <span className="text-slate-500">{option.grade === top.grade ? " in" : " or higher in"}</span>
                </span>
                <span className="text-right">
                  <Counts option={option} total={remaining.length} />
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

/** Asks for a target GPA and shows how many remaining subjects need each grade to reach it. */
export default function GoalPlanner({ done, remaining, scale, target, floor, onChange }) {
  const max = scale[0].points;
  const goal = readTarget(target, max);
  const invalid = target.trim() !== "" && goal === undefined;
  const floorRow = scale.find((row) => row.grade === floor) ?? usualGrade(gpa(done), scale);

  return (
    <section aria-labelledby="goal-title" className="flex flex-col gap-5 bg-brand-50 p-5 sm:p-7">
      <h2 id="goal-title" className="text-[22px] font-semibold leading-snug">
        Plan for a goal
      </h2>
      <div>
        <label htmlFor="goal-gpa" className="field-label">
          What cumulative GPA do you want?
        </label>
        <input
          id="goal-gpa"
          type="text"
          inputMode="decimal"
          autoComplete="off"
          maxLength={5}
          value={target}
          onChange={(event) => onChange({ target: event.target.value })}
          className={`field-input ${invalid ? "field-input-error" : ""}`}
          aria-invalid={invalid ? "true" : undefined}
          aria-describedby="goal-gpa-note"
        />
        <p id="goal-gpa-note" className={invalid ? "field-error" : "field-hint"}>
          {invalid ? `Enter a number from 0 to ${max}.` : `Out of ${max.toFixed(1)}, for example 3.5`}
        </p>
      </div>
      <div aria-live="polite" className="flex flex-col gap-5">
        {goal === undefined ? null : (
          <Answer
            target={goal}
            done={done}
            remaining={remaining}
            floor={floorRow}
            scale={scale}
            floorSelect={
              <div>
                <label htmlFor="goal-floor" className="field-label">
                  In my other subjects I expect at least
                </label>
                <select
                  id="goal-floor"
                  value={floorRow.grade}
                  onChange={(event) => onChange({ floor: event.target.value })}
                  className="field-input"
                >
                  {scale.map((row) => (
                    <option key={row.grade} value={row.grade}>
                      {row.grade}
                    </option>
                  ))}
                </select>
              </div>
            }
          />
        )}
      </div>
    </section>
  );
}
