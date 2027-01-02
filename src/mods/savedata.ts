// Mods' data at the end of a saved game: JSON, its length (4 bytes) and this mark. The original game ignores it.
const SAVE_MARK = new TextEncoder().encode('SUNBURN1');
export const SAVE_MIN = 400000;
export function splitSave(d: Uint8Array): { size: number; extra: Record<string, any> | null } {
  const n = d.length, m = n - SAVE_MARK.length; if (m < 4 || SAVE_MARK.some((c, i) => d[m + i] !== c)) return { size: n, extra: null };
  const len = new DataView(d.buffer, d.byteOffset + m - 4, 4).getUint32(0, true), from = m - 4 - len; if (from < 0) return { size: n, extra: null };
  try { return { size: from, extra: JSON.parse(new TextDecoder().decode(d.subarray(from, from + len))) }; } catch { return { size: n, extra: null }; }
}
export function joinSave(d: Uint8Array, extra: Record<string, any>): Uint8Array {
  const j = new TextEncoder().encode(JSON.stringify(extra)), out = new Uint8Array(d.length + j.length + 4 + SAVE_MARK.length);
  out.set(d); out.set(j, d.length); new DataView(out.buffer).setUint32(d.length + j.length, j.length, true); out.set(SAVE_MARK, d.length + j.length + 4); return out;
}
