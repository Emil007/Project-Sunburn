// Achievements, game side: looks at the running game now and then and reports what has been reached.
// list.json holds the achievements and their conditions ("when"):
//   film     the game plays this film: each scenario has its own for a win (never shown after the
//            original's cheat), and the news has one for a bankruptcy
//   any      the player owns a finished building      squares  owns n squares of these kinds
//   own      owns one of each group of kinds (or of n groups)
//   money    money in the bank (in the game's units)  day      the date (1 = 1 January 1996)
const list = JSON.parse(new TextDecoder().decode(api.file('list.json')));
const word = (b, i) => b[i] | (b[i + 1] << 8);
const SITE = 31, PALM = 12, TOURISTS = 36;
let A = null;
api.onLoad((ctx) => {
  const one = (pat) => { const r = ctx.find(pat); if (r.length !== 1) throw new Error(`${r.length} places for ${pat.slice(0, 20)}`); return r[0]; };
  const at = (pat, n, i) => { const f = one(pat); return word(ctx.read(f.seg, f.off, n), i); };
  try {
    const org = at('26 8b 05 03 06 ?? ?? 03 c3 89 46 ee', 7, 5);
    A = { buildings: org - 0x30 + 8, owners: org - 0x30 + 20, day: at('c8 06 00 00 83 06 ?? ?? 01 83 16 ?? ?? 00 c6 46 ff 00', 8, 6),
      money: at('8b 8d ?? ?? 8b 9d ?? ?? b8 ff ff ba ff 7f', 4, 2), players: at('80 7e 06 01 73 03 e9 ?? ?? 8a 46 06 3a 06 ?? ??', 16, 14) };
  } catch (e) { api.log('only the achievements for winning work: ' + e.message); }
});

const got = new Set(); let cheated = false, lastDay = 0, given = null;
function unlock(a) { if (cheated || got.has(a.event)) return; got.add(a.event); api.log('achievement: ' + a.event); api.toUI({ unlock: a.event }); }
api.onFile((drive, path) => {
  const m = /^FILM(?:HI|LO)\\([^\\]+)\.AVI$/.exec(path); if (!m || api.shared.scenario) return;     // scenarios from the editor are easy to win
  for (const a of list) if (a.when.film === m[1]) { watchCheats(); unlock(a); }
});
function watchCheats() {
  if (!api.shared.cheated || cheated) return;
  cheated = true; api.log('cheats used: no achievements until a new island'); api.toUI({ cheated: true });
}
let next = 0;
api.onTick((now) => {
  if (!A || now < next) return; next = now + 2000;
  const m = api.mem, ds = m.ds(), r32 = (o) => (m.r16(ds, o) | (m.r16(ds, o + 2) << 16));
  const day = r32(A.day); if (!m.r8(ds, A.players) || day < 2) return;     // on the first day the island may still be in the making
  // a new island: the clock starts again in January 1996
  if (day < lastDay && day < 32) { cheated = false; api.shared.cheated = false; given = null; }
  const fresh = lastDay === 0 || day < lastDay; lastDay = day;
  watchCheats(); if (cheated || api.shared.scenario) return;
  const map = (o) => { const sel = m.r16(ds, o + 2); return sel ? m.lin(sel, m.r16(ds, o)) : -1; };
  const b = map(A.buildings), w = map(A.owners); if (b < 0 || w < 0) return;
  const own = new Uint32Array(256), u8 = m.u8;
  for (let i = 0; i < 251 * 251; i++) if (u8[w + i] === 1) own[u8[b + i]]++;
  own[SITE] = own[PALM] = own[TOURISTS] = own[255] = 0;
  // what a scenario gives the player at the start is not an achievement
  if (fresh && day < 32) given = own.slice();
  if (given) for (let k = 0; k < 256; k++) own[k] = Math.max(0, own[k] - given[k]);
  for (const a of list) {
    const c = a.when; if (got.has(a.event)) continue;
    if (c.any ? own.some((n) => n > 0) : c.squares ? c.squares.reduce((s, k) => s + own[k], 0) >= c.n
      : c.own ? c.own.filter((g) => g.some((k) => own[k])).length >= (c.n || c.own.length)
      : c.money ? r32(A.money + 4) >= c.money : c.day ? day >= c.day && lastDay > 31 : false) unlock(a);
  }
});
