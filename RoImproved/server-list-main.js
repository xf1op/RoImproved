(() => {
  'use strict';
  if (window.__roImprServerListMain) return;
  window.__roImprServerListMain = true;

  window.addEventListener('message', (event) => {
    if (event.source !== window || event.origin !== location.origin || !event.data?.__roImprJoinServer) return;
    const placeId = String(event.data.placeId || '');
    const gameId = String(event.data.gameId || '');
    if (!/^\d{1,20}$/.test(placeId) || !/^[0-9a-f-]{36}$/i.test(gameId)) return;
    try {
      window.Roblox.GameLauncher.joinGameInstance(Number(placeId), gameId);
    } catch {
      location.href = `roblox://experiences/start?placeId=${placeId}&gameInstanceId=${gameId}`;
    }
  });
})();
