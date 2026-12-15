import Hls, {
  type HlsConfig, type Loader, type LoaderCallbacks, type LoaderConfiguration, type LoaderContext,
} from 'hls.js';
import { canonicalStreamKey } from '../../shared/media-types';
import type { StreamRequestContext } from '../../shared/types';
import { decodeCapturedPayload, getScopedHeadersForHost } from './request-helpers';

export function createWatchPartyHlsLoader(
  requestContext: StreamRequestContext, manifestUrl: string, primaryHost: string,
  onDiscoverHost: (host: string) => void | Promise<void>,
) {
  const manifestKey = canonicalStreamKey(manifestUrl);
  const hosts = new Map<string, Promise<void>>();
  function discover(host: string) {
    if (!hosts.has(host)) hosts.set(host, Promise.resolve(onDiscoverHost(host)));
    return hosts.get(host)!;
  }

  return class WatchPartyHlsLoader<T extends LoaderContext = LoaderContext> implements Loader<T> {
    context: T | null = null;
    private readonly delegate: Loader<T>;
    private response?: Response;
    private controller?: AbortController;
    private timer?: number;
    private post?: LoaderCallbacks<T>;

    constructor(config: HlsConfig) {
      // XhrLoader returns exactly the same context object it received.
      this.delegate = new Hls.DefaultConfig.loader({
        ...config,
        async xhrSetup(xhr, url) {
          const host = new URL(url).hostname;
          await discover(host);
          if (xhr.readyState === XMLHttpRequest.UNSENT) xhr.open('GET', url, true);
          xhr.withCredentials = requestContext.credentialsMode === 'include';
          for (const { name, value } of getScopedHeadersForHost(requestContext, host, primaryHost)) {
            if (requestContext.method === 'POST' && name.toLowerCase() === 'content-type') continue;
            xhr.setRequestHeader(name, value);
          }
        },
      }) as Loader<T>;
    }

    get stats() { return this.delegate.stats; }

    load(context: T, config: LoaderConfiguration, callbacks: LoaderCallbacks<T>) {
      this.context = context;
      const playlist = context.type === 'manifest' || context.type === 'level';
      if (requestContext.method !== 'POST' || !playlist || canonicalStreamKey(context.url) !== manifestKey) {
        this.delegate.load(context, config, callbacks);
        return;
      }
      this.post = callbacks;
      this.controller = new AbortController();
      this.stats.loading.start = performance.now();
      const { maxLoadTimeMs, maxTimeToFirstByteMs } = config.loadPolicy;
      const timeout = maxLoadTimeMs || config.timeout || 20_000;
      this.armTimeout(Math.min(timeout, maxTimeToFirstByteMs || timeout));
      void this.loadPost(context, this.controller.signal, timeout);
    }

    private armTimeout(ms: number) {
      clearTimeout(this.timer);
      this.timer = window.setTimeout(() => {
        const callbacks = this.finish(true);
        callbacks?.onTimeout(this.stats, this.context!, this.response ?? null);
      }, Math.max(0, ms));
    }

    private async loadPost(context: T, signal: AbortSignal, timeout: number) {
      let data: string;
      try {
        const host = new URL(context.url).hostname;
        await discover(host);
        if (signal.aborted) return;
        const headers = new Headers(context.headers);
        for (const { name, value } of getScopedHeadersForHost(requestContext, host, primaryHost)) {
          headers.set(name, value);
        }
        const { payload, credentialsMode } = requestContext;
        if (payload?.contentType) headers.set('Content-Type', payload.contentType);
        const response = await fetch(context.url, {
          method: 'POST', credentials: credentialsMode, headers,
          body: decodeCapturedPayload(payload), signal, redirect: 'error',
        });
        if (signal.aborted) return;
        this.response = response;
        this.stats.loading.first = performance.now();
        this.armTimeout(timeout - (this.stats.loading.first - this.stats.loading.start));
        if (!response.ok) throw new Error('Manifest request failed');
        const bytes = await response.arrayBuffer();
        if (signal.aborted) return;
        this.stats.loaded = this.stats.total = bytes.byteLength;
        this.stats.chunkCount = 1;
        data = new TextDecoder().decode(bytes);
      } catch {
        if (signal.aborted) return;
        const callbacks = this.finish(false);
        callbacks?.onError(
          { code: this.response?.status ?? 0, text: this.response?.statusText || 'Manifest request failed' },
          context, this.response ?? null, this.stats,
        );
        return;
      }
      const callbacks = this.finish(false);
      const { loaded, loading } = this.stats;
      this.stats.bwEstimate = loaded * 8000 / Math.max(1, loading.end - loading.start);
      callbacks?.onSuccess(
        { url: this.response?.url || context.url, code: this.response?.status, data },
        this.stats, context, this.response ?? null,
      );
    }

    private finish(aborted: boolean) {
      const callbacks = this.post;
      if (!callbacks) return;
      this.post = undefined;
      clearTimeout(this.timer);
      this.stats.loading.end = performance.now();
      this.stats.aborted = aborted;
      if (aborted) this.controller?.abort();
      return callbacks;
    }

    getCacheAge() {
      if (!this.controller) return this.delegate.getCacheAge?.() ?? null;
      const age = this.getResponseHeader('age');
      return age != null && Number.isFinite(Number(age)) ? Number(age) : null;
    }

    getResponseHeader(name: string) {
      if (!this.controller) return this.delegate.getResponseHeader?.(name) ?? null;
      return this.response?.headers.get(name) ?? null;
    }

    abort() {
      if (!this.controller) return this.delegate.abort();
      this.finish(true)?.onAbort?.(this.stats, this.context!, this.response ?? null);
    }

    destroy() {
      this.finish(true);
      this.delegate.destroy();
      this.response = undefined;
      this.context = null;
    }
  };
}
