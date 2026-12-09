(() => {
  'use strict';
  if (window.__roImprSaleToggle) return;
  window.__roImprSaleToggle = true;

  const STYLE_ID = 'RoImpr-sale-style';
  const CLASS = 'RoImpr-sale';
  const LINK = /^\/dashboard\/creations\/catalog\/(\d+)\/(?:configure|publish)\b/;
  const API = 'https://itemconfiguration.roblox.com/v1';
  const CSS = [
    '.' + CLASS + '{position:absolute;top:8px;right:44px;z-index:10;display:flex;align-items:center;height:32px;opacity:0;pointer-events:none;transition:opacity .15s}',
    '.group:hover>.' + CLASS + ',.group:focus-within>.' + CLASS + ',.' + CLASS + '[data-busy="true"],.' + CLASS + '[data-error="true"]{opacity:1;pointer-events:auto}',
    '.' + CLASS + ' button{position:relative!important;display:block!important;width:44px!important;height:24px!important;padding:0!important;border:0!important;border-radius:12px!important;cursor:pointer;background:rgba(0,0,0,.6)!important;transition:background-color .15s}',
    '.' + CLASS + ' button>i{position:absolute;top:3px;left:3px;width:18px;height:18px;border-radius:50%;background:#fff;transition:transform .15s;pointer-events:none}',
    '.' + CLASS + '[data-on="true"] button{background:#2ebd68!important}',
    '.' + CLASS + '[data-on="true"] button>i{transform:translateX(20px)}',
    '.' + CLASS + ' button:focus-visible{outline:2px solid #fff;outline-offset:2px}',
    '.' + CLASS + '[data-busy="true"] button{opacity:.6;cursor:progress}',
    '.' + CLASS + '[data-error="true"] button{box-shadow:0 0 0 2px #e05252}',
    '[data-roimpr-sale="off"] svg.MuiSvgIcon-root{display:none}'
  ].join('\n');

  const states = new Map();
  const prices = new Map();
  const originalLabels = new Map();
  let csrf = '';
  let frame = 0;

  async function api(path, init = {}) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const response = await fetch(API + path, {
        credentials: 'include',
        ...init,
        headers: {
          ...(init.headers || {}),
          ...(csrf ? { 'x-csrf-token': csrf } : {})
        }
      });
      const token = response.headers.get('x-csrf-token');
      if (response.status === 403 && token && attempt === 0) {
        csrf = token;
        continue;
      }
      return response;
    }
    throw new Error('Request failed');
  }

  async function applySaleState(assetId, desired, card) {
    const read = await api('/items?itemType=0&itemId=' + encodeURIComponent(assetId));
    if (!read.ok) throw new Error('Could not read item (' + read.status + ')');

    let payload;
    try {
      payload = await read.json();
    } catch {
      throw new Error('Roblox returned an invalid item response');
    }

    const item = payload?.item;
    const details = item?.collectibleDetails;
    if (!item?.isCollectible || !details?.collectibleItemId) {
      throw new Error('This item type is not supported by the collectible sale endpoint');
    }
    if (details.isResellable) throw new Error('Resellable items are not supported');

    const rawPrice = item.price;
    const price = typeof rawPrice === 'number' || (typeof rawPrice === 'string' && rawPrice.trim() !== '')
      ? Number(rawPrice)
      : NaN;
    if (!Number.isFinite(price) || price < 0) throw new Error('Item price is unavailable');

    const isFree = price === 0;
    const target = desired ? 0 : 1;
    const dynamic = item.dynamicPriceConfiguration || {};
    const body = {
      saleLocationConfiguration: {
        saleLocationType: item.saleLocation?.saleLocationType ?? 1,
        places: item.saleLocation?.universeIds || []
      },
      saleStatus: target,
      quantityLimitPerUser: details.quantityLimitPerUser ?? 0,
      resaleRestriction: details.resaleRestriction ?? item.resaleRestriction ?? 2,
      priceInRobux: price,
      priceOffset: dynamic.PriceOffset ?? 0,
      optOutFromRegionalPricing: dynamic.IsOptOutRegionalPricing ?? true,
      isFree
    };

    prices.set(assetId, price);
    if (desired && card.isConnected) paint(card, true, price, assetId);

    const write = await api('/collectibles/' + encodeURIComponent(details.collectibleItemId), {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    if (!write.ok) throw new Error('Roblox refused the change (' + write.status + ')');
  }

  function setText(element, value) {
    const node = Array.from(element.childNodes).find((child) => child.nodeType === Node.TEXT_NODE);
    if (node) {
      if (node.nodeValue !== value) node.nodeValue = value;
    } else if (!element.firstElementChild) {
      element.append(document.createTextNode(value));
    }
  }

  function statusNode(card) {
    const info = card.querySelector('a > div > div:last-child');
    const status = info?.lastElementChild;
    return status && status !== info.firstElementChild ? status : null;
  }

  function paint(card, on, price, assetId) {
    const status = statusNode(card);
    if (!status) return;

    const valueNode = status.tagName === 'SPAN'
      ? status
      : status.querySelector('span:last-of-type');
    const target = valueNode || status;

    if (!on) {
      setText(target, 'Offsale');
    } else {
      const original = originalLabels.get(assetId) || '';
      const fallback = /^off[\s-]?sale$/i.test(original) ? 'On Sale' : (original || 'On Sale');
      setText(target, Number.isFinite(price) ? (price === 0 ? 'Free' : String(price)) : fallback);
    }

    card.dataset.roimprSale = on ? 'on' : 'off';
  }

  function domState(card) {
    const text = statusNode(card)?.textContent?.trim() || '';
    if (/off[\s-]?sale/i.test(text)) return false;
    if (/^free$/i.test(text)) return true;
    return Boolean(card.querySelector('svg.MuiSvgIcon-root'));
  }

  function sync(card, wrap, assetId) {
    if (!states.has(assetId)) states.set(assetId, domState(card));
    if (!originalLabels.has(assetId)) {
      const status = statusNode(card);
      const valueNode = status && (status.tagName === 'SPAN'
        ? status
        : status.querySelector('span:last-of-type'));
      originalLabels.set(assetId, (valueNode?.textContent || status?.textContent || '').trim());
    }

    const on = states.get(assetId);
    const button = wrap.firstElementChild;
    wrap.dataset.on = String(on);
    button.setAttribute('aria-checked', String(on));
    button.title = on ? 'On sale: click to take off sale' : 'Off sale: click to put on sale';
    button.disabled = wrap.dataset.busy === 'true';
    paint(card, on, prices.get(assetId), assetId);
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
      const previous = states.has(id) ? states.get(id) : domState(card);
      const desired = !previous;
      let errorMessage = '';

      states.set(id, desired);
      wrap.dataset.busy = 'true';
      wrap.removeAttribute('data-error');
      sync(card, wrap, id);

      try {
        await applySaleState(id, desired, card);
      } catch (error) {
        states.set(id, previous);
        errorMessage = error?.message || 'Could not change sale status';
        wrap.dataset.error = 'true';
      } finally {
        delete wrap.dataset.busy;
        sync(card, wrap, id);
        if (errorMessage) {
          button.title = errorMessage;
          window.setTimeout(() => {
            if (!wrap.isConnected) return;
            wrap.removeAttribute('data-error');
            sync(card, wrap, id);
          }, 3000);
        }
      }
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

      let wrap = card.querySelector(':scope > .' + CLASS);
      if (wrap && wrap.dataset.assetId !== assetId) {
        wrap.remove();
        wrap = null;
      }
      if (!wrap) {
        wrap = build(card, assetId);
        wrap.dataset.assetId = assetId;
      }
      if (wrap.dataset.busy !== 'true' && !wrap.dataset.error) sync(card, wrap, assetId);
    }
  }

  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(attach);
  };

  new MutationObserver(schedule).observe(document.documentElement, {
    childList: true,
    subtree: true
  });
  schedule();
})();