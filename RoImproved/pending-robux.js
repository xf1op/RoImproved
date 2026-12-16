'use strict';

(() => {
  const KEY = '__RoImprPendingRobux';
  if (window[KEY]) return;
  window[KEY] = true;

  const ROW_ID = 'RoImpr-pending-robux-row';
  const VALUE_SELECTOR = '[data-roimpr-pending-robux-value]';
  let requestPromise = null;

  function isInsideRobuxPopover(path) {
    return path.some((node) =>
      node instanceof Element && node.closest('[data-radix-popper-content-wrapper]')
    );
  }

  function isRobuxTrigger(event) {
    const path = typeof event.composedPath === 'function'
      ? event.composedPath()
      : [event.target];
    if (isInsideRobuxPopover(path)) return false;

    for (const node of path) {
      if (!(node instanceof Element)) continue;
      const button = node.matches('button,a,[role="button"]')
        ? node
        : node.closest('button,a,[role="button"]');
      if (!button || button.closest('[data-radix-popper-content-wrapper]')) continue;

      const icon = button.querySelector(
        '[id*="robux" i],[data-testid*="robux" i],[data-test*="robux" i],[aria-label*="robux" i]'
      );
      const labels = [
        button.getAttribute('aria-label'),
        button.getAttribute('title'),
        button.getAttribute('data-testid'),
        button.getAttribute('data-test'),
        button.id,
        button.textContent,
        icon?.id,
        icon?.getAttribute('data-testid'),
        icon?.getAttribute('data-test'),
        icon?.getAttribute('aria-label')
      ].filter(Boolean).join(' ');
      if (/\\brobux\\b/i.test(labels)) return true;
    }
    return false;
  }

  function findOpenRobuxMenu() {
    const dialogs = document.querySelectorAll(
      '[data-radix-popper-content-wrapper] [role="dialog"][aria-label]'
    );
    for (const dialog of dialogs) {
      if (!/^Robux(?:\\s*:|\\b)/i.test(dialog.getAttribute('aria-label') || '')) continue;
      const state = dialog.getAttribute('data-state');
      if (state && state !== 'open') continue;
      const menu = dialog.querySelector('.nav-foundation-menu[role="menu"],[role="menu"]');
      if (menu) return menu;
    }
    return null;
  }

  function ensureRow(menu) {
    let row = menu.querySelector('#' + ROW_ID);
    if (row) return row;

    const separator = document.createElement('div');
    separator.className = 'foundation-web-menu-separator [margin-inline:calc(var(--padding-small)*-1)] [margin-block:var(--padding-small)]';
    separator.setAttribute('role', 'separator');

    row = document.createElement('div');
    row.id = ROW_ID;
    row.className = 'foundation-web-menu-item flex content-default text-truncate-split width-full [box-sizing:border-box] items-center text-body-large min-height-1200 padding-x-[var(--size-350)] padding-y-medium gap-x-small radius-medium';
    row.setAttribute('role', 'none');
    row.setAttribute('aria-label', 'Pending Robux');
    row.style.display = 'flex';
    row.style.justifyContent = 'space-between';
    row.style.gap = '16px';
    row.style.cursor = 'default';
    row.style.userSelect = 'none';

    const label = document.createElement('span');
    label.className = 'foundation-web-menu-item-title min-width-0 text-no-wrap text-truncate-split content-emphasis';
    label.textContent = 'Pending Robux';

    const value = document.createElement('span');
    value.className = 'foundation-web-menu-item-title content-emphasis';
    value.setAttribute('data-roimpr-pending-robux-value', '');
    value.setAttribute('role', 'status');
    value.setAttribute('aria-live', 'polite');
    value.style.fontVariantNumeric = 'tabular-nums';
    value.style.whiteSpace = 'nowrap';
    value.textContent = 'Loading…';

    row.append(label, value);
    const groups = [...menu.children].filter((child) => child.getAttribute('role') === 'group');
    const lastGroup = groups[groups.length - 1];
    if (lastGroup) lastGroup.after(separator, row);
    else menu.append(separator, row);
    return row;
  }

  function formatRobux(value) {
    return new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(value) + ' Robux';
  }

  function showResult(result) {
    const menu = findOpenRobuxMenu();
    if (!menu) return;
    const row = ensureRow(menu);
    const value = row.querySelector(VALUE_SELECTOR);
    const payload = result?.payload;
    if (result?.ok && Number.isSafeInteger(payload?.value) && payload.value >= 0) {
      value.textContent = formatRobux(payload.value);
      value.title = payload.stale
        ? 'Last saved value; Roblox could not refresh it.'
        : payload.cached ? 'Saved value' : 'Updated just now';
      return;
    }
    value.textContent = result?.status === 401 ? 'Sign in required' : 'Unavailable';
    value.title = result?.message || 'Could not load pending Robux.';
  }

  function loadPendingRobux(menu) {
    const row = ensureRow(menu);
    const value = row.querySelector(VALUE_SELECTOR);
    value.textContent = 'Loading…';
    value.title = '';

    if (requestPromise) {
      requestPromise.then(showResult);
      return;
    }

    try {
      requestPromise = Promise.resolve(chrome.runtime.sendMessage({
        type: 'ROIMPR_PENDING_ROBUX_GET'
      })).then((result) => {
        showResult(result);
        return result;
      }).catch(() => {
        showResult({ ok: false, message: 'Could not connect to RoImproved.' });
        return null;
      }).finally(() => {
        requestPromise = null;
      });
    } catch {
      requestPromise = null;
      value.textContent = 'Unavailable';
      value.title = 'Could not connect to RoImproved.';
    }
  }

  function onDocumentClick(event) {
    if (!isRobuxTrigger(event)) return;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const menu = findOpenRobuxMenu();
      if (menu) loadPendingRobux(menu);
    }));
  }

  document.addEventListener('click', onDocumentClick, true);
})();
