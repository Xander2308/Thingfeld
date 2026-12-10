import { Tutorial } from './tutorial';
import { HERO_POWERS } from '../core/heroes';
import { applyAction, legalActions, type Action } from '../core/actions';
import { chooseAction } from '../core/ai';
import { cardCost, effectiveAtk, effectiveMove } from '../core/abilities';
import { CARDS, KEYWORD_TEXT } from '../core/cards';
import { previewAttack } from '../core/combat';
import { createMatch } from '../core/match';
import { runesHeld } from '../core/draft';
import type { Faction, MatchState, Rules, Side, Unit } from '../core/types';
import { artUrl, cardFaceHtml, friendly, handMetrics, renderHud, resetHudMemory } from './render-hud';
import { HQ_HP } from '../core/match';
import type { Fx, Highlight } from './render-map';
import { createBoard3D } from '../three/board3d';

type Selection = { kind: 'unit'; uid: string } | { kind: 'card'; handIndex: number } | { kind: 'hero' } | null;
type Inspect = { kind: 'unit'; uid: string } | { kind: 'card'; id: string; owner?: Side } | null;

export interface MatchOptions {
  seed: number;
  factions: Record<Side, Faction>;
  ai: Side | null;
  rules?: Rules;
  aiDepth?: 1 | 2;
  /** Geführtes Tutorial (Asen gegen leichte Jötunn-KI). */
  tutorial?: boolean;
  /** Karte (Standard: Thingtal). */
  mapId?: string;
  onExit(): void;
}

/** KI-Tempo: Absicht zeigen, ausführen, Animation abwarten. */
const AI_THINK = 650;
const AI_INTENT = 900;
const AI_AFTER = 1100;
const AI_TURN_START = 2100;
const FX_TIME = 1100;
const sideName = (s: Side) => (s === 'A' ? 'Blau' : 'Rot');
const TRIBE_NAME: Record<string, string> = { krieger: 'Krieger', bestie: 'Bestie', riese: 'Riese', gott: 'Gott', untoter: 'Untoter' };
const tribeTag = (id: string) => (CARDS[id].tribe ? ` <span class="tribe">${TRIBE_NAME[CARDS[id].tribe!]}</span>` : '');

const HELP = `
  <h2>So funktioniert ein Zug</h2>
  <p>Du hast pro Zug <b>3 Aktionen</b>, frei kombinierbar:</p>
  <ul>
    <li><b>Einheit ziehen</b> – beliebig oft, auch mit derselben Einheit. <b>Angreifen</b> – jede Einheit höchstens 1× pro Zug, danach ist sie fertig. Tippe sie an: <span class="y">gelbe Ringe</span> = ziehen, <span class="r">rote Ringe</span> = angreifen (Ziel antippen zeigt die Vorschau, „Angreifen!“ bestätigt).</li>
    <li><b>Karte spielen</b> – kostet zusätzlich Mana. Einheiten kommen auf deine drei Einstiege (die untereinander verbunden sind). Einheiten mit <b>Sprung</b> dürfen auf jeden freien Ort deiner Hälfte.</li>
    <li><b>Karte ziehen</b> – am Zugende wird nicht automatisch gezogen.</li>
    <li><b>Ereigniskarten</b> (☄) wirken auf die ganze Karte, z. B. Fjordfrost (niemand zieht) oder Bergnebel (auf den Höhen kein Kampf). Höchstens eine pro Zug.</li>
  </ul>
  <p>Nach 3 Aktionen endet der Zug automatisch, „Zug beenden“ geht jederzeit. Frisch eingesetzte Einheiten handeln erst im nächsten Zug.</p>
  <h2>Kampf</h2>
  <p>Nahkämpfer greifen benachbarte Feinde an, Fernkämpfer bis 2 Felder weit. Im Nahkampf schlägt der Verteidiger gleichzeitig zurück.
  Auf der Karte <i>Thingtal</i> gehört dir das Plateau auf deiner Seite: Vom Hain führt ein normaler Weg auf deinen <b>Ausguck</b> und weiter zum Runenstein. Die <b>Serpentinen</b> (gestrichelt, kosten 2 Bewegung) führen nur <b>hinunter</b> – hinaufklettern kann man dort nicht. Von der Höhe +15 % Schaden, von unten −15 %. Wer tötet, steigt eine Stufe auf (+10/+10); auf <b>Stufe 3</b> wird die Meisterschaft frei (goldener Rand).</p>
  <p>Ist deine Einheit höchstens <b>2 Felder</b> vom gegnerischen <b>Langhaus</b> entfernt, kann sie es angreifen – das Langhaus schlägt nicht zurück. Fällt es auf 0, hast du gewonnen.</p>
  <h2>Heldenkraft</h2>
  <p>Jedes Volk hat eine <b>Heldenkraft</b> (goldene Münze links neben der Hand): einmal pro Zug für 2 Mana (Zwerge: 3), sie kostet <b>keine Aktion</b> – auch nach deiner letzten Aktion kannst du sie noch nutzen, dann „Zug beenden“. Asen: <b>Walkürenkuss</b> (+10/+10 dauerhaft). Jötunn: <b>Felswurf</b> (20 Schaden an einer feindlichen Einheit). Vanen: <b>Seiðr</b> (Einheit heilt 30 oder Langhaus 10). Zwerge: <b>Schmiedehammer</b> (3 Mana: Einheit erhält einen Schild).</p>
  <h2>Runen, Banner, Draft</h2>
  <p>Jede Rune, auf der deine Einheit steht, macht am Ende deines Zugs 10 Schaden am gegnerischen Langhaus. Runen erhöhen außerdem die Chance auf seltene Karten im Draft.</p><p><b>Wer beginnt</b>, entscheidet eine Münze. Wer beginnt, hat im ersten Zug eine Aktion weniger; wer als Zweiter dran ist, ein Mana mehr.</p>
  <p><b>Banner</b> legst du neben dein Langhaus (2 Plätze); sie wirken dauerhaft. Alle 3 Runden darfst du eine Karte draften oder eine Einheit stärken. Höchstens <b>5 Einheiten</b> gleichzeitig.</p>
  <button class="primary close">Verstanden</button>`;

export function startMatch(root: HTMLElement, opts: MatchOptions): void {
  /** Münzwurf: wer beginnt (aus dem Seed, damit Partien reproduzierbar bleiben). */
  const firstSide: Side = opts.tutorial ? 'A' : (Math.abs(opts.seed) >> 3) % 2 === 0 ? 'A' : 'B';
  let state: MatchState = createMatch(opts.seed, opts.factions, opts.rules, firstSide, opts.tutorial ? 'referenz-v2' : opts.mapId);
  // Tutorial: etwas mehr Mana im ersten Zug, damit Karte UND Heldenkraft ausprobiert werden können
  if (opts.tutorial) state = { ...state, players: { ...state.players, A: { ...state.players.A, mana: state.players.A.mana + 2 } } };
  let introDone = false;
  let peek: { idx: number; why: string } | null = null;
  let selection: Selection = null;
  let inspect: Inspect = null;
  let pending: Action | null = null;
  let handover = false;
  let aiThinking = false;
  let fx: Fx = { pops: [] };
  let fxTimer = 0;
  let help = false;
  let history = false;
  let draftUpgrade = false;
  let aiTimer = 0;
  let autoEndTimer = 0;
  let disposed = false;
  let hovIdx: number | null = null;
  const life = new AbortController();
  resetHudMemory();
  /** Kampfschrei mit Ziel: Feld gewählt, Ziel steht noch aus. */
  let cryPlace: string | null = null;

  root.innerHTML = `
    <div class="game layout3d intro">
      <div class="board3d"><div class="banners top"></div><div class="banners bottom"></div><button class="zoomreset" aria-label="Gesamtansicht" title="Gesamtansicht">⤢</button><div class="toast" role="status"></div><div class="hqhud" data-side="A"></div><div class="hqhud" data-side="B"></div><div class="announce" aria-live="polite"></div><div class="buffbanner" hidden></div></div>
      <div class="hud"></div>
      <div class="overlay" hidden></div>
      <div class="seed">Seed ${opts.seed}</div>
      <div class="loading2"><div class="lmed"><span class="lring"></span><span class="lbone"><i>ᚦ</i><i>ᚠ</i><i>ᛏ</i><i>ᚱ</i></span></div>
        <div class="ltitle">Thingfeld</div><div class="lsub">Die Welt entsteht …</div><div class="lbar"><span></span></div></div>
    </div>`;
  const stage = root.querySelector<HTMLDivElement>('.board3d')!;
  const bannersTop = stage.querySelector<HTMLDivElement>('.banners.top')!;
  const bannersBottom = stage.querySelector<HTMLDivElement>('.banners.bottom')!;
  const toastEl = stage.querySelector<HTMLDivElement>('.toast')!;
  const announceEl = stage.querySelector<HTMLDivElement>('.announce')!;
  const buffBanner = stage.querySelector<HTMLDivElement>('.buffbanner')!;
  const hqHuds = [...stage.querySelectorAll<HTMLDivElement>('.hqhud')];
  const isDesktop = () => window.matchMedia('(min-width: 900px) and (orientation: landscape)').matches;
  /** Kleiner Hinweis über der Hand. */
  let hintTimer = 0;
  const hintEl = document.createElement('div');
  hintEl.className = 'handhint';
  stage.append(hintEl);
  const tut = opts.tutorial ? new Tutorial(stage, () => humanSide()) : null;
  if (tut) tut.onChange = () => render();
  function hint(text: string) {
    hintEl.textContent = text;
    hintEl.classList.remove('on');
    void hintEl.offsetWidth;
    hintEl.classList.add('on');
    clearTimeout(hintTimer);
    hintTimer = window.setTimeout(() => hintEl.classList.remove('on'), 2200);
  }
  /** Großer Schriftzug in der Bildmitte für jede Aktion. */
  let announceTimer = 0;
  function announce(main: string, sub = '', side?: Side) {
    announceEl.innerHTML = `<span class="big">${main}</span>${sub ? `<span class="sub">${sub}</span>` : ''}`;
    announceEl.className = `announce ${side ?? ''}`;
    void announceEl.offsetWidth;
    announceEl.classList.add('on');
    clearTimeout(announceTimer);
    announceTimer = window.setTimeout(() => announceEl.classList.remove('on'), 1700);
  }
  /** Lebensleiste, Mana und Banner direkt am Langhaus – folgt der Kamera. */
  const hqSeen: Record<Side, number> = { A: HQ_HP, B: HQ_HP };
  const hqHit: Record<Side, { t: number; from: number; d: number }> = { A: { t: -1e9, from: 100, d: 0 }, B: { t: -1e9, from: 100, d: 0 } };
  function hqHudHtml(side: Side) {
    const p = state.players[side];
    const hp = Math.max(0, p.hqHp);
    const pct = Math.max(0, Math.min(100, (hp / HQ_HP) * 100));
    if (hp < hqSeen[side]) hqHit[side] = { t: performance.now() + 420, from: Math.max(0, Math.min(100, (hqSeen[side] / HQ_HP) * 100)), d: hqSeen[side] - hp };
    hqSeen[side] = hp;
    const age = performance.now() - hqHit[side].t;
    const hitCls = age < 1400 ? ' hit' : '';
    const hitStyle = age < 1400 ? ` style="--from:${hqHit[side].from}%;animation-delay:${-Math.max(0, age)}ms"` : '';
    const ghost = age < 1400 ? `<i class="ghost" style="--from:${hqHit[side].from}%;--to:${pct}%;animation-delay:${-Math.max(0, age)}ms"></i>` : '';
    const delta = age < 1400 ? `<span class="hqdelta" style="animation-delay:${-Math.max(0, age)}ms">−${hqHit[side].d}</span>` : '';
    const cry = Array.from({ length: Math.max(p.maxMana, 1) }, (_, i) => `<i class="${i < p.mana ? 'on' : ''}"></i>`).join('');
    const [b1, b2] = [0, 1].map((slot) => {
      const id = state.banners[side][slot];
      return id
        ? `<button class="bchip ${side}" data-banner="${side}:${slot}" title="${CARDS[id].name}: ${CARDS[id].text ?? ''}"><span class="th" style="background-image:url('${artUrl(id)}')"></span></button>`
        : `<span class="bchip empty" title="Freier Bannerplatz">⚑</span>`;
    });
    return `${b1}<div class="hqhp ${side}${state.active === side && !state.winner ? ' active' : ''}${hitCls}"${hitStyle}><span class="hpbar">${ghost}<i style="width:${pct}%"></i></span><b>${hp}</b><span class="crystals" title="Mana ${p.mana}/${p.maxMana}">${cry}</span>${delta}</div>${b2}`;
  }
  function placeHqHuds() {
    if (!board) return;
    const sr = stage.getBoundingClientRect();
    for (const el of hqHuds) {
      const side = el.dataset.side as Side;
      const pt = board.screenOf(hqPlace(side), 0);
      const near = side === humanSide();
      el.style.left = `${pt.x - sr.left}px`;
      if (near) { el.style.top = `${pt.y - sr.top + 30}px`; el.style.bottom = ''; }
      else { el.style.top = ''; el.style.bottom = `${sr.bottom - pt.y + 64}px`; }
      el.classList.toggle('near', near);
    }
  }
  const hudLoop = () => { if (disposed) return; placeHqHuds(); requestAnimationFrame(hudLoop); };
  requestAnimationFrame(hudLoop);
  // Aufbau der 3D-Welt kurz verzögern, damit der Ladehinweis erscheint
  let board: ReturnType<typeof createBoard3D> | null = null;
  requestAnimationFrame(() => setTimeout(() => {
    if (disposed) return;
    const q = new URLSearchParams(location.search).get('q');
    board = createBoard3D(stage, state, { quality: q === 'low' || q === 'mid' || q === 'high' ? q : undefined, introPending: true });
    const ld = root.querySelector<HTMLElement>('.loading2');
    root.querySelector('.game')!.classList.add('intro');
    startCinematic(ld);
    if (location.search.includes('debug')) (window as unknown as Record<string, unknown>).__tf = { screenOf: (id: string, h?: number) => board!.screenOf(id, h), state: () => state, zoomed: () => board!.isZoomed(), coin: (blue: boolean) => board!.coinToss(blue, () => {}), mutate: (f: (s: MatchState) => MatchState) => { state = f(state); render(); } };
    render();
  }, 30));
  const ro = new ResizeObserver(() => board?.resize());
  ro.observe(stage);
  const hud = root.querySelector<HTMLDivElement>('.hud')!;
  const overlay = root.querySelector<HTMLDivElement>('.overlay')!;

  const humanSide = (): Side => (opts.ai ? (opts.ai === 'A' ? 'B' : 'A') : state.active);
  const isHumanTurn = () => !state.winner && state.active === humanSide();
  const legal = () => (isHumanTurn() ? legalActions(state) : []);
  const firstIndexOf = (i: number) => state.players[state.active].hand.indexOf(state.players[state.active].hand[i]);
  const unitAt = (placeId: string) => state.units.find((u) => u.place === placeId);
  const unitById = (uid: string) => state.units.find((u) => u.uid === uid);
  const adjacent = (a: string, b: string) => state.map.edges.some((e) => (e.a === a && e.b === b) || (e.a === b && e.b === a));
  const hqPlace = (side: Side) => state.map.places.find((p) => p.kind === 'hq' && p.side === side)!.id;

  function actionsForSelection(): Action[] {
    if (!selection) return [];
    const sel = selection;
    if (sel.kind === 'hero') return legal().filter((a) => a.type === 'hero');
    return legal().filter((a) =>
      sel.kind === 'unit'
        ? (a.type === 'move' || a.type === 'attack') && a.uid === sel.uid
        : a.type === 'play' && a.handIndex === firstIndexOf(sel.handIndex),
    );
  }

  function placeOfAction(a: Action, s: MatchState = state): string | undefined {
    if (a.type === 'move') return a.to;
    if (a.type === 'attack') {
      const t = a.target;
      return t.kind === 'hq' ? hqPlace(t.side) : s.units.find((u) => u.uid === t.uid)?.place;
    }
    if (a.type === 'play' || a.type === 'hero') return a.place ?? (a.targetUid ? s.units.find((u) => u.uid === a.targetUid)?.place : undefined);
    return undefined;
  }

  function highlight(): Highlight {
    if (draftUpgrade && state.phase === 'draft') {
      return { places: state.units.filter((u) => u.side === state.active).map((u) => u.place), targets: [] };
    }
    const places: string[] = [];
    const targets: string[] = [];
    if (cryPlace) {
      places.push(cryPlace);
      for (const a of actionsForSelection()) {
        if (a.type !== 'play' || a.place !== cryPlace || !a.targetUid) continue;
        const t = unitById(a.targetUid);
        if (t) targets.push(t.place);
      }
      return { places, targets, pending: undefined };
    }
    for (const a of actionsForSelection()) {
      const p = placeOfAction(a);
      if (!p) continue;
      const isHq = state.map.places.find((q) => q.id === p)?.kind === 'hq';
      if (a.type === 'move' || (a.type === 'play' && a.place && !isHq)) places.push(p);
      else targets.push(p);
    }
    return {
      places,
      targets,
      selected: selection?.kind === 'unit' ? selection.uid : undefined,
      pending: pending ? placeOfAction(pending) : undefined,
    };
  }

  function effectsOf(before: MatchState, a: Action, after: MatchState): Fx {
    const pops: Fx['pops'] = [];
    for (const u of before.units) {
      const now = after.units.find((x) => x.uid === u.uid);
      if (!now) pops.push({ place: u.place, text: '✝' });
      else if (now.hp < u.hp) pops.push({ place: now.place, text: `−${u.hp - now.hp}` });
      else if (now.hp > u.hp) pops.push({ place: now.place, text: `+${now.hp - u.hp}` });
    }
    for (const side of ['A', 'B'] as const) {
      const d = before.players[side].hqHp - after.players[side].hqHp;
      if (d > 0) pops.push({ place: hqPlace(side), text: `−${d}` });
      else if (d < 0) pops.push({ place: hqPlace(side), text: `+${-d}` });
    }
    let arrow: Fx['arrow'];
    if (a.type === 'attack') {
      const from = before.units.find((u) => u.uid === a.uid)?.place;
      const to = placeOfAction(a, before);
      if (from && to) arrow = { from, to };
    }
    const summons = after.units.filter((u) => !before.units.some((b) => b.uid === u.uid)).map((u) => ({ place: u.place, rarity: CARDS[u.cardId].rarity }));
    return { arrow, pops, summons };
  }

  function apply(a: Action) {
    const before = state;
    state = applyAction(state, a);
    fx = effectsOf(before, a, state);
    clearTimeout(fxTimer);
    clearTimeout(autoEndTimer);
    if (fx.pops.length || fx.arrow || fx.summons?.length) fxTimer = window.setTimeout(() => { fx = { pops: [] }; render(); }, FX_TIME);
  }

  /** Was gerade passiert ist, als großer Schriftzug. */
  function announceAction(a: Action, actor: Side, lines: string[]) {
    const who = actor === humanSide() ? 'Du' : 'Gegner';
    const rest = lines.filter((l) => !l.startsWith('— Zug')).map(friendlyLine);
    const sub = rest.slice(0, 2).join(' · ');
    if (a.type === 'play') {
      const id = state.log.length ? (lines.find((l) => / spielt /.test(l))?.match(/spielt (.+?)( auf| an|$)/)?.[1] ?? '') : '';
      const how = CARDS[state.units.find((u) => u.place === a.place)?.cardId ?? '']?.keywords?.includes('sprung') ? 'per Sprung' : '';
      announce(id || 'Karte gespielt', [who === 'Du' ? 'ausgespielt' : 'vom Gegner', how].filter(Boolean).join(' · '), actor);
    } else if (a.type === 'attack') announce('Angriff!', sub, actor);
    else if (a.type === 'move') announce('Vorrücken', sub, actor);
    else if (a.type === 'hero') announce(HERO_POWERS[state.players[actor].faction].name, rest.slice(0, 1).join('') || (who === 'Du' ? 'Heldenkraft' : 'Heldenkraft des Gegners'), actor);
    else if (a.type === 'draw') announce('Karte gezogen', who === 'Du' ? '' : 'vom Gegner', actor);
    else if (a.type === 'endTurn') announce(actor === humanSide() ? 'Gegner ist am Zug' : 'Du bist am Zug', '', actor === 'A' ? 'B' : 'A');
    if (state.winner) announce(state.winner === 'draw' ? 'Unentschieden' : state.winner === humanSide() ? 'Sieg!' : 'Niederlage', '', state.winner === 'draw' ? undefined : state.winner);
  }

  function act(a: Action) {
    if (disposed) return;
    const before = state.active;
    if (a.type === 'play') {
      const cardEl = hud.querySelector<HTMLElement>(`.card[data-idx="${selection?.kind === 'card' ? selection.handIndex : a.handIndex}"]`);
      flyCard(state.players[state.active].hand[a.handIndex], cardEl?.getBoundingClientRect() ?? null, placeOfAction(a));
      lastHand = state.players[humanSide()].hand.filter((_, i) => i !== a.handIndex);
    }
    cryPlace = null;
    const logBefore = state.log.length;
    const actor = state.active;
    apply(a);
    tut?.action(a, state);
    if (a.type !== 'endTurn' && state.active !== actor) tut?.action({ type: 'endTurn' }, state); // automatisch beendeter Zug
    announceAction(a, actor, state.log.slice(logBefore));
    selection = state.bonus && isHumanTurn() ? { kind: 'unit', uid: state.bonus.uid } : null;
    pending = null;
    if (!opts.ai && !state.winner && state.active !== before) handover = true;
    render();
    scheduleAi();
  }

  let aiIntent: Highlight | null = null;
  let aiTurnSeen = -1;
  function scheduleAi() {
    if (disposed) return;
    if (!opts.ai || state.winner || state.active !== opts.ai || aiThinking || !introDone) return;
    aiThinking = true;
    render();
    // Zu Zugbeginn länger warten, damit die Ansage „Gegner ist am Zug“ ausklingt
    const turnStart = aiTurnSeen !== state.turn;
    aiTurnSeen = state.turn;
    aiTimer = window.setTimeout(() => {
      if (disposed) return;
      const a = chooseAction(state, { depth: opts.aiDepth ?? 1 });
      // Absicht sichtbar machen: wer handelt, wohin/auf wen
      const who = a.type === 'move' || a.type === 'attack' ? a.uid : undefined;
      const where = placeOfAction(a);
      const showIntent = !!(who || where) && a.type !== 'draftPick';
      if (showIntent) {
        aiIntent = {
          places: a.type === 'move' || (a.type === 'play' && a.place && !a.targetUid) ? [where!] : [],
          targets: a.type === 'attack' || a.type === 'hero' || (a.type === 'play' && a.targetUid) ? [where!] : [],
          selected: who,
          pending: a.type === 'attack' ? where : undefined,
        };
        if (a.type === 'play' && !isDesktop()) toast(`${sideName(state.active)} spielt ${CARDS[state.players[state.active].hand[a.handIndex]].name}`);
        render();
      }
      aiTimer = window.setTimeout(() => {
        if (disposed) return;
        aiIntent = null;
        if (a.type === 'play') flyCard(state.players[state.active].hand[a.handIndex], null, placeOfAction(a));
        const logBefore = state.log.length;
        const actor = state.active;
        apply(a);
        const lines = state.log.slice(logBefore).filter((l) => !l.startsWith('— Zug'));
        announceAction(a, actor, lines);
        if (lines.length && !isDesktop()) toast(lines.slice(0, 2).map(friendlyLine).join(' · '));
        render();
        aiTimer = window.setTimeout(() => {
          aiThinking = false;
          render();
          scheduleAi();
        }, a.type === 'endTurn' || a.type === 'draw' ? AI_THINK : AI_AFTER);
      }, showIntent ? AI_INTENT : 200);
    }, turnStart ? AI_TURN_START : AI_THINK);
  }

  /** Wie viel Fläche die schwebenden Anzeigen über der Karte belegen. */
  function updateInsets() {
    if (!board) return;
    // (Maße fest – siehe CSS)
    const desktop = window.matchMedia('(min-width: 900px) and (orientation: landscape)').matches;
    let top = 0;
    let bottom = 0;
    const hm = handMetrics(state.players[humanSide()].hand.length);
    if (desktop) {
      // Topbar oben; unten sichtbarer Handteil + eigene Langhaus-Anzeige
      const bot = hm.rail + hm.vis + 12;
      stage.style.setProperty('--inset-top', '96px');
      stage.style.setProperty('--inset-bottom', `${bot}px`);
      const pw = parseFloat(getComputedStyle(root.querySelector('.game')!).getPropertyValue('--pw')) || 300;
      board.setInsets({ top: 96, bottom: bot, left: pw * 0.4, right: pw * 0.4 });
      return;
    }
    // Handy: unten Hand, darüber Knopfreihe, darüber eigene Langhaus-Anzeige
    top = 92;
    bottom = Math.round(hm.rail + hm.vis + 10);
    void desktop;
    stage.style.setProperty('--inset-top', `${top}px`);
    stage.style.setProperty('--inset-bottom', `${bottom}px`);
    board.setInsets({ top, bottom, left: 0, right: 0 });
  }
  window.addEventListener('resize', () => requestAnimationFrame(updateInsets), { signal: life.signal });

  let toastTimer = 0;
  function toast(text: string) {
    toastEl.textContent = text;
    toastEl.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toastEl.classList.remove('on'), 2400);
  }
  const friendlyLine = (l: string) => l.replace(/^A(?=[ :])/, 'Blau').replace(/^B(?=[ :])/, 'Rot').replace(/ von A /g, ' von Blau ').replace(/ von B /g, ' von Rot ');

  function onPlace(placeId: string) {
    const u = unitAt(placeId);
    inspect = u ? { kind: 'unit', uid: u.uid } : inspect;
    if (!isHumanTurn() || handover) return render();
    if (draftUpgrade && state.phase === 'draft') {
      if (u && u.side === state.active) {
        draftUpgrade = false;
        return act({ type: 'draftPick', choice: 3, targetUid: u.uid });
      }
      return render();
    }
    if (cryPlace) {
      const hit = actionsForSelection().find((a) => a.type === 'play' && a.place === cryPlace && a.targetUid && unitById(a.targetUid)?.place === placeId);
      if (hit) return act(hit);
      cryPlace = null;
      return render();
    }
    const match = actionsForSelection().find((a) => placeOfAction(a) === placeId);
    if (match) {
      if (match.type === 'play' && match.place === placeId && match.targetUid) {
        cryPlace = placeId;
        return render();
      }
      if (match.type !== 'attack') return act(match);
      if (isDesktop()) { hidePreview(); return act(match); }
      if (pending && JSON.stringify(pending) === JSON.stringify(match)) return act(match);
      pending = match;
      return render();
    }
    pending = null;
    if (u && u.side === state.active && (state.phase === 'feld' || state.phase === 'aktion') && legal().some((a) => (a.type === 'move' || a.type === 'attack') && a.uid === u.uid)) {
      selection = selection?.kind === 'unit' && selection.uid === u.uid ? null : { kind: 'unit', uid: u.uid };
    } else if (!u) {
      selection = null;
    }
    render();
  }

  /* ---------- Karten direkt aufs Feld ziehen ---------- */
  let dragIdx: number | null = null;
  let dragStart: { x: number; y: number; idx: number; id: string } | null = null;
  let dragTarget: string | null = null;
  let suppressCardClick = false;
  const nearestHighlighted = (x: number, y: number, radius: number): string | null => {
    if (!board) return null;
    const hl = highlight();
    let best = radius;
    let id: string | null = null;
    for (const c of [...hl.places, ...hl.targets]) {
      const pt = board.screenOf(c, 0.2);
      const d = Math.hypot(pt.x - x, pt.y - y);
      if (d < best) { best = d; id = c; }
    }
    return id;
  };
  hud.addEventListener('pointerdown', (ev) => {
    const el = (ev.target as Element).closest<HTMLElement>('.hand .card');
    if (!el && peek) { peek = null; render(); }
    if (!el || ev.button !== 0 || !isHumanTurn()) return;
    const idx = Number(el.dataset.idx);
    dragStart = { x: ev.clientX, y: ev.clientY, idx, id: state.players[humanSide()].hand[idx] };
  });
  window.addEventListener('pointermove', (ev) => {
    if (disposed) return;
    if (!dragStart) return;
    if (dragIdx === null) {
      if (Math.hypot(ev.clientX - dragStart.x, ev.clientY - dragStart.y) < 10) return;
      // Ziehen beginnt: Karte auswählen, Geist erzeugen
      const idx = dragStart.idx;
      const playableNow = legal().some((a) => a.type === 'play' && a.handIndex === firstIndexOf(idx));
      if (!playableNow) { dragStart = null; return; }
      selection = { kind: 'card', handIndex: idx };
      cryPlace = null;
      peek = null;
      pending = null;
      dragIdx = idx;
      render();
    }
    // Die echte Karte folgt dem Finger/der Maus (kein Geisterbild, keine Großansicht)
    const t = nearestHighlighted(ev.clientX, ev.clientY, 80);
    dragTarget = t;
    const el = hud.querySelector<HTMLElement>(`.hand .card[data-idx="${dragIdx}"]`);
    if (el) {
      el.style.setProperty('--dragx', `${ev.clientX - dragStart.x}px`);
      el.style.setProperty('--dragy', `${ev.clientY - dragStart.y}px`);
      el.classList.toggle('over', !!t);
    }
    board?.update(state, { ...boardView(), pending: t ?? undefined });
  }, { signal: life.signal });
  // Hover der Hand per JS: nur im Ruhestreifen der Karten, damit eine hochgezogene Karte
  // beim Weg aufs Brett nicht "klebt" und Klicks aufs Feld abfängt.
  function applyHov() {
    hud.querySelectorAll<HTMLElement>('.hand .tfcard').forEach((c) => c.classList.toggle('hov', hovIdx !== null && Number(c.dataset.idx) === hovIdx));
  }
  window.addEventListener('pointermove', (ev) => {
    if (disposed || ev.pointerType !== 'mouse') return;
    let next: number | null = null;
    if (dragIdx === null) {
      const cards = [...hud.querySelectorAll<HTMLElement>('.hand .tfcard')];
      const rest = cards.find((c) => !c.classList.contains('hov') && !c.classList.contains('selected'));
      const top = rest ? rest.getBoundingClientRect().top : Infinity;
      if (ev.clientY >= top - 4) {
        const hit = document.elementsFromPoint(ev.clientX, ev.clientY).find((e) => (e as HTMLElement).closest?.('.hand .tfcard'));
        const card = (hit as HTMLElement | undefined)?.closest<HTMLElement>('.hand .tfcard');
        if (card && !card.classList.contains('selected')) next = Number(card.dataset.idx);
      }
    }
    if (next !== hovIdx) { hovIdx = next; applyHov(); }
  }, { signal: life.signal });
  document.addEventListener('pointerleave', () => { if (hovIdx !== null) { hovIdx = null; applyHov(); } }, { signal: life.signal });
  window.addEventListener('pointercancel', () => {
    // Geste vom Browser abgebrochen: Ziehen sauber beenden
    if (disposed || !dragStart) return;
    dragStart = null;
    if (dragIdx !== null) { dragIdx = null; dragTarget = null; selection = null; render(); }
  }, { signal: life.signal });
  window.addEventListener('pointerup', (ev) => {
    if (disposed) return;
    if (!dragStart) return;
    const wasDrag = dragIdx !== null;
    dragStart = null;
    if (!wasDrag) return;
    suppressCardClick = true;
    setTimeout(() => (suppressCardClick = false), 0);
    dragIdx = null;
    const target = dragTarget;
    dragTarget = null;
    const overBoard = ev.clientY < stage.getBoundingClientRect().bottom - 200;
    const untargeted = actionsForSelection().find((a) => a.type === 'play' && !a.place && !a.targetUid && a.slot === undefined);
    if (target) onPlace(target);
    else if (untargeted && overBoard) act(untargeted);
    else {
      // zurück in die Hand federn (Übergang per CSS)
      selection = null;
      render();
    }
  }, { signal: life.signal });

  /* ---------- Angriff: Vorschau beim Überfahren, Klick greift sofort an ---------- */
  const previewEl = document.createElement('div');
  previewEl.className = 'atkpreview';
  stage.append(previewEl);
  let previewFor: string | null = null;
  function showAttackPreview(x: number, y: number) {
    if (selection?.kind !== 'unit' || dragIdx !== null) { hidePreview(); return; }
    const t = nearestHighlighted(x, y, 56);
    const a = t ? actionsForSelection().find((q) => q.type === 'attack' && placeOfAction(q) === t) : undefined;
    if (!a || a.type !== 'attack' || !board) { hidePreview(); return; }
    if (previewFor === t) return;
    previewFor = t;
    const pv = previewAttack(state, a.uid, a.target);
    const pt = board.screenOf(t!, 1.6);
    const sr = stage.getBoundingClientRect();
    const hq = a.target.kind === 'hq';
    previewEl.innerHTML = `<span class="dmg">−${pv.toDefender}</span>${pv.defenderDies ? '<span class="tag kill">tötet</span>' : ''}${hq ? '<span class="tag">Langhaus</span>' : pv.toAttacker ? `<span class="back">Gegenschlag −${pv.toAttacker}${pv.attackerDies ? ' · stirbt' : ''}</span>` : '<span class="back ok">kein Gegenschlag</span>'}`;
    previewEl.style.left = `${pt.x - sr.left}px`;
    previewEl.style.top = `${pt.y - sr.top}px`;
    previewEl.classList.add('on');
    board.update(state, { ...boardView(), pending: t! });
  }
  function hidePreview() {
    if (!previewFor) return;
    previewFor = null;
    previewEl.classList.remove('on');
    board?.update(state, boardView());
  }
  stage.addEventListener('pointermove', (ev) => { if (ev.pointerType === 'mouse') showAttackPreview(ev.clientX, ev.clientY); });
  stage.addEventListener('pointerleave', hidePreview);

  root.addEventListener('click', (ev) => {
    if (disposed || !(ev.target as Element).closest('[data-cancel-upgrade]')) return;
    draftUpgrade = false;
    render();
  });
  stage.addEventListener('click', (ev) => {
    if ((ev.target as Element).closest('.zoomreset')) { board?.resetView(); return; }
    const chip = (ev.target as Element).closest('[data-banner]');
    if (chip) {
      const [side, slot] = chip.getAttribute('data-banner')!.split(':');
      const id = state.banners[side as Side][Number(slot)];
      if (id) { inspect = { kind: 'card', id, owner: side as Side }; render(); }
      return;
    }
    const hl = highlight();
    const cands = [...hl.places, ...hl.targets];
    let id: string | null | undefined = null;
    if (board && cands.length) {
      // Großzügig: der nächste hervorgehobene Ort im Umkreis gewinnt
      let best = 56;
      for (const c of cands) {
        const pt = board.screenOf(c, 0.2);
        const d = Math.hypot(pt.x - ev.clientX, pt.y - ev.clientY);
        if (d < best) { best = d; id = c; }
      }
    }
    id = id ?? board?.pick(ev.clientX, ev.clientY, new Set(cands));
    if (id) onPlace(id);
    else if (peek !== null || selection?.kind === 'card') { peek = null; if (selection?.kind === 'card') selection = null; pending = null; render(); }
  });
  window.addEventListener('keydown', (ev) => {
    if (disposed || ev.key !== 'Escape') return;
    if (help || history) { help = false; history = false; }
    else { peek = null; selection = null; pending = null; cryPlace = null; }
    render();
  }, { signal: life.signal });
  let hoverAt = 0;
  stage.addEventListener('pointermove', (ev) => {
    if (ev.pointerType !== 'mouse' || performance.now() - hoverAt < 120) return;
    hoverAt = performance.now();
    const id = board?.pick(ev.clientX, ev.clientY);
    const u = id && unitAt(id);
    if (u && !(inspect?.kind === 'unit' && inspect.uid === u.uid)) {
      inspect = { kind: 'unit', uid: u.uid };
      render();
    }
  });
  overlay.addEventListener('click', (ev) => {
    const t = ev.target as Element;
    const pick = t.closest('[data-pick]');
    if (pick) {
      const choice = Number(pick.getAttribute('data-pick'));
      if (choice === 3) { draftUpgrade = true; return render(); }
      return act({ type: 'draftPick', choice });
    }
    if (draftOpen()) return;
    if ((help || history) && !t.closest('.close') && t.closest('.helpbox')) return;
    handover = false;
    help = false;
    history = false;
    render();
  });

  function abilityLines(id: string, level: number): string {
    const c = CARDS[id];
    if (c.type !== 'unit') return c.text ? `<div>${c.text}</div>` : '';
    const kws = (c.keywords ?? []).filter((k) => !(c.abilityText ?? '').toLowerCase().startsWith(k)).map((k) => `<li>${KEYWORD_TEXT[k]}</li>`).join('');
    const master = level >= 3;
    const mastery = c.masteryText ? `<div class="${master ? 'mastery on' : 'mastery'}">★ Stufe 3: ${c.masteryText}${master ? '' : ' (noch gesperrt)'}</div>` : '';
    return `<div>✦ ${c.abilityText ?? ''}</div>
      ${mastery}
      ${kws ? `<ul>${kws}</ul>` : ''}`;
  }

  function unitInfo(u: Unit): string {
    const c = CARDS[u.cardId];
    const fresh = u.summonedOnTurn >= state.turn ? ' · <i>gerade eingesetzt</i>' : '';
    const frozen = state.turn < u.frozenUntilTurn ? ' · ❄ eingefroren' : '';
    const notes: string[] = [];
    if (u.side === state.active && isHumanTurn()) {
      if (state.acted.includes(u.uid)) notes.push('Hat in diesem Zug schon angegriffen.');
      const guards = state.units.filter((e) => e.side !== u.side && e.keywords.includes('waechter') && adjacent(u.place, e.place));
      if (guards.length) notes.push(`Wächter daneben (${guards.map((g) => CARDS[g.cardId].name).join(', ')}): nur er kann angegriffen werden.`);
      if (state.rules.mode === 'ap' && state.ap <= 0) notes.push('Keine Aktionen mehr in diesem Zug.');
    }
    const noteHtml = notes.length ? `<div class="hint">⚠ ${notes.join(' ')}</div>` : '';
    return `<div class="title"><b>${c.name}</b>${tribeTag(u.cardId)} <span class="tag ${u.side}">${sideName(u.side)}</span> Stufe ${u.level}${fresh}${frozen}</div>
      <div>⚔ ${effectiveAtk(state, u)} · ♥ ${u.hp}/${u.maxHp} · Bewegung ${effectiveMove(state, u)} · Reichweite ${u.range}</div>
      ${abilityLines(u.cardId, u.level)}${noteHtml}`;
  }

  function cardInfo(id: string): string {
    const c = CARDS[id];
    const stats = c.type === 'unit' ? `⚔ ${c.atk} · ♥ ${c.hp} · Bewegung ${c.move ?? 1} · Reichweite ${c.range ?? 1}` : c.type === 'banner' ? 'Banner – bleibt neben deinem Langhaus liegen (max. 2)' : c.event ? 'Ereignis – wirkt global, höchstens eins pro Zug' : 'Zauber';
    return `<div class="title"><b>${c.name}</b>${tribeTag(id)} · ${c.cost} Mana</div><div>${stats}</div>${abilityLines(id, 1)}`;
  }

  function pendingInfo(a: Extract<Action, { type: 'attack' }>): string {
    const att = unitById(a.uid)!;
    const pv = previewAttack(state, a.uid, a.target);
    const tName = a.target.kind === 'hq' ? `das Langhaus von ${sideName(a.target.side)}` : CARDS[unitById(a.target.uid)!.cardId].name;
    const back = a.target.kind === 'hq' ? '' : pv.toAttacker ? ` · Rückschlag ${pv.toAttacker}${pv.attackerDies ? ' <b>(stirbt)</b>' : ''}` : ' · kein Rückschlag';
    return `<div class="title"><b>${CARDS[att.cardId].name}</b> greift ${tName} an</div>
      <div>${pv.toDefender} Schaden${pv.defenderDies ? ' <b>(tötet)</b>' : ''}${back}</div>
      <div class="hint">Nochmal auf das Ziel tippen oder „Angreifen!“</div>`;
  }

  function info(): string {
    if (pending?.type === 'attack') return pendingInfo(pending);
    if (draftUpgrade && state.phase === 'draft') return '<div class="title"><b>Draft:</b> Tippe die Einheit an, die +10/+10 bekommen soll.</div><button data-cancel-upgrade>← Zurück zur Kartenauswahl</button>';
    if (cryPlace && selection?.kind === 'card') {
      const c = CARDS[state.players[state.active].hand[selection.handIndex]];
      return `<div class="title"><b>${c.name}</b> – Kampfschrei: Tippe das Ziel an.</div><div>${c.abilityText ?? ''}</div><div class="hint">Woanders tippen bricht ab.</div>`;
    }
    if (state.bonus && isHumanTurn()) {
      const b = unitById(state.bonus.uid);
      if (b) return `<div class="title"><b>${CARDS[b.cardId].name}</b>: ${state.bonus.kind === 'attack' ? 'Blutrausch! Noch ein Angriff möglich.' : 'Hetzjagd! Noch 1 Feld ziehen.'}</div><div class="hint">Oder überspringen.</div>`;
    }
    if (selection?.kind === 'card') return cardInfo(state.players[state.active].hand[selection.handIndex]);
    const u = inspect?.kind === 'unit' ? unitById(inspect.uid) : undefined;
    if (u) return unitInfo(u);
    if (inspect?.kind === 'card') return cardInfo(inspect.id);
    if (isHumanTurn() && state.phase === 'feld') return '<div class="hint">Tippe eine eigene Einheit an. Tippe beliebige Einheiten an, um ihre Werte zu sehen. „?“ erklärt die Regeln.</div>';
    return '<div class="idle">Tippe eine Einheit an, um ihre Werte zu sehen.</div>';
  }

  /** Hat der Mensch im Feldzug nichts zu tun (z. B. Runde 1), direkt zur Kartenphase. */
  function autoSkipFeld(): boolean {
    if (!isHumanTurn() || handover || state.phase !== 'feld') return false;
    const acts = legalActions(state);
    if (acts.length !== 1 || acts[0].type !== 'skipFeld') return false;
    state = applyAction(state, acts[0]);
    return true;
  }

  /** Nichts mehr möglich (kein Ziehen, Setzen, Bewegen, Angreifen, keine Heldenkraft): Zug endet von selbst. */
  let autoEndKey = '';
  function scheduleAutoEnd() {
    const key = `${state.turn}:${state.active}:${state.log.length}`;
    if (key === autoEndKey) return;
    clearTimeout(autoEndTimer);
    autoEndKey = '';
    if (!isHumanTurn() || handover || state.winner || !introDone || draftOpen() || state.phase === 'draft') return;
    const acts = legalActions(state);
    if (!acts.length || !acts.every((a) => a.type === 'endTurn')) return;
    const turnAt = state.turn, side = state.active;
    autoEndKey = key;
    autoEndTimer = window.setTimeout(() => {
      if (disposed || state.turn !== turnAt || state.active !== side || help || history) return;
      const now = legalActions(state);
      if (!now.length || !now.every((a) => a.type === 'endTurn')) return;
      announce('Keine Aktion mehr', 'Zug endet automatisch', side);
      act(now[0]);
    }, 1100);
  }

  function draftOpen(): boolean {
    return state.phase === 'draft' && isHumanTurn() && !handover && !draftUpgrade && !help && !history;
  }

  function draftHtml(): string {
    const offer = state.draftOffer!;
    const rarityName: Record<string, string> = { gewoehnlich: 'gewöhnlich', selten: 'selten', episch: 'episch', legendaer: 'legendär' };
    const cards = offer.cards.map((id, i) => {
      const c = CARDS[id];
      const kind = c.type === 'unit' ? '' : c.type === 'banner' ? 'Banner' : c.event ? 'Ereignis' : 'Zauber';
      void kind; void rarityName;
      return `<button class="dcard2 tfcard ${c.rarity}" data-pick="${i}" style="--d:${i * 0.09}s">${cardFaceHtml(id)}<span class="hitpad" aria-hidden="true"></span></button>`;
    }).join('');
    const runes = runesHeld(state, state.active);
    const up = offer.upgradeAvailable ? `<button class="dupgrade" data-pick="3"><span class="ic">✦</span><span><b>Stattdessen eine Einheit stärken</b><br>Eine deiner Einheiten auf dem Feld bekommt dauerhaft +10/+10</span></button>` : '';
    return `<div class="draft2"><h2>Wähle eine Karte</h2>
      <p class="hint">Sie wird in dein Deck gemischt · gehaltene Runen: ${runes} (mehr Runen = seltenere Karten)</p>
      <div class="dcards2">${cards}</div>${up}</div>`;
  }

  /** Startet mit der aktuellen Hand – ausgeteilt wird erst nach dem Münzwurf. */
  let lastHand: string[] = [...state.players[humanSide()].hand];
  const drawn = new Map<number, number>();
  function trackDraws() {
    const hand = state.players[humanSide()].hand;
    const nowT = performance.now();
    for (const [i, t] of drawn) if (nowT - t > 1700 || i >= hand.length) drawn.delete(i);
    if (hand.length > lastHand.length && hand.slice(0, lastHand.length).every((c, i) => c === lastHand[i])) {
      for (let i = lastHand.length; i < hand.length; i++) drawn.set(i, nowT + (i - lastHand.length) * 140);
    }
    lastHand = [...hand];
  }

  /** Karte fliegt aus der Hand (oder vom Gegner oben) auf ihr Feld. */
  function flyCard(cardId: string, from: DOMRect | null, place: string | undefined) {
    if (!board) return;
    const sr = stage.getBoundingClientRect();
    const to = place ? board.screenOf(place, 0.6) : { x: sr.left + sr.width / 2, y: sr.top + sr.height / 2 };
    const start = from ?? new DOMRect(sr.left + sr.width / 2 - 60, sr.top - 120, 120, 168);
    const c = CARDS[cardId];
    const g = document.createElement('div');
    g.className = `card flying flycard tfcard ${c.rarity}`;
    g.innerHTML = cardFaceHtml(cardId);
    Object.assign(g.style, { left: `${start.left}px`, top: `${start.top}px`, width: `${start.width}px`, height: 'auto' });
    root.querySelector('.game')!.append(g);
    const dx = to.x - (start.left + start.width / 2);
    const dy = to.y - (start.top + start.height / 2);
    const tilt = dx > 0 ? 1 : -1;
    // Ausholen (kurz abtauchen) → Bogen mit Strecken → Aufprall gestaucht → verschwindet im Lichtstrahl
    const anim = g.animate(
      [
        { transform: 'translate(0,0) scale(1,1) rotate(0deg)', opacity: 1, easing: 'cubic-bezier(.3,0,.6,1)' },
        { transform: `translate(0,16px) scale(1.06,.92) rotate(${-3 * tilt}deg)`, opacity: 1, offset: 0.16, easing: 'cubic-bezier(.2,.6,.35,1)' },
        { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - 110}px) scale(.88,1.1) rotate(${10 * tilt}deg)`, opacity: 1, offset: 0.55, easing: 'cubic-bezier(.55,0,.85,.35)' },
        { transform: `translate(${dx}px, ${dy}px) scale(.5,.34) rotate(0deg)`, opacity: 1, offset: 0.86, easing: 'ease-out' },
        { transform: `translate(${dx}px, ${dy - 10}px) scale(.18,.5) rotate(0deg)`, opacity: 0 },
      ],
      { duration: 640, fill: 'forwards' },
    );
    anim.onfinish = () => g.remove();
  }

  function boardView() {
    const hl = aiIntent ?? highlight();
    return { selected: hl.selected, highlight: hl.places, targets: hl.targets, pending: dragTarget ?? hl.pending, fx, hideHqHp: true };
  }

  /**
   * Cineastischer Auftakt: Die Ladeanzeige wird zur Münze, die Münze fliegt in die dunkle Welt und landet
   * in der Mitte; vom Aufprall aus breitet sich das Licht aus. Danach gleitet die Oberfläche herein
   * und die Karten werden ausgeteilt.
   */
  function startCinematic(ld: HTMLElement | null) {
    const youStart = !opts.ai || firstSide === humanSide();
    const el = document.createElement('div');
    el.className = 'coinflip coin3d';
    el.innerHTML = `<div class="cres"><b>${!opts.ai ? `${sideName(firstSide)} beginnt` : youStart ? 'Du beginnst' : 'Der Gegner beginnt'}</b><span>${youStart && opts.ai ? 'Der Gegner erhält im ersten Zug +1 Mana' : 'Du erhältst im ersten Zug +1 Mana'}</span></div>`;
    root.querySelector('.game')!.append(el);
    let started = false;
    const go = () => {
      if (started || disposed || !board) return;
      started = true;
      const med = ld?.querySelector<HTMLElement>('.lmed');
      const sr = stage.getBoundingClientRect();
      const mr = med?.getBoundingClientRect();
      const from = mr && mr.width > 0 ? { x: mr.left + mr.width / 2 - sr.left, y: mr.top + mr.height / 2 - sr.top, r: mr.width / 2, w: sr.width, h: sr.height } : undefined;
      board.cinematic({
        blueUp: firstSide === 'A',
        from,
        onLanded: () => el.classList.add('done'),
        onCoinGone: () => { el.classList.add('out'); setTimeout(() => el.remove(), 700); },
        onDone: finish,
      });
      // Ein Bild später: Medaillon weg (die 3D-Münze sitzt jetzt genau dort), Ladehintergrund blendet aus
      requestAnimationFrame(() => requestAnimationFrame(() => {
        ld?.classList.add('handoff');
        setTimeout(() => ld?.remove(), 1200);
      }));
    };
    // Erst ein paar Bilder der dunklen Szene zeichnen (Shader sind dann fertig), dann wird das Medaillon zur Münze
    let n = 0;
    const warm = () => {
      if (disposed) return;
      if (++n < 6) { requestAnimationFrame(warm); return; }
      ld?.classList.add('ready');
      setTimeout(go, 650);
    };
    requestAnimationFrame(warm);
    setTimeout(() => { if (!started) { ld?.classList.add('ready'); go(); } }, 4000);
    let finished = false;
    function finish() {
      if (finished || disposed) return;
      finished = true;
      el.classList.add('out');
      introDone = true;
      lastHand = [];
      root.querySelector('.game')!.classList.remove('intro');
      dealOpponent();
      render();
      setTimeout(() => {
        if (disposed) return;
        announce(youStart ? 'Du bist am Zug' : 'Gegner ist am Zug', '', firstSide);
        scheduleAi();
      }, 1500);
    }
    if ((window as unknown as { __tfIntroT?: number }).__tfIntroT === undefined) setTimeout(finish, 45000); // Sicherheitsnetz
  }

  /** Gegner bekommt seine Karten: kleine Rückseiten fliegen aus der Mitte zu seiner Leiste. */
  function dealOpponent() {
    const target = hud.querySelector<HTMLElement>('.side.opp header') ?? hud.querySelector<HTMLElement>('.side.opp');
    const sr = stage.getBoundingClientRect();
    const tr = target?.getBoundingClientRect();
    const tx = tr ? tr.left + Math.min(tr.width, 200) / 2 : sr.left + 120;
    const ty = tr ? tr.top + 20 : sr.top + 30;
    const n = state.players[humanSide() === 'A' ? 'B' : 'A'].hand.length;
    for (let i = 0; i < n; i++) {
      const c = document.createElement('div');
      c.className = 'oppdeal';
      c.style.left = `${sr.left + sr.width / 2}px`;
      c.style.top = `${sr.top + sr.height * 0.45}px`;
      c.style.setProperty('--tx', `${tx - (sr.left + sr.width / 2)}px`);
      c.style.setProperty('--ty', `${ty - (sr.top + sr.height * 0.45)}px`);
      c.style.animationDelay = `${0.12 + i * 0.14}s`;
      document.body.append(c);
      setTimeout(() => c.remove(), 1600 + i * 140);
    }
  }

  /** Ende: Sieg oder Niederlage als großer Abschluss. */
  /** Partie verlassen: alle Timer, Listener und die 3D-Szene sauber beenden (nur einmal). */
  function teardown() {
    if (disposed) return;
    disposed = true;
    clearTimeout(aiTimer);
    clearTimeout(fxTimer);
    life.abort();
    ro.disconnect();
    board?.dispose();
    opts.onExit();
  }
  let endShown = false;
  function showEnd() {
    if (endShown || !state.winner) return;
    endShown = true;
    const win = state.winner !== 'draw' && (!opts.ai || state.winner === humanSide());
    const title = state.winner === 'draw' ? 'Unentschieden' : !opts.ai ? `${sideName(state.winner)} siegt!` : win ? 'Sieg!' : 'Niederlage';
    const sub = state.winner === 'draw' ? 'Beide Langhäuser sind gefallen.' : win ? 'Das feindliche Langhaus liegt in Trümmern. Walhall erwartet dich.' : 'Dein Langhaus ist gefallen. Die Skalden werden von dir singen … irgendwann.';
    setTimeout(() => {
      const el = document.createElement('div');
      el.className = `endscreen ${win ? 'win' : 'lose'}`;
      el.innerHTML = `<div class="rays"></div><div class="endbox"><span class="crest">${win ? 'ᛏ' : 'ᚺ'}</span><h1>${title}</h1><p>${sub}</p><button class="again">Neue Partie</button></div>`;
      root.querySelector('.game')!.append(el);
      el.querySelector<HTMLButtonElement>('.again')!.onclick = () => teardown();
    }, 1600);
  }

  function render() {
    if (disposed) return;
    autoSkipFeld();
    tut?.update(state, aiThinking || !introDone || help || history || draftOpen());
    if (state.winner) showEnd();
    trackDraws();
    scheduleAutoEnd();
    const acts = legal();
    const playable = new Set<number>();
    if (state.phase === 'karte' || state.phase === 'aktion') {
      state.players[state.active].hand.forEach((_, i) => {
        if (acts.some((a) => a.type === 'play' && a.handIndex === firstIndexOf(i))) playable.add(i);
      });
    }
    const untargeted = selection?.kind === 'card' ? actionsForSelection().find((a) => a.type === 'play' && !a.place && !a.targetUid && a.slot === undefined) : undefined;
    const slotActs = selection?.kind === 'card' ? actionsForSelection().filter((a): a is Extract<Action, { type: 'play' }> => a.type === 'play' && a.slot !== undefined) : [];
    const slotChoices = slotActs.map((a) => ({ slot: a.slot!, label: `Ersetzt ${CARDS[state.banners[state.active][a.slot!]].name}` }));

    board?.update(state, boardView());
    for (const el of hqHuds) el.innerHTML = hqHudHtml(el.dataset.side as Side);
    const chips = (side: Side) =>
      [0, 1]
        .map((slot) => {
          const id = state.banners[side][slot];
          return `<button class="bchip ${side}${id ? '' : ' empty'}" data-banner="${side}:${slot}">${id ? `⚑ ${CARDS[id].name}` : 'Banner frei'}</button>`;
        })
        .join('');
    requestAnimationFrame(updateInsets);
    const topSide: Side = humanSide() === 'A' ? 'B' : 'A';
    bannersTop.innerHTML = chips('B' === topSide ? 'B' : 'A');
    bannersBottom.innerHTML = chips(topSide === 'B' ? 'A' : 'B');
    renderHud(
      hud,
      state,
      {
        humanSide: humanSide(),
        playable,
        selectedCard: selection?.kind === 'card' ? selection.handIndex : null,
        peekCard: peek,
        untargetedReady: !!untargeted,
        aiThinking,
        canSkipFeld: acts.some((a) => a.type === 'skipFeld'),
        canSkipKarte: acts.some((a) => a.type === 'skipKarte'),
        canDraw: acts.some((a) => a.type === 'draw'),
        canEndTurn: acts.some((a) => a.type === 'endTurn'),
        hero: { usable: acts.some((a) => a.type === 'hero'), selected: selection?.kind === 'hero', used: !!state.heroUsed && isHumanTurn() },
        infoHtml: info(),
        attackPending: pending?.type === 'attack',
        slotChoices,
        drawn,
        dragIdx,
      },
      {
        onCard: (i) => {
          if (suppressCardClick) return;
          inspect = { kind: 'card', id: state.players[humanSide()].hand[i] };
          if (!playable.has(i)) {
            // Nicht spielbar: trotzdem groß ansehen, mit Grund
            const c = CARDS[state.players[humanSide()].hand[i]];
            const mine = state.units.filter((u) => u.side === humanSide()).length;
            const why = !isHumanTurn() ? 'Nicht dein Zug'
              : c.type === 'unit' && mine >= 5 ? '5 Einheiten auf dem Feld'
              : cardCost(state, humanSide(), c) > state.players[humanSide()].mana ? `Zu wenig Mana (${cardCost(state, humanSide(), c)})`
              : state.ap <= 0 ? 'Keine Aktion mehr' : 'Gerade kein Ziel';
            if (c.type === 'unit' && mine >= 5 && isHumanTurn()) hint('Schon 5 Einheiten auf dem Feld – mehr geht nicht.');
            peek = peek?.idx === i ? null : { idx: i, why };
            if (peek) selection = null;
            return render();
          }
          peek = null;
          selection = selection?.kind === 'card' && selection.handIndex === i ? null : { kind: 'card', handIndex: i };
          cryPlace = null;
          pending = null;
          render();
        },
        onSkipFeld: () => act({ type: 'skipFeld' }),
        onSkipKarte: () => act({ type: 'skipKarte' }),
        onDraw: () => act({ type: 'draw' }),
        onEndTurn: () => act({ type: 'endTurn' }),
        onHero: () => {
          if (selection?.kind === 'hero') selection = null;
          else if (acts.some((a) => a.type === 'hero')) { selection = { kind: 'hero' }; cryPlace = null; pending = null; }
          render();
        },
        onPlayUntargeted: () => untargeted && act(untargeted),
        onNewGame: () => teardown(),
        onConfirmAttack: () => pending && act(pending),
        onHelp: () => { help = true; render(); },
        onHistory: () => { history = true; render(); },
        onSlot: (slot) => { const a = slotActs.find((x) => x.slot === slot); if (a) act(a); },
      },
    );
    applyHov();
    overlay.hidden = !handover && !help && !history && !draftOpen();
    overlay.classList.toggle('draftmode', draftOpen());
    // Verstärkungs-Modus: goldener Mauszeiger und klare Ansage
    const buffing = (draftUpgrade && state.phase === 'draft') || (!!cryPlace && selection?.kind === 'card') || selection?.kind === 'hero';
    root.querySelector('.game')!.classList.toggle('buffmode', buffing);
    buffBanner.hidden = !buffing;
    if (buffing && selection?.kind === 'hero') { const hp = HERO_POWERS[state.players[humanSide()].faction]; buffBanner.innerHTML = `<b>${hp.icon} ${hp.name}</b><span>${hp.text} Wähle das Ziel.</span>`; }
    else if (buffing) buffBanner.innerHTML = draftUpgrade ? '<b>✦ Verstärkung</b><span>Wähle eine deiner Einheiten: +10/+10 dauerhaft</span><button data-cancel-upgrade>Abbrechen</button>' : `<b>✦ Kampfschrei</b><span>${CARDS[state.players[state.active].hand[selection!.kind === 'card' ? selection!.handIndex : 0]]?.abilityText ?? 'Wähle das Ziel'}</span>`;
    const setOverlay = (html: string) => { if (overlay.dataset.html !== html) { overlay.innerHTML = html; overlay.dataset.html = html; return true; } return false; };
    if (draftOpen()) setOverlay(draftHtml());
    else if (history) {
      const rows = state.log.map((l) => (l.startsWith('— Zug') ? `<h3>${friendly(l).replace(/—/g, '').trim()}</h3>` : `<div>${friendly(l)}</div>`)).join('');
      if (setOverlay(`<div class="helpbox history"><button class="xclose close" aria-label="Schließen">×</button><h2>Verlauf</h2>${rows || '<div>Noch nichts passiert.</div>'}<button class="primary close">Schließen</button></div>`)) {
        const box = overlay.querySelector('.history');
        if (box) box.scrollTop = box.scrollHeight;
      }
    } else if (help) setOverlay(`<div class="helpbox"><button class="xclose close" aria-label="Schließen">×</button>${HELP}</div>`);
    else if (handover) setOverlay(`<div class="handover"><strong>${sideName(state.active)} ist dran</strong><span>Gerät übergeben und tippen</span></div>`);
  }

  render();
  scheduleAi();
}
