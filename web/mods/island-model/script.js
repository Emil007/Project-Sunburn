// The island in numbers: once a month the game works out how many guests each building gets. Its table
// DATA\ABRECHNE.DAT lists what counts and how much. This script does the same sums from the game's own memory and
// offers them to other mods as api.shared.island: look() takes a new look at the memory, D is what it saw, explain(n)
// says how full building n gets and why, forecast(...) does it for a building that doesn't exist yet. It only reads.
const word = (b, i) => b[i] | (b[i + 1] << 8);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), div = (a, b) => Math.trunc(a / b);
let A = null, money = { factor: 1, symbol: '' }, W = null, names = [], prices = [];
// kinds of business by the class in HAUSDATA.DAT: 0 lodging, 1 counted by price class, 2 the rest, 3 none;
// and its column in the island's totals: 0 food, 1 shops, 2 rentals, 3 sport, 4 leisure, 5 nature, 6 transport
const GROUP = [0, 0, 1, 1, 2, 2, 2, 3, 1, 2, 2, 2], COLUMN = [2, 0, 0, 1, 3, 4, 5, 10, 2, 6, 6, 0];
const columnOf = (kind, cls) => (cls === 11 ? { 28: 9, 32: 7, 33: 8 }[kind] ?? 10 : COLUMN[cls] ?? 10);
const TICKET = new Set([112, 117, 118, 119, 120, 123, 124]), CLOSED = new Set([111, 113, 114, 115, 116, 121, 122]);   // events

api.onLoad((ctx) => {
  // several places may match as long as they all name the same variable
  const at = (name, pat, i) => {
    const n = pat.split(' ').length, v = new Set(ctx.find(pat).map((f) => word(ctx.read(f.seg, f.off, n), i)));
    if (v.size !== 1) throw new Error(`${name}: ${v.size} candidates`); return [...v][0];
  };
  try {
    const org = at('origin', '26 8b 05 03 06 ?? ?? 03 c3 89 46 ee', 5), head = (n) => `3d ${n} 00 74 03 e9 ?? ?? a1 ?? ?? 8b 16 ?? ?? a3 ?? ?? 89 16 ?? ?? a1`;
    const acc = ctx.find('c4 3e ?? ?? 26 8a 85 9a 01')[0].seg;       // the monthly accounts
    const inAcc = (name, pat, i) => { const n = pat.split(' ').length, v = new Set(ctx.find(pat).filter((f) => f.seg === acc).map((f) => word(ctx.read(f.seg, f.off, n), i))); if (v.size !== 1) throw new Error(`${name}: ${v.size} candidates`); return [...v][0]; };
    A = {
      org, facing: 0x7c, height: org - 0x30, owners: org - 0x30 + 20,
      lodgings: inAcc('lodgings', head('0c'), 9), islands: inAcc('islands', head('10'), 9), others: inAcc('others', head('36'), 9),
      world: inAcc('world', 'c4 3e ?? ?? 26 8a 85 9a 01', 2), players: inAcc('players', 'c4 3e ?? ?? 03 f8 26 8a 45 2f', 2),
      rules: inAcc('rules', '6b c0 14 c4 3e ?? ?? 03 f8 26 8b 45 08', 5), sizes: inAcc('sizes', 'c1 e0 04 c4 3e ?? ?? 03 f8 26 8b 45 06', 5),
      day: at('day', 'c8 06 00 00 83 06 ?? ?? 01 83 16 ?? ?? 00 c6 46 ff 00', 6), places: at('places', '6b c0 7e c4 3e ?? ??', 5), input: inAcc('input', 'a0 ?? ?? 30 e4 31 d2 52 50 ff 36', 1),
    };
    W = weights(latin(ctx.readFile('D:\\DATA\\ABRECHNE.DAT')));
    prices = latin(ctx.readFile('D:\\DATA\\HAUSPREI.DAT')).split(/\r?\n/).map((l) => l.trim().split(/\s+/).slice(0, 3).map(Number));      // price, upkeep and income a month
    const n = latin(ctx.readFile('D:\\TEXTE\\HAUSNAME.TXT')).split(/\r?\n/), cut = n.findIndex((l) => l.startsWith('***'));
    names = n.slice(cut + 1, cut + 128);
    const line = (file, key) => { const l = latin(ctx.readFile(file) || new Uint8Array()).split(/\r?\n/), i = l.findIndex((t) => t.startsWith(key)); return i < 0 ? '' : l[i + 1].trim(); };
    money = { factor: +(line('C:\\HOLIDAY\\UPGRADE\\SONSTIGE.TXT', 'Waehrungsfaktor') || line('D:\\TEXTE\\SONSTIGE.TXT', 'Waehrungsfaktor')) || 1, symbol: line('D:\\TEXTE\\HAUPTSCH.TXT', 'TextWaehrung') };
    api.log('ready');
  } catch (e) { api.log('not available: ' + e.message); A = null; }
});
const latin = (b) => new TextDecoder('windows-1252').decode(b);
// ABRECHNE.DAT: 38 factors (weight as a fraction, and the range that is stretched to 0-100), then the
// highest rent and the highest price per customer for each kind of business
function weights(t) {
  const rows = t.split(/\r?\n/).filter((l) => /^\s*-?\d+(\s+-?\d+)*\s*$/.test(l)).map((l) => l.trim().split(/\s+/).map(Number));
  const f = rows.filter((r) => r.length === 4).slice(0, 38), one = rows.filter((r) => r.length === 1).map((r) => r[0]), ten = rows.filter((r) => r.length >= 10);
  if (f.length !== 38 || one.length < 2 || ten.length < 2) throw new Error('unexpected ABRECHNE.DAT');
  return { f, rentLo: one[0], rentHi: one[1], lo: ten[0], hi: ten[1] };
}
// ---- the game's sums (whole numbers, as in the game) ----
const norm = (v, i) => { const [, , lo, hi] = W.f[i]; return lo === 0 && hi === 100 ? clamp(v, 0, 100) : clamp(div((v - lo) * 100, hi - lo), 0, 100); };
const apply = (s, f, i) => { const [n, d] = W.f[i]; return clamp(div((d - n) * s + div(n * s * f, 50), d), 0, 100); };
const effect = (f, i) => W.f[i][0] / W.f[i][1] * (f / 50 - 1);      // what a factor does on its own: -0.4 = 40 % less
const half = (a, b) => (b > 0 ? clamp(div(a * 50, b), 0, 100) : 0);
const value = (fair, asked) => { if (asked <= 0) return 100; const r = div(fair * 50, asked); return r >= 50 ? Math.min(100, r) : clamp((r - 25) * 2, 0, 100); };
const rentBand = (v) => clamp(div((v - W.rentLo) * 10, W.rentHi - W.rentLo), 0, 9);
const priceBand = (v, c) => clamp(div((v - W.lo[c]) * 10, W.hi[c]) - W.lo[c], 0, 9);
const stepRent = (f) => (f < 80 ? f + 4 : f < 200 ? f + 8 : f < 400 ? f + 20 : f <= 1560 ? f + 40 : 1600);
const stepPrice = (p) => (p < 640 ? p + 40 : p < 2560 ? p + 160 : p < 10240 ? p + 640 : p < 40960 ? p + 2560 : p < 163840 ? p + 10240 : Math.min(1e6, p + 40960));

// ---- reading the game ----
let D = null;                       // a view on the game's memory, made anew for every look
const r16 = (a) => D.u8[a] | (D.u8[a + 1] << 8), i16 = (a) => (r16(a) << 16) >> 16, r32 = (a) => r16(a) | (r16(a + 2) << 16);
const follow = (a) => { const off = r16(a), sel = r16(a + 2); return sel ? api.mem.lin(sel, off) : 0; };   // a far pointer
function look() {
  const m = api.mem, ds = m.ds(); D = { u8: m.u8 }; const g = (o) => follow(m.lin(ds, o));
  D.height = g(A.height); D.owner = g(A.owners); D.place = g(A.places); D.rules = g(A.rules); D.sizes = g(A.sizes); D.world = g(A.world); D.players = g(A.players);
  D.input = m.r8(ds, A.input);
  if (!D.height || !D.owner || !D.place || !D.rules || !D.sizes || !D.world || !D.players) return false;
  D.list = []; D.islands = [];
  for (let n = g(A.lodgings), i = 0; n && i < 5000; n = follow(n + 8), i++) D.list.push(node(n, true));
  for (let n = g(A.others), i = 0; n && i < 5000; n = follow(n + 8), i++) D.list.push(node(n, false));
  for (let n = g(A.islands), i = 0; n && i < 500; n = follow(n + 0x360), i++) D.islands.push(n);
  return true;
}
function node(a, lodging) {
  const kind = D.u8[a], R = D.rules + kind * 20, Z = D.sizes + kind * 16, x = i16(a + 3), y = i16(a + 5), cls = i16(R + 10);
  const o = { a, lodging, kind, x, y, w: clamp(i16(Z + 6), 1, 20), h: clamp(i16(Z + 8), 1, 20), cap: i16(R + 6), stars: i16(R + 8), cls, quality: D.u8[a + 1], road: D.u8[a + 2], condition: D.u8[a + 7], owner: D.u8[D.owner + x * 251 + y] };
  if (lodging) Object.assign(o, { wanted: r32(a + 12), guests: i16(a + 16), rent: r32(a + 18), worth: D.u8[a + 22] });
  else Object.assign(o, { guests: r32(a + 12), wanted: r32(a + 16), band: D.u8[a + 20], full: D.u8[a + 21], price: r32(a + 22), worth: D.u8[a + 26] });
  if (lodging) o.full = o.cap > 0 ? div(o.guests * 100, o.cap) : 0;
  return o;
}
const islandOf = (n) => D.islands.find((r) => { for (let c = follow(r + (n.lodging ? 0x358 : 0x35c)), i = 0; c && i < 5000; c = follow(c + 4), i++) if (follow(c) === n.a) return true; return false; }) || 0;
const placeAt = (x, y) => D.u8[D.place + (x >> 1) * 126 + (y >> 1)];
// an island's totals: board 0 what there is, 1 guests, 2 demand, 3 what of it is met; column -1 = beds or guests
const board = (r, b) => r + 0x22 + b * 204, total = (r, b, c) => r32(board(r, b) + (c < 3 ? (c + 1) * 44 : 176 + (c - 3) * 4)), inBand = (r, b, c, k) => r32(board(r, b) + (c + 1) * 44 + 4 + k * 4);

const REPUTATION = (n) => D.u8[D.players + 0x2f + n.owner], ADS = (n) => D.u8[D.players - 1 + n.owner], ECONOMY = () => D.u8[D.world + 0x19a];
// Food, shops and rentals: guests buy in their own price class or a cheaper one. How many of those who would come to
// a place of class b are left for it; `mine` is what it asks for already, in class `was`.
function customers(r, c, b, want, mine = 0, was = -1) {
  let guests = 0, asked = want; for (let k = b; k < 10; k++) { guests += inBand(r, 2, -1, k); asked += inBand(r, 2, c, k); } if (was >= b) asked -= mine;
  return asked <= guests ? want : want * Math.max(0, guests) / Math.max(1, asked);
}
// how full the building gets, and why
function explain(n) {
  const r = islandOf(n); if (!r || !n.cap) return null;
  const o = n.lodging ? 0 : 10;
  const f = [norm(n.condition, o), norm(n.road, o + 1), norm(placeAt(n.x, n.y), o + 2)];
  const quality = apply(apply(apply(n.stars, f[0], o), f[1], o + 1), f[2], o + 2);
  const out = { quality, worth: [['condition', effect(f[0], o)], ['road', effect(f[1], o + 1)], ['place', effect(f[2], o + 2)]], demand: [] };
  if (n.lodging) {
    const fair = div(quality * (W.rentHi - W.rentLo), 100) + W.rentLo;
    const sum = (rent, list) => {
      const k = [[norm(D.u8[r + 4], 3), 3, 'island'], [D.u8[r + 5 + rentBand(rent)], 4, 'choice'], [norm(REPUTATION(n), 5), 5, 'reputation'], [norm(ADS(n), 6), 6, 'ads'], [norm(ECONOMY(), 7), 7, 'economy']];
      let s = 50; for (const [v, i, id] of k) { s = apply(s, v, i); list?.push([id, effect(v, i)]); }
      const v = value(fair, rent), t = apply(apply(D.input, s, 9), v, 8);
      return { v, t, want: Math.min(n.cap, div(n.cap * t + 50, 100)) };
    };
    const now = sum(n.rent, out.demand), asked = r32(r + 0x1a), allowed = r32(r + 0x1e);
    const come = (want) => { const a = Math.max(1, asked - n.wanted + want), seats = total(r, 0, 6); return seats >= a ? want : Math.floor(want * seats / a); };
    Object.assign(out, { fair, ask: n.rent, price: effect(now.v, 8), check: [quality === n.quality, now.v === n.worth, now.want === n.wanted], expect: come(now.want), seats: total(r, 0, 6), asked, short: allowed < asked });
    let best = { rent: n.rent, income: n.rent * out.expect, guests: out.expect };
    for (let t = 4, i = 0; i < 90; t = stepRent(t), i++) { const c = come(sum(t).want); if (t * c > best.income * 1.02) best = { rent: t, income: t * c, guests: c }; if (t >= 1600) break; }
    if (best.rent !== n.rent) out.best = { ask: best.rent, full: div(best.guests * 100, n.cap), gain: best.income - n.rent * out.expect };
  } else {
    const g = GROUP[n.cls] ?? 3, c = columnOf(n.kind, n.cls); if (g === 3 || c > 9) return null;
    const people = total(r, 2, -1), per = (p) => div(p * 100, n.cap * 30);
    const fair = div(quality * (W.hi[c] - W.lo[c]), 100) + W.lo[c];
    const sum = (price, list) => {
      const b = priceBand(per(price), c);
      const k = g === 1 ? [[norm(half(people, total(r, 0, c)), 13), 13, 'guests'], [norm(half(inBand(r, 2, -1, b), inBand(r, 0, c, b)), 14), 14, 'class'], [norm(REPUTATION(n), 15), 15, 'reputation'], [norm(ADS(n), 16), 16, 'ads'], [norm(ECONOMY(), 17), 17, 'economy']]
        : [[norm(half(people, total(r, 0, c)), 18), 18, 'guests'], [norm(REPUTATION(n), 19), 19, 'reputation'], [norm(ADS(n), 20), 20, 'ads'], [norm(ECONOMY(), 21), 21, 'economy']];
      let s = 50; for (const [v, i, id] of k) { s = apply(s, v, i); list?.push([id, effect(v, i)]); }
      const v = value(fair, per(price)), t = apply(apply(D.input, v, 22), s, 23);
      return { v, want: Math.min(n.cap, div(n.cap * t + 50, 100)) };
    };
    const now = sum(n.price, out.demand);
    // airports, harbours and plants are used by everybody: their price doesn't matter
    const shared = c >= 6;
    Object.assign(out, { shared, people, there: total(r, 0, c), column: c, fair: fair / 100, ask: per(n.price) / 100, price: shared ? 0 : effect(now.v, 22), check: [quality === n.quality, now.v === n.worth, now.want === n.wanted], expect: now.want, short: n.guests < n.wanted });
    if (shared) { out.worth = []; out.demand = []; }
    else {
      // the best price: what the game keeps from those who would come stays the same share
      const part = n.wanted > 0 ? Math.min(1, n.guests / n.wanted) : 1, income = (p) => { const w = Math.min(n.cap, sum(p).want); return p * (g === 1 ? customers(r, c, priceBand(per(p), c), w, n.wanted, n.band) : w * part) / n.cap; }, one = n.cap * 30 / 100; let best = { price: n.price, income: income(n.price) };
      for (const f of PRICES) { const p = Math.max(1, Math.round(fair * f * one)), v = income(p); if (v > best.income * 1.02) best = { price: p, income: v }; }
      if (best.price !== n.price) out.bestPrice = { price: best.price, ask: per(best.price) / 100, gain: Math.round(best.income - income(n.price)) };
    }
  }
  out.island = {}; const beds = total(r, 0, -1);
  if (beds > 0) { for (const [id, c, i] of [['leisure', 4, 26], ['sport', 3, 27], ['nature', 5, 28], ['power', 7, 29], ['water', 8, 30], ['waste', 9, 31]]) out.island[id] = effect(norm(div(total(r, 0, c) * 50, beds), i), i); out.island.green = effect(D.u8[r + 3], 24); }
  return out;
}

const PRICES = [0.03, 0.05, 0.08, 0.12, 0.17, 0.23, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.25, 1.4];
// how good a place is for a building of this kind, and what it would earn there. `seats` and `people` can already
// count what is being built. region 0: an island without buildings yet.
function forecast(kind, x, y, region, owner, { seats, asked } = {}) {
  const R = D.rules + kind * 20, cls = i16(R + 10), lodging = cls === 0 || cls === 1, n = { a: 0, lodging, kind, x, y, cap: i16(R + 6), stars: i16(R + 8), cls, owner, condition: 255, road: 255 }, o = lodging ? 0 : 10; if (!n.cap) return null;
  const quality = apply(apply(apply(n.stars, norm(255, o), o), norm(255, o + 1), o + 1), norm(placeAt(x, y), o + 2), o + 2), [price, upkeep] = prices[kind], r = region;
  if (lodging) {
    const fair = div(quality * (W.rentHi - W.rentLo), 100) + W.rentLo; let best = null;
    seats ??= r ? total(r, 0, 6) : 0; asked ??= r ? r32(r + 0x1a) : 0;
    for (const f of [0.6, 0.8, 1, 1.2]) {
      const rent = Math.max(4, Math.round(fair * f)); let s = 50;
      for (const [v, i] of [[r ? norm(D.u8[r + 4], 3) : 50, 3], [r ? D.u8[r + 5 + rentBand(rent)] : 50, 4], [norm(REPUTATION(n), 5), 5], [norm(ADS(n), 6), 6], [norm(ECONOMY(), 7), 7]]) s = apply(s, v, i);
      const want = Math.min(n.cap, div(n.cap * apply(apply(D.input, s, 9), value(fair, rent), 8) + 50, 100)), guests = asked + want > seats ? want * seats / (asked + want) : want, earns = guests * rent - upkeep;
      if (!best || earns > best.earns) best = { price, earns, guests, rent, quality, want };
    }
    return best;
  }
  const g = GROUP[cls] ?? 3, c = columnOf(kind, cls); if (g === 3 || c > 9) return null;
  const people = r ? total(r, 2, -1) : 0, there = r ? total(r, 0, c) : 0, fair = div(quality * (W.hi[c] - W.lo[c]), 100) + W.lo[c]; if (c >= 6) return { price, earns: -upkeep, shared: true, column: c };
  const seen = (fair, b) => {
  const k = g === 1 ? [[norm(half(people, there + n.cap), 13), 13], [norm(half(inBand(r, 2, -1, b), inBand(r, 0, c, b) + n.cap), 14), 14], [norm(REPUTATION(n), 15), 15], [norm(ADS(n), 16), 16], [norm(ECONOMY(), 17), 17]] : [[norm(half(people, there + n.cap), 18), 18], [norm(REPUTATION(n), 19), 19], [norm(ADS(n), 20), 20], [norm(ECONOMY(), 21), 21]];
  let s = 50; if (r) for (const [v, i] of k) s = apply(s, v, i);
  return Math.min(n.cap, div(n.cap * apply(apply(D.input, 100, 22), s, 23) + 50, 100)); };
  if (g === 1) {
    let best = null; for (const f of PRICES) { if (f > 1) break; const ask = fair * f, b = priceBand(ask, c), want = seen(ask, b), guests = r ? customers(r, c, b, want) : 0, earns = guests * ask * 30 / 100 - upkeep; if (!best || earns > best.earns) best = { price, earns, guests, quality, want, column: c, ask }; }
    return best;
  }
  const want = seen(fair, 0), asks = r ? total(r, 2, c) : 0, guests = asks + want > people ? want * people / (asks + want) : want;
  return { price, earns: guests * fair * 30 / 100 - upkeep, guests, quality, want, column: c };
}
api.shared.island = { get ready() { return !!A; }, get A() { return A; }, get D() { return D; }, get names() { return names; }, get money() { return money; }, get prices() { return prices; }, look, explain, forecast, islandOf, placeAt, total, effect, norm, columnOf, stepRent, TICKET, CLOSED };
