import { CARDS } from '../core/cards';
import { runesHeld } from '../core/draft';
import { HQ_HP } from '../core/match';
import type { MatchState, Side } from '../core/types';
import { effectiveAtk } from '../core/abilities';
import { HERO_POWERS } from '../core/heroes';

/** Pfad zum Kartenbild (public/cards/<id>.webp). */
export const artUrl = (id: string) => `${import.meta.env.BASE_URL}cards/${id}.webp`;
// Kartenrahmen und Wert-Edelsteine (gemalte Assets) als CSS-Variablen bereitstellen
if (typeof document !== 'undefined') {
  const root = document.documentElement.style;
  const ui = (f: string) => `url('${new URL(`${import.meta.env.BASE_URL}ui/${f}.webp`, location.href).href}')`;
  for (const r of ['gewoehnlich', 'selten', 'episch', 'legendaer']) root.setProperty(`--frame-${r}`, ui(`frame-${r}`));
  for (const g of ['cost', 'atk', 'hp']) root.setProperty(`--gem-${g}`, ui(`gem-${g}`));
}
// Draft-Karten neigen sich ebenfalls zur Maus
if (typeof document !== 'undefined') document.addEventListener('pointermove', (e) => {
  const el = (e.target as Element | null)?.closest?.<HTMLElement>('.dcard2.tfcard');
  if (!el) return;
  const r = el.getBoundingClientRect();
  el.style.setProperty('--px', String(((e.clientX - r.left) / r.width) * 2 - 1));
  el.style.setProperty('--py', String(((e.clientY - r.top) / r.height) * 2 - 1));
});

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
  onHero(): void;
}

export interface HudView {
  humanSide: 'A' | 'B';
  playable: Set<number>;
  selectedCard: number | null;
  /** Nur ansehen (nicht spielbare Karte) mit Grund. */
  peekCard?: { idx: number; why: string } | null;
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
  /** Index der Karte, die gerade gezogen wird (Drag & Drop). */
  dragIdx?: number | null;
  /** Heldenkraft des Menschen: nutzbar, gerade gewählt, schon benutzt. */
  hero?: { usable: boolean; selected: boolean; used: boolean };
}

/** Einheiten, die schon einmal angezeigt wurden (Einblend-Animation nur beim ersten Mal). */
const seenUnits = new Set<string>();
/** Neue Partie: Einblend-Animationen wieder zulassen. */
export function resetHudMemory(): void { seenUnits.clear(); }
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

const TRIBE: Record<string, string> = { krieger: 'Krieger', bestie: 'Bestie', riese: 'Riese', gott: 'Gott', untoter: 'Untoter', zwerg: 'Zwerg' };

/** Kartenvorderseite (Hand, Draft): feste Zonen, damit Werte nie Text verdecken. */
export function cardFaceHtml(id: string): string {
  const c = CARDS[id];
  const kind = c.type === 'unit' ? `Einheit · ${TRIBE[c.tribe ?? ''] ?? 'Held'}` : c.type === 'banner' ? 'Banner' : c.event ? 'Ereignis' : 'Zauber';
  return `<span class="cost"><b>${c.cost}</b></span>`
    + `<span class="art ${c.event ? 'event' : c.type}" style="background-image:url('${artUrl(id)}')"></span>`
    + `<strong${c.name.length > 12 ? ' class="long"' : ''}><span>${c.name}</span></strong><em class="ctype">${kind}</em>`
    + `<small><span>${cardText(id)}</span></small>`
    + (c.type === 'unit' ? `<span class="atk"><b>${c.atk}</b></span><span class="hpv"><b>${c.hp}</b></span>` : '')
    + `<span class="gem" title="${c.rarity}"></span>`;
}

/** Maße der Hand (Breite, sichtbarer Teil) – auch für die Kamera-Abstände. */
export function handMetrics(n: number): { cw: number; ch: number; vis: number; step: number; desktop: boolean; rail: number } {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const desktop = window.matchMedia('(min-width: 900px) and (orientation: landscape)').matches;
  const cw = desktop ? Math.max(124, Math.min(168, vh * 0.19)) : Math.max(80, Math.min(104, vw * 0.25));
  const ch = cw * (1011 / 671);
  const vis = Math.round(desktop ? cw * 0.7 : cw * 0.82);
  const rail = desktop ? 74 : 112;
  const avail = desktop ? Math.min(vw - 2 * 300, 1000) : vw - 12;
  const step = n > 1 ? Math.min(cw * (desktop ? 0.6 : 0.72), (avail - cw) / (n - 1)) : 0;
  return { cw, ch, vis, step, desktop, rail };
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
  const desktop = typeof window !== 'undefined' && window.matchMedia('(min-width: 900px) and (orientation: landscape)').matches;
  const sidePanel = (side: Side, who: string) => {
    const p = state.players[side];
    const active = state.active === side && !state.winner;
    const units = state.units.filter((u) => u.side === side).map((u) => {
      const c = CARDS[u.cardId];
      const frozen = state.turn < u.frozenUntilTurn;
      const atk = effectiveAtk(state, u);
      const chips = [
        frozen ? '<span class="uchip ice">❄ eingefroren</span>' : '',
        u.keywords.includes('schild') && !u.shieldUsed ? '<span class="uchip">🛡 Schild</span>' : '',
        u.keywords.includes('waechter') ? '<span class="uchip">Wächter</span>' : '',
        u.summonedOnTurn === state.turn && !u.keywords.includes('ansturm') ? '<span class="uchip dim">frisch</span>' : '',
      ].join('');
      const stars = '★'.repeat(Math.max(0, u.level - 1));
      const enter = !seenUnits.has(u.uid);
      seenUnits.add(u.uid);
      return `<div class="ucard${enter ? ' enter' : ''}${frozen ? ' frozen' : ''}${c.rarity === 'legendaer' ? ' leg' : ''}" data-uid="${u.uid}">
        <span class="th" style="background-image:url('${artUrl(u.cardId)}')"></span>
        <div class="ub">
          <div class="un">${c.name}${stars ? ` <span class="lv">${stars}</span>` : ''}</div>
          <div class="us">👣 ${u.move}${u.range > 1 ? ` · ◎ ${u.range}` : ''} · Stufe ${u.level}</div>
          ${c.abilityText ? `<div class="ua">${c.abilityText}</div>` : ''}
          ${chips ? `<div class="uk">${chips}</div>` : ''}
        </div>
        <div class="ust"><span class="sv"><i class="a${atk > (c.atk ?? atk) ? ' up' : atk < (c.atk ?? atk) ? ' down' : ''}">${atk}</i>${atk !== (c.atk ?? atk) ? `<em class="${atk > (c.atk ?? atk) ? 'p' : 'm'}">${atk > (c.atk ?? atk) ? '+' : '−'}${Math.abs(atk - (c.atk ?? atk))}</em>` : ''}</span><span class="sv"><i class="h${u.hp < u.maxHp ? ' hurt' : ''}">${u.hp}</i>${u.maxHp > (c.hp ?? u.maxHp) ? `<em class="p">+${u.maxHp - (c.hp ?? u.maxHp)}</em>` : ''}</span></div>
      </div>`;
    }).join('') || '<div class="none">Keine Einheiten auf dem Feld</div>';
    const evs = (state.events ?? []).filter((e) => e.side === side && state.turn <= e.until)
      .map((e) => `<span class="evchip">${e.id === 'fjordfrost' ? '❄ Fjordfrost' : '☁ Bergnebel'} · noch ${e.until - state.turn + 1}</span>`);
    if (side === view.humanSide && state.flood && state.turn <= state.flood.untilTurn) evs.push(`<span class="evchip">🌊 Flut · noch ${state.flood.untilTurn - state.turn + 1}</span>`);
    return `<section class="side ${side === 'A' ? 'a' : 'b'} ${side === view.humanSide ? 'me' : 'opp'}${active ? ' active' : ''}">
      <header class="plate"><span class="who">${who}</span><span class="col">${sideName(side)}</span>
        <span class="cnt"><span title="Handkarten">✋ ${p.hand.length}</span><span title="Deck">🂠 ${p.deck.length}</span><span title="Gehaltene Runen">ᚱ ${runesHeld(state, side)}</span></span>${active ? '<span class="onturn">am Zug</span>' : ''}</header>
      ${heroChip(side)}
      <div class="units">${units}</div>
      ${evs.length ? `<div class="plate evs">${evs.join('')}</div>` : ''}
    </section>`;
  };
  function heroChip(side: Side): string {
    const hp = HERO_POWERS[state.players[side].faction];
    if (!hp) return '';
    const used = state.active === side && state.heroUsed;
    return `<div class="plate herochip${used ? ' used' : ''}" title="${hp.text}"><span class="hpic">${hp.icon}</span><span class="hptx"><b>${hp.name}</b><small>${hp.cost} Mana · ${hp.text}</small></span></div>`;
  }
  const apBar = state.rules.mode === 'ap' && state.phase === 'aktion' && !state.winner && !view.aiThinking && state.active === view.humanSide
    ? `<div class="apbar"><span class="k">Aktionen</span><span class="pips">${Array.from({ length: state.rules.ap }, (_, i) => `<i class="${i < state.ap ? 'on' : ''}"></i>`).join('')}</span><b>${state.ap}/${state.rules.ap}</b></div>`
    : '';

  root.innerHTML = `
    ${sidePanel(opp, 'Gegner')}
    ${sidePanel(view.humanSide, 'Du')}
    <button class="drawertab left" data-drawer="left" title="Einheiten des Gegners"><span>Gegner</span><b>⚔ ${state.units.filter((u) => u.side === opp).length}</b></button>
    <button class="drawertab right" data-drawer="right" title="Deine Einheiten"><span>Du</span><b>⚔ ${state.units.filter((u) => u.side === view.humanSide).length}</b></button>
    <div class="drawerscrim" data-drawer="close"></div>
    <div class="dtools"><span class="mturn">${turnLabel}</span><span class="rnd">Runde ${state.players[state.active].round}${state.players[state.active].round % 3 === 2 ? ' · Draft bald' : ''}</span><button class="help hist" aria-label="Verlauf">☰</button><button class="help" aria-label="Regeln">?</button></div>
    <div class="rail"><i></i></div><div class="sidebtn left"></div><div class="sidebtn right">${apBar}</div>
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
    <details class="log" open><summary>Letzte Züge</summary>${lastTurn(state.log)}</details>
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
  // Am Ende bietet nur der Abschlussbildschirm „Neue Partie“ an
  if (!state.winner && !view.aiThinking) {
    if (view.attackPending && !desktop) add('Angreifen!', h.onConfirmAttack, true);
    if (view.canSkipFeld) add('Bewegung überspringen', h.onSkipFeld);
    if (view.untargetedReady) add('Ausspielen', h.onPlayUntargeted, true);
    for (const c of view.slotChoices) add(c.label, () => h.onSlot(c.slot), true);
    if (view.canSkipKarte) add('Keine Karte – Zug beenden', h.onSkipKarte);
    const side = (cls: 'left' | 'right', label: string, fn: () => void) => {
      const b = document.createElement('button');
      b.innerHTML = label;
      b.onclick = fn;
      root.querySelector('.sidebtn.' + cls)!.append(b);
    };
    const hp = HERO_POWERS[me.faction];
    if (hp && view.hero && state.active === view.humanSide && state.phase === 'aktion') {
      const b = document.createElement('button');
      b.className = `heropower${view.hero.usable ? ' ready' : ''}${view.hero.selected ? ' sel' : ''}${view.hero.used ? ' used' : ''}`;
      b.title = `${hp.name}: ${hp.text}`;
      const why = view.hero.used ? 'schon genutzt' : view.hero.usable || view.hero.selected ? 'Heldenkraft · keine Aktion' : me.mana < hp.cost ? `zu wenig Mana (${hp.cost})` : 'kein Ziel';
      b.innerHTML = `<span class="medal"><i>${hp.icon}</i><em>${hp.cost}</em></span><span class="lbl">${hp.name}<small>${why}</small></span>`;
      b.disabled = !view.hero.usable && !view.hero.selected;
      b.onclick = h.onHero;
      root.querySelector('.sidebtn.left')!.append(b);
    }
    if (view.canEndTurn) {
      side('left', '<span class="ic">⏎</span><span class="l-long">Zug beenden</span><span class="l-short">Beenden</span>', h.onEndTurn);
      if (state.rules.mode === 'ap' && state.ap <= 0) root.querySelector('.sidebtn.left button:last-child')?.classList.add('nudge');
    }
    if (view.canDraw) side('right', '<span class="deck"><i></i><i></i><i></i></span><span class="lbl"><span class="l-long">Karte ziehen</span><span class="l-short">Ziehen</span></span><small>kostet 1 Aktion</small>', h.onDraw);
  }

  // Schubladen (Handy): Einheiten-Infos von links/rechts ausfahren
  root.querySelectorAll<HTMLElement>('[data-drawer]').forEach((b) => {
    b.onclick = () => {
      const d = b.dataset.drawer;
      const open = d === 'close' ? null : root.classList.contains(`open-${d}`) ? null : d;
      root.classList.remove('open-left', 'open-right');
      if (open) root.classList.add(`open-${open}`);
    };
  });
  const hand = root.querySelector<HTMLDivElement>('.hand')!;
  me.hand.forEach((id, i) => {
    const c = CARDS[id];
    const d = document.createElement('button');
    d.className = `card tfcard ${c.rarity}`;
    if ((state.phase === 'karte' || state.phase === 'aktion') && !view.playable.has(i)) d.classList.add('disabled');
    if (view.selectedCard === i && view.dragIdx !== i) d.classList.add('selected');
    const peek = view.peekCard?.idx === i;
    if (peek) d.classList.add('selected', 'peek');
    if (view.dragIdx === i) d.classList.add('dragging');
    const mid = (me.hand.length - 1) / 2;
    d.style.setProperty('--r', `${(i - mid) * Math.min(3, 18 / Math.max(1, me.hand.length))}deg`);
    // Ursprung fürs Vergrößern: Randkarten wachsen nach innen, damit sie im Bild bleiben
    d.style.setProperty('--ox', `${me.hand.length > 1 ? 8 + (i / (me.hand.length - 1)) * 84 : 50}%`);
    d.style.setProperty('--y', `${Math.abs(i - mid) ** 1.6 * 2}px`);
    d.style.setProperty('--i', String(i));
    d.innerHTML = cardFaceHtml(id) + (peek && view.peekCard!.why ? `<span class="why">${view.peekCard!.why}</span>` : '');
    const t0 = view.drawn?.get(i);
    if (t0 !== undefined) {
      d.classList.add('drawn');
      d.insertAdjacentHTML('beforeend', '<span class="cback" aria-hidden="true"></span>');
      d.style.animationDelay = `${Math.round(t0 - performance.now())}ms`;
    }
    d.dataset.idx = String(i);
    d.onclick = () => h.onCard(i);
    hand.append(d);
  });
  // Hand-Layout: Karten absolut, eng überlappend; sichtbarer Teil fest
  {
    const m = handMetrics(me.hand.length);
    hand.style.setProperty('--cw', `${m.cw}px`);
    hand.style.setProperty('--ch', `${m.ch}px`);
    hand.style.setProperty('--vis', `${m.vis}px`);
    hand.style.setProperty('--step', `${m.step}px`);
    hand.style.width = `${m.cw + Math.max(0, me.hand.length - 1) * m.step}px`;
    document.documentElement.style.setProperty('--hand-vis', `${m.vis}px`);
    document.documentElement.style.setProperty('--rail', `${m.rail}px`);
  }
  // Parallaxe: Neigung zur Maus/zum Finger
  const tilt = (el: HTMLElement, x: number, y: number) => {
    const r = el.getBoundingClientRect();
    el.style.setProperty('--px', String(Math.max(-1, Math.min(1, ((x - r.left) / r.width) * 2 - 1))));
    el.style.setProperty('--py', String(Math.max(-1, Math.min(1, ((y - r.top) / r.height) * 2 - 1))));
    el.classList.add('tilting');
  };
  const untilt = (el: HTMLElement) => { el.style.removeProperty('--px'); el.style.removeProperty('--py'); el.classList.remove('tilting'); };
  hand.querySelectorAll<HTMLElement>('.tfcard').forEach((el) => {
    el.addEventListener('pointermove', (e) => { if (el.classList.contains('selected') || e.pointerType === 'mouse') tilt(el, e.clientX, e.clientY); });
    el.addEventListener('pointerleave', () => untilt(el));
  });
  // Vergrößerte Karte im Bild halten (Layout-Box ist von Transforms unabhängig)
  const sel = hand.querySelector<HTMLElement>('.card.selected');
  if (sel) {
    const grow = parseFloat(getComputedStyle(sel).getPropertyValue('--grow')) || 1.5;
    const ox = parseFloat(sel.style.getPropertyValue('--ox')) / 100 || 0.5;
    const base = hand.getBoundingClientRect().left + sel.offsetLeft;
    const w = sel.offsetWidth;
    const left = base + w * ox * (1 - grow);
    const right = left + w * grow;
    const vw = window.innerWidth;
    const dx = left < 10 ? 10 - left : right > vw - 10 ? vw - 10 - right : 0;
    sel.style.setProperty('--dx', `${Math.round(dx)}px`);
  }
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
