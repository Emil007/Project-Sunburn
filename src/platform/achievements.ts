// The list of achievements on the start page (the mod "achievements" unlocks them, see web/mods/achievements).
import { modState } from './mods';

interface Achievement { event: string; title: string; title_de?: string; description: string; description_de?: string; points: number; extended?: boolean }
let list: Achievement[] | null = null;

export async function renderAchievements(de: boolean) {
  const card = document.getElementById('achCard')!; card.hidden = !modState.enabled.achievements; if (card.hidden) return;
  if (!list) try { list = await (await fetch('mods/achievements/list.json')).json(); } catch { card.hidden = true; return; }
  let have: Record<string, string> = {}; try { have = JSON.parse(localStorage.getItem('hi.achievements') || '{}'); } catch { /* none yet */ }
  const done = list!.filter((a) => have[a.event]);
  document.getElementById('achCount')!.textContent = `${done.length} / ${list!.length}`;
  const box = document.getElementById('achList')!; box.replaceChildren();
  for (const a of [...done.sort((x, y) => have[y.event].localeCompare(have[x.event])), ...list!.filter((x) => !have[x.event])]) {
    const row = document.createElement('div'); row.className = 'ach' + (have[a.event] ? ' got' : '');
    const mark = document.createElement('i'); mark.textContent = have[a.event] ? '★' : '☆';
    const text = document.createElement('div'); const b = document.createElement('b'); b.textContent = (de && a.title_de) || a.title;
    const s = document.createElement('span'); s.textContent = (de && a.description_de) || a.description; text.append(b, s);
    const p = document.createElement('small'); p.textContent = have[a.event] ? new Date(have[a.event]).toLocaleDateString(de ? 'de-DE' : 'en-GB') : String(a.points);
    row.append(mark, text, p); box.append(row);
  }
}
