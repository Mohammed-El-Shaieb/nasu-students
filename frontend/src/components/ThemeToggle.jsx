import { useState } from "react";
import { Moon, Sun } from "lucide-react";
import { currentTheme, sweepTheme } from "../lib/theme.js";

/** Switches between light and dark. Sits in the top right corner, where the new colors start. */
export default function ThemeToggle({ className = "icon-button" }) {
  const [theme, setTheme] = useState(currentTheme);
  const dark = theme === "dark";
  const Icon = dark ? Sun : Moon;

  const toggle = (event) => {
    const next = dark ? "light" : "dark";
    sweepTheme(next, event.currentTarget, () => setTheme(next));
  };

  return (
    <button
      type="button"
      aria-label="Dark mode"
      aria-pressed={dark}
      title={dark ? "Switch to light mode" : "Switch to dark mode"}
      onClick={toggle}
      className={className}
    >
      <Icon size={21} aria-hidden="true" />
    </button>
  );
}
