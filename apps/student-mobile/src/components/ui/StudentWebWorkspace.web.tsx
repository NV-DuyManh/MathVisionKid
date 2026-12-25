import React, { useContext, useEffect, useRef, useState } from 'react';
import { Link, usePathname, useRouter } from 'expo-router';
import type { Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useWindowDimensions } from 'react-native';
import { AuthContext } from '../../context/AuthContext';
import { foldLessonSearch, getPrimaryChapters, matchesPrimaryLesson, primaryGrade } from '../../data/primaryMathLessons';
import { STUDENT_WEB } from '../../constants/studentWebDesign';
import { loadLessons } from '../../features/tutoring/learningHistory';
import type { SavedLesson } from '../../features/tutoring/learningHistory';
import { StudentAvatar } from '../../features/student-profile/ProfileCards';
import { StudentWebProfileProvider, useStudentProfile } from '../../features/student-profile/useStudentProfile';
import { studentWorkspaceStyles } from './studentWorkspaceStyles.web';
import { loadSakuga, observeSakugaFeedback, playSakugaAction, playSakugaInput, playSakugaTooltip, releaseSakugaSlider, sakugaControls } from './sakugaControls.web';
import { isDesktopStudentWeb } from './useIsCompactStudentWeb';
import { PocketCalculator } from '../../features/calculator/PocketCalculator';

const destinations = [
  { path: '/', href: '/(tabs)', title: 'Trang chủ', icon: 'home-outline' },
  { path: '/lessons', href: '/(tabs)/lessons', title: 'Bài học', icon: 'book-outline' },
  { path: '/quiz', href: '/quiz', title: 'Câu đố', icon: 'clipboard-outline' },
  { path: '/games', href: '/games', title: 'Trò chơi', icon: 'game-controller-outline' },
  { path: '/achievements', href: '/(tabs)/achievements', title: 'Thành tích', icon: 'trophy-outline' },
  { path: '/saved', href: '/saved', title: 'Bài đã lưu', icon: 'bookmark-outline' },
  { path: '/profile', href: '/(tabs)/profile', title: 'Của em', icon: 'person-outline' },
] as const;
const primaryTabs = new Set(['/', '/lessons', '/achievements', '/profile']);
const workspace = /^\/(?:$|(?:lessons|achievements|profile|account|progress|saved|camera|privacy|crop|preview|processing|learning|recognition|results|quiz)(?:\/|$)|assessments(?:\/results\/[^/]+)?\/?$|games\/?$)/;

export function StudentWebWorkspace({ children }: React.PropsWithChildren) {
  const pathname = usePathname().replace(/^\/(?:study|learn)(?=\/|$)/, '') || '/';
  const { width } = useWindowDimensions();
  const auth = useContext(AuthContext);
  const owner = auth?.isAuthenticated && auth.user?.role === 'STUDENT' && auth.user?.active === true
    ? String(auth.user.id || auth.user.userId || '') : '';
  const gameRoute = /^\/games\/[^/]+\/?$/.test(pathname);
  const enabled = Boolean(owner) && (workspace.test(pathname) || (gameRoute && isDesktopStudentWeb(width)));
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!enabled || !root.current) return;
    void loadSakuga('progress').catch(() => {});
    return observeSakugaFeedback(root.current);
  }, [enabled]);
  return <StudentWebProfileProvider owner={owner}><div className="student-workspace" ref={root}
    onClickCapture={event => playSakugaAction(event.target)}
    onInputCapture={event => playSakugaInput(event.target)}
    onPointerUpCapture={event => releaseSakugaSlider(event.target)}
    onKeyUpCapture={event => releaseSakugaSlider(event.target)}
    onFocusCapture={event => { if (event.target.matches(':focus-visible')) playSakugaTooltip(event.target); }}
    onPointerOver={event => {
      const anchor = event.target instanceof Element ? event.target.closest('[data-sakuga-tip]') : null;
      if (event.pointerType !== 'touch' && anchor &&
          (!(event.relatedTarget instanceof Node) || !anchor.contains(event.relatedTarget))) playSakugaTooltip(anchor);
    }}
    onKeyDownCapture={event => {
      if (!event.repeat && (event.key === 'Enter' || event.key === ' ') &&
          event.target instanceof Element && event.target.closest(':is([role="button"], [role="checkbox"], [role="radio"]):not(button, input)')) {
        playSakugaAction(event.target);
      }
    }}>
    <style>{studentWorkspaceStyles}</style>
    <style>{sakugaControls}</style>
    {enabled && <a className="student-workspace-skip" href="#student-workspace-content">Đến nội dung chính</a>}
    {enabled && <WorkspaceSidebar pathname={pathname} />}
    <div className="student-workspace-main">
      {enabled && !gameRoute && <WorkspaceHeader owner={owner} pathname={pathname} />}
      <div className="student-workspace-page" id={enabled ? 'student-workspace-content' : undefined}
        role={enabled ? 'main' : undefined} tabIndex={enabled ? -1 : undefined}>{children}</div>
    </div>
  </div></StudentWebProfileProvider>;
}

function WorkspaceSidebar({ pathname }: { pathname: string }) {
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(() => {
    // The sidebar mounts after the browser has verified the student session.
    if (typeof window === 'undefined') return false;
    try { return window.sessionStorage.getItem('student-sidebar-collapsed') === 'true'; }
    catch { return false; }
  });
  function toggleSidebar() {
    const next = !collapsed;
    setCollapsed(next);
    try { window.sessionStorage.setItem('student-sidebar-collapsed', String(next)); } catch { /* Keep the in-page choice. */ }
  }
  const links = useRef<HTMLAnchorElement[]>([]);
  const section = '/' + pathname.split('/')[1];
  const inPrimaryTabs = primaryTabs.has(section);
  const activeTab = section === '/progress' || section === '/account' ? '/profile'
    : section === '/learning' ? '/lessons'
      : ['/camera', '/privacy', '/crop', '/preview', '/processing', '/recognition', '/results'].includes(section) ? '/' : section;
  function moveFocus(event: React.KeyboardEvent, index: number) {
    const count = destinations.length;
    const targets: Record<string, number> = {
      ArrowDown: (index + 1) % count, ArrowUp: (index + count - 1) % count, Home: 0, End: count - 1,
    };
    if (targets[event.key] === undefined) return;
    event.preventDefault();
    links.current[targets[event.key]]?.focus();
  }
  return <div className="student-workspace-rail">
    <button type="button" className="student-workspace-toggle" aria-label={collapsed ? 'Mở rộng menu' : 'Thu gọn menu'}
        aria-controls="student-workspace-nav" aria-expanded={!collapsed} onClick={toggleSidebar}>
      <span className="student-workspace-toggle-icon" aria-hidden="true">
        <Ionicons name="chevron-back" size={12} color={STUDENT_WEB.primary} />
      </span>
    </button>
    <aside className={`student-workspace-sidebar${collapsed ? ' is-collapsed' : ''}`}>
      <div className="student-workspace-brand">
        <Ionicons name="planet" size={32} color="#FFE07C" aria-hidden />
        <span>MathVision<span>Kid</span><small>Cùng em học Toán</small></span>
      </div>
      <div className="student-workspace-sidebar-scroll">
        <nav id="student-workspace-nav" aria-label="Điều hướng học sinh">
            {destinations.map((item, index) => <Link key={item.path} href={item.href as Href} asChild
              dismissTo={!inPrimaryTabs && primaryTabs.has(item.path)}>
              <a ref={element => { if (element) links.current[index] = element; }}
                aria-label={item.title} aria-current={activeTab === item.path ? 'page' : undefined}
                onFocus={() => { if (inPrimaryTabs && activeTab !== item.path) router.prefetch(item.href); }}
                onMouseEnter={() => { if (inPrimaryTabs && activeTab !== item.path) router.prefetch(item.href); }}
                title={collapsed ? item.title : undefined} onKeyDown={event => moveFocus(event, index)}>
                <Ionicons name={item.icon} size={22} color="#FFFFFF" aria-hidden /><span>{item.title}</span>
              </a>
            </Link>)}
        </nav>
        <div className="student-workspace-companion">
          <Link href={{ pathname: '/account', params: { section: 'privacy' } }} asChild><a className="student-workspace-safety" aria-label="Học vui, an toàn" title={collapsed ? 'Học vui, an toàn' : undefined}>
            <Ionicons name="shield-checkmark-outline" size={23} color={STUDENT_WEB.gold} aria-hidden />
            <span><strong>Học vui, an toàn</strong><small>Bảo vệ thông tin cá nhân</small></span>
          </a></Link>
        </div>
      </div>
    </aside>
  </div>;
}

type Panel = 'search' | 'notifications';
function WorkspaceHeader({ owner, pathname }: { owner: string; pathname: string }) {
  const { width } = useWindowDimensions();
  const showCalculator = /^\/learning\/math-guide\/?$/.test(pathname) && isDesktopStudentWeb(width);
  const { value: profile } = useStudentProfile(owner);
  const [query, setQuery] = useState('');
  const [panel, setPanel] = useState<Panel | null>(null);
  const [saved, setSaved] = useState<SavedLesson[]>([]);
  const header = useRef<HTMLElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const notification = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (panel !== 'search') return;
    let active = true;
    void loadLessons(owner).then(rows => { if (active) setSaved(rows); }).catch(() => {});
    return () => { active = false; };
  }, [owner, panel]);
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k' || !search.current?.offsetWidth) return;
      event.preventDefault();
      search.current.focus();
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, []);
  useEffect(() => {
    if (!panel) return;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !header.current?.contains(event.target)) setPanel(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.key !== 'Escape' || !(document.activeElement && header.current?.contains(document.activeElement))) return;
      event.preventDefault();
      setPanel(null);
      ({ search, notifications: notification }[panel].current)?.focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [panel]);
  const keyword = foldLessonSearch(query);
  const currentGrade = primaryGrade(profile?.gradeLevel);
  const results = keyword && currentGrade
    ? getPrimaryChapters(currentGrade).flatMap(chapter =>
      chapter.lessons.filter(lesson => matchesPrimaryLesson(chapter, lesson, keyword))).slice(0, 5) : [];
  const savedResults = keyword ? saved.filter(lesson => foldLessonSearch(lesson.problemText).includes(keyword)).slice(0, 3) : [];
  const searchOpen = panel === 'search' && Boolean(keyword);
  const close = () => setPanel(null);
  const selectResult = () => { close(); setQuery(''); };
  const activate = (next: Panel) => setPanel(value => value === next ? null : next);
  return <header className="student-workspace-topbar" ref={header}
    onBlur={event => { if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) close(); }}>
    <form className="student-workspace-search" role="search" aria-label="Tìm bài học"
      onSubmit={event => { event.preventDefault(); if (keyword) header.current?.querySelector<HTMLAnchorElement>('[data-all-lessons]')?.click(); }}>
      <Ionicons name="search-outline" size={20} color={STUDENT_WEB.primary} aria-hidden />
      <input ref={search} type="search" autoComplete="off" aria-label="Tìm bài học, chủ đề" placeholder="Tìm bài học, chủ đề, bài đã lưu..." aria-keyshortcuts="Control+K Meta+K"
        maxLength={100} value={query} onFocus={() => setPanel('search')} onChange={event => { setQuery(event.target.value); setPanel('search'); }} />
      <kbd aria-hidden>Ctrl + K</kbd>
      {searchOpen && <div className="student-workspace-popover student-workspace-search-results">
        {!results.length && !savedResults.length && <p role="status">Chưa tìm thấy bài học phù hợp.</p>}
        {results.map(lesson => <Link key={lesson.id} href={{ pathname: '/(tabs)/lessons', params: { lesson: lesson.id } }} asChild>
          <a onClick={selectResult}>{lesson.title}</a>
        </Link>)}
        {savedResults.map(lesson => <Link key={lesson.id} href={{ pathname: '/learning/math-guide', params: { lessonId: lesson.id, problemText: lesson.problemText, workText: lesson.workText, reflection: lesson.reflection } }} asChild>
          <a onClick={selectResult}>Đã lưu · {lesson.problemText.slice(0, 90)}</a>
        </Link>)}
        <Link href={{ pathname: '/(tabs)/lessons', params: { q: query.trim() } }} asChild>
          <a data-all-lessons onClick={selectResult}>Xem kết quả trong Bài học</a>
        </Link>
      </div>}
    </form>
    <div className="student-workspace-tools">
      {showCalculator && <WorkspaceCalculator />}
      <div className="student-workspace-anchor">
        <button ref={notification} type="button" className="student-workspace-icon" aria-label="Thông báo"
          aria-expanded={panel === 'notifications'} onClick={() => activate('notifications')}>
          <Ionicons name="notifications-outline" size={22} color={STUDENT_WEB.primary} aria-hidden />
        </button>
        {panel === 'notifications' && <div className="student-workspace-popover">
          <strong>Thông báo học tập</strong><p>Chưa có thông báo mới.</p>
          <Link href="/(tabs)/lessons" onPress={close}>Xem bài học</Link>
        </div>}
      </div>
      <Link href="/(tabs)/achievements" asChild><a className="student-workspace-icon" aria-label="Xem thành tích của em" data-sakuga-tip="Thành tích">
        <Ionicons name="trophy-outline" size={22} color={STUDENT_WEB.primary} aria-hidden />
      </a></Link>
      {profile && <Link href="/(tabs)/achievements" asChild>
        <a className="student-workspace-stars"><Ionicons name="star" size={18} color="#956300" aria-hidden />{profile.stars} sao</a>
      </Link>}
      {profile ? <Link href="/(tabs)/profile" asChild><a className="student-workspace-icon" aria-label="Mở trang Của em" data-sakuga-tip="Của em" onClick={close}>
        <StudentAvatar id={profile.avatar} photo={profile.avatarPhoto} size={36} />
      </a></Link> : <span className="student-workspace-icon" style={{ visibility: 'hidden' }} aria-hidden="true" />}
    </div>
  </header>;
}

function WorkspaceCalculator() {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return <>
    <button ref={trigger} type="button" className="student-workspace-icon" aria-label="Mở máy tính bỏ túi"
      aria-haspopup="dialog" onClick={() => setOpen(true)}>
      <Ionicons name="calculator-outline" size={22} color={STUDENT_WEB.primary} aria-hidden />
    </button>
    <PocketCalculator visible={open} onClose={() => {
      setOpen(false);
      trigger.current?.focus();
    }} />
  </>;
}
