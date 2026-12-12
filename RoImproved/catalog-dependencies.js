'use strict';

(() => {
  const ROOT_ID = 'RoImpr-item-dependencies';
  const PANEL_ID = 'RoImpr-item-dependencies-panel';
  const STYLE_ID = 'RoImpr-item-dependencies-style';
  const REQUEST_TYPE = 'ROIMPR_ITEM_DEPENDENCIES';
  const TYPE_ORDER = ['Mesh', 'Texture', 'Sound', 'Effects', 'Animation', 'Model'];
  const NUMERIC_TYPES = Object.freeze({
    1: 'Texture',
    3: 'Sound',
    4: 'Mesh',
    8: 'Model',
    11: 'Texture',
    17: 'Animation'
  });

  let assetId = '';
  let routeRevision = 0;
  let root = null;
  let reportNode = null;
  let observer = null;
  let scheduled = false;
  let loading = false;
  let loaded = false;
  let hasMore = false;
  let nextPageToken = '';
  let retryToken = '';
  let errorMessage = '';
  let rows = [];
  let rowKeys = new Set();

  function currentAssetId() {
    const path = location.pathname.replace(/^\/[a-z]{2}(?:-[a-z]{2})?\//i, '/');
    const match = path.match(/^\/catalog\/(\d{1,20})(?:\/|$)/i);
    return match && Number.isSafeInteger(Number(match[1])) ? match[1] : '';
  }

  function installStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent =
      '#' + ROOT_ID + '{position:relative;display:inline-flex;align-items:center;margin-inline-start:8px;}' +
      '#' + ROOT_ID + ' .' + 'item-report-button-action' + '{font:inherit;}' +
      '#' + PANEL_ID + '{position:absolute;top:calc(100% + 8px);right:0;z-index:50;width:min(360px,calc(100vw - 32px));max-height:390px;overflow:auto;padding:12px;background:var(--color-surface-100,#25272d);color:var(--color-content-standard,#f7f7f8);border:1px solid var(--color-divider,#3b3d43);border-radius:var(--radius-medium,8px);box-shadow:0 8px 24px rgba(0,0,0,.24);font:inherit;}' +
      '#' + PANEL_ID + '[hidden]{display:none;}' +
      '#' + PANEL_ID + ' .RoImpr-deps-header{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:10px;font-size:14px;font-weight:600;}' +
      '#' + PANEL_ID + ' .RoImpr-deps-close{padding:3px 6px;color:var(--color-content-muted,#b8b8bd);font:inherit;background:transparent;border:0;cursor:pointer;}' +
      '#' + PANEL_ID + ' .RoImpr-deps-status{padding:8px 2px;color:var(--color-content-muted,#b8b8bd);font-size:13px;}' +
      '#' + PANEL_ID + ' .RoImpr-deps-status[hidden],#' + PANEL_ID + ' .RoImpr-deps-retry[hidden],#' + PANEL_ID + ' .RoImpr-deps-more[hidden]{display:none;}' +
      '#' + PANEL_ID + ' .RoImpr-deps-group{margin:8px 0 12px;}' +
      '#' + PANEL_ID + ' .RoImpr-deps-group-title{margin:0 0 5px;color:var(--color-content-muted,#b8b8bd);font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;}' +
      '#' + PANEL_ID + ' .RoImpr-deps-list{display:grid;gap:2px;margin:0;padding:0;list-style:none;}' +
      '#' + PANEL_ID + ' .RoImpr-deps-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:5px 7px;border-radius:var(--radius-small,4px);font-size:12px;}' +
      '#' + PANEL_ID + ' .RoImpr-deps-row:nth-child(odd){background:var(--color-state-rest,rgba(255,255,255,.035));}' +
      '#' + PANEL_ID + ' .RoImpr-deps-id{color:var(--color-content-muted,#b8b8bd);font-variant-numeric:tabular-nums;}' +
      '#' + PANEL_ID + ' .RoImpr-deps-actions{display:flex;gap:8px;margin-top:8px;}' +
      '#' + PANEL_ID + ' .RoImpr-deps-action{padding:6px 9px;border-radius:var(--radius-small,4px);font:inherit;font-size:12px;cursor:pointer;}' +
      '#' + PANEL_ID + ' .RoImpr-deps-action[disabled]{opacity:.55;cursor:default;}' +
      '@media(max-width:600px){#' + PANEL_ID + '{right:auto;left:0;}}';
    (document.head || document.documentElement).appendChild(style);
  }

  function typeLabel(value) {
    if (value && typeof value === 'object') {
      value = value.name ?? value.displayName ?? value.value ?? value.id;
    }
    if (typeof value === 'number' || (typeof value === 'string' && /^\d+$/.test(value))) {
      return NUMERIC_TYPES[Number(value)] || '';
    }
    if (typeof value !== 'string') return '';
    const type = value.trim().toLowerCase().replace(/[\s_-]+/g, '');
    if (type.includes('mesh')) return 'Mesh';
    if (type.includes('texture') || type.includes('image') || type.includes('decal')) return 'Texture';
    if (type.includes('audio') || type.includes('sound')) return 'Sound';
    if (type.includes('effect') || type.includes('particle')) return 'Effects';
    if (type.includes('animation')) return 'Animation';
    if (type === 'model' || type.endsWith('model')) return 'Model';
    return '';
  }

  function dependencyRow(value) {
    if (!value || typeof value !== 'object') return null;
    const idCandidates = [
      value.childAssetId,
      value.childAssetIdentifier?.assetId,
      value.dependencyAssetIdentifier?.assetId,
      value.assetIdentifier?.assetId,
      value.dependency?.assetId,
      value.assetId,
      value.dependencyAssetId,
      value.dependentAssetId,
      value.id,
      value.childAsset?.assetId,
      value.asset?.id
    ];
    const id = idCandidates.map((candidate) => String(candidate ?? '')).find((candidate) => /^\d{1,20}$/.test(candidate));
    if (!id || !Number.isSafeInteger(Number(id))) return null;

    const typeCandidates = [
      value.childAssetType,
      value.childAssetIdentifier?.assetType,
      value.dependencyAssetIdentifier?.assetType,
      value.assetIdentifier?.assetType,
      value.dependency?.assetType,
      value.assetType,
      value.assetTypeName,
      value.childAssetTypeId,
      value.assetTypeId,
      value.childAsset?.assetType,
      value.asset?.assetType
    ];
    let type = '';
    for (const candidate of typeCandidates) {
      type = typeLabel(candidate);
      if (type) break;
    }
    if (!type) return null;
    return { id, type, key: type + ':' + id };
  }

  function normalizeRows(resultRows) {
    if (!Array.isArray(resultRows)) return [];
    return resultRows.map(dependencyRow).filter(Boolean);
  }

  function createElement(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function setOpen(open) {
    if (!root) return;
    const button = root.querySelector('button');
    const panel = root.querySelector('#' + PANEL_ID);
    if (!button || !panel) return;
    panel.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
    if (open && !loaded && !loading) loadPage('');
  }

  function render() {
    if (!root || !root.isConnected) return;
    const panel = root.querySelector('#' + PANEL_ID);
    const status = panel.querySelector('.RoImpr-deps-status');
    const list = panel.querySelector('.RoImpr-deps-groups');
    const more = panel.querySelector('.RoImpr-deps-more');
    const retry = panel.querySelector('.RoImpr-deps-retry');
    const close = panel.querySelector('.RoImpr-deps-close');
    const groups = new Map(TYPE_ORDER.map((type) => [type, []]));

    for (const row of rows) {
      if (groups.has(row.type)) groups.get(row.type).push(row);
    }
    list.replaceChildren();
    for (const type of TYPE_ORDER) {
      const entries = groups.get(type);
      if (!entries.length) continue;
      const section = createElement('section', 'RoImpr-deps-group');
      const heading = createElement('h4', 'RoImpr-deps-group-title', type + ' (' + entries.length + ')');
      const ul = createElement('ul', 'RoImpr-deps-list');
      for (const entry of entries) {
        const li = createElement('li', 'RoImpr-deps-row');
        li.append(
          createElement('span', 'RoImpr-deps-type', type),
          createElement('span', 'RoImpr-deps-id', '#' + entry.id)
        );
        ul.appendChild(li);
      }
      section.append(heading, ul);
      list.appendChild(section);
    }

    const noRows = loaded && rows.length === 0 && !errorMessage && !loading && !hasMore;
    const statusText = errorMessage ||
      (loading ? (rows.length ? 'Loading more dependencies…' : 'Loading dependencies…') :
        (noRows ? 'No supported dependencies found.' : ''));
    status.textContent = statusText;
    status.hidden = !statusText;
    retry.hidden = !errorMessage;
    more.hidden = !hasMore || Boolean(errorMessage);
    more.disabled = loading;
    more.textContent = loading ? 'Loading…' : 'Load more';
    close.setAttribute('aria-label', 'Close dependencies');
  }

  async function loadPage(pageToken) {
    if (loading || !assetId) return;
    loading = true;
    errorMessage = '';
    retryToken = pageToken || '';
    render();

    const revision = routeRevision;
    const requestedAssetId = assetId;
    let response = null;
    try {
      response = await chrome.runtime.sendMessage({
        type: REQUEST_TYPE,
        assetId: requestedAssetId,
        ...(pageToken ? { pageToken } : {})
      });
    } catch {}

    if (revision !== routeRevision || requestedAssetId !== assetId) return;
    loading = false;
    loaded = true;
    if (!response?.ok || !Array.isArray(response.results)) {
      errorMessage = response?.message || 'Dependencies are unavailable right now.';
      hasMore = Boolean(nextPageToken);
      render();
      return;
    }

    const incoming = normalizeRows(response.results);
    for (const row of incoming) {
      if (rowKeys.has(row.key)) continue;
      rowKeys.add(row.key);
      rows.push(row);
    }
    hasMore = response.hasMore === true && typeof response.nextPageToken === 'string' && response.nextPageToken.length > 0;
    nextPageToken = hasMore ? response.nextPageToken : '';
    retryToken = '';
    render();
  }

  function createRoot(report) {
    installStyles();
    const wrapper = createElement('div', 'item-report-button');
    wrapper.id = ROOT_ID;
    wrapper.dataset.assetId = assetId;
    wrapper.style.position = 'relative';

    const button = createElement('button', 'item-report-button-action');
    button.type = 'button';
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-controls', PANEL_ID);
    const label = createElement('span', 'item-report-button-text', 'Dependencies');
    button.appendChild(label);
    button.addEventListener('click', () => {
      const panel = wrapper.querySelector('#' + PANEL_ID);
      setOpen(panel.hidden);
    });

    const panel = createElement('div');
    panel.id = PANEL_ID;
    panel.hidden = true;
    panel.setAttribute('role', 'region');
    panel.setAttribute('aria-label', 'Catalog item dependencies');

    const header = createElement('div', 'RoImpr-deps-header');
    header.appendChild(createElement('span', '', 'Dependencies'));
    const close = createElement('button', 'RoImpr-deps-close', 'Close');
    close.type = 'button';
    close.addEventListener('click', () => setOpen(false));
    header.appendChild(close);

    const status = createElement('div', 'RoImpr-deps-status');
    status.hidden = true;
    const groups = createElement('div', 'RoImpr-deps-groups');
    const actions = createElement('div', 'RoImpr-deps-actions');
    const more = createElement('button', 'RoImpr-deps-action RoImpr-deps-more', 'Load more');
    more.type = 'button';
    more.hidden = true;
    more.addEventListener('click', () => {
      if (hasMore && nextPageToken) loadPage(nextPageToken);
    });
    const retry = createElement('button', 'RoImpr-deps-action RoImpr-deps-retry', 'Retry');
    retry.type = 'button';
    retry.hidden = true;
    retry.addEventListener('click', () => loadPage(retryToken));
    actions.append(more, retry);
    panel.append(header, status, groups, actions);
    wrapper.append(button, panel);
    report.insertAdjacentElement('afterend', wrapper);
    return wrapper;
  }

  function mount() {
    if (!assetId) return false;
    const report = document.querySelector('.item-report-button');
    if (!report || !report.parentElement) return false;
    if (root?.isConnected && reportNode === report && root.dataset.assetId === assetId) return true;
    root?.remove();
    reportNode = report;
    root = createRoot(report);
    return true;
  }

  function closeIfOutside(event) {
    if (!root?.isConnected || root.contains(event.target)) return;
    const panel = root.querySelector('#' + PANEL_ID);
    if (panel && !panel.hidden) setOpen(false);
  }

  function onKeyDown(event) {
    if (event.key !== 'Escape' || !root?.isConnected) return;
    const panel = root.querySelector('#' + PANEL_ID);
    if (panel && !panel.hidden) {
      setOpen(false);
      root.querySelector('button')?.focus();
    }
  }

  function checkRoute() {
    const nextId = currentAssetId();
    if (nextId !== assetId) {
      routeRevision++;
      assetId = nextId;
      root?.remove();
      root = null;
      reportNode = null;
      loading = false;
      loaded = false;
      hasMore = false;
      nextPageToken = '';
      retryToken = '';
      errorMessage = '';
      rows = [];
      rowKeys = new Set();
    }
    if (assetId) mount();
  }

  function scheduleMount() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      checkRoute();
      if (assetId && (!root?.isConnected || document.querySelector('.item-report-button') !== reportNode)) mount();
    });
  }

  document.addEventListener('pointerdown', closeIfOutside, true);
  document.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('roimpr:route-change', scheduleMount);
  window.addEventListener('popstate', scheduleMount);
  window.addEventListener('hashchange', scheduleMount);

  if (document.documentElement) {
    observer = new MutationObserver(scheduleMount);
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }
  checkRoute();
})();
