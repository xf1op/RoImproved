'use strict';

(() => {
  const KEY = '__RoImprOutfitsGallery';
  if (window[KEY]) return;
  window[KEY] = true;

  const STORAGE_DEFAULTS = { profileOutfitsEnabled: false };
  const BUTTON_ID = 'RoImpr-profile-outfits-button';
  const WRAPPER_ID = 'RoImpr-profile-outfits-control';
  const MODAL_ID = 'RoImpr-profile-outfits-modal';
  const DETAILS_MODAL_ID = 'RoImpr-profile-outfit-details-modal';
  const STYLE_ID = 'RoImpr-profile-outfits-style';
  const ROUTE_EVENT = 'roimpr:route-change';
  const CSS = `#${MODAL_ID}{position:fixed;inset:0;z-index:20;display:none;align-items:center;justify-content:center;padding:24px;background:rgba(0,0,0,.18);color:var(--color-content-default,#393b3d);font:inherit}#${MODAL_ID}[data-open="true"]{display:flex}#${MODAL_ID} .RoImpr-outfits-dialog{display:flex;flex-direction:column;width:min(1180px,calc(100vw - 32px));max-height:min(880px,calc(100vh - 48px));min-height:300px;overflow:hidden;border:0;border-radius:var(--radius-medium,8px);background:var(--color-surface-0,#fff);box-shadow:none}#${MODAL_ID} .RoImpr-outfits-header{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:14px 18px;background:var(--color-surface-0,#fff)}#${MODAL_ID} .RoImpr-outfits-heading{min-width:0}#${MODAL_ID} .RoImpr-outfits-title{margin:0;color:var(--color-content-default,#393b3d);font-size:18px;font-weight:600}#${MODAL_ID} .RoImpr-outfits-header-actions{display:flex;align-items:center;gap:6px;flex:0 0 auto}#${MODAL_ID} .RoImpr-outfits-back{min-height:32px;padding:0 10px;border:0;border-radius:var(--radius-medium,8px);background:var(--color-surface-1,rgba(0,0,0,.05));color:var(--color-content-default,#393b3d);font:inherit;font-size:12px;cursor:pointer}#${MODAL_ID} .RoImpr-outfits-back[hidden]{display:none!important}#${MODAL_ID} .RoImpr-outfits-close{display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;flex:0 0 auto;border:0;background:transparent;color:var(--color-content-default,#393b3d);font:inherit;font-size:24px;line-height:1;cursor:pointer}#${MODAL_ID} .RoImpr-outfits-close:hover{background:var(--color-state-hover,rgba(0,0,0,.06))}#${MODAL_ID} .RoImpr-outfits-status{padding:4px 18px 10px;color:var(--color-content-muted,#72777d);font-size:12px}#${MODAL_ID} .RoImpr-outfits-status:empty{display:none}#${MODAL_ID} .RoImpr-outfits-grid-wrap{min-height:0;overflow:auto;padding:6px 8px 8px}#${MODAL_ID} .RoImpr-outfits-grid{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:3px}#${MODAL_ID} .RoImpr-outfit-card{display:flex;flex-direction:column;align-items:stretch;min-width:0;padding:2px;border:0;border-radius:var(--radius-medium,8px);background:var(--color-surface-1,rgba(0,0,0,.035));color:var(--color-content-default,#393b3d);text-align:left;cursor:pointer;box-shadow:none;outline:none}#${MODAL_ID} .RoImpr-outfit-card:hover{background:var(--color-state-hover,rgba(0,0,0,.07))}#${MODAL_ID} .RoImpr-outfit-card[aria-pressed="true"]{background:var(--color-shift-200,rgba(0,0,0,.1))}#${MODAL_ID} .RoImpr-outfit-image-wrap{display:flex;align-items:center;justify-content:center;width:100%;aspect-ratio:1;overflow:hidden;border-radius:var(--radius-small,4px);background:var(--color-surface-2,rgba(0,0,0,.06))}#${MODAL_ID} .RoImpr-outfit-image{display:block;width:100%;height:100%;object-fit:contain}#${MODAL_ID} .RoImpr-outfit-placeholder{color:var(--color-content-muted,#72777d);font-size:11px;text-align:center;padding:6px}#${MODAL_ID} .RoImpr-outfit-name{display:-webkit-box;min-height:32px;margin:3px 2px 0;overflow:hidden;color:var(--color-content-default,#393b3d);font-size:12px;font-weight:500;line-height:1.35;-webkit-box-orient:vertical;-webkit-line-clamp:2}#${MODAL_ID} .RoImpr-outfits-load-wrap{display:flex;justify-content:center;padding:0 18px 16px}#${MODAL_ID} .RoImpr-outfits-load-wrap[hidden]{display:none!important}#${MODAL_ID} .RoImpr-outfits-action{min-height:34px;padding:0 14px;border:0;border-radius:var(--radius-medium,8px);background:var(--color-action-standard,#e6e7e8);color:var(--color-content-action-standard,#393b3d);font:inherit;cursor:pointer;box-shadow:none}#${MODAL_ID} .RoImpr-outfits-action:disabled{opacity:.5;cursor:default}#${MODAL_ID} .RoImpr-outfits-empty{grid-column:1/ -1;padding:40px 16px;color:var(--color-content-muted,#72777d);text-align:center}#${WRAPPER_ID}{position:absolute!important;display:inline-flex!important;align-items:center!important;flex:0 0 auto!important;right:auto!important;bottom:auto!important;transform:translateX(calc(-100% - 8px))!important;margin:0!important;vertical-align:middle!important;white-space:nowrap!important;pointer-events:auto!important}#${BUTTON_ID}{position:relative!important;display:inline-flex!important;align-items:center!important;justify-content:center!important;flex:0 0 auto!important;margin:0!important;vertical-align:middle!important;white-space:nowrap!important}#${BUTTON_ID}:disabled{cursor:default!important;opacity:.55!important}@media(max-width:1150px){#${MODAL_ID} .RoImpr-outfits-grid{grid-template-columns:repeat(7,minmax(0,1fr))}}@media(max-width:1000px){#${MODAL_ID} .RoImpr-outfits-grid{grid-template-columns:repeat(6,minmax(0,1fr))}}@media(max-width:820px){#${MODAL_ID} .RoImpr-outfits-grid{grid-template-columns:repeat(5,minmax(0,1fr))}}@media(max-width:650px){#${MODAL_ID}{padding:10px}#${MODAL_ID} .RoImpr-outfits-dialog{width:calc(100vw - 20px);max-height:calc(100vh - 20px)}#${MODAL_ID} .RoImpr-outfits-grid{grid-template-columns:repeat(4,minmax(0,1fr));gap:3px}#${MODAL_ID} .RoImpr-outfits-grid-wrap{padding:10px}#${MODAL_ID} .RoImpr-outfits-header{padding:12px}}@media(max-width:440px){#${MODAL_ID} .RoImpr-outfits-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}#${MODAL_ID} .RoImpr-outfit-details{display:flex;flex-direction:column;gap:10px;min-height:0;flex:1;overflow:auto;padding:14px 18px 18px;background:var(--color-surface-0,#fff)}#${MODAL_ID} .RoImpr-outfit-details[hidden]{display:none!important}#${MODAL_ID} .RoImpr-outfits-grid-wrap[hidden]{display:none!important}#${MODAL_ID} .RoImpr-outfits-load-wrap[hidden]{display:none!important}#${MODAL_ID} .RoImpr-outfit-details-header{display:flex;align-items:center;justify-content:space-between;gap:10px;padding-right:34px}#${MODAL_ID} .RoImpr-outfit-details-title{margin:0;font-size:14px;font-weight:600;color:var(--color-content-default,#393b3d)}#${MODAL_ID} .RoImpr-outfit-details-close{position:absolute;top:7px;right:7px;display:flex;align-items:center;justify-content:center;width:26px;height:26px;border:0;border-radius:4px;background:transparent;color:var(--color-content-default,#393b3d);font:inherit;font-size:20px;cursor:pointer}#${MODAL_ID} .RoImpr-outfit-details-close:hover{background:var(--color-state-hover,rgba(0,0,0,.08))}#${MODAL_ID} .RoImpr-outfit-details-main{display:flex;align-items:center;gap:12px;min-height:92px}#${MODAL_ID} .RoImpr-outfit-details-preview{display:flex;align-items:center;justify-content:center;width:104px;height:104px;flex:0 0 104px;overflow:hidden;border-radius:6px;background:var(--color-surface-2,rgba(0,0,0,.06))}#${MODAL_ID} .RoImpr-outfit-details-preview img{width:100%;height:100%;object-fit:contain}#${MODAL_ID} .RoImpr-outfit-details-total{font-size:13px;font-weight:600;color:var(--color-content-default,#393b3d)}#${MODAL_ID} .RoImpr-outfit-details-items{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:6px}#${MODAL_ID} .RoImpr-outfit-item{display:flex;align-items:center;gap:7px;min-width:0;padding:4px;border-radius:5px;background:var(--color-surface-0,#fff)}#${MODAL_ID} .RoImpr-outfit-item-image{display:flex;align-items:center;justify-content:center;width:44px;height:44px;flex:0 0 44px;overflow:hidden;border-radius:4px;background:var(--color-surface-2,rgba(0,0,0,.06))}#${MODAL_ID} .RoImpr-outfit-item-image img{width:100%;height:100%;object-fit:contain}#${MODAL_ID} .RoImpr-outfit-item-copy{min-width:0;display:flex;flex-direction:column;gap:2px}#${MODAL_ID} .RoImpr-outfit-item-name{overflow:hidden;color:var(--color-content-default,#393b3d);font-size:11px;font-weight:500;line-height:1.25;text-overflow:ellipsis;white-space:nowrap}#${MODAL_ID} .RoImpr-outfit-item-meta{color:var(--color-content-muted,#72777d);font-size:10px;line-height:1.2}#${MODAL_ID} .RoImpr-outfit-details-loading{color:var(--color-content-muted,#72777d);font-size:12px}#${MODAL_ID} .RoImpr-outfit-details-note{color:var(--color-content-muted,#72777d);font-size:11px}#${DETAILS_MODAL_ID}{position:fixed;inset:0;z-index:2147483647;display:none;align-items:center;justify-content:center;padding:24px;background:rgba(0,0,0,.42);color:var(--color-content-default,#393b3d);font:inherit}#${DETAILS_MODAL_ID}[data-open="true"]{display:flex}#${DETAILS_MODAL_ID} .RoImpr-outfits-details-dialog{position:relative;display:flex;flex-direction:column;width:min(980px,calc(100vw - 48px));max-height:min(820px,calc(100vh - 48px));min-height:280px;overflow:hidden;border:0;border-radius:var(--radius-medium,8px);background:var(--color-surface-0,#fff);box-shadow:0 12px 48px rgba(0,0,0,.28)}@media(max-width:650px){#${DETAILS_MODAL_ID}{padding:10px}#${DETAILS_MODAL_ID} .RoImpr-outfits-details-dialog{width:calc(100vw - 20px);max-height:calc(100vh - 20px)}}#${DETAILS_MODAL_ID} .RoImpr-outfit-details{display:flex;flex-direction:column;gap:14px;min-height:0;flex:1;overflow:auto;padding:18px 22px 22px;background:var(--color-surface-0,#fff)}#${DETAILS_MODAL_ID} .RoImpr-outfit-details[hidden]{display:none!important}#${DETAILS_MODAL_ID} .RoImpr-outfits-grid-wrap[hidden]{display:none!important}#${DETAILS_MODAL_ID} .RoImpr-outfits-load-wrap[hidden]{display:none!important}#${DETAILS_MODAL_ID} .RoImpr-outfit-details-header{display:flex;align-items:center;justify-content:space-between;gap:10px;padding-right:34px}#${DETAILS_MODAL_ID} .RoImpr-outfit-details-title{margin:0;font-size:18px;font-weight:600;color:var(--color-content-default,#393b3d)}#${DETAILS_MODAL_ID} .RoImpr-outfit-details-summary{margin:3px 0 0;color:var(--color-content-muted,#72777d);font-size:12px}#${DETAILS_MODAL_ID} .RoImpr-outfit-details-close{position:absolute;top:7px;right:7px;display:flex;align-items:center;justify-content:center;width:28px;height:28px;border:0;border-radius:4px;background:transparent;color:var(--color-content-default,#393b3d);font:inherit;font-size:24px;cursor:pointer}#${DETAILS_MODAL_ID} .RoImpr-outfit-details-close:hover{background:var(--color-state-hover,rgba(0,0,0,.08))}#${DETAILS_MODAL_ID} .RoImpr-outfit-details-main{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;min-height:250px;text-align:center}#${DETAILS_MODAL_ID} .RoImpr-outfit-details-preview{display:flex;align-items:center;justify-content:center;align-self:center;margin-inline:auto;width:220px;height:220px;flex:0 0 220px;overflow:hidden;border-radius:6px;background:var(--color-surface-2,rgba(0,0,0,.06))}#${DETAILS_MODAL_ID} .RoImpr-outfit-details-preview img{width:100%;height:100%;object-fit:contain}#${DETAILS_MODAL_ID} .RoImpr-outfit-details-total{font-size:17px;font-weight:600;color:var(--color-content-default,#393b3d)}#${DETAILS_MODAL_ID} .RoImpr-outfit-details-items{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:10px}#${DETAILS_MODAL_ID} .RoImpr-outfit-item{display:flex;align-items:center;gap:12px;min-width:0;padding:8px;border-radius:5px;background:var(--color-surface-0,#fff);color:inherit;text-decoration:none;cursor:pointer}#${DETAILS_MODAL_ID} .RoImpr-outfit-item:hover{background:var(--color-state-hover,rgba(0,0,0,.07))}#${DETAILS_MODAL_ID} .RoImpr-outfit-item-image{display:flex;align-items:center;justify-content:center;width:100px;height:100px;flex:0 0 100px;overflow:hidden;border-radius:4px;background:var(--color-surface-2,rgba(0,0,0,.06))}#${DETAILS_MODAL_ID} .RoImpr-outfit-item-image img{width:100%;height:100%;object-fit:contain}#${DETAILS_MODAL_ID} .RoImpr-outfit-item-copy{min-width:0;display:flex;flex-direction:column;gap:2px}#${DETAILS_MODAL_ID} .RoImpr-outfit-item-name{overflow:hidden;color:var(--color-content-default,#393b3d);font-size:15px;font-weight:500;line-height:1.25;text-overflow:ellipsis;white-space:nowrap}#${DETAILS_MODAL_ID} .RoImpr-outfit-item-meta{color:var(--color-content-muted,#72777d);font-size:14px;line-height:1.2}#${DETAILS_MODAL_ID} .RoImpr-outfit-details-loading{color:var(--color-content-muted,#72777d);font-size:16px}#${DETAILS_MODAL_ID} .RoImpr-outfit-details-note{color:var(--color-content-muted,#72777d);font-size:15px}#${DETAILS_MODAL_ID} .RoImpr-animation-pack{align-items:flex-start}#${DETAILS_MODAL_ID} .RoImpr-animation-items{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:4px;max-height:116px;overflow:auto;margin-top:5px;padding-right:2px}#${DETAILS_MODAL_ID} .RoImpr-animation-item{display:flex;align-items:center;gap:5px;min-width:0}#${DETAILS_MODAL_ID} .RoImpr-animation-thumb{display:flex;align-items:center;justify-content:center;width:25px;height:25px;flex:0 0 25px;overflow:hidden;border-radius:3px;background:var(--color-surface-2,rgba(0,0,0,.06));color:var(--color-content-muted,#72777d);font-size:10px}#${DETAILS_MODAL_ID} .RoImpr-animation-thumb img{width:100%;height:100%;object-fit:contain}#${DETAILS_MODAL_ID} .RoImpr-animation-name{min-width:0;overflow:hidden;color:var(--color-content-muted,#72777d);font-size:11px;line-height:1.2;text-overflow:ellipsis;white-space:nowrap}`;

  let enabled = false;
  let currentUserId = null;
  let trigger = null;
  let controlElement = null;
  let controlWrapper = null;
  let triggerWrapper = null;
  let profileContainer = null;
  let positionObserver = null;
  let positionFrame = 0;
  let discoveryObserver = null;
  let discoveryFrame = 0;
  let observedProfileContainers = new Set();
  let modal = null;
  let detailsModal = null;
  let nextCursor = null;
  let loading = false;
  let loadedUserId = null;
  let outfits = [];
  let thumbnails = new Map();
  let thumbnailStates = new Map();
  let thumbnailImageRetries = new Set();
  let rateLimitedThumbnailItems = new Map();
  let selectedOutfitId = null;
  let selectedOutfitThumbnailUrl = '';
  let detailRequestToken = 0;
  let outfitDetailsCache = new Map();
  let rateLimitUntil = 0;
  let rateLimitTimer = null;
  let rateLimitContext = '';
  let bodyOverflowBefore = '';
  let routeKey = '';
  let keydownAttached = false;

  function profileUserId() {
    const path = location.pathname.replace(/^\/[a-z]{2}(?:-[a-z]{2})?\//i, '/');
    const match = path.match(/^\/users\/(\d+)\/profile\/?$/);
    return match ? match[1] : null;
  }

  function installStyles() {
    if (!document.documentElement || document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = CSS;
    (document.head || document.documentElement).appendChild(style);
  }

  function normalized(value) {
    return String(value || '').replace(/\s+/g, ' ').trim().toLowerCase();
  }

  function is3DControl(element) {
    if (!(element instanceof Element)) return false;
    const labels = [
      element.getAttribute('aria-label'),
      element.getAttribute('title'),
      element.getAttribute('data-testid'),
      element.getAttribute('data-test'),
      typeof element.className === 'string' ? element.className : element.className?.baseVal,
      element.querySelector('svg,[data-testid],[aria-label],[title]')?.getAttribute('data-testid'),
      element.querySelector('svg,[data-testid],[aria-label],[title]')?.getAttribute('aria-label'),
      element.querySelector('svg,[data-testid],[aria-label],[title]')?.getAttribute('title'),
      element.textContent
    ].map(normalized).filter(Boolean);
    return labels.some((label) =>
      /^(3d|3d view|view 3d|view in 3d|switch to 3d|show 3d)$/.test(label) ||
      /(?:^|[-_ ])(?:3d)(?:[-_ ]|$)/.test(label)
    );
  }

  function find3DControl() {
    const containers = document.querySelectorAll('.currently-wearing-avatar-with-background');
    let fallback = null;
    for (const container of containers) {
      for (const wrapper of container.querySelectorAll(':scope > .avatar-toggle-button')) {
        if (wrapper.id === WRAPPER_ID || wrapper.classList.contains('RoImpr-outfits-control')) continue;
        for (const button of wrapper.querySelectorAll('button,[role="button"],a')) {
          if (button.id === BUTTON_ID || !is3DControl(button)) continue;
          const candidate = { container, wrapper, button };
          // Prefer a laid-out control, but do not miss it when Roblox has inserted
          // the avatar controls before their first layout pass.
          const rect = button.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) return candidate;
          if (!fallback) fallback = candidate;
        }
      }
    }
    return fallback;
  }

  function positionTrigger() {
    if (!triggerWrapper?.isConnected || !controlWrapper?.isConnected) return;
    const offsetParent = triggerWrapper.offsetParent || document.documentElement;
    const anchorRect = controlWrapper.getBoundingClientRect();
    const parentRect = offsetParent.getBoundingClientRect();
    const parentStyle = getComputedStyle(offsetParent);
    const scaleX = offsetParent.offsetWidth ? parentRect.width / offsetParent.offsetWidth : 1;
    const scaleY = offsetParent.offsetHeight ? parentRect.height / offsetParent.offsetHeight : 1;
    const borderLeft = parseFloat(parentStyle.borderLeftWidth) || 0;
    const borderTop = parseFloat(parentStyle.borderTopWidth) || 0;
    const left = (anchorRect.left - parentRect.left) / (scaleX || 1) - borderLeft + offsetParent.scrollLeft;
    const top = (anchorRect.top - parentRect.top) / (scaleY || 1) - borderTop + offsetParent.scrollTop;
    triggerWrapper.style.setProperty('left', `${left}px`, 'important');
    triggerWrapper.style.setProperty('top', `${top}px`, 'important');
    const zIndex = getComputedStyle(controlWrapper).zIndex;
    triggerWrapper.style.setProperty('z-index', zIndex === 'auto' ? '1' : zIndex, 'important');
  }

  function schedulePosition() {
    if (positionFrame) return;
    positionFrame = requestAnimationFrame(() => {
      positionFrame = 0;
      positionTrigger();
    });
  }

  function watchTriggerPosition(container, nativeWrapper, wrapper) {
    positionObserver?.disconnect();
    positionObserver = null;
    if (typeof ResizeObserver === 'function') {
      positionObserver = new ResizeObserver(schedulePosition);
      for (const element of new Set([container, nativeWrapper, wrapper, wrapper.offsetParent])) {
        if (element instanceof Element) positionObserver.observe(element);
      }
    }
    window.removeEventListener('resize', schedulePosition);
    window.removeEventListener('scroll', schedulePosition, true);
    window.addEventListener('resize', schedulePosition, { passive: true });
    window.addEventListener('scroll', schedulePosition, { passive: true, capture: true });
    schedulePosition();
  }

  function createTrigger(anchor) {
    const { container, wrapper: nativeWrapper, button: control } = anchor;
    if (!container.isConnected || nativeWrapper.parentElement !== container) return null;

    const wrapper = document.createElement('div');
    wrapper.id = WRAPPER_ID;
    wrapper.className = 'avatar-toggle-button RoImpr-outfits-control';

    const button = document.createElement('button');
    button.id = BUTTON_ID;
    button.type = 'button';
    const nativeClass = typeof control.className === 'string'
      ? control.className
      : 'foundation-web-button relative clip group/interactable focus-visible:outline-focus disabled:outline-none cursor-pointer relative flex items-center justify-center stroke-none padding-y-none select-none radius-medium text-label-large height-1200 padding-x-medium bg-action-standard content-action-standard';
    button.className = `${nativeClass} RoImpr-outfit-trigger`;
    button.innerHTML = `
      <div aria-hidden="true" data-testid="foundation-web-state-layer" class="absolute inset-[0] transition-colors group-hover/interactable:bg-[var(--color-state-hover)] group-active/interactable:bg-[var(--color-state-press)] group-disabled/interactable:bg-none"></div>
      <span class="flex items-center min-width-0 gap-small"><span class="padding-y-xsmall text-truncate-end text-no-wrap">Outfits</span></span>`;
    button.style.textDecoration = 'none';
    button.setAttribute('aria-label', 'Show this user’s outfits');
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-expanded', 'false');
    button.addEventListener('click', toggleGallery);

    wrapper.appendChild(button);
    container.insertBefore(wrapper, nativeWrapper);

    trigger = button;
    controlElement = control;
    controlWrapper = nativeWrapper;
    triggerWrapper = wrapper;
    profileContainer = container;
    watchTriggerPosition(container, nativeWrapper, wrapper);
    updateRateLimitUi();
    return button;
  }

  function stopDiscovery() {
    discoveryObserver?.disconnect();
    discoveryObserver = null;
    observedProfileContainers.clear();
    if (discoveryFrame) cancelAnimationFrame(discoveryFrame);
    discoveryFrame = 0;
  }

  function observeProfileContainer(container) {
    if (!discoveryObserver || !(container instanceof Element) || observedProfileContainers.has(container)) return;
    observedProfileContainers.add(container);
    discoveryObserver.observe(container, {
      attributes: true,
      subtree: true,
      attributeFilter: ['class', 'aria-label', 'title', 'data-testid', 'data-test', 'hidden']
    });
  }

  function trackProfileContainers(node) {
    if (!(node instanceof Element)) return;
    if (node.matches('.currently-wearing-avatar-with-background')) observeProfileContainer(node);
    for (const container of node.querySelectorAll('.currently-wearing-avatar-with-background')) {
      observeProfileContainer(container);
    }
  }

  function scheduleDiscovery() {
    if (discoveryFrame) return;
    discoveryFrame = requestAnimationFrame(() => {
      discoveryFrame = 0;
      if (!enabled || !profileUserId()) return;
      tryAttachTrigger();
    });
  }

  function isTriggerAttached() {
    return Boolean(
      trigger?.isConnected &&
      triggerWrapper?.isConnected &&
      controlElement?.isConnected &&
      controlWrapper?.isConnected &&
      profileContainer?.isConnected &&
      profileContainer.matches('.currently-wearing-avatar-with-background') &&
      trigger.parentElement === triggerWrapper &&
      triggerWrapper.parentElement === profileContainer &&
      controlWrapper.parentElement === profileContainer &&
      triggerWrapper.nextElementSibling === controlWrapper &&
      triggerWrapper.matches('.avatar-toggle-button') &&
      controlWrapper.matches('.avatar-toggle-button') &&
      controlElement.parentElement === controlWrapper
    );
  }

  function tryAttachTrigger() {
    if (!enabled || !currentUserId || !profileUserId()) return false;
    if (isTriggerAttached()) {
      trigger.dataset.userId = currentUserId;
      return true;
    }

    const anchor = find3DControl();
    if (!anchor) {
      // Roblox briefly removes/rebuilds the native 3D control during profile
      // hydration. Keep an already-mounted Outfits button instead of deleting it
      // just because its temporary positioning anchor is missing.
      if (trigger?.isConnected && triggerWrapper?.isConnected && trigger.parentElement === triggerWrapper) {
        return true;
      }
      if (trigger || triggerWrapper || controlWrapper) removeTrigger();
      return false;
    }

    // Reuse the existing button when Roblox replaces only the native 3D control.
    // This avoids a visible remove/recreate flicker and preserves the click handler.
    if (trigger?.isConnected && triggerWrapper?.isConnected && trigger.parentElement === triggerWrapper) {
      anchor.container.insertBefore(triggerWrapper, anchor.wrapper);
      controlElement = anchor.button;
      controlWrapper = anchor.wrapper;
      profileContainer = anchor.container;
      trigger.dataset.userId = currentUserId;
      watchTriggerPosition(anchor.container, anchor.wrapper, triggerWrapper);
      updateRateLimitUi();
      return true;
    }

    if (trigger || triggerWrapper || controlWrapper) removeTrigger();
    const button = createTrigger(anchor);
    if (!button) return false;
    button.dataset.userId = currentUserId;
    return true;
  }

  function startDiscovery() {
    if (!enabled || !currentUserId || !document.documentElement) return;
    tryAttachTrigger();
    if (discoveryObserver) return;

    discoveryObserver = new MutationObserver((records) => {
      if (!enabled || !profileUserId()) {
        stopDiscovery();
        return;
      }

      let controlsChanged = false;
      let positionChanged = false;
      for (const record of records) {
        const target = record.target instanceof Element ? record.target : record.target.parentElement;
        if (target?.matches?.('.currently-wearing-avatar-with-background') ||
            target?.closest?.('.currently-wearing-avatar-with-background')) {
          controlsChanged = true;
          if (record.type === 'attributes') positionChanged = true;
          break;
        }
        if (record.type === 'childList') {
          for (const node of record.addedNodes) {
            if (node.nodeType !== Node.ELEMENT_NODE) continue;
            if (node.matches?.('.currently-wearing-avatar-with-background') ||
                node.querySelector?.('.currently-wearing-avatar-with-background')) {
              trackProfileContainers(node);
              controlsChanged = true;
              break;
            }
          }
        }
        if (controlsChanged) break;
      }

      if (controlsChanged) {
        if (isTriggerAttached()) {
          if (positionChanged) schedulePosition();
        } else {
          scheduleDiscovery();
        }
      }
    });
    // Watch only page insertions globally. Attribute changes are watched only
    // inside the avatar-control container to avoid observing the whole Roblox UI.
    discoveryObserver.observe(document.documentElement, { childList: true, subtree: true });
    trackProfileContainers(document.documentElement);
  }

  function removeTrigger() {
    positionObserver?.disconnect();
    positionObserver = null;
    if (positionFrame) cancelAnimationFrame(positionFrame);
    positionFrame = 0;
    window.removeEventListener('resize', schedulePosition);
    window.removeEventListener('scroll', schedulePosition, true);
    triggerWrapper?.remove();
    trigger?.remove();
    trigger = null;
    controlElement = null;
    controlWrapper = null;
    triggerWrapper = null;
    profileContainer = null;
  }

  function handleRouteChange() {
    const nextId = profileUserId();
    const nextKey = `${location.pathname}:${nextId || ''}`;
    if (nextKey === routeKey) {
      if (nextId && enabled) {
        currentUserId = nextId;
        startDiscovery();
      }
      return;
    }
    routeKey = nextKey;
    stopDiscovery();
    if (!nextId) {
      currentUserId = null;
      removeTrigger();
      closeGallery();
      resetGalleryState();
      return;
    }
    if (currentUserId !== nextId) {
      removeTrigger();
      closeGallery();
      resetGalleryState();
    }
    currentUserId = nextId;
    if (!enabled) {
      removeTrigger();
      closeGallery();
      return;
    }
    startDiscovery();
  }

  function createModal() {
    const overlay = document.createElement('div');
    overlay.id = MODAL_ID;
    overlay.innerHTML = `
      <section class="RoImpr-outfits-dialog" role="dialog" aria-modal="true" aria-labelledby="RoImpr-outfits-title">
        <header class="RoImpr-outfits-header">
          <div class="RoImpr-outfits-heading">
            <h2 class="RoImpr-outfits-title" id="RoImpr-outfits-title">Outfits</h2>
          </div>
          <div class="RoImpr-outfits-header-actions">
            <button class="RoImpr-outfits-close" type="button" aria-label="Close outfits">×</button>
          </div>
        </header>
        <div class="RoImpr-outfits-status" data-role="status" aria-live="polite"></div>
        <div class="RoImpr-outfits-grid-wrap" data-role="grid-wrap">
          <div class="RoImpr-outfits-grid" data-role="grid"></div>
        </div>
        <div class="RoImpr-outfits-load-wrap" data-role="load-wrap" hidden>
          <button class="RoImpr-outfits-action" type="button" data-role="load-more" hidden>Load more</button>
        </div>
      </section>`;

    overlay.addEventListener('click', (event) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;
      if (target.closest('.RoImpr-outfits-close')) return;
      if (target === overlay) closeGallery();
    });
    overlay.querySelector('.RoImpr-outfits-close').addEventListener('click', closeGallery);
    overlay.querySelector('[data-role="load-more"]').addEventListener('click', () => loadOutfitPage(false));
    document.body.appendChild(overlay);
    modal = overlay;
    return modal;
  }

  function createDetailsModal() {
    if (detailsModal?.isConnected) return detailsModal;
    const overlay = document.createElement('div');
    overlay.id = DETAILS_MODAL_ID;
    overlay.innerHTML = `
      <section class="RoImpr-outfits-details-dialog" role="dialog" aria-modal="true" aria-labelledby="RoImpr-outfit-details-title">
        <section class="RoImpr-outfit-details" data-role="details" aria-live="polite">
          <div class="RoImpr-outfit-details-header">
            <div>
              <h3 class="RoImpr-outfit-details-title" id="RoImpr-outfit-details-title" data-role="details-title">Outfit details</h3>
              <p class="RoImpr-outfit-details-summary" data-role="details-summary"></p>
              
            </div>
          </div>
          <button class="RoImpr-outfit-details-close" type="button" data-role="details-close" aria-label="Close outfit details">×</button>
          <div class="RoImpr-outfit-details-main" data-role="details-main"></div>
          <div class="RoImpr-outfit-details-items" data-role="details-items"></div>
          <div class="RoImpr-outfit-details-note" data-role="details-note"></div>
        </section>
      </section>`;
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) closeOutfitDetails();
    });
    overlay.querySelector('[data-role="details-close"]').addEventListener('click', closeOutfitDetails);
    document.body.appendChild(overlay);
    detailsModal = overlay;
    return detailsModal;
  }
  function resetGalleryState() {
    nextCursor = null;
    loading = false;
    loadedUserId = null;
    outfits = [];
    thumbnails = new Map();
    thumbnailStates = new Map();
    thumbnailImageRetries = new Set();
    rateLimitedThumbnailItems = new Map();
    outfitDetailsCache = new Map();
    closeOutfitDetails();
    if (modal) {
      modal.querySelector('[data-role="grid"]').replaceChildren();
      modal.querySelector('[data-role="status"]').textContent = 'Open to load outfits.';
      modal.querySelector('[data-role="load-more"]').hidden = true;
      modal.querySelector('[data-role="load-wrap"]').hidden = true;
    }
  }

  function openGallery() {
    if (!enabled || !currentUserId) return;
    if (!modal) createModal();
    modal.dataset.open = 'true';
    trigger?.setAttribute('aria-expanded', 'true');
    if (!keydownAttached) {
      document.addEventListener('keydown', onKeydown);
      keydownAttached = true;
    }
    bodyOverflowBefore = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    updateRateLimitUi();
    if (loadedUserId !== currentUserId && !loading && !isRateLimited()) loadOutfitPage(true);
  }

  function closeGallery() {
    closeOutfitDetails();
    if (modal) modal.dataset.open = 'false';
    trigger?.setAttribute('aria-expanded', 'false');
    if (keydownAttached) {
      document.removeEventListener('keydown', onKeydown);
      keydownAttached = false;
    }
    if (document.body) document.body.style.overflow = bodyOverflowBefore;
  }

  function toggleGallery() {
    if (modal?.dataset.open === 'true') closeGallery();
    else openGallery();
  }

  function setStatus(message) {
    if (modal) modal.querySelector('[data-role="status"]').textContent = message;
  }

  function formatRemaining(milliseconds) {
    const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
    const minutes = Math.floor(seconds / 60);
    const remainder = seconds % 60;
    return minutes ? `${minutes}:${String(remainder).padStart(2, '0')}` : `${remainder}s`;
  }

  function updateRateLimitUi() {
    const remaining = Math.max(0, rateLimitUntil - Date.now());
    const locked = remaining > 0;
    if (trigger?.isConnected) {
      trigger.disabled = locked;
      trigger.setAttribute('aria-disabled', String(locked));
    }
    const loadButton = modal?.querySelector('[data-role="load-more"]');
    if (loadButton) loadButton.disabled = loading || locked;
    if (locked && modal?.dataset.open === 'true' && rateLimitContext) {
      setStatus(`${rateLimitContext} Try again in ${formatRemaining(remaining)}.`);
    }
    if (!locked && rateLimitUntil) {
      rateLimitUntil = 0;
      rateLimitContext = '';
      if (rateLimitTimer) {
        clearInterval(rateLimitTimer);
        rateLimitTimer = null;
      }
      if (modal?.dataset.open === 'true') setStatus('You can try again now.');
      if (rateLimitedThumbnailItems.size) {
        const retryItems = [...rateLimitedThumbnailItems.values()];
        rateLimitedThumbnailItems.clear();
        loadOutfitThumbnails(retryItems, true);
      }
    }
  }

  function applyRateLimit(result, source) {
    const duration = Math.max(1000, Math.min(3600000, Number(result?.retryAfterMs) || 15000));
    rateLimitUntil = Math.max(rateLimitUntil, Date.now() + duration);
    rateLimitContext = `Roblox rate-limited ${source}.`;
    updateRateLimitUi();
    if (!rateLimitTimer) rateLimitTimer = window.setInterval(updateRateLimitUi, 1000);
  }

  function isRateLimited() {
    return Date.now() < rateLimitUntil;
  }

  function normalizeOutfits(payload) {
    const list = Array.isArray(payload) ? payload :
      Array.isArray(payload?.data) ? payload.data :
      Array.isArray(payload?.outfits) ? payload.outfits :
      Array.isArray(payload?.items) ? payload.items : [];
    const normalizedItems = [];
    for (const item of list) {
      const id = String(item?.id ?? item?.userOutfitId ?? item?.outfitId ?? '');
      if (!/^\d{1,20}$/.test(id)) continue;
      if (item?.isEditable === false || item?.IsEditable === false) continue;
      const outfitType = item?.outfitType ?? item?.OutfitType ?? null;
      if (outfitType && outfitType !== 'Avatar') continue;
      normalizedItems.push({ id, name: String(item?.name ?? item?.Name ?? `Outfit ${id}`).trim().slice(0, 100) || `Outfit ${id}` });
    }
    const rawCursor = payload?.paginationToken ?? payload?.nextPageCursor ?? payload?.nextCursor ?? payload?.nextPageCursorValue;
    const cursor = typeof rawCursor === 'string' && rawCursor.trim() ? rawCursor : null;
    return { items: normalizedItems, nextCursor: cursor };
  }

  function normalizeThumbnails(payload) {
    const list = Array.isArray(payload?.data) ? payload.data : Array.isArray(payload) ? payload : [];
    const result = new Map();
    for (const item of list) {
      const id = String(item?.targetId ?? item?.userOutfitId ?? item?.id ?? '');
      if (!/^\d{1,20}$/.test(id)) continue;
      const state = String(item?.state ?? item?.State ?? '').trim().toLowerCase();
      const rawUrl = String(item?.imageUrl ?? item?.image ?? '');
      let imageUrl = '';
      if (rawUrl) {
        try {
          const url = new URL(rawUrl);
          if (url.protocol === 'https:' && !url.username && !url.password &&
              (url.hostname === 'rbxcdn.com' || url.hostname.endsWith('.rbxcdn.com'))) imageUrl = url.href;
        } catch {}
      }
      result.set(id, { state, imageUrl });
    }
    return result;
  }

  async function requestOutfits(userId, cursor) {
    return chrome.runtime.sendMessage({ type: 'ROIMPR_OUTFITS_PAGE', userId, paginationToken: cursor });
  }

  async function requestThumbnails(ids) {
    return chrome.runtime.sendMessage({ type: 'ROIMPR_OUTFITS_THUMBNAILS', outfitIds: ids });
  }

  async function requestOutfitDetails(outfitId) {
    return chrome.runtime.sendMessage({ type: 'ROIMPR_OUTFITS_DETAILS', outfitId });
  }

  async function requestOutfitDetailsEnrichment(outfitId, details) {
    return chrome.runtime.sendMessage({
      type: 'ROIMPR_OUTFITS_DETAILS_ENRICH',
      outfitId,
      name: details.name,
      truncated: details.truncated === true,
      items: details.items
    });
  }

  async function requestOutfitDetailsBundleEnrichment(outfitId, details) {
    return chrome.runtime.sendMessage({
      type: 'ROIMPR_OUTFITS_BUNDLES_ENRICH',
      outfitId,
      name: details.name,
      truncated: details.truncated === true,
      items: details.items
    });
  }

  async function loadOutfitThumbnails(items, force = false) {
    const validItems = items.filter((item) => item && /^\d{1,20}$/.test(String(item.id)));
    if (!validItems.length) return;
    if (force) {
      for (const item of validItems) {
        thumbnails.delete(item.id);
        thumbnailStates.delete(item.id);
      }
    }
    let pending = new Map(validItems.filter((item) => !thumbnails.has(item.id)).map((item) => [item.id, item]));
    if (!pending.size) return;

    for (let attempt = 0; attempt < 3 && pending.size; attempt += 1) {
      let result;
      try {
        result = await requestThumbnails([...pending.keys()]);
      } catch {
        result = { ok: false, status: 0 };
      }
      if (result?.status === 429) {
        applyRateLimit(result, 'thumbnail requests');
        for (const [id, item] of pending) {
          rateLimitedThumbnailItems.set(id, item);
          setCardThumbnailPlaceholder(id, 'Rate limited · retrying');
        }
        return;
      }
      if (result?.ok) {
        const received = normalizeThumbnails(result.payload);
        for (const [id, item] of pending) {
          const thumbnail = received.get(id);
          const state = thumbnail?.state || '';
          if (thumbnail?.imageUrl && state !== 'pending' && state !== 'error') {
            thumbnails.set(id, thumbnail.imageUrl);
            thumbnailStates.set(id, 'completed');
            pending.delete(id);
            updateOutfitThumbnail(item);
          } else {
            thumbnailStates.set(id, state || 'pending');
          }
        }
      }
      if (pending.size && attempt < 2) await new Promise((resolve) => setTimeout(resolve, 350 * (attempt + 1)));
    }

    for (const [id] of pending) {
      thumbnailStates.set(id, 'unavailable');
      setCardThumbnailPlaceholder(id, 'Preview unavailable');
      if (selectedOutfitId === id) updateDetailsOutfitImage(id);
    }
  }

  function setCardThumbnailPlaceholder(outfitId, message) {
    const wrap = modal?.querySelector(`[data-outfit-id="${outfitId}"] .RoImpr-outfit-image-wrap`);
    if (!wrap) return;
    wrap.replaceChildren();
    const placeholder = document.createElement('span');
    placeholder.className = 'RoImpr-outfit-placeholder';
    placeholder.textContent = message;
    wrap.appendChild(placeholder);
  }

  function retryOutfitThumbnail(outfit, preview = null) {
    if (thumbnailImageRetries.has(outfit.id)) {
      thumbnailStates.set(outfit.id, 'unavailable');
      setCardThumbnailPlaceholder(outfit.id, 'Preview unavailable');
      if (preview) preview.textContent = 'Preview unavailable';
      return;
    }
    thumbnailImageRetries.add(outfit.id);
    thumbnails.delete(outfit.id);
    thumbnailStates.delete(outfit.id);
    setCardThumbnailPlaceholder(outfit.id, 'Retrying preview…');
    if (preview) preview.textContent = 'Retrying preview…';
    loadOutfitThumbnails([outfit], true);
  }

  function updateOutfitThumbnail(outfit) {
    const wrap = modal?.querySelector(`[data-outfit-id="${outfit.id}"] .RoImpr-outfit-image-wrap`);
    const imageUrl = thumbnails.get(outfit.id);
    if (!wrap || !imageUrl) return;
    wrap.replaceChildren();
    const image = document.createElement('img');
    image.className = 'RoImpr-outfit-image';
    image.loading = 'lazy';
    image.decoding = 'async';
    image.alt = outfit.name;
    image.src = imageUrl;
    image.addEventListener('error', () => {
      image.remove();
      retryOutfitThumbnail(outfit);
    }, { once: true });
    wrap.appendChild(image);
    if (selectedOutfitId === outfit.id) {
      selectedOutfitThumbnailUrl = imageUrl;
      updateDetailsOutfitImage(outfit.id);
    }
  }

  function createOutfitCard(outfit) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'RoImpr-outfit-card';
    card.setAttribute('aria-pressed', 'false');
    card.dataset.outfitId = outfit.id;

    const imageWrap = document.createElement('span');
    imageWrap.className = 'RoImpr-outfit-image-wrap';
    const imageUrl = thumbnails.get(outfit.id);
    if (imageUrl) {
      const image = document.createElement('img');
      image.className = 'RoImpr-outfit-image';
      image.loading = 'lazy';
      image.decoding = 'async';
      image.alt = outfit.name;
      image.src = imageUrl;
      image.addEventListener('error', () => {
        image.remove();
        retryOutfitThumbnail(outfit);
      }, { once: true });
      imageWrap.appendChild(image);
    } else {
      const placeholder = document.createElement('span');
      placeholder.className = 'RoImpr-outfit-placeholder';
      placeholder.textContent = thumbnailStates.get(outfit.id) === 'unavailable'
        ? 'Preview unavailable' : 'Loading preview…';
      imageWrap.appendChild(placeholder);
    }

    const name = document.createElement('span');
    name.className = 'RoImpr-outfit-name';
    name.textContent = outfit.name;
    card.append(imageWrap, name);
    card.addEventListener('click', () => selectOutfit(outfit, card));
    return card;
  }
  function renderOutfits(newItems) {
    if (!modal) return;
    const grid = modal.querySelector('[data-role="grid"]');
    const fragment = document.createDocumentFragment();
    for (const outfit of newItems) fragment.appendChild(createOutfitCard(outfit));
    grid.appendChild(fragment);
    const loadButton = modal.querySelector('[data-role="load-more"]');
    loadButton.hidden = !nextCursor;
    modal.querySelector('[data-role="load-wrap"]').hidden = !nextCursor;
    loadButton.disabled = loading || isRateLimited();
  }

  function isOutfitDetailsOpen() {
    return detailsModal?.dataset.open === 'true';
  }

  function closeOutfitDetails() {
    detailRequestToken += 1;
    selectedOutfitId = null;
    selectedOutfitThumbnailUrl = '';
    if (detailsModal) detailsModal.dataset.open = 'false';
    const panel = detailsModal?.querySelector('[data-role="details"]');
    if (panel) {
      panel.querySelector('[data-role="details-main"]').replaceChildren();
      panel.querySelector('[data-role="details-items"]').replaceChildren();
      panel.querySelector('[data-role="details-note"]').textContent = '';
    }
    modal?.querySelectorAll('.RoImpr-outfit-card[aria-pressed="true"]').forEach((card) => {
      card.setAttribute('aria-pressed', 'false');
    });
  }
  function safeImageUrl(value) {
    if (typeof value !== 'string' || value.length > 4096) return '';
    try {
      const url = new URL(value);
      const host = url.hostname.toLowerCase();
      return url.protocol === 'https:' && !url.username && !url.password &&
        (host === 'rbxcdn.com' || host.endsWith('.rbxcdn.com')) ? url.href : '';
    } catch {
      return '';
    }
  }

  function updateDetailsOutfitImage(outfitId) {
    if (selectedOutfitId !== outfitId || !isOutfitDetailsOpen()) return;
    const preview = detailsModal?.querySelector('[data-role="details-main"] .RoImpr-outfit-details-preview');
    if (!preview) return;
    const imageUrl = selectedOutfitThumbnailUrl || thumbnails.get(outfitId);
    if (!imageUrl) {
      preview.textContent = thumbnailStates.get(outfitId) === 'unavailable'
        ? 'Preview unavailable' : 'Loading preview…';
      return;
    }
    preview.replaceChildren();
    const image = document.createElement('img');
    image.alt = 'Outfit preview';
    image.src = imageUrl;
    image.addEventListener('error', () => {
      image.remove();
      const outfit = outfits.find((item) => item.id === outfitId);
      if (outfit) retryOutfitThumbnail(outfit, preview);
      else preview.textContent = 'Preview unavailable';
    }, { once: true });
    preview.appendChild(image);
  }

  function formatRobux(value) {
    return 'R$ ' + Number(value).toLocaleString(undefined, { maximumFractionDigits: 0 });
  }

  function getOutfitItemCost(item) {
    if (item.bundleId) return null;
    const valid = (value) => value !== null && value !== undefined && value !== '' &&
      Number.isFinite(Number(value)) && Number(value) >= 0;
    if (item.isOffSale) {
      return valid(item.lowestResalePrice)
        ? { value: Number(item.lowestResalePrice), kind: 'resale' }
        : null;
    }
    if (valid(item.price)) return { value: Number(item.price), kind: 'price' };
    if (valid(item.lowestResalePrice)) return { value: Number(item.lowestResalePrice), kind: 'resale' };
    return null;
  }

  function getOutfitBundleCost(item) {
    const valid = (value) => value !== null && value !== undefined && value !== '' &&
      Number.isFinite(Number(value)) && Number(value) >= 0;
    if (item.bundleIsOffSale) {
      return valid(item.bundleLowestResalePrice)
        ? { value: Number(item.bundleLowestResalePrice), kind: 'resale' }
        : null;
    }
    if (valid(item.bundlePrice)) return { value: Number(item.bundlePrice), kind: 'price' };
    if (valid(item.bundleLowestResalePrice)) {
      return { value: Number(item.bundleLowestResalePrice), kind: 'resale' };
    }
    return null;
  }

  function getAnimationPackCost(items) {
    const countedBundles = new Set();
    const countedAssets = new Set();
    let value = 0;
    let knownCount = 0;
    let unknownCount = 0;
    let hasResale = false;

    for (const item of items) {
      const bundleId = String(item.bundleId || '');
      if (bundleId) {
        if (countedBundles.has(bundleId)) continue;
        countedBundles.add(bundleId);

        const members = items.filter((candidate) => String(candidate.bundleId || '') === bundleId);
        const bundleCost = members.map(getOutfitBundleCost).find(Boolean);
        if (bundleCost) {
          value += bundleCost.value;
          knownCount += 1;
          hasResale ||= bundleCost.kind === 'resale';
          continue;
        }

        for (const member of members) {
          const assetId = String(member.id || '');
          if (!assetId || countedAssets.has(assetId)) continue;
          countedAssets.add(assetId);
          const itemCost = getOutfitItemCost({ ...member, bundleId: '' });
          if (itemCost) {
            value += itemCost.value;
            knownCount += 1;
            hasResale ||= itemCost.kind === 'resale';
          } else {
            unknownCount += 1;
          }
        }
        continue;
      }

      const assetId = String(item.id || '');
      if (assetId && countedAssets.has(assetId)) continue;
      if (assetId) countedAssets.add(assetId);
      const itemCost = getOutfitItemCost(item);
      if (itemCost) {
        value += itemCost.value;
        knownCount += 1;
        hasResale ||= itemCost.kind === 'resale';
      } else {
        unknownCount += 1;
      }
    }

    return { value, knownCount, unknownCount, hasResale };
  }

  function getOutfitPricing(items) {
    const countedBundles = new Set();
    let knownTotal = 0;
    let knownCount = 0;
    let unknownCount = 0;

    const animations = items.filter(isAnimationAsset);
    if (animations.length) {
      const animationCost = getAnimationPackCost(animations);
      if (animationCost.knownCount) {
        knownTotal += animationCost.value;
        knownCount += 1;
      }
      if (animationCost.unknownCount) unknownCount += 1;
    }

    for (const item of items) {
      if (isAnimationAsset(item)) continue;

      if (item.bundleId) {
        const bundleId = String(item.bundleId);
        if (countedBundles.has(bundleId)) continue;
        countedBundles.add(bundleId);
        const bundleCost = getOutfitBundleCost(item);
        if (bundleCost) {
          knownTotal += bundleCost.value;
          knownCount += 1;
        } else {
          unknownCount += 1;
        }
        continue;
      }

      const itemCost = getOutfitItemCost(item);
      if (itemCost) {
        knownTotal += itemCost.value;
        knownCount += 1;
      } else {
        unknownCount += 1;
      }
    }

    return { knownTotal, knownCount, unknownCount };
  }

  function getBundleDisplayType(bundleType) {
    const type = String(bundleType || '').toLowerCase();
    if (type.includes('animation')) return 'Animation pack';
    if (type.includes('dynamichead')) return 'Dynamic head bundle';
    if (type.includes('body')) return 'Character bundle';
    if (type.includes('shoe')) return 'Shoe bundle';
    return 'Bundle';
  }

  function getBundleAssetPriority(item, bundleType) {
    const type = String(bundleType || '').toLowerCase();
    const id = Number(item.assetTypeId);
    if (type.includes('animation')) {
      return ({ 55: 100, 51: 95, 53: 90, 52: 85, 50: 80, 48: 75, 54: 70, 56: 65, 49: 60 })[id] || 0;
    }
    if (type.includes('dynamichead')) return id === 79 ? 100 : id === 17 ? 90 : 0;
    if (type.includes('body')) return id === 17 ? 100 : id === 27 ? 90 : id === 25 || id === 26 ? 80 : 70;
    if (type.includes('shoe')) return id === 70 ? 100 : id === 71 ? 95 : 0;
    return item.imageUrl ? 10 : 0;
  }

  function isAnimationAsset(item) {
    const typeId = Number(item?.assetTypeId);
    const type = String(item?.assetType || '').toLowerCase();
    return [24, 48, 49, 50, 51, 52, 53, 54, 55, 56, 61, 78].includes(typeId) ||
      /animation/.test(type);
  }

  function isOutfitBundleCandidate(item) {
    const typeId = Number(item?.assetTypeId);
    const type = String(item?.assetType || '').toLowerCase();
    const name = String(item?.name || '').toLowerCase();
    return isAnimationAsset(item) ||
      [17, 25, 26, 27, 28, 29, 30, 31, 70, 71, 79].includes(typeId) ||
      /(head|body|torso|arm|leg|dynamic|shoe)/.test(type) ||
      /(?:^|\s)(head|torso|left arm|right arm|left leg|right leg)(?:\s|$)/.test(name);
  }

  function getOutfitDisplayItems(items) {
    const displayItems = [];
    const bundlesById = new Map();

    for (const item of items) {
      const isAnimationPack = isAnimationAsset(item);
      if (!item.bundleId && !isAnimationPack) {
        displayItems.push(item);
        continue;
      }

      const groupKey = isAnimationPack ? '__roimpr-animation-pack__' : String(item.bundleId);
      let grouped = bundlesById.get(groupKey);
      if (!grouped) {
        grouped = {
          ...item,
          isAnimationPack,
          representativePriority: -1,
          bundleImageUrl: item.bundleImageUrl || '',
          animationItems: isAnimationPack ? [] : null,
          animationAssetIds: isAnimationPack ? new Set() : null
        };
        bundlesById.set(groupKey, grouped);
        displayItems.push(grouped);
      }

      if (isAnimationPack) {
        grouped.isAnimationPack = true;
        grouped.bundleName = 'Animation pack';
        grouped.bundleType = 'Animations';

        const assetId = String(item.id || '');
        if (!assetId || !grouped.animationAssetIds.has(assetId)) {
          if (assetId) grouped.animationAssetIds.add(assetId);
          grouped.animationItems.push(item);
        }

        if (item.bundleId && !grouped.bundleId) grouped.bundleId = item.bundleId;
      }

      if (!grouped.bundleImageUrl && item.bundleImageUrl) {
        grouped.bundleImageUrl = item.bundleImageUrl;
      }
      const priority = getBundleAssetPriority(item, item.bundleType);
      if (priority > grouped.representativePriority ||
          (!grouped.imageUrl && item.imageUrl)) {
        grouped.representativePriority = priority;
        grouped.id = item.id;
        grouped.imageUrl = item.imageUrl || grouped.imageUrl;
        grouped.assetType = item.assetType || grouped.assetType;
        grouped.assetTypeId = item.assetTypeId ?? grouped.assetTypeId;
      }
    }

    for (const grouped of bundlesById.values()) {
      if (!grouped.isAnimationPack) continue;
      const animationCost = getAnimationPackCost(grouped.animationItems);
      grouped.animationPrice = animationCost.knownCount ? animationCost.value : null;
      grouped.animationPriceIncomplete = animationCost.unknownCount > 0;
      grouped.animationPriceIsResale = animationCost.hasResale;
      delete grouped.animationAssetIds;
    }
    return displayItems;
  }

  function getAssetTypeLabel(item) {
    const value = String(item?.assetType || '').trim();
    if (!value || /^\d+$/.test(value)) return '';
    return value.replace(/[\s(\[]+\d+[)\]]?\s*$/, '').trim();
  }

  function renderOutfitDetails(outfit, details) {
    if (!detailsModal || selectedOutfitId !== outfit.id || !isOutfitDetailsOpen()) return;
    const panel = detailsModal.querySelector('[data-role="details"]');
    const title = panel.querySelector('[data-role="details-title"]');
    const summary = panel.querySelector('[data-role="details-summary"]');
    const main = panel.querySelector('[data-role="details-main"]');
    const itemContainer = panel.querySelector('[data-role="details-items"]');
    const note = panel.querySelector('[data-role="details-note"]');
    const pending = details.detailsPending === true;
    const bundlePending = details.bundlePending === true;
    const failed = details.enrichmentFailed === true;

    title.textContent = details.name || outfit.name;
    summary.textContent = 'Outfit ID: ' + outfit.id;
    const items = Array.isArray(details.items) ? details.items : [];
    const displayItems = getOutfitDisplayItems(items);
    main.replaceChildren();

    const preview = document.createElement('div');
    preview.className = 'RoImpr-outfit-details-preview';
    main.appendChild(preview);
    updateDetailsOutfitImage(outfit.id);

    const cost = document.createElement('div');
    cost.className = 'RoImpr-outfit-details-total';
    main.appendChild(cost);
    const pricing = getOutfitPricing(items);
    cost.textContent = pending ? 'Loading prices…' : !items.length || failed || !pricing.knownCount
      ? 'Value unavailable'
      : 'Value: ' + formatRobux(pricing.knownTotal) + (pricing.unknownCount ? '+' : '');

    const fragment = document.createDocumentFragment();
    for (const item of displayItems) {
      const card = document.createElement('a');
      const isAnimationPack = item.isAnimationPack === true;
      card.className = 'RoImpr-outfit-item' + (isAnimationPack ? ' RoImpr-animation-pack' : '');
      const hasBundle = Boolean(item.bundleId);
      const bundleName = isAnimationPack ? 'Animation pack' : item.bundleName || 'Original bundle';
      card.href = hasBundle
        ? 'https://www.roblox.com/bundles/' + encodeURIComponent(String(item.bundleId)) + '/'
        : 'https://www.roblox.com/catalog/' + encodeURIComponent(String(item.id)) + '/';
      card.target = '_blank';
      card.rel = 'noopener noreferrer';
      card.setAttribute('aria-label', hasBundle
        ? 'Open ' + bundleName + ' bundle in Roblox catalog'
        : isAnimationPack
          ? 'Open animation pack item in Roblox catalog'
          : 'Open ' + (item.name || 'Item') + ' in Roblox catalog');

      const imageWrap = document.createElement('div');
      imageWrap.className = 'RoImpr-outfit-item-image';
      const imageUrl = safeImageUrl(hasBundle ? item.bundleImageUrl || item.imageUrl : item.imageUrl);
      if (imageUrl) {
        const image = document.createElement('img');
        image.loading = 'lazy';
        image.decoding = 'async';
        image.alt = '';
        image.src = imageUrl;
        image.addEventListener('error', () => { image.remove(); imageWrap.textContent = 'No image'; }, { once: true });
        imageWrap.appendChild(image);
      } else {
        imageWrap.textContent = pending || bundlePending ? 'Loading…' : 'No image';
      }

      const copy = document.createElement('div');
      copy.className = 'RoImpr-outfit-item-copy';
      const name = document.createElement('span');
      name.className = 'RoImpr-outfit-item-name';
      name.textContent = isAnimationPack || hasBundle ? bundleName : item.name || 'Item';

      const meta = document.createElement('span');
      meta.className = 'RoImpr-outfit-item-meta';
      let priceLabel = '';
      if (pending) {
        priceLabel = 'Loading…';
      } else if (!failed) {
        if (isAnimationPack) {
          priceLabel = item.animationPrice !== null && item.animationPrice !== undefined
            ? 'Value: ' + formatRobux(item.animationPrice) + (item.animationPriceIncomplete ? '+' : '')
            : 'Value unavailable';
        } else if (hasBundle) {
          const bundleCost = getOutfitBundleCost(item);
          priceLabel = bundleCost
            ? 'Value: ' + formatRobux(bundleCost.value)
            : item.bundleIsOffSale ? 'Off sale' : 'Value unavailable';
        } else {
          const itemCost = getOutfitItemCost(item);
          priceLabel = itemCost
            ? 'Value: ' + formatRobux(itemCost.value)
            : item.isOffSale ? 'Off sale' : 'Value unavailable';
        }
      }

      const typeLabel = isAnimationPack ? 'Animation pack' : hasBundle ? getBundleDisplayType(item.bundleType) : getAssetTypeLabel(item);
      meta.textContent = [typeLabel, priceLabel].filter(Boolean).join(' · ');
      copy.append(name, meta);
      if (isAnimationPack && Array.isArray(item.animationItems) && item.animationItems.length) {
        const animationList = document.createElement('div');
        animationList.className = 'RoImpr-animation-items';
        for (const animation of item.animationItems) {
          const entry = document.createElement('span');
          entry.className = 'RoImpr-animation-item';

          const thumb = document.createElement('span');
          thumb.className = 'RoImpr-animation-thumb';
          const thumbUrl = safeImageUrl(animation.imageUrl);
          if (thumbUrl) {
            const image = document.createElement('img');
            image.loading = 'lazy';
            image.decoding = 'async';
            image.alt = '';
            image.src = thumbUrl;
            thumb.appendChild(image);
          } else {
            thumb.textContent = String(animation.name || animation.assetType || 'A').trim().slice(0, 1).toUpperCase();
          }

          const label = document.createElement('span');
          label.className = 'RoImpr-animation-name';
          label.textContent = animation.name || getAssetTypeLabel(animation) || 'Animation';
          entry.append(thumb, label);
          animationList.appendChild(entry);
        }
        copy.appendChild(animationList);
      }
      card.append(imageWrap, copy);
      fragment.appendChild(card);
    }
    itemContainer.replaceChildren(fragment);

    note.textContent = pending ? 'Loading item details…' :
      bundlePending ? 'Loading bundle details…' :
      failed ? details.errorMessage || 'Some item details could not be loaded.' :
      [
        details.catalogAvailable === false ? 'Catalog pricing is temporarily unavailable.' : '',
        details.bundleLookupAvailable === false || details.bundlePricingAvailable === false
          ? 'Some original bundles or bundle prices could not be loaded.' : '',
        details.bundleThumbnailsAvailable === false ? 'Some original bundle images may be unavailable.' : '',
        details.thumbnailsAvailable === false ? 'Some item images may be unavailable.' : ''
      ].filter(Boolean).join(' ');
  }
  async function selectOutfit(outfit, card) {
    if (!modal) return;
    if (!detailsModal) createDetailsModal();
    for (const item of modal.querySelectorAll('.RoImpr-outfit-card')) {
      item.setAttribute('aria-pressed', String(item === card));
    }
    const clickedImage = card?.querySelector('.RoImpr-outfit-image');
    selectedOutfitThumbnailUrl = safeImageUrl(
      thumbnails.get(outfit.id) || clickedImage?.currentSrc || clickedImage?.src
    );
    selectedOutfitId = outfit.id;
    const token = ++detailRequestToken;
    detailsModal.dataset.open = 'true';
    const panel = detailsModal.querySelector('[data-role="details"]');
    panel.querySelector('[data-role="details-title"]').textContent = outfit.name;
    panel.querySelector('[data-role="details-summary"]').textContent = 'Outfit ID: ' + outfit.id;
    panel.querySelector('[data-role="details-main"]').replaceChildren();

    const preview = document.createElement('div');
    preview.className = 'RoImpr-outfit-details-preview';
    preview.textContent = 'Loading preview…';
    panel.querySelector('[data-role="details-main"]').appendChild(preview);
    const loading = document.createElement('div');
    loading.className = 'RoImpr-outfit-details-loading';
    loading.textContent = 'Loading items…';
    panel.querySelector('[data-role="details-main"]').appendChild(loading);
    panel.querySelector('[data-role="details-items"]').replaceChildren();
    panel.querySelector('[data-role="details-note"]').textContent = '';

    const cached = outfitDetailsCache.get(outfit.id);
    if (cached) {
      renderOutfitDetails(outfit, cached);
      return;
    }

    try {
      const result = await requestOutfitDetails(outfit.id);
      if (token !== detailRequestToken || selectedOutfitId !== outfit.id || !isOutfitDetailsOpen()) return;
      if (!result?.ok || !result.payload || !Array.isArray(result.payload.items)) {
        if (result?.status === 429) applyRateLimit(result, 'outfit detail requests');
        const error = document.createElement('div');
        error.className = 'RoImpr-outfit-details-loading';
        error.textContent = result?.message || 'Could not load outfit details.';
        panel.querySelector('[data-role="details-main"]').replaceChildren(preview, error);
        return;
      }

      const base = { ...result.payload, detailsPending: true };
      renderOutfitDetails(outfit, base);
      if (!base.detailsPending) return;

      const needsBundles = base.items.some(isOutfitBundleCandidate);
      const bundlePromise = needsBundles
        ? requestOutfitDetailsBundleEnrichment(outfit.id, base).catch(() => ({
            ok: false,
            message: 'Could not connect to Roblox.'
          }))
        : Promise.resolve(null);

      let enriched;
      try {
        enriched = await requestOutfitDetailsEnrichment(outfit.id, base);
      } catch {
        enriched = { ok: false, message: 'Could not connect to Roblox.' };
      }
      if (token !== detailRequestToken || selectedOutfitId !== outfit.id || !isOutfitDetailsOpen()) return;

      if (!enriched?.ok || !enriched.payload || !Array.isArray(enriched.payload.items)) {
        if (enriched?.status === 429) applyRateLimit(enriched, 'outfit item details');
        renderOutfitDetails(outfit, {
          ...base,
          detailsPending: false,
          enrichmentFailed: true,
          errorMessage: enriched?.message || 'Could not load item prices and images.'
        });
        return;
      }

      const catalogDetails = { ...enriched.payload, detailsPending: false };
      if (catalogDetails.retryAfterMs > 0) {
        applyRateLimit({ retryAfterMs: catalogDetails.retryAfterMs }, 'outfit item details');
      }
      renderOutfitDetails(outfit, catalogDetails);
      if (!catalogDetails.bundlePending) {
        if (catalogDetails.catalogAvailable && catalogDetails.thumbnailsAvailable) {
          outfitDetailsCache.set(outfit.id, catalogDetails);
        }
        return;
      }

      let bundles = await bundlePromise;
      if (!bundles) {
        bundles = await requestOutfitDetailsBundleEnrichment(outfit.id, catalogDetails).catch(() => ({
          ok: false,
          message: 'Could not connect to Roblox.'
        }));
      }
      if (token !== detailRequestToken || selectedOutfitId !== outfit.id || !isOutfitDetailsOpen()) return;

      if (!bundles?.ok || !bundles.payload || !Array.isArray(bundles.payload.items)) {
        if (bundles?.status === 429) applyRateLimit(bundles, 'outfit bundle requests');
        renderOutfitDetails(outfit, {
          ...catalogDetails,
          bundlePending: false,
          bundleLookupAvailable: false,
          errorMessage: bundles?.message || 'Bundle details are unavailable.'
        });
        return;
      }

      if (bundles.payload.retryAfterMs > 0) {
        applyRateLimit({ retryAfterMs: bundles.payload.retryAfterMs }, 'outfit bundle requests');
      }
      const bundleItems = new Map(bundles.payload.items.map((item) => [String(item.id), item]));
      const mergedItems = catalogDetails.items.map((item) => {
        const bundleItem = bundleItems.get(String(item.id));
        if (!bundleItem) return item;
        return {
          ...item,
          bundleId: bundleItem.bundleId,
          bundleName: bundleItem.bundleName,
          bundleType: bundleItem.bundleType,
          bundleImageUrl: bundleItem.bundleImageUrl,
          bundlePrice: bundleItem.bundlePrice,
          bundleLowestResalePrice: bundleItem.bundleLowestResalePrice,
          bundleIsOffSale: bundleItem.bundleIsOffSale
        };
      });
      const finalDetails = {
        ...catalogDetails,
        ...bundles.payload,
        items: mergedItems,
        bundlePending: false
      };
      renderOutfitDetails(outfit, finalDetails);
      if (
        catalogDetails.catalogAvailable &&
        catalogDetails.thumbnailsAvailable &&
        bundles.payload.bundleLookupAvailable &&
        bundles.payload.bundlePricingAvailable &&
        bundles.payload.bundleThumbnailsAvailable
      ) {
        outfitDetailsCache.set(outfit.id, finalDetails);
      }
    } catch {
      if (token !== detailRequestToken || selectedOutfitId !== outfit.id || !isOutfitDetailsOpen()) return;
      panel.querySelector('[data-role="details-main"]').textContent = 'Could not connect to Roblox.';
    }
  }


  function apiErrorMessage(result) {
    if (result?.status === 403 || result?.status === 401) return 'Roblox does not allow this outfit list to be viewed.';
    if (result?.status === 429) return 'Roblox is rate-limiting outfit requests.';
    if (result?.status === 404) return 'This profile or its outfit list could not be found.';
    return result?.message || 'Could not load outfits from Roblox.';
  }

  async function loadOutfitPage(reset) {
    if (loading || !currentUserId || !modal) return;
    if (isRateLimited()) {
      updateRateLimitUi();
      return;
    }
    if (reset) resetGalleryState();
    if (!reset && !nextCursor) {
      const loadButton = modal.querySelector('[data-role="load-more"]');
      loadButton.hidden = true;
      return;
    }

    loading = true;
    const requestedCursor = reset ? null : nextCursor;
    const loadButton = modal.querySelector('[data-role="load-more"]');
    setStatus(requestedCursor ? 'Loading more outfits…' : 'Loading outfits…');
    loadButton.disabled = true;

    try {
      const result = await requestOutfits(currentUserId, requestedCursor);
      if (!result?.ok) {
        if (result?.status === 429) applyRateLimit(result, 'outfit requests');
        throw new Error(apiErrorMessage(result));
      }

      const normalized = normalizeOutfits(result.payload);
      const newItems = normalized.items.filter((item) => !outfits.some((existing) => existing.id === item.id));
      outfits.push(...newItems);
      nextCursor = normalized.nextCursor;
      loadedUserId = currentUserId;
      if (result.retryAfterMs > 0 && nextCursor) applyRateLimit(result, 'outfit requests');
      renderOutfits(newItems);
      if (newItems.length) loadOutfitThumbnails(newItems);
      if (!outfits.length) {
        const empty = document.createElement('div');
        empty.className = 'RoImpr-outfits-empty';
        empty.textContent = "User's inventory is private.";
        modal.querySelector('[data-role="grid"]').appendChild(empty);
        setStatus('');
      } else if (!isRateLimited()) {
        setStatus('');
      }
    } catch (error) {
      if (!isRateLimited()) setStatus(error instanceof Error ? error.message : 'Could not load outfits from Roblox.');
      if (!outfits.length) {
        const empty = document.createElement('div');
        empty.className = 'RoImpr-outfits-empty';
        empty.textContent = 'Outfits could not be loaded. Close and reopen the gallery to retry.';
        modal.querySelector('[data-role="grid"]').replaceChildren(empty);
      }
    } finally {
      loading = false;
      loadButton.hidden = !nextCursor;
      modal.querySelector('[data-role="load-wrap"]').hidden = !nextCursor;
      loadButton.disabled = isRateLimited() || !nextCursor;
      updateRateLimitUi();
    }
  }

  function onKeydown(event) {
    if (event.key !== 'Escape' || modal?.dataset.open !== 'true') return;
    if (isOutfitDetailsOpen()) closeOutfitDetails();
    else closeGallery();
  }

  function setEnabled(value) {
    enabled = value === true;
    if (!enabled) {
      stopDiscovery();
      removeTrigger();
      if (modal) modal.remove();
      if (detailsModal) detailsModal.remove();
      modal = null;
      detailsModal = null;
      if (document.body) document.body.style.overflow = bodyOverflowBefore;
      return;
    }
    handleRouteChange();
  }

  function start() {
    installStyles();
    chrome.storage.local.get(STORAGE_DEFAULTS)
      .then((settings) => setEnabled(settings.profileOutfitsEnabled !== false))
      .catch(() => setEnabled(false));

    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && Object.hasOwn(changes, 'profileOutfitsEnabled')) {
        setEnabled(changes.profileOutfitsEnabled.newValue !== false);
      }
    });

    window.addEventListener(ROUTE_EVENT, handleRouteChange);
    window.addEventListener('popstate', handleRouteChange);
    window.addEventListener('hashchange', handleRouteChange);
    window.addEventListener('pageshow', handleRouteChange);
    handleRouteChange();
  }

  if (document.documentElement) start();
  else document.addEventListener('DOMContentLoaded', start, { once: true });
})();
