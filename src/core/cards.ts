import type { CardDef, Faction, Keyword } from './types';

const list: CardDef[] = [
  { id: 'schildmaid', name: 'Schildmaid', faction: 'asen', rarity: 'gewoehnlich', cost: 1, type: 'unit', atk: 1, hp: 6, keywords: ['schild'], mastery: 'schildwall', abilityText: 'Schild: Der erste Schaden wird abgewehrt.', masteryText: 'Schildwall: Benachbarte Verbündete erleiden 1 Schaden weniger.' },
  { id: 'bogenschuetze', name: 'Bogenschütze', faction: 'asen', rarity: 'gewoehnlich', cost: 2, type: 'unit', atk: 2, hp: 2, range: 2, keywords: ['fernkampf'], mastery: 'salve', abilityText: 'Fernkampf: greift bis 2 Felder weit an.', masteryText: 'Salve: Jeder Angriff trifft zusätzlich einen zweiten Feind in Reichweite mit 1 Schaden.' },
  { id: 'berserker', name: 'Berserker', faction: 'asen', rarity: 'gewoehnlich', cost: 3, type: 'unit', atk: 3, hp: 4, keywords: ['wut'], ability: 'blutrausch', mastery: 'raserei', abilityText: 'Blutrausch: Nach einem Kill darf er sofort noch einmal angreifen (1× pro Zug). Wut: +1 Angriff, solange verletzt.', masteryText: 'Raserei: Wut gibt +2 statt +1.' },
  { id: 'einherjar', name: 'Einherjar', faction: 'asen', rarity: 'gewoehnlich', cost: 4, type: 'unit', atk: 3, hp: 10, move: 1, ability: 'walhall', mastery: 'walhall', abilityText: 'Walhall: Stirbt er, kehrt er einmal als 1/2 auf einem freien eigenen Einstieg zurück.', masteryText: 'Walhall: Er kehrt als 3/6 zurück.' },
  { id: 'skalde', name: 'Skalde', faction: 'asen', rarity: 'selten', cost: 2, type: 'unit', atk: 1, hp: 4, ability: 'heldenlied', mastery: 'marschlied', abilityText: 'Heldenlied: Benachbarte Verbündete haben +1 Angriff, solange er lebt.', masteryText: 'Marschlied: Benachbarte Verbündete haben außerdem +1 Bewegung.' },
  { id: 'walkuere', name: 'Walküre', faction: 'asen', rarity: 'selten', cost: 4, type: 'unit', atk: 3, hp: 6, keywords: ['sprung'], mastery: 'seelenfang', abilityText: 'Sprung: Darf auf jedem freien Ort eingesetzt werden.', masteryText: 'Seelenfang: Jeder Kill bringt dir eine Karte.' },
  { id: 'odinsrabe', name: 'Odins Rabe', faction: 'asen', rarity: 'selten', cost: 1, type: 'unit', atk: 1, hp: 2, move: 2, keywords: ['sprung'], ability: 'spaeher', mastery: 'auge', abilityText: 'Späher: Sprung. Eigene Fernkämpfer neben ihm haben +1 Reichweite.', masteryText: 'Auge Odins: Deine Karten kosten 1 Mana weniger (mindestens 1), solange er lebt.' },
  { id: 'speerwurf', name: 'Speerwurf', faction: 'asen', rarity: 'gewoehnlich', cost: 1, type: 'spell', onPlay: { kind: 'damage', amount: 2 }, text: '2 Schaden an einer feindlichen Einheit' },
  { id: 'iduns_apfel', name: 'Iduns Apfel', faction: 'asen', rarity: 'gewoehnlich', cost: 2, type: 'spell', onPlay: { kind: 'heal', amount: 3 }, text: 'Eigene Einheit heilt 3' },
  { id: 'thor', name: 'Thor', faction: 'asen', rarity: 'legendaer', cost: 6, type: 'unit', atk: 6, hp: 12, onPlay: { kind: 'aoeAdjacentEnemies', amount: 2 }, mastery: 'mjoelnir', abilityText: 'Donner: Beim Ausspielen 2 Schaden an benachbarten Feinden.', masteryText: 'Mjölnir: Seine Angriffe treffen auch alle Feinde neben dem Ziel mit 2 Schaden.' },
  { id: 'frostling', name: 'Frostling', faction: 'joetunn', rarity: 'gewoehnlich', cost: 1, type: 'unit', atk: 1, hp: 4, ability: 'frostbiss', mastery: 'frostbiss', abilityText: 'Frostbiss: Wen er angreift, der kann sich im nächsten Zug nicht bewegen.', masteryText: 'Frostbiss friert auch beim Rückschlag ein.' },
  { id: 'trollwaechter', name: 'Trollwächter', faction: 'joetunn', rarity: 'gewoehnlich', cost: 2, type: 'unit', atk: 2, hp: 8, move: 1, ability: 'regeneration', mastery: 'regeneration', abilityText: 'Regeneration: Heilt zu Beginn deines Zuges 1.', masteryText: 'Heilt 2 und benachbarte Verbündete je 1.' },
  { id: 'nebelwolf', name: 'Nebelwolf', faction: 'joetunn', rarity: 'gewoehnlich', cost: 2, type: 'unit', atk: 2, hp: 4, move: 2, ability: 'rudel', mastery: 'hetzjagd', abilityText: 'Rudel: +1 Angriff für jeden benachbarten Verbündeten.', masteryText: 'Hetzjagd: Darf nach einem Angriff noch 1 Feld ziehen.' },
  { id: 'steinwerfer', name: 'Steinwerfer', faction: 'joetunn', rarity: 'gewoehnlich', cost: 3, type: 'unit', atk: 2, hp: 4, range: 2, keywords: ['fernkampf'], ability: 'belagerung', mastery: 'belagerung', abilityText: 'Belagerung: Fernkampf; greift das Langhaus aus bis zu 2 Feldern Entfernung an.', masteryText: '+2 Schaden gegen Langhäuser.' },
  { id: 'reifriese', name: 'Reifriese', faction: 'joetunn', rarity: 'gewoehnlich', cost: 4, type: 'unit', atk: 4, hp: 10, move: 1, ability: 'stampfen', mastery: 'frostpanzer', abilityText: 'Stampfen: Sein Angriff trifft zusätzlich alle Feinde neben dem Ziel mit 1 Schaden.', masteryText: 'Frostpanzer: Er erleidet 1 Schaden weniger.' },
  { id: 'moorhexe', name: 'Moorhexe', faction: 'joetunn', rarity: 'selten', cost: 3, type: 'unit', atk: 2, hp: 6, keywords: ['schwimmen'], onPlay: { kind: 'debuffAdjacent', atk: 1 }, mastery: 'sumpfgift', abilityText: 'Fluch: Schwimmen. Beim Ausspielen haben benachbarte Feinde dauerhaft −1 Angriff.', masteryText: 'Sumpfgift: Zu Beginn deines Zuges 1 Schaden an einem benachbarten Feind.' },
  { id: 'eisatem', name: 'Eisatem', faction: 'joetunn', rarity: 'gewoehnlich', cost: 2, type: 'spell', onPlay: { kind: 'damage', amount: 3 }, text: '3 Schaden an einer feindlichen Einheit' },
  { id: 'fenrir', name: 'Fenrir', faction: 'joetunn', rarity: 'legendaer', cost: 6, type: 'unit', atk: 7, hp: 10, keywords: ['wut'], condition: 'holdsRune', mastery: 'verschlinger', abilityText: 'Wut. Nur spielbar, wenn du eine Rune hältst.', masteryText: 'Verschlinger: Heilt sich bei jedem Kill komplett.' },
  { id: 'joermungandr', name: 'Jörmungandr', faction: 'joetunn', rarity: 'legendaer', cost: 6, type: 'unit', atk: 5, hp: 16, move: 1, keywords: ['schwimmen'], onPlay: { kind: 'flood', rounds: 2 }, mastery: 'wuergegriff', abilityText: 'Weltenschlange: Schwimmen. Beim Ausspielen wird das Tal für 2 Runden geflutet.', masteryText: 'Würgegriff: Benachbarte Feinde können sich nicht bewegen.' },
  { id: 'flut', name: 'Flut', faction: 'neutral', rarity: 'selten', cost: 4, type: 'spell', onPlay: { kind: 'flood', rounds: 2 }, text: 'Flutet das Tal für 2 Runden' },
  { id: 'brueckensturz', name: 'Brückensturz', faction: 'neutral', rarity: 'gewoehnlich', cost: 2, type: 'spell', onPlay: { kind: 'collapseBridge' }, text: 'Eine Brücke stürzt dauerhaft ein' },
  { id: 'seher', name: 'Seherin', faction: 'neutral', rarity: 'episch', cost: 3, type: 'spell', onPlay: { kind: 'draw', count: 2 }, text: 'Ziehe 2 Karten' },
];

export const CARDS: Record<string, CardDef> = Object.fromEntries(list.map((c) => [c.id, c]));

const rep = (id: string, n: number) => Array<string>(n).fill(id);

export const STARTDECK: Record<Faction, string[]> = {
  asen: [
    ...rep('schildmaid', 3), ...rep('bogenschuetze', 3), ...rep('berserker', 2), ...rep('einherjar', 2),
    ...rep('speerwurf', 2), 'skalde', 'iduns_apfel', 'walkuere',
  ],
  joetunn: [
    ...rep('frostling', 3), ...rep('trollwaechter', 3), ...rep('nebelwolf', 2), ...rep('steinwerfer', 2),
    ...rep('reifriese', 2), ...rep('eisatem', 2), 'moorhexe',
  ],
};

export function draftPool(faction: Faction): string[] {
  const own = list.filter((c) => c.faction === faction).map((c) => c.id);
  const neutral = list.filter((c) => c.faction === 'neutral').map((c) => c.id);
  return [...own, ...own, ...neutral];
}

export const KEYWORD_TEXT: Record<Keyword, string> = {
  schild: 'Schild: Der erste Schaden wird komplett abgewehrt.',
  fernkampf: 'Fernkampf: Greift auf Distanz an; von der Höhe 1 Feld weiter. Nur im Nahkampf gibt es Rückschlag.',
  schwimmen: 'Schwimmen: Bewegt sich auch durch das geflutete Tal.',
  wut: 'Wut: +1 Angriff, solange verletzt.',
  sprung: 'Sprung: Kann auf jedem freien Ort eingesetzt werden.',
};
