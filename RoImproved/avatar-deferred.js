(() => {
  'use strict';
  const KEY = '__roImprAvatarDeferred';
  if (window[KEY]) return;
  window[KEY] = true;

  const AVATAR = 'https://avatar.roblox.com';
  const THUMBS = 'https://thumbnails.roblox.com';
  const DELAY_MS = 0;
  const KNOWN = ['UpdateAssets', 'UpdateBodyColors', 'UpdateScales', 'UpdateBackground', 'UpdatePlayerAvatarType'];
  const nativeFetch = window.fetch;
  const owned = new Set();
  const info = new Map();
  let server = null;
  let serverPromise = null;
  let draft = null;
  let dirty = false;
  let applying = false;
  let csrf = '';
  let timer = 0;
  let renderToken = 0;
  let preview = { state: 'idle', url: '', error: '' };
  let preview3d = '';
  let support3d = true;
  let hard3d = 0;
  let lastFlat = { key: '', url: '' };
  let hold = false;
  let baseImage = '';
  let base3d = '';
  let shown = '';
  let shown3d = '';
  const cache = new Map();
  let note = '';
  let bar = null;
  let observer = null;
  let frame = 0;

  const clone = (value) => JSON.parse(JSON.stringify(value));
  const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const userId = () => document.querySelector('meta[name="user-data"]')?.dataset.userid || '';
  const hex = (value) => String(value || '').replace('#', '').toUpperCase();

  // ---------- models ----------
  function remember(asset) {
    const id = String(asset?.id ?? '');
    if (!/^\d{1,20}$/.test(id)) return;
    info.set(id, { ...info.get(id), ...Object.fromEntries(Object.entries({
      name: asset.name, assetType: asset.assetType, currentVersionId: asset.currentVersionId
    }).filter(([, v]) => v != null)) });
  }

  function normalizeServer(payload) {
    const model = payload?.avatarModel;
    if (!Array.isArray(model?.assets)) return null;
    model.assets.forEach((asset) => { owned.add(String(asset.id)); remember(asset); });
    return {
      assets: model.assets.map((a) => ({ id: String(a.id), meta: a.meta || null })),
      bodyColors: { ...model.bodyColors },
      scales: { ...model.scales },
      playerAvatarType: model.playerAvatarType || 'R15',
      background: payload?.avatarConfigurations?.background?.backgroundAsset?.id ?? null
    };
  }

  async function ensureServer() {
    if (server) return server;
    if (!serverPromise) {
      const url = `${AVATAR}/v4/avatar?${[0, 1, 2, 3, 4, 5].map((n) => `selectionTypes=${n}`).join('&')}`;
      serverPromise = nativeFetch(url, { credentials: 'include', cache: 'no-store', headers: { Accept: 'application/json' } })
        .then((res) => res.json()).then((payload) => { server = normalizeServer(payload); return server; })
        .catch(() => null).finally(() => { serverPromise = null; });
    }
    return serverPromise;
  }

  const num = (v) => Math.round(Number(v) * 1000) / 1000;
  const vec = (v, fallback) => [num(v?.X ?? fallback), num(v?.Y ?? fallback), num(v?.Z ?? fallback)];
  function metaKey(meta) {
    if (!meta) return null;
    const key = [vec(meta.position, 0), vec(meta.rotation, 0), vec(meta.scale, 1), meta.order ?? null];
    const plain = key[0].every((n) => n === 0) && key[1].every((n) => n === 0) && key[2].every((n) => n === 1) && key[3] === null;
    return plain ? null : key;
  }
  function assetKey(list) {
    return JSON.stringify(list.map((a) => [String(a.id), metaKey(a.meta)]).sort());
  }
  const colorKey = (c) => JSON.stringify(['headColor', 'torsoColor', 'rightArmColor', 'leftArmColor', 'rightLegColor', 'leftLegColor'].map((k) => hex(c?.[k])));
  const scaleKey = (s) => JSON.stringify(['height', 'width', 'head', 'depth', 'proportion', 'bodyType'].map((k) => (s?.[k] == null ? null : num(s[k]))));

  function changes(next) {
    return {
      assets: assetKey(next.assets) !== assetKey(server.assets),
      bodyColors: colorKey(next.bodyColors) !== colorKey(server.bodyColors),
      scales: scaleKey(next.scales) !== scaleKey(server.scales),
      playerAvatarType: next.playerAvatarType !== server.playerAvatarType,
      background: next.background !== server.background
    };
  }

  // ---------- network ----------
  async function send(method, url, body) {
    let res;
    for (let attempt = 0; attempt < 2; attempt++) {
      res = await nativeFetch(url, {
        method, credentials: 'include', cache: 'no-store', body: JSON.stringify(body),
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(csrf ? { 'x-csrf-token': csrf } : {}) }
      });
      const token = res.headers.get('x-csrf-token');
      if (res.status === 403 && token && token !== csrf) { csrf = token; continue; }
      break;
    }
    return res;
  }

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  async function renderOnce(type, definition, token, attempts) {
    const body = { thumbnailConfig: { thumbnailId: 1, thumbnailType: type, size: '420x420' }, avatarDefinition: definition };
    let last = '';
    for (let attempt = 0; attempt < attempts; attempt++) {
      if (attempt) await sleep(attempt < 8 ? 450 : 1000);
      if (token !== renderToken) return null;
      try {
        const res = await send('POST', `${AVATAR}/v1/avatar/render`, body);
        const payload = await res.json().catch(() => null);
        const url = payload?.imageUrl || payload?.imageUri || '';
        if (res.ok && /^https:\/\//.test(url) && (!payload.state || payload.state === 'Completed')) return { url };
        last = payload?.errors?.[0]?.message || payload?.errorMessage || `HTTP ${res.status}${payload?.state ? ` ${payload.state}` : ''}`;
        if (res.status === 429) await sleep(3000);
        if (res.status >= 400 && res.status < 500 && res.status !== 429 && attempt >= 1) break;
      } catch (error) {
        last = error?.message || 'Network error.';
      }
    }
    return { error: last };
  }

  const currentMode = () => (document.querySelector('#UserAvatar .thumbnail-3d-container') ? '3d' : '2d');
  let armed = false;
  let rendering = -1;
  let modeError = '';
  let lastApplied = '';
  let reloading = false;
  let fresh3d = false;
  let polled3d = false;
  const backgrounds = new Map();
  let served3dAt = 0;
  let refetchedAt = 0;
  const failed = new Set();

  function definitionOf() {
    return {
      assets: draft.assets.map((a) => ({ id: Number(a.id), ...info.get(a.id), ...(a.meta ? { meta: a.meta } : {}) })),
      bodyColors: Object.fromEntries(Object.entries(draft.bodyColors).map(([k, v]) => [k, hex(v)])),
      scales: draft.scales,
      playerAvatarType: { playerAvatarType: draft.playerAvatarType }
    };
  }

  // Renders only the view that is on screen (2D image or 3D model); the other one is made on demand.
  async function renderMode() {
    if (!draft || !armed || reloading || rendering === renderToken) return;
    const token = renderToken;
    const mode = currentMode();
    const key = JSON.stringify([assetKey(draft.assets), colorKey(draft.bodyColors), scaleKey(draft.scales), draft.playerAvatarType]);
    const entry = cache.get(key) || {};
    cache.set(key, entry);
    const field = mode === '2d' ? 'flat' : 'solid';
    const marker = `${token}:${mode}`;
    if (!entry[field]) {
      if (failed.has(key + mode) || (mode === '3d' && !support3d)) return;
      rendering = token;
      modeError = '';
      if (mode === '2d') preview = { state: 'rendering', url: '', error: '' };
      ui();
      let result = await renderOnce(mode, definitionOf(), token, 24);
      if (mode === '2d' && result?.url && result.url === lastFlat.url && key !== lastFlat.key) {
        await sleep(1500);
        if (token === renderToken) result = (await renderOnce('2d', definitionOf(), token, 3)) || result;
      }
      if (rendering === token) rendering = -1;
      if (!result || token !== renderToken) return;
      if (result.url) {
        entry[field] = result.url;
        if (mode === '2d') lastFlat = { key, url: result.url }; else hard3d = 0;
      } else {
        failed.add(key + mode);
        if (mode === '3d') {
          modeError = `3D preview failed: ${result.error}`;
          if (/HTTP 4(?!29)\d\d/.test(result.error) && ++hard3d >= 3) support3d = false;
        } else {
          preview = { state: 'error', url: '', error: `Preview failed: ${result.error}` };
        }
        ui();
        return;
      }
    }
    if (lastApplied === marker) return;
    lastApplied = marker;
    if (mode === '2d') {
      preview = { state: 'ready', url: entry.flat, error: '' };
      shown = entry.flat;
      ui();
    } else {
      preview3d = entry.solid;
      shown3d = entry.solid;
      fresh3d = true;
      const readyAt = Date.now();
      ui();
      setTimeout(() => {
        if (fresh3d && !polled3d && served3dAt < readyAt && currentMode() === '3d' && token === renderToken) reload3d();
      }, 1500);
    }
  }

  function schedule(delay = DELAY_MS) {
    clearTimeout(timer);
    renderToken++;
    armed = false;
    fresh3d = false;
    polled3d = false;
    modeError = '';
    failed.clear();
    preview = { state: 'waiting', url: '', error: '' };
    timer = setTimeout(settle, delay);
    ui();
  }

  // After the delay: render the draft, or, if every change was undone, show the saved avatar again.
  function settle() {
    if (draft) {
      armed = true;
      return renderMode();
    }
    preview = { state: 'ready', url: baseImage, error: '' };
    preview3d = base3d;
    shown = baseImage || shown;
    shown3d = base3d || shown3d;
    hold = false;
    window.postMessage({ __roImprDraftEvent: 'reset' }, location.origin);
    ui();
    reload3d();
  }

  function commit(next, source) {
    if (!baseImage) {
      const src = document.querySelector('#UserAvatar .thumbnail-2d-container img')?.src || '';
      if (/^https:\/\/[^/]*rbxcdn\.com\//.test(src)) baseImage = shown = src;
    }
    draft = Object.values(changes(next)).some(Boolean) ? next : null;
    dirty = Boolean(draft);
    hold = true;
    schedule(DELAY_MS);
    window.postMessage({ __roImprDraftEvent: 'changed', source }, location.origin);
  }

  function ownedError(assets) {
    const bad = assets.find((a) => !owned.has(String(a.id)));
    return bad ? `Item ${bad.id} is not owned, so it can't be previewed or applied.` : '';
  }

  function mergeAssets(assets) {
    return assets.map((a) => ({ id: String(a.id), meta: a.meta || null }));
  }

  // ---------- fetch hook ----------
  async function bodyText(input, init) {
    if (typeof init?.body === 'string') return init.body;
    if (input instanceof Request) return input.clone().text().catch(() => '');
    return '';
  }

  async function stage(input, init, args) {
    let body;
    try { body = JSON.parse(await bodyText(input, init)); } catch { return nativeFetch.apply(window, args); }
    const types = Array.isArray(body?.updateTypes) ? body.updateTypes : [];
    if (!types.length || types.some((t) => !KNOWN.includes(t)) || !await ensureServer()) return nativeFetch.apply(window, args);

    const model = body.avatarDefinition?.updateAvatarModel || {};
    const next = clone(draft || server);
    if (types.includes('UpdateAssets')) {
      const assets = Array.isArray(model.assets) ? model.assets : [];
      const error = ownedError(assets);
      if (error) return reply({ errors: [{ code: 0, message: error }] }, 400);
      next.assets = mergeAssets(assets);
    }
    if (types.includes('UpdateBodyColors') && model.bodyColors) next.bodyColors = { ...model.bodyColors };
    if (types.includes('UpdateScales') && model.scales) next.scales = { ...next.scales, ...model.scales };
    if (types.includes('UpdatePlayerAvatarType')) {
      const type = model.playerAvatarType?.playerAvatarType || model.playerAvatarType;
      if (typeof type === 'string') next.playerAvatarType = type;
    }
    if (types.includes('UpdateBackground')) {
      next.background = body.avatarDefinition?.updateAvatarConfig?.backgroundRequestModel?.id ?? null;
    }
    commit(next, 'native');
    return reply({ success: true, validation: null });
  }

  async function avatarBatch(input, init, args) {
    let items;
    try { items = JSON.parse(await bodyText(input, init)); } catch { return nativeFetch.apply(window, args); }
    const uid = userId();
    const mine = Array.isArray(items) ? items.filter((i) => i?.type === 'Avatar' && String(i.targetId) === uid) : [];
    if (!mine.length) return nativeFetch.apply(window, args);
    const image = preview.state === 'ready' ? preview.url : shown;
    if (!image) {
      // Nothing known yet: let the real (unchanged) avatar thumbnail through once and remember it.
      const res = await nativeFetch.apply(window, args);
      res.clone().json().then((payload) => {
        const own = (payload?.data || []).find((d) => String(d.requestId).startsWith(`Avatar:${uid}:`) && d.state === 'Completed' && d.imageUrl);
        if (own) baseImage = shown = own.imageUrl;
      }).catch(() => {});
      return res;
    }
    const state = 'Completed';
    const out = mine.map((i) => ({
      requestId: i.requestId, errorCode: 0, errorMessage: '', targetId: Number(i.targetId),
      state, imageUrl: image, version: 'TN3'
    }));
    const rest = items.filter((i) => !mine.includes(i));
    let data = [];
    if (rest.length) {
      const headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
      const res = await nativeFetch(`${THUMBS}/v1/batch`, { method: 'POST', credentials: 'include', headers, body: JSON.stringify(rest) });
      data = (await res.json().catch(() => null))?.data || [];
    }
    return reply({ data: [...data, ...out] });
  }

  function collect(url, res) {
    if (/^https:\/\/avatar\.roblox\.com\/v4\/avatar\?/.test(url) && !dirty) {
      refetchedAt = Date.now();
      res.clone().json().then((payload) => { server = normalizeServer(payload) || server; }).catch(() => {});
    } else if (/^https:\/\/avatar\.roblox\.com\/v1\/avatar-inventory\?/.test(url)) {
      res.clone().json().then((payload) => {
        for (const item of payload?.avatarInventoryItems || []) {
          if (item.availabilityStatus && item.availabilityStatus !== 'Available') continue;
          owned.add(String(item.itemId));
          remember({ id: item.itemId, name: item.itemName, assetType: { id: item.itemCategory?.itemSubType } });
        }
      }).catch(() => {});
    } else if (/^https:\/\/avatar\.roblox\.com\/v4\/outfits\/\d+\/details/.test(url)) {
      res.clone().json().then((payload) => {
        for (const asset of payload?.outfitModel?.assets || []) {
          if (asset.availabilityStatus && asset.availabilityStatus !== 'Available') continue;
          owned.add(String(asset.id));
          remember(asset);
        }
      }).catch(() => {});
    }
  }

  window.fetch = async function (input, init) {
    const args = arguments;
    let url = '';
    let method = 'GET';
    try {
      url = String(input instanceof Request ? input.url : input);
      method = String(init?.method || (input instanceof Request ? input.method : 'GET')).toUpperCase();
    } catch { return nativeFetch.apply(window, args); }
    if (method === 'PATCH' && /^https:\/\/avatar\.roblox\.com\/v4\/avatar\/?(?:\?|$)/.test(url)) return stage(input, init, args);
    if (hold && method === 'POST' && url.startsWith(`${THUMBS}/v1/batch`)) return avatarBatch(input, init, args);
    if (hold && method === 'GET' && /^https:\/\/thumbnails\.roblox\.com\/v1\/users\/avatar-3d\?/.test(url)) {
      polled3d = true;
      const waiting = draft && !fresh3d && support3d && !modeError;
      const image = fresh3d ? preview3d : shown3d || preview3d;
      if (waiting || image) {
        if (!waiting) served3dAt = Date.now();
        return reply({ targetId: Number(userId()), state: waiting ? 'Pending' : 'Completed', imageUrl: waiting ? '' : image, version: 'TN3' });
      }
    }
    const res = await nativeFetch.apply(window, args);
    try {
      if (method === 'GET') collect(url, res);
      else if (!hold && method === 'GET' && /^https:\/\/thumbnails\.roblox\.com\/v1\/users\/avatar-3d\?/.test(url)) {
        res.clone().json().then((payload) => { if (payload?.state === 'Completed' && payload.imageUrl) base3d = shown3d = payload.imageUrl; }).catch(() => {});
      } else if (!hold && method === 'POST' && url.startsWith(`${THUMBS}/v1/batch`)) {
        res.clone().json().then((payload) => {
          const mine = (payload?.data || []).find((d) => String(d.requestId).startsWith(`Avatar:${userId()}:`) && d.state === 'Completed' && d.imageUrl);
          if (mine) baseImage = shown = mine.imageUrl;
        }).catch(() => {});
      }
    } catch {}
    return res;
  };

  // ---------- apply / reset ----------
  async function apply() {
    if (!draft || applying) return;
    applying = true;
    note = 'Applying…';
    ui();
    try {
      const diff = changes(draft);
      const jobs = [];
      if (diff.bodyColors) jobs.push({ updateTypes: ['UpdateBodyColors'], avatarDefinition: { updateAvatarModel: { bodyColors: draft.bodyColors } } });
      if (diff.scales) jobs.push({ updateTypes: ['UpdateScales'], avatarDefinition: { updateAvatarModel: { scales: draft.scales } } });
      if (diff.playerAvatarType) jobs.push({ updateTypes: ['UpdatePlayerAvatarType'], avatarDefinition: { updateAvatarModel: { playerAvatarType: draft.playerAvatarType } } });
      if (diff.assets) {
        jobs.push({
          updateTypes: ['UpdateAssets'],
          avatarDefinition: { updateAvatarModel: { assets: draft.assets.map((a) => (a.meta ? { id: Number(a.id), meta: a.meta } : { id: Number(a.id) })) } }
        });
      }
      if (diff.background && draft.background != null) {
        jobs.push({ updateTypes: ['UpdateBackground'], avatarDefinition: { updateAvatarConfig: { backgroundRequestModel: { id: draft.background } } } });
      }
      for (const job of jobs) {
        const res = await send('PATCH', `${AVATAR}/v4/avatar`, job);
        const payload = await res.json().catch(() => null);
        if (!res.ok || payload?.success === false || payload?.errors?.length) {
          throw new Error(payload?.errors?.[0]?.message || `Roblox rejected the change (HTTP ${res.status}).`);
        }
      }
      server = clone(draft);
      draft = null;
      dirty = false;
      note = '';
      if (preview.state === 'ready') baseImage = preview.url;
      base3d = preview3d || shown3d || base3d;
      hold = false;
      window.postMessage({ __roImprDraftEvent: 'applied' }, location.origin);
    } catch (error) {
      note = error?.message || 'Could not apply changes.';
    } finally {
      applying = false;
      ui();
    }
  }

  // Reset: drop every pending change and show the saved avatar again. The editor's own state is rebuilt
  // by a client-side remount (no page reload); if that is not available we fall back to a reload.
  async function reset() {
    dirty = false;
    draft = null;
    hold = false;
    armed = false;
    clearTimeout(timer);
    renderToken++;
    preview = { state: 'ready', url: baseImage, error: '' };
    preview3d = base3d;
    shown = baseImage || shown;
    shown3d = base3d || shown3d;
    window.postMessage({ __roImprDraftEvent: 'reset' }, location.origin);
    ui();
    const router = window.next?.router;
    const started = Date.now();
    let synced = false;
    if (router?.replace) {
      try {
        router.replace(`${location.pathname}?roimpr=${started}`);
        for (let i = 0; i < 25 && !synced; i++) {
          await sleep(100);
          synced = refetchedAt >= started;
        }
        history.replaceState(history.state, '', location.pathname + location.hash);
      } catch {}
    }
    if (!synced) location.reload();
  }

  window.addEventListener('beforeunload', (event) => {
    if (!dirty) return;
    event.preventDefault();
    event.returnValue = '';
  });

  // ---------- UI ----------
  const STYLE = `html.RoImpr-hold .avatar-back{margin:0!important;border-radius:0!important;background-image:var(--roimpr-bg,none)!important;background-size:cover!important}
html.RoImpr-hold #UserAvatar *{transition:none!important;animation:none!important}
#UserAvatar [class*="spinner" i],#UserAvatar [class*="loading" i]{display:none!important}
#UserAvatar .thumbnail-2d-container,#UserAvatar .thumbnail-2d-container *{transition:none!important;animation:none!important}
#UserAvatar .thumbnail-2d-container img{opacity:1!important}
#RoImpr-avatar-bar{position:absolute;left:48px;bottom:12px;z-index:5;display:flex;flex-direction:column;align-items:flex-start;gap:6px}
#RoImpr-avatar-bar[hidden]{display:none}
#RoImpr-avatar-bar .msg[hidden]{display:none}
#RoImpr-avatar-bar .msg{max-width:260px;color:#fff;font-size:12px;text-shadow:0 1px 2px rgba(0,0,0,.8)}
#RoImpr-avatar-bar .row{display:flex;gap:8px}
#RoImpr-avatar-bar button{min-height:32px;padding:0 14px;border:0;border-radius:8px;color:#fff;font:600 14px inherit;cursor:pointer}
#RoImpr-avatar-bar .apply{background:#335fff}
#RoImpr-avatar-bar .reset{background:rgba(255,255,255,.18)}
#RoImpr-avatar-bar button:disabled{opacity:.5;cursor:default}`;

  function message() {
    return note || modeError || (preview.state === 'error' ? preview.error : '');
  }

  // Re-open the 3D viewer so it loads the model we just provided (only if it is currently showing).
  function reload3d() {
    const host = document.getElementById('UserAvatar');
    const toggle = host?.querySelector(':scope > button');
    if (!applying && toggle && host.querySelector('.thumbnail-3d-container') && toggle.textContent.trim() === '2D') {
      reloading = true;
      toggle.click();
      setTimeout(() => {
        toggle.click();
        setTimeout(() => { reloading = false; ui(); }, 400);
      }, 80);
    }
  }

  function ensureBar(host) {
    if (bar?.isConnected && bar.parentElement === host) return;
    bar = document.createElement('div');
    bar.id = 'RoImpr-avatar-bar';
    const msg = document.createElement('div');
    msg.className = 'msg';
    const row = document.createElement('div');
    row.className = 'row';
    const applyButton = document.createElement('button');
    applyButton.type = 'button';
    applyButton.className = 'apply';
    applyButton.textContent = 'Apply';
    applyButton.addEventListener('click', apply);
    const resetButton = document.createElement('button');
    resetButton.type = 'button';
    resetButton.className = 'reset';
    resetButton.textContent = 'Reset';
    resetButton.addEventListener('click', reset);
    row.append(applyButton, resetButton);
    bar.append(msg, row);
    host.appendChild(bar);
  }

  function showImage(url) {
    const img = document.querySelector('#UserAvatar .thumbnail-2d-container img');
    if (!url || !img || img.src === url) return;
    const probe = new Image();
    probe.src = url;
    (probe.decode ? probe.decode() : Promise.resolve()).catch(() => {}).then(() => {
      const current = document.querySelector('#UserAvatar .thumbnail-2d-container img');
      if (current && (preview.state === 'ready' ? preview.url : shown) === url && current.src !== url) {
        current.removeAttribute('srcset');
        current.src = url;
      }
    });
  }

  async function applyBackground() {
    const id = (draft || server)?.background;
    const root = document.documentElement;
    if (!hold || !id) { root.classList.remove('RoImpr-hold'); return; }
    root.classList.add('RoImpr-hold');
    if (!backgrounds.has(id)) {
      backgrounds.set(id, '');
      try {
        const res = await send('POST', `${THUMBS}/v1/batch`, [{ requestId: `Asset:${id}:420x420:webp::::`, type: 'Asset', targetId: id, size: '420x420', format: 'webp' }]);
        const url = (await res.json().catch(() => null))?.data?.[0]?.imageUrl || '';
        if (/^https:\/\//.test(url)) backgrounds.set(id, url); else backgrounds.delete(id);
      } catch { backgrounds.delete(id); }
    }
    const url = backgrounds.get(id);
    if (url && (draft || server)?.background === id) root.style.setProperty('--roimpr-bg', `url("${url}")`);
  }

  function ui() {
    applyBackground();
    if (hold && !observer) {
      observer = new MutationObserver(() => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; ui(); }); });
      observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'srcset'] });
    } else if (!hold && observer) {
      observer.disconnect();
      observer = null;
    }
    const host = document.getElementById('UserAvatar');
    if (!host) return;
    if (dirty) {
      ensureBar(host);
      bar.removeAttribute('hidden');
      const text = message();
      const msg = bar.querySelector('.msg');
      msg.textContent = text;
      msg.hidden = !text;
      bar.querySelectorAll('button').forEach((b) => { b.disabled = applying; });
    } else {
      bar?.setAttribute('hidden', '');
    }
    const target = preview.state === 'ready' ? preview.url : shown;
    if (target && (hold || preview.state === 'ready')) showImage(target);
    if (armed && draft && rendering !== renderToken) renderMode();
  }

  // ---------- bridge for the accessory adjustment panel ----------
  window.addEventListener('message', async (event) => {
    const data = event.data;
    if (event.source !== window || event.origin !== location.origin || data?.__roImprDraftReq !== true) return;
    const respond = (payload) => window.postMessage({ __roImprDraftRes: true, id: data.id, ...payload }, location.origin);
    if (data.op === 'ping') return respond({ ok: true });
    if (!await ensureServer()) return respond({ ok: false, error: 'Could not load your avatar.' });
    if (data.op === 'model') {
      const model = draft || server;
      return respond({
        ok: true,
        data: { assets: model.assets.map((a) => ({ id: a.id, ...info.get(a.id), ...(a.meta ? { meta: a.meta } : {}) })) }
      });
    }
    if (data.op === 'setAssets' && Array.isArray(data.data?.assets)) {
      const error = ownedError(data.data.assets);
      if (error) return respond({ ok: false, error });
      const next = clone(draft || server);
      next.assets = mergeAssets(data.data.assets);
      commit(next, 'panel');
      return respond({ ok: true });
    }
    respond({ ok: false, error: 'Unsupported request.' });
  });

  const style = document.createElement('style');
  style.textContent = STYLE;
  (document.head || document.documentElement).appendChild(style);
})();
