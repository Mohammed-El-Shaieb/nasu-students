import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { api, setCsrfToken } from "../lib/api";

const AuthContext = createContext(null);

function isExpiredSession(error) {
  // Matches the API's "Your session has expired. Please sign in again." response.
  return error?.status === 401 && /expired/i.test(error.message);
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [connectionError, setConnectionError] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);
  const signedIn = useRef(false);

  const establishSession = useCallback((data) => {
    const { csrf_token, ...profile } = data;
    setCsrfToken(csrf_token);
    signedIn.current = true;
    setUser(profile);
    setConnectionError(false);
    setSessionExpired(false);
    return profile;
  }, []);

  const clearSession = useCallback(() => {
    setCsrfToken(null);
    signedIn.current = false;
    setUser(null);
  }, []);

  const checkSession = useCallback(async () => {
    try {
      const data = await api("/auth/me");
      if (!signedIn.current) establishSession(data);
    } catch (error) {
      // Someone who signed in while this check was running stays signed in.
      if (signedIn.current) return;
      // Only a 401 means "signed out". Any other failure leaves the session unknown.
      setConnectionError(error?.status !== 401);
      if (isExpiredSession(error)) setSessionExpired(true);
    } finally {
      setLoading(false);
    }
  }, [establishSession]);

  useEffect(() => {
    checkSession();
  }, [checkSession]);

  useEffect(() => {
    const onUnauthorized = () => {
      if (signedIn.current) setSessionExpired(true);
      clearSession();
    };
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
    // Requests still in flight may now get a 401; that is not an expired session.
    signedIn.current = false;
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
      connectionError,
      sessionExpired,
      checkSession,
      loginStudent,
      registerStudent,
      loginAdmin,
      logout,
    }),
    [
      user,
      loading,
      connectionError,
      sessionExpired,
      checkSession,
      loginStudent,
      registerStudent,
      loginAdmin,
      logout,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
