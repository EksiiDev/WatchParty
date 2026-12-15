import { innerArc, outerArc, playPath } from '../lib/mark';

const ns = 'http://www.w3.org/2000/svg';

export function createWatchPartyLogo(size = 22): SVGSVGElement {
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '4 4 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const play = document.createElementNS(ns, 'path');
  play.setAttribute('fill', 'currentColor');
  play.setAttribute('d', playPath);
  svg.append(play);
  for (const [d, stroke] of [[innerArc, '#E5484D'], [outerArc, '#A2AAB6']] as const) {
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', d);
    path.setAttribute('stroke', stroke);
    path.setAttribute('stroke-width', '1.8');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('fill', 'none');
    svg.append(path);
  }
  return svg;
}
