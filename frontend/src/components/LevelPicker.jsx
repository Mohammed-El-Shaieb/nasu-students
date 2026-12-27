import { useId } from "react";
import LevelBubble from "./LevelBubble.jsx";
import { LEVELS, levelName } from "../lib/levels.js";

/** Buttons to choose one level. With `optional`, pressing the chosen one clears it. */
export default function LevelPicker({
  value,
  onChange,
  levels = LEVELS,
  optional = false,
  error,
  hint,
  disabled = false,
}) {
  const noteId = useId();
  const note = error || hint;
  return (
    <fieldset disabled={disabled} aria-describedby={note ? noteId : undefined}>
      <legend className="field-label">Level</legend>
      <div className="grid grid-cols-2 gap-2.5">
        {levels.map((level) => {
          const chosen = value === level;
          return (
            <button
              key={level}
              type="button"
              aria-pressed={chosen}
              onClick={() => onChange(optional && chosen ? null : level)}
              className={`flex min-h-[52px] items-center gap-3 rounded-[10px] border-2 px-3.5 text-left transition focus:outline-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-navy-900 disabled:cursor-not-allowed disabled:opacity-60 ${
                chosen ? "bg-brand-50" : "bg-white"
              } ${
                error && (chosen || !value)
                  ? "border-danger"
                  : chosen
                    ? "border-brand-600"
                    : "border-brand-400 hover:border-brand-600"
              }`}
            >
              <LevelBubble filled={chosen}>{level}</LevelBubble>
              {levelName(level)}
            </button>
          );
        })}
      </div>
      {note ? (
        <p id={noteId} role={error ? "alert" : undefined} className={error ? "field-error" : "field-hint"}>
          {note}
        </p>
      ) : null}
    </fieldset>
  );
}
