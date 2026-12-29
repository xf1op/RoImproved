'use strict';

(async () => {
  try {
    const settings = await chrome.storage.local.get(['testStripDeviceFingerprint', 'testStripThumbnailFlags']);
    const root = document.documentElement;
    if (!root) return;
    root.setAttribute('data-roimpr-test-strip-device', settings.testStripDeviceFingerprint === true ? '1' : '0');
    root.setAttribute('data-roimpr-test-strip-thumbnail-flags', settings.testStripThumbnailFlags === true ? '1' : '0');
  } catch {}
})();
