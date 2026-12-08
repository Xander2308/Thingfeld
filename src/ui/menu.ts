import type { Faction, Rules } from '../core/types';
import { startMatch } from './controller';

/** Festgelegtes Zug-System: 3 Aktionen; Ziehen kostet eine Aktion; Bewegung beliebig oft, Angriff 1× je Einheit. */
export const RULES_3AP: Rules = { mode: 'ap', ap: 3, endDraw: false, multiMove: true };

const FACTIONS: { id: Faction; name: string }[] = [
  { id: 'asen', name: 'Asen' },
  { id: 'joetunn', name: 'Jötunn' },
];

export function showMenu(root: HTMLElement): void {
  const opts = (sel: Faction) => FACTIONS.map((f) => `<option value="${f.id}" ${f.id === sel ? 'selected' : ''}>${f.name}</option>`).join('');
  root.innerHTML = `
    <div class="start">
      <h1>Thingfeld</h1>
      <p>Prototyp – nordisches Karten-Duell · 3 Aktionen pro Zug</p>
      <label class="rules">Modus
        <select id="mode">
          <option value="ai1">Gegen KI – einfach</option>
          <option value="ai2" selected>Gegen KI – stark</option>
          <option value="hot">Zu zweit an einem Gerät</option>
        </select>
      </label>
      <label class="rules">Blau (du, unten)
        <select id="fa">${opts('asen')}</select>
      </label>
      <label class="rules">Rot (oben)
        <select id="fb">${opts('joetunn')}</select>
      </label>
      <button class="primary" id="go">Spielen</button>
    </div>`;
  root.querySelector<HTMLButtonElement>('#go')!.onclick = () => {
    const mode = root.querySelector<HTMLSelectElement>('#mode')!.value;
    startMatch(root, {
      seed: Number(new URLSearchParams(location.search).get('seed')) || Date.now() % 1_000_000,
      factions: {
        A: root.querySelector<HTMLSelectElement>('#fa')!.value as Faction,
        B: root.querySelector<HTMLSelectElement>('#fb')!.value as Faction,
      },
      ai: mode === 'hot' ? null : 'B',
      aiDepth: mode === 'ai1' ? 1 : 2,
      rules: RULES_3AP,
      onExit: () => showMenu(root),
    });
  };
}
