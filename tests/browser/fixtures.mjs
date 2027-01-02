import { readFileSync } from 'node:fs';
import { test as base, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { sites, apiOrigin, studentPort } from './sites.mjs';

export { expect, sites };
export const profile = role => ({
  userId: `fixture-${role}`, email: `${role.toLowerCase()}@example.test`,
  displayName: `Kiểm thử ${role}`, role, active: true, gradeLevel: 5,
  createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
});
export const makeStudentProfile = (overrides = {}) => ({
  displayName: 'Kiểm thử STUDENT', gradeLevel: 5, joinedAt: null, classrooms: [],
  avatar: 'star', leaderboardVisible: false, leaderboardNameHidden: true, leaderboardPhotoVisible: false, publicAlias: 'Hươu Sao', selectedTitle: null,
  privacyRevision: randomUUID(),
  stars: 1, rank: { name: 'Sắt III', masterStars: 0, progress: 1, goal: 3 },
  highestRank: 'Sắt III', position: null,
  stats: { lessons: 1, quizzes: 0, games: 0, days: 1, week: 1, month: 1, today: 1, streak: 1 },
  titles: [], history: [{ source: 'LESSON', completedAt: '2026-11-13T06:00:00Z', stars: 1 }],
  ...overrides,
});
const tokens = role => ({ accessToken: `fixture.${role}.access`, refreshToken: `fixture.${role}.refresh` });
const pageOf = content => ({ content, number: 0, size: 20, totalElements: content.length, totalPages: 1 });

const lessonSeed = JSON.parse(readFileSync(new URL(
  '../../backend/business-api/src/main/resources/catalog/primary-lessons-seed.json', import.meta.url,
)));
const publishedLessons = lessonSeed.lessons.map(lesson => ({
  ...lesson,
  publishedVersion: 1,
  practice: lesson.practice.map(item => ({ ...item, completionKey: JSON.stringify([lesson.lessonId, item.id]) })),
}));

// Production web bundles and browser storage/navigation are real. Only HTTP API
// responses are fixtures; this suite does not claim to verify backend RBAC.
export const test = base.extend({
  app: async ({ browserName, context }, use) => {
    const state = { requests: [], unexpected: [], errors: [], expired: false, classesDown: false, assignments: [], responses: new Map() };
    const tickets = new Map();
    const sessions = new Map();
    if (browserName === 'webkit') {
      // WebKit reports canceled XHRs during navigation as pageerrors even when JavaScript catches them.
      await context.exposeBinding('recordFixtureError', (_, message) => { state.errors.push(message); });
      await context.addInitScript(() => {
        window.addEventListener('error', event => {
          if (event instanceof ErrorEvent) void window.recordFixtureError(event.message);
        });
        window.addEventListener('unhandledrejection', event => {
          void window.recordFixtureError(String(event.reason));
        });
      });
    } else {
      const watch = page => page.on('pageerror', error => state.errors.push(error.message));
      context.pages().forEach(watch);
      context.on('page', watch);
    }
    let draining = false;
    const activeRoutes = new Set();
    const handleRoute = async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.protocol === 'blob:') return route.continue();
      const site = Object.values(sites).find(site => site.origin === url.origin);
      if (site && !url.pathname.startsWith('/api/v1/')) {
        const port = state.realStudent && url.pathname.startsWith('/study/') ? studentPort : site.port;
        // Retry only ECONNRESET on local keep-alive connections; HTTP failures
        // and missing assets still propagate to the browser assertions.
        const response = await route.fetch({ url: `http://127.0.0.1:${port}${url.pathname}${url.search}`, maxRetries: 2 });
        return route.fulfill({ response });
      }
      if (url.origin !== apiOrigin && !(site && url.pathname.startsWith('/api/v1/'))) {
        // No third-party calls or credentials: even fonts/social SDKs are offline.
        if (/^https:\/\/fonts\.(?:googleapis|gstatic)\.com\//.test(url.href)) return route.fulfill({ body: '', contentType: 'text/css' });
        state.unexpected.push(url.href);
        return route.abort('blockedbyclient');
      }
      const path = url.pathname.replace(/^\/api\/v1/, '');
      const method = request.method();
      const body = request.headers()['content-type']?.includes('application/json') ? request.postDataJSON() : null;
      const headers = await request.allHeaders();
      const client = headers['x-mathvision-web'];
      const sessionId = headers['x-mathvision-session'];
      const cookieName = `__Host-mvk_${client}_session`;
      const requestSecret = headers.cookie?.split('; ').find(value => value.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1);
      // WebKit omits Cookie from intercepted requests even when it stored Set-Cookie from the fixture.
      const secret = requestSecret ?? (browserName === 'webkit' && site
        ? (await context.cookies(url.origin)).find(cookie => cookie.name === cookieName)?.value : undefined);
      const session = sessions.get(sessionId);
      const role = client ? (session?.client === client && session.secret === secret ? session.role : undefined)
        : headers.authorization?.match(/^Bearer fixture\.(STUDENT|TEACHER|ADMIN)\.access$/)?.[1];
      const record = { method, path, body, role, origin: request.headers().origin, query: Object.fromEntries(url.searchParams) };
      state.requests.push(record);
      const json = (value, status = 200) => route.fulfill({ status, json: value,
        headers: { 'access-control-allow-origin': '*' } });
      const reject = (status = 401) => json({ error: { code: 'FIXTURE_REJECTED', message: 'Yêu cầu kiểm thử không hợp lệ.' } }, status);
      const establish = newRole => {
        if (!client) return json(tokens(newRole));
        if (client !== 'portal' && client.toUpperCase() !== newRole) return reject(403);
        if (role) sessions.delete(sessionId);
        const id = randomUUID();
        const browserSecret = secret || randomUUID();
        sessions.set(id, { client, secret: browserSecret, role: newRole });
        return route.fulfill({ status: 200, json: { sessionId: id }, headers: {
          'set-cookie': `${cookieName}=${browserSecret}; Path=/; Secure; HttpOnly; SameSite=Strict`,
        } });
      };
      if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: {
        'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization,content-type',
        'access-control-allow-methods': 'GET,POST,PATCH,DELETE,OPTIONS',
      } });
      if (path === '/auth/login' && method === 'POST') {
        const loginRole = body.email.split('@')[0].toUpperCase();
        return ['STUDENT', 'TEACHER', 'ADMIN'].includes(loginRole) && body.password === 'synthetic-password'
          ? establish(loginRole) : reject();
      }
      if (path === '/auth/refresh') return state.expired ? reject() : json(tokens(body.refreshToken.split('.')[1]));
      if (path === '/auth/logout') {
        if (client && role) {
          for (const [id, matching] of sessions) if (matching.role === role) sessions.delete(id);
        }
        return json({});
      }
      const respond = state.responses.get(`${method} ${path}`);
      if (path.startsWith('/auth/') && respond) return respond({ body, json, reject, route, establish });
      if (path === '/auth/sso/ticket') {
        if (!role || role !== body.targetApp) return reject(403);
        const code = `ticket-${role}`;
        tickets.set(code, role);
        return json({ code, targetApp: role, expiresIn: 30 });
      }
      if (path === '/auth/sso/exchange') {
        const ticketRole = tickets.get(body.code);
        if (!ticketRole || ticketRole !== body.targetApp) return reject(403);
        tickets.delete(body.code);
        return establish(ticketRole);
      }
      if (state.expired || !role) return reject();
      if (path === '/me' || path === '/teacher/me') return json(state.realStudent && role === 'STUDENT'
        ? { ...profile(role), gradeLevel: state.studentProfile?.gradeLevel ?? 5, displayName: state.studentProfile?.displayName ?? profile(role).displayName, userId: '550e8400-e29b-41d4-a716-446655440000' } : profile(role));
      if (state.realStudent && path.startsWith('/student/profile')) {
        state.studentProfile ??= makeStudentProfile();
        if (path === '/student/profile/password') return body.currentPassword === 'incorrect-password'
          ? json({ error: { code: 'PASSWORD_CURRENT_INVALID' } }, 400) : establish('STUDENT');
        const ownerProfile = () => {
          const current = state.studentProfile;
          if (typeof current.useDefaultAvatar !== 'boolean') return current;
          return { ...current, avatarPhoto: current.useDefaultAvatar ? null : current.avatarPhoto,
            hasSavedAvatarPhoto: Boolean(current.avatarPhoto) };
        };
        if (path === '/student/profile/photo' && method === 'PUT') {
          const bytes = request.postDataBuffer();
          const start = bytes.indexOf('\r\n\r\n') + 4, end = bytes.lastIndexOf('\r\n--');
          state.studentProfile.leaderboardPhotoVisible = false;
          state.studentProfile.privacyRevision = randomUUID();
          state.studentProfile.avatarPhoto = `data:image/png;base64,${bytes.subarray(start, end).toString('base64')}`;
          if (typeof state.studentProfile.useDefaultAvatar === 'boolean') state.studentProfile.useDefaultAvatar = false;
        }
        if (path === '/student/profile' && method === 'PUT') {
          const { privacyRevision, removePhoto, useDefaultAvatar, ...changes } = body;
          const current = state.studentProfile;
          const avatarSourceChanged = useDefaultAvatar != null && useDefaultAvatar !== Boolean(current.useDefaultAvatar);
          const visible = changes.leaderboardVisible ?? current.leaderboardVisible;
          const expands = (visible && !current.leaderboardVisible)
            || (changes.leaderboardNameHidden === false && current.leaderboardNameHidden)
            || (changes.leaderboardPhotoVisible === true && (!current.leaderboardPhotoVisible || !visible || removePhoto));
          const conflict = () => json({ error: { code: 'PROFILE_PRIVACY_CONFLICT' } }, 409);
          if (privacyRevision != null && privacyRevision !== current.privacyRevision) return conflict();
          if ((useDefaultAvatar != null || changes.leaderboardShareAllGrades != null) && !privacyRevision) return conflict();
          if (avatarSourceChanged && (removePhoto || (useDefaultAvatar === false && !current.avatarPhoto))) return conflict();
          if (expands && !privacyRevision) {
            const leaving = changes.leaderboardVisible === false && current.leaderboardVisible;
            const hidingName = changes.leaderboardNameHidden === true && !current.leaderboardNameHidden;
            const hidingPhoto = changes.leaderboardPhotoVisible === false && current.leaderboardPhotoVisible;
            if (!leaving && !hidingName && !hidingPhoto && !removePhoto) return conflict();
            if (leaving) current.leaderboardVisible = false;
            if (hidingName) current.leaderboardNameHidden = true;
            if (removePhoto) current.avatarPhoto = null;
            if (leaving || hidingPhoto || removePhoto) current.leaderboardPhotoVisible = false;
            current.privacyRevision = randomUUID();
            return json(ownerProfile());
          }
          if (changes.leaderboardPhotoVisible === true && (!visible || removePhoto || !current.avatarPhoto
            || avatarSourceChanged || (useDefaultAvatar ?? current.useDefaultAvatar))) {
            return conflict();
          }
          const privacyChanged = ['displayName', 'leaderboardVisible', 'leaderboardNameHidden', 'leaderboardPhotoVisible', 'leaderboardShareAllGrades']
            .some(field => changes[field] !== undefined && changes[field] !== current[field]);
          Object.assign(current, changes);
          if (useDefaultAvatar != null) current.useDefaultAvatar = useDefaultAvatar;
          if (removePhoto) current.avatarPhoto = null;
          if (removePhoto || avatarSourceChanged || !visible) current.leaderboardPhotoVisible = false;
          if (!visible) current.leaderboardNameHidden = true;
          if (current.leaderboardShareAllGrades && (!visible || (current.leaderboardNameHidden && !current.leaderboardPhotoVisible))) {
            current.leaderboardShareAllGrades = false;
          }
          if (privacyChanged || removePhoto || avatarSourceChanged) current.privacyRevision = randomUUID();
        }
        if (state.legacyStudentProfile) {
          const { privacyRevision: _legacy, ...profile } = ownerProfile();
          return json(profile);
        }
        return json(ownerProfile());
      }
      if (state.realStudent && path === '/student/leaderboard') return json({ entries: [], ownPosition: null, gradeLevel: url.searchParams.get('allGrades') === 'true' ? null : state.studentProfile?.gradeLevel ?? 5 });
      if (state.realStudent && path === '/student/quizzes/pending-count') return json({ pendingCount: 0, totalStars: 0 });
      if (state.realStudent && path === '/student/quizzes') return json({ items: [], page: 0, totalPages: 0, totalElements: 0 });
      if (path.startsWith('/teacher/') && role !== 'TEACHER') return reject(403);
      if (path.startsWith('/admin/') && role !== 'ADMIN') return reject(403);
      if (respond) return respond({ body, json, reject, route, query: record.query });
      if (method === 'GET' && (path === '/student/lessons' || path.startsWith('/student/lessons/'))) {
        if (role !== 'STUDENT') return reject(403);
        if (path !== '/student/lessons') {
          const lesson = publishedLessons.find(item => item.lessonId === decodeURIComponent(path.slice('/student/lessons/'.length)));
          return lesson ? json(lesson) : reject(404);
        }
        const gradeLevel = Number(url.searchParams.get('gradeLevel'));
        const chapters = lessonSeed.chapters.filter(chapter => chapter.gradeLevel === gradeLevel).map(chapter => ({
          ...chapter,
          lessons: publishedLessons.filter(item => item.chapterId === chapter.chapterId),
        }));
        return json({ gradeLevel, chapters });
      }
      if ((role === 'STUDENT' && path === '/student/grade') || (role === 'ADMIN' && /^\/admin\/users\/[^/]+\/grade$/.test(path))) {
        const grade = state.studentProfile?.gradeLevel ?? 5;
        return json({ gradeLevel: grade, revision: '17679894-4edb-4151-8778-64b7e2c70f98', academicYear: '2026-2027',
          nextGrade: grade < 5 ? grade + 1 : null, canPromote: grade < 5, blockedReason: grade === 5 ? 'GRADE_MAXIMUM' : null,
          nextEligibleAt: null, history: [] });
      }
      if (role === 'STUDENT' && path === '/student/parent-control/status' && method === 'GET')
        return json({ pinConfigured: false, dailyLimitReached: false, dailyLimitConfigured: false, activityVerified: true });
      if (role === 'STUDENT' && path === '/student/app-usage/game-status' && method === 'GET')
        return json({ gameLimitReached: false });
      if (role === 'STUDENT' && path === '/student/app-usage/game-heartbeat' && method === 'POST')
        return json({ remainingMillis: null, leaseMillis: body.active ? 10000 : 0, gameLimitReached: false });
      if (role === 'STUDENT' && path === '/student/app-usage/heartbeat' && method === 'POST') {
        expect(Object.keys(body ?? {}).sort()).toEqual(['active', 'connectionId']);
        expect(typeof body.active).toBe('boolean');
        expect(body.connectionId).toMatch(/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i);
        return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } });
      }
      if (path === '/teacher/dashboard') return json({ todayTotal: 0, processedCount: 0, reviewRequiredCount: 0, recentBatches: [] });
      if (path === '/teacher/classes') return state.classesDown ? reject(503) : json([{ classId: 'class-5a', name: '5A', studentCount: 2 }]);
      if (path === '/teacher/assignments' && method === 'POST') {
        const assignment = { ...body, assignmentId: 'assignment-1' };
        state.assignments.push(assignment);
        return json(assignment, 201);
      }
      if (path === '/teacher/assignments') return json(state.assignments);
      if (path === '/teacher/assignments/assignment-1') return json(state.assignments[0]);
      if (path === '/teacher/classes/class-5a') return json({ classId: 'class-5a', name: '5A', studentCount: 1, students: [profile('STUDENT')] });
      if (path === '/teacher/batches') return json([]);
      if (path === '/teacher/assessments' && method === 'GET') return json([]);
      if (/^\/teacher\/batches\/[^/]+\/review-summary$/.test(path) && method === 'GET') return json([]);
      if (path === '/admin/dashboard') return json({ totalStudents: 2, activeStudents: 1, disabledStudents: 1,
        totalTeachers: 1, activeTeachers: 1, disabledTeachers: 0, totalClasses: 1 });
      if (path === '/admin/dashboard/activity') {
        const length = Number(url.searchParams.get('days') ?? 30);
        return json({ days: Array.from({ length }, (_, i) => ({
          date: new Date(Date.UTC(2026, 11, 2 - length + i + 1)).toISOString().slice(0, 10),
          students: 0, teachers: 0, classes: 0,
        })) });
      }
      if (path === '/admin/dashboard/grades') return json({
        grades: Array.from({ length: 5 }, (_, i) => ({ grade: i + 1, students: 0, classes: 0 })),
      });
      if (path === '/admin/audit') return json(pageOf([]));
      if (path === '/admin/users') {
        let users = [profile('TEACHER'), { ...profile('STUDENT'), displayName: 'An kiểm thử', active: false }];
        if (url.searchParams.has('role')) users = users.filter(user => user.role === url.searchParams.get('role'));
        if (url.searchParams.has('active')) users = users.filter(user => String(user.active) === url.searchParams.get('active'));
        if (url.searchParams.has('query')) users = users.filter(user => user.displayName.includes(url.searchParams.get('query')));
        return json(pageOf(users));
      }
      state.unexpected.push(`${method} ${path}`);
      return reject(404);
    };
    await context.route('**/*', async route => {
      if (draining) return route.abort('aborted');
      const work = handleRoute(route);
      activeRoutes.add(work);
      try { await work; } finally { activeRoutes.delete(work); }
    });
    await use(state);
    // Unregistering first can cause Playwright to continue an intercepted
    // request while its proxy fetch is still running. Drain it before unroute.
    draining = true;
    await Promise.all(activeRoutes);
    await context.unrouteAll({ behavior: 'wait' });
    expect(state.unexpected, 'No unhandled fixture API or external network calls').toEqual([]);
    expect(state.errors, 'No uncaught browser errors').toEqual([]);
  },
});

export function workspaceHeading(page, role) {
  const name = role === 'ADMIN' ? 'Tổng quan hệ thống' : 'Tổng quan giảng dạy';
  return page.getByRole('heading', { name, exact: true });
}

export async function login(page, role) {
  await page.goto(`${sites.portal.origin}/login`);
  await page.getByRole('textbox', { name: 'Email', exact: true }).fill(`${role.toLowerCase()}@example.test`);
  await page.getByLabel(/^Mật khẩu/).fill('synthetic-password');
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  if (role !== 'STUDENT') {
    await expect(page).toHaveURL(`${sites[role.toLowerCase()].origin}/dashboard`);
    // URL changes before auth bootstrap and the responsive navigation render.
    await expect(workspaceHeading(page, role)).toBeVisible();
  }
}

export async function openNavigation(page, role) {
  const toggle = page.getByRole('button', { name: role === 'TEACHER' ? 'Mở điều hướng giáo viên' : 'Mở điều hướng quản trị' });
  if (await toggle.isVisible()) await toggle.click();
}
