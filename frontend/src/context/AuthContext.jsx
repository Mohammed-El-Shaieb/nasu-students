import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, setCsrfToken } from "../lib/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const establishSession = useCallback((data) => {
    const { csrf_token, ...profile } = data;
    setCsrfToken(csrf_token);
    setUser(profile);
    return profile;
  }, []);

  const clearSession = useCallback(() => {
    setCsrfToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    let active = true;
    api("/auth/me")
      .then((data) => {
        if (active) establishSession(data);
      })
      .catch(() => {
        if (active) clearSession();
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [establishSession, clearSession]);

  useEffect(() => {
    const onUnauthorized = () => clearSession();
    window.addEventListener("classgrades:unauthorized", onUnauthorized);
    return () => window.removeEventListener("classgrades:unauthorized", onUnauthorized);
  }, [clearSession]);

  const loginStudent = useCallback(
    async (studentId, password) => {
      const data = await api("/auth/student/login", {
        method: "POST",
        body: { student_id: studentId, password },
      });
      return establishSession(data);
    },
    [establishSession]
  );

  const registerStudent = useCallback(
    async (studentId, registrationCode, password, confirmPassword) => {
      const data = await api("/auth/register", {
        method: "POST",
        body: {
          student_id: studentId,
          registration_code: registrationCode,
          password,
          confirm_password: confirmPassword,
        },
      });
      return establishSession(data);
    },
    [establishSession]
  );

  const loginAdmin = useCallback(
    async (username, password) => {
      const data = await api("/auth/admin/login", {
        method: "POST",
        body: { username, password },
      });
      return establishSession(data);
    },
    [establishSession]
  );

  const logout = useCallback(async () => {
    try {
      await api("/auth/logout", { method: "POST" });
    } catch {
      // The local state is cleared even if the session had already expired.
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const value = useMemo(
    () => ({
      user,
      loading,
      loginStudent,
      registerStudent,
      loginAdmin,
      logout,
    }),
    [user, loading, loginStudent, registerStudent, loginAdmin, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
