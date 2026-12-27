import { useEffect, useState } from "react";
import { api } from "./api.js";

const INITIAL = {
  loaded: false,
  student_login_enabled: true,
  student_registration_enabled: true,
};

/** Reads the administrator's student access switches for the sign-in/registration pages. */
export function usePortalStatus() {
  const [status, setStatus] = useState(INITIAL);

  useEffect(() => {
    let active = true;
    api("/auth/portal-status")
      .then((data) => {
        if (!active) return;
        setStatus({
          loaded: true,
          student_login_enabled: data.student_login_enabled !== false,
          student_registration_enabled: data.student_registration_enabled !== false,
        });
      })
      .catch(() => {
        if (active) setStatus((current) => ({ ...current, loaded: true }));
      });
    return () => {
      active = false;
    };
  }, []);

  return status;
}
