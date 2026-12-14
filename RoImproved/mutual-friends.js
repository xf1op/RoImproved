'use strict';

(() => {
  const GUARD = '__RoImprMutualFriends';
  const MUTUAL_TAB_ID = 'mutual';
  const MUTUAL_PANE_ID = 'RoImpr-mutual-friends-pane';
  const REQUEST_TYPE = 'ROIMPR_MUTUAL_FRIENDS';
  const STYLE_ID = 'RoImpr-mutual-friends-style';

  if (window[GUARD]) return;
  Object.defineProperty(window, GUARD, { value: true });

  let targetUserId = '';
  let requestToken = 0;
  let loadState = 'idle';
  let mutualUsers = [];
  let scheduled = false;
  let pageObserver = null;
  let mutualPane = null;
  const hiddenNativePanes = new Map();

  function currentProfileUserId() {
    const path = location.pathname.replace(/^\/[a-z]{2}(?:-[a-z]{2})?\//i, '/');
    const match = path.match(/^\/users\/(\d{1,20})\/friends\/?$/i);
    if (!match || !Number.isSafeInteger(Number(match[1])) || Number(match[1]) <= 0) return '';
    return match[1];
  }

  function isMutualRoute() {
    return location.hash.replace(/^#/, '').toLowerCase() === '!/mutual';
  }

  function isSafeThumbnail(value) {
    if (typeof value !== 'string' || value.length > 4096) return false;
    try {
      const url = new URL(value);
      return url.protocol === 'https:' &&
        (url.hostname === 'rbxcdn.com' || url.hostname.endsWith('.rbxcdn.com'));
    } catch {
      return false;
    }
  }

  function installStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent =
      'ul.nav.nav-tabs.RoImpr-mutual-tabs[role="tablist"]{display:flex!important;flex-wrap:nowrap;width:100%;}' +
      'ul.nav.nav-tabs.RoImpr-mutual-tabs[role="tablist"]>li.rbx-tab{display:block;float:none!important;flex:1 1 0;min-width:0;width:0!important;margin:0;text-align:center;}' +
      'ul.nav.nav-tabs.RoImpr-mutual-tabs[role="tablist"]>li.rbx-tab>a.rbx-tab-heading{display:flex;align-items:center;justify-content:center;box-sizing:border-box;width:100%;min-width:0;white-space:nowrap;}' +
      'ul.nav.nav-tabs.RoImpr-mutual-tabs[role="tablist"]>li.rbx-tab .text-lead{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}';
    (document.head || document.documentElement).appendChild(style);
  }

  function findTabList() {
    const tabs = document.querySelector('ul.nav.nav-tabs[role="tablist"]');
    if (tabs) {
      tabs.classList.add('RoImpr-mutual-tabs');
      installStyles();
    }
    return tabs;
  }

  function ensureMutualTab() {
    const tabs = findTabList();
    if (!tabs) return null;

    let tab = tabs.querySelector('#' + MUTUAL_TAB_ID);
    if (tab) return tab;

    const followers = tabs.querySelector('#followers');
    if (!followers) return null;

    tab = document.createElement('li');
    tab.id = MUTUAL_TAB_ID;
    tab.className = 'subtract-item rbx-tab';
    tab.setAttribute('role', 'tab');

    const link = document.createElement('a');
    link.className = 'rbx-tab-heading';
    link.href = '#!/mutual';
    link.setAttribute('aria-controls', MUTUAL_PANE_ID);
    link.setAttribute('aria-selected', 'false');

    const label = document.createElement('span');
    label.className = 'text-lead';
    label.textContent = 'Mutual';

    const subtitle = document.createElement('span');
    subtitle.className = 'rbx-tab-subtitle';

    link.append(label, subtitle);
    tab.appendChild(link);
    followers.insertAdjacentElement('afterend', tab);
    return tab;
  }

  function createNativeCard(user) {
    const userId = String(user.id || '');
    if (!/^\d{1,20}$/.test(userId) || !Number.isSafeInteger(Number(userId))) return null;

    const profileUrl = '/users/' + encodeURIComponent(userId) + '/profile';
    const username = typeof user.name === 'string' && user.name.trim()
      ? user.name.trim().slice(0, 64) : 'User ' + userId;
    const displayName = typeof user.displayName === 'string' && user.displayName.trim()
      ? user.displayName.trim().slice(0, 80) : username;

    const item = document.createElement('li');
    item.id = userId;
    item.className = 'list-item avatar-card';

    const container = document.createElement('div');
    container.className = 'avatar-card-container';

    const cardContent = document.createElement('div');
    cardContent.className = 'avatar-card-content';

    const avatar = document.createElement('div');
    avatar.className = 'avatar avatar-card-fullbody';
    avatar.setAttribute('data-testid', 'avatar-card-container');

    const profileLink = document.createElement('a');
    profileLink.href = profileUrl;
    profileLink.className = 'avatar-card-link';
    profileLink.setAttribute('data-testid', 'avatar-card-link');

    const thumbnailFrame = document.createElement('span');
    thumbnailFrame.className = 'thumbnail-2d-container avatar-card-image';

    const image = document.createElement('img');
    image.alt = '';
    image.loading = 'lazy';
    image.decoding = 'async';
    image.referrerPolicy = 'no-referrer';
    if (isSafeThumbnail(user.thumbnailUrl)) image.src = user.thumbnailUrl;
    else image.hidden = true;
    thumbnailFrame.appendChild(image);
    profileLink.appendChild(thumbnailFrame);

    const presenceIcon = document.createElement('span');
    presenceIcon.setAttribute('data-testid', 'presence-icon');
    const presenceType = Number(user.userPresenceType);
    if (presenceType === 2) {
      presenceIcon.className = 'game icon-game';
      presenceIcon.title = user.lastLocation || 'In Game';
    } else if (presenceType === 3) {
      presenceIcon.className = 'studio icon-studio';
      presenceIcon.title = 'In Studio';
    } else if (presenceType === 1 || presenceType === 4) {
      presenceIcon.className = 'online icon-online';
      presenceIcon.title = 'Online';
    }
    const avatarStatus = document.createElement('div');
    avatarStatus.className = 'avatar-status';
    if (presenceIcon.className) avatarStatus.appendChild(presenceIcon);

    avatar.append(profileLink, avatarStatus);

    const caption = document.createElement('div');
    caption.className = 'avatar-card-caption';
    const captionContent = document.createElement('span');

    const nameContainer = document.createElement('div');
    nameContainer.className = 'avatar-name-container';
    const nameLink = document.createElement('a');
    nameLink.href = profileUrl;
    nameLink.className = 'text-overflow avatar-name';
    nameLink.textContent = displayName;
    nameContainer.appendChild(nameLink);

    const usernameLabel = document.createElement('div');
    usernameLabel.className = 'avatar-card-label';
    usernameLabel.textContent = '@' + username;

    const statusLabel = document.createElement('div');
    statusLabel.className = 'avatar-card-label';
    if (presenceType === 2) {
      const placeId = String(user.placeId || '');
      if (/^\d{1,20}$/.test(placeId) && Number.isSafeInteger(Number(placeId))) {
        const gameLink = document.createElement('a');
        gameLink.href = '/games/' + encodeURIComponent(placeId);
        gameLink.className = 'avatar-status-link text-link';
        gameLink.textContent = user.lastLocation || 'In Game';
        statusLabel.appendChild(gameLink);
      } else {
        statusLabel.textContent = user.lastLocation || 'In Game';
      }
    } else if (presenceType === 3) {
      statusLabel.textContent = 'In Studio';
    } else if (presenceType === 1 || presenceType === 4) {
      statusLabel.textContent = 'Online';
    } else if (presenceType === 0) {
      statusLabel.textContent = 'Offline';
    }

    captionContent.append(nameContainer, usernameLabel);
    if (statusLabel.textContent || statusLabel.firstChild) captionContent.appendChild(statusLabel);
    caption.appendChild(captionContent);

    cardContent.append(avatar, caption);
    container.appendChild(cardContent);
    item.appendChild(container);
    return item;
  }

  function ensureMutualPane() {
    const tabContent = document.querySelector('.tab-content.rbx-tab-content');
    if (!tabContent) return null;

    let pane = tabContent.querySelector('#' + MUTUAL_PANE_ID);
    if (pane) {
      mutualPane = pane;
      return pane;
    }

    pane = document.createElement('div');
    pane.id = MUTUAL_PANE_ID;
    pane.className = 'subtract-item tab-pane';
    pane.setAttribute('role', 'tabpanel');
    pane.hidden = true;

    const section = document.createElement('div');
    section.className = 'friends-content section';

    const headerRoot = document.createElement('div');
    const header = document.createElement('div');
    header.className = 'container-header';

    const subtitle = document.createElement('div');
    subtitle.className = 'friends-subtitle';

    const heading = document.createElement('h2');
    heading.className = 'RoImpr-mutual-heading';
    heading.textContent = 'Mutuals (0)';

    const tooltip = document.createElement('span');
    tooltip.className = 'tooltip-container';
    tooltip.setAttribute('aria-hidden', 'true');
    const tooltipIcon = document.createElement('span');
    tooltipIcon.className = 'icon-moreinfo';
    tooltip.appendChild(tooltipIcon);

    subtitle.append(heading, tooltip);
    header.appendChild(subtitle);
    headerRoot.appendChild(header);

    const status = document.createElement('div');
    status.className = 'RoImpr-mutual-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');

    const list = document.createElement('ul');
    list.className = 'hlist avatar-cards RoImpr-mutual-cards';

    section.append(headerRoot, status, list);
    pane.appendChild(section);
    tabContent.appendChild(pane);
    mutualPane = pane;
    renderMutualContent();
    return pane;
  }

  function renderMutualCards() {
    if (!mutualPane?.isConnected) return;
    const list = mutualPane.querySelector('.RoImpr-mutual-cards');
    if (!list) return;

    list.replaceChildren();
    const fragment = document.createDocumentFragment();
    for (const user of mutualUsers) {
      const card = createNativeCard(user);
      if (card) fragment.appendChild(card);
    }
    list.appendChild(fragment);
  }

  function renderMutualContent() {
    if (!mutualPane?.isConnected) return;
    const heading = mutualPane.querySelector('.RoImpr-mutual-heading');
    const status = mutualPane.querySelector('.RoImpr-mutual-status');
    if (!heading || !status) return;

    heading.textContent = 'Mutuals (' + (loadState === 'loaded' ? mutualUsers.length : 0) + ')';
    status.textContent = '';
    status.hidden = true;

    if (loadState === 'loading') {
      status.textContent = 'Checking for mutual friends…';
      status.hidden = false;
    } else if (loadState === 'error') {
      status.textContent = mutualErrorMessage || 'Could not load mutual friends.';
      status.hidden = false;
    } else if (loadState === 'loaded' && mutualUsers.length === 0) {
      status.textContent = 'No mutual friends found.';
      status.hidden = false;
    }

    renderMutualCards();
  }

  let mutualErrorMessage = '';

  async function loadMutualFriends() {
    if (!targetUserId || loadState === 'loading') return;
    requestToken += 1;
    const token = requestToken;
    const requestedUserId = targetUserId;
    loadState = 'loading';
    mutualErrorMessage = '';
    mutualUsers = [];
    renderMutualContent();

    try {
      const response = await chrome.runtime.sendMessage({
        type: REQUEST_TYPE,
        userId: requestedUserId
      });
      if (token !== requestToken || requestedUserId !== targetUserId) return;

      if (!response?.ok || !Array.isArray(response.users)) {
        loadState = 'error';
        mutualErrorMessage = response?.message || 'Roblox did not return a mutual-friends list.';
      } else {
        mutualUsers = response.users.filter((user) =>
          user && /^\d{1,20}$/.test(String(user.id || '')) &&
          Number.isSafeInteger(Number(user.id))
        );
        loadState = 'loaded';
      }
    } catch (error) {
      if (token !== requestToken || requestedUserId !== targetUserId) return;
      loadState = 'error';
      mutualErrorMessage = error?.message || 'Could not connect to Roblox.';
    }

    if (token === requestToken && requestedUserId === targetUserId) renderMutualContent();
  }

  function restoreNativePanes() {
    for (const [pane, originalHidden] of hiddenNativePanes) {
      if (pane.isConnected) pane.hidden = originalHidden;
    }
    hiddenNativePanes.clear();
  }

  function setMutualTabActive(active) {
    const tabs = findTabList();
    if (!tabs) return;
    const mutual = tabs.querySelector('#' + MUTUAL_TAB_ID);
    const mutualLink = mutual?.querySelector('a.rbx-tab-heading') || mutual?.querySelector('a');
    if (active) {
      for (const link of tabs.querySelectorAll('a.rbx-tab-heading')) {
        link.classList.remove('active');
        link.removeAttribute('aria-current');
      }
      mutualLink?.classList.add('active');
      mutualLink?.setAttribute('aria-current', 'page');
      mutualLink?.setAttribute('aria-selected', 'true');
    } else {
      mutualLink?.classList.remove('active');
      mutualLink?.removeAttribute('aria-current');
      mutualLink?.setAttribute('aria-selected', 'false');
      const nativeTabName = location.hash.replace(/^#!\//, '').toLowerCase();
      if (['friends', 'following', 'followers'].includes(nativeTabName)) {
        const nativeLink = tabs.querySelector('#' + nativeTabName + ' > a.rbx-tab-heading') ||
          tabs.querySelector('#' + nativeTabName + ' a.rbx-tab-heading');
        nativeLink?.classList.add('active');
        nativeLink?.setAttribute('aria-current', 'page');
      }
    }
  }

  function activateMutual() {
    ensureMutualTab();
    const pane = ensureMutualPane();
    if (!pane) return;

    const tabContent = pane.parentElement;
    for (const nativePane of tabContent.querySelectorAll(':scope > .tab-pane')) {
      if (nativePane === pane) continue;
      if (!hiddenNativePanes.has(nativePane)) hiddenNativePanes.set(nativePane, nativePane.hidden);
      nativePane.hidden = true;
    }

    pane.hidden = false;
    pane.classList.add('active');
    setMutualTabActive(true);

    if (loadState === 'idle') void loadMutualFriends();
    else renderMutualContent();
  }

  function deactivateMutual() {
    if (mutualPane?.isConnected) {
      mutualPane.hidden = true;
      mutualPane.classList.remove('active');
    }
    restoreNativePanes();
    setMutualTabActive(false);
  }

  function handleMutualTabClick(event) {
    const target = event.target instanceof Element ? event.target.closest('#' + MUTUAL_TAB_ID + ' a') : null;
    if (!target || !currentProfileUserId()) return;
    event.preventDefault();
    event.stopPropagation();

    const nextUrl = new URL(location.href);
    nextUrl.hash = '!/mutual';
    if (location.hash !== '#!/mutual') history.pushState(history.state, '', nextUrl.href);
    activateMutual();
  }

  function synchronizePage() {
    const nextUserId = currentProfileUserId();
    if (!nextUserId) {
      if (targetUserId) {
        requestToken += 1;
        targetUserId = '';
        loadState = 'idle';
        mutualUsers = [];
      }
      deactivateMutual();
      return;
    }

    if (nextUserId !== targetUserId) {
      requestToken += 1;
      targetUserId = nextUserId;
      loadState = 'idle';
      mutualUsers = [];
      mutualErrorMessage = '';
    }

    ensureMutualTab();
    const pane = ensureMutualPane();
    if (!pane) return;
    if (isMutualRoute()) activateMutual();
    else deactivateMutual();
  }

  function scheduleSynchronize() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      synchronizePage();
    });
  }

  document.addEventListener('click', handleMutualTabClick, true);
  window.addEventListener('hashchange', scheduleSynchronize);
  window.addEventListener('popstate', scheduleSynchronize);
  window.addEventListener('roimpr:route-change', scheduleSynchronize);

  if (document.documentElement) {
    pageObserver = new MutationObserver((records) => {
      const pageChanged = records.some((record) => {
        const target = record.target instanceof Element ? record.target : record.target?.parentElement;
        return !target?.closest('#' + MUTUAL_PANE_ID + ', #' + MUTUAL_TAB_ID);
      });
      if (pageChanged) scheduleSynchronize();
    });
    pageObserver.observe(document.documentElement, { childList: true, subtree: true });
  }
  synchronizePage();
})();
