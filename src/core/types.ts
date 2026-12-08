export type Side = 'A' | 'B';
export type Level = 'tal' | 'ebene' | 'hoehe';

export interface Place {
  id: string;
  name: string;
  level: Level;
  x: number;
  y: number;
  kind: 'hq' | 'entry' | 'normal';
  side?: Side;
  rune?: boolean;
  neutralEntry?: boolean;
  plateauRune?: string;
  terrain?: 'moor' | 'bruecke';
}

export interface Edge {
  a: string;
  b: string;
  serpentine: boolean;
}

export interface MapDef {
  id: string;
  places: Place[];
  edges: Edge[];
}

export type Keyword = 'schild' | 'fernkampf' | 'schwimmen' | 'wut' | 'sprung';

export interface Unit {
  uid: string;
  cardId: string;
  side: Side;
  place: string;
  atk: number;
  hp: number;
  maxHp: number;
  move: number;
  range: number;
  keywords: Keyword[];
  level: number;
  shieldUsed: boolean;
  summonedOnTurn: number;
}

export interface BoardState {
  map: MapDef;
  units: Unit[];
  flood: { untilTurn: number } | null;
  collapsed: string[];
  turn: number;
}
