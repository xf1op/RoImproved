// Runs before page scripts, so bundles can never read the setting too early.
(() => {
  const set = () => document.documentElement.setAttribute('data-roimpr-remove-footer', '1');
  if (document.documentElement) set();
  else new MutationObserver((_, observer) => {
    if (document.documentElement) { observer.disconnect(); set(); }
  }).observe(document, { childList: true });
})();
