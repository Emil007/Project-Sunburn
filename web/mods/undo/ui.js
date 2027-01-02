// Undo, page side: Ctrl+Z (Cmd+Z on a Mac) and a short note about what came back.
const de = api.lang === 'de', F = api.lang === 'en' ? 4 : 10, box = api.overlay(); Object.assign(box.style, { position: 'absolute', inset: 'auto', left: '50%', bottom: '18px', transform: 'translateX(-50%)', pointerEvents: 'none', zIndex: 5 });
let timer = 0;
function say(text) { box.textContent = text; Object.assign(box.style, { background: '#b08a5a', border: '2px solid', borderColor: '#e6c08c #4a2e14 #4a2e14 #e6c08c', color: '#1d1206', padding: '5px 12px', font: '14px system-ui, sans-serif', display: 'block' }); clearTimeout(timer); timer = setTimeout(() => { box.style.display = 'none'; }, 2500); }
box.style.display = 'none';
api.onMessage((d) => { if (d.none) { say(de ? 'Nichts zum Zurücknehmen' : 'Nothing to undo'); return; } const n = (d.back * F).toLocaleString(de ? 'de-DE' : 'en-GB'); say(de ? `Zurückgenommen: ${n} DM` : `Taken back: £${n}`); });
api.onKey((e) => { if (e.code !== 'KeyZ' && e.key !== 'z') return false; if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return false; if (e.type === 'keydown') api.command(1, 0); return true; });
