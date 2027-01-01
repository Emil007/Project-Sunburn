// Zoom keys: + / - (main keys or number pad) and Ctrl + mouse wheel zoom in and out, Tab shows the
// whole island and goes back, the number pad's * goes back to 1x.
// (0 and the number pad's 0 are the game's own: sabotage, and turning the island.)
let state = { map: false, typing: false };
api.onMessage((m) => { if (m) state = m; });
const ready = () => state.map && !state.typing;
api.onKey((e) => {
  if (!ready() || e.ctrlKey || e.altKey || e.metaKey) return false;
  const cmd = e.code === 'NumpadAdd' || e.key === '+' ? 1 : e.code === 'NumpadSubtract' || e.key === '-' ? 2
    : e.code === 'NumpadMultiply' ? 3 : e.code === 'Tab' ? 4 : 0;
  if (!cmd) return false;
  if (e.type === 'keydown' && !(cmd >= 3 && e.repeat)) api.command(cmd);
  return true;
});
// one step per wheel notch; a touchpad pinch arrives as many small ones
let last = 0;
api.onWheel((dy, dx, shift, ctrl) => {
  if (!ctrl || !ready() || !dy) return false;
  const now = performance.now(); if (now - last > 90) { last = now; api.command(dy < 0 ? 1 : 2); }
  return true;
});
