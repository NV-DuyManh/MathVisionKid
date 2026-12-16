import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react';
import { useFocusEffect, usePathname } from 'expo-router';
import { profileApi, type StudentProfile } from './profileApi';
import { onQuizChanged } from '../quiz/quizApi';
import { onGradeChanged } from './gradeApi';

type ProfileState = { value?: StudentProfile; failed?: boolean };
type ProfileResource = ProfileState & { retry: () => void; accept: (value: StudentProfile) => void };
const WebProfileContext = createContext<{ owner: string; profile: ProfileResource } | null>(null);
const tabRoutes = new Set(['/', '/lessons', '/achievements', '/profile', '/saved', '/quiz', '/games']);

export function StudentWebProfileProvider({ owner, children }: PropsWithChildren<{ owner: string }>) {
  const pathname = usePathname().replace(/^\/(?:study|learn)(?=\/|$)/, '').replace(/\/$/, '') || '/';
  const [result, setResult] = useState<(ProfileState & { owner: string })>();
  if (result && result.owner !== owner) setResult(undefined);
  const pending = useRef<AbortController | null>(null);
  const previousPath = useRef('');
  const refresh = useCallback(() => {
    if (!owner || pending.current) return;
    const request = new AbortController();
    pending.current = request;
    void profileApi.get(request.signal).then(value => {
      if (!request.signal.aborted) setResult({ owner, value });
    }).catch(() => {
      if (!request.signal.aborted) setResult(current => ({
        owner, value: current?.owner === owner ? current.value : undefined, failed: true,
      }));
    }).finally(() => {
      if (pending.current === request) pending.current = null;
    });
  }, [owner]);
  const accept = useCallback((value: StudentProfile) => {
    pending.current?.abort();
    pending.current = null;
    setResult({ owner, value });
  }, [owner]);
  useEffect(() => onGradeChanged(() => {
    pending.current?.abort();
    pending.current = null;
    refresh();
  }), [refresh]);
  useEffect(() => {
    if (!owner) return;
    const unsubscribe = onQuizChanged(completed => { if (completed) refresh(); });
    const onVisible = () => { if (document.visibilityState === 'visible') refresh(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      unsubscribe();
      document.removeEventListener('visibilitychange', onVisible);
      pending.current?.abort();
      pending.current = null;
      previousPath.current = '';
    };
  }, [owner, refresh]);
  useEffect(() => {
    const previous = previousPath.current;
    previousPath.current = pathname;
    if (!previous || pathname === '/account' || (!tabRoutes.has(previous) && tabRoutes.has(pathname))) refresh();
  }, [pathname, refresh]);
  const current = result?.owner === owner ? result : undefined;
  const shared = useMemo(() => ({ owner, profile: { value: current?.value, failed: current?.failed, retry: refresh, accept } }),
    [owner, current, refresh, accept]);
  return <WebProfileContext.Provider value={shared}>{children}</WebProfileContext.Provider>;
}

export function useStudentProfile(owner: string | undefined) {
  const web = useContext(WebProfileContext);
  const shared = owner && web?.owner === owner ? web.profile : undefined;
  const local = useFocusedStudentProfile(shared ? undefined : owner);
  return shared ?? local;
}

function useFocusedStudentProfile(owner: string | undefined): ProfileResource {
  const [result, setResult] = useState<{ owner: string; value?: StudentProfile; failed?: boolean }>();
  const [revision, setRevision] = useState(0);
  const active = useRef<AbortController | null>(null);
  useEffect(() => onGradeChanged(() => setRevision(value => value + 1)), []);
  useFocusEffect(useCallback(() => {
    if (!owner) return;
    const request = new AbortController();
    active.current = request;
    setResult(previous => previous?.owner === owner ? { owner, value: previous.value } : { owner });
    void profileApi.get(request.signal).then(value => {
      if (!request.signal.aborted) setResult({ owner, value });
    }).catch(() => {
      if (!request.signal.aborted) setResult(previous => ({
        owner,
        value: previous?.owner === owner ? previous.value : undefined,
        failed: true,
      }));
    });
    return () => {
      request.abort();
      if (active.current === request) active.current = null;
    };
    // The retry counter intentionally reloads the focused request.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [owner, revision]));
  const current = result?.owner === owner ? result : undefined;
  return {
    value: current?.value, failed: current?.failed, retry: () => setRevision(n => n + 1),
    accept(value: StudentProfile) {
      if (!owner || !active.current) return;
      active.current.abort();
      setResult({ owner, value });
    },
  };
}
