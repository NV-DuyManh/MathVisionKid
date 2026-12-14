import React, { createContext, useCallback, useEffect, useState, useRef, useSyncExternalStore, ReactNode } from 'react';
import { Text, View, Pressable } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { clearMathGuideCheckpoint } from '../features/tutoring/mathGuideCheckpoint';
import { studentSession, tokenStorage } from '../services/auth/tokenStorage.web';
import { sessionEvents } from '../services/auth/sessionEvents';
import apiClient from '../services/api/apiClient';
import { RecognitionService } from '../features/recognition/api/RecognitionService';
import { recognitionDraftStore } from '../features/recognition/state/recognitionDraftStore';
import { imageDraftPersistence } from '../features/recognition/state/imageDraftPersistence';
import { recognitionAnalyticsStore } from '../features/recognition/analytics/recognitionAnalyticsStore';
import { COLORS, FONTS } from '../constants/theme';
import { STUDENT_WEB } from '../constants/studentWebDesign';
interface AuthContextType {
  user: any; isAuthenticated: boolean; isLoading: boolean;
  logout: () => Promise<void>;
  refreshUser?: () => Promise<void>;
  changePassword?: (currentPassword: string, newPassword: string, signal?: AbortSignal) => Promise<void>;
}
export const AuthContext = createContext<AuthContextType | undefined>(undefined);

const loadingStyles = `
  .student-auth-loading {
    flex: 1;
    display: grid;
    place-content: center;
    padding: 24px;
    text-align: center;
    color: ${STUDENT_WEB.muted};
    background: ${STUDENT_WEB.background};
  }
  .student-auth-loading-label {
    display: grid;
    gap: 12px;
    justify-items: center;
    font: 600 14px/1.5 ${FONTS.semiBold}, system-ui, sans-serif;
    animation: student-auth-reveal 160ms ease-out 240ms both;
  }
  .student-auth-loading-track {
    width: 96px;
    height: 4px;
    border-radius: 999px;
    overflow: hidden;
    background: ${STUDENT_WEB.border};
  }
  .student-auth-loading-track::before {
    content: '';
    display: block;
    width: 40%;
    height: 100%;
    border-radius: inherit;
    background: ${STUDENT_WEB.primary};
    animation: student-auth-progress 1.15s ease-in-out infinite alternate;
  }
  @keyframes student-auth-reveal { from { opacity: 0; } to { opacity: 1; } }
  @keyframes student-auth-progress { to { transform: translateX(150%); } }
  @media (prefers-reduced-motion: reduce) {
    .student-auth-loading-label { animation: student-auth-reveal 1ms step-end 240ms both; }
    .student-auth-loading-track::before { animation: none; transform: translateX(75%); }
  }
`;

function StudentLoading({ signingOut }: { signingOut: boolean }) {
  return <div className="student-auth-loading">
    <style>{loadingStyles}</style>
    <div role="status" className="student-auth-loading-label">
      <span className="student-auth-loading-track" aria-hidden="true" />
      {signingOut ? 'Đang đăng xuất…' : 'Đang mở trang…'}
    </div>
  </div>;
}

function studentProfile(profile: any) {
  const name = profile.displayName || profile.name || 'Học sinh';
  return { id: profile.id || profile.userId, userId: profile.userId || profile.id, role: profile.role, active: true,
    name: typeof name === 'string' && !name.includes('@') ? name : 'Học sinh',
    grade: profile.gradeLevel || profile.grade, gradeLevel: profile.gradeLevel || profile.grade };
}
export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [signingOut, setSigningOut] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const photoRecovery = useSyncExternalStore(imageDraftPersistence.subscribe, imageDraftPersistence.getSnapshot, imageDraftPersistence.getSnapshot);
  const revision = useRef(0);
  const renderedRevision = revision.current;
  const router = useRouter();
  const pathname = usePathname();
  // The shared export is mounted under /study, while the standalone preview
  // can expose the same public onboarding screen at /welcome or /onboarding.
  // Keep both entry points public so an anonymous student can reach the real
  // login handoff without being held by the protected-route guard.
  const publicWelcome = /^(?:\/(?:study|learn))?\/(?:welcome|onboarding)\/?$/.test(pathname);
  const loginRoute = /^(?:\/(?:study|learn))?\/login\/?$/.test(pathname);
  const portal = typeof window !== 'undefined' && /^\/(?:study|learn)(?:\/|$)/.test(window.location.pathname);
  const resetSessionScope = useCallback((profile: any) => {
    if (!profile) clearMathGuideCheckpoint();
    const recovery = imageDraftPersistence.activate(profile?.id || profile?.userId);
    RecognitionService.clearCache();
    recognitionAnalyticsStore.setUserScope(profile?.id || profile?.userId);
    return recovery;
  }, []);
  const setSessionUser = useCallback((profile: any) => {
    const recovery = resetSessionScope(profile);
    setUser(profile);
    return recovery;
  }, [resetSessionScope]);
  useEffect(() => {
    const revalidate = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      if (portal && !studentSession.hasSession()) window.location.replace('/login');
      else window.location.reload();
    };
    window.addEventListener('pageshow', revalidate);
    return () => window.removeEventListener('pageshow', revalidate);
  }, [portal]);
  useEffect(() => {
    let active = true;
    let restoring = true;
    const current = revision.current;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    const restore = async () => {
      try {
        if (!active || current !== revision.current) return;
        if (!studentSession.hasSession()) {
          if (!publicWelcome) {
            if (portal) window.location.replace(loginRoute ? '/login' + window.location.search : '/login');
            else if (!loginRoute) router.replace('/login');
          }
          return;
        }
        const { data } = await apiClient.get('/me', { signal: controller.signal, timeout: 15000 });
        if (!active || current !== revision.current) return;
        if (data.role !== 'STUDENT' || data.active !== true) {
          await tokenStorage.clearTokens();
          if (portal) window.location.replace('/access-denied');
          return;
        }
        const profile = studentProfile(data);
        await tokenStorage.saveUser(profile);
        if (active && current === revision.current) setSessionUser(profile);
      } catch (error: any) {
        if (!active || current !== revision.current) return;
        await tokenStorage.clearTokens();
        setFailure(error?.response ? 'Phiên đăng nhập không còn hợp lệ. Vui lòng đăng nhập lại.' : 'Chưa kết nối được máy chủ. Vui lòng kiểm tra kết nối và đăng nhập lại.');
        if (portal) window.location.replace(error?.response ? '/login?session=expired' : '/login?connection=failed');
      } finally { restoring = false; clearTimeout(timer); if (active && current === revision.current) setIsLoading(false); }
    };
    void restore();
    const unsubscribe = sessionEvents.subscribe(reason => {
      revision.current++;
      setSessionUser(null);
      setIsLoading(false);
      if (portal) window.location.replace(reason === 'forbidden' ? '/access-denied' : restoring ? '/login?session=expired' : '/session-expired');
      else router.replace('/login');
    });
    return () => { active = false; unsubscribe(); controller.abort(); clearTimeout(timer); };
  }, [setSessionUser, portal, publicWelcome, loginRoute, router]);
  useEffect(() => {
    if (!portal && !isLoading && !user && !loginRoute && !publicWelcome) router.replace('/login');
  }, [portal, isLoading, user, loginRoute, publicWelcome, router]);
  useEffect(() => {
    if (loginRoute && user) router.replace('/(tabs)');
  }, [loginRoute, user, router]);
  useEffect(() => studentSession.onExternalChange(() => {
    revision.current++;
    return setSessionUser(null);
  }), [setSessionUser]);

  const logout = async () => {
    const current = ++revision.current;
    setSigningOut(true);
    const clearPhoto = portal ? resetSessionScope(null) : setSessionUser(null);
    recognitionDraftStore.clearDraft();
    await Promise.all([studentSession.logout(), clearPhoto]);
    if (current !== revision.current) return;
    if (portal) window.location.replace('/');
    else {
      setSigningOut(false);
      router.replace('/login');
    }
  };
  const refreshUser = async () => {
    const current = revision.current;
    const { data } = await apiClient.get('/me');
    if (current !== revision.current || data.role !== 'STUDENT' || data.active !== true) return;
    const profile = studentProfile(data);
    if (profile.id !== user?.id) return;
    await tokenStorage.saveUser(profile);
    if (current === revision.current) setUser(profile);
  };
  const changePassword = async (currentPassword: string, newPassword: string, signal?: AbortSignal) => {
    const current = renderedRevision;
    if (current !== revision.current || signal?.aborted) throw new Error('Phiên đăng nhập đã thay đổi.');
    const session = studentSession.getSessionId();
    if (current !== revision.current || signal?.aborted) throw new Error('Phiên đăng nhập đã thay đổi.');
    const config = { signal, _identity: session };
    const nextSession = await studentSession.establish('/student/profile/password', { currentPassword, newPassword }, config,
      () => current === revision.current && !signal?.aborted);
    if (current !== revision.current || signal?.aborted || studentSession.getSessionId() !== nextSession) throw new Error('Phiên đăng nhập đã thay đổi.');
    clearMathGuideCheckpoint();
    await imageDraftPersistence.activate(user?.id || user?.userId, false);
  };
  const canShowPage = user ? !portal || !loginRoute : !isLoading && (publicWelcome || (!portal && loginRoute));
  // Keep the protected router mounted until the Portal document replaces it.
  // Unmounting it during revocation makes Expo Router restore the Student index URL.
  const keepPageMounted = canShowPage && (signingOut ? portal : !photoRecovery.restoring);
  return <AuthContext.Provider value={{ user, isAuthenticated: user?.role === 'STUDENT' && user.active === true, isLoading, logout, refreshUser, changePassword }}>
    {keepPageMounted && <div hidden={signingOut} style={{ display: signingOut ? 'none' : 'contents' }}>{children}</div>}
    {(!keepPageMounted || signingOut) && (!canShowPage && failure && !signingOut ?
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, backgroundColor: COLORS.background }}>
        <Text style={{ fontFamily: FONTS.regular, color: COLORS.textSecondary }}>{failure}</Text>
        <Pressable accessibilityRole="button" onPress={() => window.location.replace('/login')}><Text>Đăng nhập lại</Text></Pressable>
      </View> : <StudentLoading signingOut={signingOut} />)}
  </AuthContext.Provider>;
};
