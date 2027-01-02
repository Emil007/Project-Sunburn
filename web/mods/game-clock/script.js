// The game's clock. Ten times a second the game does everything in one go: it moves the clock a step, moves people
// and cars, draws the island, blinks, scrolls, plays the news. Firing that more often makes everything hectic and
// draws each picture ten times as often. So this repeats only the step of the clock, inside the same tick: days,
// building work, accounts and rivals run faster, all the rest keeps its pace. The news and auctions stop the clock
// at the very step at which they begin, and a stopped clock leaves the island usable.
//
// api.shared.clock: base(f) the player's speed (0 = stopped); hold(id, f) a mod's speed while it needs one
// (Infinity = as fast as the computer can, null = let go); now() what applies; onStep(fn) is called after every
// step, from inside the game's tick: fn may read and write memory and call the game's own routines for the clock.
const h4 = (v) => [v & 255, (v >> 8) & 255].map((n) => n.toString(16).padStart(2, '0')).join('');
const BUDGET = 55, DAYS = 5;        // what the steps of one tick may take: ms (the rest of the 100 is for drawing and the mouse) and days
const SHAKING = 0x87, HOUR = 0x1d6;   // fixed places: the earthquake's flag, and the steps of this hour in the main window
let data = null, period = 0, quake = null, base = 1, done = 0, began = 0, cut = false; const holds = new Map(), listeners = [];
const now = () => { const h = [...holds.values()]; return h.length ? (h.includes(0) ? 0 : Math.max(...h)) : base; };
const put = (at, v) => { const u = api.mem.u8, a = data.lin + at; u[a] = v & 255; u[a + 1] = v >> 8; };
const apply = () => { if (data) put(0, now() === 0 ? 0 : 1); };      // word 0: may the clock run? word 2: once more?
api.onLoad((ctx) => {
  const one = (name, pat) => { const r = ctx.find(pat); if (r.length !== 1) throw new Error(`${name}: ${r.length} places`); return r[0]; };
  try {
    // "if the news is not on, move the clock": the bug fixes may have changed the comparison, not what follows it
    const test = one('clock', '74 03 e9 ?? ?? c4 7e 06 26 ff 85 d6 01 26 ff 85 d8 01'), b = ctx.read(test.seg, test.off, 5), seg = ctx.segment(test.seg).sel, start = test.off - 5, end = (test.off + 5 + (b[3] | (b[4] << 8))) & 0xffff;
    const p = one('length of a day', 'a1 ?? ?? 8b 16 ?? ?? b9 06 00 31 db 9a'), pb = ctx.read(p.seg, p.off, 3); period = pb[1] | (pb[2] << 8);
    const after = ctx.read(test.seg, end, 7); if (after[0] !== 0xff || after[1] !== 0x06 || after[4] !== 0xa1 || after[2] !== after[5] || after[3] !== after[6]) throw new Error('unexpected code after the clock');
    // "earthquake, and the first step of an hour: damage": the game looks once per tick, the steps before the last one are ours
    const q = one('earthquake', '26 8b 45 20 99 03 c1 13 d3 2d 03 00 83 da 00 50 c4 3e ?? ?? 06 57 9a ?? ?? ?? ??'), qb = ctx.read(q.seg, q.off, 43); if (qb[38] !== 0x9a) throw new Error('unexpected earthquake code');
    quake = { form: qb[18] | (qb[19] << 8), off: qb[39] | (qb[40] << 8), sel: qb[41] | (qb[42] << 8) };
    const phase = h4(after[2] | (after[3] << 8)); data = ctx.allocData(16); put(0, 1); put(2, 0);
    const es = '68' + h4(data.sel) + '07', leave = (to) => '83c404' + 'ea' + h4(to) + h4(seg);      // push sel, pop es / drop the return address, jump
    // news on, or the clock is stopped: skip the step
    const before = ctx.allocCode('750d' + es + '26833e000000' + '7401' + 'cb' + es + '26c706040001' + '00' + leave(end));
    const step = ctx.hook('GameClockStep', stepped);
    const loop = ctx.allocCode('9a' + h4(step.off) + h4(step.sel) + es + '26833e020000' + '7408' + leave(start) + 'ff06' + phase + 'a1' + phase + 'cb');
    ctx.patch(test.seg, test.off, null, '9a' + h4(before.off) + h4(before.sel));
    ctx.patch(test.seg, end, null, '9a' + h4(loop.off) + h4(loop.sel) + '9090');
    api.log('ready'); apply();
  } catch (e) { api.log('not available: ' + e.message); data = null; }
});
function shaking() { const m = api.mem, ds = m.ds(); return m.r8(ds, SHAKING) === 1 && m.r16(m.r16(ds, quake.form + 2), m.r16(ds, quake.form) + HOUR) === 1; }
// after a step (or a skipped one: word 4): call the listeners, and say whether there is another one in this tick
function stepped() {
  const u = api.mem.u8, a = data.lin, skipped = u[a + 4]; u[a + 4] = 0; let more = false;
  if (!skipped) {
    if (!done) began = performance.now(); done++;
    for (const fn of listeners) { try { fn(); } catch (e) { api.log('error: ' + e.message); } }
    const f = now(); more = !cut && done < f && done < DAYS * 6 * Math.max(1, api.mem.r16(api.mem.ds(), period)) && performance.now() - began < BUDGET; apply();
  }
  if (more && shaking()) api.call(quake.sel, quake.off);
  if (!more) { done = 0; cut = false; } put(2, more ? 1 : 0);
}
// an auction or a dialog stops the game's tick: this was the last step
api.wrapApi('USER.KillTimer', (args, orig) => { const t = api.win16.user.timers.find((x) => x.hwnd === args[0] && x.id === args[1]); if (t && t.interval === 100 && done) cut = true; return orig(args); });
api.shared.clock = { get ready() { return !!data; }, base: (f) => { base = Math.max(0, +f || 0); apply(); }, hold: (id, f) => { if (f === null) holds.delete(id); else holds.set(id, Math.max(0, +f)); apply(); }, now, onStep: (fn) => { listeners.push(fn); } };
