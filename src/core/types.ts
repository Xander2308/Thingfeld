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
  /** Hier darf nicht per Sprung eingesetzt werden. */
  noJump?: boolean;
  terrain?: 'moor' | 'bruecke';
}

export interface Edge {
  a: string;
  b: string;
  serpentine: boolean;
}

export interface MapDef {
  id: string;
  /** Serpentinen sind reine Abstiege (nur von der Höhe hinunter). */
  serpentineDownOnly?: boolean;
  places: Place[];
  edges: Edge[];
}

export type Keyword = 'schild' | 'fernkampf' | 'schwimmen' | 'wut' | 'sprung' | 'waechter' | 'ansturm';
export type Tribe = 'krieger' | 'bestie' | 'riese' | 'gott' | 'untoter' | 'zwerg';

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
  frozenUntilTurn: number;
  returned: boolean;
  /** Angriffsbonus nur bis Zugende (Schlachtruf). */
  tempAtk?: number;
}

export interface BoardState {
  map: MapDef;
  units: Unit[];
  flood: { untilTurn: number } | null;
  collapsed: string[];
  turn: number;
  banners: Record<Side, string[]>;
  /** Laufende Ereignisse (aktiv bis einschließlich Zug `until`). */
  events?: ActiveEvent[];
}

export type GlobalEventId = 'fjordfrost' | 'bergnebel';
export interface ActiveEvent {
  id: GlobalEventId;
  until: number;
  side: Side;
}

export type Rarity = 'gewoehnlich' | 'selten' | 'episch' | 'legendaer';
export type Faction = 'asen' | 'joetunn' | 'vanen' | 'zwerge';

export type Effect =
  | { kind: 'damage'; amount: number }
  | { kind: 'heal'; amount: number }
  | { kind: 'buffAdjacent'; atk: number }
  | { kind: 'debuffAdjacent'; atk: number }
  | { kind: 'aoeAdjacentEnemies'; amount: number }
  | { kind: 'flood'; rounds: number }
  | { kind: 'collapseBridge' }
  | { kind: 'draw'; count: number }
  /** Kampfschrei mit Ziel: benachbarte eigene Einheit (optional nur einer Sippe) dauerhaft stärken. */
  | { kind: 'buffTarget'; atk: number; hp: number; tribe?: Tribe }
  /** Kampfschrei mit Ziel: tauscht den Platz mit einer beliebigen Einheit. */
  | { kind: 'swapWithTarget' }
  | { kind: 'tempBuffTribe'; tribe: Tribe; atk: number }
  | { kind: 'damageOrHq'; amount: number; hq: number }
  | { kind: 'summonAdjacent'; cardId: string }
  | { kind: 'freezeNearTribe'; tribe: Tribe }
  | { kind: 'resurrectLast' }
  | { kind: 'drawBestOfTop'; count: number }
  | { kind: 'globalEvent'; id: GlobalEventId }
  | { kind: 'healAll'; amount: number; hq: number }
  | { kind: 'damageAll'; amount: number }
  | { kind: 'hqDamageBoth'; amount: number }
  /** Heilt eine eigene Einheit oder (ohne Ziel) das eigene Langhaus. */
  | { kind: 'healOrHq'; amount: number; hq: number }
  /** Eigene Einheit erhält (wieder) einen Schild. */
  | { kind: 'grantShield' }
  /** Schaden an einer feindlichen Einheit, die danach eingefroren ist. */
  | { kind: 'damageFreeze'; amount: number }
  /** Alle eigenen Einheiten erhalten einen Schild. */
  | { kind: 'shieldAll' };

export interface CardDef {
  id: string;
  name: string;
  faction: Faction | 'neutral';
  rarity: Rarity;
  cost: number;
  type: 'unit' | 'spell' | 'banner';
  atk?: number;
  hp?: number;
  move?: number;
  range?: number;
  keywords?: Keyword[];
  onPlay?: Effect;
  /** Kombo: ersetzt onPlay, wenn in diesem Zug schon eine Karte gespielt wurde (gleiche Zielart). */
  comboOnPlay?: Effect;
  /** Vermächtnis: Wirkung, wenn die Einheit stirbt. */
  onDeath?: Effect;
  tribe?: Tribe;
  /** Nur durch Effekte erzeugt, nicht im Draft. */
  token?: boolean;
  /** Ereigniskarte: wirkt global, höchstens eine pro Zug. */
  event?: boolean;
  condition?: 'holdsRune';
  text?: string;
  ability?: AbilityId;
  mastery?: AbilityId;
  abilityText?: string;
  masteryText?: string;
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
  /** Heldenkraft in diesem Zug schon genutzt. */
  heroUsed?: boolean;
  /** In diesem Zug gespielte Karten (für Kombo). */
  cardsPlayed?: number;
  /** Wer die Partie begonnen hat (Münzwurf); Standard A. */
  first?: Side;
  phase: 'draft' | 'feld' | 'karte' | 'aktion' | 'ende';
  players: Record<Side, PlayerState>;
  draftOffer: DraftOffer | null;
  winner: Side | 'draw' | null;
  log: string[];
  nextUid: number;
  bonus: { uid: string; kind: 'attack' | 'move' } | null;
  rules: Rules;
  ap: number;
  acted: string[];
  moved: string[];
  /** Gefallene eigene Einheiten (Karten-IDs) für Freya. */
  fallen?: Record<Side, string[]>;
  /** In diesem Zug wurde schon ein Ereignis gespielt. */
  eventPlayed?: boolean;
}

export type AbilityId =
  | 'schildwall' | 'salve' | 'blutrausch' | 'raserei' | 'walhall' | 'heldenlied' | 'marschlied'
  | 'seelenfang' | 'spaeher' | 'auge' | 'mjoelnir' | 'frostbiss' | 'regeneration' | 'rudel'
  | 'hetzjagd' | 'belagerung' | 'stampfen' | 'frostpanzer' | 'sumpfgift' | 'verschlinger' | 'wuergegriff'
  | 'kriegsherr' | 'rudelfuehrer' | 'rache' | 'blutrache' | 'totenreich' | 'flammenschwert';

/** Zug-System: klassisch (1 Feld-Aktion + 1 Karte), ap (Aktionspunkte), frei (jede Einheit zieht + greift an, Karten nach Mana). */
export interface Rules {
  mode: 'klassisch' | 'ap' | 'frei';
  ap: number;
  endDraw: boolean;
  /** Bewegung als Aktion beliebig oft je Einheit; Angriff max. 1× und beendet die Einheit. */
  multiMove?: boolean;
}
