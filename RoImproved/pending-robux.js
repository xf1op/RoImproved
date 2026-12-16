'use strict';

(() => {
  const KEY = '__RoImprPendingRobux';
  if (window[KEY]) return;
  window[KEY] = true;

  const ROW_ID = 'RoImpr-pending-robux-row';
  let requestPromise = null;
  let requestResult = null;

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
      if (/\brobux\b/i.test(labels)) return true;
    }
    return false;
  }

  function findOpenRobuxMenu() {
    const dialogs = document.querySelectorAll(
      '[data-radix-popper-content-wrapper] [role="dialog"][aria-label]'
    );
    for (const dialog of dialogs) {
      if (!/^Robux(?:\s*:|\b)/i.test(dialog.getAttribute('aria-label') || '')) continue;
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

    row = document.createElement('div');
    row.id = ROW_ID;
    row.className = 'RoImpr-pending-robux-row';
    row.setAttribute('role', 'status');
    row.setAttribute('aria-live', 'polite');
    row.style.margin = '0';
    row.style.padding = '4px 12px';
    row.style.color = 'var(--color-content-muted, #8b8b8b)';
    row.style.fontSize = '13px';
    row.style.lineHeight = '18px';
    row.style.fontWeight = '500';
    row.style.fontVariantNumeric = 'tabular-nums';
    row.style.whiteSpace = 'nowrap';
    row.style.cursor = 'default';
    row.style.userSelect = 'none';
    row.textContent = 'Total: Loading…';

    const groups = [...menu.children].filter((child) => child.getAttribute('role') === 'group');
    const lastGroup = groups[groups.length - 1];
    if (lastGroup) lastGroup.append(row);
    else menu.append(row);
    return row;
  }

  function formatRobux(value) {
    return 'Total: ' + new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 }).format(value) + 'R
  }

  function showResult(result) {
    const menu = findOpenRobuxMenu();
    if (!menu) return;
    const row = ensureRow(menu);
    const payload = result?.payload;
    if (result?.ok && Number.isSafeInteger(payload?.value) && payload.value >= 0) {
      row.textContent = formatRobux(payload.value);
      const unavailable = Array.isArray(payload.unavailableGroupIds)
        ? payload.unavailableGroupIds
        : [];
      const notes = [];
      if (payload.accountUnavailable) notes.push('Personal pending balance unavailable.');
      if (unavailable.length) notes.push('Could not read group IDs: ' + unavailable.join(', ') + '.');
      row.title = notes.length
        ? notes.join(' ')
        : 'Combined personal pending balance and ' + (payload.groupCount || 0) + ' group balance(s).';
      return;
    }
    row.textContent = result?.status === 401 ? 'Total: Sign in required' : 'Total: Unavailable';
    row.title = result?.message || 'Could not load pending Robux.';
  }

  function loadPendingRobux(menu) {
    const row = ensureRow(menu);
    if (requestResult) {
      showResult(requestResult);
      return;
    }

    if (requestPromise) {
      row.textContent = 'Total: Loading…';
      row.title = '';
      return;
    }

    row.textContent = 'Total: Loading…';
    row.title = '';

    try {
      requestPromise = Promise.resolve(chrome.runtime.sendMessage({
        type: 'ROIMPR_PENDING_ROBUX_GET'
      })).then((result) => {
        requestResult = result || {
          ok: false,
          message: 'Could not load pending Robux.'
        };
        showResult(requestResult);
        return requestResult;
      }).catch(() => {
        requestResult = {
          ok: false,
          message: 'Could not connect to RoImproved.'
        };
        showResult(requestResult);
        return requestResult;
      }).finally(() => {
        requestPromise = null;
      });
    } catch {
      requestResult = {
        ok: false,
        message: 'Could not connect to RoImproved.'
      };
      showResult(requestResult);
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
;
  }

  function showResult(result) {
    const menu = findOpenRobuxMenu();
    if (!menu) return;
    const row = ensureRow(menu);
    const payload = result?.payload;
    if (result?.ok && Number.isSafeInteger(payload?.value) && payload.value >= 0) {
      row.textContent = formatRobux(payload.value);
      row.title = payload.stale
        ? 'Last saved value; Roblox could not refresh it.'
        : payload.cached ? 'Saved value' : 'Updated just now';
      return;
    }
    row.textContent = result?.status === 401 ? 'Total: Sign in required' : 'Total: Unavailable';
    row.title = result?.message || 'Could not load pending Robux.';
  }

  function loadPendingRobux(menu) {
    const row = ensureRow(menu);
    if (requestResult) {
      showResult(requestResult);
      return;
    }

    if (requestPromise) {
      row.textContent = 'Total: Loading…';
      row.title = '';
      return;
    }

    row.textContent = 'Total: Loading…';
    row.title = '';

    try {
      requestPromise = Promise.resolve(chrome.runtime.sendMessage({
        type: 'ROIMPR_PENDING_ROBUX_GET'
      })).then((result) => {
        requestResult = result || {
          ok: false,
          message: 'Could not load pending Robux.'
        };
        showResult(requestResult);
        return requestResult;
      }).catch(() => {
        requestResult = {
          ok: false,
          message: 'Could not connect to RoImproved.'
        };
        showResult(requestResult);
        return requestResult;
      }).finally(() => {
        requestPromise = null;
      });
    } catch {
      requestResult = {
        ok: false,
        message: 'Could not connect to RoImproved.'
      };
      showResult(requestResult);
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
