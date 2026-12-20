import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { transpileModule, JsxEmit, ModuleKind, ScriptTarget } from 'typescript';

test('Google popup returns the OAuth token and clears the Firebase session even when credentials are missing', async () => {
  const app = { name: 'mathvision-social' };
  const auth = {};
  const persistence = {};
  let initialized = false;
  let signOuts = 0;
  let hasGoogleToken = true;
  class GoogleProvider {
    static credentialFromResult() { return { idToken: hasGoogleToken ? 'google-id-token' : null, accessToken: 'google-profile-token' }; }
  }
  const imports = {
    '@firebase/app': { getApps: () => initialized ? [app] : [], initializeApp: () => app },
    '@firebase/auth': {
      GoogleAuthProvider: GoogleProvider,
      inMemoryPersistence: persistence, browserPopupRedirectResolver: {}, getAuth: () => auth,
      initializeAuth: (value, options) => {
        assert.equal(value, app);
        assert.equal(options.persistence, persistence);
        initialized = true;
        return auth;
      },
      signInWithPopup: async (value, provider) => {
        assert.equal(value, auth);
        assert.ok(provider instanceof GoogleProvider);
        return {};
      },
      signOut: async () => { signOuts++; },
    },
    '../config/runtime': { firebaseConfig: {} },
  };
  const exports = {};
  const source = transpileModule(readFileSync(new URL('../src/services/socialAuth.ts', import.meta.url), 'utf8'), {
    compilerOptions: { module: ModuleKind.CommonJS },
  }).outputText;
  vm.runInNewContext(source, { exports, require: id => imports[id] });
  const credential = await exports.getGoogleCredential();
  assert.equal(credential.idToken, 'google-id-token');
  assert.equal(credential.profileAccessToken, 'google-profile-token');
  hasGoogleToken = false;
  await assert.rejects(exports.getGoogleCredential(), /Missing Google ID token/);
  assert.equal(signOuts, 2);
});

test('Google can be reopened before Firebase reports that the previous popup closed', async () => {
  const React = await import('react');
  const { JSDOM } = await import('jsdom');
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/login' });
  dom.window.matchMedia = () => ({ matches: true });
  const previousGlobals = [globalThis.window, globalThis.document, globalThis.IS_REACT_ACT_ENVIRONMENT];
  globalThis.window = dom.window;
  globalThis.document = dom.window.document;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const { createRoot } = await import('react-dom/client');

  const pending = [];
  const submissions = [];
  const requests = [];
  const root = createRoot(document.getElementById('root'));
  const h = React.createElement;
  const passthrough = ({ children }) => h('div', null, children);
  const mui = {
    Box: ({ component = 'div', children, onSubmit }) => h(component, { onSubmit }, children),
    Button: ({ children, disabled, onClick, type }) => h('button', { disabled, onClick, type }, children),
    TextField: ({ label, type, inputRef, onChange, onBlur, value, disabled }) =>
      h('label', null, label, h('input', { ref: inputRef, type, value, disabled, onChange, onBlur, readOnly: !onChange })),
  };
  const mockModules = {
    react: React,
    '@mui/material': new Proxy(mui, { get: (target, key) => target[key] ?? passthrough }),
    '@mui/icons-material/ExpandMore': { default: () => null },
    '@mui/icons-material/DeveloperMode': { default: () => null },
    'react-router-dom': { useNavigate: () => undefined, useSearchParams: () => [params] },
    '../services/authService': { authService: {
      loginWithGoogle: credential => {
        submissions.push(credential.idToken);
        return new Promise((resolve, reject) => requests.push({ resolve, reject }));
      },
    } },
    '../services/socialAuth': { getGoogleCredential: () => new Promise((resolve, reject) => pending.push({ resolve, reject })) },
    '../services/androidGoogleAuth': { hasAndroidGoogleAuthBridge: () => false },
    '../services/apiClient': { tokenStore: { hasTokens: () => false } },
    '../config/runtime': { appConfig: {}, googleConfigured: true, showDevTools: false },
    './studentAuth.css': {},
  };
  const params = new URLSearchParams();
  const exports = {};
  const source = transpileModule(readFileSync(new URL('../src/pages/LoginPage.tsx', import.meta.url), 'utf8'), {
    compilerOptions: { module: ModuleKind.CommonJS, jsx: JsxEmit.React, target: ScriptTarget.ES2020 },
  }).outputText;
  vm.runInNewContext(source, { exports, require: id => mockModules[id], AbortController, window, document });
  const button = label => [...document.querySelectorAll('button')].find(item => item.textContent.trim() === label);
  const press = label => React.act(async () => button(label).click());
  const google = 'Tiếp tục với Google';
  const cancel = 'Hủy đăng nhập Google';
  try {
    await React.act(async () => root.render(h(exports.LoginPage)));
    await press(google);
    assert.equal(pending.length, 1);

    // The operating-system popup can be gone while the Firebase promise is still pending.
    assert.equal(button(google).disabled, false);
    assert.equal(button('Đăng nhập').disabled, false);
    await press(google);
    assert.equal(pending.length, 2);
    await React.act(async () => pending[0].resolve({ idToken: 'obsolete-token' }));
    assert.deepEqual(submissions, []);

    await press(cancel);
    assert.equal(button(cancel), undefined);
    await React.act(async () => pending[1].resolve({ idToken: 'cancelled-token' }));
    assert.deepEqual(submissions, []);

    await press(google);
    await React.act(async () => pending[2].resolve({ idToken: 'current-token' }));
    assert.deepEqual(submissions, ['current-token']);
    assert.equal(button(google).disabled, true);
    await React.act(async () => requests[0].reject(new Error('temporary server failure')));
    assert.equal(button(google).disabled, false);

    await press(google);
    await React.act(async () => pending[3].reject(Object.assign(new Error(), { code: 'auth/popup-closed-by-user' })));
    assert.equal(button(google).disabled, false);
    assert.equal(button(cancel), undefined);
    assert.deepEqual(submissions, ['current-token']);

    await press(google);
    await React.act(async () => pending[4].reject(Object.assign(new Error(), { code: 'auth/popup-blocked' })));
    assert.match(document.body.textContent, /Trình duyệt đã chặn cửa sổ Google/);
    assert.equal(button(google).disabled, false);

    await press(google);
    await press('Quên mật khẩu?');
    await React.act(async () => pending[5].resolve({ idToken: 'left-login-view' }));
    assert.ok(button('Gửi mã xác nhận'));
    assert.deepEqual(submissions, ['current-token']);
  } finally {
    await React.act(async () => root.unmount());
    dom.window.close();
    [globalThis.window, globalThis.document, globalThis.IS_REACT_ACT_ENVIRONMENT] = previousGlobals;
  }
});
