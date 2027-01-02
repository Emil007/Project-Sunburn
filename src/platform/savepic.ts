// What a saved game tells about itself: a small picture of the island, and date, money and player.
// The file starts with a few settings and the players' names, then come the layers of the island
// (251 x 251 squares each): heights, ground, buildings, slopes, variants, owners. Date and money come from what the
// mod "scenarios" adds to every save (see src/mods/savedata.ts); older saves have only the picture and the name.
import { splitSave } from '../mods/savedata';

const N = 251, GRID = N * N, LAYERS = 4423, NAME = 0x946, EMPTY = 255, PALM = 12, TOURISTS = 36;
const COLOURS = [[230, 205, 160], [70, 185, 50], [64, 140, 215], [230, 205, 160], [150, 195, 105]];      // sand, grass, water, -, in between
const PLAYERS = [[120, 120, 120], [255, 235, 60], [255, 167, 0], [255, 40, 130], [190, 60, 255], [255, 140, 255], [0, 227, 227], [60, 90, 255], [40, 255, 140]];

export interface SaveInfo { player: string; year?: number; month?: number; day?: number; money?: number; scenario?: string }
export function saveInfo(d: Uint8Array): SaveInfo {
  const n = d[NAME]; let player = ''; if (n > 0 && n <= 30) for (let i = 1; i <= n; i++) player += String.fromCharCode(d[NAME + i]);
  const x = splitSave(d).extra?.scenarios; return { player: /^[^\x00-\x1f]*$/.test(player) ? player : '', ...(x?.now || {}), scenario: x?.scenario?.name };
}
export function savePicture(d: Uint8Array): HTMLCanvasElement | null {
  if (d.length < LAYERS + 6 * GRID) return null;
  const at = (layer: number, x: number, y: number) => d[LAYERS + layer * GRID + x * N + y], W = 2 * N, H = N + 24;
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); if (!g) return null;
  const img = g.createImageData(W, H), px = img.data;
  const dot = (x: number, y: number, [r, gr, b]: number[], f: number) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const o = (y * W + x) * 4; px[o] = r * f; px[o + 1] = gr * f; px[o + 2] = b * f; px[o + 3] = 255; };
  // seen from the south, like the game: back to front, so that hills cover what is behind them
  for (let s = 0; s < 2 * N - 1; s++) for (let x = Math.max(0, s - N + 1); x <= Math.min(s, N - 1); x++) {
    const y = s - x, h = at(0, x, y), ground = at(1, x, y), what = at(2, x, y), owner = at(5, x, y);
    let col = COLOURS[ground] || (ground >= 59 ? COLOURS[2] : [95, 95, 95]); if (!h) col = COLOURS[2];
    if (what === PALM) col = [35, 120, 35]; else if (owner && owner < 9) col = what === EMPTY ? [85, 85, 85] : PLAYERS[owner]; else if (what !== EMPTY && what !== TOURISTS) col = [200, 200, 200];
    const light = h && x && y ? 1 + Math.max(-0.25, Math.min(0.2, (at(0, x - 1, y) - h) * 0.12 + (h - at(0, x, y - 1)) * 0.06)) : 1, X = N + x - y, Y = (s >> 1) + 20 - h;
    for (let k = 0; k <= Math.min(3, h ? 2 : 1); k++) { dot(X, Y + k, col, k > 1 ? light * 0.8 : light); dot(X - 1, Y + k, col, k > 1 ? light * 0.8 : light); }
  }
  g.putImageData(img, 0, 0);
  // only the part with land, in the shape of the picture in the list
  let l = W, r = 0, t = H, b = 0; for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) if (at(0, x, y)) { const X = N + x - y, Y = ((x + y) >> 1) + 20; l = Math.min(l, X); r = Math.max(r, X); t = Math.min(t, Y - 16); b = Math.max(b, Y + 4); }
  if (r <= l) return c;
  const w = Math.min(W, Math.max(r - l + 24, (b - t + 16) * 16 / 9)), h = w * 9 / 16, out = document.createElement('canvas'); out.width = 288; out.height = 162; const q = out.getContext('2d')!; q.fillStyle = 'rgb(64,140,215)'; q.fillRect(0, 0, 288, 162); q.drawImage(c, (l + r - w) / 2, (t + b - h) / 2, w, h, 0, 0, 288, 162); return out;
}
