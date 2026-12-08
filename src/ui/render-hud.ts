import { CARDS } from '../core/cards';
import { runesHeld } from '../core/draft';
import { HQ_HP } from '../core/match';
import type { MatchState, Side } from '../core/types';
import { effectiveAtk } from '../core/abilities';

/** Pfad zum Kartenbild (public/cards/<id>.webp). */
export const artUrl = (id: string) => `${import.meta.env.BASE_URL}cards/${id}.webp`;

export interface HudHandlers {
  onCard(handIndex: number): void;
  onSkipFeld(): void;
  onSkipKarte(): void;
  onPlayUntargeted(): void;
  onNewGame(): void;
  onConfirmAttack(): void;
  onHelp(): void;
  onHistory(): void;
  onSlot(slot: number): void;
  onDraw(): void;
  onEndTurn(): void;
}

export interface HudView {
  humanSide: 'A' | 'B';
  playable: Set<number>;
  selectedCard: number | null;
  untargetedReady: boolean;
  aiThinking: boolean;
  canSkipFeld: boolean;
  canSkipKarte: boolean;
  infoHtml: string;
  attackPending: boolean;
  slotChoices: { label: string; slot: number }[];
  canDraw: boolean;
  canEndTurn: boolean;
  /** Frisch gezogene Handkarten: Index → Startzeit der Flug-Animation (performance.now). */
  drawn?: Map<number, number>;
}

const sideName = (s: 'A' | 'B') => (s === 'A' ? 'Blau' : 'Rot');
export const friendly = (line: string) => line.replace(/\bA\b/g, 'Blau').replace(/\bB\b/g, 'Rot');

function cardText(id: string): string {
  const c = CARDS[id];
  const kw = c.keywords?.length ? c.keywords.join(', ') : '';
  if (c.type === 'banner') return `⚑ ${c.text ?? ''}`;
  if (c.event) return c.text?.replace(/^Ereignis: /, '') ?? '';
  if (c.type === 'unit') return c.abilityText ?? kw;
  return c.text ?? '';
}

export function renderHud(root: HTMLElement, state: MatchState, view: HudView, h: HudHandlers): void {
  const me = state.players[view.humanSide];
  const phaseText = state.winner
    ? state.winner === 'draw' ? 'Unentschieden!' : `${sideName(state.winner)} gewinnt!`
    : view.aiThinking
      ? 'Gegner ist am Zug …'
      : state.phase === 'feld'
        ? 'Feldzug'
        : state.phase === 'karte'
          ? 'Karte spielen'
          : state.phase === 'draft'
            ? 'Draft'
            : state.phase === 'aktion'
              ? state.rules.mode === 'ap' ? `Aktionen: ${state.ap}/${state.rules.ap}` : 'Freier Zug'
            : '';

  const hpBox = (side: 'A' | 'B') => {
    const hp = Math.max(0, state.players[side].hqHp);
    const pct = Math.max(0, Math.min(100, (hp / HQ_HP) * 100));
    return `<div class="hpbox ${side === 'A' ? 'a' : 'b'}${state.active === side && !state.winner ? ' active' : ''}">
      <span class="lbl">${sideName(side)}</span><span class="hpbar"><i style="width:${pct}%"></i></span><b>${hp}</b></div>`;
  };
  const pips = state.rules.mode === 'ap' && state.phase === 'aktion' && !state.winner
    ? `<span class="pips" aria-label="${state.ap} von ${state.rules.ap} Aktionen">${Array.from({ length: state.rules.ap }, (_, i) => `<i class="${i < state.ap ? 'on' : ''}"></i>`).join('')}</span>`
    : '';
  const crystals = Array.from({ length: Math.max(me.maxMana, 1) }, (_, i) => `<i class="${i < me.mana ? 'on' : ''}"></i>`).join('');
  const events = (state.events ?? [])
    .filter((e) => state.turn <= e.until)
    .map((e) => `<span class="evchip">${e.id === 'fjordfrost' ? '❄ Fjordfrost' : '☁ Bergnebel'} · ${e.until - state.turn + 1}</span>`)
    .join('');
  const turnLabel = state.winner ? phaseText : view.aiThinking ? 'Gegner am Zug' : state.phase === 'aktion' ? 'Dein Zug' : phaseText;

  const opp: Side = view.humanSide === 'A' ? 'B' : 'A';
  const sidePanel = (side: Side, who: string) => {
    const p = state.players[side];
    const hp = Math.max(0, p.hqHp);
    const pct = Math.max(0, Math.min(100, (hp / HQ_HP) * 100));
    const active = state.active === side && !state.winner;
    const cry = Array.from({ length: Math.max(p.maxMana, 1) }, (_, i) => `<i class="${i < p.mana ? 'on' : ''}"></i>`).join('');
    const ap = active && state.rules.mode === 'ap' && state.phase === 'aktion'
      ? `<div class="srow"><span class="k">Aktionen</span><span class="pips">${Array.from({ length: state.rules.ap }, (_, i) => `<i class="${i < state.ap ? 'on' : ''}"></i>`).join('')}</span><b>${state.ap}/${state.rules.ap}</b></div>` : '';
    const banners = [0, 1].map((slot) => {
      const id = state.banners[side][slot];
      return id
        ? `<div class="mini banner" title="${CARDS[id].text ?? ''}"><span class="th" style="background-image:url('${artUrl(id)}')"></span><span class="nm">${CARDS[id].name}</span></div>`
        : `<div class="mini empty"><span class="th"></span><span class="nm">Banner frei</span></div>`;
    }).join('');
    const units = state.units.filter((u) => u.side === side).map((u) => {
      const c = CARDS[u.cardId];
      const frozen = u.frozenUntilTurn >= state.turn;
      return `<div class="mini unit${frozen ? ' frozen' : ''}"><span class="th" style="background-image:url('${artUrl(u.cardId)}')"></span><span class="nm">${c.name}${u.level > 1 ? ' ★' : ''}${frozen ? ' ❄' : ''}</span><span class="st"><i class="a">${effectiveAtk(state, u)}</i><i class="h${u.hp < u.maxHp ? ' hurt' : ''}">${u.hp}</i></span></div>`;
    }).join('') || '<div class="none">Keine Einheiten</div>';
    const evs = (state.events ?? []).filter((e) => e.side === side && state.turn <= e.until)
      .map((e) => `<span class="evchip">${e.id === 'fjordfrost' ? '❄ Fjordfrost' : '☁ Bergnebel'} · noch ${e.until - state.turn + 1}</span>`);
    if (side === view.humanSide && state.flood && state.turn <= state.flood.untilTurn) evs.push(`<span class="evchip">🌊 Flut · noch ${state.flood.untilTurn - state.turn + 1}</span>`);
    return `<section class="side ${side === 'A' ? 'a' : 'b'} ${side === view.humanSide ? 'me' : 'opp'}${active ? ' active' : ''}">
      <div class="plate main">
        <header><span class="who">${who}</span><span class="col">${sideName(side)}</span>${active ? '<span class="onturn">am Zug</span>' : ''}</header>
        <div class="bighp"><span class="hpbar"><i style="width:${pct}%"></i></span><b>${hp}</b><span class="k">Langhaus</span></div>
        <div class="srow"><span class="k">Mana</span><span class="crystals">${cry}</span><b>${p.mana}/${p.maxMana}</b></div>
        ${ap}
        <div class="srow small"><span title="Handkarten">✋ ${p.hand.length}/7</span><span title="Deck">🂠 ${p.deck.length}</span><span title="Runen">ᚱ ${runesHeld(state, side)}</span><span title="Einheiten">⚔ ${state.units.filter((u) => u.side === side).length}/5</span></div>
      </div>
      <div class="plate"><h4>Banner</h4><div class="minis">${banners}</div></div>
      <div class="plate"><h4>Auf dem Feld</h4><div class="minis units">${units}</div></div>
      ${evs.length ? `<div class="plate"><h4>Effekte</h4><div class="evs">${evs.join('')}</div></div>` : ''}
    </section>`;
  };

  root.innerHTML = `
    ${sidePanel(opp, 'Gegner')}
    ${sidePanel(view.humanSide, 'Du')}
    <div class="topbar"><span class="turn">${turnLabel}</span><span class="rnd">Runde ${state.players[state.active].round}${state.players[state.active].round % 3 === 2 ? ' · Draft bald' : ''}</span><button class="help hist" aria-label="Verlauf">☰</button><button class="help" aria-label="Regeln">?</button></div>
    <div class="status">
      ${hpBox('A')}
      <span class="phase"><span class="turn">${turnLabel}</span>${pips}</span>
      ${hpBox('B')}
      <span class="tools"><button class="help hist" aria-label="Verlauf">☰</button><button class="help" aria-label="Regeln">?</button></span>
    </div>
    <div class="bar">
      <span class="mana" title="Mana ${me.mana}/${me.maxMana}"><span class="crystals">${crystals}</span><b>${me.mana}/${me.maxMana}</b></span>
      <span class="stat" title="Einheiten auf dem Feld">⚔ ${state.units.filter((u) => u.side === view.humanSide).length}/5</span>
      <span class="stat" title="Gehaltene Runen">ᚱ ${runesHeld(state, view.humanSide)}</span>
      <span class="stat" title="Runde">Runde ${state.players[state.active].round}${state.players[state.active].round % 3 === 2 ? ' · Draft bald' : ''}</span>
      ${events ? `<span class="events">${events}</span>` : ''}
    </div>
    <div class="info">${view.infoHtml}</div>
    <div class="buttons"></div>
    <div class="handhead"><span>Hand</span><span>${me.hand.length}/7 · Deck ${me.deck.length}</span></div>
    <div class="hand"></div>
    <details class="log" open><summary>Letzter Zug</summary>${lastTurn(state.log)}</details>
  `;
  const buttons = root.querySelector<HTMLDivElement>('.buttons')!;
  const add = (label: string, fn: () => void, primary = false) => {
    const b = document.createElement('button');
    b.textContent = label;
    if (primary) b.classList.add('primary');
    else b.classList.add('secondary');
    b.onclick = fn;
    buttons.append(b);
  };
  root.querySelectorAll<HTMLButtonElement>('.help:not(.hist)').forEach((b) => (b.onclick = h.onHelp));
  root.querySelectorAll<HTMLButtonElement>('.hist').forEach((b) => (b.onclick = h.onHistory));
  if (state.winner) add('Neues Spiel', h.onNewGame, true);
  else if (!view.aiThinking) {
    if (view.attackPending) add('Angreifen!', h.onConfirmAttack, true);
    if (view.canSkipFeld) add('Bewegung überspringen', h.onSkipFeld);
    if (view.untargetedReady) add('Ausspielen', h.onPlayUntargeted, true);
    for (const c of view.slotChoices) add(c.label, () => h.onSlot(c.slot), true);
    if (view.canSkipKarte) add('Keine Karte – Zug beenden', h.onSkipKarte);
    if (view.canDraw) add('Karte ziehen (1 Aktion)', h.onDraw);
    if (view.canEndTurn) add('Zug beenden', h.onEndTurn);
  }

  const hand = root.querySelector<HTMLDivElement>('.hand')!;
  me.hand.forEach((id, i) => {
    const c = CARDS[id];
    const d = document.createElement('button');
    d.className = `card ${c.rarity}`;
    if ((state.phase === 'karte' || state.phase === 'aktion') && !view.playable.has(i)) d.classList.add('disabled');
    if (view.selectedCard === i) d.classList.add('selected');
    const mid = (me.hand.length - 1) / 2;
    d.style.setProperty('--r', `${(i - mid) * Math.min(7, 40 / Math.max(1, me.hand.length))}deg`);
    d.style.setProperty('--y', `${Math.abs(i - mid) ** 1.4 * 4}px`);
    d.style.setProperty('--i', String(i));
    d.innerHTML = `<span class="cost">${c.cost}</span><span class="art ${c.event ? 'event' : c.type}" style="background-image:url('${artUrl(id)}')"></span><strong>${c.name}</strong><small>${cardText(id)}</small>${c.type === 'unit' ? `<span class="atk">${c.atk}</span><span class="hpv">${c.hp}</span>` : ''}`;
    const t0 = view.drawn?.get(i);
    if (t0 !== undefined) {
      d.classList.add('drawn');
      d.style.animationDelay = `${Math.round(t0 - performance.now())}ms`;
    }
    d.dataset.idx = String(i);
    d.onclick = () => h.onCard(i);
    hand.append(d);
  });
}

/** Die Einträge des zuletzt abgeschlossenen Zugs (zwischen den letzten beiden Trennzeilen) plus laufende Einträge. */
function lastTurn(log: string[]): string {
  const seps = log.map((l, i) => (l.startsWith('— Zug') ? i : -1)).filter((i) => i >= 0);
  const prevStart = seps.length >= 2 ? seps[seps.length - 2] : -1;
  const curStart = seps.length >= 1 ? seps[seps.length - 1] : -1;
  const prev = log.slice(prevStart + 1, curStart === -1 ? undefined : curStart);
  const cur = curStart === -1 ? [] : log.slice(curStart + 1);
  const head = prevStart >= 0 ? friendly(log[prevStart]).replace(/—/g, '').trim() : 'Zug 1';
  const rows = [
    `<div class="lt">Letzter Zug (${head}):</div>`,
    ...(prev.length ? prev : ['nichts passiert']).map((l) => `<div>${friendly(l)}</div>`),
    ...(cur.length ? ['<div class="lt">Dieser Zug:</div>', ...cur.map((l) => `<div>${friendly(l)}</div>`)] : []),
  ];
  return rows.join('');
}
