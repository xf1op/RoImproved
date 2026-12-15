
'use strict';

(() => {
  const ROOT_ID = 'RoImpr-item-dependencies';
  const PANEL_ID = 'RoImpr-item-dependencies-panel';
  const STYLE_ID = 'RoImpr-item-dependencies-style';
  const REQUEST_TYPE = 'ROIMPR_ITEM_DEPENDENCIES';
  const ASSET_NAMES_REQUEST_TYPE = 'ROIMPR_ASSET_NAMES';
  const ASSET_BUNDLES_REQUEST_TYPE = 'ROIMPR_ASSET_BUNDLES';
  const CATALOG_DEPENDENCIES_DEBUG = true;
  let debugSequence = 0;
  let lastMissingMountAssetId = '';

  function catalogDependenciesDebug(stage, details = {}) {
    if (!CATALOG_DEPENDENCIES_DEBUG) return;
    try {
      console.debug('[RoImproved:CatalogDependencies:page]', stage, details);
    } catch {}
  }

  function createDebugRequestId() {
    debugSequence += 1;
    return 'cd-' + Date.now().toString(36) + '-' + debugSequence.toString(36);
  }
  const TYPE_ORDER = ['Mesh', 'Texture', 'Sound', 'Effects', 'Animation', 'Model', 'Script', 'Other'];
  const NUMERIC_TYPES = Object.freeze({
    1: 'Texture',
    3: 'Sound',
    4: 'Mesh',
    10: 'Model',
    13: 'Texture',
    24: 'Animation',
    40: 'Mesh'
  });

  // Thumbnail settings
  const THUMBNAIL_BATCH_SIZE = 50;
  const THUMBNAIL_RETRIES = 2;

  let assetId = '';
  let routeRevision = 0;
  let root = null;
  let mountNode = null;
  let mountMode = '';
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

  // Thumbnail cache
  let thumbnailUrls = new Map();
  let thumbnailStates = new Map();
  let assetNames = new Map();
  let assetNameStates = new Map();
  let parentBundles = [];
  let bundleLookupState = 'idle';
  let bundleLookupMessage = '';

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
      '#' + ROOT_ID + '{position:relative;display:block;width:max-content;max-width:100%;margin:8px 0 0;}' +
      '#' + ROOT_ID + ' .RoImpr-deps-button{display:inline-flex;align-items:center;gap:6px;height:48px;padding:0 12px;border:1px solid var(--color-stroke-default,rgba(128,128,128,.4));border-radius:var(--radius-medium,8px);background:var(--color-surface-100,rgba(128,128,128,.14));color:var(--color-content-emphasis,inherit);font:600 13px/1 "Builder Sans","Helvetica Neue",Arial,sans-serif;cursor:pointer;transition:background-color .12s,border-color .12s;}' +
      '#' + ROOT_ID + ' .RoImpr-deps-button:hover,#' + ROOT_ID + ' .RoImpr-deps-button[aria-expanded="true"]{background:var(--color-state-hover,rgba(128,128,128,.26));}' +
      '#' + ROOT_ID + ' .RoImpr-deps-button:focus-visible{outline:2px solid var(--color-system-emphasis,currentColor);outline-offset:2px;}' +
      '#' + ROOT_ID + ' .RoImpr-deps-button svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex:0 0 auto;}' +
      '#' + PANEL_ID + '{position:absolute;top:calc(100% + 8px);left:0;z-index:1;overflow:auto;box-sizing:border-box;width:max-content;max-width:min(94vw,960px);max-height:80vh;padding:8px;background:var(--color-surface-100,#25272d);color:var(--color-content-standard,#f7f7f8);border:1px solid var(--color-divider,#3b3d43);border-radius:var(--radius-medium,8px);font:inherit;}' +
      '#' + PANEL_ID + '[hidden]{display:none;}' +
      '#' + PANEL_ID + ' .RoImpr-deps-header{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:10px;font-size:15px;font-weight:600;}' +
      '#' + PANEL_ID + ' .RoImpr-deps-status{padding:8px 2px;color:var(--color-content-muted,#b8b8bd);font-size:14px;}' +
      '#' + PANEL_ID + ' .RoImpr-deps-status[hidden],#' + PANEL_ID + ' .RoImpr-deps-retry[hidden],#' + PANEL_ID + ' .RoImpr-deps-more[hidden]{display:none;}' +
      '#' + PANEL_ID + ' .RoImpr-deps-list{display:flex;flex-wrap:wrap;gap:12px;margin:0;padding:0;list-style:none;align-items:flex-start;}' +
      '#' + PANEL_ID + ' .RoImpr-deps-row{display:flex;flex:0 0 150px;width:150px;flex-direction:column;align-items:center;gap:8px;min-width:0;font-size:13px;text-align:center;}' +
      '#' + PANEL_ID + ' .RoImpr-deps-row:nth-child(odd){background:var(--color-state-rest,rgba(255,255,255,.035));}' +
      '#' + PANEL_ID + ' .RoImpr-deps-id{color:var(--color-content-muted,#b8b8bd);font-size:13px;font-variant-numeric:tabular-nums;overflow-wrap:anywhere;}' +
      '#' + PANEL_ID + ' .RoImpr-deps-thumb-wrap{position:relative;display:grid;place-items:center;flex:0 0 150px;width:150px;height:150px;max-width:100%;overflow:hidden;border-radius:8px;background:var(--color-surface-300,rgba(128,128,128,.15));}' +
      '#' + PANEL_ID + ' .RoImpr-deps-thumb{display:block;width:150px;height:150px;max-width:100%;object-fit:contain;}' +
      '#' + PANEL_ID + ' .RoImpr-deps-thumb[hidden]{display:none;}' +
      '#' + PANEL_ID + ' .RoImpr-deps-thumb-placeholder{padding:8px;color:var(--color-content-muted,#aaa);font-size:12px;text-align:center;}' +
      '#' + PANEL_ID + ' .RoImpr-deps-thumb-placeholder[hidden]{display:none;}' +
      '#' + PANEL_ID + ' .RoImpr-deps-info{display:grid;gap:5px;width:100%;min-width:0;}' +
      '#' + PANEL_ID + ' .RoImpr-deps-name{font-size:14px;font-weight:600;line-height:1.35;overflow-wrap:anywhere;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;}' +
      '#' + PANEL_ID + ' .RoImpr-deps-bundles{display:grid;gap:6px;margin:0 0 10px;padding:8px 10px;border:1px solid var(--color-divider,#3b3d43);border-radius:6px;background:var(--color-state-rest,rgba(255,255,255,.035));}' +
      '#' + PANEL_ID + ' .RoImpr-deps-bundles[hidden]{display:none;}' +
      '#' + PANEL_ID + ' .RoImpr-deps-bundle-heading{font-size:13px;font-weight:600;}' +
      '#' + PANEL_ID + ' .RoImpr-deps-bundle-link{color:var(--color-content-link,#6da9ff);font-size:13px;text-decoration:none;overflow-wrap:anywhere;}' +
      '#' + PANEL_ID + ' .RoImpr-deps-bundle-link:hover{text-decoration:underline;}' +
      '#' + PANEL_ID + ' .RoImpr-deps-bundle-meta{color:var(--color-content-muted,#b8b8bd);font-size:12px;overflow-wrap:anywhere;}' +
      '#' + PANEL_ID + ' .RoImpr-deps-bundle-status{color:var(--color-content-muted,#b8b8bd);font-size:12px;}' +
      '#' + PANEL_ID + ' .RoImpr-deps-actions{display:flex;gap:8px;margin-top:8px;}'
      '#' + PANEL_ID + ' .RoImpr-deps-actions[hidden]{display:none;}' +
      '#' + PANEL_ID + ' .RoImpr-deps-action{padding:6px 9px;border-radius:var(--radius-small,4px);font:inherit;font-size:13px;cursor:pointer;}' +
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
    if (type === 'lua' || type.includes('script')) return 'Script';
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
    if (!type) type = 'Other';
    const nameCandidates = [value.name, value.assetName, value.childAssetName, value.dependency?.name, value.asset?.name];
    const name = nameCandidates.find(candidate => typeof candidate === 'string' && candidate.trim())?.trim() || '';
    return { id, type, name, key: type + ':' + id };
  }

  function normalizeRows(resultRows) {
    if (!Array.isArray(resultRows)) {
      catalogDependenciesDebug('normalizer-invalid-input', {
        inputType: resultRows === null ? 'null' : typeof resultRows
      });
      return [];
    }
    const normalized = resultRows.map(dependencyRow).filter(Boolean);
    catalogDependenciesDebug('normalizer-summary', {
      rawCount: resultRows.length,
      normalizedCount: normalized.length,
      droppedCount: resultRows.length - normalized.length,
      typeCounts: normalized.reduce((counts, row) => {
        counts[row.type] = (counts[row.type] || 0) + 1;
        return counts;
      }, {})
    });
    if (resultRows.length && !normalized.length) {
      catalogDependenciesDebug('normalizer-dropped-every-entry', {
        sampleCount: Math.min(resultRows.length, 10),
        rawEntries: resultRows.slice(0, 10)
      });
    }
    return normalized;
  }

  // --------------------------------------------------
  // THUMBNAILS
  // --------------------------------------------------

  function validThumbnailUrl(value) {
    if (typeof value !== 'string') return false;

    try {
      const url = new URL(value);
      return url.protocol === 'https:' &&
        (url.hostname === 'rbxcdn.com' || url.hostname.endsWith('.rbxcdn.com'));
    } catch {
      return false;
    }
  }

  async function loadThumbnails(entries) {
    const ids = [...new Set(entries.map(entry => entry.id))]
      .filter(id => !thumbnailStates.has(id));

    catalogDependenciesDebug('thumbnail-loading-start', {
      entryCount: entries.length,
      uniqueUncachedIds: ids.length
    });
    if (!ids.length) return;

    const revision = routeRevision;
    const requestedAssetId = assetId;

    for (const id of ids) {
      thumbnailStates.set(id, 'loading');
    }

    render();

    for (let i = 0; i < ids.length; i += THUMBNAIL_BATCH_SIZE) {
      let pending = ids.slice(i, i + THUMBNAIL_BATCH_SIZE);

      for (let attempt = 0; attempt <= THUMBNAIL_RETRIES && pending.length; attempt++) {
        if (revision !== routeRevision || requestedAssetId !== assetId) return;

        try {
          const params = new URLSearchParams({
            assetIds: pending.join(','),
            size: '150x150',
            format: 'Png',
            isCircular: 'false'
          });

          const response = await fetch(
            'https://thumbnails.roblox.com/v1/assets?' + params.toString(),
            { method: 'GET', credentials: 'omit', headers: { Accept: 'application/json' } }
          );

          catalogDependenciesDebug('thumbnail-http-response', {
            status: response.status,
            ok: response.ok,
            requestedCount: pending.length,
            contentType: response.headers.get('content-type') || ''
          });
          if (!response.ok) {
            throw new Error('Thumbnail request failed: ' + response.status);
          }

          const result = await response.json();
          const items = Array.isArray(result.data) ? result.data : [];
          catalogDependenciesDebug('thumbnail-payload-summary', {
            topLevelKeys: result && typeof result === 'object' ? Object.keys(result) : [],
            dataCount: items.length,
            imageUrlCount: items.filter(item => validThumbnailUrl(item?.imageUrl)).length,
            states: items.reduce((counts, item) => {
              const state = String(item?.state ?? 'missing');
              counts[state] = (counts[state] || 0) + 1;
              return counts;
            }, {})
          });
          const results = new Map(items.map(item => [String(item.targetId), item]));
          const retry = [];

          for (const id of pending) {
            const item = results.get(id);
            const imageUrl = item?.imageUrl;

            if (validThumbnailUrl(imageUrl)) {
              thumbnailUrls.set(id, imageUrl);
              thumbnailStates.set(id, 'loaded');
            } else if (attempt < THUMBNAIL_RETRIES && (!item || item.state === 'Pending')) {
              retry.push(id);
            } else {
              thumbnailStates.set(id, 'missing');
            }
          }

          pending = retry;

        } catch (error) {
          catalogDependenciesDebug('thumbnail-attempt-failed', {
            attempt: attempt + 1,
            maxAttempts: THUMBNAIL_RETRIES + 1,
            errorName: error?.name || 'Error',
            errorMessage: error?.message || String(error)
          });
          if (attempt === THUMBNAIL_RETRIES) {
            for (const id of pending) {
              thumbnailStates.set(id, 'missing');
            }
            pending = [];
            console.warn('[RoImpr] Thumbnail request failed:', error);
          }
        }

        if (pending.length && attempt < THUMBNAIL_RETRIES) {
          await new Promise(resolve => setTimeout(resolve, 600 * (attempt + 1)));
        }
      }

      for (const id of pending) {
        thumbnailStates.set(id, 'missing');
      }
    }

    if (revision === routeRevision && requestedAssetId === assetId) {
      render();
    }
  }

  async function loadAssetNames(entries) {
    for (const entry of entries) {
      if (entry.name) {
        assetNames.set(entry.id, entry.name);
        assetNameStates.set(entry.id, 'loaded');
      }
    }

    const ids = [...new Set(entries.map(entry => entry.id))]
      .filter(id => !assetNameStates.has(id));
    if (!ids.length) return;

    const revision = routeRevision;
    const requestedAssetId = assetId;
    for (const id of ids) assetNameStates.set(id, 'loading');
    render();

    try {
      const response = await chrome.runtime.sendMessage({
        type: ASSET_NAMES_REQUEST_TYPE,
        assetIds: ids
      });

      if (revision !== routeRevision || requestedAssetId !== assetId) return;
      const names = response?.ok === true && response.names && typeof response.names === 'object'
        ? response.names
        : {};

      for (const id of ids) {
        const name = typeof names[id] === 'string' ? names[id].trim() : '';
        if (name) {
          assetNames.set(id, name);
          assetNameStates.set(id, 'loaded');
        } else {
          assetNameStates.set(id, 'missing');
        }
      }
    } catch {
      if (revision !== routeRevision || requestedAssetId !== assetId) return;
      for (const id of ids) assetNameStates.set(id, 'missing');
    }

    if (revision === routeRevision && requestedAssetId === assetId) render();
  }

  async function loadParentBundles() {
    if (bundleLookupState === 'loading' || bundleLookupState === 'loaded' || !assetId) return;
    bundleLookupState = 'loading';
    bundleLookupMessage = '';
    render();

    const revision = routeRevision;
    const requestedAssetId = assetId;
    try {
      const response = await chrome.runtime.sendMessage({
        type: ASSET_BUNDLES_REQUEST_TYPE,
        assetId: requestedAssetId
      });
      if (revision !== routeRevision || requestedAssetId !== assetId) return;
      if (response?.ok !== true || !Array.isArray(response.bundles)) {
        bundleLookupState = 'error';
        bundleLookupMessage = response?.message || 'Bundle lookup unavailable.';
      } else {
        parentBundles = response.bundles.filter((bundle) =>
          /^\\d{1,20}$/.test(String(bundle?.id || '')) &&
          Number.isSafeInteger(Number(bundle.id))
        );
        bundleLookupState = 'loaded';
      }
    } catch {
      if (revision !== routeRevision || requestedAssetId !== assetId) return;
      bundleLookupState = 'error';
      bundleLookupMessage = 'Bundle lookup unavailable.';
    }
    if (revision === routeRevision && requestedAssetId === assetId) render();
  }

  function renderParentBundles(section) {
    section.replaceChildren();
    section.hidden = true;

    if (bundleLookupState === 'idle') return;
    if (bundleLookupState === 'loading') {
      section.hidden = false;
      section.append(createElement('span', 'RoImpr-deps-bundle-status', 'Checking original bundle…'));
      return;
    }
    if (bundleLookupState === 'error') {
      section.hidden = false;
      section.append(createElement('span', 'RoImpr-deps-bundle-status', bundleLookupMessage));
      return;
    }
    if (!parentBundles.length) return;

    section.hidden = false;
    section.append(createElement('span', 'RoImpr-deps-bundle-heading',
      parentBundles.length === 1 ? 'Original bundle' : 'Containing bundles'));
    for (const bundle of parentBundles) {
      const row = createElement('div', 'RoImpr-deps-bundle');
      const link = createElement('a', 'RoImpr-deps-bundle-link', bundle.name || 'Open Roblox bundle');
      link.href = 'https://www.roblox.com/bundles/' + encodeURIComponent(bundle.id);
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.setAttribute('aria-label', 'Open original Roblox bundle ' + bundle.id);
      const meta = createElement('span', 'RoImpr-deps-bundle-meta',
        (bundle.bundleType ? bundle.bundleType + ' · ' : '') + 'Bundle ID: ' + bundle.id);
      row.append(link, meta);
      section.append(row);
    }
  }

  function createThumbnail(entry) {


    const wrapper = createElement('div', 'RoImpr-deps-thumb-wrap');
    const image = document.createElement('img');
    image.className = 'RoImpr-deps-thumb';
    image.alt = entry.type + ' dependency thumbnail';
    image.loading = 'eager'; // lazy images inside a hidden element never load
    image.decoding = 'async';
    image.referrerPolicy = 'no-referrer';
    image.hidden = true;

    const state = thumbnailStates.get(entry.id);
    const imageUrl = thumbnailUrls.get(entry.id);

    const fallbackUrl = state === 'missing' && !imageUrl && entry.type === 'Texture'
      ? 'https://assetdelivery.roblox.com/v1/asset/?id=' + encodeURIComponent(entry.id) : '';
    let placeholderText = 'Preview';
    if (state === 'loading' || imageUrl) placeholderText = 'Loading…';
    else if (state === 'missing') placeholderText = fallbackUrl ? 'Loading…' : 'No preview';

    const placeholder = createElement('span', 'RoImpr-deps-thumb-placeholder', placeholderText);

    image.addEventListener('load', () => {
      image.hidden = false;
      placeholder.hidden = true;
    });

    image.addEventListener('error', () => {
      image.hidden = true;
      placeholder.hidden = false;
      placeholder.textContent = 'Unavailable';
    });

    wrapper.append(image, placeholder);

    if (imageUrl || fallbackUrl) image.src = imageUrl || fallbackUrl;

    return wrapper;
  }

  // --------------------------------------------------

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
    if (!button || !panel) {
      catalogDependenciesDebug('toggle-missing-elements', {
        hasRoot: Boolean(root),
        hasButton: Boolean(button),
        hasPanel: Boolean(panel)
      });
      return;
    }
    panel.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
    catalogDependenciesDebug('dropdown-toggle', {
      open,
      assetId,
      loaded,
      loading,
      rowCount: rows.length
    });
    if (open && !loaded && !loading) loadPage('');
    if (open) loadParentBundles();
  }

  function render() {
    if (!root || !root.isConnected) return;
    const panel = root.querySelector('#' + PANEL_ID);
    const bundleSection = panel.querySelector('.RoImpr-deps-bundles');
    const status = panel.querySelector('.RoImpr-deps-status');
    const list = panel.querySelector('.RoImpr-deps-groups');
    renderParentBundles(bundleSection);
    const more = panel.querySelector('.RoImpr-deps-more');
    const retry = panel.querySelector('.RoImpr-deps-retry');
    const groups = new Map(TYPE_ORDER.map((type) => [type, []]));

    for (const row of rows) {
      if (groups.has(row.type)) groups.get(row.type).push(row);
    }
    list.replaceChildren();
    if (rows.length) {
      const ul = createElement('ul', 'RoImpr-deps-list');
      for (const type of TYPE_ORDER) {
        for (const entry of groups.get(type)) {
          const li = createElement('li', 'RoImpr-deps-row');
          const info = createElement('div', 'RoImpr-deps-info');
          const name = entry.name || assetNames.get(entry.id) ||
            (assetNameStates.get(entry.id) === 'loading' ? 'Loading asset name…' : 'Asset name unavailable');
          info.append(
            createElement('span', 'RoImpr-deps-name', name),
            createElement('span', 'RoImpr-deps-id', 'ID: ' + entry.id)
          );
          li.append(createThumbnail(entry), info);
          ul.appendChild(li);
        }
      }
      list.appendChild(ul);
    }

    const noRows = loaded && rows.length === 0 && !errorMessage && !loading && !hasMore;
    const statusText = errorMessage ||
      (loading ? (rows.length ? 'Loading more dependencies…' : 'Loading dependencies…') :
        (noRows ? 'No dependencies found.' : ''));
    status.textContent = statusText;
    status.hidden = !statusText;
    retry.hidden = !errorMessage;
    more.hidden = !hasMore || Boolean(errorMessage);
    panel.querySelector('.RoImpr-deps-actions').hidden = more.hidden && retry.hidden;
    more.disabled = loading;
    more.textContent = loading ? 'Loading…' : 'Load more';
    catalogDependenciesDebug('render', {
      assetId,
      rowCount: rows.length,
      groupCounts: Object.fromEntries([...groups.entries()].map(([type, entries]) => [type, entries.length]).filter(([, count]) => count > 0)),
      loading,
      loaded,
      hasMore,
      hasError: Boolean(errorMessage),
      panelConnected: panel.isConnected,
      panelHidden: panel.hidden
    });
  }

  async function loadPage(pageToken) {
    if (loading || !assetId) return;
    loading = true;
    errorMessage = '';
    retryToken = pageToken || '';
    render();

    const revision = routeRevision;
    const requestedAssetId = assetId;
    const debugRequestId = createDebugRequestId();
    let response = null;
    let requestError = '';

    catalogDependenciesDebug('request-send', {
      requestId: debugRequestId,
      assetId: requestedAssetId,
      pageTokenPresent: Boolean(pageToken),
      pageTokenLength: pageToken ? pageToken.length : 0,
      routeRevision: revision
    });
    try {
      response = await chrome.runtime.sendMessage({
        type: REQUEST_TYPE,
        assetId: requestedAssetId,
        debugRequestId,
        ...(pageToken ? { pageToken } : {})
      });
      catalogDependenciesDebug('message-response-received', {
        requestId: debugRequestId,
        responseType: response === null ? 'null' : Array.isArray(response) ? 'array' : typeof response,
        responseKeys: response && typeof response === 'object' ? Object.keys(response) : [],
        ok: response?.ok,
        status: response?.status,
        resultsType: Array.isArray(response?.results) ? 'array' : typeof response?.results,
        resultCount: Array.isArray(response?.results) ? response.results.length : null,
        hasMore: response?.hasMore === true,
        firstResults: Array.isArray(response?.results) ? response.results.slice(0, 5) : null,
        message: response?.message || ''
      });
    } catch (error) {
      requestError = error?.message || String(error);
      catalogDependenciesDebug('message-send-rejected', {
        requestId: debugRequestId,
        errorName: error?.name || 'Error',
        errorMessage: requestError
      });
      console.error('[RoImpr] Dependency request error:', error);
    }

    if (revision !== routeRevision || requestedAssetId !== assetId) {
      catalogDependenciesDebug('response-discarded-stale-route', {
        requestId: debugRequestId,
        requestedAssetId,
        currentAssetId: assetId,
        requestRevision: revision,
        currentRevision: routeRevision
      });
      return;
    }
    loading = false;
    loaded = true;
    if (!response || typeof response !== 'object') {
      catalogDependenciesDebug('message-response-invalid', {
        requestId: debugRequestId,
        requestError,
        response
      });
      errorMessage = requestError || 'The extension did not return a dependency response.';
      hasMore = Boolean(nextPageToken);
      render();
      return;
    }

    if (response.ok !== true) {
      const status = Number(response.status) || 0;
      catalogDependenciesDebug('message-response-not-ok', {
        requestId: debugRequestId,
        status,
        message: response.message || '',
        responseKeys: Object.keys(response)
      });
      errorMessage = response.message ||
        (status ? 'Roblox returned an HTTP ' + status + ' response.' : 'The dependency request failed.');
      hasMore = Boolean(nextPageToken);
      render();
      return;
    }

    if (!Array.isArray(response.results)) {
      catalogDependenciesDebug('message-response-invalid-results', {
        requestId: debugRequestId,
        status: response.status,
        keys: Object.keys(response),
        resultsType: typeof response.results
      });
      errorMessage = 'Roblox returned a dependency response without a results list.';
      hasMore = Boolean(nextPageToken);
      render();
      return;
    }

    catalogDependenciesDebug('raw-results-received', {
      requestId: debugRequestId,
      rawCount: response.results.length,
      firstResults: response.results.slice(0, 10)
    });
    const incoming = normalizeRows(response.results);
    const addedRows = [];

    for (const row of incoming) {
      if (rowKeys.has(row.key)) continue;
      rowKeys.add(row.key);
      rows.push(row);
      addedRows.push(row);
    }

    hasMore = response.hasMore === true && typeof response.nextPageToken === 'string' && response.nextPageToken.length > 0;
    nextPageToken = hasMore ? response.nextPageToken : '';
    retryToken = '';
    catalogDependenciesDebug('page-accepted', {
      requestId: debugRequestId,
      rawCount: response.results.length,
      normalizedCount: incoming.length,
      addedCount: addedRows.length,
      duplicateCount: incoming.length - addedRows.length,
      totalUniqueRows: rows.length,
      hasMore,
      nextPageTokenPresent: Boolean(nextPageToken),
      categoryCounts: rows.reduce((counts, row) => {
        counts[row.type] = (counts[row.type] || 0) + 1;
        return counts;
      }, {})
    });
    render();

    // Fetch previews and display names for newly discovered dependencies.
    if (addedRows.length) {
      loadThumbnails(addedRows);
      loadAssetNames(addedRows);
    }
  }

  function createRoot(mountPoint) {
    installStyles();
    const wrapper = createElement('div', 'RoImpr-item-dependencies-anchor');
    wrapper.id = ROOT_ID;
    wrapper.dataset.assetId = assetId;
    wrapper.style.position = 'relative';

    const button = createElement('button', 'RoImpr-deps-button');
    button.type = 'button';
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-controls', PANEL_ID);
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('viewBox', '0 0 24 24');
    icon.setAttribute('aria-hidden', 'true');
    const iconPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    iconPath.setAttribute('d', 'M12 3 3 7.5 12 12l9-4.5L12 3Zm-9 9 9 4.5 9-4.5M3 16.5 12 21l9-4.5');
    icon.appendChild(iconPath);
    button.append(icon, createElement('span', '', 'Dependencies'));
    button.addEventListener('click', () => {
      const panel = wrapper.querySelector('#' + PANEL_ID);
      catalogDependenciesDebug('button-click', {
        assetId,
        panelFound: Boolean(panel),
        currentlyHidden: panel?.hidden ?? null
      });
      if (panel) setOpen(panel.hidden);
    });

    const panel = createElement('div');
    panel.id = PANEL_ID;
    panel.hidden = true;
    panel.setAttribute('role', 'region');
    panel.setAttribute('aria-label', 'Catalog item dependencies');

    const bundleSection = createElement('div', 'RoImpr-deps-bundles');
    bundleSection.hidden = true;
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
    panel.append(bundleSection, status, groups, actions);
    wrapper.append(button, panel);
    if (mountPoint.mode === 'after') {
      mountPoint.node.insertAdjacentElement('afterend', wrapper);
    } else if (mountPoint.mode === 'append') {
      mountPoint.node.appendChild(wrapper);
    } else {
      mountPoint.node.insertAdjacentElement('afterbegin', wrapper);
    }
    return wrapper;
  }

  function findMountPoint() {
    const favorites = document.getElementById('favorites-button');
    if (!favorites || !favorites.isConnected) return null;

    // Avoid mounting into a stale favorites widget during Roblox SPA navigation.
    const favoritesAssetId = String(favorites.getAttribute('data-asset-id') || '');
    if (favoritesAssetId !== assetId) return null;

    // Append inside #favorites-button, after its existing favorite control,
    // so Dependencies always appears directly underneath it.
    return { node: favorites, mode: 'append' };
  }

  function mount() {
    if (!assetId) {
      catalogDependenciesDebug('mount-skipped-no-catalog-asset');
      return false;
    }

    const mountPoint = findMountPoint();
    if (!mountPoint) {
      if (lastMissingMountAssetId !== assetId) {
        lastMissingMountAssetId = assetId;
        catalogDependenciesDebug('mount-waiting-for-item-details', {
          assetId,
          readyState: document.readyState,
          url: location.href,
          hasDocumentElement: Boolean(document.documentElement)
        });
      }
      return false;
    }

    lastMissingMountAssetId = '';
    if (root?.isConnected && mountNode === mountPoint.node &&
        mountMode === mountPoint.mode && root.dataset.assetId === assetId) {
      return true;
    }

    root?.remove();
    mountNode = mountPoint.node;
    mountMode = mountPoint.mode;
    root = createRoot(mountPoint);
    catalogDependenciesDebug('mount-complete', {
      assetId,
      mountMode,
      mountTag: mountNode.tagName,
      mountClass: typeof mountNode.className === 'string' ? mountNode.className : '',
      mountTestId: mountNode.getAttribute('data-testid') || '',
      rootConnected: root.isConnected
    });
    render();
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
      catalogDependenciesDebug('route-change', {
        previousAssetId: assetId,
        nextAssetId: nextId,
        path: location.pathname
      });
      routeRevision++;
      assetId = nextId;
      root?.remove();
      root = null;
      mountNode = null;
      mountMode = '';
      loading = false;
      loaded = false;
      hasMore = false;
      nextPageToken = '';
      retryToken = '';
      errorMessage = '';
      rows = [];
      rowKeys = new Set();

      // Clear previous catalog item's thumbnails.
      thumbnailUrls.clear();
      thumbnailStates.clear();
      assetNames.clear();
      assetNameStates.clear();
      parentBundles = [];
      bundleLookupState = 'idle';
      bundleLookupMessage = '';
    }
    if (assetId) mount();
  }

  function scheduleMount() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      checkRoute();
      const mountPoint = assetId ? findMountPoint() : null;
      if (assetId && (!root?.isConnected || !mountPoint ||
          mountPoint.node !== mountNode || mountPoint.mode !== mountMode)) mount();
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
  catalogDependenciesDebug('script-initialized', {
    build: 'catalog-dependencies-standalone-mount-2026-12-13',
    url: location.href,
    path: location.pathname,
    readyState: document.readyState,
    runtimeIdAvailable: Boolean(chrome?.runtime?.id),
    sendMessageAvailable: typeof chrome?.runtime?.sendMessage === 'function'
  });
  checkRoute();
})();
