(() => {
  'use strict';
  const KEY = '__roImprBadgeNativeBlock';
  if (window[KEY]) return;
  window[KEY] = true;

  // Registered only while Badge sorting is on. Cancels the page's own badge-list request on the
  // inventory Badges tab (the extension loads its own pages); nothing else is touched.
  const NATIVE = /^https:\/\/badges\.roblox\.com\/v1\/users\/\d+\/badges\?limit=100&cursor=/;
  const INVENTORY = /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?users\/(?:\d+\/)?inventory\/?$/i;
  const BADGES_TAB = /^#!\/badges(?:\/|$)/;
  const blocked = new WeakSet();
  const proto = XMLHttpRequest.prototype;
  const nativeOpen = proto.open;
  const nativeSend = proto.send;

  proto.open = function (method, url, ...rest) {
    try {
      if (INVENTORY.test(location.pathname) && BADGES_TAB.test(location.hash) &&
          NATIVE.test(new URL(String(url), location.href).href)) blocked.add(this);
      else blocked.delete(this);
    } catch {}
    return nativeOpen.call(this, method, url, ...rest);
  };

  proto.send = function (...args) {
    if (!blocked.has(this)) return nativeSend.apply(this, args);
    blocked.delete(this);
    setTimeout(() => this.dispatchEvent(new ProgressEvent('error')), 0);
  };
})();
