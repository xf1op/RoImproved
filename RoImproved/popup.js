'use strict';

const versionLabel = document.getElementById('extensionVersion');
if (versionLabel) versionLabel.textContent = chrome.runtime.getManifest().version;

const DEFAULTS = Object.freeze({
  cleanHomePage: false,
  privacyScriptReplacementsEnabled: true,
  removeExperimentsEnabled: true,
  privacyCleanTelemetryEnabled: true,
  blockBotCheckEnabled: true,
  catalogDependenciesEnabled: true,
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
  sidebarButtonHome: false,
  sidebarButtonProfile: false,
  sidebarButtonRobloxPlus: false,
  sidebarButtonMessages: false,
  sidebarButtonFriends: false,
  sidebarButtonAvatar: false,
  sidebarButtonInventory: false,
  sidebarButtonTrade: false,
  sidebarButtonCommunities: false,
  sidebarButtonNewsroom: false,
  sidebarButtonOfficialStore: false,
  sidebarButtonGiftCards: false
});

const INPUT_KEYS = Object.keys(DEFAULTS).filter((key) => key !== 'sidebarCollapsed');
const pendingWrites = new Map();
const saveStatus = document.getElementById('saveStatus');
const resetButton = document.getElementById('resetSettings');
const sidebarButtonList = document.getElementById('sidebarButtonList');

function setStatus(message) {
  if (saveStatus) saveStatus.textContent = message;
}

function updateSidebarOptions() {
  const input = document.getElementById('sidebarButtonsEnabled');
  if (sidebarButtonList && input) sidebarButtonList.disabled = !input.checked || input.disabled;
}

function setInputsDisabled(disabled) {
  for (const key of INPUT_KEYS) {
    const input = document.getElementById(key);
    if (input) input.disabled = disabled;
  }
  updateSidebarOptions();
}

function updateInputs(settings) {
  for (const key of INPUT_KEYS) {
    const input = document.getElementById(key);
    if (input?.type === 'checkbox') input.checked = settings[key] === true;
  }
  updateSidebarOptions();
}

async function loadSettings() {
  const stored = await chrome.storage.local.get(INPUT_KEYS);
  const settings = { ...DEFAULTS };
  for (const key of INPUT_KEYS) {
    if (typeof stored[key] === 'boolean') settings[key] = stored[key];
  }
  updateInputs(settings);
  return settings;
}

async function saveSetting(key, value) {
  if (!Object.hasOwn(DEFAULTS, key) || typeof value !== 'boolean') return;
  setStatus('Saving...');

  const previous = pendingWrites.get(key) || Promise.resolve();
  const write = previous.catch(() => {}).then(() =>
    chrome.storage.local.set({ [key]: value })
  );
  pendingWrites.set(key, write);

  try {
    await write;
    if (key.startsWith('sidebar')) {
      const result = await chrome.runtime.sendMessage({ type: 'ROIMPR_SYNC_CONTENT_SCRIPTS' });
      if (!result?.ok) throw new Error(result?.message || 'Could not synchronize sidebar scripts.');
    }
    if ([
      'privacyScriptReplacementsEnabled', 'removeExperimentsEnabled', 'privacyCleanTelemetryEnabled', 'blockBotCheckEnabled'
    ].includes(key)) {
      const result = await chrome.runtime.sendMessage({ type: 'ROIMPR_SYNC_PRIVACY_FEATURES' });
      if (!result?.ok) throw new Error(result?.message || 'Could not apply privacy settings.');
    }
    if (pendingWrites.get(key) === write) {
      pendingWrites.delete(key);
      const privacyKey = [
        'privacyScriptReplacementsEnabled', 'removeExperimentsEnabled', 'privacyCleanTelemetryEnabled', 'blockBotCheckEnabled'
      ].includes(key);
      setStatus(privacyKey
        ? 'Saved. Privacy rules applied; reload open Roblox tabs.'
        : 'Saved. Reload open Roblox tabs to fully apply.');
    }
  } catch {
    if (pendingWrites.get(key) === write) {
      pendingWrites.delete(key);
      setStatus('Could not apply this setting.');
      await loadSettings().catch(() => {});
    }
  }
}
async function resetSettings() {
  if (!resetButton || resetButton.disabled) return;
  resetButton.disabled = true;
  setInputsDisabled(true);
  setStatus('Restoring defaults...');

  try {
    await Promise.allSettled([...pendingWrites.values()]);
    await chrome.storage.local.set(DEFAULTS);
    const sync = await chrome.runtime.sendMessage({ type: 'ROIMPR_SYNC_PRIVACY_FEATURES' });
    if (!sync?.ok) throw new Error(sync?.message || 'Could not apply default settings.');
    updateInputs(DEFAULTS);
    setStatus('Defaults restored. Reload open Roblox tabs to fully apply.');
  } catch {
    setStatus('Could not reset settings.');
  } finally {
    setInputsDisabled(false);
    resetButton.disabled = false;
  }
}

for (const key of INPUT_KEYS) {
  const input = document.getElementById(key);
  if (!input || input.type !== 'checkbox') continue;
  input.addEventListener('change', () => {
    if (key === 'sidebarButtonsEnabled') updateSidebarOptions();
    saveSetting(key, input.checked);
  });
}

resetButton?.addEventListener('click', resetSettings);

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  for (const key of INPUT_KEYS) {
    if (!Object.hasOwn(changes, key)) continue;
    const input = document.getElementById(key);
    const value = changes[key].newValue;
    if (input && typeof value === 'boolean') input.checked = value;
  }
  updateSidebarOptions();
});

setInputsDisabled(true);
loadSettings()
  .then(async () => {
    try {
      const result = await chrome.runtime.sendMessage({ type: 'ROIMPR_SYNC_PRIVACY_FEATURES' });
      setInputsDisabled(false);
      if (!result?.ok) throw new Error(result?.message || 'Privacy rules could not be applied.');
      setStatus('Privacy rules verified. Reload open Roblox tabs after changes.');
    } catch (error) {
      setInputsDisabled(false);
      setStatus(error?.message || 'Privacy rules could not be applied.');
    }
  })
  .catch(() => {
    setInputsDisabled(false);
    setStatus('Could not load settings.');
  });

const thumbnailApiKeyInput = document.getElementById('openCloudThumbnailApiKey');
const rememberThumbnailApiKeyInput = document.getElementById('rememberThumbnailApiKey');
const thumbnailTestUserIdInput = document.getElementById('thumbnailTestUserId');
const saveThumbnailApiKeyButton = document.getElementById('saveThumbnailApiKey');
const clearThumbnailApiKeyButton = document.getElementById('clearThumbnailApiKey');
const testThumbnailApiKeyButton = document.getElementById('testThumbnailApiKey');
const thumbnailKeyStatus = document.getElementById('thumbnailKeyStatus');
const thumbnailTestPreview = document.getElementById('thumbnailTestPreview');
const thumbnailTestImage = document.getElementById('thumbnailTestImage');
const thumbnailTestLabel = document.getElementById('thumbnailTestLabel');

function setThumbnailKeyStatus(message, isSaved = false) {
  if (!thumbnailKeyStatus) return;
  thumbnailKeyStatus.textContent = message;
  thumbnailKeyStatus.dataset.saved = String(isSaved);
}

function clearThumbnailPreview() {
  if (thumbnailTestPreview) thumbnailTestPreview.hidden = true;
  if (thumbnailTestImage) thumbnailTestImage.removeAttribute('src');
  if (thumbnailTestLabel) thumbnailTestLabel.textContent = '';
}

async function refreshThumbnailKeyStatus() {
  try {
    const status = await chrome.runtime.sendMessage({ type: 'ROIMPR_THUMBNAIL_KEY_STATUS' });
    if (!status?.ok) throw new Error(status?.message || 'Could not read the saved API key status.');
    if (rememberThumbnailApiKeyInput) rememberThumbnailApiKeyInput.checked = status.remembered === true;
    setThumbnailKeyStatus(status.remembered
      ? 'API key is encrypted and saved on this device.'
      : status.sessionOnly
        ? 'API key is saved for this browser session only.'
        : 'No API key configured. Public headshots remain enabled; Open Cloud fallback is disabled.',
      status.configured === true);
  } catch {
    setThumbnailKeyStatus('Could not read the saved API key status.');
  }
}

async function runThumbnailTest() {
  const userId = String(thumbnailTestUserIdInput?.value || '').trim();
  if (!/^\d{1,20}$/.test(userId)) {
    setThumbnailKeyStatus('Enter the numeric ID of the banned/deleted user you want to test.');
    clearThumbnailPreview();
    return;
  }
  if (testThumbnailApiKeyButton) {
    testThumbnailApiKeyButton.disabled = true;
    testThumbnailApiKeyButton.textContent = 'Testing…';
  }
  setThumbnailKeyStatus(`Testing Open Cloud thumbnail generation for user ${userId}…`);
  clearThumbnailPreview();
  try {
    const result = await chrome.runtime.sendMessage({ type: 'ROIMPR_THUMBNAIL_KEY_TEST', userId });
    if (result?.ok && result.imageUrl) {
      if (thumbnailTestImage) thumbnailTestImage.src = result.imageUrl;
      if (thumbnailTestPreview) thumbnailTestPreview.hidden = false;
      if (thumbnailTestLabel) thumbnailTestLabel.textContent = `Generated for ${userId} (${result.source || 'Open Cloud'}).`;
      setThumbnailKeyStatus(result.message || 'Generated thumbnail received.', true);
    } else {
      setThumbnailKeyStatus(result?.message || 'Generation failed. Check the key permissions and Roblox response.');
    }
  } catch {
    setThumbnailKeyStatus('Could not contact the extension background service. Reload RoImproved and retry.');
  } finally {
    if (testThumbnailApiKeyButton) {
      testThumbnailApiKeyButton.disabled = false;
      testThumbnailApiKeyButton.textContent = 'Test Open Cloud key';
    }
  }
}

saveThumbnailApiKeyButton?.addEventListener('click', async () => {
  const key = String(thumbnailApiKeyInput?.value || '').trim();
  if (key.length < 20 || key.length > 2048) {
    setThumbnailKeyStatus('Enter a valid-looking Open Cloud API key (20–2048 characters).');
    return;
  }
  if (saveThumbnailApiKeyButton) saveThumbnailApiKeyButton.disabled = true;
  try {
    const result = await chrome.runtime.sendMessage({
      type: 'ROIMPR_THUMBNAIL_KEY_SAVE',
      key,
      remember: rememberThumbnailApiKeyInput?.checked === true
    });
    if (!result?.ok) {
      setThumbnailKeyStatus(result?.message || 'Could not save the API key.');
      return;
    }
    if (thumbnailApiKeyInput) thumbnailApiKeyInput.value = '';
    setThumbnailKeyStatus(result.message, true);
    await refreshThumbnailKeyStatus();
  } catch {
    setThumbnailKeyStatus('Could not save the API key.');
  } finally {
    if (saveThumbnailApiKeyButton) saveThumbnailApiKeyButton.disabled = false;
  }
});

clearThumbnailApiKeyButton?.addEventListener('click', async () => {
  if (clearThumbnailApiKeyButton) clearThumbnailApiKeyButton.disabled = true;
  try {
    const result = await chrome.runtime.sendMessage({ type: 'ROIMPR_THUMBNAIL_KEY_CLEAR' });
    if (!result?.ok) throw new Error(result?.message || 'Could not clear the API key.');
    if (thumbnailApiKeyInput) thumbnailApiKeyInput.value = '';
    if (rememberThumbnailApiKeyInput) rememberThumbnailApiKeyInput.checked = false;
    clearThumbnailPreview();
    setThumbnailKeyStatus('API key cleared. Public thumbnail fallbacks remain enabled.');
  } catch {
    setThumbnailKeyStatus('Could not clear the saved API key.');
  } finally {
    if (clearThumbnailApiKeyButton) clearThumbnailApiKeyButton.disabled = false;
  }
});

testThumbnailApiKeyButton?.addEventListener('click', runThumbnailTest);
refreshThumbnailKeyStatus();


const PENDING_ROBUX_GROUP_IDS_KEY = 'roimprPendingRobuxGroupIds';
const pendingRobuxGroupList = document.getElementById('pendingRobuxGroupList');
const addPendingRobuxGroupButton = document.getElementById('addPendingRobuxGroup');
let pendingRobuxGroupDraft = [];
let pendingRobuxGroupWrite = Promise.resolve();

function renderPendingRobuxGroupInputs() {
  if (!pendingRobuxGroupList) return;
  pendingRobuxGroupList.replaceChildren();

  pendingRobuxGroupDraft.forEach((value, index) => {
    const row = document.createElement('div');
    row.className = 'pending-robux-group-row';

    const input = document.createElement('input');
    input.type = 'text';
    input.inputMode = 'numeric';
    input.maxLength = 20;
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.placeholder = 'Group ID';
    input.setAttribute('aria-label', 'Roblox group ID');
    input.value = value;
    input.addEventListener('change', () => {
      pendingRobuxGroupDraft[index] = input.value.trim();
      savePendingRobuxGroupIds();
    });
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') input.blur();
    });

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = '×';
    remove.setAttribute('aria-label', 'Remove group ID');
    remove.addEventListener('click', () => {
      pendingRobuxGroupDraft.splice(index, 1);
      renderPendingRobuxGroupInputs();
      savePendingRobuxGroupIds();
    });

    row.append(input, remove);
    pendingRobuxGroupList.append(row);
  });
}

function savePendingRobuxGroupIds() {
  const ids = [];
  for (const rawValue of pendingRobuxGroupDraft) {
    const value = String(rawValue || '').trim();
    if (!value) continue;
    if (!/^\d{1,20}$/.test(value)) {
      setStatus('Group IDs must contain numbers only.');
      return;
    }
    if (!ids.includes(value)) ids.push(value);
  }

  if (ids.length > 20) {
    setStatus('Maximum 20 group IDs.');
    return;
  }

  pendingRobuxGroupWrite = pendingRobuxGroupWrite.catch(() => {}).then(() =>
    chrome.storage.local.set({ [PENDING_ROBUX_GROUP_IDS_KEY]: ids })
  );
  pendingRobuxGroupWrite.then(() => {
    setStatus('Group IDs saved. Refresh open Roblox tabs to update the total.');
  }).catch(() => {
    setStatus('Could not save group IDs.');
  });
}

async function loadPendingRobuxGroupIds() {
  try {
    const stored = await chrome.storage.local.get(PENDING_ROBUX_GROUP_IDS_KEY);
    const values = stored[PENDING_ROBUX_GROUP_IDS_KEY];
    pendingRobuxGroupDraft = Array.isArray(values)
      ? [...new Set(values.map((value) => String(value || '').trim())
          .filter((value) => /^\d{1,20}$/.test(value)))]
          .slice(0, 20)
      : [];
    renderPendingRobuxGroupInputs();
  } catch {
    setStatus('Could not load saved group IDs.');
  }
}

addPendingRobuxGroupButton?.addEventListener('click', () => {
  if (pendingRobuxGroupDraft.length >= 20) {
    setStatus('Maximum 20 group IDs.');
    return;
  }
  pendingRobuxGroupDraft.push('');
  renderPendingRobuxGroupInputs();
  pendingRobuxGroupList?.lastElementChild?.querySelector('input')?.focus();
});

loadPendingRobuxGroupIds();
