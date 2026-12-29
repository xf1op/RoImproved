(() => {
  'use strict';
  if (window.__roimprTestPrivacyFilterInstalled) return;
  window.__roimprTestPrivacyFilterInstalled = true;

  const enabled = (name) => document.documentElement?.getAttribute(name) === '1';
  const parseUrl = (value) => {
    try { return new URL(value, location.href); } catch { return null; }
  };

  function rewriteJson(urlValue, body) {
    if (typeof body !== 'string' || !body || body.length > 2000000) return body;
    const url = parseUrl(urlValue);
    if (!url) return body;
    const isOmni = url.hostname === 'apis.roblox.com' && url.pathname === '/discovery-api/omni-recommendation';
    const isThumbnailBatch = url.hostname === 'thumbnails.roblox.com' && url.pathname === '/v1/batch';
    const stripDevice = isOmni && enabled('data-roimpr-test-strip-device');
    const stripThumbnail = isThumbnailBatch && enabled('data-roimpr-test-strip-thumbnail-flags');
    if (!stripDevice && !stripThumbnail) return body;
    try {
      const data = JSON.parse(body);
      if (stripDevice && data && typeof data === 'object' && !Array.isArray(data)) {
        delete data.cpuCores;
        delete data.maxResolution;
        delete data.maxMemory;
      }
      if (stripThumbnail && Array.isArray(data)) {
        for (const item of data) {
          if (!item || typeof item !== 'object') continue;
          delete item.includeProfileFrame;
          delete item.includeBackground;
        }
      }
      return JSON.stringify(data);
    } catch { return body; }
  }

  const originalFetch = window.fetch;
  if (typeof originalFetch === 'function') {
    window.fetch = function(input, init) {
      const url = input instanceof Request ? input.url : String(input);
      if (init && typeof init.body === 'string') {
        return originalFetch.call(this, input, { ...init, body: rewriteJson(url, init.body) });
      }
      if (input instanceof Request) {
        const target = parseUrl(url);
        const candidate = target && (
          (target.hostname === 'apis.roblox.com' && target.pathname === '/discovery-api/omni-recommendation' && enabled('data-roimpr-test-strip-device')) ||
          (target.hostname === 'thumbnails.roblox.com' && target.pathname === '/v1/batch' && enabled('data-roimpr-test-strip-thumbnail-flags'))
        );
        if (candidate) {
          return input.clone().text().then((body) => {
            const rewritten = rewriteJson(url, body);
            return originalFetch.call(this, rewritten === body ? input : new Request(input, { body: rewritten }));
          });
        }
      }
      return originalFetch.call(this, input, init);
    };
  }

  const originalOpen = XMLHttpRequest.prototype.open;
  const originalSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function(method, url, ...rest) {
    this.__roimprTestPrivacyUrl = String(url);
    return originalOpen.call(this, method, url, ...rest);
  };
  XMLHttpRequest.prototype.send = function(body) {
    return originalSend.call(this, rewriteJson(this.__roimprTestPrivacyUrl || '', body));
  };
})();
