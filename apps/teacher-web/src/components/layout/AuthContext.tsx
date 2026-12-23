import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { AppTeacherService } from '../../services/api/ServiceLocator';
import { AuthTokenStore, teacherSession } from '../../services/api/AuthTokenStore';
import { appConfig } from '../../config/runtime';
import type { TeacherProfile } from '../../types';

interface AuthContextType {
  user: TeacherProfile | null;
  loading: boolean;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  refreshUser: async () => {},
  logout: async () => {},
});

const PUBLIC_PATHS = ['/login', '/auth/continue', '/403'];

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<TeacherProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();
  const location = useLocation();
  const isHandoff = PUBLIC_PATHS.includes(location.pathname);
  const queryClient = useQueryClient();
  const sessionVersion = useRef(0);
  const loggingOut = useRef(false);

  useEffect(() => {
    const revalidate = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener('pageshow', revalidate);
    return () => window.removeEventListener('pageshow', revalidate);
  }, []);

  useEffect(() => {
    const clearSession = () => {
      sessionVersion.current += 1;
      void queryClient.cancelQueries();
      queryClient.clear();
      setUser(null);
      if (!loggingOut.current && !AuthTokenStore.hasSession()) {
        navigate('/login', { replace: true });
      }
    };
    window.addEventListener('teacher_auth_changed', clearSession);
    return () => window.removeEventListener('teacher_auth_changed', clearSession);
  }, [queryClient, navigate]);

  const loadProfile = useCallback(async (isCurrent: () => boolean) => {
    if (!AuthTokenStore.hasSession()) {
      if (isCurrent()) {
        const returnPath = `${location.pathname}${location.search ?? ''}`;
        const loginTarget =
          returnPath && returnPath !== '/login' && returnPath !== '/dashboard' && returnPath !== '/'
            ? `/login?next=${encodeURIComponent(returnPath)}`
            : '/login';
        navigate(loginTarget, {
          replace: true,
          state: returnPath && returnPath !== '/login' ? { from: returnPath } : undefined,
        });
      }
      return;
    }

    try {
      const data = await AppTeacherService.getMe();
      if (!isCurrent()) return;
      const normalizedRole = String(data.role || '').toUpperCase().replace('ROLE_', '');
      if (normalizedRole !== 'TEACHER' || data.active === false) {
        AuthTokenStore.clearTokens();
        setUser(null);
        navigate('/403', { replace: true, state: { actualRole: normalizedRole } });
        return;
      }
      setUser(data);
    } catch {
      if (!isCurrent()) return;
      AuthTokenStore.clearTokens();
      setUser(null);
      if (!isHandoff) {
        const returnPath = `${location.pathname}${location.search ?? ''}`;
        navigate('/login', {
          replace: true,
          state: returnPath && returnPath !== '/login' ? { from: returnPath } : undefined,
        });
      }
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [isHandoff, location.pathname, location.search, navigate]);

  useEffect(() => {
    let active = true;
    const version = sessionVersion.current;
    const isCurrent = () => active && version === sessionVersion.current;

    if (!isHandoff) {
      void loadProfile(isCurrent);
    } else {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLoading(false);
    }
    return () => {
      active = false;
    };
  }, [isHandoff, loadProfile]);

  const refreshUser = useCallback(async () => {
    const version = sessionVersion.current;
    await loadProfile(() => version === sessionVersion.current);
  }, [loadProfile]);

  const logout = async () => {
    loggingOut.current = true;
    setUser(null);
    await teacherSession.logout();
    window.dispatchEvent(new Event('teacher_auth_changed'));
    window.location.replace(`${appConfig.portalOrigin}/logout?source=teacher`);
  };

  return (
    <AuthContext.Provider value={{ user, loading, refreshUser, logout }}>
      {isHandoff || user ? (
        children
      ) : (
        <main className="auth-page teacher-session-screen">
          <p role="status">Đang mở Cổng Giáo viên…</p>
        </main>
      )}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
