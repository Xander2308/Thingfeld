import type { Effect, Faction } from './types';

/** Heldenkraft (nach Hearthstone): jede Runde einmal für Mana nutzbar, kostet keine Aktion. */
export interface HeroPower {
  name: string;
  cost: number;
  text: string;
  effect: Effect;
  /** Wen die Kraft treffen kann. */
  target: 'enemy' | 'enemyOrHq' | 'own' | 'ownOrHq';
  icon: string;
}

export const HERO_POWERS: Record<Faction, HeroPower> = {
  asen: { name: 'Walkürenkuss', cost: 2, icon: 'ᚹ', text: 'Eigene Einheit erhält dauerhaft +10/+10.', effect: { kind: 'buffTarget', atk: 10, hp: 10 }, target: 'own' },
  vanen: { name: 'Seiðr', cost: 2, icon: 'ᛒ', text: 'Heilt eine eigene Einheit um 30 oder dein Langhaus um 10.', effect: { kind: 'healOrHq', amount: 30, hq: 10 }, target: 'ownOrHq' },
  zwerge: { name: 'Schmiedehammer', cost: 3, icon: 'ᛉ', text: 'Eigene Einheit erhält einen Schild (wehrt den nächsten Schaden ab).', effect: { kind: 'grantShield' }, target: 'own' },
  joetunn: { name: 'Felswurf', cost: 2, icon: 'ᚦ', text: '20 Schaden an einer feindlichen Einheit.', effect: { kind: 'damage', amount: 20 }, target: 'enemy' },
};
