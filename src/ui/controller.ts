import { applyAction, legalActions, type Action } from '../core/actions';
import { chooseAction } from '../core/ai';
import { createMatch } from '../core/match';
import type { Faction, MatchState, Side } from '../core/types';
import { renderHud } from './render-hud';
import { renderMap, type Highlight } from './render-map';

type Selection = { kind: 'unit'; uid: string } | { kind: 'card'; handIndex: number } | null;

export interface MatchOptions {
  seed: number;
  factions: Record<Side, Faction>;
  ai: Side | null;
  onExit(): void;
}

const AI_DELAY = 550;

export function startMatch(root: HTMLElement, opts: MatchOptions): void {
  let state: MatchState = createMatch(opts.seed, opts.factions);
  let selection: Selection = null;
  let handover = false;
  let aiThinking = false;

  root.innerHTML = `
    <div class="game">
      <svg class="map" xmlns="http://www.w3.org/2000/svg"></svg>
      <div class="hud"></div>
      <div class="overlay" hidden></div>
      <div class="seed">Seed ${opts.seed}</div>
    </div>`;
  const svg = root.querySelector<SVGSVGElement>('svg.map')!;
  const hud = root.querySelector<HTMLDivElement>('.hud')!;
  const overlay = root.querySelector<HTMLDivElement>('.overlay')!;

  const humanSide = (): Side => (opts.ai ? (opts.ai === 'A' ? 'B' : 'A') : state.active);
  const isHumanTurn = () => !state.winner && state.active === humanSide();
  const legal = () => (isHumanTurn() ? legalActions(state) : []);

  const firstIndexOf = (i: number) => state.players[state.active].hand.indexOf(state.players[state.active].hand[i]);
  const unitAt = (placeId: string) => state.units.find((u) => u.place === placeId);
  const hqPlace = (side: Side) => state.map.places.find((p) => p.kind === 'hq' && p.side === side)!.id;

  function actionsForSelection(): Action[] {
    if (!selection) return [];
    const sel = selection;
    return legal().filter((a) =>
      sel.kind === 'unit'
        ? (a.type === 'move' || a.type === 'attack') && a.uid === sel.uid
        : a.type === 'play' && a.handIndex === firstIndexOf(sel.handIndex),
    );
  }

  function placeOfAction(a: Action): string | undefined {
    if (a.type === 'move') return a.to;
    if (a.type === 'attack') return a.target.kind === 'hq' ? hqPlace(a.target.side) : state.units.find((u) => u.uid === (a.target as { uid: string }).uid)?.place;
    if (a.type === 'play') return a.place ?? (a.targetUid ? state.units.find((u) => u.uid === a.targetUid)?.place : undefined);
    return undefined;
  }

  function highlight(): Highlight {
    const acts = actionsForSelection();
    const places: string[] = [];
    const targets: string[] = [];
    for (const a of acts) {
      const p = placeOfAction(a);
      if (!p) continue;
      if (a.type === 'move' || (a.type === 'play' && a.place && !a.targetUid)) places.push(p);
      else targets.push(p);
    }
    return { places, targets, selected: selection?.kind === 'unit' ? selection.uid : undefined };
  }

  function act(a: Action) {
    const before = state.active;
    state = applyAction(state, a);
    selection = null;
    if (!opts.ai && !state.winner && state.active !== before) handover = true;
    render();
    scheduleAi();
  }

  function scheduleAi() {
    if (!opts.ai || state.winner || state.active !== opts.ai || aiThinking) return;
    aiThinking = true;
    render();
    setTimeout(() => {
      state = applyAction(state, chooseAction(state));
      aiThinking = false;
      render();
      scheduleAi();
    }, AI_DELAY);
  }

  function onPlace(placeId: string) {
    if (!isHumanTurn() || handover) return;
    const match = actionsForSelection().find((a) => placeOfAction(a) === placeId);
    if (match) return act(match);
    const u = unitAt(placeId);
    if (u && u.side === state.active && state.phase === 'feld' && legal().some((a) => (a.type === 'move' || a.type === 'attack') && a.uid === u.uid)) {
      selection = selection?.kind === 'unit' && selection.uid === u.uid ? null : { kind: 'unit', uid: u.uid };
    } else {
      selection = null;
    }
    render();
  }

  svg.addEventListener('click', (ev) => {
    const g = (ev.target as Element).closest('[data-place]');
    if (g) onPlace(g.getAttribute('data-place')!);
  });

  overlay.addEventListener('click', () => {
    handover = false;
    render();
  });

  function render() {
    const acts = legal();
    const playable = new Set<number>();
    if (state.phase === 'karte') {
      state.players[state.active].hand.forEach((_, i) => {
        if (acts.some((a) => a.type === 'play' && a.handIndex === firstIndexOf(i))) playable.add(i);
      });
    }
    const selActs = actionsForSelection();
    const untargeted = selection?.kind === 'card' ? selActs.find((a) => a.type === 'play' && !a.place && !a.targetUid) : undefined;

    renderMap(svg, state, highlight());
    renderHud(
      hud,
      state,
      {
        humanSide: humanSide(),
        playable,
        selectedCard: selection?.kind === 'card' ? selection.handIndex : null,
        untargetedReady: !!untargeted,
        aiThinking,
        canSkipFeld: acts.some((a) => a.type === 'skipFeld'),
        canSkipKarte: acts.some((a) => a.type === 'skipKarte'),
      },
      {
        onCard: (i) => {
          if (!playable.has(i)) return;
          selection = selection?.kind === 'card' && selection.handIndex === i ? null : { kind: 'card', handIndex: i };
          render();
        },
        onSkipFeld: () => act({ type: 'skipFeld' }),
        onSkipKarte: () => act({ type: 'skipKarte' }),
        onPlayUntargeted: () => untargeted && act(untargeted),
        onNewGame: opts.onExit,
      },
    );
    overlay.hidden = !handover;
    if (handover) {
      const name = state.active === 'A' ? 'Blau' : 'Rot';
      overlay.innerHTML = `<div class="handover"><strong>${name} ist dran</strong><span>Gerät übergeben und tippen</span></div>`;
    }
  }

  render();
  scheduleAi();
}
