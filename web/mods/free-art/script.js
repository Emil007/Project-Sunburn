// Free art and sound: shows the pictures, films, speech, sounds and music of "Holiday Free Data" (CC0,
// https://github.com/maci0/holiday-free-data) in place of the disc's. The parts are downloaded from the
// mod's card in the launcher (mod.json "downloads"); whatever isn't there comes from the disc as always.
// Only what you see and hear changes. Prices, chances, events, challenges and texts stay the disc's own.
const S = api.settings;
const on = (v) => v === true || v === 'true';
const pics = S.pictures === 'original' ? null : api.pack('pictures');
const ISLAND = /^(GFX.*|AUTO|GRANIM2|GROUNDAN|BACKGRAS|BACKSAND)\.BMP$/;
const wants = (name) => S.pictures === 'all' || (S.pictures === 'island') === ISLAND.test(name);
const films = on(S.films) ? [api.pack('films-en'), api.pack('films')].filter(Boolean) : [];
const speech = on(S.speech) ? api.pack('speech-' + api.lang) : null, sounds = on(S.sounds) ? api.pack('sounds') : null, music = on(S.music) ? api.pack('music') : null;

// ---- colours ----
// The game shows 256 colours at a time and every picture on the disc uses the same ones; the free
// pictures each have their own. With free pictures everywhere, the set gets a palette made for it. Mixed
// with the disc's pictures, the free ones are drawn in the colours of the disc.
const STATIC = [[0, 0, 0], [128, 0, 0], [0, 128, 0], [128, 128, 0], [0, 0, 128], [128, 0, 128], [0, 128, 128], [192, 192, 192], [192, 220, 192], [166, 202, 240]];
const STATIC2 = [[255, 251, 240], [160, 160, 164], [128, 128, 128], [255, 0, 0], [0, 255, 0], [255, 255, 0], [0, 0, 255], [255, 0, 255], [0, 255, 255], [255, 255, 255]];
const bmp = (b) => { const d = new DataView(b.buffer, b.byteOffset, b.length); return { off: d.getUint32(10, true), pal: 14 + d.getUint32(14, true), w: d.getInt32(18, true), h: Math.abs(d.getInt32(22, true)), bits: d.getUint16(28, true), n: d.getUint32(46, true) || 256 }; };
let target = null, black = 0, white = 255;
function palette(original) {
  if (target) return target;
  if (S.pictures === 'all') {
    const p = pics.read('PALETTE.BIN'); target = [...STATIC]; for (let i = 0; i < 236; i++) target.push([p[i * 3], p[i * 3 + 1], p[i * 3 + 2]]); target.push(...STATIC2);
  } else {
    const o = original(); if (!o) return null; const h = bmp(o); target = [];
    for (let i = 0; i < 256; i++) target.push([o[h.pal + i * 4 + 2], o[h.pal + i * 4 + 1], o[h.pal + i * 4]]);
  }
  black = target.findIndex((c) => c[0] + c[1] + c[2] === 0); white = target.findIndex((c) => c[0] + c[1] + c[2] === 765);
  return target;
}
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
function nearest(r, g, b) {
  let best = 0, bd = 1e9;
  for (let i = 0; i < 256; i++) { const c = target[i], d = (r - c[0]) ** 2 * 0.3 + (g - c[1]) ** 2 * 0.59 + (b - c[2]) ** 2 * 0.11; if (d < bd) { bd = d; best = i; } }
  return best;
}
function recolour(b, name, original) {
  const h = bmp(b); if (h.bits !== 8 || !palette(original)) return b;
  const at = 54 + 1024, stride = (h.w + 3) & ~3;
  const o = new Uint8Array(at + stride * h.h), d = new DataView(o.buffer);
  o.set(b.subarray(0, 54)); d.setUint32(2, o.length, true); d.setUint32(10, at, true); d.setUint32(14, 40, true); d.setUint32(30, 0, true); d.setUint32(34, stride * h.h, true); d.setUint32(46, 256, true); d.setUint32(50, 0, true);
  for (let i = 0; i < 256; i++) { o[54 + i * 4] = target[i][2]; o[55 + i * 4] = target[i][1]; o[56 + i * 4] = target[i][0]; }
  // a light ordered dither hides the steps between the colours; letters and masks stay as they are
  const amount = name === 'FONT.BMP' ? 0 : S.pictures === 'all' ? 10 : 22, map = new Int16Array(256 * 16).fill(-1);
  for (let y = 0; y < h.h; y++) for (let x = 0, i = h.off + y * stride, j = at + y * stride; x < h.w; x++, i++, j++) {
    const k = b[i] * 16 + BAYER[(y & 3) * 4 + (x & 3)]; let v = map[k];
    if (v < 0) {
      const p = h.pal + b[i] * 4, R = b[p + 2], G = b[p + 1], B = b[p], s = R + G + B, t = ((k & 15) / 16 - 0.47) * amount;
      v = map[k] = s === 0 ? black : s === 765 ? white : nearest(R + t, G + t, B + t);
    }
    o[j] = v;
  }
  return o;
}

// ---- files ----
const done = new Map();          // the game opens many pictures again and again
const last = (p) => p.slice(p.lastIndexOf('\\') + 1);
api.onFile((drive, path, original) => {
  const p = path.replace(/^HOLIDAY\\/, ''), name = last(p);
  if (pics) {
    const m = /^(GRAFIK|UPGRADE)\\[^\\]+\.BMP$/.exec(p);
    if (m && wants(name) && pics.has(p)) {
      if (!done.has(p)) done.set(p, recolour(pics.read(p), name, () => base(original)));
      return done.get(p);
    }
    // the colours of the whole set must match, also where the set has no picture of its own
    if (/^DATA\\[^\\]+\.DAT$/.test(p)) {
      const part = pics.has('ISLAND/' + name) ? 'island' : pics.has('WINDOWS/' + name) ? 'windows' : '';
      if (part && (S.pictures === 'all' || S.pictures === part)) return pics.read(part.toUpperCase() + '/' + name);
    }
  }
  if (/^FILM(HI|LO)\\/.test(p)) for (const f of films) if (f.has('FILMHI/' + name)) return f.read('FILMHI/' + name);
  const voice = api.lang === 'de' ? p.replace('SPRACHE', 'SPRADEU') : p;     // the extended game always asks for SPRACHE
  if (speech && /^SPRA(CHE|DEU)[123]\\/.test(p) && speech.has(voice)) return speech.read(voice);
  if (sounds && /^SOUND(LO)?\\/.test(p) && sounds.has('SOUND/' + name)) return sounds.read('SOUND/' + name);
  if (music && /^MUSIK\\/.test(p) && music.has(p)) return music.read(p);
});
// the colours of the disc: any of its game pictures has them
const base = (original) => original();

for (const [k, want, have] of [['pictures', S.pictures !== 'original', pics], ['films', on(S.films), films.length], ['speech', on(S.speech), speech], ['sounds', on(S.sounds), sounds], ['music', on(S.music), music]])
  if (want) api.log(k + (have ? ': free' : ': not downloaded, using the disc'));
