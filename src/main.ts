import './ui/style.css';
import { startMatch } from './ui/controller';

const app = document.querySelector<HTMLDivElement>('#app')!;

function showStart() {
  app.innerHTML = `
    <div class="start">
      <h1>Thingfeld</h1>
      <p>Prototyp – nordisches Karten-Duell</p>
      <button class="primary" data-mode="ai">Gegen KI<br><small>Du: Asen (Blau, unten) · KI: Jötunn (Rot, oben)</small></button>
      <button data-mode="hot">Zu zweit<br><small>an einem Gerät · Blau unten, Rot oben</small></button>
    </div>`;
  app.querySelectorAll<HTMLButtonElement>('button[data-mode]').forEach((b) => {
    b.onclick = () =>
      startMatch(app, {
        seed: Date.now() % 1_000_000,
        factions: { A: 'asen', B: 'joetunn' },
        ai: b.dataset.mode === 'ai' ? 'B' : null,
        onExit: showStart,
      });
  });
}

showStart();
