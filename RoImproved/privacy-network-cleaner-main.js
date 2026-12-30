'use strict';

(() => {
  const MARKER = '__roimprPrivacyNetworkCleanerV2';
  if (window[MARKER]) return;
  try { Object.defineProperty(window, MARKER, { value: true }); } catch { window[MARKER] = true; }

  const TRACKER_SUFFIXES = [
    'px-cloud.net', 'ns1p.net', 'sentry.io', 'sentry-cdn.com',
    'sentry-relay.rbxinfra.com', 'google-analytics.com', 'googletagmanager.com',
    'analytics.google.com', 'doubleclick.net', 'withpersona.com', 'withpersona-staging.com'
  ];
  const HOME_DEVICE_KEYS = new Set([
    'sessionId', 'cpuCores', 'maxResolution', 'maxMemory', 'hardwareConcurrency',
    'deviceMemory', 'deviceMemoryGiB', 'networkType', 'effectiveType', 'deviceFeatures',
    'effectiveCores', 'singleThreadScore'
  ]);
  const EXPLORE_QUERY_KEYS = ['cpuCores', 'maxResolution', 'maxMemory', 'sessionId'];
  const xhrState = new WeakMap();

  function asUrl(input) {
    try {
      const raw = typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.href
          : typeof Request !== 'undefined' && input instanceof Request
            ? input.url
            : input && typeof input.url === 'string'
              ? input.url
              : '';
      return raw ? new URL(raw, location.href) : null;
    } catch {
      return null;
    }
  }

  function isDomain(host, suffix) {
    return host === suffix || host.endsWith('.' + suffix);
  }

  function isBlockedUrl(url) {
    if (!url || url.protocol !== 'https:') return false;
    const host = url.hostname.toLowerCase();
    if (TRACKER_SUFFIXES.some(suffix => isDomain(host, suffix))) return true;
    if (host === 'apis.roblox.com') {
      return url.pathname.startsWith('/experience-signals-ingest/public/') ||
        url.pathname === '/user-heartbeats-api/pulse';
    }
    if (host === 'metrics.roblox.com') return url.pathname === '/v1/games/report-event';
    if (host === 'ecsv2.roblox.com') return url.pathname === '/www/e.png';
    return false;
  }

  function cleanUrl(url) {
    if (!url || url.hostname.toLowerCase() !== 'apis.roblox.com' ||
        url.pathname !== '/explore-api/v1/get-sorts') return url;
    for (const key of EXPLORE_QUERY_KEYS) url.searchParams.delete(key);
    return url;
  }

  function isHomeRecommendation(url) {
    return Boolean(url && url.protocol === 'https:' &&
      url.hostname.toLowerCase() === 'apis.roblox.com' &&
      url.pathname === '/discovery-api/omni-recommendation');
  }

  function pruneDeviceFields(value) {
    if (!value || typeof value !== 'object') return;
    if (Array.isArray(value)) {
      for (const item of value) pruneDeviceFields(item);
      return;
    }
    for (const key of Object.keys(value)) {
      if (HOME_DEVICE_KEYS.has(key)) delete value[key];
      else pruneDeviceFields(value[key]);
    }
  }

  function cleanJsonBody(url, body) {
    if (!isHomeRecommendation(url) || typeof body !== 'string' || body.length > 262144) return body;
    try {
      const value = JSON.parse(body);
      if (!value || typeof value !== 'object' || Array.isArray(value)) return body;
      pruneDeviceFields(value);
      return JSON.stringify(value);
    } catch {
      return body;
    }
  }

  function blockedFetch() {
    return Promise.reject(new TypeError('Failed to fetch'));
  }

  if (typeof window.fetch === 'function' && !window.fetch.__roimprPrivacyCleaner) {
    const originalFetch = window.fetch;
    const wrappedFetch = function (input, init) {
      const url = asUrl(input);
      if (isBlockedUrl(url)) return blockedFetch();

      if (typeof Request !== 'undefined' && input instanceof Request &&
          isHomeRecommendation(url) && (!init || init.body === undefined)) {
        return input.clone().text().then(body => {
          const cleaned = cleanJsonBody(url, body);
          if (cleaned === body) return Reflect.apply(originalFetch, this, [input, init]);
          return Reflect.apply(originalFetch, this, [
            new Request(input, { ...(init || {}), body: cleaned }),
            undefined
          ]);
        });
      }

      const safeUrl = cleanUrl(url ? new URL(url.href) : null);
      const safeInput = safeUrl && safeUrl.href !== url.href &&
        (typeof input === 'string' || input instanceof URL)
        ? safeUrl.href
        : input;
      let safeInit = init;
      if (init && typeof init.body === 'string' && isHomeRecommendation(url)) {
        const cleaned = cleanJsonBody(url, init.body);
        if (cleaned !== init.body) safeInit = { ...init, body: cleaned };
      }
      return Reflect.apply(originalFetch, this, [safeInput, safeInit]);
    };
    try { Object.defineProperty(wrappedFetch, '__roimprPrivacyCleaner', { value: true }); } catch {}
    try { window.fetch = wrappedFetch; } catch {}
  }

  if (typeof XMLHttpRequest === 'function' &&
      !XMLHttpRequest.prototype.open.__roimprPrivacyCleaner) {
    const originalOpen = XMLHttpRequest.prototype.open;
    const originalSend = XMLHttpRequest.prototype.send;
    const originalAbort = XMLHttpRequest.prototype.abort;

    const wrappedOpen = function (method, input, ...rest) {
      const url = asUrl(input);
      const blocked = isBlockedUrl(url);
      const safeUrl = cleanUrl(url ? new URL(url.href) : null);
      xhrState.set(this, { blocked, url: safeUrl ? safeUrl.href : String(input) });
      return Reflect.apply(originalOpen, this, [
        method,
        safeUrl && url && safeUrl.href !== url.href ? safeUrl.href : input,
        ...rest
      ]);
    };
    try { Object.defineProperty(wrappedOpen, '__roimprPrivacyCleaner', { value: true }); } catch {}

    const wrappedSend = function (body) {
      const state = xhrState.get(this);
      if (state?.blocked) {
        try { Reflect.apply(originalAbort, this, []); } catch {}
        return;
      }
      const cleaned = state ? cleanJsonBody(asUrl(state.url), body) : body;
      return Reflect.apply(originalSend, this, [cleaned]);
    };

    try {
      XMLHttpRequest.prototype.open = wrappedOpen;
      XMLHttpRequest.prototype.send = wrappedSend;
    } catch {}
  }

  if (typeof navigator.sendBeacon === 'function' &&
      !navigator.sendBeacon.__roimprPrivacyCleaner) {
    const originalBeacon = navigator.sendBeacon;
    const wrappedBeacon = function (input, body) {
      const url = asUrl(input);
      if (isBlockedUrl(url)) return false;
      const safeUrl = cleanUrl(url ? new URL(url.href) : null);
      const cleaned = cleanJsonBody(url, body);
      return Reflect.apply(originalBeacon, this, [
        safeUrl && url && safeUrl.href !== url.href ? safeUrl.href : input,
        cleaned
      ]);
    };
    try { Object.defineProperty(wrappedBeacon, '__roimprPrivacyCleaner', { value: true }); } catch {}
    try { navigator.sendBeacon = wrappedBeacon; } catch {}
  }
})();