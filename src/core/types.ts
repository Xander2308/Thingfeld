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

export type Rarity = 'gewoehnlich' | 'selten' | 'episch' | 'legendaer';
export type Faction = 'asen' | 'joetunn';

export type Effect =
  | { kind: 'damage'; amount: number }
  | { kind: 'heal'; amount: number }
  | { kind: 'buffAdjacent'; atk: number }
  | { kind: 'debuffAdjacent'; atk: number }
  | { kind: 'aoeAdjacentEnemies'; amount: number }
  | { kind: 'flood'; rounds: number }
  | { kind: 'collapseBridge' }
  | { kind: 'draw'; count: number };

export interface CardDef {
  id: string;
  name: string;
  faction: Faction | 'neutral';
  rarity: Rarity;
  cost: number;
  type: 'unit' | 'spell';
  atk?: number;
  hp?: number;
  move?: number;
  range?: number;
  keywords?: Keyword[];
  onPlay?: Effect;
  condition?: 'holdsRune';
  text?: string;
}

export interface PlayerState {
  faction: Faction;
  deck: string[];
  hand: string[];
  mana: number;
  maxMana: number;
  hqHp: number;
  fatigue: number;
  round: number;
}

export interface DraftOffer {
  side: Side;
  cards: string[];
  upgradeAvailable: boolean;
}

export interface MatchState extends BoardState {
  seed: number;
  active: Side;
  phase: 'draft' | 'feld' | 'karte' | 'ende';
  players: Record<Side, PlayerState>;
  draftOffer: DraftOffer | null;
  winner: Side | null;
  log: string[];
  nextUid: number;
}
