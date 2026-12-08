import type { Faction, Rules } from '../core/types';
import { HERO_POWERS } from '../core/heroes';
import { STARTDECK } from '../core/cards';
import { startMatch } from './controller';
import { artUrl } from './render-hud';
import { MAPS } from '../core/maps';

/** Festgelegtes Zug-System: 3 Aktionen; Ziehen kostet eine Aktion; Bewegung beliebig oft, Angriff 1× je Einheit. */
export const RULES_3AP: Rules = { mode: 'ap', ap: 3, endDraw: false, multiMove: true };

interface FactionInfo { id: Faction; name: string; tag: string; art: string; style: string }
const FACTIONS: FactionInfo[] = [
  { id: 'asen', name: 'Asen', tag: 'Götter von Asgard · Krieger, Bogen, Walhall', art: 'thor', style: 'Ausgewogen, stark im Angriff' },
  { id: 'joetunn', name: 'Jötunn', tag: 'Riesen aus Jötunheim · Frost, Wölfe, Belagerung', art: 'reifriese', style: 'Zäh, friert Gegner ein' },
  { id: 'vanen', name: 'Vanen', tag: 'Götter der Natur · Heilung, Meer, Wachstum', art: 'freyja', style: 'Heilt und hält durch' },
  { id: 'zwerge', name: 'Zwerge', tag: 'Schmiede der Berge · Wächter, Schilde, Runen', art: 'durin', style: 'Bollwerk mit Fernkampf' },
];
type Mode = 'ai1' | 'ai2' | 'hot';
const MODES: { id: Mode; label: string; sub: string }[] = [
  { id: 'ai1', label: 'KI · leicht', sub: 'zum Lernen' },
  { id: 'ai2', label: 'KI · stark', sub: 'echte Herausforderung' },
  { id: 'hot', label: 'Zu zweit', sub: 'an einem Gerät' },
];

let last: { fa: Faction; fb: Faction; mode: Mode; map?: string } = { fa: 'asen', fb: 'joetunn', mode: 'ai2', map: 'referenz-v2' };
try {
  const saved = JSON.parse(localStorage.getItem('tf.menu') ?? 'null');
  if (saved?.fa && saved?.fb && saved?.mode) last = saved;
} catch { /* Speicher nicht verfügbar */ }

export function showMenu(root: HTMLElement): void {
  let { fa, fb, mode } = last;
  let map = last.map && MAPS[last.map] ? last.map : 'referenz-v2';
  const card = (f: FactionInfo, side: 'a' | 'b') => {
    const hp = HERO_POWERS[f.id];
    const sel = (side === 'a' ? fa : fb) === f.id;
    return `<button class="fcard f-${f.id}${sel ? ' sel' : ''}" data-side="${side}" data-f="${f.id}" aria-pressed="${sel}">
      <span class="fart" style="background-image:url('${artUrl(f.art)}')"></span>
      <span class="fname">${f.name}</span>
      <span class="ftag">${f.tag}</span>
      <span class="fhero"><i>${hp.icon}</i><b>${hp.name}</b><small>${hp.cost} Mana · ${hp.text}</small></span>
      <span class="fstyle">${f.style} · ${STARTDECK[f.id].length} Karten</span>
    </button>`;
  };
  const render = () => {
    root.innerHTML = `
    <div class="menu2">
      <div class="mbg">${['thor', 'reifriese', 'freyja', 'durin', 'fenrir', 'walkuere'].map((id, i) => `<span style="--i:${i};background-image:url('${artUrl(id)}')"></span>`).join('')}</div>
      <header class="mhead">
        <div class="logo"><span class="rune">ᚦ</span><h1>Thingfeld</h1><span class="rune">ᚠ</span></div>
        <p>Nordisches Karten-Duell · Rufe deine Krieger, halte die Runen, stürze das feindliche Langhaus.</p>
      </header>
      <section class="mrow">
        <h2>Gegner</h2>
        <div class="seg">${MODES.map((m) => `<button data-mode="${m.id}" class="${m.id === mode ? 'on' : ''}"><b>${m.label}</b><small>${m.sub}</small></button>`).join('')}</div>
      </section>
      <section class="mrow">
        <h2>Dein Volk <small>(Blau, unten)</small></h2>
        <div class="fgrid">${FACTIONS.map((f) => card(f, 'a')).join('')}</div>
      </section>
      <section class="mrow">
        <h2>${mode === 'hot' ? 'Volk von Spieler 2' : 'Volk des Gegners'} <small>(Rot, oben)</small></h2>
        <div class="fgrid small">${FACTIONS.map((f) => card(f, 'b')).join('')}</div>
      </section>
      <section class="mrow">
        <h2>Schlachtfeld</h2>
        <div class="seg maps">${Object.entries(MAPS).map(([id, m]) => `<button data-map="${id}" class="${id === map ? 'on' : ''}"><b>${m.name}</b><small>${m.text}</small></button>`).join('')}</div>
      </section>
      <div class="mgo">
        <button class="primary go" id="go"><span>⚔</span> In die Schlacht</button>
        <button class="tut" id="tut">Tutorial spielen</button>
      </div>
      <select id="mode" hidden>${MODES.map((m) => `<option value="${m.id}" ${m.id === mode ? 'selected' : ''}>${m.label}</option>`).join('')}</select>
      <select id="fa" hidden>${FACTIONS.map((f) => `<option value="${f.id}" ${f.id === fa ? 'selected' : ''}>${f.name}</option>`).join('')}</select>
      <select id="fb" hidden>${FACTIONS.map((f) => `<option value="${f.id}" ${f.id === fb ? 'selected' : ''}>${f.name}</option>`).join('')}</select>
    </div>`;
    root.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((b) => (b.onclick = () => { mode = b.dataset.mode as Mode; render(); }));
    root.querySelectorAll<HTMLButtonElement>('[data-map]').forEach((b) => (b.onclick = () => { map = b.dataset.map!; render(); }));
    root.querySelectorAll<HTMLButtonElement>('.fcard').forEach((b) => (b.onclick = () => {
      if (b.dataset.side === 'a') fa = b.dataset.f as Faction; else fb = b.dataset.f as Faction;
      render();
    }));
    const start = (tutorial: boolean) => {
      // Werte aus den (versteckten) Feldern lesen – so funktionieren auch Tests, die sie direkt setzen
      const m = root.querySelector<HTMLSelectElement>('#mode')!.value as Mode;
      const a = root.querySelector<HTMLSelectElement>('#fa')!.value as Faction;
      const b = root.querySelector<HTMLSelectElement>('#fb')!.value as Faction;
      last = { fa: a, fb: b, mode: m, map };
      try { localStorage.setItem('tf.menu', JSON.stringify(last)); } catch { /* egal */ }
      startMatch(root, {
        seed: Number(new URLSearchParams(location.search).get('seed')) || Date.now() % 1_000_000,
        factions: tutorial ? { A: 'asen', B: 'joetunn' } : { A: a, B: b },
        ai: tutorial || m !== 'hot' ? 'B' : null,
        aiDepth: tutorial || m === 'ai1' ? 1 : 2,
        rules: RULES_3AP,
        tutorial,
        mapId: map,
        onExit: () => showMenu(root),
      });
    };
    root.querySelector<HTMLButtonElement>('#go')!.onclick = () => start(false);
    root.querySelector<HTMLButtonElement>('#tut')!.onclick = () => start(true);
  };
  render();
}
