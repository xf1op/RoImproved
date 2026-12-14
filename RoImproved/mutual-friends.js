'use strict';

(() => {
  const GUARD = '__RoImprMutualFriends';
  const MUTUAL_TAB_ID = 'mutual';
  const MUTUAL_PANE_ID = 'RoImpr-mutual-friends-pane';
  const REQUEST_TYPE = 'ROIMPR_MUTUAL_FRIENDS';
  const CARD_BATCH_SIZE = 50;

  if (window[GUARD]) return;
  Object.defineProperty(window, GUARD, { value: true });

  let targetUserId = '';
  let requestToken = 0;
  let loadState = 'idle';
  let mutualUsers = [];
  let renderedCount = 0;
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

  function findTabList() {
    return document.querySelector('ul.nav.nav-tabs[role="tablist"]');
  }

  function ensureMutualTab() {
    const tabs = findTabList();
    if (!tabs) return null;

    let tab = tabs.querySelector('#' + MUTUAL_TAB_ID);
    if (tab) return tab;

    const followers = tabs.querySelector('#followers');
    if (!followers) return null;

    tab = followers.cloneNode(true);
    tab.id = MUTUAL_TAB_ID;
    tab.classList.remove('active');
    const link = tab.querySelector('a.rbx-tab-heading') || tab.querySelector('a');
    if (!link) return null;

    link.href = '#!/mutual';
    link.classList.remove('active');
    link.removeAttribute('aria-current');
    link.removeAttribute('aria-selected');

    const label = link.querySelector('.text-lead');
    if (label) label.textContent = 'Mutual';
    else link.textContent = 'Mutual';

    const subtitle = link.querySelector('.rbx-tab-subtitle');
    if (subtitle) subtitle.textContent = '';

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
    heading.textContent = 'Mutuals';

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

    const actions = document.createElement('div');
    actions.className = 'RoImpr-mutual-actions';

    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'btn-control-md';
    more.textContent = 'Load more';
    more.hidden = true;
    more.addEventListener('click', () => {
      renderedCount = Math.min(mutualUsers.length, renderedCount + CARD_BATCH_SIZE);
      renderMutualCards();
    });

    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'btn-control-md';
    retry.textContent = 'Retry';
    retry.hidden = true;
    retry.addEventListener('click', () => loadMutualFriends());

    actions.append(more, retry);
    section.append(headerRoot, status, list, actions);
    pane.appendChild(section);
    tabContent.appendChild(pane);
    mutualPane = pane;
    renderMutualContent();
    return pane;
  }

  function renderMutualCards() {
    if (!mutualPane?.isConnected) return;
    const list = mutualPane.querySelector('.RoImpr-mutual-cards');
    const more = mutualPane.querySelector('.RoImpr-mutual-actions button');
    if (!list || !more) return;

    list.replaceChildren();
    const end = Math.min(mutualUsers.length, renderedCount);
    const fragment = document.createDocumentFragment();
    for (let index = 0; index < end; index += 1) {
      const card = createNativeCard(mutualUsers[index]);
      if (card) fragment.appendChild(card);
    }
    list.appendChild(fragment);
    more.hidden = end >= mutualUsers.length || loadState !== 'loaded';
    more.textContent = 'Load more (' + Math.max(0, mutualUsers.length - end) + ')';
  }

  function renderMutualContent() {
    if (!mutualPane?.isConnected) return;
    const heading = mutualPane.querySelector('.RoImpr-mutual-heading');
    const status = mutualPane.querySelector('.RoImpr-mutual-status');
    const more = mutualPane.querySelector('.RoImpr-mutual-actions button');
    const retry = mutualPane.querySelectorAll('.RoImpr-mutual-actions button')[1];
    if (!heading || !status || !more || !retry) return;

    heading.textContent = loadState === 'loaded' ? 'Mutuals (' + mutualUsers.length + ')' : 'Mutuals';
    status.textContent = '';
    status.hidden = true;

    if (loadState === 'loading') {
      status.textContent = 'Calculating mutual friends…';
      status.hidden = false;
    } else if (loadState === 'error') {
      status.textContent = mutualErrorMessage || 'Could not load mutual friends.';
      status.hidden = false;
    } else if (loadState === 'loaded' && mutualUsers.length === 0) {
      status.textContent = 'No mutual friends found.';
      status.hidden = false;
    }

    retry.hidden = loadState !== 'error';
    more.hidden = loadState !== 'loaded' || mutualUsers.length <= renderedCount;
    if (loadState === 'loaded' && renderedCount === 0 && mutualUsers.length) {
      renderedCount = Math.min(CARD_BATCH_SIZE, mutualUsers.length);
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
    renderedCount = 0;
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
    } else {
      mutualLink?.classList.remove('active');
      mutualLink?.removeAttribute('aria-current');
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
        renderedCount = 0;
      }
      deactivateMutual();
      return;
    }

    if (nextUserId !== targetUserId) {
      requestToken += 1;
      targetUserId = nextUserId;
      loadState = 'idle';
      mutualUsers = [];
      renderedCount = 0;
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
    pageObserver = new MutationObserver(scheduleSynchronize);
    pageObserver.observe(document.documentElement, { childList: true, subtree: true });
  }
  synchronizePage();
})();
