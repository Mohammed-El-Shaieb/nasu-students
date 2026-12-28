// Points have at most two decimals. Working in hundredths keeps the sums exact.
const hundredths = (value) => Math.round(value * 100);

/**
 * Reads what a student typed for a subject: a mark out of 100 ("88.5") or a grade ("B+").
 * Returns the row of the scale, null when empty, or undefined when it is neither.
 */
export function readMark(text, scale) {
  const value = String(text ?? "").trim().toUpperCase().replace(/[−–]/g, "-");
  if (!value) return null;
  const byGrade = scale.find((row) => row.grade === value);
  if (byGrade) return byGrade;
  if (!/^\d{1,3}(\.\d+)?%?$/.test(value)) return undefined;
  const mark = parseFloat(value);
  return mark <= 100 ? scale.find((row) => mark >= row.min) : undefined;
}

/** Reads a target GPA. Returns undefined unless it is a number from 0 to `max`. */
export function readTarget(text, max) {
  const value = String(text ?? "").trim().replace(",", ".");
  if (!/^(\d+(\.\d*)?|\.\d+)$/.test(value)) return undefined;
  const target = Number(value);
  return target <= max ? target : undefined;
}

/** Splits subjects into those with a grade, as { credits, points }, and those still to take. */
export function splitSubjects(subjects, marks, scale) {
  const done = [];
  const remaining = [];
  for (const subject of subjects) {
    const row = readMark(marks[subject.id], scale);
    if (row) done.push({ credits: subject.credits, points: row.points });
    else remaining.push(subject);
  }
  return { done, remaining };
}

const sumCredits = (subjects) => subjects.reduce((sum, subject) => sum + subject.credits, 0);
const sumPoints = (done) =>
  done.reduce((sum, subject) => sum + hundredths(subject.points) * subject.credits, 0);

/** The average of the points, weighted by credit hours. Null when there are no grades yet. */
export function gpa(done) {
  const credits = sumCredits(done);
  return credits ? sumPoints(done) / credits / 100 : null;
}

/** How many subjects, taken in this order, have to move up by `gain` to close the gap. */
function countToClose(gap, gain, credits) {
  let left = gap;
  for (let index = 0; index < credits.length; index += 1) {
    left -= gain * credits[index];
    if (left <= 1e-6) return index + 1;
  }
  return null;
}

/**
 * What the remaining subjects need for the cumulative GPA to end at `target` or higher.
 *
 * `options` has one entry for every grade worth more than `floor`, the grade expected in the other
 * subjects. `fewest` is the smallest number of subjects that need that grade, when they are the
 * ones with the most credit hours. `anyOf` is how many are enough whichever subjects they are.
 * Both are null when the grade is not enough even in every remaining subject.
 */
export function planGoal({ done, remaining, target, floor, scale }) {
  const credits = remaining.map((subject) => subject.credits);
  const left = sumCredits(remaining);
  const total = sumCredits(done) + left;
  const earned = sumPoints(done);
  const needed = hundredths(1) * target * total - earned;
  const bestPoints = hundredths(scale[0].points);
  const gap = needed - hundredths(floor.points) * left;

  const largestFirst = [...credits].sort((a, b) => b - a);
  const smallestFirst = [...largestFirst].reverse();
  return {
    best: total ? (earned + bestPoints * left) / total / 100 : null,
    average: left ? Math.max(0, needed / left / 100) : null,
    possible: needed - bestPoints * left <= 1e-6,
    floorIsEnough: gap <= 1e-6,
    options: scale
      .filter((row) => row.points > floor.points)
      .map((row) => {
        const gain = hundredths(row.points) - hundredths(floor.points);
        return {
          grade: row.grade,
          min: row.min,
          fewest: gap <= 1e-6 ? 0 : countToClose(gap, gain, largestFirst),
          anyOf: gap <= 1e-6 ? 0 : countToClose(gap, gain, smallestFirst),
        };
      }),
  };
}

/** A sensible first guess for the other subjects: the grade nearest below the GPA so far. */
export function usualGrade(currentGpa, scale) {
  const points = currentGpa ?? 2;
  const near = scale.find((row) => row.points <= points) ?? scale[scale.length - 1];
  // Several grades can be worth the same. The lowest of them asks the least.
  return scale.findLast((row) => row.points === near.points);
}

/** Two decimals, never showing a GPA as higher than it is, so 3.499 is not shown as 3.50. */
export const showGpa = (value) => (Math.floor(value * 100 + 1e-6) / 100).toFixed(2);
/** Two decimals, never showing less than what is needed. */
export const showNeeded = (value) => (Math.ceil(value * 100 - 1e-6) / 100).toFixed(2);
