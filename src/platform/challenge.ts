// The challenge of the week and the random island: scenarios made from a number.
// Everyone who plays in the same week gets the same island, rivals and rules, without any server: the week's number
// is the only input. Changing anything in weekly() changes all weeks, also the past ones, so changes need a new
// branch that starts with a later week.
const FIRST = '2026-53';

function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// ISO week, UTC: starts on Monday
export function weekOf(d: Date): string {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  return `${t.getUTCFullYear()}-${String(Math.ceil(((t.getTime() - Date.UTC(t.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7)).padStart(2, '0')}`;
}
export const monday = (week: string) => { const [y, w] = week.split('-').map(Number), d = new Date(Date.UTC(y, 0, 4)); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() || 7) - 1) + (w - 1) * 7); return d; };
export const shiftWeek = (week: string, n: number) => weekOf(new Date(monday(week).getTime() + n * 7 * 864e5));
export const validWeek = (week: string, now = new Date()) => (/^\d{4}-\d\d$/.test(week) && weekOf(monday(week)) === week && week >= FIRST ? (week <= weekOf(now) ? week : weekOf(now)) : null);

const CHEAP = [0, 1, 2, 54, 53], HOTELS = [54, 53, 38, 39, 55, 56, 66, 67], HOUSES = [0, 1, 2, 13, 15, 17, 18];
// what is special this week: rules, and the sentence about them
const TWISTS: [any, string, string][] = [
  [{}, '', ''],
  [{ unlocks: 'all' }, 'All buildings are available from the first day.', 'Alle Gebäude gibt es vom ersten Tag an.'],
  [{ unlocks: 'none' }, 'No new buildings appear over the years.', 'Mit den Jahren kommen keine neuen Gebäude dazu.'],
  [{ ban: HOTELS }, 'Houses only, no hotels.', 'Nur Häuser, keine Hotels.'],
  [{ ban: HOUSES }, 'Hotels only, no houses.', 'Nur Hotels, keine Häuser.'],
  [{ ban: CHEAP, unlocks: 'all', rich: true }, 'No tents, no huts and no cheap hotels, but plenty of money.', 'Keine Zelte, Hütten und Billighotels, aber viel Geld.'],
  [{ events: [1, 2, 3, 4].map((year) => ({ type: 'storm', year, month: 9 })) }, 'A storm flood every September.', 'Jeden September eine Sturmflut.'],
  [{ events: [{ type: 'quake', year: 2, month: 5 }, { type: 'oil', year: 3, month: 7 }] }, 'An earthquake in the second year, an oil spill in the third.', 'Im zweiten Jahr ein Erdbeben, im dritten eine Ölpest.'],
  [{ events: [{ type: 'money', year: 3, month: 1, amount: -100000, text: '' }], rich: true }, 'A lot of money at the start, but a big bill in the third year.', 'Viel Geld am Anfang, aber eine große Rechnung im dritten Jahr.'],
];
export function weekly(week: string, de: boolean): any {
  const [y, w] = week.split('-').map(Number), r = rng(y * 100 + w); for (let i = 0; i < 5; i++) r();
  // the rules take turns, so that the same ones don't come twice in a row
  const nth = Math.round((monday(week).getTime() - monday(FIRST).getTime()) / (7 * 864e5));
  const upTo = (n: number) => Math.floor(r() * n), type = (nth + Math.floor(nth / 3)) % 3, twist = TWISTS[(nth * 4) % TWISTS.length], score = nth % 3 === 2 ? 'guests' : 'worth', { rich, ...rules } = twist[0];
  const money = rich ? 2000000 : [300000, 500000, 750000, 1000000][upTo(4)];
  return {
    id: 'week-' + week, week, score, name: de ? `Woche ${w}, ${y}` : `Week ${w}, ${y}`, years: 5, level: 1, rivals: 1 + upTo(5), money, limit: Math.max(1000000, money), rivalMoney: money * (1 + upTo(2)), disasters: false,
    island: { type, hills: upTo(5), land: type ? 1 + upTo(4) : 2 + upTo(3), rivers: upTo(7), seed: 1 + upTo(99999) }, goal: {}, ...rules,
    text: [score === 'worth' ? (de ? 'Wie viel ist dein Unternehmen nach fünf Jahren wert?' : 'How much is your company worth after five years?') : (de ? 'Wie viele Urlauber kommen nach fünf Jahren im Monat zu dir?' : 'How many guests a month do you have after five years?'), de ? twist[2] : twist[1]].filter(Boolean).join(' '),
  };
}
export function lucky(de: boolean): any {
  const upTo = (n: number) => Math.floor(Math.random() * n), type = upTo(3);
  return { name: de ? 'Zufallsinsel' : 'Random island', text: '', years: 0, goal: {}, level: 1, rivals: upTo(8), island: { type, hills: upTo(5), land: type ? 1 + upTo(4) : 2 + upTo(3), rivers: upTo(8), seed: 1 + upTo(99999) } };
}
