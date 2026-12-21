/* Address of the multiplayer room server (see server/). Leave empty to hide online play. */
window.GAME_CONFIG = {
  server: /^(localhost|127\.0\.0\.1)$/.test(location.hostname)
    ? 'ws://localhost:8787'
    : 'wss://car-racing-rooms.ulvinusal-95.workers.dev',
};
