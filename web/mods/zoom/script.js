// Zoom: the island view (the picture part of the main window) is shown bigger or smaller.
//
// Zooming in: the game draws as always; when the frame is put together, the map's own pixels are
// scaled up around the centre (only where no other window covers the view).
//
// Zooming out: the game only ever draws the part of the island in its view. The rest comes from a
// picture of the island this mod keeps: it points the game's view somewhere else for a moment, has
// the game's own drawing routine paint a strip of it, copies the strip, and puts everything back. So
// the picture is exactly what the game would show there. It is kept in pieces, each in several sizes,
// and a piece is painted again when something on it changes. The part in the game's view is laid over
// it live, with its people and cars.
//
// Mouse positions over the view are mapped back, so the game sees the point under the cursor. Zoomed
// out, that point may be outside the game's view: then the view is moved there first.
const LEVELS = [0, 0.125, 0.25, 0.5, 1, 1.5, 2, 3];   // 0 = the whole island
const MODE_POINTER = 0x16;
let z = api.settings.start === 'island' ? 0 : Math.max(1, +api.settings.start || 1);   // the level
const vis = (t) => (t.style & 0x10000000) && t.w > 0 && t.h_ > 0;
function view() {
  const tops = api.win16.user.tops;
  const i = tops.findIndex((t) => t.cls.name === 'THauptschirm' && vis(t)); if (i < 0) return null;
  const t = tops[i]; if (!t.surface) return null;
  // the map picture: below the title/info/tool bars (59 px), left of the scrollbar, above the bottom bar
  const r = { x: t.x, y: t.y + 59, w: t.w - 16, h: t.h_ - 75 };
  if (r.w < 64 || r.h < 64) return null;
  const covers = tops.slice(0, i).filter((o) => vis(o) && o.cls.name !== 'THintWindow' && o.x < r.x + r.w && o.x + o.w > r.x && o.y < r.y + r.h && o.y + o.h_ > r.y);
  return { t, r, covers };
}
const covered = (v, x, y) => v.covers.some((o) => x >= o.x && x < o.x + o.w && y >= o.y && y < o.y + o.h_);

// ---- the game's drawing routine and what it reads ----
let A = null;
const word = (b, i) => b[i] | (b[i + 1] << 8);
api.onLoad((ctx) => {
  const one = (name, pat) => { const r = ctx.find(pat); if (r.length !== 1) throw new Error(`${name}: ${r.length} matches`); return r[0]; };
  const rd = (f, n) => ctx.read(f.seg, f.off, n);
  const code = (f) => ({ sel: ctx.segment(f.seg).sel, off: f.off });
  try {
    const org = word(rd(one('origin', '26 8b 05 03 06 ?? ?? 03 c3 89 46 ee'), 7), 5);
    const main = one('recentre', '8b 46 0c 2d 0a 00 a3 ?? ?? 8b 46 0a a3 ?? ?? c4 7e 06');
    const form = ctx.find('c4 3e ?? ?? 26 c4 bd 84 01 06 57 9a').map((f) => word(rd(f, 4), 2));
    const canvas = one('canvas', 'a3 ?? ?? 83 7e 04 00 7d 0d');
    const mode = one('tool', '3d 10 00 75 07 9a ?? ?? ?? ?? eb 14 3d 16 00');
    const overlays = [0x58, 0x59];
    A = {
      org, parity: org + 4, facing: 0x7c, flood: 0x86, overlays,
      // the island, 251 x 251 squares in one byte each: height, ground, building, slope, picture, owner, occupancy
      maps: [0, 4, 8, 12, 16].map((d) => org - 0x30 + d), marks: [20, 24].map((d) => org - 0x30 + d),
      draw: code(one('columns', '55 89 e5 83 7e 06 00 7c ?? 83 7e 08')), canvas: word(rd(canvas, 3), 1),
      recentre: { sel: ctx.segment(main.seg).sel, off: main.off - 0x0e }, mode: word(ctx.read(mode.seg, mode.off - 3, 3), 1),
      form: mostCommon(form),
    };
    A.tables = tables(ctx.readFile('D:\\DATA\\DARSTELL.DAT'));
  } catch (e) { api.log('zooming out is not available: ' + e.message); A = null; }
});
const mostCommon = (l) => { const n = new Map(); for (const v of l) n.set(v, (n.get(v) || 0) + 1); return [...n].sort((a, b) => b[1] - a[1])[0][0]; };
// DATA\DARSTELL.DAT: which square the top left corner of the view shows, per view direction
function tables(raw) {
  const lines = String.fromCharCode(...raw).split(/\r?\n/); const out = {}; let cur = null;
  for (const l of lines) {
    const m = l.match(/Ansicht(Spalten|Zeilen)([xy])Korrektur/i);
    if (m) { cur = out[m[1][0].toLowerCase() + m[2].toLowerCase()] = []; continue; }
    if (/:\s*array/i.test(l)) { cur = null; continue; }
    const v = l.trim().split(/\s+/).map(Number); if (cur && v.length >= 4 && !v.some(isNaN)) cur.push(v);
  }
  for (const k of ['sx', 'sy', 'zx', 'zy']) if (!out[k] || out[k].length !== 8) throw new Error('unexpected DARSTELL.DAT');
  return out;
}
const M = () => api.mem;
const DS = () => api.mem.ds();
const s16 = (v) => (v << 16) >> 16;
const origin = () => { const d = DS(); return { x: s16(M().r16(d, A.org)), y: s16(M().r16(d, A.org + 2)), p: M().r16(d, A.parity) & 1 }; };
const setOrigin = (o) => { const d = DS(); M().w16(d, A.org, o.x & 0xffff); M().w16(d, A.org + 2, o.y & 0xffff); M().w16(d, A.parity, o.p); };
const facing = () => M().r8(DS(), A.facing) & 3;

// "World" pixels: the island as one big picture in the current view direction. A square is 64 x 32
// pixels; one step along the map moves it by half of that each way.
// For each direction: the map's x and y per column, and per half-row, and what the parity flag moves.
const DIR = [
  { cx: 1, cy: -1, rx: 1, ry: 1, px: -1, py: 0 }, { cx: 1, cy: 1, rx: -1, ry: 1, px: 0, py: 1 },
  { cx: -1, cy: 1, rx: -1, ry: -1, px: 1, py: 0 }, { cx: -1, cy: -1, rx: 1, ry: -1, px: 0, py: -1 }];
// the world position of the view's top left corner
function corner(o, f) { const d = DIR[f]; return { x: 32 * (d.cx * o.x + d.cy * o.y + d.px * o.p), y: 16 * (d.rx * o.x + d.ry * o.y + d.py * o.p) }; }
// the view origin that puts world position (32 m, 16 n) into the corner
function originAt(m, n, f) {
  const d = DIR[f], p = (m + n) & 1, c = m - d.px * p, r = n - d.py * p;   // c = cx X + cy Y, r = rx X + ry Y
  const det = d.cx * d.ry - d.cy * d.rx;
  return { x: (c * d.ry - d.cy * r) / det, y: (d.cx * r - c * d.rx) / det, p };
}
// the whole island in world pixels (with some sea and sky around it)
function bounds(f) {
  const d = DIR[f], T = A.tables, p = 0, k = f * 2 + 1 - 1;
  // square shown by the first column and half-row for origin 0: its place tells the picture's offset
  const sx = T.sx[k][0] + T.zx[k][0], sy = T.sy[k][0] + T.zy[k][0];
  const ox = -32 - 32 * (d.cx * sx + d.cy * sy), oy = -16 - 16 * (d.rx * sx + d.ry * sy);
  const cs = [0, 250].flatMap((x) => [0, 250].map((y) => [32 * (d.cx * x + d.cy * y) + ox, 16 * (d.rx * x + d.ry * y) + oy]));
  const xs = cs.map((c) => c[0]), ys = cs.map((c) => c[1]);
  return { x0: Math.min(...xs), y0: Math.min(...ys) - 64, x1: Math.max(...xs) + 64, y1: Math.max(...ys) + 32, ox, oy };
}

// ---- the island picture, in pieces of 256 x 128 world pixels, kept at 1/2, 1/4, 1/8 and 1/16 ----
const CW = 256, CH = 128, COLS = CW / 32, SIZES = [2, 4, 8, 16];
const KEEP_HALF = 1600;                       // pieces kept at 1/2 (32 KB each)
let pieces = new Map(), dirty = new Set(), era = '', stamp = 0;
const keyOf = (cx, cy) => cx * 4096 + cy + 2048;
let pal = new Uint32Array(256), palKey = '';
function palette() {
  const p = api.win16.gdi.sysPal; const key = p.join(','); if (key === palKey) return;
  palKey = key; for (let i = 0; i < 256; i++) pal[i] = (p[i * 4] | (p[i * 4 + 1] << 8) | (p[i * 4 + 2] << 16) | 0xff000000) >>> 0;
}
function shrink(src, w, h) {       // half the size, averaged
  const W = w >> 1, H = h >> 1, out = new Uint32Array(W * H);
  for (let y = 0, o = 0; y < H; y++) for (let x = 0, i = y * 2 * w; x < W; x++, i += 2, o++) {
    const a = src[i], b = src[i + 1], c = src[i + w], d = src[i + w + 1];
    out[o] = (((((a & 0xff00ff) + (b & 0xff00ff) + (c & 0xff00ff) + (d & 0xff00ff) + 0x20002) >>> 2) & 0xff00ff)
      | ((((a >>> 8 & 0xff) + (b >>> 8 & 0xff) + (c >>> 8 & 0xff) + (d >>> 8 & 0xff) + 2) >>> 2) << 8) | 0xff000000) >>> 0;
  }
  return out;
}
const full = new Uint32Array(CW * CH);
function store(cx, cy, data, sw, top) {
  for (let y = 0, o = 0; y < CH; y++) for (let x = 0, i = (top + y) * sw; x < CW; x++) full[o++] = pal[data[i++]];
  const a = shrink(full, CW, CH), b = shrink(a, CW / 2, CH / 2), c = shrink(b, CW / 4, CH / 4), d = shrink(c, CW / 8, CH / 8);
  const k = keyOf(cx, cy); pieces.delete(k); pieces.set(k, { cx, cy, 2: a, 4: b, 8: c, 16: d }); dirty.delete(k); stamp++;
}
// paint the pieces of one column of pieces from row cy down, as many as fit the game's picture
let paintMs = 8;
function paint(cx, cy, want) {
  const d = DS(), f = facing(), o0 = origin();
  const canvas = () => api.win16.gdi.dcs.get(M().r16(d, A.canvas));
  const o = originAt(cx * COLS, cy * (CH / 16), f);
  const t0 = performance.now(), flag = M().r8(d, 0x56);
  // the strip of the game's picture that is about to be painted over
  const s0 = mapSurface; const keep = s0 ? copy(s0, CW) : null;
  setOrigin(o);
  try { api.call(A.draw.sel, A.draw.off, [[0, 2], [COLS - 1, 2]]); } finally { setOrigin(o0); M().w8(d, 0x56, flag); }
  const dc = canvas(); const s = dc && dc.surface;
  if (!s || s.mono) { api.log('no picture to copy'); A = null; return; }
  const rows = Math.floor(Math.min(s.h, viewH()) / CH);
  if (s === s0) { for (let i = 0; i < rows; i++) if (!want || want(cx, cy + i)) store(cx, cy + i, s.data, s.w, i * CH); paste(s, keep, CW); }
  else { mapSurface = s; repaint(); }          // first time (or a new picture): remember it and have the game paint it again
  paintMs = paintMs * 0.8 + (performance.now() - t0) * 0.2;
}
// open sea looks the same everywhere: a piece with nothing but water around is a copy of the first one.
// Squares further down count too, as high land or a tall building there would reach up into the piece.
let sea = null;
function isSea(cx, cy) {
  const D = DIR[facing()], g = grids(A.maps), u8 = M().u8, water = u8[g[1]];      // square 0,0 is always sea
  const det = 1 / (D.cx * D.ry - D.cy * D.rx);
  for (let n = cy * (CH / 16) - 3; n <= (cy + 1) * (CH / 16) + 19; n++) for (let m = cx * COLS - 2; m <= (cx + 1) * COLS + 1; m++) {
    const c = m - area.ox / 32, r = n - area.oy / 16; if ((c + r) & 1) continue;
    const x = (c * D.ry - D.cy * r) * det, y = (D.cx * r - c * D.rx) * det;
    if (x < 0 || y < 0 || x > 250 || y > 250) continue;      // beyond the map there is only sea
    const i = x * 251 + y; if (u8[g[0] + i] || u8[g[1] + i] !== water || u8[g[2] + i] !== 255) return false;
  }
  return true;
}
let mapSurface = null, lastViewH = 405;
const viewH = () => lastViewH;
const copy = (s, w) => { const o = new Uint8Array(w * s.h); for (let y = 0; y < s.h; y++) o.set(s.data.subarray(y * s.w, y * s.w + w), y * w); return o; };
const paste = (s, k, w) => { for (let y = 0; y < s.h; y++) s.data.set(k.subarray(y * w, y * w + w), y * s.w); };
function repaint() { const C = Math.ceil(mapSurface.w / 32); api.call(A.draw.sel, A.draw.off, [[0, 2], [C - 1, 2]]); }

// ---- what changed on the island ----
let snap = null, nextLook = 0;
function grids(list) { const d = DS(); return list.map((a) => { const off = M().r16(d, a), sel = M().r16(d, a + 2); return sel ? M().lin(sel, off) : -1; }); }
function lookForChanges(now) {
  if (now < nextLook) return; nextLook = now + 700;
  const d = DS(), marks = A.overlays.map((a) => M().r8(d, a) ? 1 : 0).join('');
  const e = [facing(), marks, M().r8(d, A.flood), palKey.length, palHash()].join();
  const g = grids(marks === '00' ? A.maps : A.maps.concat(A.marks)); if (g.includes(-1)) return;
  const u8 = M().u8, N = 251 * 251;
  if (e !== era || !snap || snap.length !== g.length) { era = e; pieces = new Map(); dirty = new Set(); sea = null; snap = g.map((a) => u8.slice(a, a + N)); area = bounds(facing()); findLand(); stamp++; return; }
  const f = facing(), D = DIR[f]; let n = 0;
  for (let k = 0; k < g.length; k++) {
    const a = g[k], s = snap[k];
    for (let i = 0; i < N; i++) if (u8[a + i] !== s[i]) {
      s[i] = u8[a + i];
      if (++n > 6000) { dirty = new Set(pieces.keys()); continue; }
      const x = (i / 251) | 0, y = i - x * 251;
      const wx = 32 * (D.cx * x + D.cy * y) + area.ox, wy = 16 * (D.rx * x + D.ry * y) + area.oy;
      // a square's picture reaches up by its height (9 per step) and its building, and its slopes touch the neighbours
      for (let cy = Math.floor((wy - 300) / CH); cy <= Math.floor((wy + 64) / CH); cy++) for (let cx = Math.floor((wx - 64) / CW); cx <= Math.floor((wx + 127) / CW); cx++) { const key = keyOf(cx, cy); if (pieces.has(key)) dirty.add(key); }
    }
  }
}
const palHash = () => { let h = 0; for (let i = 0; i < 256; i++) h = (Math.imul(h, 31) + pal[i]) | 0; return h; };

// ---- the camera while zoomed out ----
let cam = null, area = null, live = null;     // live: the game's view in world pixels
let land = null;                              // where there is land, with a margin: what "the whole island" shows
function findLand() {
  const D = DIR[facing()], g = grids(A.maps), u8 = M().u8; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let x = 0, i = 0; x < 251; x++) for (let y = 0; y < 251; y++, i++) if (u8[g[0] + i]) {
    const wx = 32 * (D.cx * x + D.cy * y) + area.ox, wy = 16 * (D.rx * x + D.ry * y) + area.oy;
    if (wx < x0) x0 = wx; if (wx > x1) x1 = wx; if (wy < y0) y0 = wy; if (wy > y1) y1 = wy;
  }
  land = x1 < x0 ? area : { x0: Math.max(area.x0, x0 - 200), y0: Math.max(area.y0, y0 - 300), x1: Math.min(area.x1, x1 + 264), y1: Math.min(area.y1, y1 + 160) };
}
const fit = (r) => Math.min(1, r.w / (land.x1 - land.x0), r.h / (land.y1 - land.y0));
const scale = (r) => (z === 0 ? fit(r) : Math.max(z, fit(r)));
function clampCam(r) {
  const k = scale(r), hw = r.w / 2 / k, hh = r.h / 2 / k;
  const mid = (a, b) => (a + b) / 2;
  if (z === 0) { cam.x = mid(land.x0, land.x1); cam.y = mid(land.y0, land.y1); return; }
  cam.x = hw * 2 >= area.x1 - area.x0 ? mid(area.x0, area.x1) : Math.min(area.x1 - hw, Math.max(area.x0 + hw, cam.x));
  cam.y = hh * 2 >= area.y1 - area.y0 ? mid(area.y0, area.y1) : Math.min(area.y1 - hh, Math.max(area.y0 + hh, cam.y));
}
let lastO = '';
function follow(v) {       // where the game's view is; when the game moved it by itself (overview map, news), go there
  const o = origin(), f = facing(), c = corner(o, f);
  live = { x: c.x, y: c.y, w: v.r.w, h: v.r.h };
  const k = `${o.x},${o.y},${o.p},${f}`;
  if (k !== lastO || !cam) { lastO = k; cam = { x: c.x + v.r.w / 2, y: c.y + v.r.h / 2 }; stamp++; }
}
const out = () => z < 1 && !!A;

// what the picture on screen still lacks, from the middle outwards (missing pieces before changed ones)
function wanted(v) {
  const k = scale(v.r), x0 = cam.x - v.r.w / 2 / k, y0 = cam.y - v.r.h / 2 / k;
  const a = Math.floor(Math.max(x0, area.x0 - 32) / CW), b = Math.floor(Math.min(x0 + v.r.w / k, area.x1 + 32) / CW);
  const c = Math.floor(Math.max(y0, area.y0 - 32) / CH), d = Math.floor(Math.min(y0 + v.r.h / k, area.y1 + 32) / CH);
  const mx = cam.x / CW - 0.5, my = cam.y / CH - 0.5, L = sizeFor(k), list = [];
  for (let cx = a; cx <= b; cx++) for (let cy = c; cy <= d; cy++) if (lacks(cx, cy, L))
    list.push([cx, cy, Math.abs(cx - mx) * CW + Math.abs(cy - my) * CH * 2 + (pieces.has(keyOf(cx, cy)) ? 1e6 : 0)]);
  return list.sort((p, q) => p[2] - q[2]);
}
const lacks = (cx, cy, L) => { const k = keyOf(cx, cy), p = pieces.get(k); return !p || !p[L] || dirty.has(k); };
const sizeFor = (k) => { let L = 2; while (L < 16 && 1 / (L * 2) >= k - 1e-9) L *= 2; return L; };
function safe() { const u = api.win16.user; return !u.capture && !api.win16.gdi.skipDraw; }
let working = false, pendingWork = false, lastWork = 0;
// While the view is not zoomed out, the picture of the island is made ready and kept up to date a little at a time
// (a strip, then a pause of several times as long), so that it is all there when you zoom out.
let filled = false, lastInput = 0, todo = [], nextBack = 0, nextList = 0;
function background() {
  const now = performance.now(); if (now < nextBack) return;
  nextBack = now + 60; const v = view(); if (!v) return; working = true;
  try {
    palette(); lastViewH = Math.min(v.r.h, v.t.h_ - 75);
    if (now >= nextList) {
      nextList = now + 2000; const before = pieces; lookForChanges(now); if (!area) return; if (pieces !== before) todo = [];
      if (!todo.length) { const z0 = z, c0 = cam; z = 0; cam = {}; clampCam(v.r); todo = wanted(v).reverse(); z = z0; cam = c0; }
    }
    const rows = Math.max(1, Math.floor(lastViewH / CH)), need = (x, y) => !pieces.has(keyOf(x, y)) || dirty.has(keyOf(x, y));
    let painted = false;
    while (A && todo.length && performance.now() - now < (painted ? 8 : 4)) {
      const [cx, cy] = todo.pop(); if (need(cx, cy) && piece(cx, cy, rows, need)) painted = true;
    }
    // about half of the time while the mouse and keys rest, a quarter while you do something
    if (painted) { const t = performance.now(); nextBack = t + (t - now) * (t - lastInput > 400 ? 1 : 3); }
    if (!todo.length) { nextBack = nextList; if (!filled) { filled = true; api.log(`the picture of the whole island is ready (${pieces.size} pieces, ${paintMs.toFixed(1)} ms each)`); } }
  } catch (e) { api.log('zoom: ' + (e && e.message)); A = null; } finally { working = false; }
}
// paint one piece, with those above it that are missing too (one strip covers several); false: only sea, nothing to paint
function piece(cx, cy, rows, need) {
  if (isSea(cx, cy)) {
    if (!sea) { paint(cx, cy); sea = pieces.get(keyOf(cx, cy)) || null; if (sea) seaColour = average(sea[16]); return true; }
    pieces.delete(keyOf(cx, cy)); pieces.set(keyOf(cx, cy), { ...sea, cx, cy }); dirty.delete(keyOf(cx, cy)); stamp++; return false;
  }
  let top = cy; while (cy - top < rows - 1 && (top - 1) * CH > area.y0 - CH && need(cx, top - 1) && !isSea(cx, top - 1)) top--;
  paint(cx, top); return true;
}
function work() {
  if (!A || working || !safe()) return;
  if (!out()) { background(); return; }
  const v = view(); if (!v) return; working = true;
  try {
    palette(); lastViewH = Math.min(v.r.h, v.t.h_ - 75); lookForChanges(performance.now());
    if (!area) return;
    follow(v); clampCam(v.r);
    // at most about half of the time goes into painting
    const t0 = performance.now(); if (t0 - lastWork < paintMs) { pendingWork = true; return; }
    pendingWork = false;
    const L = sizeFor(scale(v.r)), rows = Math.max(1, Math.floor(lastViewH / CH)), list = wanted(v);
    for (const [cx, cy] of list) {
      if (!A || performance.now() - t0 > 12) { pendingWork = true; break; }
      if (!lacks(cx, cy, L)) continue;                     // painted along with another one
      piece(cx, cy, rows, (x, y) => lacks(x, y, L));
    }
    if (pieces.size > KEEP_HALF) { let n = pieces.size - KEEP_HALF; for (const p of pieces.values()) { if (n-- <= 0) break; p[2] = null; } }
    lastWork = performance.now();
  } catch (e) { api.log('zoom: ' + (e && e.message)); A = null; z = 1; } finally { working = false; }
}
for (const name of ['USER.GetMessage', 'USER.PeekMessage']) api.wrapApi(name, (args, orig) => { work(); return orig(args); });

// ---- the picture on screen ----
let frame = null, frameKey = '', frameStamp = -1, frameAt = 0;
function compose(r) {       // the kept pieces, scaled to the view
  const k = scale(r), L = sizeFor(k), key = [r.w, r.h, cam.x, cam.y, k].join(), now = performance.now();
  // new pieces alone are shown a few times a second while the picture fills in
  if (frame && key === frameKey && (stamp === frameStamp || now - frameAt < 200)) return frame;
  frameStamp = stamp; frameAt = now;
  if (!frame || frame.length !== r.w * r.h) frame = new Uint32Array(r.w * r.h);
  frameKey = key; frame.fill(seaColour);
  const pw = CW / L, ph = CH / L, step = 1 / (k * L), x0 = (cam.x - r.w / 2 / k) / L, y0 = (cam.y - r.h / 2 / k) / L;
  const exact = Math.abs(step - 1) < 1e-6;
  for (const p of pieces.values()) {
    const src = p[L] || p[4]; const S = p[L] ? 1 : 4 / L, w = pw / S, h = ph / S;
    const X0 = Math.max(0, Math.ceil((p.cx * pw - x0) / step - 0.5)), X1 = Math.min(r.w, Math.ceil((p.cx * pw + pw - x0) / step - 0.5)); if (X1 <= X0) continue;
    const Y0 = Math.max(0, Math.ceil((p.cy * ph - y0) / step - 0.5)), Y1 = Math.min(r.h, Math.ceil((p.cy * ph + ph - y0) / step - 0.5)); if (Y1 <= Y0) continue;
    for (let Y = Y0; Y < Y1; Y++) {
      const fy = ((y0 + (Y + 0.5) * step) - p.cy * ph) / S, iy = Math.min(h - 1, Math.max(0, fy | 0)); let o = Y * r.w + X0;
      if (exact && S === 1) { for (let X = X0, i = iy * w + Math.max(0, Math.floor((x0 + (X0 + 0.5) * step) - p.cx * pw)); X < X1; X++) frame[o++] = src[i++]; continue; }
      const jy = Math.min(h - 1, Math.max(0, Math.round(fy - 1 + 0.5))), ky = Math.min(h - 1, jy + 1);
      for (let X = X0; X < X1; X++) {
        const fx = ((x0 + (X + 0.5) * step) - p.cx * pw) / S, jx = Math.min(w - 1, Math.max(0, Math.round(fx - 0.5))), kx = Math.min(w - 1, jx + 1);
        frame[o++] = mix4(src[jy * w + jx], src[jy * w + kx], src[ky * w + jx], src[ky * w + kx]);
      }
    }
  }
  return frame;
}
let seaColour = 0xffe0903c;
const average = (p) => { let r = 0, g = 0, b = 0; for (const c of p) { r += c & 255; g += c >> 8 & 255; b += c >> 16 & 255; } const n = p.length; return ((255 << 24) | (Math.round(b / n) << 16) | (Math.round(g / n) << 8) | Math.round(r / n)) >>> 0; };
const mix4 = (a, b, c, d) => (((((a & 0xff00ff) + (b & 0xff00ff) + (c & 0xff00ff) + (d & 0xff00ff)) >>> 2) & 0xff00ff) | ((((a >>> 8 & 0xff) + (b >>> 8 & 0xff) + (c >>> 8 & 0xff) + (d >>> 8 & 0xff)) >>> 2) << 8) | 0xff000000) >>> 0;

api.onDraw((P, W, H) => {
  if (z === 1 || (z < 1 && !A)) return;
  const v = view(); if (!v) return;
  palette();
  const { t, r } = v, s = t.surface;
  const x0 = Math.max(0, r.x), x1 = Math.min(W, r.x + r.w), y0 = Math.max(0, r.y), y1 = Math.min(H, r.y + r.h);
  const spansOf = (y) => v.covers.filter((o) => y >= o.y && y < o.y + o.h_).map((o) => [o.x, o.x + o.w]);
  if (z < 1) {
    if (!area || !cam) return;
    const k = scale(r), pic = compose(r);
    // the live part: the game's view inside the picture, with the people and cars (too small to see further out)
    const lx = (live.x - cam.x) * k + r.w / 2, ly = (live.y - cam.y) * k + r.h / 2, q = 0.25 / k, sox = r.x - t.x, soy = r.y - t.y;
    const on = k > 0.2, LX0 = Math.max(x0, Math.ceil(lx) + r.x), LX1 = Math.min(x1, Math.floor(lx + live.w * k) + r.x), LY0 = Math.ceil(ly) + r.y, LY1 = Math.floor(ly + live.h * k) + r.y;
    const xa = new Int32Array(Math.max(0, LX1 - LX0)), xb = new Int32Array(xa.length), D = s.data;
    for (let i = 0; i < xa.length; i++) { const sx = (LX0 + i - r.x + 0.5 - lx) / k; xa[i] = Math.min(r.w - 1, Math.max(0, (sx - q) | 0)) + sox; xb[i] = Math.min(r.w - 1, (sx + q) | 0) + sox; }
    for (let y = y0; y < y1; y++) {
      const spans = spansOf(y), row = (y - r.y) * r.w - r.x;
      // the parts of this row no other window covers
      let parts = [[x0, x1]]; for (const [a, b] of spans) parts = parts.flatMap(([c, d]) => [[c, Math.min(d, a)], [Math.max(c, b), d]].filter((p) => p[1] > p[0]));
      for (const [a, b] of parts) {
        P.set(pic.subarray(row + a, row + b), y * W + a);
        if (!on || y < LY0 || y >= LY1) continue;
        if (k < 0.4) {             // further out: average 4 x 4 pixels
          const sy4 = Math.round((y - r.y - ly) / k);
          for (let x = Math.max(a, LX0), e = Math.min(b, LX1); x < e; x++) {
            const sx4 = Math.round((x - r.x - lx) / k) + sox; let rb = 0, gg = 0;
            for (let j = 0; j < 4; j++) { let i = (Math.min(r.h - 1, sy4 + j) + soy) * s.w + sx4; for (let m = 0; m < 4; m++) { const c = pal[D[i++]]; rb += c & 0xff00ff; gg += c >>> 8 & 0xff; } }
            P[y * W + x] = ((rb >>> 4 & 0xff00ff) | ((gg >>> 4) << 8) | 0xff000000) >>> 0;
          }
          continue;
        }
        const sy = (y - r.y + 0.5 - ly) / k, A0 = (Math.min(r.h - 1, Math.max(0, (sy - q) | 0)) + soy) * s.w, B0 = (Math.min(r.h - 1, (sy + q) | 0) + soy) * s.w;
        for (let x = Math.max(a, LX0), e = Math.min(b, LX1); x < e; x++) { const i = x - LX0; P[y * W + x] = mix4(pal[D[A0 + xa[i]]], pal[D[A0 + xb[i]]], pal[D[B0 + xa[i]]], pal[D[B0 + xb[i]]]); }
      }
    }
    return;
  }
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
  // source column for every screen column (window-relative)
  const sxs = new Int32Array(x1 - x0);
  for (let x = x0; x < x1; x++) sxs[x - x0] = Math.min(s.w - 1, Math.max(0, Math.floor(cx + (x + 0.5 - cx) / z) - t.x));
  for (let y = y0; y < y1; y++) {
    const sy = Math.min(s.h - 1, Math.max(0, Math.floor(cy + (y + 0.5 - cy) / z) - t.y)) * s.w;
    const spans = spansOf(y);
    let o = y * W + x0;
    for (let x = x0; x < x1; x++, o++) {
      if (spans.length && spans.some((sp) => x >= sp[0] && x < sp[1])) continue;
      P[o] = pal[s.data[sy + sxs[x - x0]]];
    }
  }
});

// ---- mouse and keys ----
// move the game's view so that a world position is in its middle (the overview map's frame follows)
let moved = 0;
let pointer = { x: -1, y: -1 };
function bring(wx, wy, v) {
  const f = facing(); let m = Math.round((wx - v.r.w / 2) / 32), n = Math.round((wy - v.r.h / 2) / 16);
  const p = origin().p; if (((m + n) & 1) !== p) m++;         // the game keeps its parity when it recentres
  const o = originAt(m, n, f), d = DS(), form = M().r16(d, A.form) | (M().r16(d, A.form + 2) << 16);
  api.call(A.recentre.sel, A.recentre.off, [[(o.x + 10) & 0xffff, 2], [o.y & 0xffff, 2], [form >>> 0, 4]]);
  const c = cam; lastO = ''; follow(v); cam = c; moved = performance.now();   // the camera stays where it is
}
api.onInput((e) => {
  lastInput = performance.now();
  if (e.type !== 'mousemove' && e.type !== 'mousedown' && e.type !== 'mouseup') return false;
  pointer = { x: e.x, y: e.y };
  if (z === 1 || (z < 1 && (!A || !cam || !area))) return false;
  const v = view(); if (!v) return false;
  const { r } = v;
  if (e.x < r.x || e.y < r.y || e.x >= r.x + r.w || e.y >= r.y + r.h || covered(v, e.x, e.y)) return false;
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
  if (z > 1) { e.x = Math.round(cx + (e.x - cx) / z); e.y = Math.round(cy + (e.y - cy) / z); return false; }
  const k = scale(r), wx = cam.x + (e.x - cx) / k, wy = cam.y + (e.y - cy) / k;
  const inside = (m) => wx >= live.x + m && wy >= live.y + m && wx < live.x + live.w - m && wy < live.y + live.h - m;
  const tool = (M().r16(DS(), A.mode) & 0xff) !== MODE_POINTER;
  if (!inside(tool ? 48 : 0) && safe() && (e.type === 'mousedown' || (tool && performance.now() - moved > 60))) bring(wx, wy, v);
  // (a little inside the edge: the picture's first row still belongs to the tool bar, which would show its hints)
  e.x = Math.round(Math.min(r.w - 9, Math.max(8, wx - live.x)) + r.x); e.y = Math.round(Math.min(r.h - 9, Math.max(8, wy - live.y)) + r.y);
  return false;
});
// scrolling while zoomed out moves the camera (the scroll keys, and "Quality of life" through api.shared)
const ARROWS = { 0x25: [-1, 0], 0x26: [0, -1], 0x27: [1, 0], 0x28: [0, 1] };
function scrollBy(vk, n) {
  const a = ARROWS[vk]; if (!a || !out() || !cam || !area) return false;
  const v = view(); if (!v) return false;
  const k = scale(v.r); cam = { x: cam.x + a[0] * 64 * n / k, y: cam.y + a[1] * 32 * n / k }; clampCam(v.r); stamp++; api.redraw(); return true;
}
api.shared.scrollIsland = scrollBy;
// for mods that draw on the island: its size on screen and, zoomed out, the world position in the middle
api.shared.islandCamera = (r) => (z >= 1 || !A ? { k: z >= 1 ? z : 1 } : area && cam ? { k: scale(r), x: cam.x, y: cam.y } : null);
// bring a square of the map into the middle
api.shared.showSquare = (x, y) => {
  const v = view(); if (!v || !A || !safe()) return; const f = facing(), d = DIR[f], b = bounds(f);
  const wx = 32 * (d.cx * x + d.cy * y) + b.ox + 32, wy = 16 * (d.rx * x + d.ry * y) + b.oy - M().u8[grids([A.maps[0]])[0] + x * 251 + y] * 9;
  bring(wx, wy, v); if (z < 1) { cam = { x: wx, y: wy }; clampCam(v.r); } stamp++; api.redraw();
};
api.onInput((e) => {
  if (e.type !== 'keydown' || !out()) return false;
  const u = api.win16.user; let f = u.get(u.focus); while (f && f.parent) f = f.parent;
  return !f || f.cls.name === 'THauptschirm' ? scrollBy(e.vk & 0xff, 1) : false;
});

// the place under the mouse pointer stays under it; with the pointer elsewhere, the middle stays
function setZoom(n) {
  const v = view(), old = z; if (!v) return;
  const dx = pointer.x - v.r.x - v.r.w / 2, dy = pointer.y - v.r.y - v.r.h / 2;
  const aimed = Math.abs(dx) < v.r.w / 2 && Math.abs(dy) < v.r.h / 2 && !covered(v, pointer.x, pointer.y);
  const k0 = old >= 1 ? old : land ? scale(v.r) : 1;
  let to = null;                                            // the new middle
  if (A && safe()) try {
    const c = corner(origin(), facing()), m = old < 1 && cam ? { ...cam } : { x: c.x + v.r.w / 2, y: c.y + v.r.h / 2 };
    z = n; const k1 = n >= 1 ? n : land ? scale(v.r) : n;
    to = aimed ? { x: m.x + dx / k0 - dx / k1, y: m.y + dy / k0 - dy / k1 } : m;
    // the game's own view goes there too when it is what will be on screen
    if (n >= 1 && (Math.abs(c.x + v.r.w / 2 - to.x) > 24 || Math.abs(c.y + v.r.h / 2 - to.y) > 16)) bring(to.x, to.y, v);
    if (n < 1) { follow(v); cam = to; }
  } catch (e) { api.log('zoom: ' + e.message); }
  z = n; if (n >= 1) { cam = null; lastO = ''; }
  stamp++; api.log(n ? `zoom ${n}x` : 'zoom: the whole island'); api.redraw();
}
// commands from ui.js: 1 = in, 2 = out, 3 = back to 1x, 4 = the whole island and back
api.onCommand((cmd) => {
  const v = view(); if (!v) return;
  const levels = LEVELS.filter((l) => l >= 1 || (A && (l === 0 || !land || l > fit(v.r) * 1.15)));
  let i = levels.indexOf(z); if (i < 0) i = levels.findIndex((l) => l > z);
  if (cmd === 1 && i < levels.length - 1) setZoom(levels[i + 1]);
  if (cmd === 2 && i > 0) setZoom(levels[i - 1]);
  if (cmd === 3) setZoom(1);
  if (cmd === 4 && A) setZoom(z === 0 ? 1 : 0);
});
// the view changes all the time (the game redraws only what changed); painting goes on while the game is idle
api.onTick((now) => {
  if (A && !out() && todo.length && performance.now() >= nextBack && safe()) { const v = view(); if (v) api.win16.user.post(v.t.h, 0, 0, 0); }
  if (z === 1) return;
  api.redraw();
  if (pendingWork && out()) { const v = view(); if (v) api.win16.user.post(v.t.h, 0, 0, 0); }
});
// let the page know when the keys may zoom: the island is on screen and no text field has the keyboard
let lastState = '';
let nextState = 0;
api.onTick((now) => {
  if (now < nextState) return; nextState = now + 250;
  const u = api.win16.user; const f = u.get(u.focus);
  const st = JSON.stringify({ map: !!view(), typing: !!f && /Edit|Memo|ComboBox/i.test(f.cls.name) });
  if (st !== lastState) { lastState = st; api.toUI(JSON.parse(st)); }
});
