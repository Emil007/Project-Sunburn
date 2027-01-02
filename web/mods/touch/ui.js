// Buttons for what otherwise needs a keyboard, shown at the right edge after the first touch.
const T = api.lang === 'de'
  ? { island: 'Ganze Insel', undo: 'Rückgängig', advisor: 'Inselberater', stats: 'Statistik', goals: 'Ziele', keyboard: 'Tastatur', menu: 'Menü', more: 'Knöpfe zeigen oder verstecken' }
  : { island: 'Whole island', undo: 'Undo', advisor: 'Island advisor', stats: 'Statistics', goals: 'Goals', keyboard: 'Keyboard', menu: 'Menu', more: 'Show or hide the buttons' };
const ICONS = {
  more: '<circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/>',
  island: '<path d="M3 16c3-5 6-7 9-7s6 2 9 7z"/><path d="M12 9c0-3 1-5 3-6M12 5c-2-1-4-1-5 1M13 5c2 0 4 1 4 3"/>',
  undo: '<path d="M8 5 4 9l4 4"/><path d="M4 9h10a5 5 0 0 1 0 10h-4"/>',
  advisor: '<circle cx="11" cy="11" r="6"/><path d="m16 16 5 5M11 8v3l2 2"/>',
  stats: '<path d="M4 4v16h16"/><path d="m7 15 4-5 3 3 5-7"/>',
  goals: '<path d="M6 21V4h12l-3 4 3 4H6"/>',
  keyboard: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M8 14h8"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
};
const layer = api.overlay(), game = layer.parentElement; layer.style.zIndex = '100000';
const style = document.createElement('style'); layer.append(style);
style.textContent = `.touchbar { pointer-events: auto; position: absolute; right: calc(6px + env(safe-area-inset-right)); top: 50%; transform: translateY(-50%); display: flex; flex-direction: column; gap: 6px; max-height: 100%; }
.touchbar button { width: 42px; height: 42px; padding: 9px; border-radius: 12px; border: 1px solid rgba(255,255,255,.35); background: rgba(10,35,55,.6); color: #fff; touch-action: manipulation; } .touchbar button[hidden] { display: none; }
@media (max-height: 380px) { .touchbar { gap: 3px; } .touchbar button { width: 36px; height: 36px; padding: 7px; } }
.softkeys { position: absolute; left: 0; bottom: 0; width: 1px; height: 1px; opacity: 0; border: 0; padding: 0; font-size: 16px; }`;

function build() {
  const on = (id) => api.mods.includes(id);
  const list = [
    on('zoom') && ['island', () => api.press('Tab', 'Tab')], on('undo') && ['undo', () => api.press('KeyZ', 'z', true)], on('advisor') && ['advisor', () => api.press('KeyL', 'l')],
    on('rivals') && ['stats', () => api.press('F8', 'F8')], api.scenario && ['goals', () => api.press('KeyT', 't')], ['keyboard', softKeyboard()], ['menu', () => api.openMenu()],
  ].filter(Boolean);
  const bar = document.createElement('div'); bar.className = 'touchbar'; let open = true; try { open = localStorage.getItem('hi.touchbar') !== '0'; } catch { /* private window */ }
  const make = ([icon, press]) => {
    const e = document.createElement('button'); e.type = 'button'; e.title = T[icon]; e.setAttribute('aria-label', T[icon]);
    e.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[icon]}</svg>`;
    e.onclick = press; for (const k of ['pointerdown', 'pointerup', 'pointermove']) e.addEventListener(k, (x) => x.stopPropagation()); return e;
  };
  const rest = list.map(make), show = () => rest.forEach((e) => { e.hidden = !open; });
  bar.append(make(['more', () => { open = !open; show(); try { localStorage.setItem('hi.touchbar', open ? '1' : '0'); } catch { /* private window */ } }]), ...rest); show(); layer.append(bar);
}
// the device's own keyboard: a hidden text field takes what is typed and hands it on
function softKeyboard() {
  const i = document.createElement('input'); i.className = 'softkeys'; i.autocomplete = 'off'; i.autocapitalize = 'off'; i.spellcheck = false; i.value = '  '; layer.append(i);
  i.addEventListener('input', () => { const v = i.value; if (v.length < 2) api.type('Backspace'); else for (const c of v.slice(2)) api.type(c); i.value = '  '; });
  i.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { api.type('Enter'); i.blur(); } }); i.addEventListener('keyup', (e) => e.stopPropagation());
  return () => { if (document.activeElement === i) i.blur(); else { i.focus(); i.setSelectionRange(2, 2); } };
}
const first = (e) => { if (layer.isConnected && e.pointerType !== 'touch') return; game.removeEventListener('pointerdown', first, true); if (layer.isConnected) build(); };
game.addEventListener('pointerdown', first, true);
