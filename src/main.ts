import './ui/style.css';
import { startMatch } from './ui/controller';
import type { Rules } from './core/types';

const RULES: Record<string, Rules> = {
  klassisch: { mode: 'klassisch', ap: 0, endDraw: true },
  ap3: { mode: 'ap', ap: 3, endDraw: false },
  frei: { mode: 'frei', ap: 0, endDraw: true },
};

const app = document.querySelector<HTMLDivElement>('#app')!;

function showStart() {
  app.innerHTML = `
    <div class="start">
      <h1>Thingfeld</h1>
      <p>Prototyp – nordisches Karten-Duell</p>
      <label class="rules">Zug-System
        <select id="rules">
          <option value="ap3">3 Aktionen (ziehen, setzen, angreifen frei kombinierbar)</option>
          <option value="frei">Frei (jede Einheit zieht + greift an, Karten nach Mana)</option>
          <option value="klassisch">Klassisch (1 Feld-Aktion + 1 Karte)</option>
        </select>
      </label>
      <button class="primary" data-mode="ai">Gegen KI<br><small>Du: Asen (Blau, unten) · KI: Jötunn (Rot, oben)</small></button>
      <button data-mode="hot">Zu zweit<br><small>an einem Gerät · Blau unten, Rot oben</small></button>
    </div>`;
  app.querySelectorAll<HTMLButtonElement>('button[data-mode]').forEach((b) => {
    b.onclick = () =>
      startMatch(app, {
        seed: Date.now() % 1_000_000,
        factions: { A: 'asen', B: 'joetunn' },
        ai: b.dataset.mode === 'ai' ? 'B' : null,
        rules: RULES[(app.querySelector<HTMLSelectElement>('#rules')!).value],
        onExit: showStart,
      });
  });
}

showStart();
