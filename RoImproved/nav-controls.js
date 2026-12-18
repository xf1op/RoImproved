(() => {
  'use strict';
  const KEY = '__RoImprNavControls';
  if (window[KEY]) return;
  window[KEY] = true;

  const STYLE_ID = 'RoImpr-nc-style';
  const ITEM_ID = 'RoImpr-privacy-nav-item';
  const MENU_ID = 'RoImpr-privacy-menu';
  const TITLE = 'Privacy, chat and preferences';
  const LABELS = {
    NoOne: 'No one', TrustedFriends: 'Trusted friends', Friends: 'Friends',
    FriendsAndFollowing: 'Friends & following', Following: 'Friends & following',
    FriendsFollowingAndFollowers: 'Friends, following & followers', Followers: 'Friends, following & followers',
    AllUsers: 'Everyone', AllAuthenticatedUsers: 'Everyone', All: 'Everyone'
  };
  const pick = (...values) => values.map((v) => [v, LABELS[v]]);
  const VISIBILITY = pick('NoOne', 'Friends', 'FriendsAndFollowing', 'FriendsFollowingAndFollowers', 'AllUsers');
  const VISIBILITY_TRUSTED = pick('NoOne', 'TrustedFriends', 'Friends', 'FriendsAndFollowing', 'FriendsFollowingAndFollowers', 'AllUsers');
  const JOIN = pick('NoOne', 'TrustedFriends', 'Friends', 'Following', 'Followers', 'All');
  const ON_OFF = [['AllUsers', 'On (everyone)'], ['NoOne', 'Off']];
  const ENABLED = [['Enabled', 'On'], ['Disabled', 'Off']];
  const PARTY_LEVELS = [['AllConnections', 'Everyone'], ['TrustedConnectionsOnly', 'Trusted'], ['NoOne', 'Off']];
  const FRIENDS_OFF = [['Friends', 'Friends'], ['NoOne', 'Off']];

  const SECTIONS = [
    {
      id: 'privacy', setting: 'privacyControlsEnabled', title: 'Privacy', source: 'ROIMPR_PRIVACY_GET',
      rows: [
        ['whoCanSeeMyOnlineStatus', 'Online status', VISIBILITY_TRUSTED],
        ['whoCanJoinMeInExperiences', 'Current experience', JOIN],
        ['whoCanSeeMyFriendsList', 'Friends list', VISIBILITY_TRUSTED, '', 'ROIMPR_PRIVACY_EXTENDED_GET'],
        ['whoCanSeeMyAboutSection', 'Bio', VISIBILITY_TRUSTED, '', 'ROIMPR_PRIVACY_EXTENDED_GET'],
        ['whoCanSeeMyPastUsernames', 'Previous names', VISIBILITY_TRUSTED, '', 'ROIMPR_PRIVACY_EXTENDED_GET'],
        ['whoCanSeeMyInventory', 'Inventory', VISIBILITY]
      ]
    },
    {
      id: 'chat', setting: 'chatSettingsEnabled', title: 'Chat', source: 'ROIMPR_PRIVACY_GET',
      rows: [
        ['whoCanChatWithMeInExperiences', 'Game chat', ON_OFF],
        ['whoCanWhisperChatWithMeInExperiences', 'Whisper chat', ON_OFF],
        ['whoCanPartyWithMe', 'Party', [['AllConnections', 'On'], ['NoOne', 'Off']]],
        ['whoCanUsePartyChatWithMe', 'Party chat', PARTY_LEVELS],
        ['whoCanUsePartyVoiceWithMe', 'Party voice', PARTY_LEVELS],
        ['whoCanOneOnOnePartyWithMe', 'Party 1-on-1', FRIENDS_OFF],
        ['whoCanGroupPartyWithMe', 'Party group', FRIENDS_OFF],
        ['allowAIRephrase', 'AI rephrase', ENABLED],
        ['allowThirdPartySummary', 'Third-party summary', ENABLED]
      ]
    },
    {
      id: 'preferences', setting: 'adsPreferencesEnabled', title: 'Preferences', source: 'ROIMPR_PRIVACY_VALUES',
      rows: [
        ['personalizedContent', 'Personalized Content', null, 'personalizedContent'],
        ['allowPersonalizedAdvertising', 'Personalized ads', null],
        ['allowSellShareData', 'Sell / share my data', null]
      ]
    }
  ];
  const ICON = 'M12 2.5 4.5 5.4v5.2c0 5.1 3.1 9.2 7.5 10.9 4.4-1.7 7.5-5.8 7.5-10.9V5.4L12 2.5Zm0 2.2 5.3 2v3.9c0 3.9-2.2 7.2-5.3 8.7-3.1-1.5-5.3-4.8-5.3-8.7V6.7l5.3-2Zm0 2.7a3.1 3.1 0 0 0-3.1 3.1v.7h-.8v4.3h7.8v-4.3h-.8v-.7A3.1 3.1 0 0 0 12 7.4Zm-1.3 3.1a1.3 1.3 0 1 1 2.6 0v.7h-2.6v-.7Z';
  const PROFILE_ANCHOR = 'li.age-bracket-label';
  const DEFAULTS = Object.fromEntries(SECTIONS.map((s) => [s.setting, false]));

  const CSS = `#${ITEM_ID}{position:fixed;top:0;right:12px;display:flex;align-items:center;z-index:1030}#${ITEM_ID} .RoImpr-nc-trigger{display:inline-flex;align-items:center;justify-content:center;width:40px;height:40px;min-width:40px;padding:0;border:0;border-radius:var(--radius-medium,8px);background:transparent;color:var(--color-content-default,inherit);cursor:pointer}#${ITEM_ID} .RoImpr-nc-trigger:hover,#${ITEM_ID} .RoImpr-nc-trigger[aria-expanded="true"]{background:var(--color-state-hover,transparent)}#${ITEM_ID} .RoImpr-nc-trigger:focus-visible{outline:2px solid var(--color-system-emphasis,currentColor);outline-offset:2px}#${ITEM_ID} .RoImpr-nc-icon{display:block;width:22px;height:22px;fill:currentColor}#${MENU_ID}{position:absolute;top:calc(100% + 4px);right:0;left:auto;width:336px;max-width:calc(100vw - 16px);max-height:calc(100vh - 80px);padding:4px 0;overflow-x:hidden;overflow-y:auto;border:1px solid color-mix(in srgb,var(--color-content-default,#393b3d) 24%,var(--color-surface-0,#fff));border-radius:var(--radius-medium,8px);background:var(--color-surface-0,transparent);color:var(--color-content-default,inherit);box-shadow:var(--shadow-medium,none);font:13px/1.35 "Builder Sans","Helvetica Neue",Arial,sans-serif}#${MENU_ID}[hidden]{display:none!important}#${MENU_ID}:not([hidden]){display:block!important}#${MENU_ID} *{box-sizing:border-box}#${MENU_ID} .RoImpr-nc-head{margin:0;padding:8px 10px 4px;color:var(--color-content-muted,inherit);font-size:12px;line-height:16px;font-weight:700;text-transform:uppercase;letter-spacing:.04em}#${MENU_ID} .RoImpr-nc-head:not(:first-child){margin-top:4px;border-top:1px solid var(--color-divider,transparent)}#${MENU_ID} .RoImpr-nc-row{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:43px;padding:5px 10px}#${MENU_ID} .RoImpr-nc-label{display:block;flex:0 0 112px;min-width:0;margin:0;color:var(--color-content-default,inherit);font-size:15px;line-height:17px;font-weight:500}#${MENU_ID} .RoImpr-nc-select{display:block;flex:1 1 auto;width:0;min-width:0;height:32px;min-height:32px;margin:0;padding:0 8px;border:1px solid color-mix(in srgb,var(--color-content-default,#393b3d) 24%,var(--color-surface-0,#fff));border-radius:var(--radius-small,4px);background:var(--color-surface-1,var(--color-surface-0,transparent));color:var(--color-content-default,inherit);font:inherit;font-size:13px;line-height:16px;cursor:pointer}#${MENU_ID} .RoImpr-nc-select:hover:not(:disabled){border-color:var(--color-content-muted,currentColor)}#${MENU_ID} .RoImpr-nc-select:focus-visible{border-color:color-mix(in srgb,var(--color-content-default,#393b3d) 24%,var(--color-surface-0,#fff));outline:none} .RoImpr-nc-select:disabled{cursor:default;opacity:.6}#${MENU_ID} .RoImpr-nc-switch{display:block;width:18px;height:18px;margin:0 0 0 auto;cursor:pointer}#${MENU_ID} .RoImpr-nc-switch:disabled{cursor:default;opacity:.6}#${MENU_ID} .RoImpr-nc-status{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}@media (max-width:380px){#${MENU_ID} .RoImpr-nc-label{flex-basis:96px}}`;

  let ui = null; // { item, trigger, menu, status, controls, rows, sources, payloads, sig, busy }
  let enabledIds = [];
  let observer = null;
  let observedRoot = null;
  let frame = 0;
  let started = false;
  let listening = false;

  const send = async (type, extra = {}) => {
    let result;
    try { result = await chrome.runtime.sendMessage({ type, ...extra }); } catch { result = null; }
    if (!result?.ok) throw new Error(result?.message || 'Roblox settings request failed.');
    return result.payload;
  };

  const valueOf = (payload, key) => {
    const entry = payload?.[key];
    const value = entry && typeof entry === 'object' ? entry.currentValue : entry;
    return typeof value === 'string' && value.length > 0 && value.length <= 64 ? value : null;
  };

  const optionsOf = (payload, key) => {
    const list = payload?.[key]?.options;
    return new Set(Array.isArray(list) ? list.map((o) => o?.option?.optionValue).filter(Boolean) : []);
  };

  function el(tag, props, ...children) {
    const node = document.createElement(tag);
    Object.assign(node, props);
    node.append(...children);
    return node;
  }

  function setStatus(text) {
    if (!ui) return;
    ui.status.textContent = text || '';
  }

  function setDisabled(value) {
    for (const row of ui.rows) row.control.disabled = value;
  }

  function renderRow(row, payload) {
    const { key, values, control, type } = row;
    if (type === 'personalizedContent') {
      control.checked = payload?.enabled === true;
      control.indeterminate = false;
      control.disabled = false;
      return;
    }
    if (!payload) { control.disabled = true; return; }
    const current = valueOf(payload, key);
    if (!values) {
      control.checked = current === 'Enabled';
      control.disabled = current === null;
      return;
    }
    const allowed = optionsOf(payload, key);
    const choices = values.filter(([value]) => allowed.has(value) || value === current);
    if (current && !choices.some(([value]) => value === current)) choices.push([current, LABELS[current] || current]);
    control.replaceChildren(...(choices.length ? choices : [['', 'Unavailable']]).map(([value, label]) => el('option', { value, textContent: label })));
    if (current) control.value = current;
    control.disabled = current === null || allowed.size === 0;
  }

  const renderSource = (source) => {
    for (const row of ui.rows) if (row.source === source) renderRow(row, ui.payloads[source]);
  };

  async function refresh() {
    const current = ui;
    if (!current || current.busy) return;
    current.busy = true;
    setDisabled(true);
    setStatus('Loading settings');
    const results = await Promise.allSettled(current.sources.map((source) => send(source)));
    if (ui !== current) return;
    let failure = '';
    results.forEach((result, index) => {
      const source = current.sources[index];
      if (result.status === 'fulfilled') current.payloads[source] = result.value;
      else { current.payloads[source] = null; failure ||= result.reason?.message || 'Could not load settings'; }
      renderSource(source);
    });
    setStatus(failure);
    current.busy = false;
  }

  async function save(row, value) {
    const current = ui;
    if (!current || current.busy) return;
    current.busy = true;
    setDisabled(true);
    setStatus('Saving setting');
    try {
      if (row.type === 'personalizedContent') {
        const enabled = value === 'Enabled';
        const result = await send('ROIMPR_PERSONALIZED_CONTENT_SET', { enabled });
        current.payloads[row.source] = result;
        renderSource(row.source);
        if (typeof result?.enabled !== 'boolean' || result.enabled !== enabled) throw new Error('Roblox did not confirm all recommendation settings.');
      } else {
        await send('ROIMPR_PRIVACY_SET', { values: { [row.key]: value } });
        const payload = await send(row.source);
        current.payloads[row.source] = payload;
        renderSource(row.source);
        if (valueOf(payload, row.key) !== value) throw new Error('Roblox did not confirm the update');
      }
      setStatus('');
    } catch (error) {
      try { current.payloads[row.source] = await send(row.source); } catch {}
      if (ui === current) { renderSource(row.source); setStatus(error.message); }
    }
    // other sections stay usable after a save
    if (ui === current) { for (const other of current.rows) if (other.source !== row.source) renderRow(other, current.payloads[other.source]); }
    current.busy = false;
  }

  function onDocumentClick(event) {
    if (ui && !ui.item.contains(event.target)) close();
  }

  function onDocumentKeydown(event) {
    if (event.key === 'Escape') close();
  }

  function listen(value) {
    if (listening === value) return;
    listening = value;
    const method = value ? 'addEventListener' : 'removeEventListener';
    document[method]('click', onDocumentClick);
    document[method]('keydown', onDocumentKeydown);
  }

  function close() {
    if (ui) {
      ui.menu.hidden = true;
      ui.trigger.setAttribute('aria-expanded', 'false');
    }
    listen(false);
  }

  function open() {
    const bg = getComputedStyle(ui.menu).backgroundColor.match(/[\d.]+/g);
    if (bg && bg.length >= 3) ui.menu.style.colorScheme = (0.2126 * bg[0] + 0.7152 * bg[1] + 0.0722 * bg[2]) / 255 < 0.5 ? 'dark' : 'light';
    ui.menu.hidden = false;
    ui.trigger.setAttribute('aria-expanded', 'true');
    listen(true);
    refresh();
  }

  function build() {
    const sections = SECTIONS.filter((section) => enabledIds.includes(section.id));
    const current = { rows: [], sources: [], payloads: {}, sig: enabledIds.join(), busy: false };
    current.menu = el('div', { id: MENU_ID, className: 'dropdown-menu new-dropdown-menu', hidden: true });
    current.menu.setAttribute('role', 'dialog');
    current.menu.setAttribute('aria-label', TITLE);
    for (const section of sections) {
      current.menu.appendChild(el('div', { className: 'RoImpr-nc-head', textContent: section.title }));
      for (const [key, label, values, type, sourceOverride] of section.rows) {
        const id = `${MENU_ID}-${key}`;
        const control = values
          ? el('select', { id, className: 'form-control RoImpr-nc-select', disabled: true })
          : el('input', { type: 'checkbox', id, className: 'RoImpr-nc-switch', disabled: true });
        const source = sourceOverride || (type === 'personalizedContent' ? 'ROIMPR_PERSONALIZED_CONTENT_GET' : section.source);
        const row = { key, values, control, source, type: type || '' };
        control.addEventListener('change', () => save(row, values ? control.value : (control.checked ? 'Enabled' : 'Disabled')));
        current.rows.push(row);
        current.menu.appendChild(el('div', { className: 'RoImpr-nc-row' }, el('label', { className: 'RoImpr-nc-label', htmlFor: id, textContent: label }), control));
      }
    }
    current.sources = [...new Set(current.rows.map((row) => row.source))];
    current.status = el('span', { className: 'RoImpr-nc-status' });
    current.status.setAttribute('role', 'status');
    current.status.setAttribute('aria-live', 'polite');
    current.menu.appendChild(current.status);

    current.trigger = el('button', { type: 'button', className: 'btn-navigation-nav-settings-md RoImpr-nc-trigger' });
    current.trigger.setAttribute('aria-label', TITLE);
    current.trigger.setAttribute('aria-haspopup', 'dialog');
    current.trigger.setAttribute('aria-expanded', 'false');
    current.trigger.setAttribute('aria-controls', MENU_ID);
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'RoImpr-nc-icon');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', ICON);
    svg.appendChild(path);
    current.trigger.appendChild(svg);
    current.trigger.addEventListener('click', () => (current.menu.hidden ? open() : close()));

    current.item = el('div', { id: ITEM_ID }, current.trigger, current.menu);
    ui = current;
    return current.item;
  }

  function findList() {
    return document.querySelector('#right-navigation-header .navbar-right.rbx-navbar-right > ul.rbx-navbar-icon-group') ||
      document.querySelector('#right-navigation-header .rbx-navbar-right > ul.navbar-right') ||
      document.querySelector('#navbar .rbx-navbar-right > ul.navbar-right') ||
      document.querySelector('.rbx-navbar-right > ul.rbx-navbar-icon-group') ||
      document.querySelector('.rbx-navbar-right > ul.navbar-right');
  }

  let sizeObserver = null;
  let sizedList = null;

  // Fixed in the viewport (never inside the navbar markup), placed just left of the navbar icons.
  function place() {
    if (!ui?.item.isConnected) return;
    const bar = (document.getElementById('header') || document.getElementById('right-navigation-header'))?.getBoundingClientRect();
    const barOk = bar && bar.height >= 24;
    const top = (barOk ? Math.max(bar.top, 0) : 0) + ((barOk ? bar.height : 48) - 40) / 2;
    const rect = findList()?.getBoundingClientRect();
    const right = rect && rect.width > 0 && rect.left > 0 ? window.innerWidth - rect.left + 4 : 12;
    ui.item.style.top = `${Math.round(top)}px`;
    ui.item.style.right = `${Math.round(right)}px`;
  }

  function attach() {
    frame = 0;
    if (!enabledIds.length) return;
    observeNav();
    let item = ui?.item;
    if (!item?.isConnected) {
      if (!document.getElementById(STYLE_ID)) (document.head || document.documentElement).appendChild(el('style', { id: STYLE_ID, textContent: CSS }));
      item = build();
    }
    if (item.parentElement !== document.body) (document.body || document.documentElement).appendChild(item);
    const list = findList();
    if (list && list !== sizedList && typeof ResizeObserver === 'function') {
      sizeObserver ||= new ResizeObserver(schedule);
      sizeObserver.disconnect();
      sizeObserver.observe(list);
      sizedList = list;
    }
    place();
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(attach);
  }

  function isNavigationMutation(record) {
    const target = record.target instanceof Element ? record.target : record.target?.parentElement;
    if (target?.closest?.('#right-navigation-header, #navbar')) return true;
    for (const node of [...record.addedNodes, ...record.removedNodes]) {
      if (node.nodeType !== Node.ELEMENT_NODE) continue;
      if (node.matches('#right-navigation-header, #navbar, .rbx-navbar-right') ||
          node.querySelector('#right-navigation-header, #navbar, .rbx-navbar-right')) return true;
    }
    return false;
  }

  function observeNav() {
    const root = document.getElementById('header') || document.documentElement;
    if (!observer || observedRoot === root) return;
    observer.disconnect();
    observer.observe(root, { childList: true, subtree: true });
    observedRoot = root;
  }

  function start() {
    if (started) return;
    started = true;
    observer = new MutationObserver((records) => { if (records.some(isNavigationMutation)) schedule(); });
    observeNav();
    window.addEventListener('roimpr:route-change', schedule);
    window.addEventListener('pageshow', schedule);
    window.addEventListener('hashchange', schedule);
    window.addEventListener('resize', schedule);
  }

  function stop() {
    if (!started) return;
    started = false;
    observer?.disconnect();
    observer = null;
    observedRoot = null;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    window.removeEventListener('roimpr:route-change', schedule);
    window.removeEventListener('pageshow', schedule);
    window.removeEventListener('hashchange', schedule);
    window.removeEventListener('resize', schedule);
    sizeObserver?.disconnect();
    sizedList = null;
  }

  function teardown() {
    close();
    ui?.item.remove();
    ui = null;
    document.getElementById(STYLE_ID)?.remove();
  }

  function apply(settings) {
    enabledIds = SECTIONS.filter((section) => settings[section.setting] === true).map((section) => section.id);
    if (ui && ui.sig !== enabledIds.join()) teardown();
    if (enabledIds.length) { start(); schedule(); } else { teardown(); stop(); }
  }

  const load = () => chrome.storage.local.get(DEFAULTS).then(apply).catch(() => apply(DEFAULTS));
  load();
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && Object.keys(DEFAULTS).some((key) => Object.hasOwn(changes, key))) load();
  });
})();
