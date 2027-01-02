// Statistics, game side. Once a month the game notes money, company value, guests and reputation of every player
// for its own finance charts and keeps the last ten years of it (also in saved games). This script reads those
// notes, keeps the older ones itself (every third month) and adds how full everybody's hotels are.
const word = (b, i) => b[i] | (b[i + 1] << 8), ROWS = 120, SIZE = 3850, NOTES = ['money', 'worth', 'guests', 'reputation'];
let A = null;
api.onLoad((ctx) => {
  const at = (pat, i, seg) => { const n = pat.split(' ').length, v = new Set(ctx.find(pat).filter((f) => !seg || f.seg === seg).map((f) => word(ctx.read(f.seg, f.off, n), i))); if (v.size !== 1) throw new Error(`${v.size} places for ${pat}`); return [...v][0]; };
  try {
    const acc = ctx.find('c4 3e ?? ?? 26 8a 85 9a 01')[0].seg, org = at('26 8b 05 03 06 ?? ?? 03 c3 89 46 ee', 5);
    const t = ctx.readFile('D:\\TEXTE\\SONSTIGE.TXT'); let factor = 1; if (t) { const l = String.fromCharCode(...t).split(/\r?\n/), i = l.findIndex((x) => x.trim() === 'Waehrungsfaktor'); if (i >= 0) factor = parseInt(l[i + 1], 10) || 1; }
    A = { factor, players: at('80 7e 06 01 73 03 e9 ?? ?? 8a 46 06 3a 06 ?? ??', 14), finance: at('6a 01 c4 3e ?? ?? 06 57 9a ?? ?? ?? ?? 83 fa 01', 4), notes: at('c8 10 00 00 c4 7e 06 26 c4 bd ?? ?? 81 c7 14 1e', 10), calendar: at('c4 3e ?? ?? 06 57 9a ?? ?? ?? ?? 3d 08 08 b0 00 75 01 40', 2),
      owners: org - 0x30 + 20, lodgings: at('3d 0c 00 74 03 e9 ?? ?? a1 ?? ?? 8b 16 ?? ?? a3 ?? ?? 89 16 ?? ?? a1', 9, acc), rules: at('6b c0 14 c4 3e ?? ?? 03 f8 26 8b 45 08', 5, acc) };
  } catch (e) { api.log('not available: ' + e.message); }
});
let u8 = null;
const r16 = (a) => u8[a] | (u8[a + 1] << 8), i16 = (a) => (r16(a) << 16) >> 16, r32 = (a) => r16(a) | (r16(a + 2) << 16), follow = (a) => { const o = r16(a), s = r16(a + 2); return s ? api.mem.lin(s, o) : 0; };
const ds = (o) => api.mem.lin(api.mem.ds(), o);
const name = (p) => { const a = ds(2 + p * 0x100); let s = ''; for (let i = 1; i <= Math.min(40, u8[a]); i++) s += String.fromCharCode(u8[a + i]); return s; };
function occupancy(n) {
  const beds = new Array(9).fill(0), full = new Array(9).fill(0), own = follow(ds(A.owners)), rules = follow(ds(A.rules)); if (!own || !rules) return null;
  for (let a = follow(ds(A.lodgings)), i = 0; a && i < 5000; a = follow(a + 8), i++) { const p = u8[own + i16(a + 3) * 251 + i16(a + 5)]; if (p < 9) { beds[p] += i16(rules + u8[a] * 20 + 6); full[p] += i16(a + 16); } }
  return Array.from({ length: n }, (_, k) => (beds[k + 1] ? Math.round(full[k + 1] * 100 / beds[k + 1]) : 0));
}
// months count from year 0: the newest note belongs to `newest`
let old = [], occ = {}, mark = '', rows = [], newest = 0, open = false;
function read() {
  u8 = api.mem.u8; const n = u8[ds(A.players)], form = follow(ds(A.finance)), cal = follow(ds(A.calendar)); if (!n || n > 8 || !form || !cal) return null;
  const t = follow(form + A.notes); if (!t) return null;
  const count = u8[t + 3848], first = u8[t + 3849]; if (count > ROWS || first >= ROWS) return null;
  return { n, t, count, first, month: r16(cal + 6) * 12 + u8[cal + 4 + 1] - 1 };
}
function update(force) {
  const g = read(); if (!g) return false; const key = [g.n, g.count, g.first].join(); if (key === mark && !force) return true;
  const fresh = []; for (let i = 0; i < g.count; i++) { const k = (g.first + i) % ROWS, m = g.month - g.count + 1 + i, r = { m }; NOTES.forEach((id, v) => { r[id] = Array.from({ length: g.n }, (_, p) => r32(g.t + v * SIZE + k * 32 + p * 4)); }); fresh.push(r); }
  if (mark && !force) {
    // notes that fell out of the game's ten years
    for (const r of rows) if (fresh.length && r.m < fresh[0].m && r.m % 3 === 0 && !old.some((o) => o.m === r.m)) old.push(r);
    const o = occupancy(g.n); if (o && fresh.length) occ[fresh[fresh.length - 1].m] = o;
  }
  if (fresh.length) old = old.filter((r) => r.m < fresh[0].m);
  rows = fresh; mark = key; newest = g.month; return true;
}
function send() {
  if (!A || !update()) { api.toUI({ none: true }); return; }
  const n = u8[ds(A.players)], all = [...old, ...rows], players = [];
  for (let p = 1; p <= n; p++) players.push({ name: name(p), colour: u8[ds(0x73 + p)] });
  api.toUI({ players, factor: A.factor, months: all.map((r) => r.m), worth: all.map((r) => r.worth), money: all.map((r) => r.money), guests: all.map((r) => r.guests), reputation: all.map((r) => r.reputation), occupancy: all.map((r) => occ[r.m] || null) });
}
let next = 0;
api.onTick((now) => { if (!A || now < next) return; next = now + 1000; const was = mark; if (api.win16.user.tops.some((w) => w.style & 0x10000000 && w.cls && w.cls.name === 'TStartform')) { old = []; occ = {}; mark = ''; rows = []; return; } update(); if (open && mark !== was) send(); });
api.onCommand((c, on) => { if (c === 1) { open = !!on; if (open) send(); } });
api.onSave(() => (A && (old.length || Object.keys(occ).length) ? { old, occ } : null), (d, path) => { old = (d && d.old) || []; occ = (d && d.occ) || {}; mark = ''; rows = []; });
