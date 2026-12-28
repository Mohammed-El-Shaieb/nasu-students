/**
 * The faculty's grade scale, best grade first. `min` is the lowest mark out of 100 for the grade.
 *
 * PLACEHOLDER: only the marks for A+ (97) and A (94) come from the faculty. Every other mark,
 * and all of the points, are stand-ins until the real scale arrives. When it does, replace the
 * rows, remove `placeholder` from them and set SCALE_IS_PLACEHOLDER to false.
 */
export const SCALE_IS_PLACEHOLDER = true;

export const GRADE_SCALE = [
  { grade: "A+", min: 97, points: 4.0, placeholder: "points" },
  { grade: "A", min: 94, points: 4.0, placeholder: "points" },
  { grade: "A-", min: 90, points: 3.7, placeholder: "all" },
  { grade: "B+", min: 85, points: 3.3, placeholder: "all" },
  { grade: "B", min: 80, points: 3.0, placeholder: "all" },
  { grade: "B-", min: 76, points: 2.7, placeholder: "all" },
  { grade: "C+", min: 73, points: 2.3, placeholder: "all" },
  { grade: "C", min: 70, points: 2.0, placeholder: "all" },
  { grade: "C-", min: 67, points: 1.7, placeholder: "all" },
  { grade: "D+", min: 64, points: 1.3, placeholder: "all" },
  { grade: "D", min: 60, points: 1.0, placeholder: "all" },
  { grade: "F", min: 0, points: 0, placeholder: "all" },
];
