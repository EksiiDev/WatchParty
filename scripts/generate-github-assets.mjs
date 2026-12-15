#!/usr/bin/env node
/**
 * Generates WatchParty's GitHub hero banner (1280x420) and social preview card (1280x640)
 * using vercel/satori + @resvg/resvg-js with locally bundled IBM Plex fonts.
 * Strict adherence to DESIGN.md: matte broadcast charcoal, zero AI-slop gradients/glows.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';

const ROOT = process.cwd();
const OUT_DIR = resolve(ROOT, 'docs/assets');
mkdirSync(OUT_DIR, { recursive: true });

function loadFont(relPath) {
  return readFileSync(resolve(ROOT, relPath));
}

const fonts = [
  {
    name: 'IBM Plex Sans',
    data: loadFont('node_modules/@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-400-normal.woff'),
    weight: 400,
    style: 'normal',
  },
  {
    name: 'IBM Plex Sans',
    data: loadFont('node_modules/@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-500-normal.woff'),
    weight: 500,
    style: 'normal',
  },
  {
    name: 'IBM Plex Sans',
    data: loadFont('node_modules/@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-600-normal.woff'),
    weight: 600,
    style: 'normal',
  },
  {
    name: 'IBM Plex Sans',
    data: loadFont('node_modules/@fontsource/ibm-plex-sans/files/ibm-plex-sans-latin-700-normal.woff'),
    weight: 700,
    style: 'normal',
  },
  {
    name: 'IBM Plex Mono',
    data: loadFont('node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff'),
    weight: 400,
    style: 'normal',
  },
  {
    name: 'IBM Plex Mono',
    data: loadFont('node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff'),
    weight: 500,
    style: 'normal',
  },
  {
    name: 'IBM Plex Mono',
    data: loadFont('node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-600-normal.woff'),
    weight: 600,
    style: 'normal',
  },
];

function h(type, props, ...children) {
  const flat = children.flat().filter((c) => c !== null && c !== undefined && c !== false);
  return {
    type,
    props: {
      ...(props || {}),
      children: flat.length === 0 ? undefined : flat.length === 1 ? flat[0] : flat,
    },
  };
}

function WatchPartyMarkNode(size = 44) {
  return h(
    'svg',
    { width: size, height: size, viewBox: '0 0 36 36', fill: 'none' },
    h('rect', {
      x: '1',
      y: '1',
      width: '34',
      height: '34',
      rx: '8',
      fill: '#14171B',
      stroke: '#363C47',
      strokeWidth: '1.5',
    }),
    h('path', {
      d: 'M10 11.2c0-1.2 1.32-1.95 2.36-1.34l8.8 5.14a1.55 1.55 0 0 1 0 2.68l-8.8 5.14c-1.04.61-2.36-.14-2.36-1.34V11.2Z',
      fill: '#F1F3F5',
    }),
    h('path', {
      d: 'M23.5 13.4a5.6 5.6 0 0 1 0 9.2',
      stroke: '#E5484D',
      strokeWidth: '2.2',
      strokeLinecap: 'round',
    }),
    h('path', {
      d: 'M26.9 10.6a9.4 9.4 0 0 1 0 14.8',
      stroke: '#9BA3AF',
      strokeWidth: '2.0',
      strokeLinecap: 'round',
    })
  );
}

function OscilloscopeSvg(width = 384, height = 112) {
  return h(
    'svg',
    { width, height, viewBox: `0 0 ${width} ${height}`, fill: 'none' },
    // Subtle calibrated horizontal rules
    h('line', { x1: 0, y1: 16, x2: width, y2: 16, stroke: '#20242C', strokeWidth: 1 }),
    h('line', { x1: 0, y1: 48, x2: width, y2: 48, stroke: '#20242C', strokeWidth: 1 }),
    h('line', { x1: 0, y1: 80, x2: width, y2: 80, stroke: '#20242C', strokeWidth: 1 }),
    h('line', { x1: 0, y1: height - 4, x2: width, y2: height - 4, stroke: '#262A32', strokeWidth: 1 }),
    // Calibrated vertical ticks
    h('line', { x1: 96, y1: 0, x2: 96, y2: height - 4, stroke: '#1B1E25', strokeWidth: 1 }),
    h('line', { x1: 192, y1: 0, x2: 192, y2: height - 4, stroke: '#1B1E25', strokeWidth: 1 }),
    h('line', { x1: 288, y1: 0, x2: 288, y2: height - 4, stroke: '#1B1E25', strokeWidth: 1 }),
    // Latency trace (#E5484D) — crisp real-time telemetry curve
    h('path', {
      d: 'M0 44 L28 42 L56 45 L84 40 L112 39 L140 43 L168 38 L196 36 L224 39 L252 35 L280 37 L308 34 L336 36 L360 33 L384 35',
      stroke: '#E5484D',
      strokeWidth: 2.2,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
    }),
    // Forward buffer trace (#2EA043)
    h('path', {
      d: 'M0 72 L28 74 L56 70 L84 71 L112 69 L140 73 L168 68 L196 70 L224 67 L252 69 L280 66 L308 68 L336 65 L360 67 L384 66',
      stroke: '#2EA043',
      strokeWidth: 2,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
    })
  );
}

function buildLayout({ width, height, compact }) {
  const padX = compact ? 52 : 64;
  const padY = compact ? 40 : 56;
  const pills = ['HLS / LL-HLS', 'DASH', 'MPEG-TS', 'MV3 DNR', 'AUTH + POST'];

  const metricRow = (label, value, valueColor = '#F1F3F5') =>
    h(
      'div',
      {
        style: {
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          paddingTop: compact ? 8 : 11,
          paddingBottom: compact ? 8 : 11,
          borderTop: '1px solid #22262E',
          fontSize: 13,
        },
      },
      h('span', { style: { color: '#9AA2AE', fontFamily: 'IBM Plex Sans', fontWeight: 500 } }, label),
      h('span', { style: { color: valueColor, fontFamily: 'IBM Plex Mono', fontWeight: 500 } }, value)
    );

  return h(
    'div',
    {
      style: {
        width,
        height,
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: '#0B0C0E',
        color: '#F1F3F5',
        fontFamily: 'IBM Plex Sans',
        border: '1px solid #262A32',
      },
    },
    // Top subtle hardware rail
    h(
      'div',
      {
        style: {
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          height: 44,
          paddingLeft: padX,
          paddingRight: padX,
          backgroundColor: '#121417',
          borderBottom: '1px solid #262A32',
          fontSize: 12,
          fontFamily: 'IBM Plex Mono',
          color: '#A2AAB6',
        },
      },
      h(
        'div',
        { style: { display: 'flex', alignItems: 'center', gap: 10 } },
        h('div', {
          style: {
            width: 8,
            height: 8,
            borderRadius: 99,
            backgroundColor: '#E5484D',
          },
        }),
        h('span', { style: { color: '#F1F3F5', fontWeight: 600 } }, 'WATCHPARTY'),
        h('span', { style: { color: '#4B5260' } }, '/'),
        h('span', null, 'CHROMIUM MANIFEST V3 EXTENSION')
      ),
      h(
        'div',
        { style: { display: 'flex', alignItems: 'center', gap: 16 } },
        h('span', { style: { color: '#2EA043' } }, 'MIT OPEN SOURCE'),
        h('span', { style: { color: '#F1F3F5', fontWeight: 600 } }, 'github.com/EksiiDev')
      )
    ),

    // Main split workspace
    h(
      'div',
      {
        style: {
          flex: 1,
          display: 'flex',
          flexDirection: 'row',
          paddingLeft: padX,
          paddingRight: padX,
          paddingTop: padY,
          paddingBottom: padY,
          gap: 44,
          alignItems: 'center',
        },
      },
      // Left column: Identity + Value Proposition + Protocol Strip
      h(
        'div',
        {
          style: {
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
          },
        },
        h(
          'div',
          { style: { display: 'flex', alignItems: 'center', gap: 16 } },
          WatchPartyMarkNode(compact ? 48 : 56),
          h(
            'div',
            {
              style: {
                fontSize: compact ? 50 : 60,
                fontWeight: 700,
                letterSpacing: '-0.03em',
                lineHeight: 1.05,
                color: '#F1F3F5',
              },
            },
            'WatchParty'
          )
        ),
        h(
          'div',
          {
            style: {
              marginTop: compact ? 18 : 24,
              fontSize: compact ? 19 : 22,
              lineHeight: 1.45,
              color: '#C5CCD6',
              fontWeight: 400,
              maxWidth: 620,
            },
          },
          'Watch live web broadcasts directly from their source manifest with low-latency playback and full auth, header, cookie, and POST payload preservation.'
        ),
        h(
          'div',
          {
            style: {
              marginTop: compact ? 24 : 32,
              display: 'flex',
              flexWrap: 'wrap',
              gap: 8,
            },
          },
          ...pills.map((label) =>
            h(
              'div',
              {
                style: {
                  paddingLeft: 11,
                  paddingRight: 11,
                  paddingTop: 6,
                  paddingBottom: 6,
                  borderRadius: 6,
                  backgroundColor: '#121417',
                  border: '1px solid #2A2F38',
                  fontFamily: 'IBM Plex Mono',
                  fontSize: 12,
                  fontWeight: 500,
                  color: '#D4DAE3',
                },
              },
              label
            )
          )
        ),
        !compact &&
          h(
            'div',
            {
              style: {
                marginTop: 36,
                display: 'flex',
                alignItems: 'center',
                gap: 24,
                fontSize: 13,
                fontFamily: 'IBM Plex Mono',
                color: '#9AA2AE',
              },
            },
            h('span', null, 'hls.js · dash.js · mpegts.js'),
            h('span', { style: { color: '#3B424E' } }, '|'),
            h('span', null, 'media-chrome · uPlot · Radix UI')
          )
      ),

      // Right column: Hardware Broadcast Monitor Telemetry Frame
      h(
        'div',
        {
          style: {
            width: 444,
            display: 'flex',
            flexDirection: 'column',
            backgroundColor: '#121417',
            border: '1px solid #262A32',
            borderRadius: 8,
            padding: 22,
          },
        },
        // Monitor header
        h(
          'div',
          {
            style: {
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 12,
            },
          },
          h(
            'div',
            { style: { display: 'flex', alignItems: 'center', gap: 8 } },
            h(
              'div',
              {
                style: {
                  paddingLeft: 8,
                  paddingRight: 8,
                  paddingTop: 3,
                  paddingBottom: 3,
                  borderRadius: 4,
                  backgroundColor: '#E5484D',
                  color: '#FFFFFF',
                  fontFamily: 'IBM Plex Mono',
                  fontSize: 11,
                  fontWeight: 600,
                },
              },
              'LIVE'
            ),
            h(
              'span',
              {
                style: {
                  fontFamily: 'IBM Plex Mono',
                  fontSize: 12,
                  color: '#A2AAB6',
                },
              },
              'SOURCE MONITOR'
            )
          ),
          h(
            'span',
            {
              style: {
                fontFamily: 'IBM Plex Mono',
                fontSize: 12,
                color: '#2EA043',
                fontWeight: 500,
              },
            },
            'WORKER ACTIVE'
          )
        ),

        // Latency numeric readout
        h(
          'div',
          {
            style: {
              display: 'flex',
              alignItems: 'baseline',
              justifyContent: 'space-between',
              marginBottom: 14,
            },
          },
          h(
            'div',
            { style: { display: 'flex', alignItems: 'baseline', gap: 6 } },
            h(
              'span',
              {
                style: {
                  fontFamily: 'IBM Plex Mono',
                  fontSize: 34,
                  fontWeight: 600,
                  color: '#F1F3F5',
                },
              },
              '1.84'
            ),
            h(
              'span',
              {
                style: {
                  fontFamily: 'IBM Plex Mono',
                  fontSize: 14,
                  color: '#9AA2AE',
                },
              },
              's live edge'
            )
          ),
          h(
            'div',
            { style: { display: 'flex', alignItems: 'center', gap: 12, fontSize: 11, fontFamily: 'IBM Plex Mono' } },
            h('span', { style: { color: '#E5484D' } }, 'Latency'),
            h('span', { style: { color: '#2EA043' } }, 'Buffer')
          )
        ),

        // Oscilloscope plot
        h(
          'div',
          {
            style: {
              display: 'flex',
              marginBottom: compact ? 10 : 14,
              backgroundColor: '#0B0C0E',
              border: '1px solid #20242C',
              borderRadius: 6,
              padding: 8,
            },
          },
          OscilloscopeSvg(384, compact ? 92 : 112)
        ),

        // Definition rows
        h(
          'div',
          { style: { display: 'flex', flexDirection: 'column' } },
          metricRow('Tab-scoped MV3 DNR', '2 active rules', '#F1F3F5'),
          metricRow('Request context', 'Auth · Cookie · POST', '#2EA043'),
          !compact && metricRow('CDN header isolation', 'Per-host scoped', '#F1F3F5')
        )
      )
    )
  );
}

async function renderAsset(filename, width, height, compact) {
  const svg = await satori(buildLayout({ width, height, compact }), {
    width,
    height,
    fonts,
  });
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: width },
  });
  const png = resvg.render().asPng();
  const outPath = resolve(OUT_DIR, filename);
  writeFileSync(outPath, png);
  console.log(`[github-assets] Generated ${outPath} (${width}x${height}, ${(png.length / 1024).toFixed(1)} KB)`);
}

await renderAsset('banner.png', 1280, 420, true);
await renderAsset('social-preview.png', 1280, 640, false);
