'use strict';

importScripts('asset-dependency-parser.js');

const API_ORIGIN = 'https://avatar.roblox.com';
const THUMBNAIL_ORIGIN = 'https://thumbnails.roblox.com';
const CATALOG_ORIGIN = 'https://catalog.roblox.com';
const USER_SETTINGS_ORIGIN = 'https://apis.roblox.com';
const OPEN_CLOUD_ORIGIN = 'https://apis.roblox.com';
const AUTHENTICATED_USER_ORIGIN = 'https://users.roblox.com';
const ECONOMY_ORIGIN = 'https://economy.roblox.com';
const PENDING_ROBUX_GROUP_IDS_KEY = 'roimprPendingRobuxGroupIds';
const pendingRobuxRequestPromises = new Map();
const FRIENDS_ORIGIN = 'https://friends.roblox.com';
const PRESENCE_ORIGIN = 'https://presence.roblox.com';
const GAMES_ORIGIN = 'https://games.roblox.com';
const BADGES_ORIGIN = 'https://badges.roblox.com';
const PAGE_SIZE = 100;
const REQUEST_GAP_MS = 1200;
const CACHE_TTL_MS = 30000;
const DEFAULT_RETRY_MS = 15000;
const MAX_RETRY_MS = 3600000;

const LEGACY_TRACKING_RULE_IDS = [43001, 73001];
const SCRIPT_REPLACEMENT_RULESET_ID = 'roblox-script-replacements';
const EXPERIMENT_REMOVAL_RULESET_ID = 'roblox-experiment-removal';
const PRIVACY_CLEANUP_RULESET_ID = 'roimpr-privacy-cleanup';

const DEFAULT_SETTINGS = Object.freeze({
  cleanHomePage: false,
  privacyScriptReplacementsEnabled: true,
  removeExperimentsEnabled: false,
  privacyCleanTelemetryEnabled: false,
  removePageFooter: false,
  removeLinkParameters: false,
  deletedUserSearchEnabled: false,
  avatarAccessoryAdjustmentEnabled: false,
  badgeSortingEnabled: false,
  favoritePlacesEnabled: false,
  betterServerListEnabled: false,
  quickSaleToggleEnabled: false,
  profileOutfitsEnabled: false,
  mutualFriendsEnabled: false,
  pendingRobuxEnabled: false,
  transactionCounterEnabled: false,
  gameQuickJoinEnabled: false,
  gameServerListsEnabled: false,
  privacyControlsEnabled: false,
  voiceChatStatusEnabled: false,
  chatSettingsEnabled: false,
  adsPreferencesEnabled: false,
  accessoryLimitEnabled: false,
  avatarDeferredApplyEnabled: false,
  removeShimmerEnabled: false,
  sidebarEnabled: false,
  sidebarCollapsed: true,
  sidebarButtonsEnabled: false,
  sidebarButtonProfileCard: false,
  sidebarButtonHome: false,
  sidebarButtonProfile: false,
  sidebarButtonRobloxPlus: false,
  sidebarButtonMessages: false,
  sidebarButtonAvatar: false,
  sidebarButtonInventory: false,
  sidebarButtonTrade: false,
  sidebarButtonCommunities: false,
  sidebarButtonNewsroom: false,
  sidebarButtonOfficialStore: false,
  sidebarButtonGiftCards: false,
  sidebarButtonPlusPromo: false
});

let defaultSettingsPromise = null;
const HOME_FILTER_RESET_KEY = 'roimprHomeFilterResetV3';

async function initializeDefaultSettings() {
  if (!defaultSettingsPromise) {
    defaultSettingsPromise = chrome.storage.local.get([...Object.keys(DEFAULT_SETTINGS), 'omniRecommendationFilterEnabled', HOME_FILTER_RESET_KEY]).then(async (stored) => {
      const missing = {};
      for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
        if (typeof stored[key] !== 'boolean') missing[key] = value;
      }
      // Reset the Home filter once after restoring the native Home bundle.
      // The full feed stays the default; later user changes remain persistent.
      if (stored[HOME_FILTER_RESET_KEY] !== true) {
        missing.cleanHomePage = false;
        missing[HOME_FILTER_RESET_KEY] = true;
      }
      if (Object.keys(missing).length) await chrome.storage.local.set(missing);
      if (Object.hasOwn(stored, 'omniRecommendationFilterEnabled')) {
        await chrome.storage.local.remove('omniRecommendationFilterEnabled');
      }
    });
  }
  return defaultSettingsPromise;
}

const DYNAMIC_SCRIPT_PREFIX = 'roimpr-';
const ROBLOX_ALL_PAGES = ['https://www.roblox.com/*'];
const ROBLOX_INVENTORY_PAGES = [
  'https://www.roblox.com/users/inventory*',
  'https://www.roblox.com/users/*/inventory*',
  'https://www.roblox.com/*/users/inventory*',
  'https://www.roblox.com/*/users/*/inventory*'
];
const ROBLOX_AVATAR_PAGES = [
  'https://www.roblox.com/my/avatar*',
  'https://www.roblox.com/*/my/avatar*'
];
const ROBLOX_GAME_PAGES = [
  'https://www.roblox.com/games/*',
  'https://www.roblox.com/*/games/*'
];
const ROBLOX_CATALOG_ITEM_PAGES = [
  'https://www.roblox.com/catalog/*',
  'https://www.roblox.com/*/catalog/*'
];
const ROBLOX_USER_FRIEND_PAGES = [
  'https://www.roblox.com/users/*/friends*',
  'https://www.roblox.com/*/users/*/friends*'
];
const CREATOR_HUB_PAGES = ['https://create.roblox.com/*'];
const contentSettingKeys = new Set([
  'betterServerListEnabled', 'quickSaleToggleEnabled',
  'cleanHomePage', 'removePageFooter', 'removeLinkParameters', 'deletedUserSearchEnabled',
  'avatarAccessoryAdjustmentEnabled', 'badgeSortingEnabled', 'favoritePlacesEnabled', 'profileOutfitsEnabled',
  'transactionCounterEnabled', 'mutualFriendsEnabled', 'pendingRobuxEnabled', 'gameQuickJoinEnabled', 'gameServerListsEnabled',
  'privacyControlsEnabled', 'voiceChatStatusEnabled', 'chatSettingsEnabled', 'adsPreferencesEnabled', 'accessoryLimitEnabled', 'avatarDeferredApplyEnabled', 'removeShimmerEnabled',
  'sidebarEnabled', 'sidebarCollapsed', 'sidebarButtonsEnabled',
  'privacyScriptReplacementsEnabled', 'privacyCleanTelemetryEnabled'
]);
let contentScriptSyncPromise = null;
let contentScriptSyncRequested = false;

function buildContentScriptRegistrations(settings) {
  const registrations = [];
  if (settings.privacyScriptReplacementsEnabled !== false && settings.privacyCleanTelemetryEnabled === true) {
    registrations.push({
      id: 'roimpr-privacy-network-cleaner', matches: ROBLOX_ALL_PAGES,
      js: ['privacy-network-cleaner-main.js'], runAt: 'document_start',
      world: 'MAIN', persistAcrossSessions: true
    });
  }
  const routeFeatureNeeded = Boolean(
    settings.cleanHomePage || settings.removePageFooter || settings.removeLinkParameters || settings.deletedUserSearchEnabled ||
    settings.profileOutfitsEnabled || settings.transactionCounterEnabled || settings.mutualFriendsEnabled ||
    settings.gameQuickJoinEnabled || settings.gameServerListsEnabled ||
    settings.privacyControlsEnabled || settings.voiceChatStatusEnabled || settings.chatSettingsEnabled || settings.adsPreferencesEnabled || settings.badgeSortingEnabled || settings.favoritePlacesEnabled ||
    settings.accessoryLimitEnabled
  );

  if (routeFeatureNeeded) {
    registrations.push({
      id: 'roimpr-route-loader', matches: ROBLOX_ALL_PAGES, js: ['route-feature-loader.js'],
      runAt: 'document_start', world: 'ISOLATED', persistAcrossSessions: true
    });
    registrations.push({
      id: 'roimpr-route-bridge', matches: ROBLOX_ALL_PAGES, js: ['profile-route-bridge.js'],
      runAt: 'document_start', world: 'MAIN', persistAcrossSessions: true
    });
  }

  if (settings.voiceChatStatusEnabled) registrations.push({
    id: 'roimpr-voice-chat-watch', matches: ROBLOX_ALL_PAGES, js: ['voice-chat-watch-main.js'],
    runAt: 'document_start', world: 'MAIN', persistAcrossSessions: true
  });
  if (settings.accessoryLimitEnabled) registrations.push({
    id: 'roimpr-accessory-limit', matches: ROBLOX_AVATAR_PAGES, js: ['accessory-limit.js'],
    runAt: 'document_start', world: 'MAIN', persistAcrossSessions: true
  });
  if (settings.removeShimmerEnabled) registrations.push({
    id: 'roimpr-no-shimmer', matches: ROBLOX_ALL_PAGES, css: ['no-shimmer.css'],
    runAt: 'document_start', persistAcrossSessions: true
  });
  if (settings.avatarDeferredApplyEnabled) registrations.push({
    id: 'roimpr-avatar-deferred', matches: ROBLOX_AVATAR_PAGES, js: ['avatar-deferred.js'],
    runAt: 'document_start', world: 'MAIN', persistAcrossSessions: true
  });
  if (settings.avatarAccessoryAdjustmentEnabled) registrations.push({
    id: 'roimpr-avatar-adjustment', matches: ROBLOX_AVATAR_PAGES, js: ['avatar-accessory-adjustment.js'],
    runAt: 'document_idle', world: 'ISOLATED', persistAcrossSessions: true
  });
  if (settings.sidebarEnabled || settings.sidebarButtonsEnabled) registrations.push({
    id: 'roimpr-sidebar', matches: ROBLOX_ALL_PAGES, js: ['sidebar-collapse.js'],
    runAt: 'document_start', world: 'ISOLATED', persistAcrossSessions: true
  });
  if (settings.sidebarEnabled && settings.sidebarCollapsed) registrations.push({
    id: 'roimpr-sidebar-preload', matches: ROBLOX_ALL_PAGES, css: ['sidebar-preload.css'],
    runAt: 'document_start', persistAcrossSessions: true
  });
  if (settings.quickSaleToggleEnabled) {
    registrations.push({
      id: 'roimpr-sale-toggle', matches: CREATOR_HUB_PAGES, js: ['sale-toggle.js'],
      runAt: 'document_idle', world: 'ISOLATED', persistAcrossSessions: true
    });
  }
  if (settings.betterServerListEnabled) {
    registrations.push({
      id: 'roimpr-server-list-main', matches: ROBLOX_GAME_PAGES, js: ['server-list-main.js'],
      runAt: 'document_start', world: 'MAIN', persistAcrossSessions: true
    });
    registrations.push({
      id: 'roimpr-server-list', matches: ROBLOX_GAME_PAGES, js: ['server-list.js'],
      runAt: 'document_idle', world: 'ISOLATED', persistAcrossSessions: true
    });
  }
  if (settings.deletedUserSearchEnabled) registrations.push({
    id: 'roimpr-user-search', matches: ROBLOX_ALL_PAGES, js: ['user-search.js'],
    runAt: 'document_idle', world: 'ISOLATED', persistAcrossSessions: true
  });
  registrations.push({
    id: 'roimpr-catalog-dependencies', matches: ROBLOX_CATALOG_ITEM_PAGES, js: ['catalog-dependencies.js'],
    runAt: 'document_idle', world: 'ISOLATED', persistAcrossSessions: true
  });
  if (settings.mutualFriendsEnabled) registrations.push({
    id: 'roimpr-mutual-friends', matches: ROBLOX_USER_FRIEND_PAGES, js: ['mutual-friends.js'],
    runAt: 'document_idle', world: 'ISOLATED', persistAcrossSessions: true
  });
  if (settings.pendingRobuxEnabled) registrations.push({
    id: 'roimpr-pending-robux', matches: ROBLOX_ALL_PAGES, js: ['pending-robux.js'],
    runAt: 'document_idle', world: 'ISOLATED', persistAcrossSessions: true
  });

  return registrations;
}

function registrationSignature(script) {
  return JSON.stringify({
    matches: script.matches, js: script.js, css: script.css, runAt: script.runAt, world: script.world,
    persistAcrossSessions: script.persistAcrossSessions
  });
}

async function syncContentScriptRegistrations() {
  contentScriptSyncRequested = true;
  if (contentScriptSyncPromise) return contentScriptSyncPromise;

  contentScriptSyncPromise = (async () => {
    do {
      contentScriptSyncRequested = false;
      await initializeDefaultSettings();
      const stored = await chrome.storage.local.get(Object.keys(DEFAULT_SETTINGS));
      const settings = { ...DEFAULT_SETTINGS, ...stored };
      const desired = buildContentScriptRegistrations(settings);
      const current = await chrome.scripting.getRegisteredContentScripts();
      const currentOwned = current.filter((script) => script.id.startsWith(DYNAMIC_SCRIPT_PREFIX));
      const desiredById = new Map(desired.map((script) => [script.id, script]));
      const currentById = new Map(currentOwned.map((script) => [script.id, script]));

      const removeIds = [];
      for (const [id, currentScript] of currentById) {
        const wanted = desiredById.get(id);
        if (!wanted || registrationSignature(currentScript) !== registrationSignature(wanted)) removeIds.push(id);
      }
      if (removeIds.length) await chrome.scripting.unregisterContentScripts({ ids: removeIds });

      const removedIds = new Set(removeIds);
      const addScripts = desired.filter((script) => !currentById.has(script.id) || removedIds.has(script.id));
      if (addScripts.length) await chrome.scripting.registerContentScripts(addScripts);
    } while (contentScriptSyncRequested);
  })().catch((error) => {
    console.warn('[RoImproved] Could not synchronize feature scripts:', error);
  }).finally(() => {
    contentScriptSyncPromise = null;
    if (contentScriptSyncRequested) syncContentScriptRegistrations();
  });
  return contentScriptSyncPromise;
}

const PRIVACY_DYNAMIC_RULE_MIN = 64000;
const PRIVACY_DYNAMIC_RULE_MAX = 64999;
let privacyRulesSyncQueue = Promise.resolve();

function buildPrivacyDynamicRules(settings) {
  const masterEnabled = settings.privacyScriptReplacementsEnabled !== false;
  const privacyEnabled = masterEnabled && settings.privacyCleanTelemetryEnabled === true;
  const experimentsEnabled = masterEnabled && settings.removeExperimentsEnabled === true;
  const rules = [];
  let id = PRIVACY_DYNAMIC_RULE_MIN + 1;

  if (privacyEnabled) {
    const privacyBundles = [
      ['7b548363d3e1bdfe9d6efa117762c43d52c40a75485beac466a59d9ebac283c0-PlacesList.js',
        '/script-replacements-privacy/7b548363d3e1bdfe9d6efa117762c43d52c40a75485beac466a59d9ebac283c0-PlacesList.js'],
      ['40b1be7d8f2a2e2de40ef3a183267acf4245c02bfc70b1ee3dee7091675365df-GameLaunch.js',
        '/script-replacements-privacy/40b1be7d8f2a2e2de40ef3a183267acf4245c02bfc70b1ee3dee7091675365df-GameLaunch.js'],
      ['664879d899c5ae28f6b44ecd005e7995148312180c152c6884a96fc2ac2a1f25-Thumbnails.js',
        '/script-replacements-privacy/664879d899c5ae28f6b44ecd005e7995148312180c152c6884a96fc2ac2a1f25-Thumbnails.js'],
      ['3c0e10b998687ae2f5abea55c21f70a91c47c927a12542e98adfbd37f8011916-VerificationUpsell.js',
        '/script-replacements-privacy/3c0e10b998687ae2f5abea55c21f70a91c47c927a12542e98adfbd37f8011916-VerificationUpsell.js'],
      ['8367e90f97411de4b9535ddb6b5abca41a0f4e69bf1831b554865eaa3a2f5af7-AccessManagementUpsellV2.js',
        '/script-replacements-privacy/8367e90f97411de4b9535ddb6b5abca41a0f4e69bf1831b554865eaa3a2f5af7-AccessManagementUpsellV2.js']
    ];
    for (const [filename, extensionPath] of privacyBundles) {
      rules.push({
        id: id++, priority: 200,
        action: { type: 'redirect', redirect: { extensionPath } },
        condition: {
          urlFilter: '||js.rbxcdn.com/' + filename + '^',
          requestDomains: ['js.rbxcdn.com'],
          initiatorDomains: ['roblox.com'],
          resourceTypes: ['script']
        }
      });
    }

    const blockedFilters = [
      '||px-cloud.net^',
      '||ns1p.net^',
      '||sentry.io^',
      '||sentry-cdn.com^',
      '||sentry-relay.rbxinfra.com^',
      '||withpersona.com^',
      '||withpersona-staging.com^',
      '||google-analytics.com^',
      '||googletagmanager.com^',
      '||analytics.google.com^',
      '||doubleclick.net^',
      '||apis.roblox.com/experience-signals-ingest/public/',
      '||metrics.roblox.com/v1/games/report-event',
      '||ecsv2.roblox.com/www/e.png^',
      '||apis.roblox.com/user-heartbeats-api/pulse'
    ];
    for (const urlFilter of blockedFilters) {
      rules.push({
        id: id++, priority: 200,
        action: { type: 'block' },
        condition: { urlFilter }
      });
    }

    rules.push({
      id: id++, priority: 200,
      action: {
        type: 'redirect',
        redirect: {
          transform: {
            queryTransform: {
              removeParams: ['cpuCores', 'maxResolution', 'maxMemory', 'sessionId']
            }
          }
        }
      },
      condition: {
        urlFilter: '||apis.roblox.com/explore-api/v1/get-sorts^',
        requestMethods: ['get'],
        resourceTypes: ['xmlhttprequest']
      }
    });
  }

  if (experimentsEnabled) {
    rules.push({
      id: 64201, priority: 200,
      action: {
        type: 'redirect',
        redirect: {
          extensionPath: '/script-replacements/35639994051921a3460fc6295c3c45138ea72a065cab1d4f846279ac36a0ff3a-Experimentation.js'
        }
      },
      condition: {
        urlFilter: '||js.rbxcdn.com/35639994051921a3460fc6295c3c45138ea72a065cab1d4f846279ac36a0ff3a-Experimentation.js^',
        requestDomains: ['js.rbxcdn.com'],
        initiatorDomains: ['roblox.com'],
        resourceTypes: ['script']
      }
    });
    rules.push({
      id: 64202, priority: 200,
      action: { type: 'block' },
      condition: { urlFilter: '||apis.roblox.com/product-experimentation-platform/' }
    });
  }
  return rules;
}

async function syncPrivacyScriptReplacementsNow() {
  await initializeDefaultSettings();
  const stored = await chrome.storage.local.get([
    'privacyScriptReplacementsEnabled',
    'removeExperimentsEnabled',
    'privacyCleanTelemetryEnabled'
  ]);
  const masterEnabled = stored.privacyScriptReplacementsEnabled !== false;
  const desiredRules = buildPrivacyDynamicRules(stored);
  const existingRules = await chrome.declarativeNetRequest.getDynamicRules();
  const removeRuleIds = existingRules
    .filter(rule => rule.id >= PRIVACY_DYNAMIC_RULE_MIN && rule.id <= PRIVACY_DYNAMIC_RULE_MAX)
    .map(rule => rule.id);

  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds,
    addRules: desiredRules
  });

  const enabled = await chrome.declarativeNetRequest.getEnabledRulesets();
  const desiredStatic = new Map([
    [SCRIPT_REPLACEMENT_RULESET_ID, masterEnabled],
    [EXPERIMENT_REMOVAL_RULESET_ID, false],
    [PRIVACY_CLEANUP_RULESET_ID, false]
  ]);
  const enableRuleSetIds = [], disableRuleSetIds = [];
  for (const [rulesetId, shouldEnable] of desiredStatic) {
    if (shouldEnable !== enabled.includes(rulesetId)) {
      (shouldEnable ? enableRuleSetIds : disableRuleSetIds).push(rulesetId);
    }
  }
  if (enableRuleSetIds.length || disableRuleSetIds.length) {
    await chrome.declarativeNetRequest.updateEnabledRulesets({ enableRuleSetIds, disableRuleSetIds });
  }

  const [verifiedDynamic, verifiedStatic] = await Promise.all([
    chrome.declarativeNetRequest.getDynamicRules(),
    chrome.declarativeNetRequest.getEnabledRulesets()
  ]);
  const actualIds = new Set(verifiedDynamic.map(rule => rule.id));
  const missing = desiredRules.filter(rule => !actualIds.has(rule.id)).map(rule => rule.id);
  if (missing.length) throw new Error('Privacy rules missing after update: ' + missing.join(','));
  for (const [rulesetId, shouldEnable] of desiredStatic) {
    if (verifiedStatic.includes(rulesetId) !== shouldEnable) {
      throw new Error('Static ruleset activation mismatch: ' + rulesetId);
    }
  }
  return {
    privacyEnabled: masterEnabled && stored.privacyCleanTelemetryEnabled === true,
    experimentsEnabled: masterEnabled && stored.removeExperimentsEnabled === true,
    dynamicRuleCount: desiredRules.length
  };
}

function syncPrivacyScriptReplacements() {
  const operation = privacyRulesSyncQueue.then(
    syncPrivacyScriptReplacementsNow,
    syncPrivacyScriptReplacementsNow
  );
  privacyRulesSyncQueue = operation.catch(() => {});
  return operation;
}
async function removeLegacyTrackingRules() {
  try {
    await chrome.declarativeNetRequest.updateDynamicRules({
      removeRuleIds: LEGACY_TRACKING_RULE_IDS
    });
  } catch {}
}

function runStartupTasks() {
  removeLegacyTrackingRules();
  initializeDefaultSettings().then(() => Promise.all([
    syncContentScriptRegistrations(),
    syncPrivacyScriptReplacements()
  ])).catch(error => {
    console.warn('[RoImproved] Startup synchronization failed:', error);
  });
  migrateLegacyThumbnailApiKey().catch(() => {});
}

chrome.runtime.onInstalled.addListener(runStartupTasks);
chrome.runtime.onStartup.addListener(runStartupTasks);

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (Object.keys(changes).some((key) => contentSettingKeys.has(key))) syncContentScriptRegistrations();
  if (['privacyScriptReplacementsEnabled', 'removeExperimentsEnabled', 'privacyCleanTelemetryEnabled'].some((key) => Object.hasOwn(changes, key))) {
    syncPrivacyScriptReplacements().catch(error =>
      console.warn('[RoImproved] Privacy rules synchronization failed:', error)
    );
  }
});

function routeFeatureFiles(href, settings) {
  let url;
  try { url = new URL(href); } catch { return []; }
  if (url.origin !== 'https://www.roblox.com') return [];
  const path = url.pathname.replace(/^\/[a-z]{2}(?:-[a-z]{2})?\//i, '/').replace(/\/+$/, '') || '/';
  if (path === '/' || path === '/home') {
    const files = [];
    if (settings.removeLinkParameters) files.push({ file: 'home-feed-bridge.js', world: 'ISOLATED' });
    if (settings.removeLinkParameters) files.push({ file: 'home-chart-links.js', world: 'ISOLATED' });
    if (settings.gameQuickJoinEnabled || settings.gameServerListsEnabled) files.push({ file: 'home-game-actions.js', world: 'ISOLATED' });
    return files;
  }
  if (/^\/charts(?:\/|$)/.test(path)) {
    return settings.removeLinkParameters ? [{ file: 'home-chart-links.js', world: 'ISOLATED' }] : [];
  }
  if (/^\/users\/\d+\/profile(?:\/|$)/.test(path)) {
    return settings.profileOutfitsEnabled ? [{ file: 'outfits-gallery.js', world: 'ISOLATED' }] : [];
  }
  if (/^\/users\/\d+\/friends(?:\/|$)/.test(path)) {
    return settings.mutualFriendsEnabled ? [{ file: 'mutual-friends.js', world: 'ISOLATED' }] : [];
  }
  if (/^\/transactions(?:\/|$)/.test(path)) {
    return settings.transactionCounterEnabled ? [{ file: 'transaction-counter.js', world: 'ISOLATED' }] : [];
  }
  if (/^\/users\/(?:\d+\/)?inventory(?:\/|$)/.test(path)) {
    return settings.badgeSortingEnabled ? [{ file: 'badge-sorting.js', world: 'ISOLATED' }] : [];
  }
  if (/^\/users\/\d+\/favorites(?:\/|$)/.test(path)) {
    return settings.favoritePlacesEnabled ? [{ file: 'favorite-places.js', world: 'ISOLATED' }] : [];
  }
  return [];
}

async function injectRouteFeatures(sender, href) {
  const tabId = sender?.tab?.id;
  if (!Number.isInteger(tabId)) return;
  const stored = await chrome.storage.local.get(Object.keys(DEFAULT_SETTINGS));
  const settings = { ...DEFAULT_SETTINGS, ...stored };
  const features = routeFeatureFiles(href, settings);
  await Promise.all(features.map((feature) => chrome.scripting.executeScript({
    target: { tabId, frameIds: [0] }, files: [feature.file], world: feature.world
  })));
}

const originQueues = new Map();
const lastRequestAt = new Map();
const responseCache = new Map();
const originRateLimitUntil = new Map();
const parallelProfileRequests = new Map();
const fastSearchQueues = new Map();
const fastSearchInFlight = new Map();
const fastSearchLastRequestAt = new Map();
const FAST_SEARCH_REQUEST_GAP_MS = 100;
const FAST_SEARCH_CACHE_TTL_MS = 60000;
const GENERATED_THUMBNAIL_TTL_MS = 30 * 60 * 1000;
const generatedThumbnailCache = new Map();
const generatedThumbnailInFlight = new Map();

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function validGeneratedThumbnailUrl(value) {
  if (typeof value !== 'string' || value.length > 4096) return '';
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    const trustedHost = host === 'rbxcdn.com' || host.endsWith('.rbxcdn.com') ||
      host === 'roblox.com' || host.endsWith('.roblox.com') ||
      host === 'robloxusercontent.com' || host.endsWith('.robloxusercontent.com');
    return url.protocol === 'https:' && !url.username && !url.password && trustedHost ? url.href : '';
  } catch {
    return '';
  }
}

function getOpenCloudError(payload, fallback = 'Roblox Open Cloud did not return a thumbnail.') {
  const message = payload?.error?.message || payload?.errors?.[0]?.message || payload?.message;
  return typeof message === 'string' && message.trim() ? message.trim().slice(0, 300) : fallback;
}

function retryDelayFromResponse(response, fallback = 900) {
  const raw = response?.headers?.get?.('retry-after');
  if (!raw) return fallback;
  const seconds = Number(raw);
  if (Number.isFinite(seconds)) return Math.max(250, Math.min(10000, seconds * 1000));
  const date = Date.parse(raw);
  return Number.isFinite(date) ? Math.max(250, Math.min(10000, date - Date.now())) : fallback;
}

const THUMBNAIL_KEY_DB_NAME = 'roimpr-secret-storage';
const THUMBNAIL_KEY_DB_VERSION = 1;
const THUMBNAIL_KEY_STORE = 'secrets';
const THUMBNAIL_KEY_RECORD = 'openCloudThumbnailApiKey';
const THUMBNAIL_KEY_AAD = new TextEncoder().encode('RoImproved:OpenCloudThumbnailApiKey:v1');
const THUMBNAIL_KEY_ENCODER = new TextEncoder();
const THUMBNAIL_KEY_DECODER = new TextDecoder();
let thumbnailApiKeyCache = '';
let thumbnailKeyWriteQueue = Promise.resolve();
let thumbnailSessionAccessPromise = null;

function ensureThumbnailSessionAccess() {
  if (!thumbnailSessionAccessPromise) {
    thumbnailSessionAccessPromise = chrome.storage.session.setAccessLevel({
      accessLevel: 'TRUSTED_CONTEXTS'
    }).catch(() => {});
  }
  return thumbnailSessionAccessPromise;
}

function isValidThumbnailApiKey(value) {
  return typeof value === 'string' && value.trim().length >= 20 && value.trim().length <= 2048;
}

function serializeThumbnailKeyWrite(operation) {
  const result = thumbnailKeyWriteQueue.then(operation, operation);
  thumbnailKeyWriteQueue = result.catch(() => {});
  return result;
}

function openThumbnailKeyDatabase() {
  return new Promise((resolve, reject) => {
    let request;
    try {
      request = indexedDB.open(THUMBNAIL_KEY_DB_NAME, THUMBNAIL_KEY_DB_VERSION);
    } catch (error) {
      reject(error);
      return;
    }
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(THUMBNAIL_KEY_STORE)) {
        database.createObjectStore(THUMBNAIL_KEY_STORE);
      }
    };
    request.onsuccess = () => {
      const database = request.result;
      database.onversionchange = () => database.close();
      resolve(database);
    };
    request.onerror = () => reject(request.error || new Error('Could not open encrypted key storage.'));
    request.onblocked = () => reject(new Error('Encrypted key storage is busy. Close other RoImproved windows and retry.'));
  });
}

async function thumbnailKeyStoreRequest(mode, operation) {
  const database = await openThumbnailKeyDatabase();
  return new Promise((resolve, reject) => {
    let result;
    try {
      const transaction = database.transaction(THUMBNAIL_KEY_STORE, mode);
      const request = operation(transaction.objectStore(THUMBNAIL_KEY_STORE));
      request.onsuccess = () => { result = request.result; };
      request.onerror = () => {
        database.close();
        reject(request.error || new Error('Encrypted key storage operation failed.'));
      };
      transaction.oncomplete = () => {
        database.close();
        resolve(result);
      };
      transaction.onerror = transaction.onabort = () => {
        database.close();
        reject(transaction.error || new Error('Encrypted key storage transaction failed.'));
      };
    } catch (error) {
      database.close();
      reject(error);
    }
  });
}

async function getOrCreateThumbnailInstallationKey() {
  const existing = await thumbnailKeyStoreRequest('readonly', (store) => store.get('installation-key'));
  if (existing) {
    if (existing.type !== 'secret' || existing.extractable !== false ||
        existing.algorithm?.name !== 'AES-GCM' || existing.algorithm?.length !== 256 ||
        !existing.usages?.includes('encrypt') || !existing.usages?.includes('decrypt')) {
      throw new Error('The installation encryption key is invalid. Clear the saved API key and save it again.');
    }
    return existing;
  }

  const generated = await crypto.subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
  await thumbnailKeyStoreRequest('readwrite', (store) => store.put(generated, 'installation-key'));
  return generated;
}

async function readEncryptedThumbnailApiKey() {
  const [record, cryptoKey] = await Promise.all([
    thumbnailKeyStoreRequest('readonly', (store) => store.get(THUMBNAIL_KEY_RECORD)),
    thumbnailKeyStoreRequest('readonly', (store) => store.get('installation-key'))
  ]);
  if (!record) return '';
  if (record.version !== 1 || !cryptoKey || cryptoKey.type !== 'secret' ||
      cryptoKey.extractable !== false || cryptoKey.algorithm?.name !== 'AES-GCM' ||
      cryptoKey.algorithm?.length !== 256 || !Array.isArray(record.iv) ||
      record.iv.length !== 12 || !(record.ciphertext instanceof ArrayBuffer)) {
    throw new Error('The saved encrypted API key is invalid. Clear it and save the key again.');
  }

  const plaintext = await crypto.subtle.decrypt({
    name: 'AES-GCM',
    iv: new Uint8Array(record.iv),
    additionalData: THUMBNAIL_KEY_AAD,
    tagLength: 128
  }, cryptoKey, record.ciphertext);
  const value = THUMBNAIL_KEY_DECODER.decode(plaintext);
  if (!isValidThumbnailApiKey(value)) {
    throw new Error('The saved encrypted API key could not be validated. Clear it and save the key again.');
  }
  return value.trim();
}

async function writeEncryptedThumbnailApiKey(value) {
  if (!isValidThumbnailApiKey(value)) throw new Error('Enter a valid-looking Open Cloud API key (20–2048 characters).');
  const cryptoKey = await getOrCreateThumbnailInstallationKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({
    name: 'AES-GCM',
    iv,
    additionalData: THUMBNAIL_KEY_AAD,
    tagLength: 128
  }, cryptoKey, THUMBNAIL_KEY_ENCODER.encode(value.trim()));

  await thumbnailKeyStoreRequest('readwrite', (store) => store.put({
    version: 1,
    iv: Array.from(iv),
    ciphertext
  }, THUMBNAIL_KEY_RECORD));
}

async function removeEncryptedThumbnailApiKey() {
  await thumbnailKeyStoreRequest('readwrite', (store) => {
    store.delete(THUMBNAIL_KEY_RECORD);
    return store.delete('installation-key');
  });
}

async function hasEncryptedThumbnailApiKey() {
  return Boolean(await thumbnailKeyStoreRequest('readonly', (store) => store.getKey(THUMBNAIL_KEY_RECORD)));
}

async function migrateLegacyThumbnailApiKey() {
  await ensureThumbnailSessionAccess();
  return serializeThumbnailKeyWrite(async () => {
    const legacy = await chrome.storage.local.get('openCloudThumbnailApiKey');
    const value = typeof legacy?.openCloudThumbnailApiKey === 'string'
      ? legacy.openCloudThumbnailApiKey.trim()
      : '';
    if (!value) return false;

    const alreadyEncrypted = await hasEncryptedThumbnailApiKey();
    if (!alreadyEncrypted && isValidThumbnailApiKey(value)) {
      await writeEncryptedThumbnailApiKey(value);
      thumbnailApiKeyCache = value;
    }
    await chrome.storage.local.remove('openCloudThumbnailApiKey');
    return !alreadyEncrypted && isValidThumbnailApiKey(value);
  });
}

async function saveThumbnailApiKey(value, remember) {
  await ensureThumbnailSessionAccess();
  const key = typeof value === 'string' ? value.trim() : '';
  if (!isValidThumbnailApiKey(key)) {
    return { ok: false, message: 'Enter a valid-looking Open Cloud API key (20–2048 characters).' };
  }
  if (typeof remember !== 'boolean') return { ok: false, message: 'Invalid remember setting.' };

  await serializeThumbnailKeyWrite(async () => {
    if (remember) {
      await writeEncryptedThumbnailApiKey(key);
      await chrome.storage.session.remove('openCloudThumbnailApiKey');
    } else {
      await chrome.storage.session.set({ openCloudThumbnailApiKey: key });
      await removeEncryptedThumbnailApiKey();
    }
    await chrome.storage.local.remove('openCloudThumbnailApiKey');
    thumbnailApiKeyCache = key;
  });
  return { ok: true, remembered: remember, message: remember
    ? 'API key encrypted and saved on this device.'
    : 'API key saved for this browser session only.' };
}

async function clearThumbnailApiKey() {
  await ensureThumbnailSessionAccess();
  await serializeThumbnailKeyWrite(async () => {
    thumbnailApiKeyCache = '';
    await Promise.all([
      chrome.storage.session.remove('openCloudThumbnailApiKey'),
      chrome.storage.local.remove('openCloudThumbnailApiKey'),
      removeEncryptedThumbnailApiKey()
    ]);
  });
}

async function getThumbnailApiKeyStatus() {
  await ensureThumbnailSessionAccess();
  await migrateLegacyThumbnailApiKey();
  const [session, remembered] = await Promise.all([
    chrome.storage.session.get('openCloudThumbnailApiKey'),
    hasEncryptedThumbnailApiKey()
  ]);
  const sessionKey = isValidThumbnailApiKey(session?.openCloudThumbnailApiKey);
  return { ok: true, remembered, sessionOnly: sessionKey && !remembered, configured: remembered || sessionKey };
}

async function getSessionThumbnailApiKey() {
  await ensureThumbnailSessionAccess();
  if (isValidThumbnailApiKey(thumbnailApiKeyCache)) return thumbnailApiKeyCache;

  try {
    const session = await chrome.storage.session.get('openCloudThumbnailApiKey');
    if (isValidThumbnailApiKey(session?.openCloudThumbnailApiKey)) {
      thumbnailApiKeyCache = session.openCloudThumbnailApiKey.trim();
      return thumbnailApiKeyCache;
    }

    const encrypted = await readEncryptedThumbnailApiKey();
    if (encrypted) {
      thumbnailApiKeyCache = encrypted;
      return encrypted;
    }

    await migrateLegacyThumbnailApiKey();
    if (isValidThumbnailApiKey(thumbnailApiKeyCache)) return thumbnailApiKeyCache;
  } catch {
    return '';
  }
  return '';
}

function isTrustedThumbnailKeyPopup(sender) {
  const source = sender?.url || '';
  try {
    const url = new URL(source);
    return sender?.id === chrome.runtime.id &&
      url.protocol === 'chrome-extension:' &&
      url.hostname === chrome.runtime.id &&
      url.pathname === '/popup.html';
  } catch {
    return false;
  }
}

async function handleThumbnailKeyMessage(message) {
  switch (message?.type) {
    case 'ROIMPR_THUMBNAIL_KEY_STATUS':
      return getThumbnailApiKeyStatus();
    case 'ROIMPR_THUMBNAIL_KEY_SAVE':
      return saveThumbnailApiKey(message.key, message.remember);
    case 'ROIMPR_THUMBNAIL_KEY_CLEAR':
      await clearThumbnailApiKey();
      return { ok: true };
    case 'ROIMPR_THUMBNAIL_KEY_TEST':
      return testGeneratedThumbnailApiKey(message.userId);
    default:
      return { ok: false, message: 'Unsupported API key operation.' };
  }
}

async function requestOpenCloudJson(path, apiKey) {
  let url;
  try {
    url = new URL(path, OPEN_CLOUD_ORIGIN);
  } catch {
    return { ok: false, status: 400, payload: null, message: 'Invalid Open Cloud request path.' };
  }
  if (url.origin !== OPEN_CLOUD_ORIGIN) return { ok: false, status: 400, payload: null, message: 'Open Cloud request was blocked because its host was not trusted.' };
  const response = await fetch(url.href, {
    method: 'GET',
    credentials: 'omit',
    cache: 'no-store',
    headers: { Accept: 'application/json', 'x-api-key': apiKey }
  });
  const raw = await response.text().catch(() => '');
  let payload = null;
  try { payload = raw ? JSON.parse(raw) : null; } catch { payload = null; }
  return {
    ok: response.ok,
    status: response.status,
    payload,
    message: response.ok ? '' : getOpenCloudError(payload, `Open Cloud request failed (HTTP ${response.status}).`),
    retryAfterMs: response.status === 429 || response.status >= 500 ? retryDelayFromResponse(response) : 0
  };
}

function normalizeThumbnailOperationPath(operationPath, userId) {
  if (typeof operationPath !== 'string' || operationPath.length > 4096) return '';
  let path = operationPath.trim();
  if (!path) return '';

  if (/^https:\/\//i.test(path)) {
    try {
      const parsed = new URL(path);
      if (parsed.origin !== OPEN_CLOUD_ORIGIN) return '';
      path = parsed.pathname;
    } catch { return ''; }
  }

  path = path.replace(/^\/+/, '');
  if (path.startsWith('cloud/v2/')) path = path.slice('cloud/v2/'.length);
  if (!path.startsWith('users/')) return '';

  const match = path.match(/^users\/(\d+)\/operations\/([^/?#]+)$/);
  if (!match || match[1] !== String(userId)) return '';
  const operationId = match[2];
  if (!/^[A-Za-z0-9._~%+=-]{1,3000}$/.test(operationId)) return '';
  return `/cloud/v2/users/${encodeURIComponent(String(userId))}/operations/${operationId}`;
}

function generatedThumbnailVariants(imageUrl, source) {
  const safe = validGeneratedThumbnailUrl(imageUrl);
  if (!safe) return { imageUrl: '', headshotUrl: '', fullAvatarUrl: '' };
  if (source === 'open-cloud') {
    const upgraded = safe
      .replace(/AvatarHeadshot/g, 'Avatar')
      .replace(/\/(\d+)\/\1\//, '/420/420/')
      .replace(/\/Png\/?$/, '/Png/noFilter')
      .replace(/\/isCircular$/, '/noFilter');
    const fullAvatarUrl = /AvatarHeadshot/i.test(safe) && upgraded !== safe ? validGeneratedThumbnailUrl(upgraded) : '';
    return { imageUrl: safe, headshotUrl: safe, fullAvatarUrl };
  }
  return { imageUrl: safe, headshotUrl: '', fullAvatarUrl: safe };
}

function cacheGeneratedThumbnail(userId, imageUrl, source) {
  const key = String(userId);
  const existing = generatedThumbnailCache.get(key);
  if (existing?.source === 'open-cloud' && source !== 'open-cloud' &&
      Date.now() - existing.timestamp < GENERATED_THUMBNAIL_TTL_MS) return;
  generatedThumbnailCache.set(key, {
    imageUrl,
    source,
    timestamp: Date.now()
  });
  if (generatedThumbnailCache.size > 300) {
    generatedThumbnailCache.delete(generatedThumbnailCache.keys().next().value);
  }
}

async function requestOpenCloudUserThumbnail(userId, apiKey) {
  if (!apiKey) {
    return { imageUrl: '', source: 'none', status: 0, error: 'No Open Cloud API key is configured.' };
  }

  const startPath = `/cloud/v2/users/${encodeURIComponent(String(userId))}:generateThumbnail`;
  let start = await requestOpenCloudJson(startPath, apiKey).catch(() => ({
    ok: false, status: 0, message: 'Could not contact Roblox Open Cloud.'
  }));

  if (!start.ok && start.retryAfterMs && (start.status === 429 || start.status >= 500)) {
    await sleep(start.retryAfterMs);
    start = await requestOpenCloudJson(startPath, apiKey).catch(() => ({
      ok: false, status: 0, message: 'Could not contact Roblox Open Cloud.'
    }));
  }
  if (!start.ok || !start.payload || typeof start.payload !== 'object') {
    const error = start.status === 401 || start.status === 403
      ? `${start.message || 'Open Cloud rejected the API key.'} Check that the key is active and has access to Generate User Thumbnail.`
      : (start.message || 'Open Cloud did not start thumbnail generation.');
    return { imageUrl: '', source: 'none', status: start.status || 0, error };
  }

  let operation = start.payload;
  for (let attempt = 0; attempt < 40; attempt += 1) {
    if (operation?.error) {
      return {
        imageUrl: '', source: 'none', status: 200,
        error: getOpenCloudError(operation, 'Roblox could not generate this account thumbnail.')
      };
    }

    if (operation?.done === true) {
      const imageUrl = validGeneratedThumbnailUrl(operation?.response?.imageUri);
      if (!imageUrl) {
        return {
          imageUrl: '', source: 'none', status: 200,
          error: 'Generation completed, but Roblox did not return a supported image URL.'
        };
      }
      return { imageUrl, source: 'open-cloud', status: 200, error: '' };
    }

    const operationPath = normalizeThumbnailOperationPath(
      operation?.path || operation?.name || operation?.operationPath,
      userId
    );
    if (!operationPath) {
      return {
        imageUrl: '', source: 'none', status: 200,
        error: 'Roblox returned an operation without a valid polling path.'
      };
    }

    const delay = attempt < 3 ? 500 : attempt < 12 ? 850 : 1250;
    await sleep(delay);
    let poll = await requestOpenCloudJson(operationPath, apiKey).catch(() => ({
      ok: false, status: 0, message: 'Could not check the thumbnail generation operation.'
    }));
    if (!poll.ok && poll.retryAfterMs && (poll.status === 429 || poll.status >= 500)) {
      await sleep(poll.retryAfterMs);
      poll = await requestOpenCloudJson(operationPath, apiKey).catch(() => ({
        ok: false, status: 0, message: 'Could not check the thumbnail generation operation.'
      }));
    }
    if (!poll.ok) {
      return {
        imageUrl: '', source: 'none', status: poll.status || 0,
        error: poll.message || 'Thumbnail operation polling failed.'
      };
    }
    if (!poll.payload || typeof poll.payload !== 'object') {
      return {
        imageUrl: '', source: 'none', status: poll.status || 0,
        error: 'Roblox returned an invalid thumbnail operation response.'
      };
    }
    operation = poll.payload;
  }

  return { imageUrl: '', source: 'none', status: 408, error: 'Thumbnail generation timed out. Try again later.' };
}

async function requestAvatarRenderThumbnail(userId) {
  const id = validUserId(userId);
  if (!id) return { imageUrl: '', source: 'none', status: 400, error: 'Invalid Roblox user ID.' };

  try {
    let avatar = null;
    let avatarStatus = 0;
    let avatarMessage = '';
    const modernUrl = new URL(`/v4/avatar/users/${encodeURIComponent(id)}`, API_ORIGIN);
    modernUrl.searchParams.set('selectionTypes', 'AvatarModel');
    const modernResult = await fastSearchFetch(modernUrl, {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
      headers: { Accept: 'application/json' }
    }, `avatar-definition-v4:${id}`);

    if (modernResult.ok && modernResult.payload && typeof modernResult.payload === 'object') {
      const definition = modernResult.payload;
      const model = definition.avatarModel || definition.avatarModelV4 || definition.model || definition;
      const assets = Array.isArray(model.assets) ? model.assets : (Array.isArray(definition.assets) ? definition.assets : []);
      const colors = model.bodyColor3s || model.bodyColors3 || definition.bodyColor3s || definition.bodyColors3 || model.bodyColors || definition.bodyColors || {};
      const legacyColorKeys = ['headColor3', 'torsoColor3', 'rightArmColor3', 'leftArmColor3', 'rightLegColor3', 'leftLegColor3'];
      const normalizedColorKeys = ['headColor', 'torsoColor', 'rightArmColor', 'leftArmColor', 'rightLegColor', 'leftLegColor'];
      const colorValues = legacyColorKeys.map((key, index) => colors[key] ?? colors[normalizedColorKeys[index]]);
      const hasLegacyColors = colorValues.every((value) => value && typeof value === 'object' &&
        Number.isFinite(Number(value.r)) && Number.isFinite(Number(value.g)) && Number.isFinite(Number(value.b)));
      if (assets.length && hasLegacyColors) {
        avatar = {
          assets,
          bodyColor3s: Object.fromEntries(legacyColorKeys.map((key, index) => [key, colorValues[index]])),
          scales: model.scales || model.scale || definition.scales || definition.scale || {},
          playerAvatarType: model.playerAvatarType || definition.playerAvatarType || 'R15'
        };
      }
      avatarStatus = modernResult.status || 200;
    } else {
      avatarStatus = modernResult.status || 0;
      avatarMessage = modernResult.message || '';
    }

    if (!avatar) {
      const legacyUrl = new URL(`/v2/avatar/users/${encodeURIComponent(id)}/avatar`, API_ORIGIN);
      const legacyResult = await fastSearchFetch(legacyUrl, {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
        headers: { Accept: 'application/json' }
      }, `avatar-definition-v2:${id}`);
      if (legacyResult.ok && legacyResult.payload && typeof legacyResult.payload === 'object') {
        avatar = legacyResult.payload;
        avatarStatus = legacyResult.status || 200;
      } else {
        avatarStatus = legacyResult.status || avatarStatus;
        avatarMessage = legacyResult.message || avatarMessage;
      }
    }

    if (!avatar || typeof avatar !== 'object') {
      return {
        imageUrl: '', source: 'none', status: avatarStatus,
        error: `Could not retrieve the avatar definition: ${avatarMessage || 'Roblox returned no render-compatible avatar data.'}`
      };
    }

    const colors = avatar.bodyColor3s || avatar.bodyColors || {};
    const avatarDefinition = {
      assets: (Array.isArray(avatar.assets) ? avatar.assets : []).map((asset) => ({
        id: asset?.id,
        name: asset?.name,
        assetType: asset?.assetType,
        currentVersionId: asset?.currentVersionId
      })).filter((asset) => Number.isFinite(Number(asset.id)) && Number(asset.id) > 0),
      bodyColors: {
        headColor: colors.headColor3 ?? colors.headColor,
        torsoColor: colors.torsoColor3 ?? colors.torsoColor,
        rightArmColor: colors.rightArmColor3 ?? colors.rightArmColor,
        leftArmColor: colors.leftArmColor3 ?? colors.leftArmColor,
        rightLegColor: colors.rightLegColor3 ?? colors.rightLegColor,
        leftLegColor: colors.leftLegColor3 ?? colors.leftLegColor
      },
      scales: avatar.scales || avatar.scale || {},
      playerAvatarType: { playerAvatarType: avatar.playerAvatarType || 'R15' }
    };

    if (!avatarDefinition.assets.length || Object.values(avatarDefinition.bodyColors).some((value) => !value)) {
      return { imageUrl: '', source: 'none', status: avatarStatus, error: 'Roblox did not return the avatar parts needed for rendering.' };
    }

    const renderUrl = new URL('/v1/avatar/render', API_ORIGIN);
    const body = JSON.stringify({
      thumbnailConfig: { thumbnailId: 1, thumbnailType: '2d', size: '420x420' },
      avatarDefinition
    });
    const headers = { Accept: 'application/json', 'Content-Type': 'application/json' };
    const request = (extraHeaders = {}) => fetch(renderUrl.href, {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
      headers: { ...headers, ...extraHeaders },
      body
    });

    let response = await request();
    if (response.status === 403) {
      const csrfToken = response.headers.get('x-csrf-token');
      if (csrfToken) response = await request({ 'x-csrf-token': csrfToken });
    }

    const payload = await response.json().catch(() => null);
    const imageUrl = validGeneratedThumbnailUrl(payload?.imageUrl || payload?.imageUri);
    if (!response.ok || !imageUrl) {
      return {
        imageUrl: '', source: 'none', status: response.status || 0,
        error: getOpenCloudError(payload, `Avatar rendering failed (HTTP ${response.status || 0}).`)
      };
    }
    cacheGeneratedThumbnail(id, imageUrl, 'avatar-render');
    return { imageUrl, source: 'avatar-render', status: 200, error: '' };
  } catch (error) {
    return {
      imageUrl: '', source: 'none', status: 0,
      error: error?.message || 'Could not render this Roblox avatar.'
    };
  }
}

async function fetchGeneratedUserThumbnail(userId, cloudOnly = false, sender = null, forceRefresh = false) {
  const cacheKey = String(userId);
  const apiKey = await getSessionThumbnailApiKey();
  const cached = generatedThumbnailCache.get(cacheKey);
  const cachedIsUsable = cached && (
    cached.source === 'open-cloud' ||
    (!cloudOnly && !apiKey && cached.source === 'avatar-render')
  );
  const attach2dFallback = async (variants, source, status = 200, error = '') => {
    let fullAvatarUrl = variants.fullAvatarUrl || (source === 'avatar-render' ? variants.imageUrl : '');
    let fullAvatarSource = fullAvatarUrl ? source : 'none';
    let fullAvatarRenderAttempted = source === 'avatar-render';

    if (!fullAvatarUrl && !cloudOnly) {
      fullAvatarRenderAttempted = true;
      const rendered = await requestAvatarRenderThumbnail(userId);
      if (rendered.imageUrl) {
        fullAvatarUrl = rendered.imageUrl;
        fullAvatarSource = 'avatar-render';
      } else if (rendered.error) {
        error = [error, rendered.error].filter(Boolean).join(' | ');
      }
    }

    return {
      ...variants,
      fullAvatarUrl,
      source,
      headshotSource: variants.headshotUrl ? source : 'none',
      fullAvatarSource,
      fullAvatarRenderAttempted,
      status,
      error
    };
  };

  if (!forceRefresh && cachedIsUsable && Date.now() - cached.timestamp < GENERATED_THUMBNAIL_TTL_MS) {
    return attach2dFallback(generatedThumbnailVariants(cached.imageUrl, cached.source), cached.source || 'open-cloud');
  }
  if (forceRefresh || (cached && Date.now() - cached.timestamp >= GENERATED_THUMBNAIL_TTL_MS)) generatedThumbnailCache.delete(cacheKey);

  const inflightKey = `${userId}:${cloudOnly ? 'cloud' : 'generated'}${forceRefresh ? ':refresh' : ''}`;
  if (generatedThumbnailInFlight.has(inflightKey)) return generatedThumbnailInFlight.get(inflightKey);

  const task = (async () => {
    const failures = [];

    if (apiKey) {
      const cloud = await requestOpenCloudUserThumbnail(userId, apiKey);
      if (cloud.imageUrl) {
        cacheGeneratedThumbnail(userId, cloud.imageUrl, 'open-cloud');
        return attach2dFallback(generatedThumbnailVariants(cloud.imageUrl, 'open-cloud'), 'open-cloud', cloud.status || 200);
      }
      failures.push(cloud.error || 'Open Cloud did not return a generated thumbnail.');
    } else {
      failures.push('No Open Cloud API key is configured.');
    }

    if (cloudOnly) {
      return {
        imageUrl: '', headshotUrl: '', fullAvatarUrl: '', source: 'none',
        headshotSource: 'none', fullAvatarSource: 'none',
        fullAvatarRenderAttempted: false, status: 0, error: failures.join(' | ')
      };
    }

    const rendered = await requestAvatarRenderThumbnail(userId);
    if (rendered.imageUrl) {
      return attach2dFallback(generatedThumbnailVariants(rendered.imageUrl, 'avatar-render'), 'avatar-render', 200, failures.join(' | '));
    }
    failures.push(rendered.error || 'Avatar renderer did not return an image.');

    return {
      imageUrl: '',
      headshotUrl: '',
      fullAvatarUrl: '',
      source: 'none',
      headshotSource: 'none',
      fullAvatarSource: 'none',
      fullAvatarRenderAttempted: true,
      status: 0,
      error: failures.join(' | ') || 'Neither Open Cloud nor avatar rendering returned an image.'
    };
  })().catch((error) => ({
    imageUrl: '',
    headshotUrl: '',
    fullAvatarUrl: '',
    source: 'none',
    headshotSource: 'none',
    fullAvatarSource: 'none',
    fullAvatarRenderAttempted: false,
    status: 0,
    error: error?.message || 'Unexpected generated-thumbnail error.'
  }));

  generatedThumbnailInFlight.set(inflightKey, task);
  try { return await task; }
  finally { if (generatedThumbnailInFlight.get(inflightKey) === task) generatedThumbnailInFlight.delete(inflightKey); }
}

async function testGeneratedThumbnailApiKey(userId) {
  const apiKey = await getSessionThumbnailApiKey();
  if (!apiKey) return { ok: false, message: 'No API key is configured for this browser session. Create a key in Creator Dashboard, paste it above, and save it for this session.' };

  const id = validUserId(userId);
  if (!id) return { ok: false, message: 'Enter the numeric ID of a banned/deleted account to test its thumbnail.' };

  const result = await fetchGeneratedUserThumbnail(id, true, null, true);
  return result.imageUrl
    ? { ok: true, userId: id, source: result.source, imageUrl: result.imageUrl, message: `Open Cloud generated a thumbnail for user ${id}.` }
    : { ok: false, userId: id, status: result.status || 0, message: result.error || 'Thumbnail generation test failed.' };
}

function isRobloxContentSender(sender) {
  const source = sender?.url || sender?.tab?.url || '';
  try {
    const url = new URL(source);
    return url.protocol === 'https:' && url.hostname === 'www.roblox.com';
  } catch {
    return false;
  }
}


function isMutualFriendsPageSender(sender, expectedUserId) {
  const userId = validUserId(expectedUserId);
  if (!userId || !Number.isSafeInteger(Number(userId))) return false;
  const source = sender?.url || sender?.tab?.url || '';
  try {
    const url = new URL(source);
    if (url.protocol !== 'https:' || url.hostname !== 'www.roblox.com') return false;
    const path = url.pathname.replace(/^\/[a-z]{2}(?:-[a-z]{2})?\//i, '/');
    const match = path.match(/^\/users\/(\d{1,20})\/friends\/?$/i);
    return Boolean(match && match[1] === userId);
  } catch {
    return false;
  }
}

function isDeletedProfileExtensionSender(sender) {
  const source = sender?.url || '';
  try {
    const url = new URL(source);
    return sender?.id === chrome.runtime.id &&
      url.protocol === 'chrome-extension:' &&
      url.hostname === chrome.runtime.id &&
      url.pathname === '/deleted-user-profile.html';
  } catch {
    return false;
  }
}

function validUserId(value) {
  const id = String(value ?? '');
  return /^\d{1,20}$/.test(id) ? id : null;
}

function parseRetryValue(value, unit = 'seconds') {
  if (value === null || value === undefined || value === '') return 0;
  const numeric = Number(value);
  if (Number.isFinite(numeric)) {
    if (unit === 'milliseconds') return numeric;
    if (numeric > 1e12) return numeric - Date.now();
    if (numeric > 1e9) return numeric * 1000 - Date.now();
    return numeric * 1000;
  }
  const timestamp = Date.parse(String(value));
  return Number.isFinite(timestamp) ? timestamp - Date.now() : 0;
}

function retryAfterMs(response, payload) {
  const headers = response.headers;
  const remainingRaw = headers.get('x-ratelimit-remaining');
  const remaining = remainingRaw == null ? null : Number.parseInt(remainingRaw, 10);
  const resetRaw = headers.get('x-ratelimit-reset') || headers.get('ratelimit-reset');
  const resetMs = parseRetryValue(resetRaw);

  if (response.status === 429) {
    const retryMsHeader = headers.get('retry-after-ms') || headers.get('retry-in-ms');
    const retryHeader = headers.get('retry-after') || headers.get('retry-in');
                                                                                                            
    let duration = resetMs || parseRetryValue(retryMsHeader, 'milliseconds') ||
      parseRetryValue(retryHeader);

    const error = payload?.errors?.[0];
    const bodySeconds = error?.retryAfterSeconds ?? error?.retryAfter ?? error?.retryInSeconds ?? error?.retryIn ??
      payload?.retryAfterSeconds ?? payload?.retryAfter ?? payload?.retryInSeconds ?? payload?.retryIn;
    if (!duration && bodySeconds !== undefined) duration = parseRetryValue(bodySeconds);

    if (!duration) {
      const message = String(payload?.errors?.[0]?.message || payload?.message || '');
      const match = message.match(/retry(?:\s|\-)?(?:in|after)\s*[:=]?\s*(\d+(?:\.\d+)?)\s*(ms|milliseconds?|s|seconds?)?/i);
      if (match) duration = parseRetryValue(match[1], /^m/i.test(match[2] || '') ? 'milliseconds' : 'seconds');
    }

    return Math.min(MAX_RETRY_MS, Math.max(1000, duration || DEFAULT_RETRY_MS));
  }

  if (Number.isFinite(remaining) && remaining <= 0 && resetMs > 0) {
    return Math.min(MAX_RETRY_MS, Math.max(1000, resetMs));
  }

  return 0;
}

function jsonResult(response, payload) {
  const remainingRaw = response.headers.get('x-ratelimit-remaining');
  const remaining = remainingRaw == null ? null : Number.parseInt(remainingRaw, 10);
  return {
    ok: response.ok,
    status: response.status,
    payload,
    message: payload?.errors?.[0]?.message || payload?.message || '',
    rateLimitRemaining: Number.isFinite(remaining) ? remaining : null,
    retryAfterMs: retryAfterMs(response, payload)
  };
}

let voiceStatusCache = null;
let voiceStatusCacheUntil = 0;
const VOICE_STATUS_CACHE_MS = 60000;

async function fetchVoiceChatStatus(force = false) {
  if (!force && voiceStatusCache && voiceStatusCacheUntil > Date.now()) {
    return { ok: true, status: 200, payload: voiceStatusCache, cached: true };
  }

  try {
    const response = await fetch('https://voice.roblox.com/v1/settings', {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
      headers: { Accept: 'application/json' }
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        message: payload?.errors?.[0]?.message || payload?.message || 'Could not read Roblox voice chat status.'
      };
    }
    if (!payload || typeof payload !== 'object' ||
        typeof payload.isBanned !== 'boolean' || typeof payload.isVoiceEnabled !== 'boolean') {
      return { ok: false, status: response.status, message: 'Roblox returned an unrecognized voice status.' };
    }
    voiceStatusCache = payload;
    voiceStatusCacheUntil = Date.now() + VOICE_STATUS_CACHE_MS;
    return { ok: true, status: response.status, payload };
  } catch {
    return { ok: false, status: 0, message: 'Could not connect to Roblox voice chat settings.' };
  }
}

async function fetchUserPrivacySettings() {
  const url = `${USER_SETTINGS_ORIGIN}/user-settings-api/v1/user-settings/settings-and-options`;
  try {
    const response = await fetch(url, {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
      headers: { Accept: 'application/json' }
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        message: payload?.errors?.[0]?.message || payload?.message || 'Could not read Roblox privacy settings.'
      };
    }
    return { ok: true, status: response.status, payload };
  } catch {
    return { ok: false, status: 0, message: 'Could not connect to Roblox privacy settings.' };
  }
}

async function fetchUserPrivacyExtendedSettings() {
  const url = `${USER_SETTINGS_ORIGIN}/user-settings-api/v2/user-settings/settings-and-options-subset`;
  try {
    const response = await fetch(url, {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
      headers: { Accept: 'application/json' }
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload || typeof payload !== 'object') {
      return {
        ok: false,
        status: response.status,
        message: payload?.errors?.[0]?.message || payload?.message || 'Could not read extended Roblox privacy settings.'
      };
    }
    return { ok: true, status: response.status, payload };
  } catch {
    return { ok: false, status: 0, message: 'Could not connect to extended Roblox privacy settings.' };
  }
}

async function fetchUserPrivacyValues() {
  try {
    const response = await fetch(`${USER_SETTINGS_ORIGIN}/user-settings-api/v1/user-settings`, {
      method: 'GET', credentials: 'include', cache: 'no-store', headers: { Accept: 'application/json' }
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload || typeof payload !== 'object') {
      return { ok: false, status: response.status, message: 'Could not read Roblox privacy settings.' };
    }
    return { ok: true, status: response.status, payload };
  } catch {
    return { ok: false, status: 0, message: 'Could not connect to Roblox privacy settings.' };
  }
}

async function postUserPrivacySettings(values) {
  const extendedKeys = [
    'whoCanSeeMyFriendsList',
    'whoCanSeeMyAboutSection',
    'whoCanSeeMyPastUsernames'
  ];
  const allowedKeys = [
    ...extendedKeys,
    'whoCanSeeMyInventory',
    'whoCanSeeMyOnlineStatus',
    'whoCanJoinMeInExperiences',
    'allowPersonalizedAdvertising',
    'allowSellShareData',
    'whoCanChatWithMeInExperiences',
    'whoCanWhisperChatWithMeInExperiences',
    'whoCanPartyWithMe',
    'whoCanUsePartyChatWithMe',
    'whoCanUsePartyVoiceWithMe',
    'whoCanOneOnOnePartyWithMe',
    'whoCanGroupPartyWithMe',
    'allowAIRephrase',
    'allowThirdPartySummary'
  ];
  if (!values || typeof values !== 'object' || Array.isArray(values)) {
    return { ok: false, status: 400, message: 'Invalid privacy settings.' };
  }
  const entries = Object.entries(values);
  if (!entries.length || entries.length > allowedKeys.length ||
      entries.some(([key, value]) => !allowedKeys.includes(key) ||
        typeof value !== 'string' || !value || value.length > 64)) {
    return { ok: false, status: 400, message: 'Invalid privacy settings.' };
  }
  const usesExtendedKeys = entries.some(([key]) => extendedKeys.includes(key));
  if (usesExtendedKeys && entries.some(([key]) => !extendedKeys.includes(key))) {
    return { ok: false, status: 400, message: 'Privacy settings from different Roblox API versions cannot be combined.' };
  }

  const apiVersion = usesExtendedKeys ? 'v2' : 'v1';
  const url = `${USER_SETTINGS_ORIGIN}/user-settings-api/${apiVersion}/user-settings`;
  const request = async (csrfToken) => {
    const headers = {
      Accept: 'application/json',
      'Content-Type': 'application/json'
    };
    if (csrfToken) headers['x-csrf-token'] = csrfToken;
    const response = await fetch(url, {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
      headers,
      body: JSON.stringify(values)
    });
    const payload = await response.json().catch(() => null);
    return { response, payload };
  };

  try {
    let result = await request('');
    if (result.response.status === 403) {
      const csrfToken = result.response.headers.get('x-csrf-token');
      if (csrfToken) result = await request(csrfToken);
    }
    if (!result.response.ok) {
      return {
        ok: false,
        status: result.response.status,
        message: result.payload?.errors?.[0]?.message || result.payload?.message || 'Roblox rejected the privacy update.'
      };
    }
    return { ok: true, status: result.response.status, payload: result.payload };
  } catch {
    return { ok: false, status: 0, message: 'Could not connect to Roblox privacy settings.' };
  }
}

function getCached(key) {
  const entry = responseCache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    responseCache.delete(key);
    return null;
  }
  return entry.value;
}

function setCached(key, value, ttlMs = CACHE_TTL_MS) {
  responseCache.set(key, { value, expiresAt: Date.now() + Math.max(1000, ttlMs) });
  if (responseCache.size > 80) {
    const firstKey = responseCache.keys().next().value;
    if (firstKey) responseCache.delete(firstKey);
  }
}

async function fastSearchFetch(url, options, cacheKey) {
  const cached = cacheKey ? getCached(cacheKey) : null;
  if (cached) return { ...cached, retryAfterMs: 0, cached: true };
  if (cacheKey && fastSearchInFlight.has(cacheKey)) return fastSearchInFlight.get(cacheKey);

  const origin = url.origin;
  const previous = fastSearchQueues.get(origin) || Promise.resolve();
  const task = previous.catch(() => {}).then(async () => {
    const now = Date.now();
    const cooldownWait = Math.max(0, (originRateLimitUntil.get(origin) || 0) - now);
    const elapsed = now - (fastSearchLastRequestAt.get(origin) || 0);
    const pacingWait = Math.max(0, FAST_SEARCH_REQUEST_GAP_MS - elapsed);
    const wait = Math.max(cooldownWait, pacingWait);
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    if ((originRateLimitUntil.get(origin) || 0) <= Date.now()) originRateLimitUntil.delete(origin);

    const requestedAt = Date.now();
    fastSearchLastRequestAt.set(origin, requestedAt);
    lastRequestAt.set(origin, requestedAt);
    const response = await fetch(url, options);
    const payload = await response.json().catch(() => null);
    const result = jsonResult(response, payload);
    if (result.retryAfterMs > 0) {
      originRateLimitUntil.set(origin, Date.now() + result.retryAfterMs + 250);
    }
    const isUserThumbnailEndpoint = origin === THUMBNAIL_ORIGIN && /^\/v1\/users\/avatar(?:-headshot|-bust)?$/.test(url.pathname);
    const rows = Array.isArray(payload?.data) ? payload.data : [];
    const hasCompletedThumbnail = rows.some((row) => {
      const state = row?.state;
      const imageUrl = validGeneratedThumbnailUrl(row?.imageUrl);
      return imageUrl && (!state || state === 'Completed') && !/(?:unapprovedimage|placeholder|blocked)/i.test(imageUrl);
    });
    if (result.ok && cacheKey && (!isUserThumbnailEndpoint || hasCompletedThumbnail)) {
      setCached(cacheKey, { ...result, retryAfterMs: 0 }, FAST_SEARCH_CACHE_TTL_MS);
    }
    return result;
  });

  fastSearchQueues.set(origin, task.then(() => undefined, () => undefined));
  if (cacheKey) {
    fastSearchInFlight.set(cacheKey, task);
    const cleanup = () => {
      if (fastSearchInFlight.get(cacheKey) === task) fastSearchInFlight.delete(cacheKey);
    };
    task.then(cleanup, cleanup);
  }
  return task;
}

async function pacedFetch(url, options, cacheKey, cooldownBufferMs = 0) {
  const cached = cacheKey ? getCached(cacheKey) : null;
  if (cached) return { ...cached, retryAfterMs: 0 };

  const origin = url.origin;
  const previous = originQueues.get(origin) || Promise.resolve();
  const task = previous.catch(() => {}).then(async () => {
    const now = Date.now();
    const resetUntil = originRateLimitUntil.get(origin) || 0;
    const resetWait = Math.max(0, resetUntil - now);
    const elapsed = now - (lastRequestAt.get(origin) || 0);
    const pacingWait = Math.max(0, REQUEST_GAP_MS - elapsed);
    const wait = Math.max(resetWait, pacingWait);
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    if ((originRateLimitUntil.get(origin) || 0) <= Date.now()) originRateLimitUntil.delete(origin);
    lastRequestAt.set(origin, Date.now());

    const response = await fetch(url, options);
    const payload = await response.json().catch(() => null);
    const result = jsonResult(response, payload);
    if (result.retryAfterMs > 0) {
      const buffer = Number.isFinite(cooldownBufferMs) ? Math.max(0, cooldownBufferMs) : 0;
      originRateLimitUntil.set(origin, Date.now() + result.retryAfterMs + buffer);
    }
    if (result.ok && cacheKey) setCached(cacheKey, { ...result, retryAfterMs: 0 });
    return result;
  });
  originQueues.set(origin, task.then(() => undefined, () => undefined));
  return task;
}

async function fetchOutfitPage(message) {
  const userId = validUserId(message.userId);
  const paginationToken = message.paginationToken == null ? '' : String(message.paginationToken);
  if (!userId || paginationToken.length > 4096) {
    return { ok: false, status: 400, message: 'Invalid profile or outfit cursor.' };
  }

  const url = new URL(`${API_ORIGIN}/v2/avatar/users/${userId}/outfits`);
  url.searchParams.set('itemsPerPage', String(PAGE_SIZE));
  url.searchParams.set('isEditable', 'true');
  if (paginationToken) url.searchParams.set('paginationToken', paginationToken);

  const cacheKey = `outfits:${url.href}`;
  return pacedFetch(url, {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
    headers: { Accept: 'application/json' }
  }, cacheKey);
}

async function fetchOutfitThumbnails(message) {
  const ids = Array.isArray(message.outfitIds)
    ? [...new Set(message.outfitIds.map((value) => String(value)))]
    : [];
  if (!ids.length || ids.length > PAGE_SIZE || ids.some((id) => !/^\d{1,20}$/.test(id))) {
    return { ok: false, status: 400, message: 'Invalid outfit ID list.' };
  }

  const url = new URL(`${THUMBNAIL_ORIGIN}/v1/users/outfits`);
  url.searchParams.set('userOutfitIds', ids.join(','));
  url.searchParams.set('size', '420x420');
  url.searchParams.set('format', 'Png');
  url.searchParams.set('isCircular', 'false');

                                                                             
                                                                               
  return pacedFetch(url, {
    method: 'GET',
    credentials: 'omit',
    cache: 'no-store',
    headers: { Accept: 'application/json' }
  }, null);
}

async function fetchCatalogAssetDetails(assetIds) {
  if (!assetIds.length) return { ok: true, status: 200, payload: { data: [] } };
  const url = new URL('/v1/catalog/items/details', CATALOG_ORIGIN);
  const body = JSON.stringify({
    items: assetIds.map((id) => ({ itemType: 'Asset', id: Number(id) }))
  });
  const origin = url.origin;
  const previous = originQueues.get(origin) || Promise.resolve();
  const task = previous.catch(() => {}).then(async () => {
    const resetWait = Math.max(0, (originRateLimitUntil.get(origin) || 0) - Date.now());
    const elapsed = Date.now() - (lastRequestAt.get(origin) || 0);
    const pacingWait = Math.max(0, REQUEST_GAP_MS - elapsed);
    const wait = Math.max(resetWait, pacingWait);
    if (wait > 0) await sleep(wait);
    if ((originRateLimitUntil.get(origin) || 0) <= Date.now()) originRateLimitUntil.delete(origin);

    const headers = { Accept: 'application/json', 'Content-Type': 'application/json' };
    const send = async (csrfToken = '') => {
      const requestHeaders = csrfToken ? { ...headers, 'x-csrf-token': csrfToken } : headers;
      const response = await fetch(url, {
        method: 'POST',
        credentials: 'omit',
        cache: 'no-store',
        headers: requestHeaders,
        body
      });
      const payload = await response.json().catch(() => null);
      return { response, payload };
    };

    let responseData = await send();
    if (responseData.response.status === 403) {
      const csrfToken = responseData.response.headers.get('x-csrf-token');
      if (csrfToken) responseData = await send(csrfToken);
    }
    lastRequestAt.set(origin, Date.now());
    const result = jsonResult(responseData.response, responseData.payload);
    if (result.retryAfterMs > 0) {
      originRateLimitUntil.set(origin, Date.now() + result.retryAfterMs + 250);
    }
    return result;
  });
  originQueues.set(origin, task.then(() => undefined, () => undefined));
  return task;
}

async function fetchCatalogAssetThumbnails(assetIds) {
  if (!assetIds.length) return { ok: true, status: 200, payload: { data: [] } };
  const pending = new Set(assetIds);
  const completed = new Map();
  let lastResult = { ok: true, status: 200, payload: { data: [] } };

  for (let attempt = 0; attempt < 2 && pending.size; attempt += 1) {
    const url = new URL('/v1/assets', THUMBNAIL_ORIGIN);
    url.searchParams.set('assetIds', [...pending].join(','));
    url.searchParams.set('size', '150x150');
    url.searchParams.set('format', 'Png');
    url.searchParams.set('isCircular', 'false');
    lastResult = await pacedFetch(url, {
      method: 'GET',
      credentials: 'omit',
      cache: 'no-store',
      headers: { Accept: 'application/json' }
    }, null);

    const rows = Array.isArray(lastResult?.payload?.data) ? lastResult.payload.data : [];
    for (const item of rows) {
      const id = validUserId(item?.targetId ?? item?.targetID ?? item?.id);
      const imageUrl = safeCatalogImageUrl(item?.imageUrl ?? item?.image ?? '');
      const state = String(item?.state ?? item?.State ?? '').toLowerCase();
      if (id && pending.has(id) && imageUrl && state !== 'pending' && state !== 'error') {
        completed.set(id, item);
        pending.delete(id);
      }
    }
    if (!lastResult.ok && lastResult.status === 429) break;
    if (pending.size && attempt === 0) await sleep(150);
  }

  return {
    ...lastResult,
    ok: pending.size === 0,
    status: pending.size === 0 ? 200 : lastResult.status,
    payload: { data: [...completed.values()], pendingIds: [...pending] }
  };
}

function safeCatalogImageUrl(value) {
  if (typeof value !== 'string' || value.length > 4096) return '';
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    if (url.protocol !== 'https:' || url.username || url.password) return '';
    return host === 'rbxcdn.com' || host.endsWith('.rbxcdn.com') ? url.href : '';
  } catch {
    return '';
  }
}

function isHeadMoodOutfitAsset(asset) {
  const typeId = Number(asset?.assetTypeId);
  const labels = `${asset?.assetType || ''} ${asset?.name || ''}`.toLowerCase();
  return typeId === 78 || /moodanimation|face mood|head mood/.test(labels);
}

function isAnimationOutfitAsset(asset) {
  if (isHeadMoodOutfitAsset(asset)) return false;
  const typeId = Number(asset?.assetTypeId);
  const type = String(asset?.assetType || '').toLowerCase();
  return [24, 48, 49, 50, 51, 52, 53, 54, 55, 56, 61].includes(typeId) ||
    /animation/.test(type);
}

function isOutfitBundleCandidate(asset) {
  if (isHeadMoodOutfitAsset(asset)) return false;
  const typeId = Number(asset?.assetTypeId);
  const type = String(asset?.assetType || '').toLowerCase();
  const name = String(asset?.name || '').toLowerCase();
  return isAnimationOutfitAsset(asset) ||
    [17, 25, 26, 27, 28, 29, 30, 31, 70, 71, 79].includes(typeId) ||
    /(head|body|torso|arm|leg|dynamic|shoe)/.test(type) ||
    /(?:^|\\s)(head|torso|left arm|right arm|left leg|right leg)(?:\\s|$)/.test(name);
}

async function fetchOutfitAssetBundles(assets) {
  const bundleAssets = assets.filter(isOutfitBundleCandidate);
  const bundleAssetsById = new Map(bundleAssets.map((asset) => [asset.id, asset]));
  const bundlesByAsset = new Map();
  const queriedAssets = new Set();
  let failedLookups = 0;
  let retryAfterMs = 0;

  for (const asset of bundleAssets) {
    if (queriedAssets.has(asset.id)) continue;
    queriedAssets.add(asset.id);
    let result;
    try {
      result = await fetchCatalogAssetBundles({ assetId: asset.id });
    } catch {
      result = { ok: false, status: 0 };
    }
    if (result?.ok !== true) {
      failedLookups += 1;
      retryAfterMs = Math.max(retryAfterMs, Number(result?.retryAfterMs) || 0);
      if (result?.status === 429) break;
      continue;
    }

    const bundles = Array.isArray(result.bundles) ? result.bundles : [];
    bundlesByAsset.set(asset.id, bundles);
    for (const bundle of bundles) {
      const id = validUserId(bundle?.id);
      if (!id) continue;
      const memberIds = Array.isArray(bundle.assetIds) ? bundle.assetIds : [asset.id];
      for (const memberValue of memberIds) {
        const memberId = validUserId(memberValue);
        if (!memberId || !bundleAssetsById.has(memberId)) continue;
        const memberBundles = bundlesByAsset.get(memberId) || [];
        if (!memberBundles.some((entry) => String(entry?.id) === id)) {
          memberBundles.push(bundle);
          bundlesByAsset.set(memberId, memberBundles);
        }
        queriedAssets.add(memberId);
      }
    }
  }

  const bundleMap = new Map();
  for (const [assetId, bundles] of bundlesByAsset) {
    for (const bundle of bundles) {
      const id = validUserId(bundle?.id);
      if (!id) continue;
      let entry = bundleMap.get(id);
      if (!entry) {
        const rawType = String(bundle?.bundleType ?? bundle?.BundleType ?? '').trim();
        const bundleType = ({
          '1': 'BodyParts', '2': 'Animations', '3': 'Shoes',
          '4': 'DynamicHead', '5': 'DynamicHeadAvatar'
        })[rawType] || rawType;
        entry = {
          id,
          name: String(bundle?.name ?? bundle?.Name ?? '').trim().slice(0, 120),
          bundleType: bundleType.slice(0, 48),
          product: bundle?.product ?? bundle?.Product ?? null,
          assetIds: new Set()
        };
        bundleMap.set(id, entry);
      }
      entry.assetIds.add(assetId);
      if (!entry.name) entry.name = String(bundle?.name ?? bundle?.Name ?? '').trim().slice(0, 120);
      if (!entry.product) entry.product = bundle?.product ?? bundle?.Product ?? null;
    }
  }

  const selectedByAsset = new Map();
  for (const asset of bundleAssets) {
    const candidates = bundlesByAsset.get(asset.id) || [];
    const type = String(asset.assetType || '').toLowerCase();
    const name = String(asset.name || '').toLowerCase();
    const typeId = Number(asset.assetTypeId);
    const isAnimation = isAnimationOutfitAsset(asset);
    const isFootwear = /shoe/.test(type) || [70, 71].includes(typeId) || /shoe/.test(name);
    const isBodyPart = /(head|body|torso|arm|leg|dynamic)/.test(type) ||
      [17, 25, 26, 27, 28, 29, 30, 31, 79].includes(typeId) ||
      /(?:^|\s)(head|torso|left arm|right arm|left leg|right leg)(?:\s|$)/.test(name);

    let best = null;
    let bestScore = -1;
    for (const candidate of candidates) {
      const id = validUserId(candidate?.id);
      const bundle = id ? bundleMap.get(id) : null;
      if (!bundle) continue;
      const descriptor = (String(bundle.bundleType || '') + ' ' + String(bundle.name || '')).toLowerCase();
      const animationMatch = isAnimation && /(avatar\s*animations|animations?|animation)/.test(descriptor);
      const bodyMatch = isBodyPart && /(body\s*parts|body|head|character|avatar|package|dynamichead)/.test(descriptor);
      const footwearMatch = isFootwear && /shoes?/.test(descriptor);
      const knownBundleType = /(avatar\s*animations|animations?|animation|body\s*parts|body|head|character|avatar|package|dynamichead|shoes?)/.test(descriptor);
      const score = (animationMatch || bodyMatch || footwearMatch ? 100000 : knownBundleType ? 50000 : 0) +
        bundle.assetIds.size * 100 + (bundle.name ? 1 : 0);
      if (score > bestScore) {
        best = bundle;
        bestScore = score;
      }
    }
    if (best) selectedByAsset.set(asset.id, best);
  }

  return {
    selectedByAsset,
    bundles: [...new Map([...selectedByAsset.values()].map((bundle) => [bundle.id, bundle])).values()],
    failedLookups,
    retryAfterMs
  };
}

async function fetchOutfitDetails(message) {
  const outfitId = validUserId(message.outfitId);
  if (!outfitId) return { ok: false, status: 400, message: 'Invalid outfit ID.' };

  const url = new URL(`/v4/outfits/${outfitId}/details`, API_ORIGIN);
  const outfitResult = await pacedFetch(url, {
    method: 'GET',
    credentials: 'omit',
    cache: 'no-store',
    headers: { Accept: 'application/json' }
  }, `outfit-details:${outfitId}`);
  if (!outfitResult.ok) return outfitResult;

  const model = outfitResult.payload?.outfit ||
    outfitResult.payload?.outfitModel ||
    outfitResult.payload?.outfitDefinition?.outfit ||
    outfitResult.payload;
  const rawAssets = Array.isArray(model?.assets) ? model.assets :
    Array.isArray(model?.Assets) ? model.Assets : [];
  const assets = [];
  const seen = new Set();

  for (const asset of rawAssets) {
    const id = validUserId(asset?.id ?? asset?.Id ?? asset?.assetId ?? asset?.AssetId);
    if (!id || seen.has(id)) continue;
    seen.add(id);

    const rawType = asset?.assetType?.name ?? asset?.AssetType?.Name ??
      asset?.assetTypeName ?? asset?.AssetTypeName ??
      (typeof asset?.assetType === 'string' ? asset.assetType :
        typeof asset?.AssetType === 'string' ? asset.AssetType : '');
    const rawTypeId = asset?.assetType?.id ?? asset?.AssetType?.Id ??
      asset?.assetTypeId ?? asset?.AssetTypeId ??
      (typeof asset?.assetType === 'number' ? asset.assetType :
        typeof asset?.AssetType === 'number' ? asset.AssetType : null);
    const assetTypeId = rawTypeId != null && Number.isSafeInteger(Number(rawTypeId))
      ? Number(rawTypeId) : null;
    const name = String(asset?.name ?? asset?.Name ?? 'Item').slice(0, 120);
    const assetType = String(rawType || '').slice(0, 80);

    if (isHeadMoodOutfitAsset({ assetTypeId, assetType, name })) continue;
    assets.push({ id, name, assetType, assetTypeId });
  }

  const truncated = assets.length > PAGE_SIZE;
  const requestedAssets = assets.slice(0, PAGE_SIZE);
  return {
    ok: true,
    status: 200,
    payload: {
      outfitId,
      name: String(model?.name ?? model?.Name ?? 'Outfit').slice(0, 100),
      items: requestedAssets,
      truncated,
      detailsPending: requestedAssets.length > 0
    }
  };
}

async function fetchOutfitDetailsEnrichment(message) {
  const outfitId = validUserId(message.outfitId);
  if (!outfitId) return { ok: false, status: 400, message: 'Invalid outfit ID.' };

  const requestedAssets = [];
  const seen = new Set();
  for (const asset of Array.isArray(message.items) ? message.items.slice(0, PAGE_SIZE) : []) {
    const id = validUserId(asset?.id);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const typeId = asset?.assetTypeId;
    requestedAssets.push({
      id,
      name: String(asset?.name || 'Item').slice(0, 120),
      assetType: String(asset?.assetType || '').slice(0, 80),
      assetTypeId: typeId != null && Number.isSafeInteger(Number(typeId)) ? Number(typeId) : null
    });
  }

  const name = String(message.name || 'Outfit').slice(0, 100);
  const truncated = message.truncated === true;
  if (!requestedAssets.length) {
    return {
      ok: true,
      status: 200,
      payload: { outfitId, name, items: [], truncated, bundlePending: false }
    };
  }

  const ids = requestedAssets.map((asset) => asset.id);
  const [catalogResult, thumbnailResult] = await Promise.all([
    fetchCatalogAssetDetails(ids).catch(() => ({ ok: false, status: 0, payload: null })),
    fetchCatalogAssetThumbnails(ids).catch(() => ({ ok: false, status: 0, payload: null }))
  ]);

  const catalogRows = Array.isArray(catalogResult?.payload?.data) ? catalogResult.payload.data :
    Array.isArray(catalogResult?.payload?.items) ? catalogResult.payload.items : [];
  const catalogById = new Map(catalogRows.map((item) => [String(item?.id ?? item?.Id ?? ''), item]));
  const thumbnailRows = Array.isArray(thumbnailResult?.payload?.data) ? thumbnailResult.payload.data : [];
  const thumbnailsById = new Map(thumbnailRows.map((item) => [
    String(item?.targetId ?? item?.targetID ?? item?.id ?? ''),
    safeCatalogImageUrl(item?.imageUrl ?? item?.image ?? '')
  ]));

  const numberOrNull = (value) => {
    const number = Number(value);
    return value !== null && value !== undefined && value !== '' && Number.isFinite(number) && number >= 0
      ? number : null;
  };
  const items = requestedAssets.map((asset) => {
    const details = catalogById.get(asset.id) || {};
    const catalogAssetType = details.assetType?.name ?? details.AssetType?.Name ??
      details.assetType ?? details.AssetType ?? asset.assetType;
    return {
      ...asset,
      name: String(details.name ?? details.Name ?? asset.name).slice(0, 120),
      assetType: String(catalogAssetType || '').slice(0, 80),
      imageUrl: thumbnailsById.get(asset.id) || '',
      price: numberOrNull(details.price ?? details.Price),
      lowestResalePrice: numberOrNull(
        details.lowestResalePrice ?? details.LowestResalePrice ?? details.lowestPrice ?? details.LowestPrice
      ),
      isOffSale: (details.isOffSale ?? details.IsOffSale) === true,
      bundleId: '',
      bundleName: '',
      bundleType: '',
      bundleImageUrl: '',
      bundlePrice: null,
      bundleLowestResalePrice: null,
      bundleIsOffSale: false
    };
  });

  return {
    ok: true,
    status: 200,
    payload: {
      outfitId,
      name,
      items,
      truncated,
      bundlePending: requestedAssets.some(isOutfitBundleCandidate),
      catalogAvailable: catalogResult?.ok === true,
      thumbnailsAvailable: thumbnailResult?.ok === true,
      retryAfterMs: Math.max(catalogResult?.retryAfterMs || 0, thumbnailResult?.retryAfterMs || 0)
    }
  };
}

async function fetchOutfitDetailsBundleEnrichment(message) {
  const outfitId = validUserId(message.outfitId);
  if (!outfitId) return { ok: false, status: 400, message: 'Invalid outfit ID.' };

  const sourceItems = Array.isArray(message.items) ? message.items.slice(0, PAGE_SIZE) : [];
  const assets = [];
  const seen = new Set();
  for (const item of sourceItems) {
    const id = validUserId(item?.id);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const typeId = item?.assetTypeId;
    assets.push({
      id,
      name: String(item?.name || 'Item').slice(0, 120),
      assetType: String(item?.assetType || '').slice(0, 80),
      assetTypeId: typeId != null && Number.isSafeInteger(Number(typeId)) ? Number(typeId) : null
    });
  }

  const name = String(message.name || 'Outfit').slice(0, 100);
  const truncated = message.truncated === true;
  const bundleLookup = await fetchOutfitAssetBundles(assets).catch(() => ({
    selectedByAsset: new Map(), bundles: [], failedLookups: assets.filter(isOutfitBundleCandidate).length, retryAfterMs: 0
  }));
  const bundleIds = bundleLookup.bundles.map((bundle) => bundle.id);
  const bundleThumbnailResult = bundleIds.length
    ? await fetchCatalogBundleThumbnails(bundleIds).catch(() => ({ ok: false, status: 0, payload: null }))
    : { ok: true, status: 200, payload: { data: [] } };
  const bundleThumbnailRows = Array.isArray(bundleThumbnailResult?.payload?.data)
    ? bundleThumbnailResult.payload.data : [];
  const bundleThumbnailsById = new Map(bundleThumbnailRows
    .filter((item) => !['pending', 'error'].includes(String(item?.state ?? item?.State ?? '').toLowerCase()))
    .map((item) => [
      String(item?.targetId ?? item?.targetID ?? item?.bundleId ?? item?.id ?? ''),
      safeCatalogImageUrl(item?.imageUrl ?? item?.image ?? '')
    ])
    .filter(([id, imageUrl]) => id && imageUrl));

  const numberOrNull = (value) => {
    const number = Number(value);
    return value !== null && value !== undefined && value !== '' && Number.isFinite(number) && number >= 0
      ? number : null;
  };
  const items = sourceItems.map((item) => {
    const assetId = validUserId(item?.id);
    const bundle = assetId ? bundleLookup.selectedByAsset.get(assetId) || null : null;
    const product = bundle?.product ?? {};
    const resale = product.collectibleItemDetail ?? product.CollectibleItemDetail ?? {};
    const status = String(product.priceStatus ?? product.PriceStatus ?? '').toLowerCase();
    const isFree = product.isFree === true || product.IsFree === true || status === 'free';
    const priceValue = isFree ? 0 :
      product.priceInRobux ?? product.PriceInRobux ?? product.price ?? product.Price ??
      product.userBasePriceInRobux ?? product.UserBasePriceInRobux;
    const resaleValue = product.lowestResalePrice ?? product.lowestPrice ??
      product.LowestResalePrice ?? product.LowestPrice ??
      resale.lowestResalePrice ?? resale.lowestPrice ??
      resale.LowestResalePrice ?? resale.LowestPrice;
    const isOffSale = !isFree && (
      product.isForSale === false || product.IsForSale === false ||
      status === 'offsale' || status === 'noresellers'
    );
    return {
      ...item,
      bundleId: bundle?.id || '',
      bundleName: String(bundle?.name || '').slice(0, 120),
      bundleType: String(bundle?.bundleType || '').slice(0, 48),
      bundleImageUrl: bundle ? bundleThumbnailsById.get(bundle.id) || '' : '',
      bundlePrice: numberOrNull(priceValue),
      bundleLowestResalePrice: numberOrNull(resaleValue),
      bundleIsOffSale: isOffSale
    };
  });

  return {
    ok: true,
    status: 200,
    payload: {
      outfitId,
      name,
      items,
      truncated,
      bundlePending: false,
      bundleLookupAvailable: bundleLookup.failedLookups === 0,
      bundlePricingAvailable: bundleLookup.bundles.every((bundle) => Boolean(bundle.product)),
      bundleThumbnailsAvailable: bundleIds.every((id) => Boolean(bundleThumbnailsById.get(id))),
      retryAfterMs: Math.max(bundleLookup.retryAfterMs || 0, bundleThumbnailResult?.retryAfterMs || 0)
    }
  };
}

async function fetchCatalogBundleThumbnails(bundleIds) {
  if (!bundleIds.length) return { ok: true, status: 200, payload: { data: [] } };
  const url = new URL('/v1/bundles/thumbnails', THUMBNAIL_ORIGIN);
  url.searchParams.set('bundleIds', [...new Set(bundleIds)].join(','));
  url.searchParams.set('size', '150x150');
  url.searchParams.set('format', 'Png');
  url.searchParams.set('isCircular', 'false');
  return pacedFetch(url, {
    method: 'GET',
    credentials: 'omit',
    cache: 'no-store',
    headers: { Accept: 'application/json' }
  }, null);
}

async function fetchBadgesPage(message) {
  const userId = validUserId(message.userId);
  const cursor = message.cursor == null ? '' : String(message.cursor);
  if (!userId || cursor.length > 4096) return { ok: false, status: 400, message: 'Invalid badge request.' };
  const url = new URL(`/v1/users/${userId}/badges`, BADGES_ORIGIN);
  url.searchParams.set('limit', '100');
  url.searchParams.set('sortOrder', 'Desc');
  if (cursor) url.searchParams.set('cursor', cursor);
  return pacedFetch(url, {
    method: 'GET', credentials: 'include', cache: 'no-store', headers: { Accept: 'application/json' }
  }, `badges:${url.href}`);
}

async function fetchBadgeIcons(message) {
  const ids = Array.isArray(message.badgeIds) ? [...new Set(message.badgeIds.map(String))] : [];
  if (!ids.length || ids.length > 100 || ids.some((id) => !/^\d{1,20}$/.test(id))) {
    return { ok: false, status: 400, message: 'Invalid badge ID list.' };
  }
  const url = new URL('/v1/badges/icons', THUMBNAIL_ORIGIN);
  url.searchParams.set('badgeIds', ids.join(','));
  url.searchParams.set('size', '150x150');
  url.searchParams.set('format', 'Webp');
  url.searchParams.set('isCircular', 'false');
  return pacedFetch(url, {
    method: 'GET', credentials: 'omit', cache: 'default', headers: { Accept: 'application/json' }
  }, `badge-icons:${ids.join(',')}`);
}

async function fetchFavoritePlacesPage(message) {
  const userId = validUserId(message.userId);
  const cursor = message.cursor == null ? '' : String(message.cursor);
  if (!userId || cursor.length > 4096) {
    return { ok: false, status: 400, message: 'Invalid favorite places request.' };
  }
  const url = new URL(`/v2/users/${userId}/favorite/games`, GAMES_ORIGIN);
  url.searchParams.set('limit', '100');
  if (cursor) url.searchParams.set('cursor', cursor);
  url.searchParams.set('sortOrder', 'Desc');
  return pacedFetch(url, {
    method: 'GET', credentials: 'omit', cache: 'default', headers: { Accept: 'application/json' }
  }, `favorite-games:${url.href}`);
}

async function fetchFavoritePlaceIcons(message) {
  const ids = Array.isArray(message.universeIds) ? [...new Set(message.universeIds.map(String))] : [];
  if (!ids.length || ids.length > 100 || ids.some((id) => !/^\d{1,20}$/.test(id))) {
    return { ok: false, status: 400, message: 'Invalid favorite place ID list.' };
  }
  const url = new URL('/v1/games/icons', THUMBNAIL_ORIGIN);
  url.searchParams.set('universeIds', ids.join(','));
  url.searchParams.set('size', '150x150');
  url.searchParams.set('format', 'Webp');
  url.searchParams.set('isCircular', 'false');
  return pacedFetch(url, {
    method: 'GET', credentials: 'omit', cache: 'default', headers: { Accept: 'application/json' }
  }, `favorite-game-icons:${ids.join(',')}`);
}


const CATALOG_DEPENDENCIES_DEBUG = true;
const CATALOG_DEPENDENCY_CACHE_TTL_MS = 5 * 60 * 1000;
const CATALOG_DEPENDENCY_MAX_MODEL_BYTES = 20 * 1024 * 1024;
let assetDeliveryCsrfToken = '';
const catalogDependencyCache = new Map();
const catalogDependencyRequests = new Map();
const CATALOG_ASSET_NAME_CACHE_TTL_MS = 30 * 60 * 1000;
const CATALOG_ASSET_NAME_CACHE_MAX = 500;
const CATALOG_ASSET_NAME_CONCURRENCY = 8;
const catalogAssetNameCache = new Map();
const catalogAssetNameRequests = new Map();
const CATALOG_ASSET_BUNDLES_CACHE_TTL_MS = 30 * 60 * 1000;
const CATALOG_ASSET_BUNDLES_CACHE_MAX = 500;
const catalogAssetBundlesCache = new Map();
const catalogAssetBundlesRequests = new Map();

function catalogDependenciesDebug(stage, details = {}) {
  if (!CATALOG_DEPENDENCIES_DEBUG) return;
  try {
    console.debug('[RoImproved:CatalogDependencies:bg]', stage, details);
  } catch {}
}

function isAllowedAssetDeliveryUrl(value) {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    const allowed = host === 'roblox.com' || host.endsWith('.roblox.com') ||
      host === 'rbxcdn.com' || host.endsWith('.rbxcdn.com') ||
      host === 'robloxusercontent.com' || host.endsWith('.robloxusercontent.com');
    return url.protocol === 'https:' && !url.username && !url.password && allowed;
  } catch {
    return false;
  }
}

function getAssetDeliveryErrorMessage(status, payload) {
  const apiMessage = typeof payload?.errors?.[0]?.message === 'string'
    ? payload.errors[0].message.trim().slice(0, 240)
    : '';
  if (status === 401) return 'Sign in to Roblox to inspect this item.';
  if (status === 403) return 'Roblox did not allow the model file to be accessed.';
  if (status === 404) return 'Roblox did not return a model file for this item.';
  if (status === 429) return 'Roblox is temporarily limiting asset requests. Try again shortly.';
  return apiMessage || 'Roblox could not provide this item’s model file.';
}

async function readCatalogAssetBody(response, maximumBytes) {
  const reader = response.body?.getReader?.();
  if (!reader) {
    const buffer = await response.arrayBuffer();
    if (buffer.byteLength > maximumBytes) {
      throw new RangeError('This model file exceeds the scan size limit.');
    }
    return buffer;
  }

  const chunks = [];
  let totalBytes = 0;
  try {
    while (true) {
      const result = await reader.read();
      if (result.done) break;
      if (!(result.value instanceof Uint8Array)) {
        throw new TypeError('Roblox returned an invalid model stream.');
      }
      totalBytes += result.value.byteLength;
      if (totalBytes > maximumBytes) {
        try { await reader.cancel(); } catch {}
        throw new RangeError('This model file exceeds the scan size limit.');
      }
      chunks.push(result.value);
    }
  } finally {
    try { reader.releaseLock(); } catch {}
  }

  const output = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return output.buffer;
}

async function fetchCatalogAssetName(assetId) {
  const cached = catalogAssetNameCache.get(assetId);
  if (cached && Date.now() - cached.timestamp < CATALOG_ASSET_NAME_CACHE_TTL_MS) {
    return cached.name;
  }

  const active = catalogAssetNameRequests.get(assetId);
  if (active) return active;

  const request = (async () => {
    try {
      const response = await fetch(
        `https://economy.roblox.com/v2/assets/${assetId}/details`,
        {
          method: 'GET',
          credentials: 'omit',
          cache: 'default',
          headers: { Accept: 'application/json' }
        }
      );
      if (!response.ok) return '';

      const details = await response.json().catch(() => null);
      const name = typeof details?.Name === 'string'
        ? details.Name.trim()
        : typeof details?.name === 'string' ? details.name.trim() : '';

      if (name) {
        catalogAssetNameCache.set(assetId, { timestamp: Date.now(), name });
        while (catalogAssetNameCache.size > CATALOG_ASSET_NAME_CACHE_MAX) {
          catalogAssetNameCache.delete(catalogAssetNameCache.keys().next().value);
        }
      }
      return name;
    } catch {
      return '';
    }
  })();

  catalogAssetNameRequests.set(assetId, request);
  try {
    return await request;
  } finally {
    catalogAssetNameRequests.delete(assetId);
  }
}

async function fetchCatalogAssetBundles(message) {
  const assetId = validUserId(message?.assetId);
  if (!assetId || !Number.isSafeInteger(Number(assetId))) {
    return { ok: false, status: 400, message: 'Invalid catalog asset ID.' };
  }

  const cached = catalogAssetBundlesCache.get(assetId);
  if (cached && Date.now() - cached.timestamp < CATALOG_ASSET_BUNDLES_CACHE_TTL_MS) {
    return { ...cached.result, cached: true };
  }

  const active = catalogAssetBundlesRequests.get(assetId);
  if (active) return active;

  const request = (async () => {
    try {
      const url = new URL(
        `/v1/assets/${encodeURIComponent(assetId)}/bundles`,
        'https://catalog.roblox.com'
      );
      url.searchParams.set('limit', '100');
      const response = await pacedFetch(url, {
        method: 'GET',
        credentials: 'omit',
        cache: 'no-store',
        headers: { Accept: 'application/json' }
      }, null);
      const payload = response.payload;
      if (!response.ok) {
        return {
          ok: false,
          status: response.status,
          retryAfterMs: response.retryAfterMs || 0,
          message: response.status === 429
            ? 'Roblox is temporarily limiting bundle lookups.'
            : 'Roblox could not load the original bundle for this asset.'
        };
      }

      const source = Array.isArray(payload?.data) ? payload.data : [];
      const bundles = [];
      const seen = new Set();
      for (const bundle of source) {
        const id = validUserId(bundle?.id ?? bundle?.Id);
        if (!id || seen.has(id)) continue;
        const items = Array.isArray(bundle?.items) ? bundle.items :
          Array.isArray(bundle?.Items) ? bundle.Items : [];
        const containsAsset = !items.length || items.some((item) =>
          validUserId(item?.id ?? item?.Id) === assetId
        );
        if (!containsAsset) continue;
        seen.add(id);
        const bundleAssetIds = [...new Set(items
          .map((item) => validUserId(item?.id ?? item?.Id))
          .filter(Boolean))];
        if (!bundleAssetIds.includes(assetId)) bundleAssetIds.push(assetId);
        bundles.push({
          id,
          name: String(bundle?.name ?? bundle?.Name ?? '').trim().slice(0, 120),
          bundleType: String(bundle?.bundleType ?? bundle?.BundleType ?? '').trim().slice(0, 48),
          product: bundle?.product ?? bundle?.Product ?? null,
          assetIds: bundleAssetIds
        });
      }

      return {
        ok: true,
        status: 200,
        bundles,
        hasMore: typeof payload?.nextPageCursor === 'string' && payload.nextPageCursor.length > 0
      };
    } catch {
      return {
        ok: false,
        status: 0,
        message: 'Could not load the original bundle for this asset.'
      };
    }
  })();

  catalogAssetBundlesRequests.set(assetId, request);
  try {
    const result = await request;
    if (result.ok === true) {
      catalogAssetBundlesCache.set(assetId, { timestamp: Date.now(), result });
      while (catalogAssetBundlesCache.size > CATALOG_ASSET_BUNDLES_CACHE_MAX) {
        catalogAssetBundlesCache.delete(catalogAssetBundlesCache.keys().next().value);
      }
    }
    return result;
  } finally {
    catalogAssetBundlesRequests.delete(assetId);
  }
}

async function fetchCatalogAssetNames(message) {


  const requestedIds = Array.isArray(message?.assetIds) ? message.assetIds : [];
  const assetIds = [...new Set(requestedIds.slice(0, 150)
    .map(validUserId)
    .filter((id) => id && Number.isSafeInteger(Number(id))))];

  if (!assetIds.length) {
    return { ok: false, status: 400, message: 'No valid dependency asset IDs were provided.' };
  }

  const names = {};
  let nextIndex = 0;
  const workerCount = Math.min(CATALOG_ASSET_NAME_CONCURRENCY, assetIds.length);
  const workers = Array.from({ length: workerCount }, async () => {
    while (nextIndex < assetIds.length) {
      const id = assetIds[nextIndex++];
      const name = await fetchCatalogAssetName(id);
      if (name) names[id] = name;
    }
  });

  await Promise.all(workers);
  catalogDependenciesDebug('asset-names-loaded', {
    requestedCount: assetIds.length,
    returnedCount: Object.keys(names).length
  });
  return { ok: true, status: 200, names };
}

async function fetchCatalogItemDependencies(message) {
  const requestId = typeof message?.debugRequestId === 'string' && /^cd-[a-z0-9-]{1,80}$/i.test(message.debugRequestId)
    ? message.debugRequestId
    : 'cd-bg-' + Date.now();
  const assetId = validUserId(message?.assetId);
  const pageToken = message?.pageToken == null ? '' : String(message.pageToken);

  catalogDependenciesDebug('request-start', {
    requestId,
    assetId,
    validAssetId: Boolean(assetId && Number.isSafeInteger(Number(assetId))),
    pageTokenPresent: Boolean(pageToken)
  });

  if (!assetId || !Number.isSafeInteger(Number(assetId)) || pageToken.length > 4096) {
    return { ok: false, status: 400, message: 'Invalid catalog item dependency request.' };
  }

  const cached = catalogDependencyCache.get(assetId);
  if (cached && Date.now() - cached.timestamp < CATALOG_DEPENDENCY_CACHE_TTL_MS) {
    catalogDependenciesDebug('cache-hit', { requestId, assetId, dependencyCount: cached.result.results.length });
    return { ...cached.result, cached: true };
  }

  const active = catalogDependencyRequests.get(assetId);
  if (active) {
    catalogDependenciesDebug('request-joined-inflight', { requestId, assetId });
    return active;
  }

  const request = (async () => {
    const endpoint = 'https://assetdelivery.roblox.com/v2/assets/batch';
    const body = [{ assetId: Number(assetId), requestId: String(assetId) }];
    const sendBatch = (csrfToken) => fetch(endpoint, {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(csrfToken ? { 'x-csrf-token': csrfToken } : {})
      },
      body: JSON.stringify(body)
    });

    try {
      let batchResponse = await sendBatch(assetDeliveryCsrfToken);
      const refreshedToken = batchResponse.headers.get('x-csrf-token');
      catalogDependenciesDebug('assetdelivery-batch-response', {
        requestId,
        status: batchResponse.status,
        ok: batchResponse.ok,
        csrfTokenWasCached: Boolean(assetDeliveryCsrfToken),
        csrfHeaderReceived: Boolean(refreshedToken)
      });

      if (batchResponse.status === 403 && refreshedToken) {
        assetDeliveryCsrfToken = refreshedToken;
        batchResponse = await sendBatch(refreshedToken);
        catalogDependenciesDebug('assetdelivery-csrf-retry', {
          requestId,
          status: batchResponse.status,
          ok: batchResponse.ok
        });
      }

      const batchPayload = await batchResponse.json().catch(() => null);
      if (!batchResponse.ok) {
        const result = {
          ok: false,
          status: batchResponse.status,
          message: getAssetDeliveryErrorMessage(batchResponse.status, batchPayload)
        };
        catalogDependenciesDebug('assetdelivery-batch-failed', {
          requestId,
          status: result.status,
          message: result.message
        });
        return result;
      }

      const entries = Array.isArray(batchPayload)
        ? batchPayload
        : Array.isArray(batchPayload?.data) ? batchPayload.data : [];
      const entry = entries.find((item) => String(item?.requestId) === String(assetId)) || entries[0];
      const locations = Array.isArray(entry?.locations) ? entry.locations : [];
      const assetLocation = locations.map((item) => item?.location)
        .find((value) => typeof value === 'string' && isAllowedAssetDeliveryUrl(value));

      if (!assetLocation) {
        catalogDependenciesDebug('assetdelivery-location-missing', {
          requestId,
          payloadType: Array.isArray(batchPayload) ? 'array' : typeof batchPayload,
          entryCount: entries.length,
          firstEntryKeys: entry && typeof entry === 'object' ? Object.keys(entry) : []
        });
        return {
          ok: false,
          status: 404,
          message: 'Roblox did not provide an accessible model file for this item.'
        };
      }

      const assetResponse = await fetch(assetLocation, {
        method: 'GET',
        credentials: 'omit',
        cache: 'no-store',
        redirect: 'follow',
        headers: { Accept: 'application/octet-stream, application/xml, text/xml, */*' }
      });

      if (!assetResponse.ok) {
        const result = {
          ok: false,
          status: assetResponse.status,
          message: getAssetDeliveryErrorMessage(assetResponse.status, null)
        };
        catalogDependenciesDebug('asset-file-http-failed', { requestId, status: result.status });
        return result;
      }

      if (!isAllowedAssetDeliveryUrl(assetResponse.url || assetLocation)) {
        return { ok: false, status: 403, message: 'Roblox redirected the model request to an unsupported host.' };
      }

      const contentLength = Number(assetResponse.headers.get('content-length'));
      if (Number.isFinite(contentLength) && contentLength > CATALOG_DEPENDENCY_MAX_MODEL_BYTES) {
        return { ok: false, status: 413, message: 'This model file is too large to scan.' };
      }

      const modelBuffer = await readCatalogAssetBody(assetResponse, CATALOG_DEPENDENCY_MAX_MODEL_BYTES);
      if (!modelBuffer.byteLength || modelBuffer.byteLength > CATALOG_DEPENDENCY_MAX_MODEL_BYTES) {
        return { ok: false, status: 413, message: 'This model file is empty or too large to scan.' };
      }

      let dependencies;
      try {
        dependencies = self.RoImprAssetDependencyParser.parse(modelBuffer);
      } catch (error) {
        catalogDependenciesDebug('model-parse-failed', {
          requestId,
          assetId,
          modelBytes: modelBuffer.byteLength,
          errorName: error?.name || 'Error',
          errorMessage: error?.message || String(error)
        });
        return {
          ok: false,
          status: 422,
          message: error?.message || 'RoImproved could not parse this model file.'
        };
      }

      const results = dependencies.slice(0, 150);
      const result = {
        ok: true,
        status: 200,
        results,
        hasMore: false,
        nextPageToken: '',
        totalCount: dependencies.length,
        truncated: dependencies.length > results.length
      };
      catalogDependenciesDebug('model-scan-complete', {
        requestId,
        assetId,
        modelBytes: modelBuffer.byteLength,
        dependencyCount: dependencies.length,
        returnedCount: results.length,
        truncated: result.truncated,
        types: results.reduce((counts, row) => {
          counts[row.assetType] = (counts[row.assetType] || 0) + 1;
          return counts;
        }, {})
      });
      return result;
    } catch (error) {
      catalogDependenciesDebug('assetdelivery-request-threw', {
        requestId,
        assetId,
        errorName: error?.name || 'Error',
        errorMessage: error?.message || String(error)
      });
      const sizeLimit = error instanceof RangeError && /scan size limit/i.test(error.message || '');
      return {
        ok: false,
        status: sizeLimit ? 413 : 0,
        message: sizeLimit ? 'This model file is too large to scan.' : 'The model file could not be downloaded right now.'
      };
    }
  })();

  catalogDependencyRequests.set(assetId, request);
  try {
    const result = await request;
    if (result.ok) {
      catalogDependencyCache.set(assetId, { timestamp: Date.now(), result });
      while (catalogDependencyCache.size > 100) {
        catalogDependencyCache.delete(catalogDependencyCache.keys().next().value);
      }
    }
    return result;
  } finally {
    catalogDependencyRequests.delete(assetId);
  }
}

async function fetchFriendRequestCount() {
  const url = new URL('/v1/user/friend-requests/count', 'https://friends.roblox.com');
  return pacedFetch(url, {
    method: 'GET', credentials: 'include', cache: 'no-store', headers: { Accept: 'application/json' }
  });
}

async function fetchGameServers(message) {
  const placeId = validUserId(message.placeId);
  const kind = message.kind === 'private' ? 'private' : message.kind === 'public' ? 'public' : null;
  const cursor = message.cursor == null ? '' : String(message.cursor);
  if (!placeId || !kind || cursor.length > 4096) {
    return { ok: false, status: 400, message: 'Invalid game server request.' };
  }

  const path = kind === 'public'
    ? `/v1/games/${placeId}/servers/Public`
    : `/v1/games/${placeId}/private-servers`;
  const url = new URL(path, GAMES_ORIGIN);
  url.searchParams.set('sortOrder', message.sortOrder === 'Asc' ? 'Asc' : 'Desc');
  url.searchParams.set('excludeFullGames', String(kind === 'public' && message.excludeFullGames !== false));
  url.searchParams.set('limit', '100');
  if (cursor) url.searchParams.set('cursor', cursor);

  try {
    const result = await pacedFetch(url, {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
      headers: { Accept: 'application/json' }
    }, null, 1000);

    if (!result.ok) {
      return {
        ok: false,
        status: result.status,
        rateLimitRemaining: result.rateLimitRemaining,
        retryAfterMs: result.retryAfterMs,
        message: result.message ||
          (kind === 'private' ? 'Private server list is not available.' : 'Could not load public servers.')
      };
    }

    const payload = result.payload || {};
    const source = Array.isArray(payload.data) ? payload.data : [];
    const data = source.map((server) => {
      if (kind === 'public') {
        return {
          id: String(server?.id || ''),
          playing: Number(server?.playing) || 0,
          maxPlayers: Number(server?.maxPlayers) || 0,
          ping: typeof server?.ping === 'number' && Number.isFinite(server.ping) ? server.ping : null,
          fps: typeof server?.fps === 'number' && Number.isFinite(server.fps) ? server.fps : null,
          friendCount: Number(server?.friendCount) || 0,
          playerTokens: Array.isArray(server?.playerTokens)
            ? server.playerTokens.filter((token) => typeof token === 'string').slice(0, 5)
            : []
        };
      }
      const owner = server?.owner && typeof server.owner === 'object' ? server.owner : {};
      return {
        name: typeof server?.name === 'string' ? server.name.slice(0, 160) : '',
        vipServerId: String(server?.vipServerId || ''),
        accessCode: typeof server?.accessCode === 'string' ? server.accessCode : '',
        linkCode: typeof server?.linkCode === 'string' ? server.linkCode : '',
        playing: Number(server?.playing) || 0,
        maxPlayers: Number(server?.maxPlayers) || 0,
        owner: {
          id: String(owner.id || ''),
          name: typeof owner.name === 'string' ? owner.name.slice(0, 64) : '',
          displayName: typeof owner.displayName === 'string' ? owner.displayName.slice(0, 64) : '',
          hasVerifiedBadge: owner.hasVerifiedBadge === true
        }
      };
    });

    return {
      ok: true,
      status: result.status,
      rateLimitRemaining: result.rateLimitRemaining,
      retryAfterMs: result.retryAfterMs,
      payload: {
        data,
        previousPageCursor: payload.previousPageCursor || null,
        nextPageCursor: payload.nextPageCursor || null,
        gameJoinRestricted: payload.gameJoinRestricted === true
      }
    };
  } catch {
    return { ok: false, status: 0, message: 'Could not connect to Roblox game servers.' };
  }
}

async function fetchGameServerFriendNames(message) {
  const placeId = validUserId(message.placeId);
  const serverId = String(message.serverId || '').toLowerCase();
  const initialCursor = message.cursor == null ? '' : String(message.cursor);
  if (!placeId || !/^[\da-f-]{16,64}$/i.test(serverId) || initialCursor.length > 4096) {
    return { ok: false, status: 400, message: 'Invalid friend server lookup.' };
  }

  let cursor = initialCursor;
  try {
    for (let page = 0; page < 5; page += 1) {
      const url = new URL(`/v1/games/${placeId}/servers/Friend`, GAMES_ORIGIN);
      url.searchParams.set('cursor', cursor);
      url.searchParams.set('sortOrder', 'Desc');
      url.searchParams.set('excludeFullGames', 'false');

      const result = await pacedFetch(url, {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
        headers: { Accept: 'application/json' }
      }, null, 1000);

      if (!result.ok) {
        return {
          ok: false,
          status: result.status,
          rateLimitRemaining: result.rateLimitRemaining,
          retryAfterMs: result.retryAfterMs,
          message: result.message || 'Could not load friends in this server.'
        };
      }

      const payload = result.payload || {};
      const servers = Array.isArray(payload.data) ? payload.data : [];
      const match = servers.find((server) => String(server?.id || '').toLowerCase() === serverId);
      if (match) {
        const names = [];
        const seen = new Set();
        const players = Array.isArray(match.players) ? match.players : [];
        for (const player of players) {
          const displayName = typeof player?.displayName === 'string'
            ? player.displayName.trim().slice(0, 64) : '';
          if (!displayName) continue;
          const key = displayName.toLowerCase();
          if (seen.has(key)) continue;
          seen.add(key);
          names.push(displayName);
        }
        return { ok: true, status: result.status, serverFound: true, names };
      }

      cursor = typeof payload.nextPageCursor === 'string' ? payload.nextPageCursor : '';
      if (!cursor) break;
    }

    return { ok: true, status: 200, serverFound: false, names: [] };
  } catch {
    return { ok: false, status: 0, message: 'Could not connect to Roblox friend servers.' };
  }
}

async function fetchAuthenticatedTransactionUser() {
  try {
    const response = await fetch(`${AUTHENTICATED_USER_ORIGIN}/v1/users/authenticated`, {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
      headers: { Accept: 'application/json' }
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok || !/^\d{1,20}$/.test(String(payload?.id ?? ''))) {
      return {
        ok: false,
        status: response.status,
        message: response.status === 401
          ? 'Sign in to Roblox to scan your transactions.'
          : payload?.errors?.[0]?.message || payload?.message || 'Could not identify the signed-in Roblox account.'
      };
    }
    return { ok: true, status: response.status, userId: String(payload.id) };
  } catch {
    return { ok: false, status: 0, message: 'Could not connect to your Roblox account.' };
  }
}

const DELETED_PROFILE_API_ORIGINS = Object.freeze({
  users: AUTHENTICATED_USER_ORIGIN,
  inventory: 'https://inventory.roblox.com',
  friends: 'https://friends.roblox.com',
  avatar: API_ORIGIN,
  thumbnails: THUMBNAIL_ORIGIN,
  groups: 'https://groups.roblox.com',
  badges: BADGES_ORIGIN,
  games: GAMES_ORIGIN,
  catalog: 'https://catalog.roblox.com',
  economy: 'https://economy.roblox.com',
  userBlocking: OPEN_CLOUD_ORIGIN
});
const DELETED_PROFILE_API_RULES = Object.freeze({
  users: [['GET', /^\/v1\/users\/\d+$/], ['GET', /^\/v1\/users\/\d+\/username-history$/], ['POST', /^\/v1\/users$/]],
  inventory: [['GET', /^\/v1\/users\/\d+\/assets\/collectibles$/]],
  friends: [
    ['GET', /^\/v1\/users\/\d+\/(?:friends\/count|followers\/count|followings\/count|friends\/find|followers|followings)$/],
    ['POST', /^\/v1\/users\/\d+\/(?:unfollow|unfriend)\/?$/]
  ],
  userBlocking: [['POST', /^\/user-blocking-api\/v1\/users\/\d+\/block-user\/?$/]],
  avatar: [['GET', /^\/v4\/avatar\/users\/\d+$/], ['GET', /^\/v1\/users\/\d+\/currently-wearing$/]],
  thumbnails: [['GET', /^\/v1\/users\/(?:avatar-headshot|avatar-bust|avatar)$/], ['GET', /^\/v1\/(?:assets|games\/icons|groups\/icons|badges\/icons)$/]],
  groups: [['GET', /^\/v1\/users\/\d+\/groups\/roles$/]],
  badges: [['GET', /^\/v1\/users\/\d+\/badges$/]],
  games: [['GET', /^\/v2\/users\/\d+\/(?:games|favorite\/games)$/]],
  catalog: [['GET', /^\/v2\/search\/items\/details$/], ['POST', /^\/v1\/catalog\/items\/details$/]],
  economy: [['GET', /^\/v2\/assets\/\d+\/details$/]]
});

async function fetchDeletedProfileApi(message) {
  const apiName = typeof message.api === 'string' ? message.api : '';
  const origin = DELETED_PROFILE_API_ORIGINS[apiName];
  const method = message.method === 'POST' ? 'POST' : 'GET';
  const path = typeof message.path === 'string' ? message.path : '';
  if (!origin || !path.startsWith('/') || path.length > 8192 || path.includes('#')) return { ok:false,status:400,payload:null };
  let url;
  try { url = new URL(path, origin); } catch { return { ok:false,status:400,payload:null }; }
  if (url.origin !== origin || !(DELETED_PROFILE_API_RULES[apiName] || []).some(([m,p]) => m === method && p.test(url.pathname))) return { ok:false,status:403,payload:null };
  let body;
  if (method === 'POST' && message.body !== undefined) {
    if (!message.body || typeof message.body !== 'object' || Array.isArray(message.body)) return {ok:false,status:400,payload:null};
    body = JSON.stringify(message.body);
    if (body.length > 50000) return {ok:false,status:413,payload:null};
  }
  const options = {method,credentials:'include',cache:'no-store',headers:{Accept:'application/json',...(body?{'Content-Type':'application/json'}:{})},...(body?{body}:{})};
  const cacheKey = method === 'GET' ? `deleted-profile-api:${url.href}` : null;
  if (message.parallel === true) {
    const cached = cacheKey ? getCached(cacheKey) : null;
    if (cached) return {...cached,retryAfterMs:0,cached:true};
    if (cacheKey && parallelProfileRequests.has(cacheKey)) return parallelProfileRequests.get(cacheKey);
    const task = (async () => {
      const wait = Math.max(0,(originRateLimitUntil.get(url.origin)||0)-Date.now());
      if (wait) await new Promise(resolve => setTimeout(resolve,wait));
      let response = await fetch(url,options);
      if (method === 'POST' && response.status === 403) {
        const csrfToken = response.headers.get('x-csrf-token');
        if (csrfToken) {
          response = await fetch(url, {
            ...options,
            headers: { ...options.headers, 'x-csrf-token': csrfToken }
          });
        }
      }
      const payload = await response.json().catch(()=>null);
      const result = jsonResult(response,payload);
      if (result.retryAfterMs > 0) originRateLimitUntil.set(url.origin,Math.max(originRateLimitUntil.get(url.origin)||0,Date.now()+result.retryAfterMs));
      const isUserThumbnailEndpoint = apiName === 'thumbnails' && /^\/v1\/users\/avatar(?:-headshot|-bust)?$/.test(url.pathname);
      const thumbnailRows = Array.isArray(payload?.data) ? payload.data : [];
      const hasCompletedThumbnail = thumbnailRows.some((row) => {
        const state = row?.state;
        const imageUrl = validGeneratedThumbnailUrl(row?.imageUrl);
        return imageUrl && (!state || state === 'Completed') && !/(?:unapprovedimage|placeholder|blocked)/i.test(imageUrl);
      });
      if (result.ok && cacheKey && (!isUserThumbnailEndpoint || hasCompletedThumbnail)) {
        setCached(cacheKey,{...result,retryAfterMs:0},isUserThumbnailEndpoint ? 300000 : CACHE_TTL_MS);
      }
      return result;
    })().catch(()=>({ok:false,status:0,payload:null,message:'Roblox profile API request failed.',retryAfterMs:0}));
    if (cacheKey) { parallelProfileRequests.set(cacheKey,task); task.finally(()=>{if(parallelProfileRequests.get(cacheKey)===task)parallelProfileRequests.delete(cacheKey);}); }
    return task;
  }
  return pacedFetch(url,options,cacheKey);
}

async function fetchUserByUsername(message) {
  const username = typeof message.username === 'string' ? message.username.trim().replace(/^@/, '') : '';
  if (!/^[a-z0-9_]{3,20}$/i.test(username)) {
    return { ok: false, status: 400, message: 'Enter an exact Roblox username.' };
  }

  const lookupUrl = new URL('/v1/usernames/users', AUTHENTICATED_USER_ORIGIN);
  const lookup = await fastSearchFetch(lookupUrl, {
    method: 'POST',
    credentials: 'omit',
    cache: 'default',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ usernames: [username], excludeBannedUsers: false })
  }, `user-search:${username.toLowerCase()}`);

  if (!lookup.ok) {
    return {
      ok: false,
      status: lookup.status,
      retryAfterMs: lookup.retryAfterMs,
      message: lookup.message || 'Could not look up this username.'
    };
  }

  const matches = Array.isArray(lookup.payload?.data) ? lookup.payload.data : [];
  const exactMatch = matches.find((item) =>
    String(item?.requestedUsername || '').toLowerCase() === username.toLowerCase() ||
    String(item?.name || '').toLowerCase() === username.toLowerCase()
  );
  const userId = validUserId(exactMatch?.id);
  if (!userId) return { ok: true, status: lookup.status, found: false };

  const name = typeof exactMatch.name === 'string' && exactMatch.name.trim()
    ? exactMatch.name.trim().slice(0, 64)
    : username;
  const displayName = typeof exactMatch.displayName === 'string' && exactMatch.displayName.trim()
    ? exactMatch.displayName.trim().slice(0, 64)
    : name;

  return {
    ok: true,
    status: lookup.status,
    found: true,
    user: {
      id: userId,
      name,
      displayName,
      thumbnailUrl: '',
      requestedUsername: username,
      hasVerifiedBadge: exactMatch.hasVerifiedBadge === true,
      isBanned: false,
      banStatusKnown: false
    }
  };
}

async function fetchPublicUserThumbnail(userId, type, size = '150x150') {
  const endpointByType = {
    AvatarHeadshot: 'avatar-headshot',
    AvatarBust: 'avatar-bust',
    Avatar: 'avatar'
  };
  const endpoint = endpointByType[type];
  if (!endpoint) return { imageUrl: '', status: 400, error: 'Unsupported user thumbnail type.' };

  const url = new URL(`/v1/users/${endpoint}`, THUMBNAIL_ORIGIN);
  url.searchParams.set('userIds', userId);
  url.searchParams.set('size', size);
  url.searchParams.set('format', 'Png');
  url.searchParams.set('isCircular', 'false');
  url.searchParams.set('returnPolicy', 'PlaceHolder');
  const baseCacheKey = `user-${type.toLowerCase()}:${userId}:${size}`;
  let lastResult = { imageUrl: '', status: 0, error: 'Roblox did not return a user thumbnail.' };

  for (let attempt = 0; attempt <= 4; attempt += 1) {
    if (attempt > 0) await sleep(900);
    const cacheKey = attempt === 0 ? baseCacheKey : `${baseCacheKey}:retry:${attempt}`;
    const result = await fastSearchFetch(url, {
      method: 'GET',
      credentials: 'omit',
      cache: attempt === 0 ? 'default' : 'no-store',
      headers: { Accept: 'application/json' }
    }, cacheKey);

    if (!result.ok) {
      lastResult = { imageUrl: '', status: result.status, retryAfterMs: result.retryAfterMs, error: result.message || '' };
      if (result.status === 429 || result.status >= 500) continue;
      return lastResult;
    }

    const row = Array.isArray(result.payload?.data)
      ? result.payload.data.find((item) => String(item?.targetId) === userId)
      : null;
    const candidate = typeof row?.imageUrl === 'string' ? row.imageUrl : '';
    const imageUrl = validGeneratedThumbnailUrl(candidate);
    const isPlaceholder = /unapprovedimage|placeholder|blocked/i.test(candidate);
    const state = row?.state || 'Unknown';
    const isCompleted = !row?.state || row.state === 'Completed';
    if (imageUrl && isCompleted && !isPlaceholder) {
      return { imageUrl, status: result.status, state, error: '' };
    }

    lastResult = {
      imageUrl: '',
      status: result.status,
      state,
      error: 'Roblox did not return a completed user thumbnail.'
    };
    if (state !== 'Pending' && state !== 'InReview') break;
  }

  return lastResult;
}


async function fetchUserThumbnail(message, sender) {
  const userId = validUserId(message.userId);
  if (!userId) {
    return { ok: false, status: 400, imageUrl: '', iconUrl: '', iconType: '', headshotUrl: '', fullAvatarUrl: '', source: 'none' };
  }

  const excludedUrls = new Set(
    (Array.isArray(message.excludeUrls) ? message.excludeUrls : [])
      .slice(0, 8)
      .map(validGeneratedThumbnailUrl)
      .filter(Boolean)
  );
  const usable = (value) => {
    const url = validGeneratedThumbnailUrl(value);
    return url && !excludedUrls.has(url) ? url : '';
  };

  if (message.avatarRenderOnly === true) {
    const rendered = await requestAvatarRenderThumbnail(userId);
    const imageUrl = usable(rendered.imageUrl);
    return {
      ok: Boolean(imageUrl),
      status: rendered.status || (imageUrl ? 200 : 0),
      imageUrl,
      iconUrl: imageUrl,
      iconType: imageUrl ? 'Avatar' : '',
      headshotUrl: '',
      fullAvatarUrl: imageUrl,
      source: imageUrl ? 'avatar-render' : 'none',
      headshotSource: 'none',
      fullAvatarSource: imageUrl ? 'avatar-render' : 'none',
      fullAvatarRenderAttempted: true,
      message: imageUrl ? '' : (rendered.error || 'Roblox could not create a static 2D avatar thumbnail.')
    };
  }

  if (message.preferGenerated === true && message.cloudOnly === true) {
    const generated = await fetchGeneratedUserThumbnail(userId, true, sender, excludedUrls.size > 0);
    const headshotUrl = usable(generated.headshotUrl);
    const fullAvatarUrl = usable(generated.fullAvatarUrl);
    const iconUrl = headshotUrl || fullAvatarUrl;
    return {
      ok: Boolean(iconUrl),
      status: generated.status || 200,
      imageUrl: iconUrl,
      iconUrl,
      iconType: headshotUrl ? 'AvatarHeadshot' : (fullAvatarUrl ? 'Avatar' : ''),
      headshotUrl,
      fullAvatarUrl,
      source: generated.source || 'none',
      headshotSource: headshotUrl ? generated.headshotSource || generated.source || 'open-cloud' : 'none',
      fullAvatarSource: fullAvatarUrl ? generated.fullAvatarSource || generated.source : 'none',
      fullAvatarRenderAttempted: generated.fullAvatarRenderAttempted === true,
      message: generated.error || ''
    };
  }

  const forceGenerated = message.forceGenerated === true || message.preferGenerated === true;
  const skipPublicFallback = message.skipPublicFallback === true;
  let publicHeadshot = { imageUrl: '', status: 0, error: 'No public headshot has been returned.' };
  let generated = null;

  if (!forceGenerated) {
    publicHeadshot = await fetchPublicUserThumbnail(userId, 'AvatarHeadshot', '150x150');
  }

  if (forceGenerated || !usable(publicHeadshot.imageUrl)) {
    generated = await fetchGeneratedUserThumbnail(userId, false, sender, excludedUrls.size > 0).catch((error) => ({
      imageUrl: '', headshotUrl: '', fullAvatarUrl: '', source: 'none',
      headshotSource: 'none', fullAvatarSource: 'none', fullAvatarRenderAttempted: false,
      status: 0, error: error?.message || 'Thumbnail generation failed.'
    }));
  }

  let generatedHeadshotUrl = usable(generated?.headshotUrl);
  let publicHeadshotUrl = usable(publicHeadshot.imageUrl);
  if (!generatedHeadshotUrl && !publicHeadshotUrl && forceGenerated && !skipPublicFallback) {
    publicHeadshot = await fetchPublicUserThumbnail(userId, 'AvatarHeadshot', '150x150');
    publicHeadshotUrl = usable(publicHeadshot.imageUrl);
  }

  let bust = null;
  let bustUrl = '';
  if (!generatedHeadshotUrl && !publicHeadshotUrl && !skipPublicFallback) {
    bust = await fetchPublicUserThumbnail(userId, 'AvatarBust', '150x150');
    bustUrl = usable(bust.imageUrl);
  }

  const dedicatedHeadshotUrl = generatedHeadshotUrl || publicHeadshotUrl || bustUrl;
  const headshotSource = generatedHeadshotUrl
    ? (generated.headshotSource || generated.source || 'open-cloud')
    : (dedicatedHeadshotUrl ? 'public-thumbnail' : 'none');
  const headshotType = generatedHeadshotUrl || publicHeadshotUrl ? 'AvatarHeadshot' : (bustUrl ? 'AvatarBust' : '');
  let fullAvatarUrl = usable(generated?.fullAvatarUrl);
  if (!fullAvatarUrl && generated?.source === 'avatar-render') fullAvatarUrl = usable(generated?.imageUrl);
  let publicAvatar = null;
  if (!dedicatedHeadshotUrl && !fullAvatarUrl && !skipPublicFallback) {
    publicAvatar = await fetchPublicUserThumbnail(userId, 'Avatar', '150x150');
    fullAvatarUrl = usable(publicAvatar.imageUrl);
  }
  const iconUrl = dedicatedHeadshotUrl || fullAvatarUrl;
  return {
    ok: Boolean(iconUrl),
    status: generated?.status || publicHeadshot.status || bust?.status || 200,
    imageUrl: iconUrl,
    iconUrl,
    iconType: dedicatedHeadshotUrl ? headshotType : (fullAvatarUrl ? 'Avatar' : ''),
    headshotUrl: dedicatedHeadshotUrl,
    fullAvatarUrl,
    source: generated?.source || headshotSource,
    headshotSource,
    headshotType,
    fullAvatarSource: generated?.fullAvatarSource || (publicAvatar?.imageUrl ? 'public-thumbnail' : (fullAvatarUrl ? generated?.source || 'none' : 'none')),
    fullAvatarRenderAttempted: generated?.fullAvatarRenderAttempted === true,
    message: iconUrl ? '' : (generated?.error || bust?.error || publicHeadshot.error || 'Roblox did not return a usable user thumbnail.')
  };
}

async function fetchUsernameHistory(userId) {
  const url = new URL(`/v1/users/${userId}/username-history`, AUTHENTICATED_USER_ORIGIN);
  url.searchParams.set('limit', '10');
  url.searchParams.set('sortOrder', 'Desc');
  const result = await fastSearchFetch(url, {
    method: 'GET', credentials: 'omit', cache: 'default',
    headers: { Accept: 'application/json' }
  }, `user-name-history:${userId}`);
  if (!result.ok) return '';
  const rows = Array.isArray(result.payload?.data) ? result.payload.data : [];
  const blockedNames = new Set(['deleted user', 'account deleted', 'account forgotten', '']);
  const row = rows.find((entry) => {
    const name = String(entry?.name || '').trim();
    return name && !blockedNames.has(name.toLowerCase());
  });
  return typeof row?.name === 'string' ? row.name.trim().slice(0, 64) : '';
}

async function fetchUserBanStatus(message) {
  const userId = validUserId(message.userId);
  if (!userId) return { ok: false, status: 400, message: 'Invalid Roblox user ID.' };

  const detailsUrl = new URL(`/v1/users/${userId}`, AUTHENTICATED_USER_ORIGIN);
  const details = await fastSearchFetch(detailsUrl, {
    method: 'GET',
    credentials: 'omit',
    cache: 'default',
    headers: { Accept: 'application/json' }
  }, `user-status:${userId}`);

  if (!details.ok && details.status !== 404) {
    return {
      ok: false,
      status: details.status,
      retryAfterMs: details.retryAfterMs,
      message: details.message || 'Could not verify this account status.'
    };
  }

  let info = details.ok && details.payload && typeof details.payload === 'object' ? details.payload : {};
  if (!info.name && !info.displayName && !info.description && !info.created) {
    const batchUrl = new URL('/v1/users', AUTHENTICATED_USER_ORIGIN);
    const batch = await fastSearchFetch(batchUrl, {
      method: 'POST', credentials: 'omit', cache: 'default',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ userIds: [Number(userId)] })
    }, `user-by-id-batch:${userId}`);
    const rows = Array.isArray(batch.payload?.data) ? batch.payload.data : [];
    const match = rows.find((row) => String(row?.id) === userId);
    if (batch.ok && match) info = { ...match, ...info };
  }

  const currentName = typeof info.name === 'string' ? info.name.trim().slice(0, 64) : '';
  const genericNames = new Set(['deleted user', 'account deleted', 'account forgotten']);
  const genericName = genericNames.has(currentName.toLowerCase());
  const isBanned = details.status === 404 || info.isBanned === true || genericName;

  let name = currentName;
  if (isBanned && (!name || genericName)) {
    name = await fetchUsernameHistory(userId) || name;
  }

  if (details.ok) {
    setCached(`deleted-profile-api:${detailsUrl.href}`, { ...details, retryAfterMs: 0 }, FAST_SEARCH_CACHE_TTL_MS);
  }

  return {
    ok: true,
    status: details.status,
    userId,
    isBanned,
    name,
    displayName: typeof info.displayName === 'string' ? info.displayName.trim().slice(0, 80) : '',
    description: typeof info.description === 'string' ? info.description.slice(0, 4000) : '',
    created: typeof info.created === 'string' ? info.created : '',
    hasVerifiedBadge: info.hasVerifiedBadge === true
  };
}

async function loadPendingRobux(userId) {
  if (!/^\d{1,20}$/.test(String(userId || ''))) {
    return { ok: false, status: 400, message: 'Invalid Roblox account.' };
  }

  let configuredGroupIds = [];
  try {
    const stored = await chrome.storage.local.get(PENDING_ROBUX_GROUP_IDS_KEY);
    const values = stored[PENDING_ROBUX_GROUP_IDS_KEY];
    if (Array.isArray(values)) {
      configuredGroupIds = [...new Set(values
        .map((value) => String(value || '').trim())
        .filter((value) => /^\d{1,20}$/.test(value)))]
        .slice(0, 20);
    }
  } catch {}

  const userUrl = new URL(
    '/v2/users/' + encodeURIComponent(userId) + '/transaction-totals',
    ECONOMY_ORIGIN
  );
  userUrl.searchParams.set('timeFrame', 'Year');
  userUrl.searchParams.set('transactionType', 'summary');
  let userResult;
  try {
    userResult = await pacedFetch(userUrl, {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
      headers: { Accept: 'application/json' }
    }, null);
  } catch {
    userResult = { ok: false, status: 0, message: 'Could not load personal pending Robux.' };
  }

  let total = 0;
  let hasValue = false;
  let accountUnavailable = false;
  const unavailableGroupIds = [];

  const rawUserValue = userResult?.payload?.pendingRobuxTotal;
  const userValue = Number(rawUserValue);
  if (
    userResult?.ok &&
    rawUserValue !== null &&
    rawUserValue !== undefined &&
    rawUserValue !== '' &&
    Number.isSafeInteger(userValue) &&
    userValue >= 0
  ) {
    total += userValue;
    hasValue = true;
  } else {
    accountUnavailable = true;
  }

  if (userResult?.retryAfterMs > 0) {
    unavailableGroupIds.push(...configuredGroupIds);
  } else {
    for (let index = 0; index < configuredGroupIds.length; index += 1) {
      const groupId = configuredGroupIds[index];
      const groupUrl = new URL(
        '/v1/groups/' + encodeURIComponent(groupId) + '/revenue/summary/Year',
        ECONOMY_ORIGIN
      );
      let result;
      try {
        result = await pacedFetch(groupUrl, {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store',
          headers: { Accept: 'application/json' }
        }, null);
      } catch {
        result = { ok: false, status: 0 };
      }

      const rawGroupValue = result?.payload?.pendingRobux;
      const groupValue = rawGroupValue === null || rawGroupValue === undefined
        ? 0
        : Number(rawGroupValue);
      if (
        result?.ok &&
        result.payload &&
        typeof result.payload === 'object' &&
        Number.isSafeInteger(groupValue) &&
        groupValue >= 0
      ) {
        total += groupValue;
        hasValue = true;
      } else {
        unavailableGroupIds.push(groupId);
      }

      if (result?.retryAfterMs > 0) {
        unavailableGroupIds.push(...configuredGroupIds.slice(index + 1));
        break;
      }
    }
  }

  if (!hasValue) {
    return {
      ok: false,
      status: accountUnavailable ? userResult?.status || 0 : 0,
      message: accountUnavailable && userResult?.status === 401
        ? 'Sign in to Roblox to view pending Robux.'
        : 'No pending balances could be loaded. Check group access and try again.'
    };
  }

  return {
    ok: true,
    status: 200,
    payload: {
      value: total,
      cached: false,
      updatedAt: Date.now(),
      accountUnavailable,
      unavailableGroupIds,
      groupCount: configuredGroupIds.length
    }
  };
}

function fetchPendingRobux() {
  return fetchAuthenticatedTransactionUser().then((account) => {
    if (!account.ok) {
      return {
        ok: false,
        status: account.status,
        message: account.status === 401
          ? 'Sign in to Roblox to view pending Robux.'
          : account.message || 'Could not identify the signed-in Roblox account.'
      };
    }

    const userId = account.userId;
    let request = pendingRobuxRequestPromises.get(userId);
    if (!request) {
      request = loadPendingRobux(userId).finally(() => {
        if (pendingRobuxRequestPromises.get(userId) === request) {
          pendingRobuxRequestPromises.delete(userId);
        }
      });
      pendingRobuxRequestPromises.set(userId, request);
    }
    return request;
  }).catch(() => ({
    ok: false,
    status: 0,
    message: 'Could not load pending Robux.'
  }));
}

async function fetchTransactionPage(message) {
  const cursor = message.cursor == null ? '' : String(message.cursor);
  if (cursor.length > 8192 || typeof message.url !== 'string' || message.url.length > 8192) {
    return { ok: false, status: 400, message: 'Invalid transaction request.' };
  }

  let url;
  try {
    url = new URL(message.url);
  } catch {
    return { ok: false, status: 400, message: 'Invalid transaction request.' };
  }

  if (url.origin !== USER_SETTINGS_ORIGIN || !/^\/transaction-records\/v1\/users\/\d+\/transactions$/.test(url.pathname)) {
    return { ok: false, status: 403, message: 'Unsupported transaction endpoint.' };
  }

  const transactionType = message.transactionType;
  if (transactionType !== 'Purchase' && transactionType !== 'Sale') {
    return { ok: false, status: 400, message: 'Unsupported transaction type.' };
  }
  const requestedLimit = Number(url.searchParams.get('limit') || PAGE_SIZE);
  if (!Number.isInteger(requestedLimit) || requestedLimit < 1 || requestedLimit > PAGE_SIZE) {
    return { ok: false, status: 400, message: 'Invalid transaction page size.' };
  }
  url.searchParams.set('limit', String(requestedLimit));
  url.searchParams.set('cursor', cursor);
  url.searchParams.set('transactionType', transactionType);
  url.searchParams.delete('itemPricingType');
  if (transactionType === 'Sale') url.searchParams.set('itemPricingType', 'PaidAndLimited');
  return pacedFetch(url, {
    method: 'GET',
    credentials: 'include',
    cache: 'no-store',
    headers: { Accept: 'application/json' }
  }, null);
}


const MUTUAL_FRIENDS_PAGE_SIZE = 50;
const MUTUAL_FRIENDS_MAX_PAGES = 50;
const MUTUAL_FRIENDS_MAX_ATTEMPTS = 2;
const MUTUAL_FRIENDS_METADATA_BATCH = 100;
const MUTUAL_FRIENDS_THUMBNAIL_BATCH = 100;
const MUTUAL_FRIENDS_PRESENCE_BATCH = 50;
const mutualFriendsInFlight = new Map();

async function fetchMutualFriendIds(userId, scanController) {
  let cursor = '';
  const seenCursors = new Set();
  const ids = [];
  const seenIds = new Set();

  for (let page = 0; page < MUTUAL_FRIENDS_MAX_PAGES; page += 1) {
    if (scanController?.signal.aborted) {
      return { ok: false, status: 0, message: 'Mutual-friend search stopped after the other friend list failed.' };
    }
                                                                                                   
    const url = new URL(`/v1/users/${userId}/friends`, FRIENDS_ORIGIN);

    const cacheKey = `mutual-friends-page-v1:${userId}:${cursor || 'first'}`;
    let result = null;
    let lastError = '';

    for (let attempt = 1; attempt <= MUTUAL_FRIENDS_MAX_ATTEMPTS; attempt += 1) {
      if (scanController?.signal.aborted) break;
      try {
        result = await fastSearchFetch(url, {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store',
          headers: { Accept: 'application/json' },
          ...(scanController ? { signal: scanController.signal } : {})
        }, cacheKey);
      } catch (error) {
        result = null;
        lastError = error?.message || 'Network request failed.';
      }

      if (result?.ok) break;
      if (result?.message) lastError = result.message;
      if (scanController?.signal.aborted) break;
      if (attempt < MUTUAL_FRIENDS_MAX_ATTEMPTS) {
        const wait = Math.max(700, Math.min(5000, Number(result?.retryAfterMs) || 900));
        await sleep(wait);
      }
    }

    if (!result?.ok) {
      const status = Number(result?.status) || 0;
      scanController?.abort();
      return {
        ok: false,
        status,
        retryAfterMs: result?.retryAfterMs || 0,
        message: status === 401
          ? 'Sign in to Roblox to calculate mutual friends.'
          : (lastError || 'Roblox could not load a friend list after two attempts.')
      };
    }

    const payload = result.payload || {};
    const pageItems = Array.isArray(payload.PageItems) ? payload.PageItems
      : Array.isArray(payload.pageItems) ? payload.pageItems
        : Array.isArray(payload.data) ? payload.data : null;
    if (!pageItems) {
      scanController?.abort();
      return {
        ok: false,
        status: 502,
        message: 'Roblox returned an unrecognized friend-list response after two attempts.'
      };
    }

    for (const item of pageItems) {
      const id = validUserId(item?.id ?? item?.Id);
      if (!id || Number(id) <= 0 || !Number.isSafeInteger(Number(id)) || seenIds.has(id)) continue;
      seenIds.add(id);
      ids.push(id);
    }

    const nextCursor = String(payload.NextCursor ?? payload.nextCursor ?? payload.nextPageCursor ?? '');
    const hasMore = payload.HasMore ?? payload.hasMore;
    if (hasMore === false || !nextCursor) return { ok: true, ids };
    if (seenCursors.has(nextCursor)) {
      scanController?.abort();
      return { ok: false, status: 502, message: 'Roblox repeated a friend-list cursor.' };
    }
    seenCursors.add(nextCursor);
    cursor = nextCursor;
  }

  scanController?.abort();
  return {
    ok: false,
    status: 413,
    message: 'This friend list exceeds the 2,500-user safety limit. No partial mutual count was shown.'
  };
}

async function fetchMutualUserDetails(ids) {
  const users = new Map();
  for (let offset = 0; offset < ids.length; offset += MUTUAL_FRIENDS_METADATA_BATCH) {
    const batch = ids.slice(offset, offset + MUTUAL_FRIENDS_METADATA_BATCH);
    const url = new URL('/v1/users', AUTHENTICATED_USER_ORIGIN);
    const result = await fastSearchFetch(url, {
      method: 'POST', credentials: 'omit', cache: 'default',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ userIds: batch.map(Number), excludeBannedUsers: false })
    }, `mutual-user-details:${batch.join(',')}`);
    if (!result.ok) continue;
    const rows = Array.isArray(result.payload?.data) ? result.payload.data : [];
    for (const row of rows) {
      const id = validUserId(row?.id);
      if (!id) continue;
      users.set(id, {
        name: typeof row.name === 'string' ? row.name.trim().slice(0, 64) : '',
        displayName: typeof row.displayName === 'string' ? row.displayName.trim().slice(0, 80) : '',
        hasVerifiedBadge: row.hasVerifiedBadge === true
      });
    }
  }
  return users;
}

async function fetchMutualUserThumbnails(ids) {
  const thumbnails = new Map();
  for (let offset = 0; offset < ids.length; offset += MUTUAL_FRIENDS_THUMBNAIL_BATCH) {
    const batch = ids.slice(offset, offset + MUTUAL_FRIENDS_THUMBNAIL_BATCH);
    const url = new URL('/v1/users/avatar-headshot', THUMBNAIL_ORIGIN);
    url.searchParams.set('userIds', batch.join(','));
    url.searchParams.set('size', '150x150');
    url.searchParams.set('format', 'Png');
    url.searchParams.set('isCircular', 'false');
    url.searchParams.set('returnPolicy', 'PlaceHolder');
    const result = await fastSearchFetch(url, {
      method: 'GET', credentials: 'omit', cache: 'default',
      headers: { Accept: 'application/json' }
    }, `mutual-user-thumbnails:${batch.join(',')}`);
    if (!result.ok) continue;
    const rows = Array.isArray(result.payload?.data) ? result.payload.data : [];
    for (const row of rows) {
      const id = validUserId(row?.targetId);
      const imageUrl = validGeneratedThumbnailUrl(row?.imageUrl);
      if (id && imageUrl && row?.state !== 'Pending') thumbnails.set(id, imageUrl);
    }
  }
  return thumbnails;
}

async function fetchMutualUserPresence(ids) {
  const presences = new Map();
  for (let offset = 0; offset < ids.length; offset += MUTUAL_FRIENDS_PRESENCE_BATCH) {
    const batch = ids.slice(offset, offset + MUTUAL_FRIENDS_PRESENCE_BATCH);
    const url = new URL('/v1/presence/users', PRESENCE_ORIGIN);
    const result = await fastSearchFetch(url, {
      method: 'POST', credentials: 'include', cache: 'no-store',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ userIds: batch.map(Number) })
    }, `mutual-user-presence:${batch.join(',')}`);
    if (!result.ok) continue;
    const rows = Array.isArray(result.payload?.userPresences) ? result.payload.userPresences : [];
    for (const row of rows) {
      const id = validUserId(row?.userId);
      if (!id) continue;
      presences.set(id, {
        type: Number.isInteger(Number(row.userPresenceType)) ? Number(row.userPresenceType) : -1,
        lastLocation: typeof row.lastLocation === 'string' ? row.lastLocation.trim().slice(0, 160) : '',
        placeId: validUserId(row.placeId) || ''
      });
    }
  }
  return presences;
}

async function fetchMutualFriends(message) {
  const targetUserId = validUserId(message?.userId);
  if (!targetUserId || !Number.isSafeInteger(Number(targetUserId))) {
    return { ok: false, status: 400, message: 'Invalid profile user ID.' };
  }
  const authenticatedUrl = new URL('/v1/users/authenticated', AUTHENTICATED_USER_ORIGIN);
  const authenticated = await fastSearchFetch(authenticatedUrl, {
    method: 'GET', credentials: 'include', cache: 'no-store',
    headers: { Accept: 'application/json' }
  }, null);
  const viewerUserId = validUserId(authenticated.payload?.id);
  if (!authenticated.ok || !viewerUserId) {
    return {
      ok: false, status: authenticated.status || 0,
      message: authenticated.status === 401
        ? 'Sign in to Roblox to calculate mutual friends.'
        : authenticated.message || 'Could not identify your signed-in Roblox account.'
    };
  }
  const resultKey = `${viewerUserId}:${targetUserId}`;
  if (mutualFriendsInFlight.has(resultKey)) return mutualFriendsInFlight.get(resultKey);

  const request = (async () => {
    const scanController = new AbortController();
    const [targetFriends, viewerFriends] = await Promise.all([
      fetchMutualFriendIds(targetUserId, scanController),
      fetchMutualFriendIds(viewerUserId, scanController)
    ]);
    if (!targetFriends.ok) return targetFriends;
    if (!viewerFriends.ok) return viewerFriends;
    const viewerIds = new Set(viewerFriends.ids);
    const mutualIds = targetFriends.ids.filter((id) => viewerIds.has(id));
    if (!mutualIds.length) {
      return { ok: true, status: 200, userId: targetUserId, viewerUserId, count: 0, users: [] };
    }
    const [details, thumbnails, presences] = await Promise.all([
      fetchMutualUserDetails(mutualIds).catch(() => new Map()),
      fetchMutualUserThumbnails(mutualIds).catch(() => new Map()),
      fetchMutualUserPresence(mutualIds).catch(() => new Map())
    ]);
    const users = mutualIds.map((id) => {
      const detail = details.get(id) || {};
      const presence = presences.get(id) || {};
      return {
        id,
        name: detail.name || '',
        displayName: detail.displayName || detail.name || '',
        hasVerifiedBadge: detail.hasVerifiedBadge === true,
        thumbnailUrl: thumbnails.get(id) || '',
        userPresenceType: Number.isInteger(presence.type) ? presence.type : -1,
        lastLocation: presence.lastLocation || '',
        placeId: presence.placeId || ''
      };
    });
    return { ok: true, status: 200, userId: targetUserId, viewerUserId, count: users.length, users };
  })();

  mutualFriendsInFlight.set(resultKey, request);
  try {
    return await request;
  } catch {
    return { ok: false, status: 0, message: 'Could not calculate mutual friends.' };
  } finally {
    if (mutualFriendsInFlight.get(resultKey) === request) mutualFriendsInFlight.delete(resultKey);
  }
}


const PERSONALIZED_RECOMMENDATION_AUDIT_DATA = Object.freeze({
  PersonalizedRecommendationsGameSearch: 'eyJjb250ZW50Ijp7InRleHRfMTIxODE1NzZfNTEzIjp7Imhhc2giOiI3N2E4YWEwMyJ9LCJ0ZXh0XzEyMTgxODMyXzgzMCI6eyJoYXNoIjoiNWMzNTdkNTgiLCJsaW5rU3RhcnQiOiJodHRwczovL2hlbHAucm9ibG94LmNvbS9oYy9hcnRpY2xlcy8yMTQxNjk0MTAzNjU2NCIsImxpbmtFbmQiOiIifSwidGV4dF8xMjE4MjA4OF82MTUiOnsiaGFzaCI6ImZiOTRkNGU5In0sInRleHRfMTIxODIzNDRfMTI5Ijp7Imhhc2giOiJlNmNmOTBkOCJ9fSwic3VyZmFjZSI6Ik1hbmFnZVJlY29tbWVuZGF0aW9uc1BhZ2UifQ',
  PersonalizedRecommendationsUserSearch: 'eyJjb250ZW50Ijp7InRleHRfMTIxODE1NzZfODUxIjp7Imhhc2giOiI3N2E4YWEwMyJ9LCJ0ZXh0XzEyMTgxODMyXzQwNiI6eyJoYXNoIjoiNWMzNTdkNTgiLCJsaW5rU3RhcnQiOiJodHRwczovL2hlbHAucm9ibG94LmNvbS9oYy9hcnRpY2xlcy8yMTQxNjk0MTAzNjU2NCIsImxpbmtFbmQiOiIifSwidGV4dF8xMjE4MjYwMF81MzAiOnsiaGFzaCI6Ijc1YjIwZTIyIn0sInRleHRfMTIxODI4NTZfMzkzIjp7Imhhc2giOiI4NjY1MTdlMiJ9fSwic3VyZmFjZSI6Ik1hbmFnZVJlY29tbWVuZGF0aW9uc1BhZ2UifQ',
  PersonalizedRecommendationsAvatarSearch: 'eyJjb250ZW50Ijp7InRleHRfMTIxODE1NzZfNTUwIjp7Imhhc2giOiI3N2E4YWEwMyJ9LCJ0ZXh0XzEyMTgxODMyXzIzNCI6eyJoYXNoIjoiNWMzNTdkNTgiLCJsaW5rU3RhcnQiOiJodHRwczovL2hlbHAucm9ibG94LmNvbS9oYy9hcnRpY2xlcy8yMTQxNjk0MTAzNjU2NCIsImxpbmtFbmQiOiIifSwidGV4dF8xMjE4MzExMl83OTEiOnsiaGFzaCI6ImQ3YmEyMzEwIn0sInRleHRfMTIxODMzNjhfMTQ5Ijp7Imhhc2giOiJkZTA1MjIyMSJ9fSwic3VyZmFjZSI6Ik1hbmFnZVJlY29tbWVuZGF0aW9uc1BhZ2UifQ',
  PersonalizedRecommendationsPeopleYouMayKnow: 'eyJjb250ZW50Ijp7InRleHRfMTIxODE1NzZfNTQzIjp7Imhhc2giOiI3N2E4YWEwMyJ9LCJ0ZXh0XzEyMTgxODMyXzg3NiI6eyJoYXNoIjoiNWMzNTdkNTgiLCJsaW5rU3RhcnQiOiJodHRwczovL2hlbHAucm9ibG94LmNvbS9oYy9hcnRpY2xlcy8yMTQxNjk0MTAzNjU2NCIsImxpbmtFbmQiOiIifSwidGV4dF8xMjE4NDEzNl82NSI6eyJoYXNoIjoiNGE3YzlmMTcifSwidGV4dF8xMjE4NDM5Ml81MTYiOnsiaGFzaCI6ImMyYWFiZTA2In19LCJzdXJmYWNlIjoiTWFuYWdlUmVjb21tZW5kYXRpb25zUGFnZSJ9',
  PersonalizedRecommendationsGameRecommendations: 'eyJjb250ZW50Ijp7InRleHRfMTIxODE1NzZfNzk1Ijp7Imhhc2giOiI3N2E4YWEwMyJ9LCJ0ZXh0XzEyMTgxODMyXzkyNSI6eyJoYXNoIjoiNWMzNTdkNTgiLCJsaW5rU3RhcnQiOiJodHRwczovL2hlbHAucm9ibG94LmNvbS9oYy9hcnRpY2xlcy8yMTQxNjk0MTAzNjU2NCIsImxpbmtFbmQiOiIifSwidGV4dF8xMjE4MzYyNF82MjciOnsiaGFzaCI6ImRiYjUwN2E3In0sInRleHRfMTIxODM4ODBfNTg3Ijp7Imhhc2giOiIxN2VhYWZkZCJ9fSwic3VyZmFjZSI6Ik1hbmFnZVJlY29tbWVuZGF0aW9uc1BhZ2UifQ',
  PersonalizedRecommendationsGameItemRecommendations: 'eyJjb250ZW50Ijp7InRleHRfMTIxODE1NzZfMzIyIjp7Imhhc2giOiI3N2E4YWEwMyJ9LCJ0ZXh0XzEyMTgxODMyXzM5MSI6eyJoYXNoIjoiNWMzNTdkNTgiLCJsaW5rU3RhcnQiOiJodHRwczovL2hlbHAucm9ibG94LmNvbS9oYy9hcnRpY2xlcy8yMTQxNjk0MTAzNjU2NCIsImxpbmtFbmQiOiIifSwidGV4dF8xMjE4NDY0OF80NjciOnsiaGFzaCI6IjU2YjY3ZDlmIn0sInRleHRfMTIxODQ5MDRfMTIzIjp7Imhhc2giOiIyYTAzNzI3YiJ9fSwic3VyZmFjZSI6Ik1hbmFnZVJlY29tbWVuZGF0aW9uc1BhZ2UifQ',
  PersonalizedRecommendationsAvatarRecommendations: 'eyJjb250ZW50Ijp7InRleHRfMTIxODE1NzZfMzgiOnsiaGFzaCI6Ijc3YThhYTAzIn0sInRleHRfMTIxODE4MzJfMjEwIjp7Imhhc2giOiI1YzM1N2Q1OCIsImxpbmtTdGFydCI6Imh0dHBzOi8vaGVscC5yb2Jsb3guY29tL2hjL2FydGljbGVzLzIxNDE2OTQxMDM2NTY0IiwibGlua0VuZCI6IiJ9LCJ0ZXh0XzEyMTg1MTYwXzU0NiI6eyJoYXNoIjoiYWZiMjVkNTUifSwidGV4dF8xMjE4NTQxNl8zNjUiOnsiaGFzaCI6Ijk0YjcxOTM5In19LCJzdXJmYWNlIjoiTWFuYWdlUmVjb21tZW5kYXRpb25zUGFnZSJ9',
  PersonalizedRecommendationsRobuxRecommendations: 'eyJjb250ZW50Ijp7InRleHRfMTIxODE1NzZfNTg1Ijp7Imhhc2giOiI3N2E4YWEwMyJ9LCJ0ZXh0XzEyMTgxODMyXzU0MSI6eyJoYXNoIjoiNWMzNTdkNTgiLCJsaW5rU3RhcnQiOiJodHRwczovL2hlbHAucm9ibG94LmNvbS9oYy9hcnRpY2xlcy8yMTQxNjk0MTAzNjU2NCIsImxpbmtFbmQiOiIifSwidGV4dF8xMjE4MjA4OV82MTkiOnsiaGFzaCI6IjQ3Njg2MTA1In0sInRleHRfMTIxODU2NzJfOTM5Ijp7Imhhc2giOiJiMjUyYjI3YiJ9fSwic3VyZmFjZSI6Ik1hbmFnZVJlY29tbWVuZGF0aW9uc1BhZ2UifQ',
  PersonalizedRecommendationsMoments: 'eyJjb250ZW50Ijp7InRleHRfMTIxODE1NzZfOTg5Ijp7Imhhc2giOiI3N2E4YWEwMyJ9LCJ0ZXh0XzEyMTgxODMyXzcwNiI6eyJoYXNoIjoiNWMzNTdkNTgiLCJsaW5rU3RhcnQiOiJodHRwczovL2hlbHAucm9ibG94LmNvbS9oYy9hcnRpY2xlcy8yMTQxNjk0MTAzNjU2NCIsImxpbmtFbmQiOiIifSwidGV4dF8xMjE4NTkyOF8xNjMiOnsiaGFzaCI6ImViYTA2YjRhIn0sInRleHRfMTIxODYxODRfMTczIjp7Imhhc2giOiIxNjQ2MGI0NiJ9fSwic3VyZmFjZSI6Ik1hbmFnZVJlY29tbWVuZGF0aW9uc1BhZ2UifQ'
});
const PERSONALIZED_RECOMMENDATION_NAMES = Object.freeze(Object.keys(PERSONALIZED_RECOMMENDATION_AUDIT_DATA));
const PERSONALIZED_RECOMMENDATION_CACHE_KEY = 'roimprPersonalizedRecommendationStates';
const PERSONALIZED_RECOMMENDATION_MUTATION_URL =
  'https://apis.roblox.com/account-management-api/graphql/UpdateUserSettingMutation/cJcRNSfGgBH-FaIUmIfwmw';

function parsePersonalizedBoolean(value, depth = 0) {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (['enabled', 'true', 'on'].includes(normalized)) return true;
    if (['disabled', 'false', 'off'].includes(normalized)) return false;
    return null;
  }
  if (!value || typeof value !== 'object' || depth >= 4) return null;
  const candidates = [
    value.enabled, value.isEnabled, value.optionValue,
    value.option?.optionValue, value.option,
    value.value?.optionValue, value.value?.option?.optionValue, value.value,
    value.currentValue?.optionValue, value.currentValue?.option?.optionValue, value.currentValue,
    value.setting?.enabled, value.setting?.currentValue, value.setting?.value
  ];
  for (const candidate of candidates) {
    const parsed = parsePersonalizedBoolean(candidate, depth + 1);
    if (parsed !== null) return parsed;
  }
  return null;
}

function decodePersonalizedSettingId(value) {
  if (typeof value !== 'string' || value.length > 512) return '';
  try { return atob(value); } catch { return ''; }
}

function extractPersonalizedSettingStates(payload) {
  const found = {};
  const visited = new Set();
  const visit = (node, hint = '') => {
    if (!node || typeof node !== 'object' || visited.has(node)) return;
    visited.add(node);
    if (Array.isArray(node)) {
      for (const child of node) visit(child, hint);
      return;
    }
    const names = [node.name, node.settingName, node.key, hint, decodePersonalizedSettingId(node.id)];
    const settingName = PERSONALIZED_RECOMMENDATION_NAMES.find((name) =>
      names.some((candidate) => typeof candidate === 'string' && candidate.includes(name))
    );
    if (settingName) {
      const candidates = [
        node.enabled, node.isEnabled, node.currentValue, node.value,
        node.value?.option, node.value?.option?.value,
        node.currentValue?.option, node.currentValue?.option?.value,
        node.setting?.enabled, node.setting?.currentValue
      ];
      for (const candidate of candidates) {
        const parsed = parsePersonalizedBoolean(candidate);
        if (parsed !== null) { found[settingName] = parsed; break; }
      }
    }
    for (const [key, child] of Object.entries(node)) {
      const keyName = PERSONALIZED_RECOMMENDATION_NAMES.find((name) => key === name);
      if (keyName) {
        const direct = parsePersonalizedBoolean(child);
        if (direct !== null) found[keyName] = direct;
        else visit(child, keyName);
      } else {
        visit(child, '');
      }
    }
  };
  visit(payload);
  return found;
}

function summarizePersonalizedStates(states) {
  const values = PERSONALIZED_RECOMMENDATION_NAMES.map((name) =>
    typeof states?.[name] === 'boolean' ? states[name] : null
  );
  return {
    enabled: values.some((value) => value === true),
    states: Object.fromEntries(PERSONALIZED_RECOMMENDATION_NAMES.map((name, index) => [name, values[index]]))
  };
}

async function savePersonalizedRecommendationStates(userId, states) {
  await chrome.storage.local.set({
    [PERSONALIZED_RECOMMENDATION_CACHE_KEY]: { userId, states, updatedAt: Date.now() }
  });
}

async function loadPersonalizedRecommendationStates(userId) {
  const stored = await chrome.storage.local.get(PERSONALIZED_RECOMMENDATION_CACHE_KEY);
  const record = stored[PERSONALIZED_RECOMMENDATION_CACHE_KEY];
  const cacheFresh = record?.userId === userId &&
    Number.isFinite(record.updatedAt) &&
    Date.now() - record.updatedAt < 10 * 60 * 1000;
  const cached = cacheFresh && record.states && typeof record.states === 'object' ? record.states : {};
  const states = {};
  for (const name of PERSONALIZED_RECOMMENDATION_NAMES) {
    states[name] = typeof cached[name] === 'boolean' ? cached[name] : null;
  }

  const [valuesResult, optionsResult] = await Promise.all([
    fetchUserPrivacyValues(),
    fetchUserPrivacySettings()
  ]);
  let hasRemoteValues = false;
  for (const result of [valuesResult, optionsResult]) {
    if (!result?.ok) continue;
    const remote = extractPersonalizedSettingStates(result.payload);
    for (const name of PERSONALIZED_RECOMMENDATION_NAMES) {
      if (typeof remote[name] === 'boolean') {
        states[name] = remote[name];
        hasRemoteValues = true;
      }
    }
  }
  if (hasRemoteValues) await savePersonalizedRecommendationStates(userId, states);
  return summarizePersonalizedStates(states);
}

async function fetchPersonalizedContentSettings() {
  const account = await fetchAuthenticatedTransactionUser();
  if (!account.ok) {
    return { ok: false, status: account.status, message: account.message || 'Sign in to Roblox to manage personalized content.' };
  }
  try {
    return { ok: true, status: 200, payload: await loadPersonalizedRecommendationStates(account.userId) };
  } catch {
    return { ok: false, status: 0, message: 'Could not load personalized content settings.' };
  }
}

async function updatePersonalizedContentSettings(enabled) {
  if (typeof enabled !== 'boolean') {
    return { ok: false, status: 400, message: 'Invalid personalized content setting.' };
  }
  const account = await fetchAuthenticatedTransactionUser();
  if (!account.ok) {
    return { ok: false, status: account.status, message: account.message || 'Sign in to Roblox to manage personalized content.' };
  }

  let state;
  try {
    state = await loadPersonalizedRecommendationStates(account.userId);
  } catch {
    state = {
      states: Object.fromEntries(PERSONALIZED_RECOMMENDATION_NAMES.map((name) => [name, null]))
    };
  }
  const states = { ...state.states };
  const option = enabled ? 'Enabled' : 'Disabled';
  let requestCount = 0;

  for (const name of PERSONALIZED_RECOMMENDATION_NAMES) {
    if (requestCount > 0) await new Promise((resolve) => setTimeout(resolve, 250));
    const requestBody = {
      variables: {
        userId: account.userId,
        input: {
          name,
          value: { option },
          auditData: PERSONALIZED_RECOMMENDATION_AUDIT_DATA[name]
        }
      }
    };
    const headers = { Accept: 'application/json', 'Content-Type': 'application/json;charset=UTF-8' };
    let response;
    let payload;
    try {
      response = await fetch(PERSONALIZED_RECOMMENDATION_MUTATION_URL, {
        method: 'POST', credentials: 'include', cache: 'no-store', headers,
        body: JSON.stringify(requestBody)
      });
      if (response.status === 403) {
        const csrfToken = response.headers.get('x-csrf-token');
        if (csrfToken) {
          response = await fetch(PERSONALIZED_RECOMMENDATION_MUTATION_URL, {
            method: 'POST', credentials: 'include', cache: 'no-store',
            headers: { ...headers, 'x-csrf-token': csrfToken },
            body: JSON.stringify(requestBody)
          });
        }
      }
      payload = await response.json().catch(() => null);
    } catch {
      await savePersonalizedRecommendationStates(account.userId, states).catch(() => {});
      return {
        ok: false, status: 0, message: 'Could not update ' + name + '.',
        payload: summarizePersonalizedStates(states)
      };
    }

    const updated = payload?.data?.updateUserSetting?.settings?.[0];
    const errors = Array.isArray(payload?.errors) ? payload.errors : [];
    if (!response.ok || errors.length || typeof updated?.enabled !== 'boolean' || updated.enabled !== enabled) {
      await savePersonalizedRecommendationStates(account.userId, states).catch(() => {});
      return {
        ok: false, status: response.status,
        message: errors[0]?.message || 'Roblox rejected ' + name + '.',
        payload: summarizePersonalizedStates(states)
      };
    }
    states[name] = enabled;
    await savePersonalizedRecommendationStates(account.userId, states);
    requestCount += 1;
  }

  return { ok: true, status: 200, payload: summarizePersonalizedStates(states) };
}

const MESSAGE_OPERATIONS = new Map([
  ['ROIMPR_OUTFITS_PAGE', (message) => fetchOutfitPage(message)],
  ['ROIMPR_OUTFITS_THUMBNAILS', (message) => fetchOutfitThumbnails(message)],
  ['ROIMPR_OUTFITS_DETAILS', (message) => fetchOutfitDetails(message)],
  ['ROIMPR_OUTFITS_DETAILS_ENRICH', (message) => fetchOutfitDetailsEnrichment(message)],
  ['ROIMPR_OUTFITS_BUNDLES_ENRICH', (message) => fetchOutfitDetailsBundleEnrichment(message)],
  ['ROIMPR_PRIVACY_GET', () => fetchUserPrivacySettings()],
  ['ROIMPR_PRIVACY_EXTENDED_GET', () => fetchUserPrivacyExtendedSettings()],
  ['ROIMPR_PRIVACY_SET', (message) => postUserPrivacySettings(message.values)],
  ['ROIMPR_PRIVACY_VALUES', () => fetchUserPrivacyValues()],
  ['ROIMPR_PERSONALIZED_CONTENT_GET', () => fetchPersonalizedContentSettings()],
  ['ROIMPR_PERSONALIZED_CONTENT_SET', (message) => updatePersonalizedContentSettings(message.enabled)],
  ['ROIMPR_VOICE_STATUS_GET', (message) => fetchVoiceChatStatus(message.force === true)],
  ['ROIMPR_TRANSACTION_PAGE', (message) => fetchTransactionPage(message)],
  ['ROIMPR_TRANSACTION_USER', () => fetchAuthenticatedTransactionUser()],
  ['ROIMPR_PENDING_ROBUX_GET', () => fetchPendingRobux()],
  ['ROIMPR_GAME_SERVERS', (message) => fetchGameServers(message)],
  ['ROIMPR_GAME_SERVER_FRIEND_NAMES', (message) => fetchGameServerFriendNames(message)],
  ['ROIMPR_BADGES_PAGE', (message) => fetchBadgesPage(message)],
  ['ROIMPR_BADGE_ICONS', (message) => fetchBadgeIcons(message)],
  ['ROIMPR_FRIEND_REQUEST_COUNT', () => fetchFriendRequestCount()],
  ['ROIMPR_FAVORITE_PLACES_PAGE', (message) => fetchFavoritePlacesPage(message)],
  ['ROIMPR_FAVORITE_PLACE_ICONS', (message) => fetchFavoritePlaceIcons(message)],
  ['ROIMPR_ITEM_DEPENDENCIES', (message) => fetchCatalogItemDependencies(message)],
  ['ROIMPR_MUTUAL_FRIENDS', (message) => fetchMutualFriends(message)],
  ['ROIMPR_ASSET_NAMES', (message) => fetchCatalogAssetNames(message)],
  ['ROIMPR_ASSET_BUNDLES', (message) => fetchCatalogAssetBundles(message)],
  ['ROIMPR_USER_LOOKUP', (message) => fetchUserByUsername(message)],
  ['ROIMPR_DELETED_USER_LOOKUP', (message) => fetchUserByUsername(message)],
  ['ROIMPR_USER_STATUS', (message) => fetchUserBanStatus(message)],
  ['ROIMPR_USER_THUMBNAIL', (message, sender) => fetchUserThumbnail(message, sender)]
]);
const USER_LOOKUP_MESSAGE_TYPES = new Set([
  'ROIMPR_USER_LOOKUP',
  'ROIMPR_DELETED_USER_LOOKUP',
  'ROIMPR_USER_STATUS',
  'ROIMPR_USER_THUMBNAIL'
]);

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if ([
    'ROIMPR_THUMBNAIL_KEY_STATUS',
    'ROIMPR_THUMBNAIL_KEY_SAVE',
    'ROIMPR_THUMBNAIL_KEY_CLEAR',
    'ROIMPR_THUMBNAIL_KEY_TEST'
  ].includes(message?.type)) {
    if (!isTrustedThumbnailKeyPopup(sender)) {
      sendResponse({ ok: false, message: 'This action is only available from the RoImproved popup.' });
      return false;
    }
    handleThumbnailKeyMessage(message)
      .then(sendResponse)
      .catch((error) => sendResponse({ ok: false, message: error?.message || 'API key operation failed.' }));
    return true;
  }
  if (message?.type === 'ROIMPR_SYNC_CONTENT_SCRIPTS') {
    if (sender.id !== chrome.runtime.id) {
      sendResponse({ ok: false, status: 403 });
      return false;
    }
    syncContentScriptRegistrations()
      .then(() => sendResponse({ ok: true }))
      .catch(() => sendResponse({ ok: false, status: 0 }));
    return true;
  }
  if (message?.type === 'ROIMPR_SYNC_PRIVACY_FEATURES') {
    if (!isTrustedThumbnailKeyPopup(sender)) {
      sendResponse({ ok: false, message: 'This action is only available from the RoImproved popup.' });
      return false;
    }
    Promise.all([syncContentScriptRegistrations(), syncPrivacyScriptReplacements()])
      .then(async ([, privacyState]) => {
        const stored = await chrome.storage.local.get([
          'privacyScriptReplacementsEnabled', 'privacyCleanTelemetryEnabled', 'removeExperimentsEnabled'
        ]);
        const shouldHaveCleaner = stored.privacyScriptReplacementsEnabled !== false &&
          stored.privacyCleanTelemetryEnabled === true;
        const registered = await chrome.scripting.getRegisteredContentScripts();
        const cleanerActive = registered.some(script => script.id === 'roimpr-privacy-network-cleaner');
        if (cleanerActive !== shouldHaveCleaner) throw new Error('Privacy request cleaner registration did not match settings.');
        return {
          ok: true,
          privacyEnabled: privacyState.privacyEnabled,
          experimentsEnabled: privacyState.experimentsEnabled,
          dynamicRuleCount: privacyState.dynamicRuleCount,
          networkCleanerActive: cleanerActive
        };
      })
      .then(sendResponse)
      .catch(error => sendResponse({
        ok: false,
        message: error?.message || 'Could not apply privacy settings.'
      }));
    return true;
  }
  if (message?.type === 'ROIMPR_DELETED_PROFILE_API') {
    if (sender.id !== chrome.runtime.id) { sendResponse({ ok:false,status:403,payload:null }); return false; }
    fetchDeletedProfileApi(message).then(sendResponse).catch(() => sendResponse({ok:false,status:0,payload:null}));
    return true;
  }
  if (message?.type === 'ROIMPR_NAV_FEATURES') {
    if (!isRobloxContentSender(sender)) {
      sendResponse({ ok: false, status: 403, message: 'Request is not from a Roblox page.' });
      return false;
    }
    chrome.storage.local.get({ privacyControlsEnabled: false, voiceChatStatusEnabled: false, chatSettingsEnabled: false, adsPreferencesEnabled: false })
      .then((settings) => {
        const files = [];
        if (settings.privacyControlsEnabled || settings.chatSettingsEnabled || settings.adsPreferencesEnabled) files.push('nav-controls.js');
        if (settings.voiceChatStatusEnabled) files.push('voice-chat-status.js');
        const target = { tabId: sender.tab.id, frameIds: [0] };
        const installVoiceObserver = settings.voiceChatStatusEnabled
          ? chrome.scripting.executeScript({
              target, files: ['voice-chat-watch-main.js'], world: 'MAIN'
            })
          : Promise.resolve();
        return installVoiceObserver.then(() => {
          if (!files.length) return { ok: true, skipped: true };
          return chrome.scripting.executeScript({
            target, files, world: 'ISOLATED'
          }).then(() => ({ ok: true }));
        });
      })
      .then(sendResponse)
      .catch(() => sendResponse({ ok: false, status: 0, message: 'Could not initialize navigation controls.' }));
    return true;
  }
  if (message?.type === 'ROIMPR_ROUTE_FEATURES') {
    if (!isRobloxContentSender(sender) || typeof message.href !== 'string' || message.href.length > 4096) {
      sendResponse({ ok: false, status: 403, message: 'Request is not from a Roblox page.' });
      return false;
    }
    injectRouteFeatures(sender, message.href)
      .then(() => sendResponse({ ok: true }))
      .catch(() => sendResponse({ ok: false, status: 0, message: 'Could not initialize this page feature.' }));
    return true;
  }

  const operation = MESSAGE_OPERATIONS.get(message?.type);
  if (!operation) return false;
  const isCatalogDependencyRequest = message?.type === 'ROIMPR_ITEM_DEPENDENCIES';
  const debugRequestId = typeof message?.debugRequestId === 'string' ? message.debugRequestId : '';
  if (isCatalogDependencyRequest) {
    let senderPage = '';
    try {
      const senderUrl = new URL(sender?.url || sender?.tab?.url || '');
      senderPage = senderUrl.origin + senderUrl.pathname;
    } catch {}
    catalogDependenciesDebug('message-received', {
      requestId: debugRequestId || '(missing)',
      assetId: message?.assetId,
      pageTokenPresent: typeof message?.pageToken === 'string' && message.pageToken.length > 0,
      senderPage,
      senderTabId: sender?.tab?.id ?? null,
      senderIsRoblox: isRobloxContentSender(sender)
    });
  }
  const isProfileThumbnailRequest = message.type === 'ROIMPR_USER_THUMBNAIL' && isDeletedProfileExtensionSender(sender);
  if (!isRobloxContentSender(sender) && !isProfileThumbnailRequest) {
    if (isCatalogDependencyRequest) {
      catalogDependenciesDebug('message-rejected-sender', { requestId: debugRequestId || '(missing)' });
    }
    sendResponse({ ok: false, status: 403, message: 'Request is not from a supported Roblox or RoImproved profile page.' });
    return false;
  }

  if (message?.type === 'ROIMPR_MUTUAL_FRIENDS' && !isMutualFriendsPageSender(sender, message.userId)) {
    sendResponse({ ok: false, status: 403, message: 'Mutual friends requests must come from the matching Roblox friends page.' });
    return false;
  }

  const runOperation = () => {
    if (!isCatalogDependencyRequest) return operation(message, sender);
    catalogDependenciesDebug('operation-start', { requestId: debugRequestId || '(missing)' });
    return Promise.resolve().then(() => operation(message, sender)).then((result) => {
      catalogDependenciesDebug('operation-finished', {
        requestId: debugRequestId || '(missing)',
        ok: result?.ok === true,
        status: result?.status ?? null,
        resultCount: Array.isArray(result?.results) ? result.results.length : null,
        resultKeys: result && typeof result === 'object' ? Object.keys(result) : [],
        hasMore: result?.hasMore === true
      });
      return result;
    }, (error) => {
      catalogDependenciesDebug('operation-threw', {
        requestId: debugRequestId || '(missing)',
        errorName: error?.name || 'Error',
        errorMessage: error?.message || String(error)
      });
      throw error;
    });
  };
  if (USER_LOOKUP_MESSAGE_TYPES.has(message.type)) {
    chrome.storage.local.get({ deletedUserSearchEnabled: true }).then((settings) => {
      if (!settings.deletedUserSearchEnabled && message.type !== 'ROIMPR_USER_THUMBNAIL') {
        sendResponse({ ok: false, status: 403, message: 'User search is disabled.' });
        return;
      }
      runOperation().then(sendResponse).catch((error) =>
        sendResponse({ ok: false, status: 0, message: error?.message || 'Roblox API request failed.', retryAfterMs: 0 })
      );
    }).catch(() => sendResponse({ ok: false, status: 0, message: 'Could not read extension settings.' }));
    return true;
  }

  runOperation()
  .then(sendResponse)
  .catch((error) => {
    console.error(
      '[RoImproved] Operation failed:',
      message?.type,
      error
    );

    sendResponse({
      ok: false,
      status: 0,
      message: error?.message || 'Roblox API request failed.',
      retryAfterMs: 0
    });
  });

  return true;
});
