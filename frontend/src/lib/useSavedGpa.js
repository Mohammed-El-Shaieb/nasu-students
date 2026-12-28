import { useEffect, useState } from "react";

const EMPTY = { marks: {}, target: "", floor: "" };

function load(key) {
  try {
    const saved = JSON.parse(window.localStorage.getItem(key));
    return saved && typeof saved.marks === "object" && saved.marks ? { ...EMPTY, ...saved } : EMPTY;
  } catch {
    return EMPTY;
  }
}

/** What a student typed in the calculator. Kept in this browser only, separately for each student. */
export function useSavedGpa(studentId) {
  const key = `nasu-gpa:${studentId}`;
  const [saved, setSaved] = useState(() => load(key));

  useEffect(() => {
    try {
      if (saved === EMPTY) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, JSON.stringify(saved));
    } catch {
      // Storage is blocked: the marks last until the page is closed.
    }
  }, [key, saved]);

  return [
    saved,
    (changes) => setSaved((current) => ({ ...current, ...changes })),
    () => setSaved(EMPTY),
  ];
}
