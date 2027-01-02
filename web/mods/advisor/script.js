// Island advisor: why is this building full or empty?
//
// Once a month the game works out how many guests each building gets. This script does the same sums for the
// building under the mouse pointer and tells the page (ui.js) what each factor does. It also colours the island by
// how good a place is, or by how full the buildings are. It only reads, except for "automatic rent": for the
// buildings where the player switches it on, it sets the best rent once a month.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), latin = (b) => new TextDecoder('windows-1252').decode(b);
// the sums themselves are in the hidden mod "island-model", which other mods use, too
let I = null, A = null, D = null, names = [], money = null, CLOSED = new Set(), tables = null;
api.onLoad((ctx) => {
  try {
    I = api.shared.island; if (!I || !I.ready) throw new Error('no island model');
    tables = corners(latin(ctx.readFile('D:\\DATA\\DARSTELL.DAT'))); ({ A, names, money, CLOSED } = I); api.log('ready');
  } catch (e) { api.log('not available: ' + e.message); A = null; }
});
const look = () => { const ok = I.look(); D = I.D; return ok; }, explain = (n) => I.explain(n), placeAt = (x, y) => I.placeAt(x, y), columnOf = (k, c) => I.columnOf(k, c);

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
