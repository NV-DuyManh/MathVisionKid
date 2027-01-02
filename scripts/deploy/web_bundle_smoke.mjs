import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM, VirtualConsole } from 'jsdom';
import { transpileModule, ModuleKind, ScriptTarget } from 'typescript';

// Execute the actual built entry (including React, renderer and libraries) with HTTP fixtures only.
export async function checkWebBundle(dist, app, { checkLogout = false, checkAdminDetail } = {}) {
  const html = await readFile(new URL('index.html', dist), 'utf8');
  const entry = html.match(/<script\b[^>]*\bsrc="([^"]+)"/)?.[1];
  assert.ok(entry?.startsWith('/assets/'), 'Production HTML must reference its bundled entry.');
  const script = await readFile(new URL(entry.slice(1), dist), 'utf8');
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', error => {
    if (error.type === 'unhandled exception') errors.push(error.detail || error);
  });
  virtualConsole.on('error', (...args) => errors.push(args.join(' ')));
  const role = app === 'admin' ? 'ADMIN' : app === 'teacher' ? 'TEACHER' : 'STUDENT';
  const sessionId = 'production-session';
  const sessionKey = `mvk_${app}_web_session`;
  const profile = { userId: 'production-user', role, displayName: 'Production User', active: true };
  const url = `https://${app}.mathvision.example${app === 'portal' ? '/login' : '/auth/continue#sso=production-ticket'}`;
  const dom = new JSDOM('<div id="root"></div>', {
    url, runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole,
  });
  dom.window.Request = globalThis.Request;
  dom.window.AbortController = globalThis.AbortController;
  const calls = [];
  const navigation = [];
  const pendingDetails = [];
  let failDetails = false;
  const location = dom.window.location;
  Object.defineProperty(dom.window, 'location', { value: new Proxy({}, {
    get(_target, key) {
      if (key === 'replace' || key === 'assign') return address => navigation.push(address);
      const value = Reflect.get(location, key);
      return typeof value === 'function' ? value.bind(location) : value;
    },
    set(_target, key, value) {
      if (key === 'href') { navigation.push(value); return true; }
      return Reflect.set(location, key, value);
    },
  }) });
  if (app === 'portal') dom.window.localStorage.setItem(sessionKey, sessionId);
  dom.window.XMLHttpRequest = class {
    onloadend = null;
    readyState = 0;
    responseType = '';
    status = 200;
    statusText = 'OK';
    headers = new Map();
    open(method, address) { this.method = method; this.url = address; }
    setRequestHeader(name, value) { this.headers.set(name.toLowerCase(), value); }
    getAllResponseHeaders() { return 'content-type: application/json\r\n'; }
    abort() { this.onabort?.(); }
    send(body) {
      calls.push({ method: this.method, url: this.url, body, headers: this.headers });
      if (checkAdminDetail && this.url.endsWith(`/admin${checkAdminDetail}`)) {
        const fail = () => {
          this.status = 404;
          this.statusText = 'Not Found';
          this.responseText = JSON.stringify({ error: { message: 'Record not found' } });
          this.readyState = 4;
          dom.window.setTimeout(() => this.onloadend?.(), 0);
        };
        if (failDetails) fail();
        else pendingDetails.push(fail);
        return;
      }
      let data;
      if (this.url.endsWith('/auth/sso/exchange')) data = { sessionId };
      else if (this.url.endsWith('/me')) {
        if (this.headers.get('x-mathvision-web') === app
            && this.headers.get('x-mathvision-session') === sessionId
            && !this.headers.has('authorization')) data = profile;
        else {
          this.status = 401;
          this.statusText = 'Unauthorized';
          data = { message: 'Invalid Web session' };
        }
      }
      else if (this.url.includes('/admin/audit')) data = { content: [], totalPages: 0, totalElements: 0, number: 0, size: 6 };
      else if (this.url.endsWith('/admin/dashboard')) data = { totalStudents: 0, activeStudents: 0, disabledStudents: 0,
        totalTeachers: 0, activeTeachers: 0, disabledTeachers: 0, totalClasses: 0 };
      else if (this.url.endsWith('/teacher/classes')
          || this.url.endsWith('/teacher/batches') || this.url.endsWith('/teacher/assessments')) data = [];
      else data = { todayTotal: 0, processedCount: 0, reviewRequiredCount: 0, recentBatches: [] };
      this.responseText = JSON.stringify(data);
      this.readyState = 4;
      dom.window.setTimeout(() => this.onloadend?.(), 0);
    }
  };
  dom.window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
  try {
    // jsdom evaluates scripts rather than ESM; preserve only the entry's module URL metadata.
    const metadata = `(${JSON.stringify({ url: new URL(entry, dom.window.location.href).href })})`;
    const executable = transpileModule(script.replaceAll('import.meta', metadata), {
      compilerOptions: { module: ModuleKind.CommonJS, target: ScriptTarget.ESNext, allowJs: true },
      fileName: 'production-entry.js',
    }).outputText;
    // Entry exports can be shared with lazy features. Those features are checked in browser tests.
    dom.window.eval(`(function(exports) { ${executable}\n})({});`);
    const expectedPath = app === 'portal' ? '/login' : '/dashboard';
    for (let attempt = 0; attempt < 100 && errors.length === 0; attempt++) {
      if (app === 'portal' ? navigation.some(address => new URL(address, url).pathname === '/study/')
        : dom.window.location.pathname === expectedPath && dom.window.document.body.textContent.includes(profile.displayName)) break;
      await new Promise(resolve => setTimeout(resolve, 20));
    }
    assert.deepEqual(errors, [], 'Production rendering must not throw React dispatcher errors.');
    assert.equal(dom.window.location.pathname, expectedPath);
    assert.equal(dom.window.location.hash, '');
    if (app === 'portal') assert.equal(new URL(navigation[0], url).pathname, '/study/', 'Validated student must enter the shared learning app.');
    else assert.ok(dom.window.document.body.textContent.includes(profile.displayName), 'Authenticated application must render the returned profile.');
    assert.ok(calls.some(call => call.url.endsWith('/me') && call.headers.get('x-mathvision-session') === sessionId));
    if (app !== 'portal') assert.equal(calls.filter(call => call.url.endsWith('/auth/sso/exchange')).length, 1);
    if (app === 'teacher') {
      for (let attempt = 0; attempt < 100 && !dom.window.document.querySelector('.dashboard-metrics'); attempt++) {
        await new Promise(resolve => setTimeout(resolve, 20));
      }
      assert.ok(dom.window.document.querySelector('.dashboard-metrics'), 'Teacher dashboard metrics must finish loading.');
      assert.equal(dom.window.document.body.textContent.includes('Chưa tải được thống kê tổng quan'), false,
        'The production Teacher service must accept the actual backend dashboard DTO.');
      assert.deepEqual(errors, []);
    }
    if (checkAdminDetail) {
      assert.equal(app, 'admin');
      const document = dom.window.document;
      const waitFor = async predicate => {
        for (let attempt = 0; attempt < 200 && !predicate() && errors.length === 0; attempt++) {
          await new Promise(resolve => setTimeout(resolve, 20));
        }
        assert.deepEqual(errors, []);
        assert.ok(predicate(), 'Expected detail state must render in the production bundle.');
      };
      const menuButton = () => document.querySelector('button[aria-label="Mở điều hướng quản trị"]');
      const openMenu = async () => {
        assert.ok(menuButton(), 'Mobile navigation must remain available while detail data is unavailable.');
        menuButton().click();
        await waitFor(() => menuButton()?.getAttribute('aria-expanded') === 'true'
          && document.querySelector('nav[aria-label="Điều hướng quản trị"]'));
      };
      dom.window.history.pushState({}, '', checkAdminDetail);
      dom.window.dispatchEvent(new dom.window.PopStateEvent('popstate'));
      await waitFor(() => pendingDetails.length > 0 && document.querySelector('[role="status"][aria-label="Đang tải chi tiết"]'));
      await openMenu();
      document.querySelector('.MuiBackdrop-root').click();
      await waitFor(() => menuButton()?.getAttribute('aria-expanded') === 'false');
      failDetails = true;
      pendingDetails.splice(0).forEach(fail => fail());
      await waitFor(() => document.querySelector('[role="alert"]')?.textContent.includes('Không tìm thấy dữ liệu'));
      await openMenu();
      const dashboard = [...document.querySelectorAll('nav[aria-label="Điều hướng quản trị"] a')]
        .find(button => button.textContent.includes('Tổng quan'));
      assert.ok(dashboard, 'The drawer must expose a working way out of the failed detail page.');
      dashboard.click();
      await waitFor(() => dom.window.location.pathname === '/dashboard'
        && menuButton()?.getAttribute('aria-expanded') === 'false');
    }
    if (checkLogout) {
      const button = dom.window.document.querySelector('button[aria-label="Đăng xuất"]');
      assert.ok(button, 'Admin logout must be available.');
      button.click();
      for (let attempt = 0; attempt < 100 && navigation.length === 0; attempt++) {
        await new Promise(resolve => setTimeout(resolve, 20));
      }
      // Give auth-route effects time to expose a competing navigation after the first one.
      await new Promise(resolve => setTimeout(resolve, 50));
      assert.equal(navigation.length, 1, 'Logout must issue a single external navigation.');
      assert.equal(new URL(navigation[0]).pathname, '/logout');
      assert.equal(new URL(navigation[0]).searchParams.get('source'), 'admin');
      assert.equal(dom.window.localStorage.getItem(sessionKey), null);
      const revocations = calls.filter(call => call.url.endsWith('/auth/logout'));
      assert.equal(revocations.length, 1);
      assert.equal(revocations[0].headers.get('x-mathvision-session'), sessionId);
      assert.deepEqual(errors, []);
    }
  } finally {
    dom.window.close();
  }
}
