import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const rootDir = resolve(import.meta.dirname, '..');
const distDir = resolve(rootDir, 'dist');
const releaseDir = resolve(rootDir, 'release');

const pkg = JSON.parse(readFileSync(resolve(rootDir, 'package.json'), 'utf8'));
const publicManifest = JSON.parse(
  readFileSync(resolve(rootDir, 'public/manifest.json'), 'utf8')
);

if (pkg.version !== publicManifest.version) {
  throw new Error(
    `Version mismatch: package.json (${pkg.version}) !== public/manifest.json (${publicManifest.version})`
  );
}

const requiredDistFiles = [
  'manifest.json',
  'workbench.html',
  'background.js',
  'frame-sync.js',
  'touch-emulator.js',
  'icons/icon-16.png',
  'icons/icon-32.png',
  'icons/icon-48.png',
  'icons/icon-128.png',
];

for (const relPath of requiredDistFiles) {
  const fullPath = resolve(distDir, relPath);
  if (!existsSync(fullPath)) {
    throw new Error(`Missing required build artifact: dist/${relPath}`);
  }
}

mkdirSync(releaseDir, { recursive: true });

const archiveName = `modegrid-v${pkg.version}.zip`;
const archivePath = resolve(releaseDir, archiveName);
const checksumPath = `${archivePath}.sha256`;

rmSync(archivePath, { force: true });
rmSync(checksumPath, { force: true });

execFileSync('zip', ['-r', '-q', archivePath, '.', '-x', 'icons/icon.svg'], {
  cwd: distDir,
  stdio: 'inherit',
});

const archiveBytes = readFileSync(archivePath);
const sha256 = createHash('sha256').update(archiveBytes).digest('hex');
writeFileSync(checksumPath, `${sha256}  ${archiveName}\n`, 'utf8');

const sizeKb = (statSync(archivePath).size / 1024).toFixed(1);
console.log(`Packaged: release/${archiveName} (${sizeKb} KB)`);
console.log(`SHA-256:  ${sha256}`);
