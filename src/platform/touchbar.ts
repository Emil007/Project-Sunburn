// Buttons for what otherwise needs a keyboard, shown at the right edge after the first touch.
const ICONS: Record<string, string> = {
  more: '<circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/>',
  island: '<path d="M3 16c3-5 6-7 9-7s6 2 9 7z"/><path d="M12 9c0-3 1-5 3-6M12 5c-2-1-4-1-5 1M13 5c2 0 4 1 4 3"/>',
  undo: '<path d="M8 5 4 9l4 4"/><path d="M4 9h10a5 5 0 0 1 0 10h-4"/>',
  advisor: '<circle cx="11" cy="11" r="6"/><path d="m16 16 5 5M11 8v3l2 2"/>',
  stats: '<path d="M4 4v16h16"/><path d="m7 15 4-5 3 3 5-7"/>',
  goals: '<path d="M6 21V4h12l-3 4 3 4H6"/>',
  keyboard: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M8 14h8"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
};
export interface TouchButton { icon: string; label: string; press: () => void }
export function touchBar(parent: HTMLElement, buttons: TouchButton[], more: string) {
  const bar = document.createElement('div'); bar.className = 'touchbar'; let open = true; try { open = localStorage.getItem('hi.touchbar') !== '0'; } catch { /* */ }
  const make = (b: TouchButton) => {
    const e = document.createElement('button'); e.type = 'button'; e.title = b.label; e.setAttribute('aria-label', b.label);
    e.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[b.icon]}</svg>`;
    e.onclick = b.press; for (const k of ['pointerdown', 'pointerup', 'pointermove']) e.addEventListener(k, (x) => x.stopPropagation()); return e;
  };
  const rest = buttons.map(make), show = () => rest.forEach((e) => { e.hidden = !open; });
  bar.append(make({ icon: 'more', label: more, press: () => { open = !open; show(); try { localStorage.setItem('hi.touchbar', open ? '1' : '0'); } catch { /* */ } } }), ...rest); show(); parent.append(bar); return bar;
}
// the device's own keyboard: a hidden text field takes what is typed and hands it on
export function softKeyboard(parent: HTMLElement, type: (key: string) => void) {
  const i = document.createElement('input'); i.className = 'softkeys'; i.autocomplete = 'off'; i.autocapitalize = 'off'; i.spellcheck = false; i.value = '  '; parent.append(i);
  i.addEventListener('input', () => { const v = i.value; if (v.length < 2) type('Backspace'); else for (const c of v.slice(2)) type(c); i.value = '  '; });
  i.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { type('Enter'); i.blur(); } }); i.addEventListener('keyup', (e) => e.stopPropagation());
  return () => { if (document.activeElement === i) i.blur(); else { i.focus(); i.setSelectionRange(2, 2); } };
}
