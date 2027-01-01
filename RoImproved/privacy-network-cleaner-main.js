'use strict';

// Rewrites Home/Charts request data. Blocking is done by the rules-*.json rulesets.
// Independent of Roblox bundle hashes, so it keeps working after Roblox updates.
(() => {
  if (window.__roimprRequestCleaner) return;
  Object.defineProperty(window, '__roimprRequestCleaner', { value: true });

  const DEVICE_KEYS = ['cpuCores', 'maxResolution', 'maxMemory', 'networkType'];
  // Friends, Continue, Favorites (same IDs as the patched PlacesList.js).
  const HOME_TOPIC_IDS = [600000000, 100000003, 100000001];
  const flag = (name) => document.documentElement?.getAttribute(name) === '1';
  const randomId = () => (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2));

  function parse(input) {
    try {
      return new URL(typeof input === 'string' ? input : input?.url || input?.href, location.href);
    } catch { return null; }
  }
  const isApi = (url) => url?.hostname === 'apis.roblox.com';
  const isHomeFeed = (url) => isApi(url) && url.pathname === '/discovery-api/omni-recommendation';

  function cleanUrl(input) {
    const url = parse(input);
    if (!flag('data-roimpr-private') || !isApi(url) || !url.pathname.startsWith('/explore-api/')) return input;
    for (const key of DEVICE_KEYS) url.searchParams.delete(key);
    if (url.searchParams.has('sessionId')) url.searchParams.set('sessionId', randomId());
    return url.href;
  }

  function cleanBody(url, body) {
    if (!isHomeFeed(url) || typeof body !== 'string') return body;
    try {
      const data = JSON.parse(body);
      if (flag('data-roimpr-private')) {
        for (const key of DEVICE_KEYS) delete data[key];
        delete data.authIntentData;
        if (data.sessionId) data.sessionId = randomId();
      }
      if (flag('data-roimpr-clean-home') && data.pageType === 'Home') data.topicIds = HOME_TOPIC_IDS;
      return JSON.stringify(data);
    } catch { return body; }
  }

  const originalFetch = window.fetch;
  window.fetch = async function (input, init) {
    if (input instanceof Request) {
      const request = init === undefined ? input : new Request(input, init);
      const url = parse(request.url);
      const cleanedUrl = cleanUrl(request.url);
      let rewrittenBody = null;

      if (isHomeFeed(url) && request.method !== 'GET' && request.method !== 'HEAD' && request.body) {
        const originalBody = await request.clone().text();
        const cleanedBody = cleanBody(url, originalBody);
        if (cleanedBody !== originalBody) rewrittenBody = cleanedBody;
      }

      if (cleanedUrl === request.url && rewrittenBody === null) {
        return originalFetch.call(this, input, init);
      }

      const requestInit = {
        method: request.method,
        headers: request.headers,
        credentials: request.credentials,
        cache: request.cache,
        mode: request.mode,
        redirect: request.redirect,
        referrer: request.referrer,
        referrerPolicy: request.referrerPolicy,
        integrity: request.integrity,
        keepalive: request.keepalive,
        signal: request.signal
      };
      if (request.method !== 'GET' && request.method !== 'HEAD' && request.body) {
        requestInit.body = rewrittenBody === null ? request.body : rewrittenBody;
        requestInit.duplex = 'half';
      }
      return originalFetch.call(this, new Request(cleanedUrl, requestInit));
    }

    const url = parse(input);
    if (typeof init?.body === 'string') {
      init = { ...init, body: cleanBody(url, init.body) };
    }
    return originalFetch.call(this, cleanUrl(input), init);
  };

  const urls = new WeakMap();
  const { open, send } = XMLHttpRequest.prototype;
  XMLHttpRequest.prototype.open = function (method, input, ...rest) {
    urls.set(this, parse(input));
    return open.call(this, method, cleanUrl(input), ...rest);
  };
  XMLHttpRequest.prototype.send = function (body) {
    return send.call(this, cleanBody(urls.get(this), body));
  };
})();
