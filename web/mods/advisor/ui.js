// Island advisor (L): shows what script.js worked out about the building under the mouse pointer.
const de = api.lang === 'de';
const T = de ? {
  title: 'Inselberater', none: 'Starte oder lade ein Spiel.', hint: 'Zeig auf ein Gebäude, um zu sehen, warum es voll oder leer ist.', you: 'du',
  guests: 'Gäste', users: 'Besucher', next: 'bald etwa', worth: 'Was es den Gästen wert ist', demand: 'Nachfrage', rent: 'Miete', price: 'Preis pro Gast', week: 'pro Woche', fair: 'angemessen', best: 'Beste Miete', bestPrice: 'Bester Preis pro Gast', full: 'voll',
  lacks: 'Der Insel fehlt', lacksNothing: 'Der Insel fehlt nichts.', arrivals: (a, b) => `Anreise: Platz für ${a} Gäste, ${b} wollen kommen`,
  colours: 'Insel einfärben', off: 'Aus', places: 'Lage', full2: 'Auslastung', bad: 'schlecht', good: 'gut', worst: 'Deine leersten Gebäude', allFull: 'Alle deine Gebäude sind gut besucht.',
  sharedText: (n, c) => `Wird von der ganzen Insel genutzt: ${n} Gäste, Platz für ${c}.`,
  f: { condition: 'Zustand', road: 'Straße', place: 'Lage', island: 'Insel', choice: 'Läden in der Preisklasse', reputation: 'Ruf', ads: 'Werbung', economy: 'Wirtschaft', guests: 'Gäste pro Platz', class: 'Gäste dieser Preisklasse', price: 'Preis' },
  i: { leisure: 'Freizeit', sport: 'Sport', nature: 'Natur', power: 'Strom', water: 'Kläranlagen', waste: 'Müllkippen', green: 'Palmen und Grün' },
  why: { '': 'Läuft gut.', condition: 'Es ist heruntergekommen. Renovieren hilft.', road: 'Die Straße fehlt oder ist zu weit weg.', place: 'Schlechte Lage. Palmen und Parks in der Nähe helfen, Kraftwerk, Flughafen und Müllkippe schaden.', price: 'Zu teuer für das, was es bietet.', island: 'Die Insel hat den Gästen wenig zu bieten.',
    choice: 'Für diese Preisklasse fehlen Lokale und Läden auf der Insel.', reputation: 'Der Ruf ist schlecht.', ads: 'Mehr Werbung würde helfen.', guests: 'Zu wenige Gäste für so viele Angebote dieser Art.', class: 'Für diese Preisklasse gibt es zu wenige Gäste.', arrivals: 'Es können nicht genug Gäste anreisen. Baue Flughafen oder Hafen aus.', closed: 'Gerade findet hier nichts statt.',
    leisure: 'Auf der Insel fehlen Freizeitangebote.', sport: 'Auf der Insel fehlen Sportangebote.', nature: 'Auf der Insel fehlen Parks.', power: 'Die Insel braucht mehr Strom.', water: 'Die Insel braucht mehr Kläranlagen.', waste: 'Die Insel braucht mehr Müllkippen.', green: 'Die Insel ist zu kahl. Pflanze Palmen.' },
} : {
  title: 'Island advisor', none: 'Start or load a game.', hint: 'Point at a building to see why it is full or empty.', you: 'you',
  guests: 'guests', users: 'visitors', next: 'soon about', worth: 'What it is worth to guests', demand: 'Demand', rent: 'Rent', price: 'Price per guest', week: 'a week', fair: 'fair', best: 'Best rent', bestPrice: 'Best price per guest', full: 'full',
  lacks: 'The island lacks', lacksNothing: 'The island lacks nothing.', arrivals: (a, b) => `Arrivals: room for ${a} guests, ${b} want to come`,
  colours: 'Colour the island', off: 'Off', places: 'Location', full2: 'Occupancy', bad: 'poor', good: 'good', worst: 'Your emptiest buildings', allFull: 'All your buildings are doing well.',
  sharedText: (n, c) => `Used by the whole island: ${n} guests, room for ${c}.`,
  f: { condition: 'Condition', road: 'Road', place: 'Location', island: 'Island', choice: 'Shops in this price range', reputation: 'Reputation', ads: 'Advertising', economy: 'Economy', guests: 'Guests per place', class: 'Guests in this price range', price: 'Price' },
  i: { leisure: 'leisure', sport: 'sport', nature: 'nature', power: 'power', water: 'sewage plants', waste: 'garbage dumps', green: 'palms and greenery' },
  why: { '': 'Doing well.', condition: 'It is run down. Renovating helps.', road: 'There is no road, or it is too far away.', place: 'Poor location. Palms and parks nearby help; power plants, airports and garbage dumps hurt.', price: 'Too expensive for what it offers.', island: 'The island has little to offer guests.',
    choice: 'The island has too few restaurants and shops in this price range.', reputation: 'The reputation is poor.', ads: 'More advertising would help.', guests: 'Too few guests for so many places of this kind.', class: 'Too few guests in this price range.', arrivals: 'Not enough guests can get here. Build or extend an airport or harbour.', closed: 'Nothing is on here at the moment.',
    leisure: 'The island lacks leisure attractions.', sport: 'The island lacks sport.', nature: 'The island lacks parks.', power: 'The island needs more power.', water: 'The island needs more sewage plants.', waste: 'The island needs more garbage dumps.', green: 'The island is too bare. Plant palms.' },
};
const R = de ? { here: 'Miete hier automatisch', all: 'Automatische Miete für alle Häuser und Hotels', note: 'Jedes bekommt einmal im Monat die beste Miete.' } : { here: 'Automatic rent here', all: 'Automatic rent for all houses and hotels', note: 'Each gets its best rent once a month.' };
const tick = (text, on, fn) => { const i = el('input', { type: 'checkbox', checked: on, onchange: fn }); return el('label', { className: 'tick' }, i, text); };
const win = api.window({ title: T.title, width: 340, side: 'right' }), panel = win.body;
const css = document.createElement('style'); css.id = 'hi-adv-css'; document.getElementById('hi-adv-css')?.remove();
css.textContent = `
.hi-adv { font-weight: normal; }
.hi-adv h3 { margin: 8px 8px 4px; padding: 2px 6px; font-size: 11px; text-transform: uppercase; letter-spacing: .06em; }
.hi-adv p { margin: 3px 8px; } .hi-adv b { font-weight: 700; }
.hi-adv .f { display: grid; grid-template-columns: 1fr 96px 44px; gap: 6px; align-items: center; margin: 1px 8px; font-size: 12px; }
.hi-adv .f u { position: relative; height: 8px; background: rgba(0,0,0,.18); display: block; } .hi-adv .f u::after { content: ''; position: absolute; left: 50%; top: -1px; bottom: -1px; width: 1px; background: #3c2410; }
.hi-adv .f i { position: absolute; top: 0; bottom: 0; } .hi-adv .f span:last-child { text-align: right; font-variant-numeric: tabular-nums; }
.hi-adv .full { height: 12px; margin: 4px 8px; background: rgba(0,0,0,.2); } .hi-adv .full i { display: block; height: 100%; }
.hi-adv .row { display: flex; gap: 6px; margin: 4px 8px; } .hi-adv .row button { flex: 1; } .hi-adv .row .on { outline: 2px solid #1d1206; outline-offset: -3px; }
.hi-adv .key { height: 8px; margin: 2px 8px 0; background: linear-gradient(90deg, rgb(215,30,40), rgb(255,225,60), rgb(30,90,235)); } .hi-adv .ends { display: flex; justify-content: space-between; margin: 0 8px; font-size: 11px; }
.hi-adv .tick { display: flex; gap: 6px; align-items: center; margin: 4px 8px; font-size: 12px; cursor: pointer; }
.hi-adv .w { display: block; width: calc(100% - 16px); margin: 3px 8px 0; text-align: left; font-weight: normal; font-size: 12px; } .hi-adv .w small { display: block; font-size: 11px; }`;
document.head.appendChild(css); panel.classList.add('hi-adv');
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const colour = (t) => (t < 0.45 ? '#c03020' : t < 0.75 ? '#c89010' : '#2c8a2c');
let last = null, mode = 0, keys = { map: false, typing: false };
const cash = (v) => { const n = v.toLocaleString(de ? 'de-DE' : 'en-GB', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 }), s = last.money.symbol; return /^[£$€]$/.test(s) && !de ? s + n : `${n} ${s}`; };
function factor([id, v]) {
  const pc = Math.round(v * 100), w = Math.min(50, Math.abs(v) * 62), bar = el('i'); Object.assign(bar.style, { background: v < -0.02 ? '#c03020' : '#2c8a2c', width: w + '%', [v < 0 ? 'right' : 'left']: '50%' });
  return el('div', { className: 'f' }, el('span', { textContent: T.f[id] }), el('u', {}, bar), el('span', { textContent: pc ? (pc > 0 ? '+' : '−') + Math.abs(pc) + ' %' : '·' }));
}
function building(b, e, why) {
  const bar = el('i'); Object.assign(bar.style, { width: Math.min(100, b.full) + '%', background: colour(b.full / 100) });
  const out = [el('p', {}, el('b', { textContent: b.name }), b.player ? ` · ${b.owner === 1 ? T.you : b.player}` : ''), el('div', { className: 'full' }, bar)];
  const soon = e && !e.shared && !e.short ? Math.round(e.expect / b.cap * 100) : b.full;
  out.push(el('p', { textContent: `${b.guests} / ${b.cap} ${b.lodging ? T.guests : T.users} (${b.full} %${Math.abs(soon - b.full) >= 3 ? `, ${T.next} ${soon} %` : ''})` }));
  if (!e) return out;
  if (e.shared) return [...out, el('p', { textContent: T.sharedText(e.people, e.there) })];
  out.push(el('p', {}, el('b', { textContent: T.why[why] ?? '' })));
  const f = last.money.factor, ask = b.lodging ? e.ask / 4 * f : e.ask * f, fair = b.lodging ? Math.round(e.fair / 4) * f : e.fair * f;
  out.push(el('p', { textContent: `${b.lodging ? T.rent : T.price}: ${cash(ask)}${b.lodging ? ' ' + T.week : ''}, ${T.fair}: ${cash(fair)}` }));
  if (e.best && b.owner === 1) out.push(el('p', { textContent: `${T.best}: ${cash(e.best.ask / 4 * f)} (${e.best.full} % ${T.full})` }));
  if (b.lodging && b.owner === 1) out.push(tick(R.here, last.auto?.here, () => api.command(4, 0)));
  out.push(el('h3', { className: 'inset', textContent: T.worth }), ...e.worth.map(factor), el('h3', { className: 'inset', textContent: T.demand }), ...e.demand.map(factor), factor(['price', e.price]));
  if (e.bestPrice && b.owner === 1) out.push(el('p', { textContent: `${T.bestPrice}: ${cash(e.bestPrice.ask * f)}` }));
  if (b.lodging && e.short) out.push(el('p', { textContent: T.arrivals(e.seats, e.asked) }));
  const lacks = Object.entries(e.island).filter((q) => q[1] < -0.04).sort((p, q) => p[1] - q[1]).map((q) => T.i[q[0]]);
  out.push(el('p', { textContent: lacks.length ? `${T.lacks}: ${lacks.join(', ')}.` : T.lacksNothing }));
  return out;
}
function render() {
  if (!last || last.none) { panel.replaceChildren(el('p', { textContent: T.none })); return; }
  const pick = (m, text) => el('button', { textContent: text, className: mode === m ? 'on' : '', onclick: () => { mode = m; api.command(2, m); render(); } });
  panel.replaceChildren(
    el('h3', { className: 'inset', textContent: T.colours }), el('div', { className: 'row' }, pick(0, T.off), pick(1, T.places), pick(2, T.full2)),
    ...(mode ? [el('div', { className: 'key' }), el('div', { className: 'ends' }, el('span', { textContent: mode === 1 ? T.bad : '0 %' }), el('span', { textContent: mode === 1 ? T.good : '100 %' }))] : []),
    ...(last.building ? building(last.building, last.ex, last.why) : [el('p', { textContent: T.hint })]),
    ...(last.own ? [tick(R.all, last.auto?.all, (e) => api.command(5, e.target.checked ? 1 : 0)), ...(last.auto?.all ? [el('p', { style: 'font-size:11px', textContent: R.note })] : []), el('h3', { className: 'inset', textContent: T.worst }), ...(last.worst.length ? last.worst.map((w) => el('button', { className: 'w', onclick: () => api.command(3, (w.x << 8) | w.y) }, el('b', { textContent: `${w.name}: ${w.full} %` }), el('small', { textContent: T.why[w.why] }))) : [el('p', { textContent: T.allFull })])] : []));
}
api.onMessage((d) => { if (d.keys) { keys = d.keys; return; } last = d; if (win.shown) render(); });
function toggle() { const on = win.toggle(); api.command(1, on ? 1 : 0); if (on) render(); }
// closed with the window's own button: stop working too
api.every(1000, () => { if (!win.shown) { api.command(1, 0); if (mode) { mode = 0; api.command(2, 0); } } });
api.onKey((e) => {
  if (e.code !== 'KeyL' || e.ctrlKey || e.altKey || e.metaKey || !keys.map || keys.typing) return false;
  if (e.type === 'keydown' && !e.repeat) toggle();
  return true;
});
