/**
 * The study plan: every subject a student takes, by level and semester, with its credit hours.
 *
 * PLACEHOLDER: the names, the number of subjects and the credit hours are stand-ins until the
 * real plan arrives. When it does, replace PLAN with the real semesters and set
 * PLAN_IS_PLACEHOLDER to false:
 *
 *   { level: 1, semester: 1, subjects: [{ id: "MATH101", name: "Calculus 1", credits: 3 }] }
 *
 * Marks are remembered under the subject's `id`, so use the subject code and don't change it.
 */
export const PLAN_IS_PLACEHOLDER = true;

const SAMPLE_CREDITS = [3, 3, 3, 3, 2, 2];

export const PLAN = [1, 2, 3, 4].flatMap((level) =>
  [1, 2].map((semester) => ({
    level,
    semester,
    subjects: SAMPLE_CREDITS.map((credits, index) => ({
      id: `sample-${level}-${semester}-${index + 1}`,
      name: `Sample subject ${level}${semester}${index + 1}`,
      credits,
    })),
  }))
);
