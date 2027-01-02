// Smarter rivals. The game moves each computer player through a list of states (choose a building, look for a
// place, level the ground, build, run a road ...), one step at a time. This script takes over two of them: what to
// build and where. It works that out with the game's own sums (the hidden mod "island-model") and writes the
// answer where the game would have put its own; building, levelling, roads, money and rents stay the game's.
const LEVELS = { easy: { days: 24, luck: 0.9, credit: 0.1, part: 0.1, extra: 0 }, clever: { days: 8, luck: 0.35, credit: 0.5, part: 0.4, extra: 0 }, tough: { days: 3, luck: 0.05, credit: 0.8, part: 0.6, extra: 1.5 } };
const L = LEVELS[api.settings.level] || LEVELS.clever, N = 251, GRID = N * N, EMPTY = 255, PALM = 12, ROAD = 10, LAST_ROAD = 58, WATER = 2;
const word = (b, i) => b[i] | (b[i + 1] << 8);
// states of the game: what a player is doing, and the step of building
const DO = { build: 0, ordered: 1, plan: 2, wait: 4 }, STEP = { kind: 0, pick: 1, seed: 2, site: 3, build: 4, road: 7, move: 8, start: 9, roadStart: 10, idle: 11 };
const DECIDE = new Set([STEP.kind, STEP.pick, STEP.seed, STEP.site, STEP.move, STEP.start, STEP.idle]);
const AIRPORTS = [40, 42, 44, 46, 48], PLANTS = { 7: 32, 8: 33, 9: 28 }, NATURE = [87, 76, 77, 78, 79, 80];
let A = null, I = null;
api.onLoad((ctx) => {
  const one = (name, pat, i) => { const n = pat.split(' ').length, v = new Set(ctx.find(pat).map((f) => word(ctx.read(f.seg, f.off, n), i))); if (v.size !== 1) throw new Error(`${name}: ${v.size} places`); return [...v][0]; };
  try {
    I = api.shared.island; if (!I || !I.ready) throw new Error('no island model');
    const t = one('tasks', '83 06 ?? ?? 01 83 16 ?? ?? 00 80 3e ?? ?? 00 76 ?? a0', 2), org = one('map', '26 8b 05 03 06 ?? ?? 03 c3 89 46 ee', 5) - 0x30;
    const go = ctx.find('c8 02 00 00 bf ?? ?? 0e 57 bf ?? ?? 1e 57 68 ff 00 9a ?? ?? ?? ?? c6 46 fe 00 83 06 ?? ?? 01 83 16 ?? ?? 00 80 3e')[0];
    A = { go: { sel: ctx.segment(go.seg).sel, off: go.off }, steps: t, point: t - 32, step: t + 4, task: t + 8, group: t + 12, first: t + 16, route: t + 20, kind: t + 24, tries: t + 28, lists: t + 40, height: org, ground: org + 4, building: org + 8, owner: org + 20,
      money: one('money', '8b 8d ?? ?? 8b 9d ?? ?? b8 ff ff ba ff 7f', 2), loan: word(ctx.read(...Object.values(ctx.find('8b 85 ?? ?? 8b 95 ?? ?? b9 18 00 31 db 9a ?? ?? ?? ?? 8b 0e')[0]), 4), 2), limit: one('limit', 'a1 ?? ?? 8b 16 ?? ?? 2b 46 08 1b 56 0a', 1),
      count: one('players', '80 7e 06 01 73 03 e9 ?? ?? 8a 46 06 3a 06 ?? ??', 14), day: one('day', 'c8 06 00 00 83 06 ?? ?? 01 83 16 ?? ?? 00 c6 46 ff 00', 6), status: one('status', 'c4 3e ?? ?? 03 f8 26 80 7d 7f 00 74 03 e9', 2), sites: one('sites', 'c8 08 00 00 a1 ?? ?? 8b 16 ?? ?? 89 46 fc 89 56 fe 8b 46 fc 0b 46 fe 75 03 e9 ?? ?? c4 7e fc 26 8b 45 09', 5) };
    api.log('ready');
  } catch (e) { api.log('not available: ' + e.message); A = null; }
});

// ---- memory ----
let u8 = null; const ds = (o) => api.mem.lin(api.mem.ds(), o), r16 = (a) => u8[a] | (u8[a + 1] << 8), i16 = (a) => (r16(a) << 16) >> 16, r32 = (a) => r16(a) | (r16(a + 2) << 16), follow = (o) => { const a = ds(o), s = r16(a + 2); return s ? api.mem.lin(s, r16(a)) : 0; }, next = (a) => { const s = r16(a + 2); return s ? api.mem.lin(s, r16(a)) : 0; };
const tries = (p) => follow(A.tries) + p * 12, table = (o, p) => follow(o) + p - 2, get = (o, p) => u8[table(o, p)], put = (o, p, v) => { u8[table(o, p)] = v; };
const cash = (p) => r32(ds(A.money + p * 4)), debt = (p) => r32(ds(A.loan + p * 4));
const size = (k) => [i16(I.D.sizes + k * 16 + 6), i16(I.D.sizes + k * 16 + 8)];

// ---- the land ----
// connected land gets a number; an island that is too small is left alone (the game does the same)
let land = null, landDay = -1, sizes = [];
function islands(day) {
  if (land && day - landDay < 60 && day >= landDay) return; landDay = day; land = new Uint16Array(GRID); sizes = [0]; const h = follow(A.height), g = follow(A.ground), todo = new Int32Array(GRID);
  for (let i = 0; i < GRID; i++) {
    if (land[i] || !u8[h + i] || u8[g + i] === WATER) continue; const id = sizes.length; let n = 0, top = 0; todo[top++] = i; land[i] = id;
    while (top) { const c = todo[--top]; n++; const y = c % N; for (const d of [y ? c - 1 : -1, y < N - 1 ? c + 1 : -1, c - N, c + N]) if (d >= 0 && d < GRID && !land[d] && u8[h + d] && u8[g + d] !== WATER) { land[d] = id; todo[top++] = d; } }
    sizes.push(n);
  }
}
const bad = new Map();       // places where building failed, for a while
// can this kind stand here? Nearly level ground only, so that levelling stays cheap. Returns how uneven it is, or -1.
function fits(w, h, rule, x, y, M) {
  if (x < 2 || y < 2 || x + w > N - 2 || y + h > N - 2) return -1; let lo = 99, hi = 0;
  for (let i = x - 1; i < x + w; i++) for (let j = y - 1; j < y + h; j++) { const v = u8[M.h + i * N + j]; if (v < lo) lo = v; if (v > hi) hi = v; }
  if (lo < 1 || hi - lo > 2 || hi > 9) return -1;
  for (let i = x; i < x + w; i++) for (let j = y; j < y + h; j++) { const c = i * N + j, b = u8[M.b + c], g = u8[M.g + c]; if ((b !== EMPTY && b !== PALM) || g >= ROAD || g === WATER || (rule === 0 && g !== 0) || (rule === 1 && g !== 1) || (u8[M.o + c] && u8[M.o + c] !== M.p)) return -1; }
  return hi - lo;
}
// the game wants a road of the player's own along one side, at most three squares away
function onRoad(w, h, x, y, M) {
  const road = (i, j) => { if (i < 0 || j < 0 || i >= N || j >= N) return false; const c = i * N + j, g = u8[M.g + c]; return g >= ROAD && g <= LAST_ROAD && u8[M.o + c] === M.p; };
  let ok = true; for (let i = x - 1; i <= x + w && ok; i++) { ok = false; for (let j = y - 3; j <= y + h + 2 && !ok; j++) ok = road(i, j); } if (ok) return true;
  ok = true; for (let j = y - 1; j <= y + h && ok; j++) { ok = false; for (let i = x - 3; i <= x + w + 2 && !ok; i++) ok = road(i, j); } return ok;
}
const maps = (p) => ({ p, h: follow(A.height), g: follow(A.ground), b: follow(A.building), o: follow(A.owner) });
const ruleOf = (k) => r16(I.D.rules + k * 20 + 14);

// ---- deciding ----
const ready = new Map(), stuck = new Map(), since = new Map();     // player -> day of the next decision
const dice = () => 1 + (Math.random() * 2 - 1) * L.luck;
function state(p) {
  const M = maps(p), mine = I.D.list.filter((n) => n.owner === p), roads = []; for (let i = 0; i < GRID; i++) if (u8[M.o + i] === p && u8[M.g + i] >= ROAD && u8[M.g + i] <= LAST_ROAD) roads.push(i);
  const sites = []; for (let a = follow(A.sites), i = 0; a && i < 3000; a = next(a + 9), i++) { const k = u8[a + 7], x = i16(a + 1), y = i16(a + 3); if (k < 127 && x >= 0 && y >= 0 && x < N && y < N) sites.push({ kind: k, x, y, owner: u8[M.o + x * N + y] }); }
  return { M, mine, roads, sites, fixed: mine.reduce((s, n) => s + (I.prices[n.kind]?.[1] || 0), 0) };
}
const capOf = (k) => i16(I.D.rules + k * 20 + 6), clsOf = (k) => i16(I.D.rules + k * 20 + 10);
function unlocked() { const a = follow(A.lists), s = new Set(); for (let b = 0; b < 11; b++) for (let i = 1, n = Math.min(40, u8[a + b * 41]); i <= n; i++) s.add(u8[a + b * 41 + i]); return s; }
const groupOf = (k) => { const a = follow(A.lists); for (let b = 0; b < 11; b++) for (let i = 1, n = Math.min(40, u8[a + b * 41]); i <= n; i++) if (u8[a + b * 41 + i] === k) return b; return 10; };

// where to begin: level land with room around it, a good location, and not next to somebody else
function begin(p, S, day) {
  const again = S.mine[0] || S.sites.find((s) => s.owner === p);      // the second time: close to what is there
  islands(day); const { M } = S, others = []; for (const n of [...I.D.list, ...S.sites]) if (n.owner && n.owner !== p) others.push(n);
  const regionAt = (x, y) => { const id = land[x * N + y], n = I.D.list.find((q) => land[q.x * N + q.y] === id); return n ? I.islandOf(n) : 0; };
  const [w, h] = size(AIRPORTS[0]), lists = unlocked(); let best = null;
  for (let t = 0; t < 900; t++) {
    const x = 6 + Math.floor(Math.random() * 236), y = 6 + Math.floor(Math.random() * 236), id = land[x * N + y]; if (!id || sizes[id] < 400 || bad.get(x * N + y) > day) continue;
    const u = fits(w, h, 2, x, y, M); if (u < 0 || u > 1) continue;
    let room = 0; for (let i = -20; i <= 20; i += 5) for (let j = -20; j <= 20; j += 5) { const c = (x + i) * N + y + j; if (x + i > 0 && y + j > 0 && x + i < N && y + j < N && land[c] === id && u8[M.b + c] === EMPTY && !u8[M.o + c]) room++; }
    let near = 99; for (const n of others) near = Math.min(near, Math.hypot(n.x - x, n.y - y));
    if (again) near = 60 - Math.abs(Math.hypot(again.x - x, again.y - y) - 12) * 2;
    const v = room * 1.5 - u * 60 + I.placeAt(x, y) * 0.25 + Math.min(near, again ? 60 : 40) * (again ? 3 : 1.5); if (!best || v > best.v) best = { v, x, y };
  }
  if (!best) return null;
  // guests must be able to arrive: an airport, unless the island already has one with room to spare
  const r = regionAt(best.x, best.y), seats = r ? I.total(r, 0, 6) : 0, beds = r ? I.total(r, 0, -1) : 0, coming = S.sites.filter((s) => AIRPORTS.includes(s.kind & ~1) && land[s.x * N + s.y] === land[best.x * N + best.y]).reduce((a, s) => a + capOf(s.kind), 0);
  let kind = AIRPORTS[0]; if (seats + coming > beds + 250) for (const k of [0, 1, 2]) if (lists.has(k)) kind = k;
  return { kind, x: best.x, y: best.y, first: true };
}
function decide(p, S, day) {
  const { M, mine, roads, sites } = S, D = I.D, lists = unlocked(), spend = cash(p) + Math.max(0, r32(ds(A.limit)) - debt(p) - 50000) * L.credit - S.fixed * 2; if (spend < 500) return { wait: true };
  if (stuck.get(p) > 1) { stuck.set(p, 0); return begin(p, S, day); }
  islands(day); const home = mine[0] || sites.find((s) => s.owner === p); if (!home) return begin(p, S, day); if (!roads.length) return { road: true };
  const r = mine.length ? I.islandOf(mine[0]) : 0, here = land[home.x * N + home.y], building = sites.filter((s) => land[s.x * N + s.y] === here), plan = (f) => building.reduce((a, s) => a + (f(s.kind) ? capOf(s.kind) : 0), 0);
  const beds = (r ? I.total(r, 0, -1) : 0) + plan((k) => clsOf(k) < 2 && clsOf(k) >= 0), seats = (r ? I.total(r, 0, 6) : 0) + plan((k) => AIRPORTS.includes(k & ~1)), own = mine.filter((n) => n.lodging).reduce((a, n) => a + n.cap, 0);
  const asked = (r ? r32(r + 0x1a) : 0) + plan((k) => clsOf(k) < 2 && clsOf(k) >= 0) * 0.8;
  // sample places along the own roads, the best one for each footprint
  const spots = new Map(), spotFor = (k) => {
    const [w, h] = size(k), rule = ruleOf(k), key = [w, h, rule, clsOf(k) === 9 || clsOf(k) === 11].join(); if (spots.has(key)) return spots.get(key);
    let best = null; if (rule <= 2) for (let t = 0; t < 260; t++) {
      const c = roads[Math.floor(Math.random() * roads.length)], x = Math.floor(c / N) - w - 2 + Math.floor(Math.random() * (w + 5)), y = c % N - h - 2 + Math.floor(Math.random() * (h + 5)); if (bad.get(x * N + y) > day) continue;
      const u = fits(w, h, rule, x, y, M); if (u < 0 || !onRoad(w, h, x, y, M)) continue;
      let v = I.placeAt(x, y) - u * 40; if ((clsOf(k) === 9 || clsOf(k) === 11) && mine.some((n) => n.lodging && Math.abs(n.x - x) < 7 && Math.abs(n.y - y) < 7)) v -= 120;
      if (!best || v > best.v) best = { v, x, y };
    }
    spots.set(key, best); return best;
  };
  // what the own buildings of a class really earn: if they lose money, one more won't help
  const profit = (cls) => { const l = mine.filter((n) => n.cls === cls && !I.CLOSED.has(n.kind)); return l.length ? l.reduce((a, n) => a + n.full * n.price / 100 - I.prices[n.kind][1], 0) : null; };
  const list = [], offer = (kind, value, price) => { if (lists.has(kind) && price <= spend && value > 0) { const s = spotFor(kind); if (s) list.push({ kind, x: s.x, y: s.y, value: value * dice() }); } };
  const share = beds ? own / beds : 1;
  // more seats, when the beds are about to run ahead of them; whoever owns many beds has the most to gain
  if (seats < asked * 1.1 + 40 && !building.some((s) => AIRPORTS.includes(s.kind & ~1)) && Math.random() < 0.25 + share) for (const k of AIRPORTS) offer(k, 0.5 + capOf(k) / 4000, I.prices[k][0]);
  if (r && own > 60) {
    for (const [c, k] of Object.entries(PLANTS)) if (I.total(r, 0, +c) < beds * 1.2 && !building.some((s) => s.kind === k)) offer(k, 0.25 * (1 - I.total(r, 0, +c) / (beds * 1.2)) * (0.4 + share), I.prices[k][0]);
    if (I.total(r, 0, 5) + plan((k) => clsOf(k) === 6) < beds * 0.8) for (const k of NATURE) offer(k, 0.12 * (0.4 + share), I.prices[k][0]);
  }
  for (const k of lists) {
    const cls = clsOf(k); if (cls < 0 || cls === 6 || cls > 8 || (k === 14 || k === 16) || I.prices[k][0] > spend) continue;
    // the same again and again competes with itself: wait for what is being built
    if (cls > 1 && (sites.some((s) => s.owner === p && clsOf(s.kind) === cls) || (profit(cls) ?? 1) <= 0)) continue;
    const s = spotFor(k); if (!s) continue; const f = I.forecast(k, s.x, s.y, r, p, { seats, asked }); if (!f || f.shared || f.earns <= 0) continue;
    list.push({ kind: k, x: s.x, y: s.y, value: f.earns / (f.price + 2000) * (cls < 2 ? 1.6 : Math.min(1, 0.05 / (f.earns / (f.price + 2000)) + 0.3)) * Math.min(1, 0.25 + f.earns / 400) * dice() });
  }
  list.sort((a, b) => b.value - a.value); const top = list[0];
  const full = ![...spots.values()].some(Boolean) || [0, 1, 2, 13].every((k) => !spotFor(k));
  if (!top || top.value < 0.012) return full || Math.random() < 0.3 ? { road: true } : { wait: true };
  return Math.random() < 0.12 ? { road: true } : top;
}
function toPlace(p, x, y) { const a = follow(A.point) + p * 4 - 8; u8[a] = x & 255; u8[a + 1] = x >> 8; u8[a + 2] = y & 255; u8[a + 3] = y >> 8; u8[tries(p) - 0x14] = 0; put(A.step, p, STEP.build); }
function order(p, day) {
  const S = state(p), k = get(A.kind, p), [w, h] = size(k); let best = null; if (!S.roads.length || ruleOf(k) > 2) return;
  for (let t = 0; t < 600; t++) { const c = S.roads[Math.floor(Math.random() * S.roads.length)], x = Math.floor(c / N) - w - 2 + Math.floor(Math.random() * (w + 5)), y = c % N - h - 2 + Math.floor(Math.random() * (h + 5)), u = fits(w, h, ruleOf(k), x, y, S.M); if (u < 0 || bad.get(x * N + y) > day || !onRoad(w, h, x, y, S.M)) continue; const v = I.placeAt(x, y) - u * 40; if (!best || v > best.v) best = { v, x, y }; }
  if (best) { bad.set(best.x * N + best.y, day + 120); put(A.first, p, 0); toPlace(p, best.x, best.y); } else { put(A.step, p, STEP.roadStart); u8[tries(p) - 0x12] = 0; }
}
function act(p, day) {
  if (get(A.step, p) === STEP.move) stuck.set(p, (stuck.get(p) || 0) + 1);
  const S = state(p), d = decide(p, S, day), wait = (n) => { put(A.step, p, STEP.idle); ready.set(p, day + n); };
  if (!d || d.wait) { wait(Math.max(5, L.days)); return; }
  if (d.road) { put(A.task, p, DO.build); put(A.step, p, STEP.roadStart); u8[tries(p) - 0x12] = 0; ready.set(p, day + 2); return; }
  put(A.kind, p, d.kind); put(A.group, p, d.first ? 0 : groupOf(d.kind)); put(A.first, p, d.first ? 1 : 0); if (d.first) put(A.route, p, 1); put(A.task, p, DO.build); toPlace(p, d.x, d.y);
  bad.set(d.x * N + d.y, day + 120); ready.set(p, day + Math.ceil(L.days * (0.7 + Math.random() * 0.6)));
}
// rents and prices: once a month for every building. The game raises and lowers them by small steps only.
let priced = -1;
function prices(day) {
  const days = priced < 0 || day < priced ? 1 : Math.min(28, day - priced); priced = day; if (!I.look()) return; const set = (a, v) => { u8[a] = v & 255; u8[a + 1] = (v >> 8) & 255; u8[a + 2] = (v >> 16) & 255; u8[a + 3] = (v >> 24) & 255; };
  const due = (n) => { const t = (n.x * 7 + n.y * 3) % 28; for (let i = 0; i < days; i++) if ((day - i) % 28 === t) return true; return false; }, part = L.part;
  for (const n of I.D.list) {
    if (n.owner < 2 || !n.cap || I.CLOSED.has(n.kind) || !due(n)) continue; const e = I.explain(n); if (!e) continue;
    if (n.lodging && e.best) set(n.a + 18, Math.max(4, Math.round((n.rent + (e.best.ask - n.rent) * part) / 4) * 4)); else if (!n.lodging && e.bestPrice) set(n.a + 22, Math.max(1, Math.round(n.price + (e.bestPrice.price - n.price) * part)));
  }
}
// the hard ones also think faster: the game moves one rival on per step, this adds steps (never while it is busy)
let steps = -1, owed = 0, busy = false;
function hurry() {
  if (!A || !L.extra || busy || last < 1 || api.shared.week) return; const u = api.win16.user; if (u.capture || u.tops.some((w) => w.style & 0x08000000 && w.style & 0x10000000 && w.cls && w.cls.name === 'THauptschirm')) return;
  const now = r32(ds(A.steps)); if (steps < 0 || now < steps) { steps = now; return; } owed = Math.min(6, owed + (now - steps) * L.extra); steps = now;
  busy = true; try { while (owed >= 1) { owed--; control(); api.call(A.go.sel, A.go.off, []); } } catch (e) { api.log('error: ' + e.message); owed = 0; } busy = false; steps = r32(ds(A.steps));
}
for (const name of ['USER.GetMessage', 'USER.PeekMessage']) api.wrapApi(name, (args, orig) => { u8 = api.mem.u8; hurry(); return orig(args); });
let last = -1;
api.onTick(() => control());
function control() {
  if (!A || api.shared.week || !api.win16.user.tops.some((w) => w.style & 0x10000000 && w.cls && w.cls.name === 'THauptschirm')) return;
  u8 = api.mem.u8; const day = r32(ds(A.day)), n = Math.min(8, u8[ds(A.count)]), status = follow(A.status); if (!status || !follow(A.task)) return;
  if (day < last) { ready.clear(); bad.clear(); stuck.clear(); since.clear(); land = null; } last = day; let looked = false; if (day !== priced) prices(day);
  for (let p = 2; p <= n; p++) {
    if (u8[status + p + 0x7f]) continue; const task = get(A.task, p), step = get(A.step, p);
    // levelling the ground can go on for ever where the slopes around it don't allow it: try elsewhere
    if (task === DO.build && step !== STEP.build && step !== STEP.road && !DECIDE.has(step) && step !== STEP.roadStart) { const t = since.get(p); if (!t) since.set(p, day); else if (day - t > 45) { since.delete(p); put(A.step, p, STEP.idle); ready.set(p, day); } } else if (DECIDE.has(step)) since.delete(p);
    // a building that was bought at an auction needs a place
    if (task === DO.ordered && DECIDE.has(step) && (ready.get(p) ?? 0) <= day) { if (!looked) { if (!I.look()) return; looked = true; } ready.set(p, day + 5); try { order(p, day); } catch (e) { api.log('error: ' + e.message); } continue; }
    if (task !== DO.build || !DECIDE.has(step)) continue;
    if ((ready.get(p) ?? 0) > day) { put(A.step, p, STEP.idle); continue; }
    if (!looked) { if (!I.look()) return; looked = true; }
    try { act(p, day); } catch (e) { api.log('error: ' + e.message); ready.set(p, day + 30); }
  }
}
