// The German "Erweiterte Version" (extended edition, twelve scenarios) from two discs: the English disc
// holds the extended program, and that program takes its language from files. Given the texts, voices and
// pictures of the German disc it plays in German (date and number format included, DATA\MODATYP.DAT).
// Only the texts of the six extra scenarios exist on neither disc in German: those are our own.
import type { Disc } from './disc';
import type { Installed } from './install';
import type { FSProvider } from '../win16/vfs';

// name and goal of scenarios 7-12, and how each ends (won, lost)
const SCENARIOS: [string, string, string, string][] = [
  ['Inselhüpfen', 'Verbinden Sie die Inseln Mali, Tosh, Sly und Robbie zu einer einzigen großen Insel.',
    'Sie haben Mali, Tosh, Sly und Robbie zu einer Insel vereint.', 'Wer von Mali nach Tosh, Sly oder Robbie will, bekommt noch immer nasse Füße.'],
  ['Camperträume', 'Locken Sie 5.000 Camper nach Holiday Island. Sie haben 15 Jahre Zeit.',
    'Die Camper lieben Ihre Insel, und Ihre Kasse liebt die Camper.', 'Das Geschäft mit den Campern blieb hinter den Erwartungen zurück.'],
  ['Nur Pensionen', 'Hotels gibt es hier keine. Zeigen Sie, wie weit Sie in 25 Jahren ohne sie kommen.',
    'Auch ohne große Hotels lässt sich mit Urlaubern gutes Geld verdienen.', 'Leider sind Sie pleite gegangen.'],
  ['PR-Wunder', 'Alle Weltwunder gehören Ihnen. Bauen Sie sie in 30 Jahren auf und lasten Sie sie zu mindestens 80% aus.',
    'Ein bekanntes Werbemagazin wählt Sie zum PR-Genie des Jahres.', 'Leider fanden zu wenige Besucher den Weg zu Ihren Weltwundern.'],
  ['Zeitdruck', 'Kurzes Spiel: Alle Gebäude sind verfügbar. Verdienen Sie in 5 Jahren so viel Geld wie möglich.',
    'Die Zeit ist um, das Spiel ist zu Ende.', 'Leider sind Sie pleite gegangen.'],
  ['Challenge', 'Nur für Profis: Holen Sie sich auf allen fünf Inseln den größten Teil der Urlauber. Sie haben 30 Jahre Zeit.',
    'Sie haben das schwerste aller Szenarien gemeistert!', 'Trösten Sie sich: Ein schwereres Szenario ist uns nicht eingefallen.'],
];
const lines = (b: Uint8Array) => new TextDecoder('windows-1252').decode(b).split('\r\n');
// every character used here is in Latin-1, where code points and bytes are the same
const text = (l: string[]) => Uint8Array.from(l.join('\r\n'), (c) => c.charCodeAt(0));

/** Put the German texts into an installation of the extended program. */
export function makeGerman(inst: Installed, de: Disc) {
  const C = inst.C, get = (n: string) => { const b = de.readFile('TEXTE\\' + n); if (!b) throw new Error(`The German disc has no TEXTE\\${n}.`); return lines(b); };
  const put = (n: string, l: string[]) => C.add('HOLIDAY\\UPGRADE\\' + n, text(l));
  if (!C.read('HOLIDAY\\UPGRADE\\SZENARIO.TXT')) throw new Error('The English disc is not the extended version (no UPGRADE folder).');
    // six scenarios (name and goal), "Standardspiel", the other six
  put('SZENARIO.TXT', [...get('SZENARIO.TXT').slice(0, 13), ...SCENARIOS.flatMap((s) => [s[0], s[1]]), ...Array(20).fill('')]);
  put('HIGHSCO2.TXT', [...SCENARIOS.map((s) => s[0]), '']);
  // the results of the game: the extra scenarios come after the sixth success and the sixth failure
  const end = get('SCHLUSS.TXT'); put('SCHLUSS.TXT', [...end.slice(0, 13), ...SCENARIOS.map((s) => s[2]), ...end.slice(13, 21), ...SCENARIOS.map((s) => s[3]), ...end.slice(21)]);
  // the extended program has one more label, before the button texts
  const so = get('SONSTIGE.TXT'), at = so.findIndex((l) => /ButtontoText/i.test(l)); if (at > 0) so.splice(at, 0, '_TXTLoeschen_', 'Löschen'); put('SONSTIGE.TXT', so);
  inst.lang = 'de';
}

/** Drive D: the English disc, with the German disc's files where the language matters. */
export class GermanFS implements FSProvider {
  readonly = true;
  constructor(private en: FSProvider, private de: FSProvider) {}
  private pick(p: string): string | null {
    const m = /^SPRACHE([123])(\\.*|$)/.exec(p); if (m) return `SPRADEU${m[1]}${m[2]}`;
    return /^(TEXTE|GRAFIK|FILMHI|FILMLO|MAPS)\\|^DATA\\(MODATYP|BAUMENU|GELDMENU|INFOBOX)\.DAT$/.test(p) ? p : null;
  }
  read(p: string) { const g = this.pick(p); return (g && this.de.read(g)) || this.en.read(p); }
  isDir(p: string) { return this.en.isDir(p); }
  list(dir: string) { return this.en.list(dir); }
}
