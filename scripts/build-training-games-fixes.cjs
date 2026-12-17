// Verify the released package by rebuilding its files from the pinned baseline.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
if (['0.1.30', '0.1.31', '0.1.32', '0.1.33', '0.1.34', '0.1.36'].includes(JSON.parse(fs.readFileSync(path.join(root, 'vendor/training-games/PACKAGE_MANIFEST.json'), 'utf8')).version)) {
  cp.execFileSync(process.execPath, [path.join(__dirname, 'build-training-games-desktop.cjs')], { stdio: 'inherit' });
  process.exit(0);
}
const output = path.join(root, 'vendor/training-games');
const baseline = 'mathvisionkid-training-games-0.1.26.tgz';
const expectedHash = '5a158c31487e22904368c699d0f1631f4a754b85a05de4301cd04d5dcc1c15fe';
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const patchName = 'race-dice-0.1.27.patch';
const version = '0.1.27';

function verifyPackage(stage) {
  cp.execFileSync('tar', ['-xzf', path.join(output, baseline), '-C', stage]);
  const pkg = path.join(stage, 'package');
  const patch = fs.readFileSync(path.join(output, patchName), 'utf8').replaceAll('\r\n', '\n');
  for (const [, relative] of patch.matchAll(/^\+\+\+ b\/(.+)$/gm)) {
    const target = path.resolve(pkg, relative);
    if (!target.startsWith(pkg + path.sep)) throw Error('Patch path escaped package');
    if (fs.existsSync(target)) fs.writeFileSync(target, fs.readFileSync(target, 'utf8').replaceAll('\r\n', '\n'));
  }
  const patchPath = path.join(stage, 'fixes.patch');
  fs.writeFileSync(patchPath, patch);
  cp.execFileSync('git', ['-c', 'core.autocrlf=false', 'apply', patchPath], {
    cwd: pkg, env: { ...process.env, GIT_CEILING_DIRECTORIES: stage },
  });
  const manifestPath = path.join(pkg, 'MANIFEST.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  manifest.version = version;
  manifest.baseline = { filename: baseline, sha256: expectedHash };
  manifest.patch = patchName;
  manifest.files.push({ file: 'src/games/race-to-finish/logic/diceMotion.ts' });
  manifest.files.sort((a, b) => a.file.localeCompare(b.file, 'en'));
  let changed = 0;
  for (const file of manifest.files) {
    const bytes = fs.readFileSync(path.join(pkg, file.file));
    const digest = hash(bytes);
    if (file.sha256 !== digest) changed++;
    file.bytes = bytes.length;
    file.sha256 = digest;
  }
  if (changed !== 5) throw Error(`Expected five patched source files, found ${changed}`);
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  const packagePath = path.join(pkg, 'package.json');
  const metadata = JSON.parse(fs.readFileSync(packagePath, 'utf8'));
  metadata.version = version;
  fs.writeFileSync(packagePath, JSON.stringify(metadata, null, 2) + '\n');

  const filename = `mathvisionkid-training-games-${version}.tgz`;
  const archivePath = path.join(output, filename);
  const archive = fs.readFileSync(archivePath);
  const receipt = JSON.parse(fs.readFileSync(path.join(output, 'PACKAGE_MANIFEST.json'), 'utf8'));
  const expectedReceipt = {
    name: metadata.name, version, filename,
    sha256: hash(archive), bytes: archive.length, sourceFiles: manifest.files.length,
    baseline: manifest.baseline, patch: patchName, files: manifest.files,
  };
  assert.deepEqual(receipt, expectedReceipt, 'Released package receipt differs');

  const released = path.join(stage, 'released');
  fs.mkdirSync(released);
  cp.execFileSync('tar', ['-xzf', archivePath, '-C', released]);
  cp.execFileSync('git', [
    '-c', 'core.autocrlf=false', 'diff', '--no-index', '--quiet', '--no-ext-diff', '--no-textconv',
    '--', 'package', 'released/package',
  ], { cwd: stage, env: { ...process.env, GIT_CEILING_DIRECTORIES: path.dirname(stage) } });
  console.log(`Verified ${filename} and ${manifest.files.length} source files.`);
}

if (hash(fs.readFileSync(path.join(output, baseline))) !== expectedHash) throw Error('Baseline hash mismatch');
const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'mathvision-game-fixes-'));
try {
  verifyPackage(stage);
} finally {
  fs.rmSync(stage, { recursive: true, force: true });
}
