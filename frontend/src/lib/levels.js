export const LEVELS = [1, 2, 3, 4];

export function levelName(level) {
  return level ? `Level ${level}` : "No level yet";
}

/** Splits a student's subjects into what they take now and their older levels, newest first. */
export function groupByLevel(subjects, currentLevel) {
  const older = [...new Set(subjects.filter((s) => !s.current).map((s) => s.level))].sort(
    (a, b) => b - a
  );
  const groups = older.map((level) => ({
    level,
    current: false,
    subjects: subjects.filter((subject) => !subject.current && subject.level === level),
    // Their marks are listed with the current subjects instead.
    retaken: subjects.filter((subject) => subject.retaking && subject.level === level),
  }));
  const current = subjects.filter((subject) => subject.current);
  if (currentLevel || current.length > 0) {
    groups.unshift({ level: currentLevel, current: true, subjects: current, retaken: [] });
  }
  return groups;
}
