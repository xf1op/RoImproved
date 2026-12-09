(() => {
  'use strict';
  if (window.__roImprSaleToggle) return;
  window.__roImprSaleToggle = true;

  const STYLE_ID = 'RoImpr-sale-style';
  const CLASS = 'RoImpr-sale';
  const LINK = /^\/dashboard\/creations\/catalog\/(\d+)\/(?:configure|publish)\b/;
  const API = 'https://itemconfiguration.roblox.com/v1';
  const CSS = `.${CLASS}{position:absolute;top:8px;right:44px;z-index:10;display:flex;align-items:center;height:32px;visibility:hidden}
.group:hover>.${CLASS},.group:focus-within>.${CLASS},.${CLASS}[data-busy="true"],.${CLASS}[data-error="true"]{visibility:visible}
.${CLASS} button{position:relative!important;display:block!important;width:44px!important;height:24px!important;padding:0!important;border:0!important;border-radius:12px!important;cursor:pointer;background:rgba(0,0,0,.6)!important;transition:background-color .15s}
.${CLASS} button>i{position:absolute;top:3px;left:3px;width:18px;height:18px;border-radius:50%;background:#fff;transition:transform .15s;pointer-events:none}
.${CLASS}[data-on="true"] button{background:#2ebd68!important}
.${CLASS}[data-on="true"] button>i{transform:translateX(20px)}
.${CLASS}[data-busy="true"] button{opacity:.6;cursor:progress}
.${CLASS}[data-error="true"] button{box-shadow:0 0 0 2px #e05252}
[data-roimpr-price]::before{content:"";display:inline-block;width:1.1em;height:1.1em;margin-right:.25em;vertical-align:-.2em;background:currentColor;-webkit-mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 28 28'%3E%3Cpath d='M23.402,5.573C25.009,6.501 26,8.217 26,10.073L26,17.929C26,19.786 25.009,21.501 23.402,22.429L16.597,26.358C14.99,27.286 13.009,27.286 11.402,26.358L4.597,22.429C2.99,21.501 2,19.786 2,17.929L2,10.073C2,8.217 2.99,6.501 4.597,5.573L11.402,1.645C13.009,0.717 14.99,0.717 16.597,1.645L23.402,5.573ZM12.313,3.428L5.686,7.254C4.642,7.857 4,8.97 4,10.176L4,17.827C4,19.032 4.642,20.146 5.686,20.749L12.313,24.574C13.357,25.177 14.642,25.177 15.686,24.574L22.313,20.749C23.357,20.146 24,19.032 24,17.827L24,10.176C24,8.97 23.357,7.857 22.313,7.254L15.686,3.428C14.642,2.825 13.357,2.825 12.313,3.428ZM15.385,5.566L20.614,8.584C21.471,9.079 22,9.994 22,10.985L22,17.022C22,18.012 21.471,18.927 20.614,19.422L15.385,22.441C14.528,22.936 13.471,22.936 12.614,22.441L7.385,19.422C6.528,18.927 6,18.012 6,17.022L6,10.985C6,9.994 6.528,9.079 7.385,8.584L12.614,5.566C13.471,5.071 14.528,5.071 15.385,5.566ZM11,17.003L17,17.003L17,11.003L11,11.003L11,17.003Z'/%3E%3C/svg%3E") center/contain no-repeat;mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 28 28'%3E%3Cpath d='M23.402,5.573C25.009,6.501 26,8.217 26,10.073L26,17.929C26,19.786 25.009,21.501 23.402,22.429L16.597,26.358C14.99,27.286 13.009,27.286 11.402,26.358L4.597,22.429C2.99,21.501 2,19.786 2,17.929L2,10.073C2,8.217 2.99,6.501 4.597,5.573L11.402,1.645C13.009,0.717 14.99,0.717 16.597,1.645L23.402,5.573ZM12.313,3.428L5.686,7.254C4.642,7.857 4,8.97 4,10.176L4,17.827C4,19.032 4.642,20.146 5.686,20.749L12.313,24.574C13.357,25.177 14.642,25.177 15.686,24.574L22.313,20.749C23.357,20.146 24,19.032 24,17.827L24,10.176C24,8.97 23.357,7.857 22.313,7.254L15.686,3.428C14.642,2.825 13.357,2.825 12.313,3.428ZM15.385,5.566L20.614,8.584C21.471,9.079 22,9.994 22,10.985L22,17.022C22,18.012 21.471,18.927 20.614,19.422L15.385,22.441C14.528,22.936 13.471,22.936 12.614,22.441L7.385,19.422C6.528,18.927 6,18.012 6,17.022L6,10.985C6,9.994 6.528,9.079 7.385,8.584L12.614,5.566C13.471,5.071 14.528,5.071 15.385,5.566ZM11,17.003L17,17.003L17,11.003L11,11.003L11,17.003Z'/%3E%3C/svg%3E") center/contain no-repeat}
[data-roimpr-sale="off"] svg.MuiSvgIcon-root{display:none}`;

  const states = new Map(); // assetId -> boolean (changed here)
  const prices = new Map();
  let csrf = '';
  let frame = 0;

  async function api(path, init = {}) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const response = await fetch(API + path, {
        credentials: 'include', ...init,
        headers: { ...(init.headers || {}), ...(csrf ? { 'x-csrf-token': csrf } : {}) }
      });
      const token = response.headers.get('x-csrf-token');
      if (response.status === 403 && token && attempt === 0) { csrf = token; continue; }
      return response;
    }
    throw new Error('Request failed');
  }

  // Only the sale status changes: every other value is sent back exactly as the item already has it.
  async function toggleSale(assetId, desired) {
    const read = await api(`/items?itemType=0&itemId=${assetId}`);
    if (!read.ok) throw new Error(`Could not read item (${read.status})`);
    const item = (await read.json())?.item;
    const details = item?.collectibleDetails;
    if (!item?.isCollectible || !details?.collectibleItemId) throw new Error('Item type not supported');
    if (details.isResellable) throw new Error('Resellable items not supported');
    // After the first click our own confirmed state decides; Roblox's read can lag behind a recent PATCH.
    const target = desired === undefined ? (item.saleStatus === 1 ? 0 : 1) : (desired ? 1 : 0);
    const dynamic = item.dynamicPriceConfiguration || {};
    const body = {
      saleLocationConfiguration: { saleLocationType: item.saleLocation?.saleLocationType ?? 1, places: item.saleLocation?.universeIds || [] },
      saleStatus: target,
      quantityLimitPerUser: details.quantityLimitPerUser ?? 0,
      resaleRestriction: 2,
      priceInRobux: item.price,
      priceOffset: dynamic.PriceOffset ?? 0,
      optOutFromRegionalPricing: dynamic.IsOptOutRegionalPricing ?? true,
      isFree: item.price === 0
    };
    const write = await api(`/collectibles/${details.collectibleItemId}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    });
    if (!write.ok) throw new Error(`Roblox refused the change (${write.status})`);
    // PATCH answered 200: that is the confirmation.
    prices.set(String(assetId), item.price);
    return target === 1;
  }

  // Fresh Robux price from the catalog API (it can lag a moment behind the change).
  async function refreshPrice(assetId, card, wrap) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      if (states.get(assetId) !== true) return;
      try {
        const response = await fetch(`https://catalog.roblox.com/v1/catalog/items/${assetId}/details?itemType=Asset`, { credentials: 'include' });
        const price = response.ok ? (await response.json())?.price : null;
        if (Number.isFinite(price)) {
          prices.set(assetId, price);
          if (wrap.isConnected) paint(card, true, price);
          return;
        }
      } catch {}
    }
  }

  // Edits Roblox's own status line in place (text data only, no nodes added or replaced, so React is unaffected).
  function setText(element, text) {
    const node = Array.from(element.childNodes).find((child) => child.nodeType === Node.TEXT_NODE);
    if (node) { if (node.nodeValue !== text) node.nodeValue = text; } else if (!element.firstElementChild) element.append(text);
  }

  function paint(card, on, price) {
    const info = card.querySelector('a > div > div:last-child');
    const status = info?.lastElementChild;
    if (!status || status === info.firstElementChild || price === undefined) return;
    if (status.tagName === 'SPAN') {
      setText(status, on ? String(price) : 'Offsale');
      if (on) status.dataset.roimprPrice = '1'; else delete status.dataset.roimprPrice;
    } else {
      const amount = status.querySelector('span:last-of-type');
      if (amount) setText(amount, on ? String(price) : 'Offsale');
    }
    card.dataset.roimprSale = on ? 'on' : 'off';
  }

  const domState = (card) => {
    if (card.querySelector('svg.MuiSvgIcon-root')) return true;
    return false;
  };

  function sync(card, wrap, assetId) {
    const button = wrap.firstElementChild;
    const on = states.has(assetId) ? states.get(assetId) : domState(card);
    button.setAttribute('aria-checked', String(on));
    wrap.dataset.on = String(on);
    button.style.setProperty('background', on ? '#2ebd68' : 'rgba(0,0,0,.6)', 'important');
    if (button.firstElementChild) button.firstElementChild.style.transform = on ? 'translateX(20px)' : 'none';
    button.title = on ? 'On sale: click to take off sale' : 'Off sale: click to put on sale';
    if (states.has(assetId)) paint(card, on, prices.get(assetId));
  }

  function build(card, assetId) {
    const wrap = document.createElement('div');
    wrap.className = CLASS;
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('role', 'switch');
    button.setAttribute('aria-label', 'On sale');
    button.appendChild(document.createElement('i'));
    wrap.appendChild(button);
    button.addEventListener('click', async (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (wrap.dataset.busy === 'true') return;
      const id = wrap.dataset.assetId;
      wrap.dataset.busy = 'true';
      wrap.removeAttribute('data-error');
      try {
        const on = await toggleSale(id, states.has(id) ? !states.get(id) : undefined);
        states.set(id, on);
        console.debug('[RoImproved] sale PATCH 200, item', id, on ? 'now on sale (1)' : 'now off sale (0)');
        // keep the switch in the confirmed state even if Roblox redraws the card
        for (const delay of [250, 1000, 2500]) setTimeout(() => { const live = document.querySelector(`.${CLASS}[data-asset-id="${id}"]`); const liveCard = live?.parentElement; if (live && liveCard && wrap.dataset.busy !== 'true' && states.get(id) === on) sync(liveCard, live, id); }, delay);
        if (on) refreshPrice(id, card, wrap);
      } catch (error) {
        wrap.dataset.error = 'true';
        button.title = error.message || 'Failed';
        setTimeout(() => { wrap.removeAttribute('data-error'); sync(card, wrap, id); }, 3000);
      }
      delete wrap.dataset.busy;
      if (!wrap.dataset.error) sync(card, wrap, id);
    });
    wrap.addEventListener('click', (event) => event.stopPropagation());
    card.appendChild(wrap);
    return wrap;
  }

  function attach() {
    frame = 0;
    if (!document.getElementById(STYLE_ID)) {
      const style = document.createElement('style');
      style.id = STYLE_ID;
      style.textContent = CSS;
      (document.head || document.documentElement).appendChild(style);
    }
    for (const link of document.querySelectorAll('a[href^="/dashboard/creations/catalog/"]')) {
      const assetId = link.getAttribute('href').match(LINK)?.[1];
      const card = link.parentElement;
      if (!assetId || !card?.classList.contains('group')) continue;
      let wrap = card.querySelector(`:scope > .${CLASS}`);
      if (wrap && wrap.dataset.assetId !== assetId) { wrap.remove(); wrap = null; }
      if (!wrap) { wrap = build(card, assetId); wrap.dataset.assetId = assetId; }
      if (wrap.dataset.busy !== 'true' && !wrap.dataset.error) sync(card, wrap, assetId);
    }
  }

  const schedule = () => { if (!frame) frame = requestAnimationFrame(attach); };
  new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
  schedule();
})();
