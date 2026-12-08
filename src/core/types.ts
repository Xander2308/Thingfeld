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
