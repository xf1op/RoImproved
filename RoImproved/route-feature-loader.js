'use strict';

(() => {
  let lastHref = location.href;
  let queuedHref = '';
  let queuedRoute = false;
  let navFeatureInjected = false;
  let navObserver = null;
  let navFeaturesEnabled = false;
  let navRetryTimer = 0;
  let navRetryAttempts = 0;
  let navInjectionToken = 0;

  function publishMainWorldSettings(settings) {
    window.postMessage({
      __roImprAccessoryLimitSetting: true,
      enabled: settings.accessoryLimitEnabled !== false
    }, location.origin);
    window.postMessage({
      __roImprVoiceChatSetting: true,
      enabled: settings.voiceChatStatusEnabled !== false
    }, location.origin);
  }

  function applyBundleFeatureSettings(settings) {
    const apply = () => {
      const root = document.documentElement;
      if (!root) return false;
      if (settings.cleanHomePage === true) root.setAttribute('data-roimpr-clean-home', '1');
      else root.removeAttribute('data-roimpr-clean-home');
      if (settings.removePageFooter === true) root.setAttribute('data-roimpr-remove-footer', '1');
      else root.removeAttribute('data-roimpr-remove-footer');
      return true;
    };
    if (!apply()) document.addEventListener('DOMContentLoaded', apply, { once: true });
  }

  function applyStoredSettings(settings) {
    applyBundleFeatureSettings(settings);
    publishMainWorldSettings(settings);
    navFeaturesEnabled = settings.privacyControlsEnabled === true || settings.voiceChatStatusEnabled === true ||
      settings.chatSettingsEnabled === true || settings.adsPreferencesEnabled === true;
    if (navFeaturesEnabled) {
      startNavFeatureWatcher();
    } else {
      navInjectionToken += 1;
      if (navRetryTimer) clearTimeout(navRetryTimer);
      navRetryTimer = 0;
      navRetryAttempts = 0;
      navObserver?.disconnect();
      navObserver = null;
      navFeatureInjected = false;
    }
  }

  const ROUTE_SETTINGS_DEFAULTS = {
    cleanHomePage: false,
    removePageFooter: false,
    accessoryLimitEnabled: false,
    voiceChatStatusEnabled: false,
    privacyControlsEnabled: false,
    chatSettingsEnabled: false,
    adsPreferencesEnabled: false,
    profileOutfitsEnabled: false,
    favoritePlacesEnabled: false
  };

  chrome.storage.local.get(ROUTE_SETTINGS_DEFAULTS)
    .then(applyStoredSettings)
    .catch(() => applyStoredSettings(ROUTE_SETTINGS_DEFAULTS));

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !Object.keys(changes).some((key) =>
      ['cleanHomePage', 'removePageFooter', 'accessoryLimitEnabled', 'voiceChatStatusEnabled', 'privacyControlsEnabled', 'chatSettingsEnabled', 'adsPreferencesEnabled', 'profileOutfitsEnabled', 'favoritePlacesEnabled'].includes(key))) return;
    chrome.storage.local.get(ROUTE_SETTINGS_DEFAULTS).then((settings) => {
      applyStoredSettings(settings);
      if (Object.hasOwn(changes, 'profileOutfitsEnabled') && settings.profileOutfitsEnabled === true && routeKey(location.href) === 'profile') {
        injectedRoutes.delete('profile');
        injectCurrentRoute();
      }
      if (Object.hasOwn(changes, 'favoritePlacesEnabled') && settings.favoritePlacesEnabled === true && routeKey(location.href) === 'favorites') {
        injectedRoutes.delete('favorites');
        injectCurrentRoute();
      }
    }).catch(() => {});
  });

  function sendMessage(message) {
    try {
      const result = chrome.runtime.sendMessage(message);
      return result && typeof result.then === 'function' ? result.catch(() => null) : Promise.resolve(null);
    } catch {
      return Promise.resolve(null);
    }
  }

  function navReady() {
    return Boolean(document.querySelector(
      '#right-navigation-header .navbar-right.rbx-navbar-right > ul.rbx-navbar-icon-group, ' +
      '#right-navigation-header .rbx-navbar-right > ul.navbar-right, ' +
      '#right-navigation-header .rbx-navbar-right > ul.rbx-navbar-icon-group, ' +
      '#navbar .rbx-navbar-right > ul.navbar-right, ' +
      '.rbx-navbar-right > ul.rbx-navbar-icon-group, ' +
      '.rbx-navbar-right > ul.navbar-right, ' +
      'ul.rbx-navbar-icon-group, .navbar-right > ul.navbar-right'
    ));
  }

  function scheduleNavFeatureRetry() {
    if (!navFeaturesEnabled || navRetryTimer) return;
    const delay = Math.min(3000, 250 * (2 ** Math.min(navRetryAttempts, 3)));
    navRetryAttempts += 1;
    navRetryTimer = window.setTimeout(() => {
      navRetryTimer = 0;
      if (!navFeaturesEnabled) return;
      if (navReady()) injectNavFeature();
      else startNavFeatureWatcher();
    }, delay);
  }

  function injectNavFeature() {
    if (!navFeaturesEnabled || navFeatureInjected || !navReady()) return;
    navFeatureInjected = true;
    if (navRetryTimer) clearTimeout(navRetryTimer);
    navRetryTimer = 0;
    const token = ++navInjectionToken;
    sendMessage({ type: 'ROIMPR_NAV_FEATURES' }).then((result) => {
      if (token !== navInjectionToken) return;
      if (result?.ok) {
        navRetryAttempts = 0;
        navObserver?.disconnect();
        navObserver = null;
        return;
      }
      navFeatureInjected = false;
      scheduleNavFeatureRetry();
    });
  }

  function startNavFeatureWatcher() {
    if (!navFeaturesEnabled || navFeatureInjected || !document.documentElement) return;
    if (navReady()) {
      injectNavFeature();
      return;
    }
    if (navObserver) return;
    navObserver = new MutationObserver(() => {
      if (navReady()) injectNavFeature();
    });
    navObserver.observe(document.documentElement, { childList: true, subtree: true });
  }

  function routeKey(href) {
    let path;
    try { path = new URL(href).pathname; } catch { return ''; }
    path = path.replace(/^\/[a-z]{2}(?:-[a-z]{2})?\//i, '/').replace(/\/+$/, '') || '/';
    if (path === '/' || path === '/home') return 'home';
    if (/^\/charts(?:\/|$)/.test(path)) return 'charts';
    if (/^\/users\/\d+\/profile(?:\/|$)/.test(path)) return 'profile';
    if (/^\/users\/\d+\/friends(?:\/|$)/.test(path)) return 'user-friends';
    if (/^\/search\/users(?:\/|$)/.test(path)) return 'search-users';
    if (/^\/transactions(?:\/|$)/.test(path)) return 'transactions';
    if (/^\/my\/avatar(?:\/|$)/.test(path)) return 'avatar';
    if (/^\/users\/(?:\d+\/)?inventory(?:\/|$)/.test(path)) return 'inventory';
    if (/^\/users\/\d+\/favorites(?:\/|$)/.test(path)) return 'favorites';
    return '';
  }

  const injectedRoutes = new Set();
  const pendingRoutes = new Set();

  function injectCurrentRoute(href = location.href) {
    const key = routeKey(href);
    if (!key || injectedRoutes.has(key) || pendingRoutes.has(key)) return;
    pendingRoutes.add(key);
    sendMessage({ type: 'ROIMPR_ROUTE_FEATURES', href })
      .then((result) => {
        if (result?.ok) injectedRoutes.add(key);
      })
      .finally(() => pendingRoutes.delete(key));
  }

  function handleRouteChange() {
    const href = location.href;
    if (href === lastHref) return;

    let samePath = false;
    try { samePath = new URL(href).pathname === new URL(lastHref).pathname; } catch {}
    lastHref = href;
    if (samePath) return;

    queuedHref = href;
    if (queuedRoute) return;

    queuedRoute = true;
    queueMicrotask(() => {
      queuedRoute = false;
      injectCurrentRoute(queuedHref);
    });
  }

  window.addEventListener('roimpr:route-change', handleRouteChange);
  window.addEventListener('popstate', handleRouteChange);
  window.addEventListener('hashchange', handleRouteChange);

  injectCurrentRoute();
  if (!document.documentElement) {
    document.addEventListener('DOMContentLoaded', () => {
      startNavFeatureWatcher();
      injectCurrentRoute();
    }, { once: true });
  } else {
    startNavFeatureWatcher();
  }
})();
