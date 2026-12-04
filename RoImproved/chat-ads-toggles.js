(() => {
  'use strict';
  const KEY = '__RoImprChatAdsNav';
  if (window[KEY]) return;
  window[KEY] = true;

  const STYLE_ID = 'RoImpr-chat-ads-style';
  const ON_OFF = [['AllUsers', 'On (everyone)'], ['NoOne', 'Off']];
  const PARTY_LEVELS = [['AllConnections', 'Everyone'], ['TrustedConnectionsOnly', 'Trusted'], ['NoOne', 'Off']];
  const FRIENDS_OFF = [['Friends', 'Friends'], ['NoOne', 'Off']];
  const APP_CHAT = [['AllUsers', 'Everyone'], ['Friends', 'Friends'], ['NoOne', 'Off']];
  const FEATURES = {
    chat: {
      setting: 'chatSettingsEnabled', itemId: 'RoImpr-chat-nav-item', menuId: 'RoImpr-chat-menu', title: 'Chat settings',
      icon: 'M4 4h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9l-5 4v-4H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm1 3v1.5h14V7H5Zm0 3.5V12h9v-1.5H5Z',
      later: ['RoImpr-ads-nav-item'], source: 'ROIMPR_PRIVACY_GET',
      rows: [
        ['whoCanChatWithMeInExperiences', 'Game chat', ON_OFF],
        ['whoCanWhisperChatWithMeInExperiences', 'Whisper chat', ON_OFF],
        ['whoCanPartyWithMe', 'Party', [['AllConnections', 'On'], ['NoOne', 'Off']]],
        ['whoCanUsePartyChatWithMe', 'Party chat', PARTY_LEVELS],
        ['whoCanUsePartyVoiceWithMe', 'Party voice', PARTY_LEVELS],
        ['whoCanOneOnOnePartyWithMe', 'Party 1-on-1', FRIENDS_OFF],
        ['whoCanGroupPartyWithMe', 'Party group', FRIENDS_OFF],
        ['whoCanChatWithMeInApp', 'Direct chat', APP_CHAT],
        ['whoCanGroupChatWithMeInApp', 'Group chat', APP_CHAT]
      ]
    },
    ads: {
      setting: 'adsPreferencesEnabled', itemId: 'RoImpr-ads-nav-item', menuId: 'RoImpr-ads-menu', title: 'Ad preferences',
      icon: 'M3 4h18a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Zm1 2v12h16V6H4Zm3.4 9 2.1-6h1.3l2.1 6h-1.3l-.4-1.3H9.1L8.700 15H7.400Zm2.100-2.300h1.600L10.300 10.400 9.500 12.700Zm5.200-3.700h2.200c1.600 0 2.600 1.100 2.600 3s-1 3-2.600 3h-2.200V9Zm1.200 1v4h.9c.9 0 1.400-.7 1.400-2s-.5-2-1.400-2h-.9Z',
      later: [], source: 'ROIMPR_PRIVACY_VALUES',
      rows: [
        ['allowPersonalizedAdvertising', 'Personalized ads', null],
        ['allowSellShareData', 'Sell / share my data', null]
      ]
    }
  };
  const PROFILE_ANCHOR = 'li.age-bracket-label';

  const CSS = `.RoImpr-ca-item{position:relative;display:flex;align-items:center;flex:0 0 auto;z-index:20}
.RoImpr-ca-trigger{display:inline-flex;align-items:center;justify-content:center;width:40px;height:40px;min-width:40px;padding:0;border:0;border-radius:var(--radius-medium,8px);background:transparent;color:var(--color-content-default,inherit);cursor:pointer}
.RoImpr-ca-trigger:hover,.RoImpr-ca-trigger[aria-expanded="true"]{background:var(--color-state-hover,transparent)}
.RoImpr-ca-trigger:focus-visible{outline:2px solid var(--color-system-emphasis,currentColor);outline-offset:2px}
.RoImpr-ca-icon{display:block;width:22px;height:22px;fill:currentColor}
.RoImpr-ca-menu{position:absolute;z-index:2147482500;top:calc(100% + 4px);right:0;width:350px;max-width:calc(100vw - 16px);padding:4px 0;overflow:hidden;border:1px solid color-mix(in srgb,var(--color-content-default,#393b3d) 24%,var(--color-surface-0,#fff));border-radius:var(--radius-medium,8px);background:var(--color-surface-0,transparent);color:var(--color-content-default,inherit);box-shadow:var(--shadow-medium,none);font:13px/1.35 "Builder Sans","Helvetica Neue",Arial,sans-serif}
.RoImpr-ca-menu[hidden]{display:none!important}
.RoImpr-ca-menu *{box-sizing:border-box}
.RoImpr-ca-row{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:43px;padding:5px 10px}
.RoImpr-ca-row+.RoImpr-ca-row{border-top:1px solid var(--color-divider,transparent)}
.RoImpr-ca-label{flex:0 0 130px;margin:0;font-size:13px;font-weight:500}
.RoImpr-ca-select{flex:1 1 auto;width:0;min-width:0;height:32px;margin:0;padding:0 8px;border:1px solid var(--color-border,var(--color-divider,transparent));border-radius:var(--radius-small,4px);background:var(--color-surface-1,var(--color-surface-0,transparent));color:inherit;font:inherit;font-size:12px;cursor:pointer}
.RoImpr-ca-select:disabled{cursor:default;opacity:.6}
.RoImpr-ca-switch{width:18px;height:18px;margin:0 0 0 auto;cursor:pointer}
.RoImpr-ca-status{display:block;min-height:0;padding:0 10px;font-size:12px;opacity:.8}
.RoImpr-ca-status:not(:empty){padding:4px 10px}`;

  const state = {};
  let enabled = {};
  let observer = null;
  let observedRoot = null;
  let frame = 0;

  const send = async (type, extra = {}) => {
    let result;
    try { result = await chrome.runtime.sendMessage({ type, ...extra }); } catch { result = null; }
    if (!result?.ok) throw new Error(result?.message || 'Roblox settings request failed.');
    return result.payload;
  };

  const valueOf = (payload, key) => {
    const entry = payload?.[key];
    const value = entry && typeof entry === 'object' ? entry.currentValue : entry;
    return typeof value === 'string' && value.length <= 64 ? value : null;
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

  function setStatus(name, text) {
    const s = state[name];
    if (s) s.status.textContent = text || '';
  }

  function render(name, payload) {
    const feature = FEATURES[name];
    const s = state[name];
    s.payload = payload;
    for (const [key, , values] of feature.rows) {
      const control = s.controls[key];
      const current = valueOf(payload, key);
      if (name === 'ads') {
        control.checked = current === 'Enabled';
        control.disabled = current === null;
        continue;
      }
      const allowed = optionsOf(payload, key);
      const choices = values.filter(([value]) => allowed.has(value) || value === current);
      control.replaceChildren(...(choices.length ? choices : [['', current || 'Unavailable']]).map(([value, label]) => el('option', { value, textContent: label })));
      if (current) control.value = current;
      control.disabled = current === null || allowed.size === 0;
    }
  }

  async function refresh(name) {
    const s = state[name];
    setStatus(name, 'Loading settings');
    try {
      render(name, await send(FEATURES[name].source));
      setStatus(name, '');
    } catch (error) {
      setStatus(name, error.message);
    }
  }

  async function save(name, key, value) {
    const s = state[name];
    if (s.busy) return;
    s.busy = true;
    for (const control of Object.values(s.controls)) control.disabled = true;
    setStatus(name, 'Saving setting');
    try {
      await send('ROIMPR_PRIVACY_SET', { values: { [key]: value } });
      setStatus(name, '');
    } catch (error) {
      setStatus(name, error.message);
    }
    try { render(name, await send(FEATURES[name].source)); } catch {}
    s.busy = false;
  }

  function close(name) {
    const s = state[name];
    if (!s) return;
    s.menu.hidden = true;
    s.trigger.setAttribute('aria-expanded', 'false');
  }

  function build(name) {
    const feature = FEATURES[name];
    const s = { controls: {}, busy: false, payload: null };
    s.menu = el('div', { id: feature.menuId, className: 'dropdown-menu new-dropdown-menu RoImpr-ca-menu', hidden: true });
    s.menu.setAttribute('role', 'dialog');
    s.menu.setAttribute('aria-label', feature.title);
    for (const [key, label] of feature.rows) {
      const id = `${feature.menuId}-${key}`;
      const control = name === 'ads'
        ? el('input', { type: 'checkbox', id, className: 'RoImpr-ca-switch', disabled: true })
        : el('select', { id, className: 'form-control RoImpr-ca-select', disabled: true });
      control.addEventListener('change', () => save(name, key, name === 'ads' ? (control.checked ? 'Enabled' : 'Disabled') : control.value));
      s.controls[key] = control;
      s.menu.appendChild(el('div', { className: 'RoImpr-ca-row' }, el('label', { className: 'RoImpr-ca-label', htmlFor: id, textContent: label }), control));
    }
    s.status = el('span', { className: 'RoImpr-ca-status' });
    s.status.setAttribute('role', 'status');
    s.menu.appendChild(s.status);

    s.trigger = el('button', { type: 'button', className: 'btn-navigation-nav-settings-md RoImpr-ca-trigger', title: feature.title });
    s.trigger.setAttribute('aria-label', feature.title);
    s.trigger.setAttribute('aria-haspopup', 'dialog');
    s.trigger.setAttribute('aria-expanded', 'false');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'RoImpr-ca-icon');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', feature.icon);
    path.setAttribute('fill-rule', 'evenodd');
    svg.appendChild(path);
    s.trigger.appendChild(svg);
    s.trigger.addEventListener('click', () => {
      if (!s.menu.hidden) return close(name);
      for (const other of Object.keys(state)) if (other !== name) close(other);
      const bg = getComputedStyle(s.menu).backgroundColor.match(/[\d.]+/g);
      if (bg && bg.length >= 3) s.menu.style.colorScheme = (0.2126 * bg[0] + 0.7152 * bg[1] + 0.0722 * bg[2]) / 255 < 0.5 ? 'dark' : 'light';
      s.menu.hidden = false;
      s.trigger.setAttribute('aria-expanded', 'true');
      refresh(name);
    });

    s.item = el('li', { id: feature.itemId, className: 'navbar-icon-item RoImpr-ca-item' }, s.trigger, s.menu);
    state[name] = s;
    return s.item;
  }

  function findList() {
    return document.querySelector('#right-navigation-header .navbar-right.rbx-navbar-right > ul.rbx-navbar-icon-group') ||
      document.querySelector('#right-navigation-header .rbx-navbar-right > ul.navbar-right') ||
      document.querySelector('#navbar .rbx-navbar-right > ul.navbar-right') ||
      document.querySelector('.rbx-navbar-right > ul.rbx-navbar-icon-group') ||
      document.querySelector('.rbx-navbar-right > ul.navbar-right');
  }

  // Order from the left: voice chat, privacy, chat settings, ad preferences.
  function attach() {
    frame = 0;
    const list = findList();
    if (!list) return;
    observeNav();
    for (const [name, feature] of Object.entries(FEATURES)) {
      if (!enabled[name]) continue;
      const later = feature.later.map((id) => document.getElementById(id)).find((n) => n?.parentElement === list);
      const anchor = later || list.querySelector(`:scope > ${PROFILE_ANCHOR}`) ||
        Array.from(list.children).find((entry) => entry.querySelector('a[href*="/users/"][href*="/profile"]')) ||
        list.querySelector(':scope > li#navbar-settings') || list.querySelector(':scope > li#navbar-stream') || null;
      let item = state[name]?.item;
      if (!item?.isConnected) {
        if (!document.getElementById(STYLE_ID)) document.head.appendChild(el('style', { id: STYLE_ID, textContent: CSS }));
        item = build(name);
      }
      if (item.parentElement !== list || (anchor && item.nextElementSibling !== anchor)) {
        if (anchor) list.insertBefore(item, anchor); else list.appendChild(item);
      }
    }
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(attach);
  }

  function observeNav() {
    const root = document.getElementById('header') || document.documentElement;
    if (observer && observedRoot === root) return;
    observer?.disconnect();
    observer = new MutationObserver(schedule);
    observer.observe(root, { childList: true, subtree: true });
    observedRoot = root;
  }

  function apply(settings) {
    for (const [name, feature] of Object.entries(FEATURES)) {
      enabled[name] = settings[feature.setting] === true;
      if (!enabled[name] && state[name]) {
        state[name].item.remove();
        delete state[name];
      }
    }
    if (Object.values(enabled).some(Boolean)) schedule();
    else { observer?.disconnect(); observer = null; observedRoot = null; }
  }

  document.addEventListener('click', (event) => {
    for (const [name, s] of Object.entries(state)) if (!s.item.contains(event.target)) close(name);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') for (const name of Object.keys(state)) close(name);
  });

  const DEFAULTS = { chatSettingsEnabled: false, adsPreferencesEnabled: false };
  chrome.storage.local.get(DEFAULTS).then(apply).catch(() => apply(DEFAULTS));
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && Object.keys(DEFAULTS).some((key) => Object.hasOwn(changes, key))) {
      chrome.storage.local.get(DEFAULTS).then(apply).catch(() => {});
    }
  });
})();
