import * as fs from 'fs';
import * as path from 'path';
import * as zlib from 'zlib';
import { Win16 } from '../win16/win16';
import { MemFS } from '../win16/vfs';
import { openISO, openMDS, openCUE, openFolder, Disc, ByteSource } from '../assets/disc';
import { unzipSync } from 'fflate';
import { ZipReader } from '../assets/zip';
import { buildInstall, DiscFS } from '../assets/install';
import { makeGerman, GermanFS } from '../assets/extended';
import { ModRuntime } from '../mods/runtime';
import type { ActiveMod } from '../mods/types';
import type { Platform, InputEvent } from '../win16/platform';
import { CPUFault } from '../core/cpu';

function png(rgba: Uint8Array, w: number, h: number): Buffer {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(raw, y * (w * 4 + 1) + 1); }
  const chunk = (t: string, d: Buffer) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(t, 4); d.copy(b, 8); const crc = zlib.crc32(Buffer.concat([Buffer.from(t), d])); b.writeUInt32BE(crc >>> 0, 8 + d.length); return b; };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

function addDir(fsys: MemFS, dir: string, prefix: string) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) addDir(fsys, p, prefix + e.name + '\\'); else fsys.add(prefix + e.name, new Uint8Array(fs.readFileSync(p)));
  }
}

const args = process.argv.slice(2);
if (args.includes('--fixedClock')) (globalThis as any).__fixedClock = true;
const opt = (k: string, d = '') => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const langOpt = opt('lang', 'en');
if (args.includes('--asDebug')) (globalThis as any).__asDebug = true;
if (opt('stackDos')) (globalThis as any).__stackDos = parseInt(opt('stackDos'), 16);
if (opt('stackFor')) { (globalThis as any).__stackFor = opt('stackFor'); (globalThis as any).__stackOnce = args.includes('--once'); }
const maxMs = parseInt(opt('ms', '20000'));
const outDir = opt('out', 'shots');
fs.mkdirSync(outDir, { recursive: true });
let rtRef: any = null;
const script: { at: number; ev: InputEvent }[] = opt('script') ? JSON.parse(fs.readFileSync(opt('script'), 'utf8')) : [];

let sliceI0 = 0; let virtTime = 0; let waitTotal = 0; let lastReport = 0; let lastWait = 0; let lastInstr = 0; // virtual clock in ms, advanced by wait() and per-instruction
const events: InputEvent[] = [];
let lastFrame: Uint8Array | null = null; let lastW = 640, lastH = 480;
const shotEvery = parseInt(opt('shotEvery', '2000')); let nextShot = Math.max(shotEvery, parseInt(opt('shotFrom', '0')));
const shotCrop = opt('shotCrop') ? opt('shotCrop').split(',').map(Number) : null;
const logLines: string[] = [];
const platform: Platform = {
  // inside a slice the clock runs on with the instructions, so a loop that waits for the clock within
  // one call into the game (an animation drawn in a message handler) still ends
  now: () => virtTime + Math.max(0, ((globalThis as any).__cpuI?.() ?? 0) - sliceI0) / 20000,
  wait: (ms) => { virtTime += Math.max(ms, 1); waitTotal += Math.max(ms, 1); if (virtTime > maxMs) { (globalThis as any).W?.exit(0); } },
  // script events of type "modcmd" ({ type: 'modcmd', mod: 'cheats', cmd: 1, arg: 0 }) go to the mod's script like the F9 menu's
  pollEvents: () => { while (script.length && script[0].at <= virtTime) { const ev: any = script.shift()!.ev; if (ev.type === 'modcmd') { const i = (rtRef?.mods || []).findIndex((m: any) => m.manifest.id === ev.mod); rtRef?.pendingCommands.push([i, ev.cmd, ev.arg | 0]); rtRef?.deliverCommands(); } else events.push(ev); } return events.splice(0); },
  present: (rgba, w, h) => { lastFrame = rgba; lastW = w; lastH = h; const vt = platform.now(); if (vt >= nextShot) { if (shotCrop) { const [cx, cy, cw, ch] = shotCrop; const c = new Uint8Array(cw * ch * 4); for (let y = 0; y < ch; y++) c.set(rgba.subarray(((cy + y) * w + cx) * 4, ((cy + y) * w + cx + cw) * 4), y * cw * 4); fs.writeFileSync(path.join(outDir, `t${String(Math.floor(vt)).padStart(7, '0')}.png`), png(c, cw, ch)); } else fs.writeFileSync(path.join(outDir, `t${String(Math.floor(vt)).padStart(7, '0')}.png`), png(rgba, w, h)); nextShot = vt + shotEvery; } },
  setCursor: () => {},
  messageBox: (t, c, ty) => { console.log(`MESSAGEBOX [${c}] ${t} type=${ty}`); const k = ty & 0xf; return k === 0 ? 1 : k === 4 ? 7 : k === 2 ? 3 : 2; },
  log: (s) => { logLines.push(s); if (!opt('quiet')) console.log(s); },
  audio: { playPCM: (ch, pcm, rate, loop) => { if (args.includes('--audiolog')) console.log(`audio ch${ch} ${pcm.length} @${rate} loop=${loop}`); }, stopChannel: () => {}, isPlaying: () => false, setMasterVolume: () => {} },
  midi: { play: (d) => console.log(`MIDI play ${d.length} bytes`), stop: () => {}, pause: () => {}, resume: () => {}, isPlaying: () => true, positionMs: () => 0, lengthMs: () => 120000, setVolume: () => {} },
  cd: null,
};

const loadModDir = (dir: string, settings: Record<string, any> = {}): ActiveMod => {
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'mod.json'), 'utf8'));
  const files: { path: string; data: Uint8Array }[] = [];
  const walk = (d: string, pre: string) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.isDirectory()) walk(path.join(d, e.name), pre + e.name + '/'); else files.push({ path: pre + e.name, data: new Uint8Array(fs.readFileSync(path.join(d, e.name))) }); } };
  walk(dir, '');
  const s: Record<string, any> = {}; for (const st of manifest.settings || []) s[st.key] = st.default; Object.assign(s, settings);
  // downloaded parts: --packs <folder with <part>.zip files>
  const packs: Record<string, ZipReader> = {};
  if (opt('packs')) for (const d of manifest.downloads || []) { const f = path.join(opt('packs'), d.url.split('/').pop()!); if (!fs.existsSync(f)) continue; const fd = fs.openSync(f, 'r'); packs[d.id] = new ZipReader({ size: fs.fstatSync(fd).size, read: (o, l) => { const b = Buffer.alloc(Math.min(l, fs.fstatSync(fd).size - o)); fs.readSync(fd, b, 0, b.length, o); return new Uint8Array(b); } }); }
  return { manifest, files, settings: s, packs };
};
const modList: ActiveMod[] = opt('mods') ? opt('mods').split(/,(?![^{]*})/).map(m => { const i = m.indexOf('='); const id = i < 0 ? m : m.slice(0, i), js = i < 0 ? '' : m.slice(i + 1); return loadModDir(path.join('web/mods', id), js ? JSON.parse(js) : {}); }) : [];
// one setting from a file: --setfile scenarios.start=scenario.json
if (opt('setfile')) { const [k, f] = opt('setfile').split('='), [id, key] = k.split('.'); const m = modList.find((x) => x.manifest.id === id); if (m) m.settings[key] = fs.readFileSync(f, 'utf8'); }
const res = opt('res', '640x480').split('x').map(Number);
let rt: ModRuntime | null = null;
let C: MemFS; let Dfs: any; let lang = 'en';
if (opt('disc')) {
  const dp = opt('disc');
  const fileSrc = (p: string): ByteSource => { const fd = fs.openSync(p, 'r'); const size = fs.fstatSync(fd).size; return { size, read: (o, l) => { const b = Buffer.alloc(Math.max(0, Math.min(l, size - o))); fs.readSync(fd, b, 0, b.length, o); return new Uint8Array(b.buffer, b.byteOffset, b.length); } }; };
  let disc: Disc;
  if (dp.toLowerCase().endsWith('.mds')) disc = openMDS(new Uint8Array(fs.readFileSync(dp)), fileSrc(dp.replace(/\.mds$/i, '.mdf')));
  else if (dp.toLowerCase().endsWith('.cue')) disc = openCUE(fs.readFileSync(dp, 'utf8'), (n) => { const f = path.join(path.dirname(dp), n.replace(/^.*[\\/]/, '')); return fs.existsSync(f) ? fileSrc(f) : null; });
  else if (dp.toLowerCase().endsWith('.zip')) { const z = unzipSync(new Uint8Array(fs.readFileSync(dp))); disc = openFolder(Object.entries(z).map(([p, d]) => ({ path: p, size: d.length, read: () => d })))!; }
  else if (fs.statSync(dp).isDirectory()) { const ents: { path: string; size: number; read: () => Uint8Array }[] = []; const walk = (d: string, pre: string) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f, pre + e.name + '/'); else ents.push({ path: pre + e.name, size: fs.statSync(f).size, read: () => new Uint8Array(fs.readFileSync(f)) }); } }; walk(dp, ''); disc = openFolder(ents)!; }
  else disc = openISO(fileSrc(dp));
  const t0 = Date.now();
  const inst = buildInstall(disc);
  console.log(`install built in ${Date.now() - t0}ms lang=${inst.lang} files=${inst.C.files.size} tracks=${disc.tracks.map(t => `${t.num}${t.audio ? 'A' : 'D'}:${t.sectors}`).join(',')}`);
  Dfs = new DiscFS(disc);
  if (opt('german')) { const de = openISO(fileSrc(opt('german'))); makeGerman(inst, de); Dfs = new GermanFS(Dfs, new DiscFS(de)); }   // German extended edition
  C = inst.C; lang = inst.lang;
  if (opt('lsD')) { for (const k of [...disc.files.keys()].filter((k: string) => k.includes(opt('lsD')))) console.log('D:', k); process.exit(0); }
  if (opt('lsC')) { for (const k of [...inst.C.files.keys()].filter((k) => k.includes(opt('lsC')))) console.log('C:', k); process.exit(0); }
  if (opt('catC')) { const d = inst.C.read(opt('catC')); fs.writeFileSync('/tmp/catC.bin', d!); console.log('wrote /tmp/catC.bin', d!.length); process.exit(0); }
  if (opt('cat')) { const d = (Dfs as any).read(opt('cat')); if (!d) { console.log('not found'); process.exit(1); } fs.writeFileSync('/tmp/cat.bin', d); console.log('wrote /tmp/cat.bin', d.length); process.exit(0); }
} else {
  console.error('usage: harness --disc <image.iso|image.mds|image.cue> [--ms N] [--script input.json] [--mods id[=json],...] [--out dir]');
  process.exit(2);
}
rt = new ModRuntime(modList, lang, (s) => console.log(s), opt('host') ? { w: +opt('host').split('x')[0], h: +opt('host').split('x')[1] } : undefined);
rtRef = rt; if (opt('toui')) rt.toUI = (d: any) => console.log('TOUI ' + JSON.stringify(d));
for (const [p, d] of rt.overlayHD) C.add('HOLIDAY\\' + p, d);
if (opt('writes')) { const wd = opt('writes'); C.onWrite = (p: string, d: Uint8Array | null) => { const f = path.join(wd, p.replace(/\\/g, '/')); fs.mkdirSync(path.dirname(f), { recursive: true }); if (d) fs.writeFileSync(f, d); else if (fs.existsSync(f)) fs.unlinkSync(f); }; }
if (opt('restore')) { const rd = opt('restore'); const walk = (d: string, pre: string) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.isDirectory()) walk(path.join(d, e.name), pre + e.name + '\\'); else C.add(pre + e.name, new Uint8Array(fs.readFileSync(path.join(d, e.name)))); } }; walk(rd, ''); }
const scr = rt.screen || { w: res[0], h: res[1] };
const w = new Win16(platform, { screenW: scr.w, screenH: scr.h }); (globalThis as any).W = w;
w.vfs.mount('D', rt.wrapFS('D', Dfs));
w.vfs.mount('C', C);
w.vfs.curDrive = 'C'; w.vfs.curDir.set('C', 'HOLIDAY');
w.traceFiles = args.includes('--files'); w.traceDos = args.includes('--dos'); w.m.apiTrace = args.includes('--api'); w.traceMCI = args.includes('--mci'); w.traceFree = args.includes('--free');
const exe = C.read('HOLIDAY\\HOLIDAY.EXE')!;
if (args.includes('--input')) w.user.inputTrace = (s) => console.log(`t=${virtTime | 0} input: ${s}`);
rt.attach(w);
w.load('C:\\HOLIDAY\\HOLIDAY.EXE', exe);
rt.applyLoad();
w.begin();
if (opt('gdiStart')) (w.gdi as any).nextH = parseInt(opt('gdiStart'), 16); // test GDI handle wrap-around
const cpu = w.m.cpu;
const t0 = Date.now();
if (opt('bp')) {
  const bps = opt('bp').split(',').map(x => { const [sg, off, name] = x.split(':'); return { sel: w.mainModule.segSels[+sg - 1], off: parseInt(off, 16), name: name || x }; });
  cpu.trace = (c) => { for (const b of bps) if (c.cs === b.sel && c.ip === b.off) { const retIp = c.stk16(0), retCs = c.stk16(2); const seg = w.mainModule.segSels.indexOf(retCs) + 1; console.log(`BP ${b.name} t=${virtTime | 0} from ${seg}:${retIp.toString(16)} args=${[4, 6, 8, 10].map(o => c.stk16(o).toString(16)).join(',')}`); } };
}
if (opt('watch')) {
  const ws = opt('watch').split(':'); const wsel = ws.length > 1 ? parseInt(ws[0], 16) : 0, woff = parseInt(ws[ws.length - 1], 16); let wa = -1; const lin = () => { try { return w.m.mem.lin(wsel || w.mainModule.autoDS, woff); } catch { return -1; } }; let last = -1, pcs = 0, pip = 0; const prev = cpu.trace;
  cpu.trace = (c) => { if (prev) prev(c); if (wa < 0) { wa = lin(); if (wa < 0) return; last = w.m.mem.r16(wa); } const v = w.m.mem.r16(wa); if (v !== last) { console.log(`WATCH ${opt('watch')} ${last.toString(16)} -> ${v.toString(16)} t=${virtTime | 0} after seg${w.mainModule.segSels.indexOf(pcs) + 1}:${pip.toString(16)} (cs=${pcs.toString(16)})`); last = v; } pcs = c.cs; pip = c.ip; };
}
let lastStepTime = 0;
const longest = { ms: 0, instr: 0 };
if (opt('memdump')) process.on('exit', () => { fs.writeFileSync(opt('memdump'), w.m.mem.u8); const segs = w.mainModule.segSels.map((s: number, i: number) => `${i + 1}:${s.toString(16)}:${w.m.mem.lin(s, 0).toString(16)}`); const ldt: string[] = []; for (let sl = 7; sl < 0x10000; sl += 8) { const d = w.m.mem.getDesc(sl); if (d) ldt.push(`${sl.toString(16)} ${d.base.toString(16)} ${(d.limit + 1).toString(16)}`); }
  fs.writeFileSync(opt('memdump') + '.segs', segs.join('\n') + `\nDS ${w.mainModule.autoDS.toString(16)} ${w.m.mem.lin(w.mainModule.autoDS, 0).toString(16)}\n`); fs.writeFileSync(opt('memdump') + '.ldt', ldt.join('\n')); });
process.on('exit', () => { if (longest.ms > 500) console.log(`longest slice ${longest.ms.toFixed(0)}ms, ${(longest.instr / 1e6).toFixed(1)}M instr = ${(longest.instr / longest.ms / 1e3).toFixed(1)}M instr/s`); });
const prof = new Map<number, number>(); let profOn = false;
if (opt('profFrom')) {
  const prev = cpu.trace;
  const ops = new Float64Array(512); const u8 = w.m.mem.u8;
  cpu.trace = (c) => { if (prev) prev(c); if (profOn) { const k = (c.cs << 16) | (c.ip & 0xffc0); prof.set(k, (prof.get(k) || 0) + 1); let a = c.sb[1] + c.ip, o = u8[a]; while (o === 0x26 || o === 0x2e || o === 0x36 || o === 0x3e || o === 0x66 || o === 0x67 || o === 0xf3 || o === 0xf2) o = u8[++a]; ops[o === 0x0f ? 256 + u8[a + 1] : o]++; } };
  process.on('exit', () => { const t = ops.reduce((a, b) => a + b, 0); console.log('OPS ' + [...ops.keys()].sort((a, b) => ops[b] - ops[a]).slice(0, 40).map((k) => (k >= 256 ? '0f' + (k - 256).toString(16) : k.toString(16)) + ':' + (ops[k] / t * 100).toFixed(1)).join(' ')); });
  process.on('exit', () => {
    const tot = [...prof.values()].reduce((a, b) => a + b, 0); console.log(`PROF ${(tot / 1e6).toFixed(1)}M instr sampled`);
    for (const [k, v] of [...prof.entries()].sort((a, b) => b[1] - a[1]).slice(0, 40)) { const cs = k >>> 16, seg = w.mainModule.segSels.indexOf(cs) + 1; console.log(`  ${(v / tot * 100).toFixed(1)}% ${seg ? 'seg' + seg : 'cs' + cs.toString(16)}:${(k & 0xffff).toString(16)}`); }
  });
}
try {
  while (!w.exited && virtTime < maxMs) {
    if (opt('corruptAt') && virtTime >= parseInt(opt('corruptAt')) && !(globalThis as any).corrupted) { (globalThis as any).corrupted = 1; const a = w.m.mem.lin(w.mainModule.autoDS, 0x7804); console.log('corrupting, old sel', w.m.mem.r16(a).toString(16)); w.m.mem.w16(a, 0x3ff7); }
    if (opt('fixAt') && virtTime >= parseInt(opt('fixAt')) && (globalThis as any).corrupted === 1) { (globalThis as any).corrupted = 2; }
    if (opt('apiFrom') && virtTime >= +opt('apiFrom') && !w.m.apiTrace) { w.m.apiTrace = true; (globalThis as any).__bltDbg = true; console.log('API TRACE ON segs ' + w.mainModule.segSels.map((s: number, i: number) => (i + 1) + '=' + s.toString(16)).join(' ')); }
    if (opt('profFrom')) profOn = virtTime >= +opt('profFrom') && virtTime < +opt('profTo', '1e12');
    const sl0 = performance.now(), si0 = cpu.icount; sliceI0 = si0; (globalThis as any).__cpuI = () => cpu.icount;
    if (!w.runSlice(10000)) break;
    { const d = performance.now() - sl0; if (d > longest.ms) { longest.ms = d; longest.instr = cpu.icount - si0; } }
    rt.tick(virtTime);
    if (opt('traceFrom') && virtTime >= +opt('traceFrom')) console.log(`slice t=${virtTime} took ${(performance.now() - sl0).toFixed(0)}ms cs=${cpu.cs.toString(16)} ip=${cpu.ip.toString(16)} recent ${w.m.callHistory.slice(-4).join(' ')}`);
    virtTime += 0.5; // ~20M instr/s virtual speed
    if (opt('fitAt') && virtTime >= parseInt(opt('fitAt')) && !(globalThis as any).fitted) {
      for (const t of w.user.tops) if (t.cls.name === 'THauptschirm' && (t.style & 0x10000000)) { (globalThis as any).fitted = 1; w.user.setPos(t, 0, 0, 0, w.screenW, w.screenH, 0x14); const a = w.m.mem.lin(w.mainModule.autoDS, 0x12bc); if (opt('viewW')) { w.m.mem.w16(a, +opt('viewW')); w.m.mem.w16(a + 2, +opt('viewH')); } console.log('fitted main window'); }
    }
    if (args.includes('--perf') && virtTime - lastReport >= 5000) { const busy = 1 - (waitTotal - lastWait) / (virtTime - lastReport); console.log(`perf t=${(virtTime / 1000) | 0}s busy=${(busy * 100).toFixed(0)}% instr/s(virtual)=${((cpu.icount - lastInstr) / ((virtTime - lastReport) / 1000) / 1e6).toFixed(1)}M`); lastReport = virtTime; lastWait = waitTotal; lastInstr = cpu.icount; }
    if (cpu.halted) break;
  }
} catch (e: any) {
  console.log('FAULT:', e.message);
  console.log('at', cpu.cs.toString(16), cpu.curInstIp.toString(16), 'ax', cpu.ax.toString(16), 'bx', cpu.bx.toString(16), 'cx', cpu.cx.toString(16), 'dx', cpu.dx.toString(16), 'si', cpu.si.toString(16), 'di', cpu.di.toString(16), 'ds', cpu.ds.toString(16), 'es', cpu.es.toString(16), 'ss:sp', cpu.ss.toString(16), cpu.sp.toString(16), 'bp', cpu.bp.toString(16));
  const segIdx = w.mainModule.segSels.indexOf(cpu.cs); console.log('segment#', segIdx + 1);
  const dump = (sel: number, off: number, n = 64) => { try { const a = w.m.mem.lin(sel, off); const d = w.m.mem.getDesc(sel); console.log(`dump ${sel.toString(16)}:${off.toString(16)} base=${d?.base.toString(16)} lim=${d?.limit.toString(16)}`, Buffer.from(w.m.mem.u8.subarray(a, a + n)).toString('hex'), JSON.stringify(Buffer.from(w.m.mem.u8.subarray(a, a + n)).toString('latin1'))); } catch (e) { console.log('dump fail', sel.toString(16)); } };
  dump(cpu.es, cpu.di); dump(cpu.ds, 0x4840, 32); for (const [i, s] of w.mainModule.segSels.entries()) if (s === cpu.es) console.log('es is segment', i + 1);
  (globalThis as any).dump = dump;
  console.log('recent API:', w.m.callHistory.slice(-30).join(' '));
  if (!(e instanceof CPUFault)) console.log(e.stack);
}
if (opt('dumpds')) { const [o, n] = opt('dumpds').split(',').map(x => parseInt(x, 16)); const a = w.m.mem.lin(w.mainModule.autoDS, o); const r: string[] = []; for (let i = 0; i < n; i++) { const e = a + i * 10; r.push(`${i}: flag=${w.m.mem.r16(e)} L=${(w.m.mem.r16(e + 2) << 16) >> 16} T=${(w.m.mem.r16(e + 4) << 16) >> 16} W=${w.m.mem.r16(e + 6)} H=${w.m.mem.r16(e + 8)}`); } console.log(r.join('\n')); }
if (args.includes('--bitmaps')) { for (const [h, o] of w.gdi.objs) if (o.type === 'bitmap' && o.surf && o.surf.w >= 400) console.log('bitmap', h.toString(16), o.surf.w, 'x', o.surf.h); }
if (opt('find')) { const needle = Buffer.from(opt('find'), 'latin1'); const u8 = w.m.mem.u8; let n = 0; for (let i = 0; i < u8.length - needle.length && n < 20; i++) { let ok = true; for (let j = 0; j < needle.length; j++) if (u8[i + j] !== needle[j]) { ok = false; break; } if (ok) { n++; console.log(`FIND ${opt('find')} at lin ${i.toString(16)} prev=${Buffer.from(u8.subarray(i - 8, i)).toString('hex')}`); } } }
if (opt('dump')) for (const d of opt('dump').split(',')) { const [sel, off, len] = d.split(':').map((x: string) => x === 'DS' ? w.mainModule.autoDS : parseInt(x, 16)); const a = w.m.mem.lin(sel, off); const b = w.m.mem.u8.subarray(a, a + len); console.log(`DUMP ${d}: ${Buffer.from(b).toString('hex').replace(/(..)/g, '$1 ')}\n  ${Buffer.from(b).toString('latin1').replace(/[^\x20-\x7e]/g, '.')}`); }
console.log(`done: virt ${virtTime | 0}ms real ${Date.now() - t0}ms instr ${cpu.icount} exited=${w.exited}`);
const dumpWnd = (wd: any, ind: string) => { console.log(`${ind}${wd.h.toString(16)} ${wd.cls.name} "${wd.text}" ${wd.x},${wd.y} ${wd.w}x${wd.h_} style=${(wd.style>>>0).toString(16)} ex=${wd.ex.toString(16)} vis=${(wd.style & 0x10000000)?1:0}`); for (const c of wd.children) dumpWnd(c, ind + '  '); };
if (args.includes('--wnds')) for (const t of w.user.tops) dumpWnd(t, '');
if (lastFrame) fs.writeFileSync(path.join(outDir, 'last.png'), png(lastFrame, lastW, lastH));
