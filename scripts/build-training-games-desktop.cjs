// Reproduce the desktop update without editing node_modules or an external checkout.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const output = path.join(root, 'vendor/training-games');
const version = '0.1.32';
const baseline = 'mathvisionkid-training-games-0.1.27.tgz';
const baselineHash = 'e474b41a6da77060accd4a597a524971958166fc15738b5e183dbe8d91ea87d6';
const patchName = 'continuation-games-0.1.32.patch';
const filename = `mathvisionkid-training-games-${version}.tgz`;
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
assert.equal(hash(fs.readFileSync(path.join(output, baseline))), baselineHash, 'Baseline differs');
const temporaryRoot = path.resolve(os.tmpdir());
const stage = fs.mkdtempSync(path.join(temporaryRoot, 'mathvision-desktop-'));
try {
  cp.execFileSync('tar', ['-xzf', path.join(output, baseline), '-C', stage]);
  const pkg = path.join(stage, 'package');
  const manifestPath = path.join(pkg, 'MANIFEST.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  for (const file of manifest.files) assert.equal(hash(fs.readFileSync(path.join(pkg, file.file))), file.sha256, file.file);
  const patch = fs.readFileSync(path.join(output, patchName), 'utf8').replaceAll('\r\n', '\n');
  for (const [, relative] of patch.matchAll(/^\+\+\+ b\/(.+)$/gm)) {
    const target = path.resolve(pkg, relative);
    assert.ok(target.startsWith(pkg + path.sep), 'Patch path escaped package');
    if (fs.existsSync(target)) fs.writeFileSync(target, fs.readFileSync(target, 'utf8').replaceAll('\r\n', '\n'));
    if (!manifest.files.some(file => file.file === relative)) manifest.files.push({ file: relative });
  }
  const patchPath = path.join(stage, 'desktop.patch');
  fs.writeFileSync(patchPath, patch);
  cp.execFileSync('git', ['-c', 'core.autocrlf=false', 'apply', patchPath], {
    cwd: pkg, env: { ...process.env, GIT_CEILING_DIRECTORIES: stage },
  });
  manifest.version = version;
  manifest.baseline = { filename: baseline, sha256: baselineHash };
  manifest.patch = patchName;
  manifest.files.sort((a, b) => a.file.localeCompare(b.file, 'en'));
  for (const file of manifest.files) {
    const bytes = fs.readFileSync(path.join(pkg, file.file));
    file.bytes = bytes.length; file.sha256 = hash(bytes);
  }
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  const metadataPath = path.join(pkg, 'package.json');
  const metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf8'));
  metadata.version = version;
  fs.writeFileSync(metadataPath, JSON.stringify(metadata, null, 2) + '\n');
  const archivePath = path.join(output, filename);
  const build = process.argv.includes('--build');
  if (build && !fs.existsSync(archivePath)) cp.execFileSync('tar', ['-czf', archivePath, '-C', stage, 'package']);
  const receipt = { name: metadata.name, version, filename, sha256: hash(fs.readFileSync(archivePath)),
    bytes: fs.statSync(archivePath).size, sourceFiles: manifest.files.length, baseline: manifest.baseline,
    patch: patchName, files: manifest.files };
  // Existing versioned archives are immutable, even during an authoring build.
  const released = path.join(stage, 'released'); fs.mkdirSync(released);
  cp.execFileSync('tar', ['-xzf', archivePath, '-C', released]);
  cp.execFileSync('git', ['-c', 'core.autocrlf=false', 'diff', '--no-index', '--quiet', '--no-ext-diff', '--no-textconv', '--', 'package', 'released/package'], { cwd: stage });
  const receiptPath = path.join(output, 'PACKAGE_MANIFEST.json');
  if (build) fs.writeFileSync(receiptPath, JSON.stringify(receipt, null, 2) + '\n');
  else assert.deepEqual(JSON.parse(fs.readFileSync(receiptPath, 'utf8')), receipt, 'Package receipt differs');
  console.log(`Verified ${filename}: ${manifest.files.length} source files; baseline and desktop patch match.`);
} finally {
  assert.ok(path.resolve(stage).startsWith(temporaryRoot + path.sep) && path.basename(stage).startsWith('mathvision-desktop-'));
  fs.rmSync(stage, { recursive: true, force: true });
}
