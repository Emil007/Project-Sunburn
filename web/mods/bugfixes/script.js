// Tolerate the apostrophe mismatch between requested and installed file names.
api.onFile((drive, path) => {
  if (!path.includes("'")) return null;
  const fixed = api.win16.vfs.fs(drive)?.read(path.replace(/'/g, ''));
  return fixed || null;
});

// ---- mistakes in the game's own code ----
// Every place is found by its byte signature in the English and the German release. A place that
// isn't recognised is left alone.
const word = (b, i) => b[i] | (b[i + 1] << 8);
const h2 = (v) => (v & 0xff).toString(16).padStart(2, '0');
const h4 = (v) => h2(v) + h2(v >> 8);
let soap = 0;     // address of the far pointer to the sabotage list
let players = 0;  // address of the far pointer to the companies' values, with their advertising levels at the start

api.onLoad((ctx) => {
  const fix = (name, pattern, fn) => {
    const r = ctx.find(pattern);
    if (r.length !== 1) { api.log(`${name}: not found (${r.length} places)`); return; }
    try { fn(r[0], (n) => ctx.read(r[0].seg, r[0].off, n)); done.push(name); } catch (e) { api.log(`${name}: ${e.message}`); }
  };
  const done = [];

  // The second click of a fast double click did nothing while building, planting, raising land ...:
  // it only meant something for the pointer. It now counts as another click with the tool.
  fix('fast clicks', '80 7e 0e 48 75 1a a1 ?? ?? 3d 16 00 75 0f c6 06', (at) => ctx.patch(at.seg, at.off + 12, '75 0f', '75 c7'));

  // The island stands still while the news is open. If the news window went away without telling the
  // game, it stood still for good. Now it only waits while the window can really be seen.
  // stub: compare paused, 0 / je end / les di, [news window] / compare [di+29h (visible)], 0 / end: retf
  const news = ctx.find('c4 3e ?? ?? 26 80 7d 29 01 75 05 9a ?? ?? ?? ?? 80 3e 54 00 00');
  const monitor = news.length === 1 ? h4(word(ctx.read(news[0].seg, news[0].off, 4), 2)) : '';
  if (monitor) fix('news', '80 3e 67 00 00 74 03 e9 ?? ?? c4 7e 06 26 ff 85 d6 01', (at) => {
    const stub = ctx.allocCode('803e670000' + '7409' + 'c43e' + monitor + '26807d2900' + 'cb');
    ctx.patch(at.seg, at.off, null, '9a' + h4(stub.off) + h4(stub.sel));
  });

  // An earthquake takes its toll in the first tick of every hour. With the news open the clock stands
  // still, and if it stood at that tick, buildings fell ten times a second until the news was closed.
  // stub: compare paused, 0 / je on / is the news window hidden / jne end / on: les di, [bp+6] / compare [di+1d6h], 1 / end: retf
  fix('earthquakes', 'c4 7e 06 26 83 bd d6 01 01 75 05 9a', (at) => {
    const stub = ctx.allocCode('803e670000' + (monitor ? '740b' + 'c43e' + monitor + '26807d2900' : '') + '7509' + 'c47e06' + '2683bdd60101' + 'cb');
    ctx.patch(at.seg, at.off, null, '9a' + h4(stub.off) + h4(stub.sel) + '7509' + '90909090');
  });

  // A new road rates the buildings near it again, but only those showing their first picture: tents,
  // kiosks and stands come in several, and most of them never noticed a road built after them.
  // stub: the original test on the picture, else accept these three (they stand on a single square)
  fix('roads', 'c4 3e ?? ?? 03 f8 03 fa 26 80 3d 00 75 69', (at, rd) => {
    const before = ctx.read(at.seg, at.off - 0x19, 4);   // les di, [building map]
    if (before[0] !== 0xc4 || before[1] !== 0x3e) throw new Error('unexpected code');
    const pictures = h4(word(rd(4), 2)), buildings = h4(word(before, 2));
    const stub = ctx.allocCode('c43e' + pictures + '03f803fa' + '26803d00' + '7415'
      + 'c43e' + buildings + '03f803fa' + '268a05' + '3c00' + '7406' + '3c15' + '7402' + '3c3b' + 'cb');
    ctx.patch(at.seg, at.off, null, '9a' + h4(stub.off) + h4(stub.sel) + '7570' + '90909090909090');
  });

  // What a rival bids at most in an auction: the price plus a random share of what he could add,
  // share (0-999) * amount / 999. With an amount above about 2.1 million (8.6 million pounds, 21 million DM)
  // that is more than 32 bits hold, and the limit became nonsense. Shares of 19 instead of 999 fit.
  fix('auction bids', '52 50 68 e8 03 9a ?? ?? ?? ?? 31 d2 59 5b 9a ?? ?? ?? ?? b9 e7 03 31 db 9a', (at) => {
    ctx.patch(at.seg, at.off + 2, '68 e8 03', '68 14 00'); ctx.patch(at.seg, at.off + 19, 'b9 e7 03', 'b9 13 00');
  });

  // There is room for one bankruptcy auction at a time. When two rivals went broke in the same month, the
  // second one's took the place of the first, whose buildings were never sold. The second now waits for the next month.
  // the 14 bytes that note the auction move to a stub, and the jump after it leaves the loop
  fix('bankruptcies', 'a1 ?? ?? c4 3e ?? ?? 03 f8 26 c6 45 7f 01 a1 ?? ?? 3b 46 fe 75 89', (at, rd) => {
    const code = [...rd(14)]; players = word(code, 5);
    const stub = ctx.allocCode(code.map(h2).join('') + 'cb');
    ctx.patch(at.seg, at.off, null, '9a' + h4(stub.off) + h4(stub.sel) + 'eb0f' + '90909090909090');
  });

  // Soft soap on a runway: see onTick
  fix('soft soap', 'c4 3e ?? ?? 03 f8 26 80 7d f8 05 75 06', (at, rd) => { soap = word(rd(4), 2); });
  api.log('fixed: ' + done.join(', '));
});

// Green Island starts from a saved game in which the highest advertising level, a renovation every year and
// automatic compensation were left switched on, and they ate the starting money. The makers switched them
// off in the German re-release; so do we, when the game reads the scenario's events.
const COMPENSATION = 0x72, RENOVATION = 0x1334;
api.onFile((drive, path) => {
  if (players && /ereign6\.dat$/i.test(path)) {
    const m = api.mem, ds = m.ds(), off = m.r16(ds, players), sel = m.r16(ds, players + 2);
    if (sel) { m.w8(ds, COMPENSATION, 0); m.w8(ds, RENOVATION, 0); m.w8(sel, off, 0); }
  }
  return null;
});

// Sabotage with soft soap never really ended: every plane landing there crashed until another
// sabotage took the entry, even after loading. An ended entry now forgets its place.
// The list: 5 entries of 10 bytes, +2 kind (5 = soap), +3 / +5 the square, +9 active
let next = 0;
api.onTick((now) => {
  if (!soap || now < next) return; next = now + 500;
  const m = api.mem, ds = m.ds(), off = m.r16(ds, soap), sel = m.r16(ds, soap + 2); if (!sel) return;
  for (let i = 0; i < 5; i++) {
    const e = off + i * 10;
    if (m.r8(sel, e + 2) === 5 && m.r8(sel, e + 9) === 0 && (m.r16(sel, e + 3) || m.r16(sel, e + 5))) { m.w16(sel, e + 3, 0); m.w16(sel, e + 5, 0); api.log('soft soap is gone'); }
  }
});
