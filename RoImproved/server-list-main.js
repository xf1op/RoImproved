(() => {
  'use strict';
  if (window.__roImprServerListMain) return;
  window.__roImprServerListMain = true;

  // Roblox's own public server list is replaced by server-list.js: its requests are answered locally (empty).
  const BLOCK = /^https:\/\/games\.roblox\.com\/v\d+\/games\/\d+\/servers\/Public(?:\?|$)/;
  const EMPTY = '{"previousPageCursor":null,"nextPageCursor":null,"data":[]}';
  const absolute = (value) => {
    try { return new URL(typeof value === 'string' ? value : value?.url || String(value), location.href).href; } catch { return ''; }
  };

  const nativeFetch = window.fetch;
  window.fetch = function patchedFetch(input) {
    if (BLOCK.test(absolute(input))) {
      return Promise.resolve(new Response(EMPTY, { status: 200, headers: { 'Content-Type': 'application/json' } }));
    }
    return nativeFetch.apply(this, arguments);
  };

  const nativeOpen = XMLHttpRequest.prototype.open;
  const nativeSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function patchedOpen(method, url) {
    this.__roImprBlocked = BLOCK.test(absolute(url));
    return nativeOpen.apply(this, arguments);
  };
  XMLHttpRequest.prototype.send = function patchedSend() {
    if (!this.__roImprBlocked) return nativeSend.apply(this, arguments);
    const xhr = this;
    const define = (key, value) => Object.defineProperty(xhr, key, { configurable: true, get: () => value });
    setTimeout(() => {
      define('readyState', 4);
      define('status', 200);
      define('statusText', 'OK');
      define('responseText', EMPTY);
      define('response', xhr.responseType === 'json' ? JSON.parse(EMPTY) : EMPTY);
      xhr.getAllResponseHeaders = () => 'content-type: application/json\r\n';
      xhr.getResponseHeader = (name) => (/^content-type$/i.test(name) ? 'application/json' : null);
      xhr.dispatchEvent(new Event('readystatechange'));
      xhr.dispatchEvent(new ProgressEvent('load'));
      xhr.dispatchEvent(new ProgressEvent('loadend'));
    }, 0);
  };

  // Join bridge: the launcher lives in the page world.
  window.addEventListener('message', (event) => {
    if (event.source !== window || event.origin !== location.origin || !event.data?.__roImprJoinServer) return;
    const placeId = String(event.data.placeId || '');
    const gameId = String(event.data.gameId || '');
    if (!/^\d{1,20}$/.test(placeId) || !/^[0-9a-f-]{36}$/i.test(gameId)) return;
    try {
      window.Roblox.GameLauncher.joinGameInstance(Number(placeId), gameId);
    } catch {
      location.href = `roblox://experiences/start?placeId=${placeId}&gameInstanceId=${gameId}`;
    }
  });
})();
