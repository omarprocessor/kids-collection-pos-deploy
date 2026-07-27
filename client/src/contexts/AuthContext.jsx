import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { clearSessionCache, loadSession } from '../auth/session';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [staff, setStaff] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    (async () => {
      try {
        const res = await loadSession();
        if (active) setStaff(res.staff || null);
      } catch {
        if (active) setStaff(null);
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => { active = false; };
  }, []);

  const checkSession = useCallback(async () => {
    clearSessionCache();
    setLoading(true);
    try {
      const res = await loadSession();
      setStaff(res.staff || null);
      return !!res.staff;
    } catch {
      setStaff(null);
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  const login = useCallback(async (pin, staffId) => {
    clearSessionCache();
    const result = await api.login(pin, staffId);
    setStaff(result.staff);
    return result;
  }, []);

  const logout = useCallback(async () => {
    clearSessionCache();
    try { await api.logout(); } catch (_) {}
    setStaff(null);
  }, []);

  const value = useMemo(
    () => ({ staff, loading, login, logout, checkSession, isAuthenticated: !!staff }),
    [staff, loading, login, logout, checkSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
