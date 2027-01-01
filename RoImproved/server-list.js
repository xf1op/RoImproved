(() => {
  'use strict';
  if (window.__roImprServerList) return;
  window.__roImprServerList = true;

  const SECTION_ID = 'RoImpr-server-list';
  const STYLE_ID = 'RoImpr-server-list-style';
  const ATTR = 'data-roimpr-servers';
  const THUMBS_API = 'https://thumbnails.roblox.com/v1/batch';
  const DEFAULT_SORTS = [
    ['Recommended', 'Recommended For You'], ['BestLatency', 'Best Connection (Ping)'],
    ['OccupancyDesc', 'Most Players'], ['OccupancyAsc', 'Fewest Players']
  ];

  const CSS = `html[${ATTR}="on"] #rbx-public-running-games{display:none!important}
#${SECTION_ID} .RoImpr-sv-list{list-style:none;margin:0;padding:0}
#${SECTION_ID} .RoImpr-sv-item{display:flex;align-items:center;gap:16px;padding:10px 12px;border-bottom:1px solid var(--color-divider,rgba(128,128,128,.25))}
#${SECTION_ID} .RoImpr-sv-left{flex:1 1 auto;min-width:0}
#${SECTION_ID} .RoImpr-sv-avatars{display:flex;align-items:center;gap:6px}
#${SECTION_ID} .RoImpr-sv-avatars .player-avatar{flex:0 0 auto;width:48px;height:48px;border-radius:50%;overflow:hidden;background:var(--color-surface-300,rgba(128,128,128,.25))}
#${SECTION_ID} .RoImpr-sv-avatars img{display:block;width:100%;height:100%}
#${SECTION_ID} .RoImpr-sv-avatars .hidden-players-placeholder{display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;color:var(--color-content-default,inherit)}
#${SECTION_ID} .RoImpr-sv-id{margin-top:4px;cursor:pointer;word-break:break-all;color:var(--color-content-muted,inherit)}
#${SECTION_ID} .RoImpr-sv-ping{flex:0 0 80px;text-align:center;font-weight:600;color:var(--color-content-default,inherit)}
#${SECTION_ID} .RoImpr-sv-count{flex:0 0 150px;color:var(--color-content-default,inherit)}
#${SECTION_ID} .RoImpr-sv-count .server-player-count-gauge{margin-top:6px}
#${SECTION_ID} .RoImpr-sv-actions{flex:0 0 120px;display:flex;flex-direction:column;gap:6px}
#${SECTION_ID} .RoImpr-sv-actions button{width:100%;margin:0}
#${SECTION_ID}[data-busy="true"] .RoImpr-sv-list{opacity:.55;pointer-events:none}
#${SECTION_ID} .RoImpr-sv-message{padding:14px 12px;color:var(--color-content-muted,inherit)}
#${SECTION_ID} .pager-holder{margin-top:12px}
@media (max-width:640px){#${SECTION_ID} .RoImpr-sv-item{flex-wrap:wrap}#${SECTION_ID} .RoImpr-sv-left{flex-basis:100%}}`;

  const cache = new Map();
  const thumbs = new Map();
  const MAX_CACHED_SERVER_QUERIES = 12;
  const MAX_CACHED_SERVER_PAGES = 10;
  const MAX_CACHED_PLAYER_THUMBNAILS = 600;
  const state = { placeId: '', sort: 'Recommended', exclude: true, page: 0, token: 0 };
  let section = null;
  let frame = 0;

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const cacheKey = (snapshot) => `${snapshot.placeId}|${snapshot.sort}|${snapshot.exclude}`;

  function getCachedPages(key) {
    const pages = cache.get(key);
    if (!pages) return [];
    cache.delete(key);
    cache.set(key, pages);
    return pages;
  }

  function storeCachedPages(key, pages) {
    cache.delete(key);
    cache.set(key, pages);
    while (cache.size > MAX_CACHED_SERVER_QUERIES) cache.delete(cache.keys().next().value);
  }

  function trimCachedPages(pages, currentPage) {
    const firstRetainedPage = Math.max(0, currentPage - MAX_CACHED_SERVER_PAGES + 1);
    for (let i = 0; i < firstRetainedPage; i += 1) {
      if (pages[i]) pages[i].data = null;
    }
  }

  function getCachedThumbnail(token) {
    const value = thumbs.get(token);
    if (value) {
      thumbs.delete(token);
      thumbs.set(token, value);
    }
    return value || '';
  }

  function storeCachedThumbnail(token, url) {
    thumbs.delete(token);
    thumbs.set(token, url);
    while (thumbs.size > MAX_CACHED_PLAYER_THUMBNAILS) thumbs.delete(thumbs.keys().next().value);
  }

  function isCurrentRequest(token, snapshot) {
    return token === state.token &&
      snapshot.placeId === state.placeId &&
      snapshot.sort === state.sort &&
      snapshot.exclude === state.exclude;
  }

  async function fetchJson(url, init) {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const response = await fetch(url, { credentials: 'omit', ...init });
      if (response.status === 429 && attempt < 2) { await sleep(1200 * (attempt + 1)); continue; }
      if (!response.ok) throw new Error(`Roblox returned ${response.status}`);
      return response.json();
    }
    throw new Error('Too many requests');
  }

  async function loadPage(index, token) {
    const snapshot = {
      placeId: state.placeId,
      sort: state.sort,
      exclude: state.exclude
    };
    const key = cacheKey(snapshot);
    const pages = getCachedPages(key);

    for (let i = 0; i <= index; i += 1) {
      if (!isCurrentRequest(token, snapshot)) return null;

      const cursor = i === 0 ? '' : (pages[i - 1]?.next || '');
      if (i > 0 && !cursor) break;
      if (Array.isArray(pages[i]?.data)) continue;

      const response = await chrome.runtime.sendMessage({
        type: 'ROIMPR_GAME_SERVERS',
        placeId: snapshot.placeId,
        kind: 'public',
        cursor,
        sortOrder: snapshot.sort === 'OccupancyAsc' ? 'Asc' : 'Desc',
        excludeFullGames: snapshot.exclude
      });
      if (!isCurrentRequest(token, snapshot)) return null;

      const payload = response?.payload;
      if (!response?.ok || !payload || !Array.isArray(payload.data)) {
        throw new Error(response?.message || `Roblox server request failed${response?.status ? ` (status ${response.status})` : ''}`);
      }

      pages[i] = { data: payload.data, next: payload.nextPageCursor || '' };
      trimCachedPages(pages, index);
      storeCachedPages(key, pages);
    }

    if (!isCurrentRequest(token, snapshot)) return null;
    trimCachedPages(pages, index);
    storeCachedPages(key, pages);
    return pages[index] || null;
  }

  function avatarSlot(token) {
    const slot = el('span', 'avatar avatar-headshot-md player-avatar');
    const holder = el('span', 'thumbnail-2d-container avatar-card-image');
    const image = document.createElement('img');
    image.alt = '';
    image.dataset.token = token;
    const cached = getCachedThumbnail(token);
    if (cached) image.src = cached;
    holder.appendChild(image);
    slot.appendChild(holder);
    return slot;
  }

  function serverRow(server) {
    const item = el('li', 'RoImpr-sv-item');
    const tokens = Array.isArray(server.playerTokens) ? server.playerTokens.slice(0, 5) : [];
    const rest = Math.max(0, (Number(server.playing) || 0) - tokens.length);

    const left = el('div', 'RoImpr-sv-left');
    const avatars = el('div', 'RoImpr-sv-avatars');
    tokens.forEach((token) => avatars.appendChild(avatarSlot(token)));
    if (rest > 0) avatars.appendChild(el('span', 'avatar avatar-headshot-md player-avatar hidden-players-placeholder', `+${rest}`));
    const id = el('div', 'RoImpr-sv-id text-info xsmall', `ID: ${server.id}`);
    id.setAttribute('aria-label', `Server ID ${server.id}. Click to copy.`);
    id.dataset.act = 'copy-id';
    id.dataset.id = server.id;
    left.append(avatars, id);

    const ping = el('div', 'RoImpr-sv-ping', Number.isFinite(server.ping) ? `${Math.round(server.ping)} ms` : '—');

    const max = Number(server.maxPlayers) || 0;
    const playing = Number(server.playing) || 0;
    const count = el('div', 'RoImpr-sv-count');
    count.appendChild(el('div', 'text-info rbx-game-status', `${playing} of ${max} people max`));
    const gauge = el('div', 'server-player-count-gauge border');
    const bar = el('div', 'gauge-inner-bar border');
    bar.style.width = `${max ? Math.min(100, Math.round((playing / max) * 100)) : 0}%`;
    gauge.appendChild(bar);
    count.appendChild(gauge);

    const actions = el('div', 'RoImpr-sv-actions');
    const join = el('button', 'btn-full-width btn-control-xs game-server-join-btn btn-primary-md btn-min-width', max && playing >= max ? 'Full' : 'Join');
    join.type = 'button';
    join.dataset.act = 'join';
    join.dataset.id = server.id;
    if (max && playing >= max) join.disabled = true;
    const share = el('button', 'btn-full-width btn-control-xs btn-min-width', 'Share');
    share.type = 'button';
    share.dataset.act = 'share';
    share.dataset.id = server.id;
    actions.append(join, share);

    item.append(left, ping, count, actions);
    return item;
  }

  async function loadThumbnails(servers, token) {
    const wanted = [...new Set(servers.flatMap((s) => (s.playerTokens || []).slice(0, 5)))]
      .filter((t) => !getCachedThumbnail(t));
    const apply = (t, url) => {
      storeCachedThumbnail(t, url);
      const selector = 'img[data-token="' + CSS.escape(t) + '"]';
      section?.querySelectorAll(selector).forEach((img) => { img.src = url; });
    };
    const run = async (chunk) => {
      let pending = chunk;
      for (let attempt = 0; attempt < 6 && pending.length; attempt += 1) {
        if (attempt) await sleep(500);
        if (token !== state.token) return;
        const body = pending.map((t) => ({
          requestId: `0:${t}:AvatarHeadshot:150x150:webp:regular:::true:false`, type: 'AvatarHeadShot', targetId: 0, token: t,
          format: 'webp', size: '150x150', version: '', includeBackground: true, includeProfileFrame: false
        }));
        let payload;
        try { payload = await fetchJson(THUMBS_API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); } catch { return; }
        const next = [];
        for (const entry of payload.data || []) {
          const t = String(entry.requestId).split(':')[1];
          if (entry.state === 'Completed' && entry.imageUrl) apply(t, entry.imageUrl);
          else if (entry.state === 'Pending' || entry.state === 'InReview') next.push(t);
        }
        pending = next;
      }
    };
    const chunks = [];
    for (let i = 0; i < wanted.length; i += 100) chunks.push(wanted.slice(i, i + 100));
    await Promise.all(chunks.map(run));
  }

  async function show(index) {
    if (!section) return;
    const token = ++state.token;
    state.page = index;
    section.dataset.busy = 'true';
    const list = section.querySelector('.RoImpr-sv-list');
    const message = section.querySelector('.RoImpr-sv-message');
    let page = null;
    let error = '';
    try { page = await loadPage(index, token); } catch (e) { error = e.message || 'Could not load servers.'; }
    if (token !== state.token || !section) return;
    if (!error && page && Array.isArray(page.data)) {
      document.documentElement.setAttribute(ATTR, 'on');
    } else {
      document.documentElement.removeAttribute(ATTR);
    }
    section.dataset.busy = 'false';
    list.replaceChildren(...(page ? page.data.map(serverRow) : []));
    message.textContent = error ? `${error}. Press Refresh to try again.` : (page?.data.length ? '' : 'No Servers Found.');
    message.hidden = !message.textContent;
    const pages = getCachedPages(cacheKey({ placeId: state.placeId, sort: state.sort, exclude: state.exclude }));
    section.querySelector('.pager-prev button').disabled = index === 0;
    section.querySelector('.pager-next button').disabled = !(pages[index]?.next);
    section.querySelector('.pager-cur span').textContent = String(index + 1);
    if (page) loadThumbnails(page.data, token);
  }

  function copy(text, button) {
    navigator.clipboard?.writeText(text).then(() => {
      if (!button) return;
      const old = button.textContent;
      button.textContent = 'Copied';
      setTimeout(() => { button.textContent = old; }, 1200);
    }).catch(() => {});
  }

  function build(native) {
    const sortOptions = [...(native.querySelectorAll('#sort-select option'))].map((o) => [o.value, o.textContent.trim()]);
    const options = sortOptions.length ? sortOptions : DEFAULT_SORTS;
    const nativeSort = native.querySelector('#sort-select')?.value;
    state.sort = options.some(([v]) => v === nativeSort) ? nativeSort : options[0][0];
    state.exclude = native.querySelector('#filter-checkbox')?.checked !== false;
    state.page = 0;

    const root = el('div', 'stack server-list-section');
    root.id = SECTION_ID;
    root.dataset.placeId = state.placeId;
    root.innerHTML = '<div class="container-header"><div class="server-list-container-header"><h2 class="server-list-header">Other Servers</h2>' +
      '<button type="button" class="btn-more rbx-refresh refresh-link-icon btn-control-xs btn-min-width" data-act="refresh">Refresh</button></div>' +
      '<div class="server-list-options"><div class="select-group"><label class="select-label text-label" for="RoImpr-sv-sort">Sort By</label>' +
      '<div class="rbx-select-group select-group"><select id="RoImpr-sv-sort" class="input-field rbx-select select-option"></select><span class="icon-arrow icon-down-16x16"></span></div></div>' +
      '<div class="checkbox"><input type="checkbox" id="RoImpr-sv-exclude"><label class="checkbox-label text-label" for="RoImpr-sv-exclude">Exclude Full Servers</label></div></div></div>' +
      '<ul class="RoImpr-sv-list"></ul><div class="RoImpr-sv-message section-content-off" hidden></div>' +
      '<div class="pager-holder"><ul class="pager"><li class="pager-prev"><button type="button" class="btn-generic-left-sm" aria-label="Previous servers"><span class="icon-left"></span></button></li>' +
      '<li class="pager-cur"><span>1</span></li><li class="pager-next"><button type="button" class="btn-generic-right-sm" aria-label="Next servers"><span class="icon-right"></span></button></li></ul></div>';
    const select = root.querySelector('select');
    options.forEach(([value, label]) => { const o = el('option', '', label); o.value = value; select.appendChild(o); });
    select.value = state.sort;
    root.querySelector('#RoImpr-sv-exclude').checked = state.exclude;

    select.addEventListener('change', () => { state.sort = select.value; show(0); });
    root.querySelector('#RoImpr-sv-exclude').addEventListener('change', (e) => { state.exclude = e.target.checked; show(0); });
    root.querySelector('.pager-prev button').addEventListener('click', () => show(Math.max(0, state.page - 1)));
    root.querySelector('.pager-next button').addEventListener('click', () => show(state.page + 1));
    root.addEventListener('click', (event) => {
      const target = event.target.closest('[data-act]');
      if (!target) return;
      const act = target.dataset.act;
      if (act === 'refresh') {
        for (const key of [...cache.keys()]) if (key.startsWith(`${state.placeId}|`)) cache.delete(key);
        show(0);
      } else if (act === 'join') {
        window.postMessage({ __roImprJoinServer: true, placeId: state.placeId, gameId: target.dataset.id }, location.origin);
      } else if (act === 'share') {
        copy(`https://www.roblox.com/games/start?placeId=${state.placeId}&gameInstanceId=${target.dataset.id}`, target);
      } else if (act === 'copy-id') {
        copy(target.dataset.id, null);
      }
    });
    return root;
  }

  function attach() {
    frame = 0;
    const native = document.getElementById('rbx-public-running-games');
    if (!native?.parentElement) return;
    const placeId = native.dataset.placeid || location.pathname.match(/\/games\/(\d+)/)?.[1] || '';
    if (!/^\d{1,20}$/.test(placeId)) return;
    if (!document.getElementById(STYLE_ID)) {
      const style = el('style');
      style.id = STYLE_ID;
      style.textContent = CSS;
      (document.head || document.documentElement).appendChild(style);
    }
    if (!section?.isConnected || section.dataset.placeId !== placeId) {
      state.placeId = placeId;
      section = build(native);
      native.after(section);
      show(0);
    } else if (native.nextElementSibling !== section) {
      native.after(section);
    }
  }

  const schedule = () => { if (!frame) frame = requestAnimationFrame(attach); };
  new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener('hashchange', schedule);
  schedule();
})();
