import { useEffect, useRef } from "react";

const FOCUSABLE = [
  "a[href]",
  "button:not(:disabled)",
  "input:not(:disabled)",
  "select:not(:disabled)",
  "textarea:not(:disabled)",
  "[tabindex]",
].join(",");

function tabStops(dialog) {
  return [...dialog.querySelectorAll(FOCUSABLE)].filter(
    (element) => element.tabIndex >= 0 && element.getClientRects().length > 0
  );
}

function focusIsLost() {
  const active = document.activeElement;
  return !active || active === document.body || active.matches(":disabled");
}

/**
 * Keyboard focus for a modal dialog: moves focus in on open, keeps Tab inside while it is open,
 * and hands focus back to the control that opened it on close.
 *
 * Attach the returned ref to the dialog element, which needs tabIndex={-1}. An autoFocus field
 * inside the dialog keeps its focus; otherwise the dialog itself is focused.
 */
export function useDialogFocus(open) {
  const dialogRef = useRef(null);
  const openerRef = useRef(null);

  // Read during render because autoFocus moves focus before any effect runs.
  if (!open) openerRef.current = null;
  else if (!openerRef.current) openerRef.current = document.activeElement;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return undefined;

    if (!dialog.contains(document.activeElement)) dialog.focus();

    const handleKeyDown = (event) => {
      if (event.key !== "Tab") return;
      const stops = tabStops(dialog);
      const first = stops[0] ?? dialog;
      const last = stops[stops.length - 1] ?? dialog;
      const active = document.activeElement;
      const outside = !dialog.contains(active);

      if (event.shiftKey && (outside || active === first || active === dialog)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (outside || active === last)) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      const opener = openerRef.current;
      queueMicrotask(() => {
        // Skip StrictMode's simulated unmount, and leave focus alone if the page already moved it.
        if (dialog.isConnected || !focusIsLost()) return;
        if (opener?.isConnected) opener.focus({ preventScroll: true });
      });
    };
  }, [open]);

  // Saving disables the focused button and import steps replace it. Either would drop focus out
  // of the dialog, so check after every render.
  useEffect(() => {
    if (open && focusIsLost()) dialogRef.current?.focus();
  });

  return dialogRef;
}
