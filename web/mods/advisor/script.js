// Island advisor: why is this building full or empty?
//
// Once a month the game works out how many guests each building gets. Its table DATA\ABRECHNE.DAT lists
// what counts and how much. This script does the same sums for the building under the mouse pointer, from
// the game's own memory, and tells the page (ui.js) what each factor does. It also colours the island by
// how good a place is, or by how full the buildings are. It only reads, except for "automatic rent": for the
// buildings where the player switches it on, it sets the best rent once a month.
const word = (b, i) => b[i] | (b[i + 1] << 8);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), div = (a, b) => Math.trunc(a / b);
let A = null, money = { factor: 1, symbol: '' }, W = null, names = [], tables = null;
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
    tables = corners(latin(ctx.readFile('D:\\DATA\\DARSTELL.DAT')));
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
  }
  out.island = {}; const beds = total(r, 0, -1);
  if (beds > 0) { for (const [id, c, i] of [['leisure', 4, 26], ['sport', 3, 27], ['nature', 5, 28], ['power', 7, 29], ['water', 8, 30], ['waste', 9, 31]]) out.island[id] = effect(norm(div(total(r, 0, c) * 50, beds), i), i); out.island.green = effect(D.u8[r + 3], 24); }
  return out;
}

// ---- where things are on screen ----
// "World" pixels: the island as one big picture in the current view direction (see the zoom mod)
const DIR = [{ cx: 1, cy: -1, rx: 1, ry: 1, px: -1, py: 0 }, { cx: 1, cy: 1, rx: -1, ry: 1, px: 0, py: 1 }, { cx: -1, cy: 1, rx: -1, ry: -1, px: 1, py: 0 }, { cx: -1, cy: -1, rx: 1, ry: -1, px: 0, py: -1 }];
const STEP = 9;                     // pixels per step of height
function corners(t) {               // DATA\DARSTELL.DAT: which square the view's top left corner shows
  const out = {}; let cur = null;
  for (const l of t.split(/\r?\n/)) {
    const m = l.match(/Ansicht(Spalten|Zeilen)([xy])Korrektur/i); if (m) { cur = out[m[1][0].toLowerCase() + m[2].toLowerCase()] = []; continue; }
    if (/:\s*array/i.test(l)) { cur = null; continue; }
    const v = l.trim().split(/\s+/).map(Number); if (cur && v.length >= 4 && !v.some(isNaN)) cur.push(v);
  }
  for (const k of ['sx', 'sy', 'zx', 'zy']) if (!out[k] || out[k].length !== 8) throw new Error('unexpected DARSTELL.DAT');
  return out;
}
const vis = (t) => (t.style & 0x10000000) && t.w > 0 && t.h_ > 0;
function view() {
  const tops = api.win16.user.tops, i = tops.findIndex((t) => t.cls.name === 'THauptschirm' && vis(t)); if (i < 0) return null;
  const t = tops[i], r = { x: t.x, y: t.y + 59, w: t.w - 16, h: t.h_ - 75 }; if (r.w < 64 || r.h < 64) return null;
  const covers = tops.slice(0, i).filter((o) => vis(o) && o.cls.name !== 'THintWindow' && o.x < r.x + r.w && o.x + o.w > r.x && o.y < r.y + r.h && o.y + o.h_ > r.y);
  const m = api.mem, ds = m.ds(), f = m.r8(ds, A.facing) & 3, d = DIR[f], s = (v) => (v << 16) >> 16, ox0 = s(m.r16(ds, A.org)), oy0 = s(m.r16(ds, A.org + 2)), p = m.r16(ds, A.org + 4) & 1;
  const T = tables, k = f * 2, sx = T.sx[k][0] + T.zx[k][0], sy = T.sy[k][0] + T.zy[k][0];
  const v = { r, covers, f, d, ox: -32 - 32 * (d.cx * sx + d.cy * sy), oy: -16 - 16 * (d.rx * sx + d.ry * sy), k: 1,
    x: 32 * (d.cx * ox0 + d.cy * oy0 + d.px * p) + r.w / 2, y: 16 * (d.rx * ox0 + d.ry * oy0 + d.py * p) + r.h / 2 };      // x, y: world position of the middle
  const z = api.shared.islandCamera?.(r); if (z) { v.k = z.k; if (z.x !== undefined) { v.x = z.x; v.y = z.y; } }
  return v;
}
// the top of a square's diamond (64 x 32) on level ground
const worldOf = (v, x, y) => [32 * (v.d.cx * x + v.d.cy * y) + v.ox + 32, 16 * (v.d.rx * x + v.d.ry * y) + v.oy];
// heights belong to corners: square (x, y) lies between the corners (x-1, y-1) and (x, y).
// Returns how far up its top, right, bottom and left corner on screen are drawn.
const cornerAt = (x, y) => (x < 0 || y < 0 || x > 250 || y > 250 ? 0 : D.u8[D.height + x * 251 + y]) * STEP;
function lift({ d }, x, y) {
  const det = d.cx * d.ry - d.cy * d.rx, at = (sc, sr) => cornerAt(x + ((sc * d.ry - d.cy * sr) / det - 1) / 2, y + ((d.cx * sr - sc * d.rx) / det - 1) / 2);
  return [at(0, -2), at(2, 0), at(0, 2), at(-2, 0)];
}
function squareAt(v, px, py) {
  const wx = v.x + (px - v.r.x - v.r.w / 2) / v.k, wy = v.y + (py - v.r.y - v.r.h / 2) / v.k, d = v.d, det = d.cx * d.ry - d.cy * d.rx;
  // high ground is drawn further up, so try the squares in front first
  for (let h = 20; h >= 0; h -= 0.5) {
    const a = (wx - v.ox - 32) / 32, b = (wy + h * STEP - v.oy - 16) / 16;      // a = cx x + cy y, b = rx x + ry y (middle of the diamond)
    const x = Math.round((a * d.ry - d.cy * b) / det), y = Math.round((d.cx * b - a * d.rx) / det); if (x < 0 || y < 0 || x > 250 || y > 250) continue;
    const [sx, sy] = worldOf(v, x, y), q = (wx - sx) / 32, e = Math.abs(q), [t, r, b2, l] = lift(v, x, y), side = sy + 16 - (q < 0 ? l : r);
    if (e <= 1 && wy >= sy - t + (side - sy + t) * e && wy <= sy + 32 - b2 + (side - sy - 32 + b2) * e) return { x, y };
  }
  return null;
}

function buildingAt(v, px, py) {
  const s = squareAt(v, px, py), on = s && D.list.find((n) => s.x >= n.x && s.x < n.x + n.w && s.y >= n.y && s.y < n.y + n.h); if (on) return on;
  // a roof rises above the squares behind it: the nearest building in front, if it is tall enough to reach up here
  let best = null, front = -Infinity;
  for (const n of D.list) {
    const c = [[n.x, n.y], [n.x + n.w - 1, n.y], [n.x, n.y + n.h - 1], [n.x + n.w - 1, n.y + n.h - 1]].map(([x, y]) => worldOf(v, x, y)), up = D.u8[D.height + n.x * 251 + n.y] * STEP;
    const sx = (x) => v.r.x + v.r.w / 2 + (x - v.x) * v.k, sy = (y) => v.r.y + v.r.h / 2 + (y - v.y) * v.k, xs = c.map((q) => q[0]), ys = c.map((q) => q[1]);
    const l = sx(Math.min(...xs) - 32), r = sx(Math.max(...xs) + 32), t = sy(Math.min(...ys) - up), b = sy(Math.max(...ys) + 32 - up), rise = (n.lodging ? 13 : 6) * (n.w + n.h) * v.k;
    // the picture is a block over the diamond: full height in the middle, lower towards the sides
    const side = Math.abs(px - (l + r) / 2) / ((r - l) / 2); if (side > 0.9 || py > b || py < t + (b - t) / 2 * side - rise) continue;
    if (b > front) { front = b; best = n; }
  }
  return best;
}

// ---- the panel ----
let open = false, mode = 0, pointer = { x: -1, y: -1 }, picked = null, sent = '', next = 0;
api.onInput((e) => { if (e.type === 'mousemove') pointer = { x: e.x, y: e.y }; return false; });
const named = (n) => ({ name: names[n.kind] || '?', full: n.full, owner: n.owner, player: n.owner ? playerName(n.owner) : '', x: n.x, y: n.y, lodging: n.lodging, guests: n.guests, cap: n.cap });
function playerName(p) { const m = api.mem, ds = m.ds(), at = 2 + p * 0x100, n = Math.min(40, m.r8(ds, at)); let s = ''; for (let i = 1; i <= n; i++) s += String.fromCharCode(m.r8(ds, at + i)); return s; }
function tell() {
  if (!A || !look()) { if (sent !== 'none') { sent = 'none'; api.toUI({ none: true }); } return; }
  const v = view(); let over = null;
  if (v && !v.covers.some((o) => pointer.x >= o.x && pointer.x < o.x + o.w && pointer.y >= o.y && pointer.y < o.y + o.h_) && pointer.x >= v.r.x && pointer.y >= v.r.y && pointer.x < v.r.x + v.r.w && pointer.y < v.r.y + v.r.h) {
    over = buildingAt(v, pointer.x, pointer.y);
  }
  if (over) picked = { x: over.x, y: over.y };
  const n = picked && D.list.find((q) => q.x === picked.x && q.y === picked.y); if (!n) picked = null;
  // your emptiest buildings, with the main reason
  const worst = D.list.filter((q) => q.owner === 1 && q.cap && q.full < 70 && !CLOSED.has(q.kind) && !(columnOf(q.kind, q.cls) >= 6 && !q.lodging)).sort((a, b) => a.full - b.full || b.cap - a.cap).slice(0, 6)
    .map((q) => { const e = explain(q); return e && { ...named(q), why: reason(q, e) }; }).filter(Boolean);
  const ex = n ? explain(n) : null, msg = { building: n ? named(n) : null, ex, why: ex && reason(n, ex), worst, own: D.list.filter((q) => q.owner === 1).length, money, mode };
  msg.auto = { all: auto.all, here: !!n && auto.has(n) };
  const key = JSON.stringify(msg); if (key !== sent) { sent = key; api.toUI(msg); }
}
// ---- automatic rent ----
const auto = { all: false, on: new Set(), off: new Set(), has: (n) => (auto.all ? !auto.off.has(n.x * 251 + n.y) : auto.on.has(n.x * 251 + n.y)) };
const PART = 3;
// The best rent is right only as long as the others keep theirs, and they move, too: going all the way at once
// makes rents swing up and down. So it goes a part of the way, and only if that is worth it.
const setRent = (n, e, all) => { if (!e?.best || (!all && e.best.gain < 0.04 * n.rent * Math.max(1, e.expect))) return; const u8 = D.u8, a = n.a + 18, d = e.best.ask - n.rent, v = all || Math.abs(d) <= 8 ? e.best.ask : Math.max(4, Math.round((n.rent + d / PART) / 4) * 4); u8[a] = v & 255; u8[a + 1] = v >> 8; u8[a + 2] = u8[a + 3] = 0; };
// not all on the same day: what one building asks changes what is left for the others
let rentDay = -1, nextRent = 0;
api.onTick((now) => {
  if (!A || now < nextRent || !(auto.all || auto.on.size)) return; nextRent = now + 100;
  const m = api.mem, day = m.r16(m.ds(), A.day); if (day === rentDay || !look()) return;
  const days = rentDay < 0 || day < rentDay ? 1 : Math.min(28, day - rentDay); rentDay = day;
  for (const n of D.list) { const turn = (n.x * 7 + n.y * 3) % 28; if (!n.lodging || n.owner !== 1 || !n.cap || !auto.has(n)) continue; for (let i = 0; i < days; i++) if ((day - i) % 28 === turn) { setRent(n, explain(n)); break; } }
});
api.onSave(() => (auto.all || auto.on.size ? { all: auto.all, on: [...auto.on], off: [...auto.off] } : null), (d) => { auto.all = !!d?.all; auto.on = new Set(d?.on || []); auto.off = new Set(d?.off || []); rentDay = -1; sent = ''; });
// the factor that costs the most guests
function reason(n, e) {
  if (CLOSED.has(n.kind)) return 'closed';
  if (n.lodging && (!e.seats || (e.short && e.seats < e.asked * 0.8))) return 'arrivals';
  if (Math.min(e.expect, n.lodging ? e.expect : n.guests) >= n.cap * 0.9) return '';
  const low = (l) => l.sort((x, y) => x[1] - y[1])[0], l = low([...e.worth, ...e.demand, ['price', e.price]].filter((q) => q[0] !== 'economy'));
  let id = l[1] < -0.05 ? l[0] : '';
  // too expensive because something lowers what it is worth: that is the thing to change
  if (id === 'price' && e.worth.length) { const w = low([...e.worth]); if (w[1] < -0.2) id = w[0]; }
  if (id !== 'island') return id;
  const lacks = Object.entries(e.island).sort((a, b) => a[1] - b[1])[0]; return lacks && lacks[1] < -0.02 ? lacks[0] : id;
}
api.onCommand((cmd, arg) => {
  if (cmd === 1) { open = !!arg; sent = ''; next = 0; }
  if (cmd === 2) { mode = arg; layerAt = 0; api.redraw(); }
  if (cmd === 4 && D && picked) {
    const k = picked.x * 251 + picked.y, n = D.list.find((q) => q.x === picked.x && q.y === picked.y); const set = auto.all ? auto.off : auto.on; if (set.has(k)) set.delete(k); else set.add(k);
    if (n && look() && auto.has(n)) { const q = D.list.find((t) => t.x === picked.x && t.y === picked.y); if (q) setRent(q, explain(q), true); } sent = ''; next = 0;
  }
  if (cmd === 5) { auto.all = !!arg; auto.on.clear(); auto.off.clear(); rentDay = -1; sent = ''; next = 0; }
  if (cmd === 3 && D) { picked = { x: arg >> 8, y: arg & 255 }; pointer = { x: -1, y: -1 }; sent = ''; next = 0; api.shared.showSquare?.(picked.x, picked.y); }
});
// the key L must not work while a name is being typed
let keys = '', nextKeys = 0;
api.onTick((now) => {
  if (!A || now < nextKeys) return; nextKeys = now + 250; const u = api.win16.user, f = u.get(u.focus);
  const k = JSON.stringify({ map: u.tops.some((t) => t.cls.name === 'THauptschirm' && vis(t)), typing: !!f && /Edit|Memo|ComboBox/i.test(f.cls.name) });
  if (k !== keys) { keys = k; api.toUI({ keys: JSON.parse(k) }); }
});
api.onTick((now) => { if (now < next || !(open || mode)) return; next = now + 300; if (open) tell(); if (mode) api.redraw(); });

// ---- colours on the island ----
// 0 none, 1 how good a place is, 2 how full the buildings are
let layer = null, layerKey = '', layerAt = 0;
// red, yellow, blue: easy to tell from grass and sand, also for the colour-blind
const shade = (v) => { const t = clamp(v, 0, 1) * 2, m = (a, b, f) => Math.round(a + (b - a) * f), c = t < 1 ? [m(215, 255, t), m(30, 225, t), m(40, 60, t)] : [m(255, 30, t - 1), m(225, 90, t - 1), m(60, 235, t - 1)]; return (c[0] | (c[1] << 8) | (c[2] << 16)) >>> 0; };
const RAMP = Array.from({ length: 33 }, (_, i) => shade(i / 32));
function build(v) {
  if (!look()) return false;
  const { r } = v, k = v.k; if (!layer || layer.length !== r.w * r.h) layer = new Uint32Array(r.w * r.h); layer.fill(0);
    const val = new Int16Array(251 * 251).fill(-1);
  if (mode === 1) { for (let x = 0, i = 0; x < 251; x++) for (let y = 0; y < 251; y++, i++) if (cornerAt(x, y) + cornerAt(x - 1, y) + cornerAt(x, y - 1) + cornerAt(x - 1, y - 1) > 0) val[i] = Math.round(clamp((placeAt(x, y) - 50) / 205, 0, 1) * 32); }
  else for (const n of D.list) if (n.cap && !CLOSED.has(n.kind)) for (let x = n.x; x < n.x + n.w; x++) for (let y = n.y; y < n.y + n.h; y++) if (x < 251 && y < 251) val[x * 251 + y] = Math.round(clamp(n.full, 0, 100) / 100 * 32);
  const X0 = v.x - r.w / 2 / k, Y0 = v.y - r.h / 2 / k;
  for (let x = 0, i = 0; x < 251; x++) for (let y = 0; y < 251; y++, i++) {
    if (val[i] < 0) continue;
    const [wx, wy] = worldOf(v, x, y), sx = (wx - X0) * k, sy = (wy - Y0) * k;
    if (sx < -40 * k || sx > r.w + 40 * k || sy < -40 * k || sy > r.h + 200 * k) continue;
    const u = lift(v, x, y), t = sy - u[0] * k, rt = sy + (16 - u[1]) * k, b = sy + (32 - u[2]) * k, lf = sy + (16 - u[3]) * k;
    const c = (RAMP[val[i]] | 0xff000000) >>> 0, x0 = Math.ceil(sx - 32 * k - 0.5), x1 = Math.ceil(sx + 32 * k - 0.5);
    const coast = mode === 1 && !(u[0] && u[1] && u[2] && u[3]);      // the lower half of a beach's slope is under water
    for (let X = Math.max(0, x0); X < Math.min(r.w, x1); X++) {
      const q = (X + 0.5 - sx) / (32 * k), a = Math.abs(q), e = q < 0 ? lf : rt, top = t + (e - t) * a, end = b + (e - b) * a;
      let ya = Math.max(0, Math.ceil(top - 0.5)), yb = Math.min(r.h, Math.ceil(end - 0.5));
      const t0 = sy + 16 * a * k - top, b0 = sy + (32 - 16 * a) * k - end, half = STEP / 2 * k;      // how high the ground is at both ends
      if (coast) {
        if (t0 < half && b0 < half) continue;
        const cut = top + (end - top) * (half - t0) / (b0 - t0); if (t0 < half) ya = Math.max(ya, Math.ceil(cut)); else if (b0 < half) yb = Math.min(yb, Math.ceil(cut));
      }
      for (let Y = ya, o = ya * r.w + X; Y < yb; Y++, o += r.w) layer[o] = c;
    }
  }
  return true;
}
api.onDraw((P, WW, HH) => {
  if (!mode || !A) return;
  const v = view(); if (!v) return; const now = performance.now(), { r } = v;
  const key = [mode, r.w, r.h, v.f, v.k, Math.round(v.x * 4), Math.round(v.y * 4)].join();
  if (key !== layerKey || now - layerAt > 1000) { try { if (!build(v)) return; } catch (e) { api.log('colours: ' + e.message); mode = 0; return; } layerKey = key; layerAt = now; }
  const x0 = Math.max(0, r.x), x1 = Math.min(WW, r.x + r.w);
  for (let y = Math.max(0, r.y); y < Math.min(HH, r.y + r.h); y++) {
    let parts = [[x0, x1]];
    for (const o of v.covers) if (y >= o.y && y < o.y + o.h_) parts = parts.flatMap(([c, d]) => [[c, Math.min(d, o.x)], [Math.max(c, o.x + o.w), d]].filter((p) => p[1] > p[0]));
    for (const [a, b] of parts) for (let x = a, o = y * WW + a, i = (y - r.y) * r.w + a - r.x; x < b; x++, o++, i++) {
      const c = layer[i]; if (!c) continue; const p = P[o];
      P[o] = ((((p & 0xff00ff) * 8 + (c & 0xff00ff) * 8 >>> 4) & 0xff00ff) | ((((p >>> 8 & 0xff) * 8 + (c >>> 8 & 0xff) * 8) >>> 4) << 8) | 0xff000000) >>> 0;
    }
  }
});
