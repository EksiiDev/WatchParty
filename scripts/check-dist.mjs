#!/usr/bin/env node
/**
 * Release & MV3 CSP sanity verifier for dist/.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

const DIST = resolve(process.cwd(), 'dist');
const errors = [];

function mustExist(relPath) {
  const full = resolve(DIST, relPath);
  if (!existsSync(full)) {
    errors.push(`Missing required dist file: ${relPath}`);
    return null;
  }
  return full;
}

const manifestPath = mustExist('manifest.json');
mustExist('background.js');
mustExist('content.js');
mustExist('main-hook.js');
mustExist('player.html');
mustExist('popup.html');
mustExist('vendor/hls.worker.js');
mustExist('icons/icon-16.png');
mustExist('icons/icon-32.png');
mustExist('icons/icon-48.png');
mustExist('icons/icon-128.png');
mustExist('_locales/tr/messages.json');
mustExist('_locales/en/messages.json');

if (manifestPath) {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  if (manifest.manifest_version !== 3) {
    errors.push(`manifest_version must be 3, got ${manifest.manifest_version}`);
  }
  const csp = manifest.content_security_policy?.extension_pages ?? '';
  if (csp.includes('unsafe-eval')) {
    errors.push('CSP must not include unsafe-eval');
  }
}

for (const htmlFile of ['player.html', 'popup.html']) {
  const p = resolve(DIST, htmlFile);
  if (existsSync(p)) {
    const html = readFileSync(p, 'utf8');
    if (/src=["']https?:\/\//i.test(html)) {
      errors.push(`${htmlFile} references external script URL (violates MV3 CSP)`);
    }
  }
}

for (const script of ['content.js', 'main-hook.js', 'background.js']) {
  const p = resolve(DIST, script);
  if (existsSync(p)) {
    const raw = readFileSync(p);
    const gz = gzipSync(raw);
    console.log(
      `[check-dist] ${script}: ${(raw.length / 1024).toFixed(1)} KB raw / ${(gz.length / 1024).toFixed(1)} KB gzip`
    );
    if (script === 'content.js' && gz.length > 35 * 1024) {
      errors.push(`content.js gzip size exceeds 35 KB target (${(gz.length / 1024).toFixed(1)} KB)`);
    }
  }
}

const workerPath = resolve(DIST, 'vendor/hls.worker.js');
if (existsSync(workerPath)) {
  const size = statSync(workerPath).size;
  console.log(`[check-dist] vendor/hls.worker.js: ${(size / 1024).toFixed(1)} KB`);
}

if (errors.length > 0) {
  console.error('[check-dist] FAILED:');
  for (const e of errors) console.error('  -', e);
  process.exit(1);
}

console.log('[check-dist] PASSED — All MV3 assets, sizes, and CSP checks verified.');
