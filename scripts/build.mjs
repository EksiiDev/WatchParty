#!/usr/bin/env node
/**
 * WatchParty MV3 multi-entry production builder.
 * - Builds player.html & popup.html via Vite (React + Tailwind CSS + lazy engines)
 * - Bundles background.js (ESM), content.js (IIFE), main-hook.js (IIFE) via esbuild
 * - Copies locally packaged hls.worker.js, manifest.json, icons, and _locales
 */
import { build as viteBuild } from 'vite';
import * as esbuild from 'esbuild';
import { cpSync, existsSync, mkdirSync, copyFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';

const require = createRequire(import.meta.url);
const ROOT = process.cwd();
const DIST = resolve(ROOT, 'dist');
const WATCH = process.argv.includes('--watch');

function ensureIcons() {
  const icon128 = resolve(ROOT, 'extension/icons/icon-128.png');
  if (!existsSync(icon128)) {
    execFileSync(process.execPath, [resolve(ROOT, 'scripts/generate-icons.mjs')], {
      stdio: 'inherit',
    });
  }
}

function copyStaticAssets() {
  mkdirSync(resolve(DIST, 'vendor'), { recursive: true });

  // 1. Copy hls.js worker locally for strict MV3 CSP
  const hlsWorkerSrc = require.resolve('hls.js/dist/hls.worker.js');
  copyFileSync(hlsWorkerSrc, resolve(DIST, 'vendor/hls.worker.js'));

  // 2. Copy manifest, icons, and locales
  copyFileSync(resolve(ROOT, 'extension/manifest.json'), resolve(DIST, 'manifest.json'));
  cpSync(resolve(ROOT, 'extension/icons'), resolve(DIST, 'icons'), { recursive: true });
  cpSync(resolve(ROOT, 'extension/_locales'), resolve(DIST, '_locales'), { recursive: true });
}

async function buildExtensionScripts() {
  const common = {
    bundle: true,
    platform: 'browser',
    target: 'chrome120',
    minify: !WATCH,
    sourcemap: WATCH ? 'inline' : false,
    define: {
      'process.env.NODE_ENV': JSON.stringify(WATCH ? 'development' : 'production'),
    },
  };

  await Promise.all([
    esbuild.build({
      ...common,
      entryPoints: [resolve(ROOT, 'src/background/index.ts')],
      outfile: resolve(DIST, 'background.js'),
      format: 'esm',
      splitting: false,
    }),
    esbuild.build({
      ...common,
      entryPoints: [resolve(ROOT, 'src/content/index.ts')],
      outfile: resolve(DIST, 'content.js'),
      format: 'iife',
      splitting: false,
    }),
    esbuild.build({
      ...common,
      entryPoints: [resolve(ROOT, 'src/main/network-hook.ts')],
      outfile: resolve(DIST, 'main-hook.js'),
      format: 'iife',
      splitting: false,
    }),
  ]);
}

async function run() {
  const started = Date.now();
  ensureIcons();

  console.log('[build] Building React pages (player.html, popup.html) with Vite...');
  await viteBuild({
    configFile: resolve(ROOT, 'vite.config.ts'),
  });

  console.log('[build] Bundling MV3 background, content, and main-hook scripts with esbuild...');
  await buildExtensionScripts();

  console.log('[build] Copying manifest, icons, locales, and hls.worker.js...');
  copyStaticAssets();

  console.log(`[build] WatchParty built cleanly to dist/ in ${Date.now() - started}ms`);

  if (WATCH) {
    console.log('[build] Watching src/ and extension/ for changes...');
    const { watch } = await import('node:fs');
    let timer = null;
    const trigger = () => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        try {
          await viteBuild({ configFile: resolve(ROOT, 'vite.config.ts') });
          await buildExtensionScripts();
          copyStaticAssets();
          console.log('[build] Rebuilt WatchParty cleanly.');
        } catch (err) {
          console.error('[build] Rebuild error:', err);
        }
      }, 250);
    };
    watch(resolve(ROOT, 'src'), { recursive: true }, trigger);
    watch(resolve(ROOT, 'extension'), { recursive: true }, trigger);
  }
}

run().catch((err) => {
  console.error('[build] Fatal error:', err);
  process.exit(1);
});
