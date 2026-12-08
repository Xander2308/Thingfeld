import { effectiveAtk } from '../core/abilities';
import { CARDS } from '../core/cards';
import { isFlooded } from '../core/movement';
import type { MatchState, Place } from '../core/types';

const NS = 'http://www.w3.org/2000/svg';

export interface Highlight {
  places: string[];
  targets: string[];
  selected?: string;
  pending?: string;
}

export interface Fx {
  arrow?: { from: string; to: string };
  pops: { place: string; text: string }[];
  summons?: { place: string; rarity: string }[];
}

function el<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, text?: string) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  if (text !== undefined) e.textContent = text;
  return e;
}

function background(svg: SVGSVGElement) {
  svg.append(
    el('rect', { x: 0, y: 0, width: 680, height: 720, fill: '#3d5236' }),
    el('path', { d: 'M300 150 C 290 260, 300 300, 300 360 C 300 420, 290 470, 300 570 L 380 570 C 390 470, 380 420, 380 360 C 380 300, 390 260, 380 150 Z', fill: '#2f4f63' }),
    el('ellipse', { cx: 200, cy: 360, rx: 60, ry: 105, fill: '#6b5a43' }),
    el('ellipse', { cx: 480, cy: 360, rx: 60, ry: 105, fill: '#6b5a43' }),
    el('rect', { x: 250, y: 0, width: 180, height: 90, rx: 20, fill: '#4b4031' }),
    el('rect', { x: 250, y: 630, width: 180, height: 90, rx: 20, fill: '#4b4031' }),
  );
}

function placeColor(p: Place): string {
  if (p.kind === 'hq') return p.side === 'A' ? '#3b6ea5' : '#a5443b';
  if (p.kind === 'entry') return p.side === 'A' ? '#7aa0c8' : '#c88a7a';
  if (p.level === 'tal') return '#5b8db0';
  if (p.level === 'hoehe') return '#a88b5e';
  return '#7d9a62';
}

/** flip = true: Seite A (Blau) unten, Seite B (Rot) oben – Karte um 180° gedreht. */
export function renderMap(svg: SVGSVGElement, state: MatchState, highlight: Highlight, fx: Fx = { pops: [] }, flip = true): void {
  svg.replaceChildren();
  svg.setAttribute('viewBox', '0 0 680 720');
  background(svg);
  const places = state.map.places.map((p) => (flip ? { ...p, x: 680 - p.x, y: 720 - p.y } : p));
  const byId = new Map(places.map((p) => [p.id, p]));

  for (const e of state.map.edges) {
    const a = byId.get(e.a)!;
    const b = byId.get(e.b)!;
    const broken = state.collapsed.includes(e.a) || state.collapsed.includes(e.b);
    svg.append(
      el('line', {
        x1: a.x, y1: a.y, x2: b.x, y2: b.y,
        stroke: broken ? '#55504a' : '#d8cfb8',
        'stroke-width': 3,
        'stroke-dasharray': e.serpentine ? '8 7' : broken ? '2 6' : '',
        opacity: 0.8,
      }),
    );
  }

  const unitAt = new Map(state.units.map((u) => [u.place, u]));
  for (const p of places) {
    const g = el('g', { 'data-place': p.id, class: 'place' });
    const isTarget = highlight.targets.includes(p.id);
    const isMove = highlight.places.includes(p.id);
    const flooded = isFlooded(state, p.id);
    const r = p.kind === 'hq' ? 30 : 22;
    g.append(el('circle', { cx: p.x, cy: p.y, r: 38, fill: 'transparent' }));
    if (isMove || isTarget) {
      const pend = highlight.pending === p.id;
      g.append(el('circle', { cx: p.x, cy: p.y, r: r + (pend ? 12 : 8), fill: 'none', stroke: isTarget ? '#ff6b4a' : '#ffe27a', 'stroke-width': pend ? 7 : 4 }));
    }
    g.append(el('circle', { cx: p.x, cy: p.y, r, fill: placeColor(p), stroke: '#1d2124', 'stroke-width': 2 }));
    if (flooded) g.append(el('circle', { cx: p.x, cy: p.y, r, fill: '#3fa0ff', opacity: 0.55 }));
    if (state.collapsed.includes(p.id)) g.append(el('path', { d: `M${p.x - 16} ${p.y - 16} L${p.x + 16} ${p.y + 16} M${p.x + 16} ${p.y - 16} L${p.x - 16} ${p.y + 16}`, stroke: '#1d2124', 'stroke-width': 4 }));
    if (p.rune) g.append(el('text', { x: p.x, y: p.y + 7, 'text-anchor': 'middle', 'font-size': 22, fill: '#fff3c4' }, 'ᚱ'));
    if (p.neutralEntry) g.append(el('text', { x: p.x, y: p.y + 6, 'text-anchor': 'middle', 'font-size': 18, fill: '#fff3c4' }, '⇩'));
    const labelY = p.kind === 'hq' && p.side === 'A' ? p.y - r - 8 : p.y + r + 16;
    if (p.kind !== 'hq') g.append(el('text', { x: p.x, y: labelY, 'text-anchor': 'middle', 'font-size': 13, fill: '#f2ecdc', class: 'label' }, p.name));

    const u = unitAt.get(p.id);
    if (u) {
      const sel = highlight.selected === u.uid;
      const master = u.level >= 3;
      g.append(el('circle', { cx: p.x, cy: p.y, r: 24, fill: u.side === 'A' ? '#2b5a8f' : '#8f2f2b', stroke: sel ? '#ffe27a' : master ? '#ffc93d' : '#f2ecdc', 'stroke-width': sel || master ? 4 : 2 }));
      if (state.turn < u.frozenUntilTurn) g.append(el('text', { x: p.x + 18, y: p.y + 20, 'font-size': 16 }, '❄'));
      if (u.keywords.includes('waechter')) g.append(el('text', { x: p.x - 30, y: p.y + 20, 'font-size': 15 }, '🛡'));
      g.append(el('text', { x: p.x, y: p.y - 3, 'text-anchor': 'middle', 'font-size': 11, fill: '#f2ecdc' }, (CARDS[u.cardId]?.name ?? '?').slice(0, 5)));
      g.append(el('text', { x: p.x, y: p.y + 12, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, fill: '#fff' }, `${effectiveAtk(state, u)}/${u.hp}`));
      for (let i = 1; i < u.level; i++) g.append(el('circle', { cx: p.x - 6 + (i - 1) * 12, cy: p.y - 28, r: 4, fill: '#ffd34d' }));
    }
    if (p.kind === 'hq' && p.side) {
      g.append(el('text', { x: p.x, y: p.y + 6, 'text-anchor': 'middle', 'font-size': 18, 'font-weight': 700, fill: '#fff' }, String(Math.max(0, state.players[p.side].hqHp))));
    }
    svg.append(g);
  }

  for (const side of ['A', 'B'] as const) {
    const hq = places.find((p) => p.kind === 'hq' && p.side === side)!;
    [-1, 1].forEach((dir, slot) => {
      const id = state.banners[side][slot];
      const x = hq.x + dir * 95;
      const g = el('g', { 'data-banner': `${side}:${slot}`, class: 'place' });
      g.append(el('rect', { x: x - 38, y: hq.y - 16, width: 76, height: 32, rx: 6, fill: id ? (side === 'A' ? '#2b5a8f' : '#8f2f2b') : 'rgba(0,0,0,0.25)', stroke: '#d8cfb8', 'stroke-width': 1.5, 'stroke-dasharray': id ? '' : '4 4' }));
      g.append(el('text', { x, y: hq.y + 5, 'text-anchor': 'middle', 'font-size': 11, fill: '#f2ecdc', class: 'label' }, id ? `⚑ ${(CARDS[id]?.name ?? '').slice(0, 9)}` : 'Banner'));
      svg.append(g);
    });
  }

  if (fx.arrow) {
    const a = byId.get(fx.arrow.from)!;
    const b = byId.get(fx.arrow.to)!;
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const ux = (b.x - a.x) / len;
    const uy = (b.y - a.y) / len;
    const x2 = b.x - ux * 26;
    const y2 = b.y - uy * 26;
    svg.append(
      el('line', { x1: a.x + ux * 22, y1: a.y + uy * 22, x2, y2, stroke: '#ff6b4a', 'stroke-width': 6, 'stroke-linecap': 'round', class: 'fx' }),
      el('path', { d: `M${x2 + ux * 4} ${y2 + uy * 4} L${x2 - ux * 14 - uy * 10} ${y2 - uy * 14 + ux * 10} L${x2 - ux * 14 + uy * 10} ${y2 - uy * 14 - ux * 10} Z`, fill: '#ff6b4a', class: 'fx' }),
    );
  }
  for (const pop of fx.pops) {
    const p = byId.get(pop.place)!;
    svg.append(el('text', { x: p.x + 24, y: p.y - 22, 'font-size': 26, 'font-weight': 800, fill: '#ff5a3c', class: 'pop label' }, pop.text));
  }
}
