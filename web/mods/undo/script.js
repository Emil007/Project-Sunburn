// Undo, game side. Before every click on the island it notes which squares belong to the player, the money and
// the year's accounts; what has changed shortly after was built with that click. Undoing calls the game's own
// "demolish" for those squares and puts money and accounts back to where they were.
const DAYS = 10, STEPS = 20, SITE = 31, CELLS = 251 * 251, ACCOUNTS = 112, ONCE = new Set([29, 30, 35, 37, 60, 108, 110, 111, 113, 121, 125, 126]);   // ONCE: leaves the build menu when it is built
const word = (b, i) => b[i] | (b[i + 1] << 8), far = (b, i) => ({ off: word(b, i), sel: word(b, i + 2) });
let A = null, before = null, due = 0, steps = [];
api.onLoad((ctx) => {
  const one = (name, pat) => { const r = ctx.find(pat); if (r.length !== 1) throw new Error(`${name}: ${r.length} places`); return ctx.read(r[0].seg, r[0].off, pat.split(' ').length); };
  try {
    const org = word(one('map', '26 8b 05 03 06 ?? ?? 03 c3 89 46 ee'), 5);
    A = { buildings: org - 0x30 + 8, owners: org - 0x30 + 20, demolish: far(one('demolish', 'c8 04 00 00 8d 7e fc 16 57 9a ?? ?? ?? ?? ff 76 fe ff 76 fc 8a 46 04 50 9a ?? ?? ?? ??'), 25), money: word(one('money', '8b 8d ?? ?? 8b 9d ?? ?? b8 ff ff ba ff 7f'), 2),
      pay: far(one('pay', '68 9a 3b 68 00 ca 6a 01 9a ?? ?? ?? ?? c6 06 ?? ?? 01'), 9), day: word(one('day', 'c8 06 00 00 83 06 ?? ?? 01 83 16 ?? ?? 00 c6 46 ff 00'), 6), finance: word(one('finance', '6a 01 c4 3e ?? ?? 06 57 9a ?? ?? ?? ?? 83 fa 01'), 4),
      accounts: one('accounts', '8a 46 0a 98 c1 e0 02 c4 7e 06 03 f8 26 8b 45 ?? 26 8b 55')[15], sites: word(one('sites', 'c8 08 00 00 a1 ?? ?? 8b 16 ?? ?? 89 46 fc 89 56 fe 8b 46 fc 0b 46 fe 75 03 e9 ?? ?? c4 7e fc 26 8b 45 09'), 5), unlock: far(one('unlock', '26 8a 45 24 50 6a 00 9a ?? ?? ?? ??'), 8) };
  } catch (e) { api.log('not available: ' + e.message); }
});
const M = () => api.mem, r32 = (a) => { const u = M().u8; return u[a] | (u[a + 1] << 8) | (u[a + 2] << 16) | (u[a + 3] << 24); }, w32 = (a, v) => { const u = M().u8; u[a] = v; u[a + 1] = v >> 8; u[a + 2] = v >> 16; u[a + 3] = v >> 24; };
const ds = (o) => M().lin(M().ds(), o), follow = (a) => { const v = r32(a) >>> 0; return v >>> 16 ? M().lin(v >>> 16, v & 0xffff) : 0; }, today = () => r32(ds(A.day)), vis = (w) => w.style & 0x10000000, cls = (w) => (w.cls && w.cls.name) || '';
function note() {
  const own = follow(ds(A.owners)), f = follow(ds(A.finance)); if (!own || !f) return null; const acc = new Int32Array(ACCOUNTS); for (let i = 0; i < ACCOUNTS; i++) acc[i] = r32(f + A.accounts + i * 4);
  return { own: M().u8.slice(own, own + CELLS), money: r32(ds(A.money + 4)), acc };
}
// what the last click has built
function collect() {
  due = 0; const a = before, b = a && note(); before = null; if (!b) return; const cells = []; for (let i = 0; i < CELLS; i++) if (b.own[i] === 1 && a.own[i] !== 1) cells.push(i);
  const cost = a.money - b.money; if (!cells.length || cells.length > 4000 || cost < 0) return;
  steps.push({ cells, cost, acc: a.acc.map((v, i) => v - b.acc[i]), day: today(), kinds: kindsAt(cells) }); if (steps.length > STEPS) steps.shift();
}
function kindsAt(cells) { const at = new Set(cells), k = []; for (let p = follow(ds(A.sites)), i = 0; p && i < 4000; p = follow(p + 9), i++) if (at.has((r32(p + 1) & 0xffff) * 251 + (r32(p + 3) & 0xffff))) k.push(M().u8[p + 7]); return k; }
api.onInput((e) => {
  if (!A || e.button || (e.type !== 'mousedown' && e.type !== 'mouseup')) return false;
  const top = api.win16.user.tops.find((w) => vis(w) && e.x >= w.x && e.y >= w.y && e.x < w.x + w.w && e.y < w.y + w.h_);
  if (e.type === 'mousedown') { if (due) collect(); before = top && cls(top) === 'THauptschirm' ? note() : null; }
  else if (before) { const now = note(); if (now && now.own.every((v, i) => v === before.own[i])) before = now; due = performance.now() + 250; }   // a road is built when the button goes up
  return false;
});
function undo() {
  if (due) collect(); const d = today(); steps = steps.filter((s) => s.day <= d && d - s.day <= DAYS);
  const s = steps.pop(); if (!s) { api.toUI({ none: true }); return; }
  const own = follow(ds(A.owners)), at = ds(A.money + 4), money = r32(at), f = follow(ds(A.finance)) + A.accounts, acc = s.acc.map((_, i) => r32(f + i * 4));
  const mine = (i) => M().u8[own + i] === 1; let n = 0;
  w32(at, 1000000000);      // demolishing costs money: make sure it is never short, the sum is set right below
  for (const i of s.cells) if (mine(i)) { api.call(A.demolish.sel, A.demolish.off, [[((i % 251) << 16) | Math.floor(i / 251), 4], [1, 2]]); n++; }
  const gone = s.cells.every((i) => !mine(i)); w32(at, money); acc.forEach((v, i) => w32(f + i * 4, v + (n ? s.acc[i] : 0)));
  api.call(A.pay.sel, A.pay.off, [[n ? s.cost : 0, 4], [1, 2]]);
  for (const k of s.kinds) if (n && ONCE.has(k)) api.call(A.unlock.sel, A.unlock.off, [[k, 2], [1, 2]]);
  api.redraw(); api.log(`undone: ${s.cells.length} squares, ${s.cost} back${gone ? '' : ' (some are still there)'}`); api.toUI(n ? { back: s.cost } : { none: true });
}
const queue = [];
function safe() { const u = api.win16.user; return !u.capture && !u.tops.some((w) => vis(w) && w.style & 0x08000000 && cls(w) === 'THauptschirm'); }
for (const name of ['USER.GetMessage', 'USER.PeekMessage']) api.wrapApi(name, (args, orig) => { if (due && performance.now() >= due) collect(); while (queue.length && safe()) { try { queue.shift()(); } catch (e) { api.log('error: ' + e.message); } } return orig(args); });
api.onTick(() => { if (A && steps.length && api.win16.user.tops.some((w) => vis(w) && cls(w) === 'TStartform')) steps = []; });
api.onCommand((c) => { if (c === 1 && A) { const f = api.win16.user.get(api.win16.user.focus); if (f && /Edit|Memo/i.test(cls(f))) return; queue.push(undo); } });
api.onSave(() => null, () => { steps = []; });
