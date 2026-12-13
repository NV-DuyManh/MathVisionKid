const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const cp = require('node:child_process');
const ts = require('typescript');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const packageRoot = path.dirname(path.dirname(path.dirname(require.resolve('@mathvisionkid/training-games/terrain-racing', { paths: [path.join(root, 'apps/student-mobile')] }))));
function loader() {
  const cache = new Map();
  function load(file) {
    file = [file, file + '.ts', path.join(file, 'index.ts')].find(p => fs.existsSync(p) && fs.statSync(p).isFile());
    assert.ok(file, 'Source module exists');
    if (cache.has(file)) return cache.get(file);
    if (file.endsWith('.json')) return JSON.parse(fs.readFileSync(file, 'utf8'));
    const exports = {}; cache.set(file, exports);
    const compiled = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText;
    vm.runInNewContext(compiled, { exports, require: relative => load(path.resolve(path.dirname(file), relative)) }, { filename: file });
    return exports;
  }
  return base => ({ ...load(path.join(base, 'games/terrain-racing/engine/simulation.ts')), ...load(path.join(base, 'games/terrain-racing/engine/world.ts')) });
}
const current = loader()(packageRoot);
const targets = [20, 20, 20, 20, 20];
const temporaryRoot = path.resolve(os.tmpdir());
const stage = fs.mkdtempSync(path.join(temporaryRoot, 'mathvision-chase-check-'));
try {
  cp.execFileSync('tar', ['-xzf', path.join(root, 'vendor/training-games/mathvisionkid-training-games-0.1.27.tgz'), '-C', stage]);
  const legacy = loader()(path.join(stage, 'package/src'));
  let old = legacy.initialSimulation(), mobile = current.initialSimulation();
  for (let frame = 0; frame < 10000 && old.phase !== 'victory'; frame++) {
    if (old.phase === 'question') { old = legacy.chooseSpeed(old, old.target, old.session); mobile = current.chooseSpeed(mobile, mobile.target, mobile.session); }
    old = legacy.advanceSimulation(old, .05, targets); mobile = current.advanceSimulation(mobile, .05, targets);
    const { policePlayer, ...unchanged } = mobile;
    assert.equal(JSON.stringify(unchanged), JSON.stringify(old), 'Touch simulation must match 0.1.27 frame by frame');
    assert.equal(JSON.stringify(current.worldAt(mobile)), JSON.stringify(legacy.worldAt(old)), 'Touch car poses and camera must match 0.1.27');
  }
  assert.equal(mobile.phase, 'victory'); assert.equal(mobile.stage, 5);
  let desktop = current.initialSimulation(1, 20, true), questions = 0;
  const finale = new Set();
  for (let frame = 0; frame < 10000 && desktop.phase !== 'victory'; frame++) {
    if (desktop.phase === 'question') { questions++; assert.ok(desktop.stage <= 5); desktop = current.chooseSpeed(desktop, desktop.target, desktop.session); }
    if (desktop.stage === 6) finale.add(desktop.phase);
    const w = current.worldAt(desktop);
    assert.ok(w.H > w.P, 'Police must chase the car ahead');
    for (const value of [w.H,w.P,w.C,w.hero.y,w.police.y]) assert.ok(Number.isFinite(value));
    assert.equal(current.advanceSimulation({ ...desktop, paused: true }, .05, targets).elapsed, desktop.elapsed, 'Pause freezes the same clock, including the finale');
    const next = current.advanceSimulation(desktop, .05, targets);
    if (desktop.stage === 5 && next.stage === 6)
      assert.ok(Math.abs(current.worldAt(next).H - w.H) < 20, 'The leading car must not teleport when the final lap starts');
    desktop = next;
  }
  assert.equal(questions, 5); assert.equal(desktop.phase, 'victory'); assert.equal(desktop.stage, 6); assert.equal(desktop.completed, 5);
  for (const phase of ['chase','collapse','targetJump','targetCrash','capture']) assert.ok(finale.has(phase), phase);
  for (const speed of [15,25]) {
    let s = current.initialSimulation(2,20,true);
    for (let frame=0;frame<1000&&s.phase!=='question';frame++) s=current.advanceSimulation(s,.05,targets);
    const chosen=current.chooseSpeed(s,speed,2);
    assert.equal(current.chooseSpeed(chosen,20,2),chosen,'Duplicate choice cannot overwrite the first answer');
    s=chosen;
    for (let frame=0;frame<1000&&s.phase!=='result';frame++) s=current.advanceSimulation(s,.05,targets);
    assert.equal(s.phase,'result'); assert.equal(s.completed,0); assert.equal(s.outcome,speed<20?'low':'high');
  }
  console.log('PASS: desktop police/five questions/final capture/pause/low-high failures; mobile matches 0.1.27 frame by frame.');
} finally {
  assert.ok(path.resolve(stage).startsWith(temporaryRoot + path.sep) && path.basename(stage).startsWith('mathvision-chase-check-'));
  fs.rmSync(stage,{recursive:true,force:true});
}
