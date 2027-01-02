// Scenarios from the editor on the start page, game side (src/platform/scenarios.ts describes the format).
//
// api.settings.start holds the scenario to play. The script presses the game's own "Start" with the scenario's
// island, lets the game build it, then sets money, rivals, buildings and events. Goals are checked once a day;
// when they are met (or the time is up) the game's own check for the end of a game says "won" or "lost", so the
// closing film and the results are the game's. Saved games carry the scenario with them (api.onSave).
// Without a scenario nothing here changes anything.
let A = null, S = null, pending = null, phase = '', progress = null, done = {}, met = false, late = false;
const word = (b, i) => b[i] | (b[i + 1] << 8), h4 = (v) => [v & 255, (v >> 8) & 255].map((x) => x.toString(16).padStart(2, '0')).join('');
try { if (api.settings.start) pending = JSON.parse(api.settings.start); } catch { api.log('scenario not readable'); }
const FILMS = { 1: 'ABGELD', 2: 'ABLEUTE', 3: 'ABKING', 4: 'ABLUXUS', 5: 'ABSURFER', 6: 'ABOEKO' };   // what the game shows for its own scenarios
const LANDMARKS = [29, 30, 35, 37, 60, 108, 110, 125, 126], UNLOCKED_LATER = 6, AUCTION = 1, DISASTER = 2, ALWAYS = 1100000, ROWS = 41;
// rows for the scenario's own disasters: those of the original ones if they are off, then the news about round sums
const SPARE = [19, 18, 17, 16, 13, 12];
const DISASTERS = { storm: 11, quake: 4, oil: 3 };   // the rows of the original events

api.onLoad((ctx) => {
  const one = (name, pat, pick) => {
    const n = pat.split(' ').length, r = ctx.find(pat); if (!r.length) throw new Error(`${name} not found`);
    if (!pick && r.length !== 1) { const v = new Set(r.map((f) => [...ctx.read(f.seg, f.off, n)].join())); if (v.size !== 1) throw new Error(`${name}: ${r.length} places`); }
    return { ...r[0], b: ctx.read(r[0].seg, r[0].off, n) };
  };
  const far = (b, i) => ({ off: word(b, i), sel: word(b, i + 2) });
  try {
    const start = one('start', '55 89 e5 c4 3e ?? ?? 81 c7 ?? ?? 06 57 bf 02 01 1e 57 68 ff 00 9a');
    const press = ctx.read(start.seg, start.off, 0x70), i = press.findIndex((v, k) => v === 0x80 && press[k + 1] === 0x3e && press[k + 4] === 1 && press[k + 5] === 0xb0);
    if (i < 0) throw new Error('scenario button not found');
    const rivals = one('rivals', 'a2 ?? ?? a0 ?? ?? 30 e4 40 a2 ?? ?? c4 3e ?? ?? 26 ff b5');
    const retire = one('goal', 'c4 3e ?? ?? 06 57 9a ?? ?? ?? ?? 3d 08 08 b0 00 75 01 40'), lost = ctx.find('6a 01 e8 ?? ?? 88 46 fe 80 7e fe 00 74 0a c4 3e ?? ?? 26 c6 85 80 00 01').filter((f) => f.seg === retire.seg)[0];
    const jan = one('january', '3c 01 75 11 83 3e ?? ?? 00 75 0a 83 3e ?? ?? 05 75 03 e8'), gen = one('island', 'a1 8a 00 3d 00 00 75 05 e8'), rnd = one('random', 'b4 2c cd 21 89 0e ?? ?? 89 16');
    const worth = one('worth', '6a 01 9a ?? ?? ?? ?? 81 fa fa 02'), guests = one('guests', '6a 01 c4 3e ?? ?? 06 57 9a ?? ?? ?? ?? 83 fa 01'), remove = one('remove', '6a 1d c4 3e ?? ?? 06 57 9a ?? ?? ?? ?? 6a');
    const loan = one('loan', '8b 85 ?? ?? 8b 95 ?? ?? b9 18 00 31 db 9a ?? ?? ?? ?? 8b 0e', true), limit = one('limit', 'a1 ?? ?? 8b 16 ?? ?? 2b 46 08 1b 56 0a');
    const status = ctx.read(lost.seg, lost.off, 18), org = one('map', '26 8b 05 03 06 ?? ?? 03 c3 89 46 ee');
    // the same random numbers give the same island: the seed is set just before the game shapes the land
    const seed = ctx.allocCode('eb0c' + 'c706' + h4(word(rnd.b, 6)) + '0000' + 'c706' + h4(word(rnd.b, 6) + 2) + '0000' + 'a18a00' + '3d0000' + 'cb');
    ctx.patch(gen.seg, gen.off, null, '9a' + h4(seed.off) + h4(seed.sel) + '90');
    // won: in a scenario the year "2056" stands for "goals reached"
    // (70h keeps the win out of the high scores; it would also hand out money, so it is cleared at once below)
    const flags = ctx.allocData(16), own = ctx.allocCode('1e' + '68' + h4(flags.sel) + '1f' + '803e000000' + '740f' + 'a10200' + '1f' + '3d0808' + '7505' + 'c606700001' + 'cb' + '90' + '1f' + [...retire.b.slice(0, 11)].map((v) => v.toString(16).padStart(2, '0')).join('') + 'cb');
    ctx.patch(retire.seg, retire.off, null, '9a' + h4(own.off) + h4(own.sel) + '909090909090');
    // lost: bankrupt as always, or out of time
    const late = ctx.allocCode('1e' + '68' + h4(flags.sel) + '1f' + '0a060400' + '1f' + '8846fe' + '807efe00' + 'cb');
    ctx.patch(lost.seg, lost.off + 5, null, '9a' + h4(late.off) + h4(late.sel) + '9090');
    A = {
      press: { sel: ctx.segment(start.seg).sel, off: start.off }, mode: word(press, i + 2), rivals: word(rivals.b, 1), last: word(rivals.b, 10), calendar: word(retire.b, 2),
      seed, flags, jan, worth: far(worth.b, 3), guests: far(guests.b, 9), finance: word(guests.b, 4), remove: far(remove.b, 9), menu: word(remove.b, 4),
      sizes: word(one('sizes', 'c1 e0 04 c4 3e ?? ?? 03 f8 26 8b 45 06', true).b, 5), loan: word(loan.b, 2), limit: word(limit.b, 1), players: word(status, 16), buildings: word(org.b, 5) - 0x30 + 8, owners: word(org.b, 5) - 0x30 + 20,
      day: word(one('day', 'c8 06 00 00 83 06 ?? ?? 01 83 16 ?? ?? 00 c6 46 ff 00').b, 6), money: word(one('money', '8b 8d ?? ?? 8b 9d ?? ?? b8 ff ff ba ff 7f').b, 2), unlock: far(one('unlock', '26 8a 45 24 50 6a 00 9a ?? ?? ?? ??').b, 8),
    };
    api.log('ready');
  } catch (e) { api.log('not available: ' + e.message); A = null; if (pending) api.toUI({ failed: true }); }
});
// fixed places, the same in all editions
const DS = { level: 0x8c, type: 0x8a, hills: 0x8e, land: 0x90, rivers: 0x92, scenario: 0x6e, disasters: 0x65, unscored: 0x70, won: 0x71 };

let names = [];   // the buildings' names, from the disc
api.onLoad((ctx) => {
  const t = new TextDecoder('windows-1252').decode(ctx.readFile('D:\\TEXTE\\HAUSNAME.TXT') || new Uint8Array()).split(/\r?\n/), cut = t.findIndex((l) => l.startsWith('***')); names = t.slice(cut + 1, cut + 128);
});

// ---- memory ----
const M = () => api.mem, ds = () => M().ds(), r32 = (s, o) => M().r16(s, o) | (M().r16(s, o + 2) << 16), w32 = (s, o, v) => { M().w16(s, o, v & 0xffff); M().w16(s, o + 2, (v >>> 16) & 0xffff); };
const ptr = (o) => ({ off: M().r16(ds(), o), sel: M().r16(ds(), o + 2) }), today = () => r32(ds(), A.day), shown = (n) => api.win16.user.tops.some((w) => w.style & 0x10000000 && w.cls && w.cls.name === n);
const flag = (o, v) => { M().u8[A.flags.lin + o] = v & 255; M().u8[A.flags.lin + o + 1] = v >> 8; };
// the day number of a date in the scenario: year 1 is the first year
const dayOf = (year, month) => Math.round((Date.UTC(1996 + year - 1, month - 1, 1) - Date.UTC(1996, 0, 1)) / 864e5) + 1;

// ---- the event tables ----
api.onFile((drive, path, read) => {
  if (!S || phase !== 'start') return null;
  const m = /EREIGN(IS|\d+)\.DAT$/.exec(path); if (!m) return null;
  const d = read(); if (!d) return null;
  // on a map from the CD this is also the moment after the game has set the number of rivals
  if (m[1] !== 'IS' && S.map) M().w8(ds(), A.rivals, S.rivals);
  return events(d);
});
// the closing film of a scenario
api.onFile((drive, path, read) => {
  const m = S && S.film && /^(FILM(?:HI|LO))\\ABRENTE\.AVI$/.exec(path); if (!m) return null;
  return api.win16.vfs.fs(drive).read(`${m[1]}\\${FILMS[S.film]}.AVI`);
});
// and what it says about the result: the lines for playing until 2056 and for going bankrupt
api.onFile((drive, path, read) => {
  if (!S || !/\\SCHLUSS\.TXT$/.test(path)) return null; const d = read(); if (!d) return null;
  if (met) M().w8(ds(), DS.unscored, 0);
  const l = String.fromCharCode(...d).split('\r\n'), de = api.lang === 'de', lost = 5 + (/^UPGRADE/.test(path) || /\\UPGRADE\\/.test(path) ? 14 : 8);
  l[5] = latin(S.won || `"${S.name}"`); if (late) l[lost] = latin(S.lost || (de ? 'Die Zeit ist um.' : 'Your time is up.'));
  return Uint8Array.from(l.join('\r\n'), (c) => c.charCodeAt(0));
});
const latin = (t) => t.replace(/[\u2013\u2014]/g, '-').replace(/[\u2018\u2019]/g, "'").replace(/[\u201c-\u201e]/g, '"').replace(/[^\x20-\xff]/g, '').slice(0, 200);
function events(d) {
  const lines = String.fromCharCode(...d).split('\r\n'), rows = lines.slice(0, ROWS).map((l) => { const v = []; for (let i = 0; i < 12; i++) v.push(parseInt(l.slice(i * 10, i * 10 + 10), 10) || 0); return v; });
  const ban = new Set(S.ban || []);
  for (const r of rows) {
    if (r[10] === UNLOCKED_LATER && (ban.has(r[9]) || S.unlocks !== 'normal')) r[0] = 0;
    if (r[10] === AUCTION && !S.auctions) r[0] = 0;
    if (r[10] === DISASTER && !S.disasters) r[0] = 0;
  }
  const spare = [...(S.disasters ? [] : Object.values(DISASTERS)), ...SPARE], like = rows.map((r) => r.slice());
  for (const e of S.events || []) {
    const t = DISASTERS[e.type] && like[DISASTERS[e.type]]; if (!t || !spare.length) continue;
    const at = dayOf(e.year, e.month) + 1; rows[spare.shift()] = [ALWAYS, at, at + 5, 0, ...t.slice(4)];
  }
  const text = [...rows.map((r, i) => r.map((v) => String(v).padStart(10)).join('') + lines[i].slice(120)), ...lines.slice(ROWS)].join('\r\n');
  return Uint8Array.from(text, (c) => c.charCodeAt(0));
}

// ---- starting ----
const queue = [], later = (fn) => { queue.push(fn); };
function safeNow() { const u = api.win16.user; return !u.capture && !u.tops.some((w) => w.style & 0x08000000 && w.style & 0x10000000 && w.cls && w.cls.name === 'THauptschirm'); }
for (const name of ['USER.GetMessage', 'USER.PeekMessage']) api.wrapApi(name, (args, orig) => { if (A && met && S && M().r8(ds(), DS.unscored)) M().w8(ds(), DS.unscored, 0); if (A && (pending || (S && phase !== 'run'))) look(); while (queue.length && safeNow()) { const f = queue.shift(); try { f(); } catch (e) { api.log('error: ' + e.message); } } return orig(args); });
function press() {
  const m = M(), d = ds(), isle = S.island || {};
  m.w16(d, DS.level, S.level); m.w8(d, A.rivals, S.rivals); m.w8(d, A.last, S.rivals + 1); m.w8(d, A.mode, S.map ? 1 : 0); m.w8(d, DS.scenario, S.map || 0);
  if (!S.map) {
    m.w16(d, DS.type, isle.type); m.w16(d, DS.hills, isle.hills); m.w16(d, DS.land, isle.land); m.w16(d, DS.rivers, isle.rivers);
    const c = m.lin(A.seed.sel, A.seed.off), put = (o, v) => { m.u8[c + o] = v & 255; m.u8[c + o + 1] = (v >> 8) & 255; }; m.u8[c] = 0x90; m.u8[c + 1] = 0x90; put(6, isle.seed & 0xffff); put(12, isle.seed >>> 16);
  }
  api.shared.cheated = false; api.call(A.press.sel, A.press.off, [[0, 4]]); api.log(`starting "${S.name}"`);
}
function setUp() {
  const m = M(), d = ds(), c = m.lin(A.seed.sel, A.seed.off); m.u8[c] = 0xeb; m.u8[c + 1] = 0x0c;
  const money = (p, v) => w32(d, A.money + p * 4, v), owed = (p, v) => { w32(d, A.loan + p * 4, v); w32(d, A.loan + 0x20 + p * 4, Math.trunc(Math.trunc(v / 24) * 6 / 50)); };
  w32(d, A.limit, S.limit); money(1, S.money); owed(1, S.loan);
  if (!S.map) for (let p = 2; p <= S.rivals + 1; p++) { money(p, S.rivalMoney); owed(p, 0); }
  const cal = ptr(A.calendar); m.w16(cal.sel, cal.off + 6, S.year);
  m.w8(d, DS.scenario, 0); m.w8(d, DS.disasters, S.disasters || (S.events || []).some((e) => DISASTERS[e.type]) ? 1 : 0);
  const menu = ptr(A.menu), ban = new Set(S.ban || []);
  if (S.unlocks === 'all') for (const k of LATER) if (!ban.has(k)) api.call(A.unlock.sel, A.unlock.off, [[k, 2], [0, 2]]);
  for (const k of ban) api.call(A.remove.sel, A.remove.off, [[k, 2], [((menu.sel << 16) | menu.off) >>> 0, 4]]);
  done = {}; run(); api.log('set up');
  // the game starts in the middle of the map, which is open sea on many islands: show the nearest land instead
  if (!S.map) showLand();
}
function showLand() {
  const g = ptr(A.buildings - 4), a = M().lin(g.sel, g.off), u8 = M().u8, green = (x, y) => x > 0 && y > 0 && x < 250 && y < 250 && u8[a + x * 251 + y] === 1; let best = -1e9, at = null;
  for (let x = 20; x < 232; x += 5) for (let y = 20; y < 232; y += 5) {
    let n = 0; for (let i = -12; i <= 12; i += 4) for (let j = -12; j <= 12; j += 4) if (green(x + i, y + j)) n++;
    const v = n - Math.hypot(x - 125, y - 125) * 0.2; if (n && v > best) { best = v; at = [x, y]; }
  }
  if (at) api.shared.showSquare?.(...at);
}
const LATER = [17, 18, 38, 39, 55, 56, 66, 67, 68, 62, 69, 70, 44, 46, 48, 50, 100, 104];
// from now on the scenario counts: the game looks every month whether it is over, not only in January
function run() {
  phase = 'run'; api.shared.scenario = S.name; api.shared.week = S.week || null; flag(0, 1); flag(2, 0); flag(4, 0);
  const m = M(), a = m.lin(m.seg(A.jan.seg), A.jan.off + 2); if (m.u8[a] === 0x75) { m.u8[a] = 0x90; m.u8[a + 1] = 0x90; }
  lastDay = -1; tell(true);
}
function stop() {
  if (!S) return; S = null; phase = ''; progress = null; api.shared.scenario = api.shared.week = null; flag(0, 0); flag(4, 0);
  const m = M(), a = m.lin(m.seg(A.jan.seg), A.jan.off + 2); if (m.u8[a] === 0x90) { m.u8[a] = 0x75; m.u8[a + 1] = 0x11; }
  api.toUI({ scenario: null });
}

// ---- goals ----
let lastDay = -1, score = null;
function check() {
  const m = M(), d = ds(), g = S.goal || {}, day = today(), list = [], add = (id, have, want, extra) => list.push({ id, have, want, ok: have >= want, ...extra });
  if (g.worth) add('worth', api.call(A.worth.sel, A.worth.off, [[1, 2]]) | 0, g.worth);
  if (g.guests) { const f = ptr(A.finance); add('guests', Math.floor((api.call(A.guests.sel, A.guests.off, [[1, 2], [((f.sel << 16) | f.off) >>> 0, 4]]) | 0) / 12), g.guests); }
  const p = ptr(A.players);
  if (g.rivals) { let n = 0; for (let i = 2; i <= S.rivals + 1; i++) n += m.r8(p.sel, p.off + 0x7f + i) ? 1 : 0; add('rivals', n, S.rivals); }
  if (g.reputation) add('reputation', m.r8(p.sel, p.off + 0x30), g.reputation);
  if (g.own && g.own.length) {
    const b = ptr(A.buildings), w = ptr(A.owners), bl = m.lin(b.sel, b.off), wl = m.lin(w.sel, w.off), n = new Map(); const u8 = m.u8;
    for (let i = 0; i < 251 * 251; i++) if (u8[wl + i] === 1) n.set(u8[bl + i], (n.get(u8[bl + i]) || 0) + 1);
    for (const [kinds, want] of g.own) add('own', Math.floor([].concat(kinds).reduce((s, k) => s + (n.get(k) || 0) / area(k), 0) + 0.001), want, { name: names[[].concat(kinds)[0]] || '?' });
  }
  const end = S.years ? dayOf(S.years + 1, 1) : 0, over = !!end && day >= end; met = list.length ? list.every((x) => x.ok) : over;
  // without any other goal, reaching the end of the time (and not going bankrupt) is the goal
  if (S.score) {
    const f = ptr(A.finance); score = { worth: api.call(A.worth.sel, A.worth.off, [[1, 2]]) | 0, guests: Math.floor((api.call(A.guests.sel, A.guests.off, [[1, 2], [((f.sel << 16) | f.off) >>> 0, 4]]) | 0) / 12), reputation: m.r8(p.sel, p.off + 0x30) };
    if (api.shared.cheated) done.cheated = true;
    if (over && !done.result) { done.result = 1; api.toUI({ result: { ...score, cheated: !!done.cheated } }); api.log(`result: worth ${score.worth}, guests ${score.guests}`); }
  }
  flag(2, met ? 2056 : 0); late = over && !met; flag(4, late ? 1 : 0);
  for (const [i, e] of (S.events || []).entries()) {
    if (done[i] || (e.type !== 'money' && e.type !== 'news') || day < dayOf(e.year, e.month)) continue; done[i] = 1;
    if (e.type === 'money') w32(d, A.money + 4, r32(d, A.money + 4) + e.amount);
    api.toUI({ event: { type: e.type, amount: e.amount, text: e.text } });
  }
  progress = { list, score: S.score ? score : null, end, day, won: !!m.r8(d, DS.won) };
}
// how many squares a building takes
function area(k) { const t = ptr(A.sizes), o = t.off + k * 16; return Math.max(1, M().r16(t.sel, o + 6) * M().r16(t.sel, o + 8)); }
let sent = '';
function tell(first) {
  const s = JSON.stringify({ scenario: { name: S.name, text: S.text, id: S.id, score: S.score, week: S.week, years: S.years, year: S.year }, progress });
  if (first || s !== sent) { sent = s; api.toUI({ ...JSON.parse(s), first: !!first }); }
}

// The start menu waits for the player without a tick, so this is also called when the game asks for a message.
let next = 0, wasTyping = false;
api.onTick((now) => { if (A && now >= next) { next = now + 300; look(); } });
function look() {
  if (shown('TStartform')) {
    if (S && phase === 'run') stop();
    if (pending && !phase) { S = pending; pending = null; phase = 'start'; api.shared.week = S.week || null; later(press); }
    return;
  }
  if (!S) return;
  if (phase === 'start') { if (shown('THauptschirm') && !shown('TWasNunForm') && M().r8(ds(), A.last) === S.rivals + 1 && !queue.length) { phase = 'set'; later(setUp); } return; }
  if (phase !== 'run' || queue.length) return;
  const u = api.win16.user, f = u.get(u.focus), typing = !!f && /Edit|Memo|ComboBox/i.test(f.cls.name); if (typing !== wasTyping) { wasTyping = typing; api.toUI({ typing }); }
  const day = today(); if (day !== lastDay) { lastDay = day; later(() => { if (S) { check(); tell(); } }); }
}
// every save also gets the date and the money, for the list of saved games on the start page
const now = () => { const c = ptr(A.calendar), m = M(); return { day: m.r8(c.sel, c.off + 4), month: m.r8(c.sel, c.off + 5), year: m.r16(c.sel, c.off + 6), money: r32(ds(), A.money + 4) }; };
api.onSave(() => (A ? { now: now(), ...(S && phase === 'run' ? { scenario: S, done } : {}) } : null), (data) => {
  if (phase === 'start' || !A) return;      // the map of a scenario that is being started
  if (!data || !data.scenario) { stop(); return; }
  S = data.scenario; done = data.done || {}; run();
});
