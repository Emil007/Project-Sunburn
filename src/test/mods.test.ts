// "Every change is a mod": with everything switched off, nothing of ours may run in the game. Run: npm test
import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { ModManifest } from '../mods/types';

const store = new Map<string, string>(), g = globalThis as any;
g.localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } };
g.window = new EventTarget();
const list: ModManifest[] = fs.readdirSync('web/mods').sort().filter((d) => fs.existsSync(`web/mods/${d}/mod.json`)).map((d) => ({ ...JSON.parse(fs.readFileSync(`web/mods/${d}/mod.json`, 'utf8')), files: fs.readdirSync(`web/mods/${d}`) }));
g.fetch = async (u: string) => ({ ok: true, json: async () => list, arrayBuffer: async () => new ArrayBuffer(0), url: u });

const { applyPreset, buildActive, enabledMods, loadCatalogue, modState, setEnabled } = await import('../platform/mods');
const { ModRuntime } = await import('../mods/runtime');
const ids = () => enabledMods('en').map((e) => e.manifest.id);
const old = async (enabled: Record<string, boolean>, extra: Record<string, string> = {}) => {      // a player who comes from 1.18.0
  store.clear(); for (const [k, v] of Object.entries(extra)) store.set(k, v);
  Object.assign(modState, { initialized: true, enabled, settings: {}, seen: list.map((m) => m.id).filter((i) => i !== 'touch'), rev: undefined }); await loadCatalogue();
};
let n = 0; const test = async (name: string, fn: () => unknown) => { await fn(); n++; console.log('ok  ' + name); };

await test('first start: the recommended mods, the cheat menu and the scenarios among them', async () => {
  await loadCatalogue(); for (const m of list) assert.equal(!!modState.enabled[m.id], !!m.recommended, m.id);
  assert(ids().includes('cheats') && ids().includes('scenarios') && ids().includes('touch'));
});
await test('"Original": not a single mod, also none of those under Settings', async () => {
  applyPreset('original'); assert.deepEqual(ids(), []); for (const l of ['en', 'de', 'dx']) assert.deepEqual(await buildActive(l), []);
  await loadCatalogue(); assert.deepEqual(ids(), [], 'still nothing after the next start');
});
await test('no mods: nothing hooks into the game', () => {
  const rt = new ModRuntime([], 'en', () => {}) as any, fsys = {};
  for (const k of ['fileHooks', 'loadHooks', 'tickHooks', 'apiWraps', 'startHooks', 'saveHooks', 'drawHooks', 'inputFilters']) assert.equal(rt[k].length, 0, k);
  assert.equal(rt.overlayHD.size + rt.overlayCD.size + rt.commandHooks.size, 0); assert.equal(rt.screen, null); assert.deepEqual(rt.compositor, {}); void fsys;
});
await test('hidden helpers load only for the mods that ask for them, and before them', () => {
  const asked = new Set(list.flatMap((m) => m.requires || []));
  for (const m of list) { if (m.hidden) assert(asked.has(m.id) && !m.recommended, `${m.id} is hidden, but no mod requires it`); for (const r of m.requires || []) assert(list.some((x) => x.id === r), r); }
  for (const m of list.filter((x) => x.requires)) { applyPreset('original'); setEnabled(m.id, true); const on = ids(); assert.deepEqual([...on].sort(), [m.id, ...m.requires!].sort()); for (const r of m.requires!) assert(on.indexOf(r) < on.indexOf(m.id)); }
  applyPreset('original'); modState.enabled['island-model'] = true; assert.deepEqual(ids(), []);
});
await test('update from 1.18.0: players with mods keep the cheat menu and the scenarios', async () => { await old({ zoom: true, bugfixes: true }); assert.deepEqual(ids().sort(), ['bugfixes', 'cheats', 'game-clock', 'scenarios', 'touch', 'zoom']); });
await test('update from 1.18.0: "Original" stays original', async () => {
  await old({ bugfixes: true, zoom: false }); assert.deepEqual(ids(), ['bugfixes']);
  setEnabled('zoom', true); await loadCatalogue(); assert(!ids().includes('cheats') && !ids().includes('scenarios'), 'and switching one mod on brings no others');
});
await test('update from 1.18.0: own scenarios are not hidden away', async () => { await old({}, { 'hi.scenarios': '[{"id":"a"}]' }); assert.deepEqual(ids(), ['scenarios']); });
console.log(`${n} tests passed`);
