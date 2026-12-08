import { CARDS } from './core/cards';
import { createMatch } from './core/match';
import type { MatchState, Side, Unit } from './core/types';
import { createBoard3D } from './three/board3d';
import './look.css';

/** Stilbild: 2,5D-Brett mit Beispiel-Stellung (keine Spiel-Logik). */
let n = 0;
const unit = (side: Side, place: string, cardId: string, over: Partial<Unit> = {}): Unit => {
  const c = CARDS[cardId];
  return {
    uid: `d${n++}`, cardId, side, place, atk: c.atk!, hp: c.hp!, maxHp: c.hp!, move: c.move ?? 1, range: c.range ?? 1,
    keywords: c.keywords ?? [], level: 1, shieldUsed: false, summonedOnTurn: 0, frozenUntilTurn: 0, returned: false, ...over,
  };
};
const base = createMatch(19, { A: 'asen', B: 'joetunn' }, { mode: 'ap', ap: 3, endDraw: false, multiMove: true });
const state: MatchState = {
  ...base,
  turn: 9,
  units: [
    unit('A', 'bach_A', 'hirdmann', { atk: 30, hp: 40, maxHp: 40, level: 2 }),
    unit('A', 'e3_A', 'skalde'),
    unit('A', 'hain_A', 'bogenschuetze'),
    unit('A', 'rune_B', 'jarl', { level: 3 }),
    unit('B', 'bach_B', 'reifriese', { hp: 70 }),
    unit('B', 'rune_A', 'nebelwolf'),
    unit('B', 'furt', 'draugr'),
    unit('B', 'hain_B', 'garm'),
  ],
  players: { ...base.players, A: { ...base.players.A, hqHp: 160 }, B: { ...base.players.B, hqHp: 130 } },
};

const root = document.getElementById('look')!;
root.innerHTML = `
  <div class="bar"><span class="hp a">Blau 160</span><span class="turn">Dein Zug · ●●○</span><span class="hp b">Rot 130</span></div>
  <div class="stage"></div>
  <div class="hand"></div>
  <div class="btns"><button class="ghost">Karte ziehen</button><button class="end">Zug beenden</button></div>`;
const stage = root.querySelector<HTMLDivElement>('.stage')!;
const params = new URLSearchParams(location.search);
const q = params.get('q');
const board = createBoard3D(stage, state, {
  quality: q === 'low' || q === 'mid' || q === 'high' ? q : undefined,
  still: params.has('still'),
});
board.update(state, { selected: state.units[0].uid });
window.addEventListener('resize', () => board.resize());

const hand = ['hirdmann', 'jarl', 'gungnir', 'freya', 'schlachtruf'];
const tribeName: Record<string, string> = { krieger: 'Krieger', bestie: 'Bestie', riese: 'Riese', gott: 'Gott', untoter: 'Untoter' };
const handEl = root.querySelector<HTMLDivElement>('.hand')!;
hand.forEach((id, i) => {
  const c = CARDS[id];
  const mid = (hand.length - 1) / 2;
  const el = document.createElement('button');
  el.className = `hcard ${c.rarity}`;
  el.style.setProperty('--r', `${(i - mid) * 7}deg`);
  el.style.setProperty('--y', `${Math.abs(i - mid) * 7}px`);
  el.innerHTML = `
    <span class="cost">${c.cost}</span>
    <span class="art">${c.type === 'unit' ? '' : '✦'}</span>
    <strong>${c.name}</strong>
    <em>${c.tribe ? tribeName[c.tribe] : c.type === 'spell' ? 'Zauber' : 'Banner'}</em>
    <small>${c.abilityText ?? c.text ?? ''}</small>
    ${c.type === 'unit' ? `<span class="atk">${c.atk}</span><span class="hpv">${c.hp}</span>` : ''}`;
  handEl.append(el);
});

// Tippen auf ein Feld zeigt testweise die Auswahl
stage.addEventListener('click', (e) => {
  const place = board.pick(e.clientX, e.clientY);
  const u = state.units.find((x) => x.place === place);
  board.update(state, { selected: u?.uid });
});
