import type { MapDef } from '../types';
import { RABENKLIPPEN } from './rabenklippen';
import { REFERENZ_V2 } from './referenz-v2';

export const MAPS: Record<string, { def: MapDef; name: string; text: string }> = {
  'referenz-v2': { def: REFERENZ_V2, name: 'Thingtal', text: 'Klassisch: Runen auf den Höhen in der Mitte, Ausguck mit Weg zur gegnerischen Rune.' },
  rabenklippen: { def: RABENKLIPPEN, name: 'Rabenklippen', text: 'Runen auf Klippen an deiner Flanke – der Gegner kommt durch den Wald. Zwei Brücken treffen sich an der Furt.' },
};
