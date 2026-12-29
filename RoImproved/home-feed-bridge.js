'use strict';

(() => {
  const KEY = '__RoImprHomeLinkCleanup';
  if (window[KEY]) return;
  window[KEY] = true;

  const DEFAULTS = { removeLinkParameters: false };
  const TRACKING_PARAMETERS = new Set([
    'adid', 'adindex', 'adtoken', 'analyticsdata', 'appliedfilters', 'clickcontext',
    'clickid', 'dclid', 'discoverpagesessioninfo', 'entrypoint', 'fbclid', 'frompage',
    'frompageid', 'gamesettargetid', 'gamesettypeid', 'gclid', 'gesessioninfo',
    'homepagesessioninfo', 'igshid', 'isad', 'mc_cid', 'mc_eid', 'msclkid',
    'nativeaddata', 'newgameenum_analyticsdata', 'numberofloadedtiles', 'page',
    'playcontext', 'position', 'positioninrow', 'referrer', 'referrerid', 'refpage',
    'refpageid', 'rowonpage', 'sessionid', 'sessioninfo', 'sortpos', 'sortsubid',
    'sourcesortid_analyticsdata', 'tracking', 'trackingid', 'treatmenttype', 'ttclid'
  ]);

  let removeLinkParameters = false;
  let observer = null;
  let rootWatcher = null;
  let checkedLinks = new WeakSet();

  function isHomePage() {
    const path = location.pathname
      .replace(/^\/[a-z]{2}(?:-[a-z]{2})?\//i, '/')
      .replace(/\/+$/, '') || '/';
    return path === '/' || path === '/home';
  }

  function isRobloxLink(url) {
    return url.protocol === 'https:' &&
      (url.hostname === 'roblox.com' || url.hostname.endsWith('.roblox.com'));
  }

  function isTrackingParameter(name, value) {
    const key = String(name || '').toLowerCase();
    if (TRACKING_PARAMETERS.has(key) || key.startsWith('utm_')) return true;
    return key === 'page' && String(value || '').toLowerCase() === 'homepage';
  }

  function cleanLinkElement(element) {
    const isForm = element instanceof HTMLFormElement;
    const isAnchor = element instanceof HTMLAnchorElement || element instanceof HTMLAreaElement;
    if (!isAnchor && !isForm) return false;

    const attribute = isForm ? 'action' : 'href';
    const rawUrl = element.getAttribute(attribute);
    if (!rawUrl) return false;

    try {
      const url = new URL(rawUrl, location.origin);
      if (!isRobloxLink(url) || !url.search) return false;

      let changed = false;
      for (const key of [...url.searchParams.keys()]) {
        if (isTrackingParameter(key, url.searchParams.get(key))) {
          url.searchParams.delete(key);
          changed = true;
        }
      }
      if (!changed) return false;

      const query = url.searchParams.toString();
      const suffix = query ? `?${query}` : '';
      const clean = `${url.pathname}${suffix}${url.hash}`;
      element.setAttribute(attribute, url.origin === location.origin ? clean : `${url.origin}${clean}`);
      return true;
    } catch {
      return false;
    }
  }

  function cleanRobloxLinks(root) {
    if (!removeLinkParameters || !root) return;
    const selector = 'a[href],area[href],form[action]';
    if (root instanceof Element && root.matches(selector) && !checkedLinks.has(root)) {
      checkedLinks.add(root);
      cleanLinkElement(root);
    }
    if (!root.querySelectorAll) return;
    for (const element of root.querySelectorAll(selector)) {
      if (checkedLinks.has(element)) continue;
      checkedLinks.add(element);
      cleanLinkElement(element);
    }
  }

  function cleanActivatedLink(event) {
    if (!removeLinkParameters || !isHomePage()) return;
    const target = event.target instanceof Element ? event.target : event.target?.parentElement;
    const link = target?.closest('a[href],area[href]');
    const root = document.querySelector('#container-main') || document.querySelector('main');
    if (link && root?.contains(link)) cleanLinkElement(link);
  }

  function startObserver() {
    if (observer || !isHomePage()) return;
    const root = document.querySelector('#container-main') || document.querySelector('main');
    if (!root) {
      if (!rootWatcher && document.documentElement) {
        rootWatcher = new MutationObserver(() => {
          const main = document.querySelector('#container-main') || document.querySelector('main');
          if (!main) return;
          rootWatcher.disconnect();
          rootWatcher = null;
          startObserver();
          cleanRobloxLinks(main);
        });
        rootWatcher.observe(document.documentElement, { childList: true, subtree: true });
      }
      return;
    }

    cleanRobloxLinks(root);
    observer = new MutationObserver((records) => {
      for (const record of records) {
        if (record.type === 'attributes') {
          cleanLinkElement(record.target);
          continue;
        }
        for (const node of record.addedNodes || []) {
          if (node.nodeType === Node.ELEMENT_NODE) cleanRobloxLinks(node);
        }
      }
    });
    observer.observe(root, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['href', 'action']
    });
    document.addEventListener('click', cleanActivatedLink, true);
  }

  function stopObserver() {
    observer?.disconnect();
    observer = null;
    rootWatcher?.disconnect();
    rootWatcher = null;
    document.removeEventListener('click', cleanActivatedLink, true);
  }

  function applySettings(value) {
    removeLinkParameters = value?.removeLinkParameters === true;
    checkedLinks = new WeakSet();
    if (!isHomePage() || !removeLinkParameters) {
      stopObserver();
      return;
    }
    startObserver();
  }

  chrome.storage.local.get(DEFAULTS)
    .then(applySettings)
    .catch(() => applySettings(DEFAULTS));

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !Object.hasOwn(changes, 'removeLinkParameters')) return;
    chrome.storage.local.get(DEFAULTS).then(applySettings).catch(() => {});
  });

  function handleNavigation() {
    checkedLinks = new WeakSet();
    if (!isHomePage() || !removeLinkParameters) {
      stopObserver();
      return;
    }
    startObserver();
    const root = document.querySelector('#container-main') || document.querySelector('main');
    if (root) cleanRobloxLinks(root);
  }

  window.addEventListener('roimpr:route-change', handleNavigation);
  window.addEventListener('popstate', handleNavigation);
  window.addEventListener('hashchange', handleNavigation);
  window.addEventListener('pageshow', handleNavigation);
})();
