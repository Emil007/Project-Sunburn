// Scenarios from the editor, page side: a window with the story and the goals (T), and messages.
const de = api.lang !== 'en', F = de ? 10 : 4;
const T = de ? { title: 'Ziele', left: 'Noch', day: 'Tagen', month: 'Monaten', year: 'Jahren', hold: 'Halte durch, bis die Zeit um ist, ohne pleitezugehen.', none: 'Kein Ziel: Baue, wie du willst.', won: 'Geschafft!', failed: 'Das Szenario kann mit dieser Spielversion nicht gestartet werden.', key: 'T zeigt und versteckt dieses Fenster.', gift: 'Gutschrift', bill: 'Abbuchung', over: 'Die Zeit ist um.',
  worth: 'Wert des Unternehmens', guests: 'Urlauber im Monat', rivals: 'Konkurrenten pleite', reputation: 'Ruf' }
  : { title: 'Goals', left: '', day: 'days left', month: 'months left', year: 'years left', hold: 'Hold out until the time is up without going bankrupt.', none: 'No goal: build as you like.', won: 'You did it!', failed: 'This version of the game cannot start the scenario.', key: 'T shows and hides this window.', gift: 'Money in', bill: 'Money out', over: 'The time is up.',
    worth: 'Company value', guests: 'Guests a month', rivals: 'Rivals bankrupt', reputation: 'Reputation' };
const win = api.window({ title: T.title, width: 300, side: 'left' }), el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const css = document.createElement('style'); css.id = 'hi-scn-css'; document.getElementById('hi-scn-css')?.remove();
css.textContent = `.hi-scn { font-weight: normal; } .hi-scn p { margin: 5px 8px; white-space: pre-line; } .hi-scn b { font-weight: 700; }
.hi-scn .g { margin: 6px 8px; font-size: 12px; } .hi-scn .g div { display: flex; justify-content: space-between; gap: 8px; } .hi-scn .g u { display: block; height: 8px; margin-top: 2px; background: rgba(0,0,0,.2); } .hi-scn .g i { display: block; height: 100%; }
.hi-scn small { display: block; margin: 6px 8px; font-size: 11px; opacity: .75; }`;
document.head.appendChild(css); win.body.classList.add('hi-scn');
const num = (v) => Math.round(v).toLocaleString(de ? 'de-DE' : 'en-GB'), cash = (v) => (de ? `${num(v * F)} DM` : `${v < 0 ? '−' : ''}£${num(Math.abs(v) * F)}`);
let S = null, P = null, typing = false;
function left() { const d = P.end - P.day; if (d <= 0) return T.over; const [n, w] = d < 62 ? [d, T.day] : d < 730 ? [Math.floor(d / 30.4), T.month] : [(d / 365.25).toFixed(1).replace('.', de ? ',' : '.'), T.year]; return `${T.left} ${n} ${de ? { Tagen: 'Tage', Monaten: 'Monate', Jahren: 'Jahre' }[w] : w}`.trim(); }
function goal(g) {
  const show = g.id === 'worth' ? cash : num, bar = el('i'); Object.assign(bar.style, { width: Math.max(0, Math.min(100, g.have / g.want * 100)) + '%', background: g.ok ? '#2c8a2c' : '#c89010' });
  return el('div', { className: 'g' }, el('div', {}, el('span', { textContent: (g.ok ? '✓ ' : '') + (g.id === 'own' ? g.name : T[g.id]) }), el('span', { textContent: `${show(g.have)} / ${show(g.want)}` })), el('u', {}, bar));
}
function render() {
  if (!S) { win.hide(); return; }
  const out = [el('p', {}, el('b', { textContent: S.name }))]; if (S.text) out.push(el('p', { textContent: S.text }));
  if (P) { if (P.won) out.push(el('p', {}, el('b', { textContent: T.won }))); out.push(...P.list.map(goal)); if (!P.list.length) out.push(el('p', { textContent: P.end ? T.hold : T.none })); if (P.end && !P.won) out.push(el('p', { textContent: left() })); }
  win.body.replaceChildren(...out, el('small', { textContent: T.key }));
}
const box = api.overlay(); Object.assign(box.style, { position: 'absolute', inset: 'auto', left: '50%', top: '14px', transform: 'translateX(-50%)', display: 'grid', gap: '8px', pointerEvents: 'none', zIndex: 5 });
function say(title, text) {
  const e = el('div', {}, el('b', { textContent: title }), el('div', { textContent: text || '' }));
  Object.assign(e.style, { background: 'linear-gradient(#c09058, #8a5f34)', border: '2px solid', borderColor: '#e6c08c #4a2e14 #4a2e14 #e6c08c', boxShadow: '0 6px 20px rgba(0,0,0,.45)', color: '#1d1206', padding: '8px 14px', font: '14px system-ui, sans-serif', maxWidth: '420px' });
  box.append(e); setTimeout(() => e.remove(), 12000);
}
api.onMessage((d) => {
  if (d.failed) { say(T.title, T.failed); return; }
  if ('typing' in d) { typing = d.typing; return; }
  if (d.event) { const e = d.event; if (e.type === 'money') say(`${e.amount < 0 ? T.bill : T.gift}: ${cash(Math.abs(e.amount))}`, e.text); else say(S ? S.name : T.title, e.text); return; }
  S = d.scenario; P = d.progress || null; if (d.first && S) win.show(); if (win.shown || !S) render();
});
api.onKey((e) => {
  if (e.code !== 'KeyT' || e.ctrlKey || e.altKey || e.metaKey || !S || typing) return false;
  if (e.type === 'keydown' && !e.repeat && win.toggle()) render();
  return true;
});
