import assert from "node:assert/strict";
import { test } from "node:test";
import { gpa, planGoal, readMark, readTarget, showGpa, showNeeded, splitSubjects, usualGrade } from "./gpa.js";

// The tests have their own scale, so they still hold when the faculty's one changes.
const scale = [
  { grade: "A+", min: 97, points: 4 },
  { grade: "A", min: 94, points: 3.8 },
  { grade: "B", min: 80, points: 3 },
  { grade: "C", min: 70, points: 2 },
  { grade: "F", min: 0, points: 0 },
];
const [, , B, C] = scale;
const subjects = (...credits) => credits.map((value, id) => ({ id, credits: value }));

test("reads marks and letter grades", () => {
  const grade = (text) => readMark(text, scale)?.grade;
  assert.equal(grade("97"), "A+");
  assert.equal(grade("96.9"), "A");
  assert.equal(grade("94%"), "A");
  assert.equal(grade("0"), "F");
  assert.equal(grade(" a+ "), "A+");
  assert.equal(readMark("  ", scale), null);
  for (const bad of ["101", "-5", "E", "9a"]) assert.equal(readMark(bad, scale), undefined);
});

test("reads a target GPA", () => {
  assert.equal(readTarget("3.5", 4), 3.5);
  assert.equal(readTarget("3,5", 4), 3.5);
  for (const bad of ["", "4.1", "-1", "abc", "."]) assert.equal(readTarget(bad, 4), undefined);
});

test("weights the GPA by credit hours and ignores subjects without a grade", () => {
  const { done, remaining } = splitSubjects(subjects(3, 1, 2), { 0: "97", 1: "C", 2: "oops" }, scale);
  assert.equal(gpa(done), 3.5);
  assert.equal(remaining.length, 1);
  assert.equal(gpa([]), null);
});

test("counts how many subjects need each grade", () => {
  const done = [{ credits: 12, points: 3 }];
  const goal = planGoal({ done, remaining: subjects(3, 3, 3, 3), target: 3.25, floor: B, scale });
  assert.equal(goal.average, 3.5);
  assert.deepEqual(goal.options.map((o) => [o.grade, o.fewest]), [["A+", 2], ["A", 3]]);
});

test("says when a goal is out of reach or already safe", () => {
  const done = [{ credits: 10, points: 2 }];
  const remaining = subjects(5, 5);
  const plan = (target) => planGoal({ done, remaining, target, floor: C, scale });
  assert.equal(plan(3).possible, true);
  assert.equal(plan(3.01).possible, false);
  assert.equal(plan(3.01).best, 3);
  assert.equal(plan(2).floorIsEnough, true);
  assert.equal(plan(2).options[0].fewest, 0);
});

test("matches trying every combination of subjects", () => {
  const credits = [4, 3, 3, 2, 2, 1];
  const done = [{ credits: 9, points: 3 }, { credits: 4, points: 2 }];
  for (let target = 2; target <= 4; target += 0.05) {
    const goal = planGoal({ done, remaining: subjects(...credits), target, floor: C, scale });
    for (const option of goal.options) {
      const points = scale.find((row) => row.grade === option.grade).points;
      const works = { some: new Set(), fails: new Set() };
      for (let chosen = 0; chosen < 2 ** credits.length; chosen += 1) {
        const taken = credits.map((c, i) => ({ credits: c, points: chosen & (1 << i) ? points : C.points }));
        const count = taken.filter((s) => s.points === points).length;
        (gpa([...done, ...taken]) >= target - 1e-9 ? works.some : works.fails).add(count);
      }
      const fewest = works.some.size ? Math.min(...works.some) : null;
      const anyOf = works.some.size ? Math.max(-1, ...works.fails) + 1 : null;
      assert.deepEqual([option.fewest, option.anyOf], [fewest, anyOf], `${option.grade} for ${target}`);
    }
  }
});

test("guesses the usual grade and rounds on the safe side", () => {
  assert.equal(usualGrade(3.4, scale).grade, "B");
  assert.equal(usualGrade(null, scale).grade, "C");
  assert.equal(showGpa(3.499), "3.49");
  assert.equal(showGpa(3.3), "3.30");
  assert.equal(showNeeded(3.301), "3.31");
  assert.equal(showNeeded(2.3), "2.30");
});
