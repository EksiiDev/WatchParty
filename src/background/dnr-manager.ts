import { MAX_HOSTS } from '../shared/constants';
import type { HostHeaderProfile, StreamRequestContext } from '../shared/types';

type Rule = chrome.declarativeNetRequest.Rule;
const FIRST_RULE_ID = 1_000_000;
const LAST_RULE_ID = FIRST_RULE_ID + 99_999;

const STANDARD_ALLOWED_HEADERS = [
  'Authorization',
  'Content-Type',
  'Range',
  'Accept',
  'Accept-Language',
  'Origin',
  'Referer',
  'X-Requested-With',
];

function owned(rule: Rule): boolean {
  return rule.id >= FIRST_RULE_ID && rule.id <= LAST_RULE_ID;
}

function matchesTab(rule: Rule, tabId: number): boolean {
  return owned(rule) && rule.condition.tabIds?.length === 1 && rule.condition.tabIds[0] === tabId;
}

function extensionOrigin(): string {
  try {
    return chrome.runtime.getURL('').replace(/\/$/, '');
  } catch {
    return 'chrome-extension://watchparty';
  }
}

/**
 * Installs strictly tab-scoped MV3 declarativeNetRequest session rules bound ONLY to
 * `playerTabId` and the stream's observed media hostnames:
 * - Restores per-host Referer, Origin, User-Agent, and host-scoped Authorization/X-* headers
 *   without leaking manifest-only Authorization headers onto separate segment CDNs.
 * - Normalizes credentialed CORS response headers strictly inside `playerTabId`.
 */
export async function applyRulesForPlayerTab(
  playerTabId: number,
  primaryMediaHost: string,
  requestContext: StreamRequestContext,
  extraHosts: readonly string[] = []
): Promise<{ ruleIds: number[]; hosts: string[] }> {
  if (!Number.isInteger(playerTabId) || playerTabId < 0) {
    throw new Error('Invalid player tab');
  }

  const hostSet = new Set<string>();
  const addValidHost = (raw: string) => {
    const h = raw.trim().toLowerCase();
    if (!h) return;
    try {
      if (new URL(`https://${h}`).hostname === h) hostSet.add(h);
    } catch {
      // Skip invalid host
    }
  };

  addValidHost(primaryMediaHost);
  for (const h of Object.keys(requestContext.hostProfiles || {})) addValidHost(h);
  for (const h of extraHosts) addValidHost(h);

  const hosts = Array.from(hostSet).slice(0, MAX_HOSTS);
  const dnr = chrome.declarativeNetRequest;
  const current = await dnr.getSessionRules();
  const removeRuleIds = current.filter((r) => matchesTab(r, playerTabId)).map((r) => r.id);
  const occupied = new Set(current.filter((r) => !matchesTab(r, playerTabId)).map((r) => r.id));

  // Explicit Allow-Headers list (required for credentialed CORS preflights; '*' is rejected by Chrome)
  const allowHeadersSet = new Set<string>(STANDARD_ALLOWED_HEADERS);
  for (const h of requestContext.headers) allowHeadersSet.add(h.name);
  for (const prof of Object.values(requestContext.hostProfiles || {})) {
    for (const h of prof.customHeaders) allowHeadersSet.add(h.name);
  }
  const allowHeaders = Array.from(allowHeadersSet).join(', ');
  const extOrigin = extensionOrigin();

  let nextId = FIRST_RULE_ID;
  const addRules: Rule[] = hosts.map((host) => {
    while (occupied.has(nextId)) nextId++;
    if (nextId > LAST_RULE_ID) throw new Error('Session rule limit reached');

    const profile: HostHeaderProfile | undefined = requestContext.hostProfiles?.[host];
    const isPrimary = host === primaryMediaHost.toLowerCase();
    const requestHeaders: chrome.declarativeNetRequest.ModifyHeaderInfo[] = [];

    const referer = profile?.referer ?? requestContext.referer;
    const origin = profile?.origin ?? requestContext.origin;
    const userAgent = profile?.userAgent ?? requestContext.userAgent;

    if (referer) {
      requestHeaders.push({
        header: 'Referer',
        operation: dnr.HeaderOperation.SET,
        value: referer,
      });
    }
    if (origin) {
      requestHeaders.push({
        header: 'Origin',
        operation: dnr.HeaderOperation.SET,
        value: origin,
      });
    }
    if (userAgent) {
      requestHeaders.push({
        header: 'User-Agent',
        operation: dnr.HeaderOperation.SET,
        value: userAgent,
      });
    }

    // Strictly scope Authorization / custom headers to the host where they were observed
    const scopedHeaders =
      profile && profile.customHeaders.length > 0
        ? profile.customHeaders
        : isPrimary
          ? requestContext.headers
          : [];

    const seen = new Set<string>(['referer', 'origin', 'user-agent', 'content-type', 'accept']);
    for (const h of scopedHeaders) {
      const lower = h.name.trim().toLowerCase();
      if (!lower || seen.has(lower)) continue;
      seen.add(lower);
      requestHeaders.push({
        header: h.name,
        operation: dnr.HeaderOperation.SET,
        value: h.value,
      });
    }

    const responseHeaders: chrome.declarativeNetRequest.ModifyHeaderInfo[] = [
      {
        header: 'Access-Control-Allow-Origin',
        operation: dnr.HeaderOperation.SET,
        value: extOrigin,
      },
      {
        header: 'Access-Control-Allow-Credentials',
        operation: dnr.HeaderOperation.SET,
        value: 'true',
      },
      {
        header: 'Access-Control-Allow-Methods',
        operation: dnr.HeaderOperation.SET,
        value: 'GET, POST, HEAD, OPTIONS',
      },
      {
        header: 'Access-Control-Allow-Headers',
        operation: dnr.HeaderOperation.SET,
        value: allowHeaders,
      },
      {
        header: 'Access-Control-Expose-Headers',
        operation: dnr.HeaderOperation.SET,
        value: 'Content-Length, Content-Range, Content-Type, Date, ETag, Accept-Ranges',
      },
    ];

    return {
      id: nextId++,
      priority: 10,
      condition: {
        tabIds: [playerTabId],
        requestDomains: [host],
        resourceTypes: [
          dnr.ResourceType.XMLHTTPREQUEST,
          dnr.ResourceType.MEDIA,
          dnr.ResourceType.OTHER,
        ],
      },
      action: {
        type: dnr.RuleActionType.MODIFY_HEADERS,
        requestHeaders: requestHeaders.length > 0 ? requestHeaders : undefined,
        responseHeaders,
      },
    };
  });

  try {
    await dnr.updateSessionRules({ removeRuleIds, addRules });
  } catch {
    // Fallback subset if Chrome rejects a non-standard header name
    const safeRules = addRules.map((rule) => ({
      ...rule,
      action: {
        ...rule.action,
        requestHeaders: rule.action.requestHeaders?.filter((rh) => {
          const l = rh.header.toLowerCase();
          return l === 'referer' || l === 'origin' || l === 'authorization' || l.startsWith('x-');
        }),
      },
    }));
    await dnr.updateSessionRules({ removeRuleIds, addRules: safeRules });
  }

  return { ruleIds: addRules.map((r) => r.id), hosts };
}

async function removeRules(matches: (rule: Rule) => boolean): Promise<void> {
  const dnr = chrome.declarativeNetRequest;
  const removeRuleIds = (await dnr.getSessionRules()).filter(matches).map((r) => r.id);
  if (removeRuleIds.length) {
    await dnr.updateSessionRules({ removeRuleIds });
  }
}

export function clearRulesForPlayerTab(tabId: number): Promise<void> {
  return removeRules((rule) => matchesTab(rule, tabId));
}

export function reconcileRules(active: ReadonlyMap<number, readonly number[]>): Promise<void> {
  return removeRules((rule) => {
    if (!owned(rule)) return false;
    const tabs = rule.condition.tabIds;
    return !tabs || tabs.length !== 1 || !active.get(tabs[0]!)?.includes(rule.id);
  });
}
