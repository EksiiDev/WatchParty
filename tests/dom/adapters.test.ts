import { afterEach, describe, expect, it, vi } from 'vitest';
import { mountWatchPartyControl } from '../../src/content/adapters';
import { WP_CONTROL_ATTR } from '../../src/content/button-ui';

describe('in-page player control bar adapters', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  const makeOpts = (onClick = vi.fn()) => ({
    label: 'Bu yayını kaynağından izle',
    shortLabel: 'Kaynağından İzle',
    streamCount: 1,
    hasLiveStream: true,
    onClick,
  });

  it('injects native button before fullscreen inside Video.js control bar with zero duplicates', () => {
    document.body.innerHTML = `
      <div class="video-js">
        <video></video>
        <div class="vjs-control-bar">
          <button class="vjs-play-control">Play</button>
          <button class="vjs-mute-control">Mute</button>
          <button class="vjs-fullscreen-control">Fullscreen</button>
        </div>
      </div>
    `;
    const video = document.querySelector('video')!;
    const onClick = vi.fn();

    const first = mountWatchPartyControl(video, makeOpts(onClick));
    expect(first?.adapterId).toBe('videojs');

    // Mounting again must not leave duplicate buttons
    const second = mountWatchPartyControl(video, makeOpts(onClick));
    expect(second?.adapterId).toBe('videojs');

    const buttons = document.querySelectorAll(`[${WP_CONTROL_ATTR}="bar"]`);
    expect(buttons).toHaveLength(1);

    const wpBtn = buttons[0] as HTMLButtonElement;
    expect(wpBtn.getAttribute('aria-label')).toBe('Bu yayını kaynağından izle');
    expect(wpBtn.nextElementSibling?.classList.contains('vjs-fullscreen-control')).toBe(true);

    // Click triggers callback and does not bubble to parent player container
    const parentClick = vi.fn();
    document.querySelector('.video-js')!.addEventListener('click', parentClick);
    wpBtn.click();
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(parentClick).not.toHaveBeenCalled();
  });

  it('injects into Shaka Player UI control panel before fullscreen button', () => {
    document.body.innerHTML = `
      <div class="shaka-video-container">
        <video></video>
        <div class="shaka-controls-button-panel">
          <button class="shaka-play-button"></button>
          <button class="shaka-fullscreen-button"></button>
        </div>
      </div>
    `;
    const video = document.querySelector('video')!;
    const mounted = mountWatchPartyControl(video, makeOpts());
    expect(mounted?.adapterId).toBe('shaka');
    expect(mounted?.handle.element.nextElementSibling?.classList.contains('shaka-fullscreen-button')).toBe(true);
  });

  it('injects into JW Player, Plyr, Clappr, and Bitmovin control bars', () => {
    const cases: { html: string; expected: string }[] = [
      {
        expected: 'jwplayer',
        html: `<div class="jwplayer"><video></video><div class="jw-button-container"><button class="jw-icon-fullscreen"></button></div></div>`,
      },
      {
        expected: 'plyr',
        html: `<div class="plyr"><video></video><div class="plyr__controls"><button data-plyr="fullscreen"></button></div></div>`,
      },
      {
        expected: 'clappr',
        html: `<div data-player><video></video><div class="media-control-right-panel"><button data-fullscreen></button></div></div>`,
      },
      {
        expected: 'bitmovin',
        html: `<div class="bmpui-ui-uicontainer"><video></video><div class="bmpui-ui-controlbar"><div class="bmpui-container-wrapper"><button class="bmpui-ui-fullscreentogglebutton"></button></div></div></div>`,
      },
    ];

    for (const c of cases) {
      document.body.innerHTML = c.html;
      const video = document.querySelector('video')!;
      const mounted = mountWatchPartyControl(video, makeOpts());
      expect(mounted?.adapterId).toBe(c.expected);
    }
  });

  it('detects custom Turkish React/Tabii-style player control bar via ARIA heuristics', () => {
    document.body.innerHTML = `
      <div class="custom-broadcast-box">
        <video></video>
        <div class="bottom-bar" role="toolbar" style="display:flex">
          <button aria-label="Oynat">▶</button>
          <button aria-label="Ses">🔊</button>
          <button aria-label="Tam ekran">⛶</button>
        </div>
      </div>
    `;
    const video = document.querySelector('video')!;
    const mounted = mountWatchPartyControl(video, makeOpts());
    expect(mounted?.adapterId).toBe('generic-bar');
    expect(mounted?.handle.element.nextElementSibling?.getAttribute('aria-label')).toBe('Tam ekran');
  });

  it('falls back cleanly to Shadow-DOM floating pill overlay for native <video controls>', () => {
    document.body.innerHTML = `
      <div class="native-wrap">
        <video controls></video>
      </div>
    `;
    const video = document.querySelector('video')!;
    const mounted = mountWatchPartyControl(video, makeOpts());
    expect(mounted?.adapterId).toBe('overlay-fallback');
    expect(mounted?.handle.element.shadowRoot).not.toBeNull();
    const shadowBtn = mounted?.handle.element.shadowRoot?.querySelector('button');
    expect(shadowBtn?.getAttribute('aria-label')).toBe('Bu yayını kaynağından izle');
  });
});
