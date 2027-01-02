// Statistics (F8): all players side by side, as a table and a chart over the whole game.
const de = api.lang === 'de', T = de ? { title: 'Statistik', you: 'du', none: 'Starte oder lade ein Spiel.', soon: 'Die erste Zahl kommt am Ende des ersten Monats.', worth: 'Wert', money: 'Geld', guests: 'Urlauber', reputation: 'Ruf', occupancy: 'Auslastung', y1: '1 Jahr', y5: '5 Jahre', all: 'Alles', sub: { worth: 'Wert des Unternehmens', money: 'Geld abzüglich Schulden', guests: 'Urlauber im Monat', reputation: 'Ruf (0–100)', occupancy: 'Belegte Betten in Häusern und Hotels (%)' }, noOcc: 'Wird ab jetzt jeden Monat notiert.' }
  : { title: 'Statistics', you: 'you', none: 'Start or load a game.', soon: 'The first figures come at the end of the first month.', worth: 'Value', money: 'Money', guests: 'Guests', reputation: 'Reputation', occupancy: 'Occupancy', y1: '1 year', y5: '5 years', all: 'All', sub: { worth: 'Company value', money: 'Money minus debts', guests: 'Guests a month', reputation: 'Reputation (0–100)', occupancy: 'Beds taken in houses and hotels (%)' }, noOcc: 'Noted every month from now on.' };
// the game's player colours; the dark blue is lightened so that its line can be seen
const COLOURS = ['#999', '#ffe93b', '#ffa700', '#ff3d8f', '#c65bff', '#ff9dff', '#00e3e3', '#7c9bff', '#3dff94'], W = 404, H = 190, PAD = { l: 52, r: 10, t: 10, b: 20 };
const win = api.window({ title: T.title, width: 424, side: 'left' }), NS = 'http://www.w3.org/2000/svg';
const css = document.createElement('style'); css.id = 'hi-stat-css'; document.getElementById('hi-stat-css')?.remove();
css.textContent = `.hi-stat { font-weight: normal; } .hi-stat .row { display: flex; gap: 4px; margin: 6px 8px; } .hi-stat .row button { flex: 1; padding-left: 2px; padding-right: 2px; } .hi-stat .on { outline: 2px solid #1d1206; outline-offset: -3px; }
.hi-stat p { margin: 4px 8px; font-size: 12px; } .hi-stat svg { display: block; margin: 0 10px 6px; background: #2b2017; } .hi-stat text { fill: #e9d9bd; font: 10px system-ui, sans-serif; }
.hi-stat table { width: calc(100% - 16px); margin: 2px 8px 6px; border-collapse: collapse; font-size: 13px; } .hi-stat td { padding: 1px 4px; } .hi-stat td:last-child { text-align: right; font-variant-numeric: tabular-nums; } .hi-stat td i { display: inline-block; width: 12px; height: 12px; border: 1px solid #3c2410; vertical-align: -1px; }`;
document.head.appendChild(css); win.body.classList.add('hi-stat');
const el = (t, p = {}, ...k) => { const e = Object.assign(document.createElement(t), p); e.append(...k); return e; }, sv = (t, a, text) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (text !== undefined) e.textContent = text; return e; };
let D = null, what = 'worth', years = 0;
const loc = de ? 'de-DE' : 'en-GB', fmt = (v) => (v === null || v === undefined ? '–' : Math.round(what === 'worth' || what === 'money' ? v * D.factor : v).toLocaleString(loc) + (what === 'occupancy' ? ' %' : ''));
const short = (v) => new Intl.NumberFormat(loc, { notation: 'compact', maximumFractionDigits: 1 }).format(what === 'worth' || what === 'money' ? v * D.factor : v), when = (m) => new Date(Date.UTC(Math.floor(m / 12), m % 12, 1)).toLocaleDateString(loc, { month: 'short', year: 'numeric', timeZone: 'UTC' });
function ticks(lo, hi) { const f = what === 'worth' || what === 'money' ? D.factor : 1, span = (hi - lo) * f || 1, p = 10 ** Math.floor(Math.log10(span / 3)), s = [1, 2, 5, 10].map((x) => x * p).find((x) => span / x <= 4.5), out = []; for (let v = Math.ceil(lo * f / s) * s; v <= hi * f + 1e-9; v += s) out.push(v / f); return out; }
function table(row, title) {
  const list = D.players.map((p, i) => ({ ...p, i, v: row ? row[i] : null })).sort((a, b) => (b.v ?? -Infinity) - (a.v ?? -Infinity));
  return [el('p', {}, el('b', { textContent: T.sub[what] }), title ? ` · ${title}` : ''), el('table', {}, el('tbody', {}, ...list.map((p) => { const c = el('i'); c.style.background = COLOURS[p.colour] || '#999'; return el('tr', { style: p.i ? '' : 'font-weight:700' }, el('td', { style: 'width:16px' }, c), el('td', { textContent: p.name + (p.i ? '' : ` (${T.you})`) }), el('td', { textContent: fmt(p.v) })); })))];
}
function render() {
  const b = win.body; if (!D || D.none) { b.replaceChildren(el('p', { textContent: T.none })); return; }
  const pick = (on, text, fn) => el('button', { textContent: text, className: on ? 'on' : '', onclick: () => { fn(); render(); } }), head = el('div', { className: 'row' }, ...['worth', 'money', 'guests', 'occupancy', 'reputation'].map((k) => pick(what === k, T[k], () => { what = k; })));
  if (!D.months.length) { b.replaceChildren(head, el('p', { textContent: T.soon })); return; }
  const last = D.months[D.months.length - 1], from = years ? last - years * 12 : -Infinity, pts = D.months.map((m, i) => ({ m, v: D[what][i] })).filter((p) => p.m >= from && p.v);
  const info = el('div'), show = (p) => info.replaceChildren(...table(p ? p.v : null, p ? when(p.m) : '')); show(pts[pts.length - 1]);
  const svg = sv('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': T.sub[what] });
  if (pts.length) {
    let lo = Math.min(0, ...pts.flatMap((p) => p.v)), hi = Math.max(...pts.flatMap((p) => p.v)); if (what === 'reputation' || what === 'occupancy') { lo = 0; hi = 100; } if (hi <= lo) hi = lo + 1;
    const a = pts[0].m, z = Math.max(a + 1, pts[pts.length - 1].m), X = (m) => PAD.l + (m - a) / (z - a) * (W - PAD.l - PAD.r), Y = (v) => H - PAD.b - (v - lo) / (hi - lo) * (H - PAD.t - PAD.b);
    for (const v of ticks(lo, hi)) svg.append(sv('line', { x1: PAD.l, x2: W - PAD.r, y1: Y(v), y2: Y(v), stroke: Math.abs(v) < 1e-9 ? '#8d7550' : '#4a3a28', 'stroke-width': 1 }), sv('text', { x: PAD.l - 5, y: Y(v) + 3, 'text-anchor': 'end' }, short(v)));
    svg.append(sv('text', { x: PAD.l, y: H - 6 }, when(a))); if (pts.length > 1) svg.append(sv('text', { x: W - PAD.r, y: H - 6, 'text-anchor': 'end' }, when(pts[pts.length - 1].m)));
    // you on top
    for (let i = D.players.length - 1; i >= 0; i--) { const c = COLOURS[D.players[i].colour] || '#999', d = pts.map((p, k) => `${k ? 'L' : 'M'}${X(p.m).toFixed(1)} ${Y(p.v[i] ?? 0).toFixed(1)}`).join('');
      svg.append(pts.length > 1 ? sv('path', { d, fill: 'none', stroke: c, 'stroke-width': i ? 1.5 : 3, 'stroke-linejoin': 'round' }) : sv('circle', { cx: X(pts[0].m), cy: Y(pts[0].v[i] ?? 0), r: 4, fill: c })); }
    const line = sv('line', { y1: PAD.t, y2: H - PAD.b, stroke: '#e9d9bd', 'stroke-width': 1, visibility: 'hidden' }); svg.append(line);
    const move = (e) => { const r = svg.getBoundingClientRect(), m = a + ((e.clientX - r.left) * W / r.width - PAD.l) / (W - PAD.l - PAD.r) * (z - a), p = pts.reduce((q, t) => (Math.abs(t.m - m) < Math.abs(q.m - m) ? t : q)); line.setAttribute('x1', X(p.m)); line.setAttribute('x2', X(p.m)); line.setAttribute('visibility', 'visible'); show(p); };
    svg.addEventListener('pointermove', move); svg.addEventListener('pointerdown', move); svg.addEventListener('pointerleave', () => { line.setAttribute('visibility', 'hidden'); show(pts[pts.length - 1]); });
  }
  const range = el('div', { className: 'row' }, pick(years === 1, T.y1, () => { years = 1; }), pick(years === 5, T.y5, () => { years = 5; }), pick(!years, T.all, () => { years = 0; }));
  b.replaceChildren(head, info, svg, ...(pts.length ? [] : [el('p', { textContent: T.noOcc })]), range);
}
api.onMessage((d) => { D = d; if (win.shown) render(); });
let was = false;
api.every(1000, () => { if (was !== win.shown) { was = win.shown; api.command(1, was ? 1 : 0); } });
api.onKey((e) => { if (e.code !== 'F8') return false; if (e.type === 'keydown' && !e.repeat) { was = win.toggle(); api.command(1, was ? 1 : 0); if (was) render(); } return true; });
