// Achievements, page side: keeps what has been unlocked and shows it while playing.
const KEY = 'hi.achievements', de = api.lang === 'de', list = JSON.parse(api.text('list.json'));
const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };
// the desktop app passes unlocks on to RecompLauncher when it started the game (electron/achievements.cjs)
let quiet = false;
const tell = async (o) => { if (location.protocol !== 'app:') return; try { quiet = !!(await (await fetch('/__achievements', { method: 'POST', body: JSON.stringify(o) })).json()).quiet; } catch { /* no launcher */ } };
void tell({ earlier: Object.keys(load()) });

const box = api.overlay(); Object.assign(box.style, { position: 'absolute', inset: 'auto', right: '16px', bottom: '16px', display: 'grid', gap: '8px', justifyItems: 'end', pointerEvents: 'none', zIndex: 5 });
function show(title, text, points) {
  const el = document.createElement('div');
  Object.assign(el.style, { background: 'linear-gradient(#c09058, #8a5f34)', border: '2px solid', borderColor: '#e6c08c #4a2e14 #4a2e14 #e6c08c', boxShadow: '0 6px 20px rgba(0,0,0,.45)', color: '#1d1206', padding: '8px 14px', font: '14px system-ui, sans-serif', maxWidth: '320px', transition: 'opacity .5s, transform .3s', opacity: '0', transform: 'translateY(12px)' });
  const a = document.createElement('div'); a.textContent = title; a.style.fontWeight = '700'; const b = document.createElement('div'); b.textContent = text; b.style.fontSize = '12px'; el.append(a, b);
  if (points) { const p = document.createElement('div'); p.textContent = (de ? 'Erfolg · ' : 'Achievement · ') + points; Object.assign(p.style, { fontSize: '11px', opacity: '.75' }); el.prepend(p); }
  box.append(el); requestAnimationFrame(() => { el.style.opacity = '1'; el.style.transform = 'none'; });
  setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 600); }, 7000);
}
api.onMessage(async (d) => {
  if (d.cheated) { show(de ? 'Erfolge sind aus' : 'Achievements are off', de ? 'Du hast einen Cheat benutzt. Auf der nächsten neuen Insel geht es weiter.' : 'You used a cheat. They are back on the next new island.'); void tell({ casual: 'cheats' }); return; }
  const a = list.find((x) => x.event === d.unlock), have = load(); if (!a || have[a.event]) return;
  have[a.event] = new Date().toISOString(); try { localStorage.setItem(KEY, JSON.stringify(have)); } catch { /* private window */ }
  await tell({ event: a.event });
  if (!quiet) show((de && a.title_de) || a.title, (de && a.description_de) || a.description, a.points);
});
