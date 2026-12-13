const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const path = require('node:path');
const source = require.resolve('@mathvisionkid/training-games/race-to-finish', { paths: [path.resolve(__dirname, '../apps/student-mobile')] });
const motionPath = path.resolve(path.dirname(source), '../../games/race-to-finish/logic/diceMotion.ts');
const compiled = ts.transpileModule(fs.readFileSync(motionPath, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText;
const moduleExports = {};
vm.runInNewContext(compiled, { exports: moduleExports });
const { diceFaces, dicePose, DICE_SETTLE_MS } = moduleExports;

for (let value = 1; value <= 6; value++) {
  const settled = diceFaces(value, DICE_SETTLE_MS, false);
  const front = settled.reduce((best, face, index) => face.facing > settled[best].facing ? index : best, 0);
  assert.equal(front + 1, value, 'The clearest face must match the controller result');
  assert.equal(JSON.stringify(settled), JSON.stringify(diceFaces(value, 0, true)), 'Reduced motion shows the same final cube immediately');
  assert.equal(JSON.stringify(settled), JSON.stringify(diceFaces(value, 2500, false)), 'The reading period must hold a stable result');
  for (let elapsed = 0; elapsed <= DICE_SETTLE_MS; elapsed += 10) {
    const faces = diceFaces(value, elapsed, false);
    const visible = faces.filter(face => face.visible);
    assert.ok(visible.length >= 1 && visible.length <= 3, 'A solid cube exposes at most three faces');
    for (const face of visible) assert.doesNotMatch(face.transform, /NaN|Infinity/);
  }
}
assert.equal(dicePose(DICE_SETTLE_MS, false).height, 0);
assert.equal(dicePose(0, true).spin, 0);
console.log('Dice motion passed for all six results, stable landing and reduced motion.');
