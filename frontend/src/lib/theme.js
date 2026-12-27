import { flushSync } from "react-dom";

const THEME_KEY = "nasu-theme"; // index.html reads it too, to avoid a flash of the wrong color
const BROWSER_BAR = { light: "#173258", dark: "#111a30" };
const SWEEP_MS = 750;

export function currentTheme() {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", BROWSER_BAR[theme]);
  try {
    window.localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Storage is blocked: the choice lasts until the page is reloaded.
  }
}

/**
 * Changes the theme and lets the new colors spread across the screen from `button`.
 * `render` updates the React state that goes with the change. Without support for view
 * transitions, or when the person prefers less motion, the colors change at once.
 */
export function sweepTheme(theme, button, render) {
  const update = () => {
    applyTheme(theme);
    flushSync(render);
  };
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!document.startViewTransition || reducedMotion) {
    update();
    return;
  }

  const root = document.documentElement;
  const { left, top, width, height } = button.getBoundingClientRect();
  const x = left + width / 2;
  const y = top + height / 2;
  // Far enough to cover the corner furthest from the button.
  const radius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y)
  );

  root.classList.add("theme-sweep");
  const transition = document.startViewTransition(update);
  transition.ready
    .then(() => {
      root.animate(
        { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        {
          duration: SWEEP_MS,
          easing: "cubic-bezier(0.45, 0, 0.35, 1)",
          fill: "both",
          pseudoElement: "::view-transition-new(root)",
        }
      );
    })
    // Skipped, for example because the button was pressed again. The theme has still changed.
    .catch(() => {});
  transition.finished.finally(() => root.classList.remove("theme-sweep"));
}
