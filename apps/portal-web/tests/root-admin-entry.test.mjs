import React, { act } from 'react';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { transpileModule, ModuleKind, JsxEmit } from 'typescript';

test('root renders Admin handoff only for a backend-verified admin profile', async () => {
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost:5172/' });
  const old = { window: globalThis.window, document: globalThis.document, IS_REACT_ACT_ENVIRONMENT: globalThis.IS_REACT_ACT_ENVIRONMENT };
  Object.assign(globalThis, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true });
  const require = createRequire(import.meta.url);
  let user = null;
  const imports = {
    'react-router-dom': { useOutletContext: () => ({ user }) },
    './LandingPage': { LandingPage: () => React.createElement('div', null, 'landing') },
    './AdminEntryPage': { AdminEntryPage: () => React.createElement('div', null, 'admin handoff') },
  };
  const exports = {};
  const source = transpileModule(readFileSync(new URL('../src/pages/RootPage.tsx', import.meta.url), 'utf8'), {
    compilerOptions: { module: ModuleKind.CommonJS, jsx: JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  vm.runInNewContext(source, { exports, require: id => imports[id] ?? require(id) });
  const root = require('react-dom/client').createRoot(dom.window.document.getElementById('root'));
  try {
    for (const [profile, expected] of [[null, 'landing'], [{ role: 'STUDENT' }, 'landing'], [{ role: 'TEACHER' }, 'landing'], [{ role: 'ADMIN' }, 'admin handoff']]) {
      user = profile;
      await act(async () => root.render(React.createElement(exports.RootPage)));
      assert.equal(dom.window.document.getElementById('root').textContent, expected);
    }
  } finally {
    await act(async () => root.unmount());
    Object.assign(globalThis, old);
    dom.window.close();
  }
});
