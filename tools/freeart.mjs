// Packs the downloads of the "Free art and sound" mod (web/mods/free-art/mod.json).
//
//   node tools/freeart.mjs [output folder] [folder with a checkout of holiday-free-data]
//
// The art is not part of this repository: it is the CC0 set https://github.com/maci0/holiday-free-data,
// fetched at the commit pinned below and repacked into one .zip per part. The GitHub Pages workflow runs
// this, so the web version and the desktop apps can download the parts from the project's own page.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { zipSync } from 'fflate';

const REPO = 'https://github.com/maci0/holiday-free-data';
const COMMIT = 'b8c39f101f4f0ad7f2c0825d835b56196f9fb320';
// the tables that belong to the pictures: where each sprite is in its sheet, and the layout of the windows.
// Prices, chances, events and everything else that decides how the game plays stay the disc's own.
const ISLAND = ['ANIMDAT1', 'ANIMDAT2', 'ANIMDAT3', 'ANIMDAT4', 'FLUSSPOS', 'GFXPOS', 'GROUNPOS', 'HAUSNR', 'HAUSPOS', 'STRASPOS'];
const WINDOWS = ['BILANZ', 'FONTDAT1', 'FONTDAT2', 'GELDMENU', 'INFOBOX', 'UEBERMAP'];

const out = path.resolve(process.argv[2] || 'dist/web/freeart');
let src = process.argv[3];
if (!src) {
  src = path.resolve('build/holiday-free-data');
  if (!fs.existsSync(src)) {
    const git = (...a) => execFileSync('git', a, { stdio: 'inherit' });
    git('clone', '--no-checkout', '--filter=blob:none', REPO, src);
    git('-C', src, 'sparse-checkout', 'set', 'pack', 'english-overlay');
    git('-C', src, 'checkout', COMMIT);
  }
}
fs.mkdirSync(out, { recursive: true });
const find = (dir, name) => { const f = fs.readdirSync(path.join(src, dir)).find((n) => n.toUpperCase() === name.toUpperCase()); return f && path.join(src, dir, f); };
const folder = (files, dir, to, ext) => { for (const n of fs.readdirSync(path.join(src, dir))) if (!ext || n.toUpperCase().endsWith(ext)) files[`${to}/${n.toUpperCase()}`] = new Uint8Array(fs.readFileSync(path.join(src, dir, n))); };
const save = (name, files, level = 9) => {
  files['LICENSE.TXT'] = new TextEncoder().encode(`Holiday Free Data, ${REPO} (commit ${COMMIT}).\r\nDedicated to the public domain under CC0 1.0: https://creativecommons.org/publicdomain/zero/1.0/\r\n`);
  const z = zipSync(files, { level, mtime: new Date('2027-01-01T00:00:00') }); fs.writeFileSync(path.join(out, name), z);
  console.log(name, z.length, Object.keys(files).length + ' files');
};

// one palette for all pictures: the game shows 256 colours at a time, and each picture of the set has its own
function palette(files) {
  const count = new Map();
  for (const [n, b] of Object.entries(files)) {
    if (!n.endsWith('.BMP')) continue;
    const dv = new DataView(b.buffer, b.byteOffset, b.length); const off = dv.getUint32(10, true), hs = dv.getUint32(14, true), w = dv.getInt32(18, true), h = Math.abs(dv.getInt32(22, true)), stride = (w + 3) & ~3;
    if (dv.getUint16(28, true) !== 8) throw new Error(`${n} is not an 8-bit bitmap`);
    const hist = new Uint32Array(256); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) hist[b[off + y * stride + x]]++;
    const pal = 14 + hs, colour = (i) => [b[pal + i * 4 + 2], b[pal + i * 4 + 1], b[pal + i * 4]];
    let total = 0; for (let i = 0; i < 256; i++) { const s = hist[i] && colour(i).reduce((p, q) => p + q); if (s > 0 && s < 765) total += hist[i]; else hist[i] = 0; }
    const weight = /^GFX|^GRAFIK\/GFX/.test(n) ? 5 : 1;   // the island counts more: it is always on screen
    for (let i = 0; i < 256; i++) if (hist[i]) { const c = colour(i), k = (c[0] >> 2 << 12) | (c[1] >> 2 << 6) | (c[2] >> 2); const e = count.get(k) || count.set(k, [0, 0, 0, 0]).get(k); const f = hist[i] / total * weight; e[0] += c[0] * f; e[1] += c[1] * f; e[2] += c[2] * f; e[3] += f; }
  }
  const pts = [...count.values()].map((e) => [e[0] / e[3], e[1] / e[3], e[2] / e[3], e[3]]);
  // median cut by variance, then k-means
  const W = [0.55, 0.77, 0.33]; const boxes = [pts];
  const spread = (b) => { let best = [0, 0]; const n = b.reduce((s, p) => s + p[3], 0); for (let c = 0; c < 3; c++) { const m = b.reduce((s, p) => s + p[c] * p[3], 0) / n; const v = b.reduce((s, p) => s + (p[c] - m) ** 2 * p[3], 0) * W[c] ** 2; if (v > best[0]) best = [v, c, m]; } return best; };
  const sp = [spread(pts)];
  while (boxes.length < 236) { let i = 0; for (let k = 1; k < sp.length; k++) if (sp[k][0] > sp[i][0]) i = k; const [, c, m] = sp[i]; const a = boxes[i].filter((p) => p[c] <= m), b = boxes[i].filter((p) => p[c] > m); boxes[i] = a; sp[i] = spread(a); boxes.push(b); sp.push(spread(b)); }
  const mean = (b) => { const n = b.reduce((s, p) => s + p[3], 0); return [0, 1, 2].map((c) => b.reduce((s, p) => s + p[c] * p[3], 0) / n); };
  let cs = boxes.map(mean);
  for (let it = 0; it < 12; it++) { const g = cs.map(() => []); for (const p of pts) { let bi = 0, bd = 1e9; for (let i = 0; i < cs.length; i++) { const q = cs[i], d = (p[0] - q[0]) ** 2 * 0.3 + (p[1] - q[1]) ** 2 * 0.59 + (p[2] - q[2]) ** 2 * 0.11; if (d < bd) { bd = d; bi = i; } } g[bi].push(p); } cs = g.map((b, i) => (b.length ? mean(b) : cs[i])); }
  return Uint8Array.from(cs.flatMap((c) => c.map(Math.round)));   // 236 colours, RGB
}

const pictures = {};
folder(pictures, 'pack/GRAFIK', 'GRAFIK', '.BMP');
folder(pictures, 'english-overlay/UPGRADE', 'UPGRADE', '.BMP');
for (const t of ISLAND) pictures[`ISLAND/${t}.DAT`] = new Uint8Array(fs.readFileSync(find('pack/DATA', t + '.DAT')));
for (const t of WINDOWS) pictures[`WINDOWS/${t}.DAT`] = new Uint8Array(fs.readFileSync(find('pack/DATA', t + '.DAT')));
pictures['PALETTE.BIN'] = palette(pictures);
save('pictures-1.zip', pictures);
const sounds = {}; folder(sounds, 'pack/SOUND', 'SOUND', '.WAV'); save('sounds-1.zip', sounds);
const music = {}; folder(music, 'pack/MUSIK', 'MUSIK', '.MID'); save('music-1.zip', music);
for (const [l, root, name] of [['de', 'pack', 'SPRADEU'], ['en', 'english-overlay', 'SPRACHE']]) { const f = {}; for (const i of [1, 2, 3]) folder(f, `${root}/${name}${i}`, `${name}${i}`); save(`speech-${l}-1.zip`, f); }
const films = {}; folder(films, 'pack/FILMHI', 'FILMHI'); save('films-1.zip', films, 1);
const filmsEn = {}; folder(filmsEn, 'english-overlay/FILMHI', 'FILMHI'); save('films-en-1.zip', filmsEn, 1);
