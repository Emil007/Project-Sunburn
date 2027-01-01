// Reads single files out of a .zip without loading or unpacking the whole archive.
import { inflateSync } from 'fflate';
import type { ByteSource } from './disc';

export class ZipReader {
  private entries = new Map<string, { name: string; method: number; csize: number; size: number; off: number }>();
  constructor(private src: ByteSource) {
    const tail = src.read(Math.max(0, src.size - 65557), 65557); const u16 = (b: Uint8Array, o: number) => b[o] | (b[o + 1] << 8); const u32 = (b: Uint8Array, o: number) => (u16(b, o) | (u16(b, o + 2) << 16)) >>> 0;
    let e = tail.length - 22; while (e >= 0 && u32(tail, e) !== 0x06054b50) e--;
    if (e < 0) throw new Error('not a zip file');
    const dir = src.read(u32(tail, e + 16), u32(tail, e + 12));
    for (let p = 0, n = u16(tail, e + 10); n > 0 && p + 46 <= dir.length && u32(dir, p) === 0x02014b50; n--) {
      const nl = u16(dir, p + 28), name = new TextDecoder().decode(dir.subarray(p + 46, p + 46 + nl));
      if (!name.endsWith('/')) this.entries.set(name.toUpperCase(), { name, method: u16(dir, p + 10), csize: u32(dir, p + 20), size: u32(dir, p + 24), off: u32(dir, p + 42) });
      p += 46 + nl + u16(dir, p + 30) + u16(dir, p + 32);
    }
  }
  list(): string[] { return [...this.entries.values()].map((e) => e.name); }
  has(path: string) { return this.entries.has(path.replace(/\\/g, '/').toUpperCase()); }
  read(path: string): Uint8Array | null {
    const e = this.entries.get(path.replace(/\\/g, '/').toUpperCase()); if (!e) return null;
    const h = this.src.read(e.off, 30); const at = e.off + 30 + (h[26] | (h[27] << 8)) + (h[28] | (h[29] << 8));
    const raw = this.src.read(at, e.csize);
    if (e.method === 0) return raw.slice();
    if (e.method !== 8) throw new Error(`${e.name}: unsupported compression`);
    return inflateSync(raw, { out: new Uint8Array(e.size) });
  }
}
