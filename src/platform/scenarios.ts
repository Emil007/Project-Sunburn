// Scenarios: made and kept on the start page, shared as a small file or a link, played by the mod "scenarios"
// (web/mods/scenarios). A scenario holds only settings; the island comes from the game itself, either made anew
// from a number (the same number gives the same island everywhere) or one of the maps on the player's CD.
import { deflateSync, inflateSync } from 'fflate';
import { modState, setEnabled } from './mods';
import { renderMods } from './modsui';
import { lucky, monday, shiftWeek, validWeek, weekly, weekOf } from './challenge';

export interface ScenarioEvent { type: 'storm' | 'quake' | 'oil' | 'money' | 'news'; year: number; month: number; amount?: number; text?: string }
export interface Scenario {
  v: 1; id: string; name: string; author: string; text: string; won: string;
  map: number;                                                                      // 0 a new island, 1-6 the maps of the game's own scenarios
  island: { type: number; hills: number; land: number; rivers: number; seed: number };
  level: number; rivals: number; year: number; years: number;                       // years 0: no time limit
  money: number; loan: number; limit: number; rivalMoney: number;                   // in the game's own units (1 = 4 pounds = 10 marks)
  disasters: boolean; auctions: boolean; unlocks: 'normal' | 'all' | 'none'; ban: number[];
  events: ScenarioEvent[]; film: number;
  goal: { worth?: number; guests?: number; rivals?: boolean; reputation?: number; own?: [number[], number][] };
  score?: 'worth' | 'guests'; week?: string;                                        // the challenge of the week: what counts at the end
}

// what can be built: kinds that belong together (the same building turned), English and German label
type Kind = [number[], string, string];
export const KINDS: [string, string, Kind[]][] = [
  ['Houses', 'Häuser', [[[0], 'Camping site', 'Zeltplatz'], [[1], 'Hut', 'Hütte'], [[2], 'Cottage', 'Landhaus'], [[13, 14], 'Bungalow', 'Bungalow'], [[15, 16], 'Villa', 'Villa'], [[17], 'Mansion', 'Luxusvilla'], [[18], 'Holiday villa', 'Ferienvilla']]],
  ['Hotels', 'Hotels', [[[54], 'Cheap hotel', 'Billighotel'], [[53], 'Concrete hotel', 'Betonhotel'], [[38], 'Staircase hotel', 'Treppenhotel'], [[39], 'Holiday hotel', 'Ferienhotel'], [[55], 'Paradise hotel', 'Paradieshotel'], [[56], 'Queen’s hotel', 'Königinnenhotel'], [[66], 'Marine club', 'Marineclub'], [[67], 'Jungle club', 'Dschungelclub']]],
  ['Food and drink', 'Essen und Trinken', [[[3], 'Ice-cream stand', 'Eisstand'], [[4], 'Hot dog stand', 'Hotdog-Stand'], [[19], 'Palm bar', 'Palmenbar'], [[20], 'Shark bar', 'Haibar'], [[5], 'Cocktail bar', 'Cocktailbar'], [[25], 'Burger bar', 'Burgerladen'], [[71], 'Champagne bar', 'Sektbar'], [[61], 'Party restaurant', 'Partylokal'], [[62], 'Gourmet restaurant', 'Feinschmeckerlokal']]],
  ['Shops', 'Läden', [[[59], 'Market stall', 'Marktstand'], [[21], 'Newspaper stand', 'Zeitungskiosk'], [[22], 'Small shop', 'Kleiner Laden'], [[57], 'Jeweller', 'Juwelier'], [[63], 'Supermarket', 'Supermarkt'], [[68], 'Department store', 'Kaufhaus']]],
  ['Sport', 'Sport', [[[6], 'Football pitch', 'Fußballplatz'], [[7], 'Tennis court', 'Tennisplatz'], [[9], 'Swimming pool', 'Schwimmbecken'], [[109], 'Surfboard rental', 'Surfbrettverleih'], [[58], 'Beach volleyball', 'Strandvolleyball'], [[64], 'Wave pool', 'Wellenbad'], [[65], 'Crazy golf', 'Minigolf'], [[70], 'Water park', 'Wasserpark']]],
  ['Leisure', 'Freizeit', [[[23], 'Helicopter flights', 'Hubschrauberflüge'], [[24], 'Beach chairs', 'Strandkörbe'], [[34], 'Lifeguard tower', 'Rettungsturm'], [[72], 'Arcade', 'Spielhalle'], [[74], 'Disco', 'Disco'], [[73], 'Casino', 'Casino'], [[75], 'Theatre', 'Theater'], [[69], 'Zoo', 'Zoo']]],
  ['Nature', 'Natur', [[[76], 'Small park', 'Kleiner Park'], [[87], 'Symmetric park', 'Symmetrischer Park'], [[77], 'Flower park', 'Blumenpark'], [[78], 'Quiet park', 'Ruhepark'], [[79], 'Square park', 'Quadratischer Park'], [[80], 'English park', 'Englischer Park']]],
  ['Transport', 'Verkehr', [[[10], 'Bicycle rental', 'Fahrradverleih'], [[26], 'Jeep rental', 'Jeepverleih'], [[27], 'Car dealer', 'Autohaus'], [[40, 41], 'Airport 1 (smallest)', 'Flughafen 1 (kleinster)'], [[42, 43], 'Airport 2', 'Flughafen 2'], [[44, 45], 'Airport 3', 'Flughafen 3'], [[46, 47], 'Airport 4', 'Flughafen 4'], [[48, 49], 'Airport 5', 'Flughafen 5'], [[50, 51], 'Airport 6 (biggest)', 'Flughafen 6 (größter)'],
    [[88, 89, 90, 91], 'Harbour 1 (smallest)', 'Hafen 1 (kleinster)'], [[92, 93, 94, 95], 'Harbour 2', 'Hafen 2'], [[96, 97, 98, 99], 'Harbour 3', 'Hafen 3'], [[100, 101, 102, 103], 'Harbour 4', 'Hafen 4'], [[104, 105, 106, 107], 'Harbour 5 (biggest)', 'Hafen 5 (größter)']]],
  ['Supply', 'Versorgung', [[[32], 'Power plant', 'Kraftwerk'], [[33], 'Sewage plant', 'Kläranlage'], [[28], 'Garbage dump', 'Müllkippe']]],
];
const ALL = KINDS.flatMap((g) => g[2]), FIRST = new Map(ALL.map((k) => [k[0][0], k]));

// ---- a scenario from anywhere is checked before it is used ----
const int = (v: any, lo: number, hi: number, d: number) => { const n = Math.round(Number(v)); return v === undefined || v === null || v === '' || !Number.isFinite(n) ? d : Math.min(hi, Math.max(lo, n)); };
const str = (v: any, n: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b-\u001f]/g, '').slice(0, n) : '');
const newId = () => Math.random().toString(36).slice(2, 10);
export const randomSeed = () => Math.floor(Math.random() * 99999) + 1;
export function clean(o: any): Scenario {
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error('not a scenario');
  const i = o.island || {}, g = o.goal || {}, goal: Scenario['goal'] = {};
  const map = int(o.map, 0, 6, 0), rivals = int(o.rivals, 0, 7, 3);
  if (int(g.worth, 0, 2e8, 0)) goal.worth = int(g.worth, 1, 2e8, 0);
  if (int(g.guests, 0, 100000, 0)) goal.guests = int(g.guests, 1, 100000, 0);
  if (g.rivals && rivals) goal.rivals = true;
  if (int(g.reputation, 0, 100, 0)) goal.reputation = int(g.reputation, 1, 100, 0);
  const own = (Array.isArray(g.own) ? g.own : []).map((x: any) => [FIRST.get(Number([].concat(x?.[0])[0]))?.[0], int(x?.[1], 1, 999, 1)] as [number[] | undefined, number]).filter((x: any) => x[0]).slice(0, 6) as [number[], number][];
  if (own.length) goal.own = own;
  let disasters = 0;
  const events = (Array.isArray(o.events) ? o.events : []).filter((e: any) => ['storm', 'quake', 'oil', 'money', 'news'].includes(e?.type)).slice(0, 40).map((e: any) => {
    const r: ScenarioEvent = { type: e.type, year: int(e.year, 1, 60, 1), month: int(e.month, 1, 12, 1) };
    if (r.type === 'money') r.amount = int(e.amount, -5e7, 5e7, 100000); if (r.type === 'money' || r.type === 'news') r.text = str(e.text, 200); return r;
  }).filter((e: ScenarioEvent) => e.type === 'money' || e.type === 'news' || ++disasters <= 6);
  return {
    v: 1, id: str(o.id, 20).replace(/[^a-z0-9-]/gi, '') || newId(), name: str(o.name, 60).trim() || 'Scenario', author: str(o.author, 40).trim(), text: str(o.text, 600).trim(), won: str(o.won, 120).trim(), map,
    island: { type: int(i.type, 0, 2, 2), hills: int(i.hills, 0, 4, 1), land: int(i.land, 0, 4, 2), rivers: int(i.rivers, 0, 10, 3), seed: int(i.seed, 1, 99999, 1) },
    level: int(o.level, 0, 2, 1), rivals, year: int(o.year, 1900, 2100, 1996), years: int(o.years, 0, 60, 0),
    money: int(o.money, 0, 1e8, 500000), loan: int(o.loan, 0, 1e8, 0), limit: int(o.limit, 0, 1e8, 1000000), rivalMoney: int(o.rivalMoney, 0, 1e8, 500000),
    disasters: o.disasters !== false, auctions: o.auctions !== false, unlocks: ['normal', 'all', 'none'].includes(o.unlocks) ? o.unlocks : 'normal',
    ban: [...new Set((Array.isArray(o.ban) ? o.ban : []).map(Number).filter((k: number) => FIRST.has(k)))] as number[], events, film: int(o.film, 0, 6, 0), goal,
    ...(['worth', 'guests'].includes(o.score) ? { score: o.score } : {}), ...(/^\d{4}-\d\d$/.test(o.week) ? { week: o.week } : {}),
  };
}

// ---- links: the scenario itself, packed, behind the # (it never reaches a server) ----
const PAGE = 'https://emil007.github.io/Project-Sunburn/';
const pack = (s: Scenario) => { const { id, ...rest } = s; let b = ''; for (const c of deflateSync(new TextEncoder().encode(JSON.stringify(rest)), { level: 9 })) b += String.fromCharCode(c); return btoa(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
export const unpack = (t: string) => clean(JSON.parse(new TextDecoder().decode(inflateSync(Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)), { out: new Uint8Array(200000) } as any)).replace(/\0+$/, '')));
const linkTo = (s: Scenario) => (/^https?:$/.test(location.protocol) ? location.origin + location.pathname : PAGE) + (s.week ? '#week=' + s.week : '#scenario=' + pack(s));

// ---- the collection ----
const KEY = 'hi.scenarios';
const load = (): Scenario[] => { try { return (JSON.parse(localStorage.getItem(KEY) || '[]') as any[]).map(clean); } catch { return []; } };
const store = (l: Scenario[]) => { try { localStorage.setItem(KEY, JSON.stringify(l)); } catch { /* private window */ } };
const SAMPLES: [any, any][] = [
  [{ id: 'sample-rock', name: 'The Lonely Rock', text: 'A small mountainous atoll, no rivals and little money. Bring 400 guests a month here within eight years.', island: { type: 0, hills: 4, land: 0, rivers: 0, seed: 4711 }, level: 1, rivals: 0, money: 250000, limit: 500000, years: 8, auctions: false, goal: { guests: 400 } },
    { name: 'Der einsame Felsen', text: 'Ein kleines, bergiges Atoll, keine Konkurrenz und wenig Geld. Hole innerhalb von acht Jahren 400 Urlauber im Monat hierher.' }],
  [{ id: 'sample-storm', name: 'Storm Season', text: 'Every autumn the sea comes in. Build a rich company in ten years, whatever the weather does.', island: { type: 2, hills: 0, land: 2, rivers: 2, seed: 1997 }, level: 1, rivals: 2, money: 800000, years: 10, disasters: false, goal: { worth: 2000000 },
    events: [1, 2, 3, 4, 5, 6].map((year) => ({ type: 'storm', year, month: 9 })) }, { name: 'Sturmsaison', text: 'Jeden Herbst kommt das Meer. Baue in zehn Jahren ein großes Unternehmen auf, egal was das Wetter macht.' }],
  [{ id: 'sample-luxury', name: 'No Cheap Beds', text: 'No tents, no huts and no cheap hotels. All other buildings are available from the first day. Own three of the biggest hotels within twelve years.', island: { type: 1, hills: 2, land: 4, rivers: 4, seed: 2077 }, level: 1, rivals: 4, money: 2000000, limit: 3000000, rivalMoney: 1500000, years: 12, unlocks: 'all', ban: [0, 1, 2, 54, 53], film: 4, goal: { own: [[[56], 3]] } },
    { name: 'Keine billigen Betten', text: 'Keine Zelte, keine Hütten, keine Billighotels. Alle anderen Gebäude gibt es vom ersten Tag an. Besitze innerhalb von zwölf Jahren drei der größten Hotels.' }],
];

// ---- the page ----
interface Ctx { de: () => boolean; lang: () => string; play: (s: Scenario) => void; canPlay: () => boolean; ask: (title: string, text: string) => Promise<boolean> }
let ctx: Ctx, editing: Scenario | null = null, note = '';
const $ = (id: string) => document.getElementById(id)!;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, any> = {}, ...kids: (Node | string | null | undefined | false)[]) => { const e = document.createElement(tag); Object.assign(e, props); for (const k of kids) if (k) e.append(k); return e; };
const L = (en: string, de: string) => (ctx.de() ? de : en);
const factor = () => (ctx.lang() === 'en' ? 4 : 10), coin = () => (ctx.lang() === 'en' ? '£' : 'DM');
const money = (v: number) => { const n = Math.round(v * factor()).toLocaleString(ctx.de() ? 'de-DE' : 'en-GB'); return ctx.lang() === 'en' ? '£' + n : n + ' DM'; };
const label = (k: number[]) => { const f = FIRST.get(k[0]); return f ? L(f[1], f[2]) : String(k[0]); };
export const goals = (s: Scenario) => {
  const g = s.goal, l: string[] = [];
  if (s.score) l.push(s.score === 'worth' ? L('the most valuable company', 'das wertvollste Unternehmen') : L('the most guests', 'die meisten Urlauber'));
  if (g.worth) l.push(L(`company worth ${money(g.worth)}`, `Unternehmen ${money(g.worth)} wert`));
  if (g.guests) l.push(L(`${g.guests} guests a month`, `${g.guests} Urlauber im Monat`));
  if (g.rivals) l.push(L('all rivals bankrupt', 'alle Konkurrenten pleite'));
  if (g.reputation) l.push(L(`reputation ${g.reputation}`, `Ruf ${g.reputation}`));
  for (const [k, n] of g.own || []) l.push(`${n} × ${label(k)}`);
  if (!l.length) l.push(s.years ? L('hold out', 'durchhalten') : L('no goal', 'kein Ziel'));
  return l.join(', ') + (s.years ? L(` in ${s.years} years`, ` in ${s.years} Jahren`) : '');
};
const copy = async (t: string) => { try { await navigator.clipboard.writeText(t); return true; } catch { return false; } };

export function initScenarios(c: Ctx) {
  ctx = c;
  const pick = $('scnPick') as HTMLInputElement;
  pick.onchange = async () => { for (const f of pick.files || []) try { add(clean(JSON.parse(await f.text()))); } catch { note = L(`“${f.name}” is not a scenario.`, `„${f.name}“ ist kein Szenario.`); } pick.value = ''; renderScenarios(); };
  $('scnNew').onclick = () => { note = ''; editing = clean({ name: L('My scenario', 'Mein Szenario'), island: { seed: randomSeed() }, years: 10, goal: { guests: 500 } }); renderScenarios(); };
  const fromLink = async () => {
    if (!/[#&](week|scenario)=/.test(location.hash)) return;
    if (!modState.enabled.scenarios) {
      if (!await ctx!.ask(L('Scenarios', 'Szenarien'), L('This link needs the mod “Scenarios”, which is switched off. Switch it on?', 'Dieser Link braucht den Mod „Szenarien“, der ausgeschaltet ist. Einschalten?'))) return;
      setEnabled('scenarios', true); renderMods();
    }
    const w = /[#&]week=([\d-]+)/.exec(location.hash);
    if (w) { history.replaceState(null, '', location.pathname + location.search); week = validWeek(w[1]); ($('scnCard') as HTMLDetailsElement).open = true; renderScenarios(); $('scnCard').scrollIntoView({ block: 'start' }); return; }
    const m = /[#&]scenario=([\w-]+)/.exec(location.hash); if (!m) return;
    history.replaceState(null, '', location.pathname + location.search);
    try { const s = unpack(m[1]); add(s); note = L(`“${s.name}” was added from the link.`, `„${s.name}“ wurde aus dem Link übernommen.`); } catch { note = L('The scenario in the link could not be read.', 'Das Szenario im Link ist nicht lesbar.'); }
    ($('scnCard') as HTMLDetailsElement).open = true; renderScenarios(); $('scnCard').scrollIntoView({ block: 'start' });
  };
  window.addEventListener('hashchange', () => void fromLink()); void fromLink();
}
function add(s: Scenario) { const l = load().filter((x) => x.id !== s.id); l.unshift(s); store(l); note = L(`“${s.name}” was added.`, `„${s.name}“ wurde hinzugefügt.`); }

export function renderScenarios() {
  if (!ctx) return; $('scnCard').hidden = !modState.enabled.scenarios; const mine = load(), box = $('scnList'); box.replaceChildren();
  $('scnCount').textContent = String(mine.length + SAMPLES.length); $('scnBar').hidden = !!editing;
  const st = $('scnStatus'); st.hidden = !note; st.textContent = note;
  if (editing) { box.append(editor(editing)); return; }
  box.append(weekRow(), luckyRow()); for (const s of mine) box.append(row(s, true));
  for (const [o, de] of SAMPLES) box.append(row(clean(ctx.de() ? { ...o, ...de } : o), false));
}
// the challenge of the week, with the best result played on this device (written by the mod when the time is up)
let week: string | null = null, island: any = null;
const button = (t: string, fn: (b: HTMLButtonElement) => void, cls = 'btn small ghost') => { const b = el('button', { className: cls, textContent: t }); b.onclick = () => fn(b); return b; };
const playBtn = (s: Scenario) => { const b = button(L('Play', 'Spielen') + ' ▸', () => ctx.play(s), 'btn small primary'); b.disabled = !ctx.canPlay(); return b; };
const SHAPES: [string, string][] = [['Atoll', 'Atoll'], ['Group of islands', 'Inselgruppe'], ['One large island', 'Eine große Insel']];
const about = (s: Scenario) => [L(...SHAPES[s.island.type]), s.rivals === 1 ? L('1 rival', '1 Konkurrent') : s.rivals ? L(`${s.rivals} rivals`, `${s.rivals} Konkurrenten`) : L('no rivals', 'keine Konkurrenz'), money(s.money)].join(' · ');
function weekRow() {
  const now = weekOf(new Date()), w = (week = validWeek(week || now) || now), s = clean(weekly(w, ctx.de())), d = monday(w), day = (x: Date) => x.toLocaleDateString(ctx.de() ? 'de-DE' : 'en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
  let best: any = null; try { best = JSON.parse(localStorage.getItem('hi.results') || '{}')[s.id]; } catch { /* */ }
  const go = (n: number) => () => { week = shiftWeek(w, n); renderScenarios(); }, prev = button('‹', go(-1)), next = button('›', go(1)); prev.title = L('Week before', 'Woche davor'); next.title = L('Week after', 'Woche danach'); prev.disabled = !validWeek(shiftWeek(w, -1)); next.disabled = w >= now;
  return el('div', { className: 'mod scn week' }, el('div', { className: 'mod-head' }, el('div', { className: 'meta' },
    el('b', { textContent: L('Challenge of the week', 'Aufgabe der Woche') }), el('span', { className: 'tagpill', textContent: `${day(d)} – ${day(new Date(d.getTime() + 6 * 864e5))}` }),
    el('div', { className: 'desc', textContent: `${s.text} ${about(s)}.` }), el('div', { className: 'desc', textContent: L('Everyone gets the same island and start. Compare your results.', 'Alle bekommen die gleiche Insel und den gleichen Anfang. Vergleicht eure Ergebnisse.') }),
    best ? el('div', { className: 'goal', textContent: L('Your best: ', 'Dein bestes Ergebnis: ') + (s.score === 'worth' ? money(best.worth) : L(`${best.guests} guests a month`, `${best.guests} Urlauber im Monat`)) }) : null), playBtn(s)),
  el('div', { className: 'acts' }, prev, next, copyBtn(L('Copy link', 'Link kopieren'), () => linkTo(s)), best ? copyBtn(L('Copy result', 'Ergebnis kopieren'), () => best.text) : null));
}
function luckyRow() {
  const s = clean(island ||= { ...lucky(ctx.de()), id: newId() }); s.name = L('Random island', 'Zufallsinsel');
  return el('div', { className: 'mod scn' }, el('div', { className: 'mod-head' }, el('div', { className: 'meta' }, el('b', { textContent: s.name }), el('div', { className: 'desc', textContent: about(s) + '. ' + L('No goal, build as you like.', 'Kein Ziel, baue wie du willst.') })), playBtn(s)),
    el('div', { className: 'acts' }, button(L('Another one', 'Eine andere'), () => { island = null; renderScenarios(); }), button(L('Change…', 'Anpassen…'), () => { note = ''; editing = s; island = null; renderScenarios(); }), copyBtn(L('Copy link', 'Link kopieren'), () => linkTo(s))));
}
const copyBtn = (t: string, get: () => string) => button(t, async (b) => { const l = get(); if (await copy(l)) { b.textContent = L('Copied', 'Kopiert'); setTimeout(() => { b.textContent = t; }, 2500); } else prompt(t, l); });
function row(s: Scenario, own: boolean) {
  const btn = (t: string, fn: (b: HTMLButtonElement) => void, cls = 'btn small ghost') => { const b = el('button', { className: cls, textContent: t }); b.onclick = () => fn(b); return b; };
  const play = btn(L('Play', 'Spielen') + ' ▸', () => ctx.play(s), 'btn small primary'); play.disabled = !ctx.canPlay();
  const flash = (b: HTMLButtonElement, t: string) => { const o = b.textContent; b.textContent = t; setTimeout(() => { b.textContent = o; }, 2500); };
  return el('div', { className: 'mod scn' }, el('div', { className: 'mod-head' },
    el('div', { className: 'meta' }, el('b', { textContent: s.name }), s.author ? el('span', { className: 'tagpill', textContent: s.author }) : null, el('div', { className: 'desc', textContent: s.text }), el('div', { className: 'goal', textContent: L('Goal: ', 'Ziel: ') + goals(s) })), play),
  el('div', { className: 'acts' },
    btn(own ? L('Edit', 'Bearbeiten') : L('Edit a copy', 'Kopie bearbeiten'), () => { note = ''; editing = own ? s : { ...s, id: newId() }; renderScenarios(); }),
    btn(L('Copy link', 'Link kopieren'), async (b) => { const l = linkTo(s); if (await copy(l)) flash(b, L('Copied', 'Kopiert')); else prompt(L('The link:', 'Der Link:'), l); }),
    btn(L('Save as file', 'Als Datei speichern'), () => { const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(s, null, 1)], { type: 'application/json' })), download: (s.name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'scenario') + '.scenario.json' }); document.body.append(a); a.click(); a.remove(); }),
    own ? btn(L('Delete', 'Löschen'), async () => { if (await ctx.ask(s.name, L('Delete this scenario?', 'Dieses Szenario löschen?'))) { store(load().filter((x) => x.id !== s.id)); renderScenarios(); } }, 'btn small ghost danger') : null));
}

function editor(start: Scenario) {
  const s: Scenario = JSON.parse(JSON.stringify(start)); const box = el('div', { className: 'scnedit' });
  const field = (t: string, input: HTMLElement, wide = false, out?: HTMLElement) => el('div', { className: 'field' + (wide ? ' wide' : '') }, el('label', {}, el('span', { textContent: t }), out), input);
  const head = (t: string) => el('h4', { textContent: t });
  const text = (t: string, k: 'name' | 'author' | 'won', max: number) => { const i = el('input', { type: 'text', value: s[k], maxLength: max }); i.oninput = () => { s[k] = i.value; }; return field(t, i); };
  const range = (t: string, lo: number, hi: number, get: () => number, set: (v: number) => void, show: (v: number) => string = String) => { const o = el('output', { textContent: show(get()) }), i = el('input', { type: 'range', min: String(lo), max: String(hi), value: String(get()) }); i.oninput = () => { set(+i.value); o.textContent = show(+i.value); }; return field(t, i, false, o); };
  const number = (get: () => number, set: (v: number) => void, lo: number, hi: number, f = 1) => { const i = el('input', { type: 'number', value: String(Math.round(get() * f)), min: String(Math.ceil(lo * f)), max: String(Math.floor(hi * f)) }); i.onchange = () => { const v = int(i.value === '' ? 0 : +i.value / f, lo, hi, 0); set(v); i.value = String(Math.round(v * f)); }; return i; };
  const cash = (t: string, k: 'money' | 'loan' | 'limit' | 'rivalMoney') => field(`${t} (${coin()})`, number(() => s[k], (v) => { s[k] = v; }, 0, 1e8, factor()));
  const select = (opts: [string, string][], v: string, set: (v: string) => void) => { const e = el('select'); for (const [k, t] of opts) e.append(el('option', { value: k, textContent: t, selected: k === v })); e.onchange = () => set(e.value); return e; };
  const check = (t: string, v: boolean, set: (v: boolean) => void) => { const i = el('input', { type: 'checkbox', checked: v }); i.onchange = () => set(i.checked); return el('label', { className: 'chk' }, i, t); };
  const months = Array.from({ length: 12 }, (_, m) => new Date(2000, m, 1).toLocaleDateString(ctx.de() ? 'de-DE' : 'en-GB', { month: 'long' }));
  const buildings = (v: number, set: (v: number) => void) => { const e = el('select'); for (const [en, de, l] of KINDS) { const g = el('optgroup', { label: L(en, de) }); for (const k of l) g.append(el('option', { value: String(k[0][0]), textContent: L(k[1], k[2]), selected: k[0][0] === v })); e.append(g); } e.onchange = () => set(+e.value); return e; };

  // the island
  const isle = el('div', { className: 'grid' }), drawIsle = () => {
    const seed = number(() => s.island.seed, (v) => { s.island.seed = v; }, 1, 99999), dice = el('button', { className: 'btn small', textContent: L('Another one', 'Eine andere'), type: 'button' }); dice.onclick = () => { s.island.seed = randomSeed(); seed.value = String(s.island.seed); };
    isle.replaceChildren(field(L('Island', 'Insel'), select([['0', L('New island', 'Neue Insel')], ...([['Money Maker', 1], ['Tourist Trap', 2], ['Monopolus', 3], ['Golden Island', 4], ['Surfers Paradise', 5], ['Green Island', 6]] as [string, number][]).map(([n, i]) => [String(i), L(`Map of “${n}” from the CD`, `Karte von „${n}“ von der CD`)] as [string, string])], String(s.map), (v) => { s.map = +v; drawIsle(); })));
    if (s.map) { isle.append(el('p', { className: 'muted small wide', textContent: L('What stands on that map at the start stays there.', 'Was auf dieser Karte am Anfang steht, bleibt stehen.') })); return; }
    const pct = [L('very little', 'sehr wenig'), L('little', 'wenig'), L('medium', 'mittel'), L('much', 'viel'), L('very much', 'sehr viel')], hill = [L('flat', 'flach'), L('gentle', 'sanft'), L('hilly', 'hügelig'), L('steep', 'steil'), L('mountains', 'bergig')];
    isle.append(field(L('Shape', 'Form'), select([['0', 'Atoll'], ['1', L('Group of islands', 'Inselgruppe')], ['2', L('One large island', 'Eine große Insel')]], String(s.island.type), (v) => { s.island.type = +v; })),
      range(L('Land', 'Land'), 0, 4, () => s.island.land, (v) => { s.island.land = v; }, (v) => pct[v]), range(L('Hills', 'Berge'), 0, 4, () => s.island.hills, (v) => { s.island.hills = v; }, (v) => hill[v]), range(L('Rivers', 'Flüsse'), 0, 10, () => s.island.rivers, (v) => { s.island.rivers = v; }),
      field(L('Island number', 'Inselnummer'), el('div', { className: 'inline' }, seed, dice)));
  }; drawIsle();

  // goals
  const goalBox = el('div', { className: 'grid' }), drawGoals = () => {
    const g = s.goal, opt = (t: string, k: 'worth' | 'guests' | 'reputation', d: number, hi: number, f = 1) => { const on = g[k] !== undefined; return el('div', { className: 'field' }, check(t, on, (v) => { if (v) g[k] = d; else delete g[k]; drawGoals(); }), on ? number(() => g[k]!, (v) => { g[k] = v || 1; }, 1, hi, f) : null); };
    goalBox.replaceChildren(opt(L(`Company is worth (${coin()})`, `Unternehmen ist wert (${coin()})`), 'worth', 2000000, 2e8, factor()), opt(L('Guests a month (average of a year)', 'Urlauber im Monat (Jahresschnitt)'), 'guests', 500, 100000), opt(L('Reputation (0–100)', 'Ruf (0–100)'), 'reputation', 70, 100),
      el('div', { className: 'field' }, check(L('All rivals are bankrupt', 'Alle Konkurrenten sind pleite'), !!g.rivals, (v) => { if (v) g.rivals = true; else delete g.rivals; })));
    (g.own || []).forEach((o, i) => { const del = el('button', { className: 'btn small ghost danger', textContent: '✕', type: 'button', title: L('Remove', 'Entfernen') }); del.onclick = () => { g.own!.splice(i, 1); if (!g.own!.length) delete g.own; drawGoals(); };
      goalBox.append(field(L('Own', 'Besitze'), el('div', { className: 'inline' }, number(() => o[1], (v) => { o[1] = v || 1; }, 1, 999), buildings(o[0][0], (v) => { o[0] = FIRST.get(v)![0]; }), del), true)); });
    if ((g.own || []).length < 6) { const b = el('button', { className: 'btn small', textContent: L('+ Buildings to own', '+ Gebäude besitzen'), type: 'button' }); b.onclick = () => { (g.own ||= []).push([[56], 1]); drawGoals(); }; goalBox.append(el('div', { className: 'field' }, b)); }
  }; drawGoals();

  // events
  const evBox = el('div', { className: 'rows' }), drawEvents = () => {
    evBox.replaceChildren();
    s.events.forEach((e, i) => {
      const del = el('button', { className: 'btn small ghost danger', textContent: '✕', type: 'button', title: L('Remove', 'Entfernen') }); del.onclick = () => { s.events.splice(i, 1); drawEvents(); };
      const line = el('div', { className: 'inline' }, select(months.map((m, k) => [String(k + 1), m]), String(e.month), (v) => { e.month = +v; }), el('span', { textContent: L('year', 'Jahr') }), number(() => e.year, (v) => { e.year = v || 1; }, 1, 60),
        select([['storm', L('Storm flood', 'Sturmflut')], ['quake', L('Earthquake', 'Erdbeben')], ['oil', L('Oil spill', 'Ölpest')], ['money', L('Money for the player', 'Geld für den Spieler')], ['news', L('Message', 'Nachricht')]], e.type, (v) => { e.type = v as any; if (e.type === 'money') e.amount ??= 100000; drawEvents(); }));
      if (e.type === 'money') line.append(number(() => e.amount || 0, (v) => { e.amount = v; }, -5e7, 5e7, factor()), coin());
      if (e.type === 'money' || e.type === 'news') { const t = el('input', { type: 'text', value: e.text || '', maxLength: 200, placeholder: L('What the player reads', 'Was der Spieler liest') }); t.oninput = () => { e.text = t.value; }; line.append(t); }
      line.append(del); evBox.append(line);
    });
    const b = el('button', { className: 'btn small', textContent: L('+ Event', '+ Ereignis'), type: 'button' }); b.onclick = () => { s.events.push({ type: 'storm', year: 1, month: 6 }); drawEvents(); }; if (s.events.length < 40) evBox.append(b);
    if (s.events.filter((e) => !['money', 'news'].includes(e.type)).length > 6) evBox.append(el('p', { className: 'muted small', textContent: L('The game has room for six disasters; the rest is left out.', 'Das Spiel hat Platz für sechs Katastrophen, der Rest entfällt.') }));
  }; drawEvents();

  // buildings
  const ban = new Set(s.ban), kinds = el('div', { className: 'kinds' });
  for (const [en, de, l] of KINDS) { const g = el('div'); g.append(el('b', { textContent: L(en, de) })); for (const k of l) g.append(check(L(k[1], k[2]), !ban.has(k[0][0]), (v) => { if (v) ban.delete(k[0][0]); else ban.add(k[0][0]); })); kinds.append(g); }

  const story = el('textarea', { value: s.text, rows: 3, maxLength: 600 }); story.oninput = () => { s.text = story.value; };
  const done = (fn: (x: Scenario) => void) => () => { const x = clean({ ...s, ban: [...ban] }); add(x); note = ''; editing = null; fn(x); renderScenarios(); };
  const bar = el('div', { className: 'acts' });
  const save = el('button', { className: 'btn primary', textContent: L('Save', 'Speichern') }); save.onclick = done(() => { note = L('Saved.', 'Gespeichert.'); });
  const test = el('button', { className: 'btn', textContent: L('Save and play', 'Speichern und spielen') + ' ▸', disabled: !ctx.canPlay() }); test.onclick = done((x) => ctx.play(x));
  const cancel = el('button', { className: 'btn ghost', textContent: L('Cancel', 'Abbrechen') }); cancel.onclick = () => { note = ''; editing = null; renderScenarios(); }; bar.append(save, test, cancel);
  box.append(
    el('div', { className: 'grid' }, text(L('Name', 'Name'), 'name', 60), text(L('Made by', 'Von'), 'author', 40), field(L('What it is about (shown at the start)', 'Worum es geht (erscheint am Anfang)'), story, true)),
    el('div', { className: 'grid' }, head(L('Goals – all of them must be reached', 'Ziele – alle müssen erreicht werden'))), goalBox,
    el('div', { className: 'grid' }, range(L('Time limit', 'Zeit'), 0, 60, () => s.years, (v) => { s.years = v; }, (v) => (v ? L(`${v} years`, `${v} Jahre`) : L('none', 'keine Grenze'))), text(L('Said after winning', 'Text nach dem Sieg'), 'won', 120),
      field(L('Film after winning', 'Film nach dem Sieg'), select([['0', L('Retirement', 'Ruhestand')], ['1', L('Money', 'Geld')], ['2', L('Crowds', 'Menschenmassen')], ['3', L('King', 'König')], ['4', L('Luxury', 'Luxus')], ['5', L('Surfers', 'Surfer')], ['6', L('Nature', 'Natur')]], String(s.film), (v) => { s.film = +v; }))),
    el('div', { className: 'grid' }, head(L('Island', 'Insel'))), isle,
    el('div', { className: 'grid' }, head(L('Start', 'Start')), cash(L('Your money', 'Dein Geld'), 'money'), cash(L('Of which borrowed', 'Davon geliehen'), 'loan'), cash(L('Credit limit', 'Kreditrahmen'), 'limit'), field(L('First year', 'Erstes Jahr'), number(() => s.year, (v) => { s.year = v || 1996; }, 1900, 2100)),
      range(L('Rivals', 'Konkurrenten'), 0, 7, () => s.rivals, (v) => { s.rivals = v; }), cash(L('Money of each rival', 'Geld jedes Konkurrenten'), 'rivalMoney'), field(L('Level', 'Schwierigkeit'), select([['0', L('easy', 'leicht')], ['1', L('normal', 'normal')], ['2', L('hard', 'schwer')]], String(s.level), (v) => { s.level = +v; }))),
    el('div', { className: 'grid' }, head(L('Events', 'Ereignisse')), el('div', { className: 'field' }, check(L('The game’s own disasters', 'Die Katastrophen des Spiels'), s.disasters, (v) => { s.disasters = v; })), el('div', { className: 'field' }, check(L('Auctions of landmarks', 'Auktionen von Sehenswürdigkeiten'), s.auctions, (v) => { s.auctions = v; }))), evBox,
    el('div', { className: 'grid' }, head(L('Buildings', 'Gebäude')), field(L('Buildings that appear over the years', 'Gebäude, die mit den Jahren dazukommen'), select([['normal', L('at their usual time', 'zur üblichen Zeit')], ['all', L('from the first day', 'vom ersten Tag an')], ['none', L('never', 'nie')]], s.unlocks, (v) => { s.unlocks = v as any; }), true)),
    el('p', { className: 'muted small', textContent: L('Untick what the player can’t build.', 'Nimm das Häkchen weg, was der Spieler nicht bauen kann.') }), kinds, bar);
  return box;
}
