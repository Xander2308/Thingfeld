import type { Faction, Rules } from '../core/types';
import { HERO_POWERS } from '../core/heroes';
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

let last: { fa: Faction; fb: Faction; mode: Mode; map?: string } = { fa: 'asen', fb: 'joetunn', mode: 'ai1', map: 'referenz-v2' };
try {
  const saved = JSON.parse(localStorage.getItem('tf.menu') ?? 'null');
  const okF = (f: unknown) => FACTIONS.some((x) => x.id === f);
  if (okF(saved?.fa) && okF(saved?.fb) && MODES.some((m) => m.id === saved?.mode)) last = saved;
} catch { /* Speicher nicht verfügbar */ }

const FRAME: Record<Faction, string> = { asen: 'legendaer', joetunn: 'selten', vanen: 'legendaer vanen', zwerge: 'gewoehnlich' };

export function showMenu(root: HTMLElement): void {
  let { fa, fb, mode } = last;
  let map = last.map && MAPS[last.map] ? last.map : 'referenz-v2';
  // Große Volk-Karte im Stil der Spielkarten (Rahmen, Schriftrolle, Pergament)
  const big = (f: FactionInfo) => {
    const hp = HERO_POWERS[f.id];
    return `<button class="fcard tfcard ${FRAME[f.id]}" data-side="a" data-f="${f.id}"><span class="hitpad" aria-hidden="true"></span>
      <span class="cost"><b>${hp.cost}</b></span>
      <span class="art" style="background-image:url('${artUrl(f.art)}')"></span>
      <strong><span>${f.name}</span></strong><em class="ctype">${hp.icon} ${hp.name}</em>
      <small><span><b>${hp.text}</b><br><i>${f.style}</i></span></small>
    </button>`;
  };
  const small = (f: FactionInfo) => `<button class="fchip f-${f.id}" data-side="b" data-f="${f.id}"><span class="fart" style="background-image:url('${artUrl(f.art)}')"></span><span class="fname">${f.name}</span></button>`;
  root.innerHTML = `
    <div class="menu2">
      <div class="mbg">${['thor', 'reifriese', 'freyja', 'durin', 'fenrir', 'walkuere'].map((id, i) => `<span style="--i:${i};background-image:url('${artUrl(id)}')"></span>`).join('')}</div>
      <header class="mhead">
        <div class="logo"><span class="rune">ᚦ</span><h1>Thingfeld</h1><span class="rune">ᚠ</span></div>
        <p>Nordisches Karten-Duell · Rufe deine Krieger, halte die Runen, stürze das feindliche Langhaus.</p>
      </header>
      <section class="mrow">
        <h2>Gegner</h2>
        <div class="seg">${MODES.map((m) => `<button data-mode="${m.id}"><b>${m.label}</b><small>${m.sub}</small></button>`).join('')}</div>
      </section>
      <section class="mrow">
        <h2>Dein Volk <small>(Blau, unten)</small></h2>
        <div class="fgrid">${FACTIONS.map(big).join('')}</div>
      </section>
      <section class="mrow">
        <h2 class="opph"></h2>
        <div class="fgrid small">${FACTIONS.map(small).join('')}</div>
      </section>
      <section class="mrow">
        <h2>Schlachtfeld</h2>
        <div class="seg maps">${Object.entries(MAPS).map(([id, m]) => `<button data-map="${id}"><b>${m.name}</b><small>${m.text}</small></button>`).join('')}</div>
      </section>
      <div class="mgo">
        <button class="primary go" id="go"><span>⚔</span> In die Schlacht</button>
        <button class="tut" id="tut">Tutorial spielen</button>
      </div>
      <select id="mode" hidden>${MODES.map((m) => `<option value="${m.id}">${m.label}</option>`).join('')}</select>
      <select id="fa" hidden>${FACTIONS.map((f) => `<option value="${f.id}">${f.name}</option>`).join('')}</select>
      <select id="fb" hidden>${FACTIONS.map((f) => `<option value="${f.id}">${f.name}</option>`).join('')}</select>
    </div>`;
  const $ = <T extends Element>(q: string) => root.querySelector<T>(q)!;
  // Nur Zustände umschalten – kein Neuaufbau, damit nichts flackert
  const sync = () => {
    root.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode));
    root.querySelectorAll<HTMLButtonElement>('[data-map]').forEach((b) => b.classList.toggle('on', b.dataset.map === map));
    root.querySelectorAll<HTMLButtonElement>('[data-f]').forEach((b) => {
      const sel = (b.dataset.side === 'a' ? fa : fb) === b.dataset.f;
      b.classList.toggle('sel', sel);
      b.setAttribute('aria-pressed', String(sel));
    });
    $<HTMLElement>('.opph').innerHTML = `${mode === 'hot' ? 'Volk von Spieler 2' : 'Volk des Gegners'} <small>(Rot, oben)</small>`;
    $<HTMLSelectElement>('#mode').value = mode;
    $<HTMLSelectElement>('#fa').value = fa;
    $<HTMLSelectElement>('#fb').value = fb;
  };
  root.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((b) => (b.onclick = () => { mode = b.dataset.mode as Mode; sync(); }));
  root.querySelectorAll<HTMLButtonElement>('[data-map]').forEach((b) => (b.onclick = () => { map = b.dataset.map!; sync(); }));
  root.querySelectorAll<HTMLButtonElement>('[data-f]').forEach((b) => (b.onclick = () => {
    if (b.dataset.side === 'a') fa = b.dataset.f as Faction; else fb = b.dataset.f as Faction;
    sync();
  }));
  // Neigung (Parallaxe) wie bei den Spielkarten
  root.querySelectorAll<HTMLElement>('.fcard').forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty('--px', String(((e.clientX - r.left) / r.width) * 2 - 1));
      el.style.setProperty('--py', String(((e.clientY - r.top) / r.height) * 2 - 1));
    });
    el.addEventListener('pointerleave', () => { el.style.removeProperty('--px'); el.style.removeProperty('--py'); });
  });
  const start = (tutorial: boolean) => {
    const m = $<HTMLSelectElement>('#mode').value as Mode;
    const a = $<HTMLSelectElement>('#fa').value as Faction;
    const b = $<HTMLSelectElement>('#fb').value as Faction;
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
  $<HTMLButtonElement>('#go').onclick = () => start(false);
  $<HTMLButtonElement>('#tut').onclick = () => start(true);
  sync();
}
