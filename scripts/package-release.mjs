#!/usr/bin/env node
/**
 * Packages the built dist/ folder into a clean, reproducible Chromium extension ZIP
 * plus SHA-256 checksum for GitHub Releases (EksiiDev/WatchParty).
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const DIST = resolve(ROOT, 'dist');
const RELEASE_DIR = resolve(ROOT, 'release');

if (!existsSync(resolve(DIST, 'manifest.json'))) {
  console.error('[package-release] dist/manifest.json missing. Run `npm run build` first.');
  process.exit(1);
}

const pkg = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8'));
const version = process.env.RELEASE_VERSION || `v${pkg.version}`;
const zipName = `watchparty-${version}-chromium.zip`;
const zipPath = resolve(RELEASE_DIR, zipName);
const shaPath = resolve(RELEASE_DIR, `${zipName}.sha256`);

mkdirSync(RELEASE_DIR, { recursive: true });
rmSync(zipPath, { force: true });
rmSync(shaPath, { force: true });

if (process.platform === 'win32') {
  execFileSync(
    'powershell',
    [
      '-NoProfile',
      '-Command',
      `Compress-Archive -Path '${DIST}\\*' -DestinationPath '${zipPath}' -CompressionLevel Optimal`,
    ],
    { stdio: 'inherit' }
  );
} else {
  execFileSync('zip', ['-r', '-9', zipPath, '.'], { cwd: DIST, stdio: 'inherit' });
}

const bytes = readFileSync(zipPath);
const hash = createHash('sha256').update(bytes).digest('hex');
writeFileSync(shaPath, `${hash}  ${zipName}\n`, 'utf8');

console.log(`[package-release] Created ${zipPath} (${(bytes.length / 1024).toFixed(1)} KB)`);
console.log(`[package-release] SHA-256: ${hash}`);
