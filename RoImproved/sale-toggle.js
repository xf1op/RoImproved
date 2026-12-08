(() => {
  'use strict';
  if (window.__roImprSaleToggle) return;
  window.__roImprSaleToggle = true;

  const STYLE_ID = 'RoImpr-sale-style';
  const CLASS = 'RoImpr-sale';
  const LINK = /^\/dashboard\/creations\/catalog\/(\d+)\/(?:configure|publish)\b/;
  const API = 'https://itemconfiguration.roblox.com/v1';
  const CSS = `.${CLASS}{position:absolute;top:8px;right:44px;display:flex;align-items:center;height:32px;visibility:hidden}
.group:hover>.${CLASS},.group:focus-within>.${CLASS},.${CLASS}[data-busy="true"],.${CLASS}[data-error="true"]{visibility:visible}
.${CLASS} button{position:relative!important;display:block!important;width:44px!important;height:24px!important;padding:0!important;border:0!important;border-radius:12px!important;cursor:pointer;background:rgba(0,0,0,.6)!important;transition:background-color .15s}
.${CLASS} button>i{position:absolute;top:3px;left:3px;width:18px;height:18px;border-radius:50%;background:#fff;transition:transform .15s;pointer-events:none}
.${CLASS}[data-on="true"] button{background:#2ebd68!important}
.${CLASS}[data-on="true"] button>i{transform:translateX(20px)}
.${CLASS}[data-busy="true"] button{opacity:.6;cursor:progress}
.${CLASS}[data-error="true"] button{box-shadow:0 0 0 2px #e05252}
[data-roimpr-price]::before{content:"";display:inline-block;width:1.1em;height:1.1em;margin-right:.25em;vertical-align:-.2em;background:currentColor;-webkit-mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 28 28'%3E%3Cpath d='M23.4 5.6C25 6.5 26 8.2 26 10.1v7.8c0 1.9-1 3.6-2.6 4.5l-6.8 3.9c-1.6.9-3.6.9-5.2 0L4.6 22.4C3 21.5 2 19.8 2 17.9v-7.8c0-1.9 1-3.6 2.6-4.5l6.8-3.9c1.6-.9 3.6-.9 5.2 0zM11 17h6v-6h-6z'/%3E%3C/svg%3E") center/contain no-repeat;mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 28 28'%3E%3Cpath d='M23.4 5.6C25 6.5 26 8.2 26 10.1v7.8c0 1.9-1 3.6-2.6 4.5l-6.8 3.9c-1.6.9-3.6.9-5.2 0L4.6 22.4C3 21.5 2 19.8 2 17.9v-7.8c0-1.9 1-3.6 2.6-4.5l6.8-3.9c1.6-.9 3.6-.9 5.2 0zM11 17h6v-6h-6z'/%3E%3C/svg%3E") center/contain no-repeat}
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
  async function toggleSale(assetId) {
    const read = await api(`/items?itemType=0&itemId=${assetId}`);
    if (!read.ok) throw new Error(`Could not read item (${read.status})`);
    const item = (await read.json())?.item;
    const details = item?.collectibleDetails;
    if (!item?.isCollectible || !details?.collectibleItemId) throw new Error('Item type not supported');
    if (details.isResellable) throw new Error('Resellable items not supported');
    const target = item.saleStatus === 1 ? 0 : 1;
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
    // Confirm with Roblox before the toggle and the card change.
    const verify = await api(`/items?itemType=0&itemId=${assetId}`);
    const fresh = verify.ok ? (await verify.json())?.item : null;
    const on = fresh ? fresh.saleStatus === 1 : target === 1;
    prices.set(String(assetId), fresh?.price ?? item.price);
    return on;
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
        states.set(id, await toggleSale(id));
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
