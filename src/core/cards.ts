import type { CardDef, Faction, Keyword } from './types';

const list: CardDef[] = [
  { id: 'schildmaid', name: 'Schildmaid', faction: 'asen', rarity: 'gewoehnlich', cost: 1, type: 'unit', atk: 1, hp: 3, keywords: ['schild'] },
  { id: 'bogenschuetze', name: 'Bogenschütze', faction: 'asen', rarity: 'gewoehnlich', cost: 2, type: 'unit', atk: 2, hp: 1, range: 2, keywords: ['fernkampf'] },
  { id: 'berserker', name: 'Berserker', faction: 'asen', rarity: 'gewoehnlich', cost: 3, type: 'unit', atk: 3, hp: 2, keywords: ['wut'] },
  { id: 'einherjar', name: 'Einherjar', faction: 'asen', rarity: 'gewoehnlich', cost: 4, type: 'unit', atk: 3, hp: 5, move: 1 },
  { id: 'skalde', name: 'Skalde', faction: 'asen', rarity: 'selten', cost: 2, type: 'unit', atk: 1, hp: 2, onPlay: { kind: 'buffAdjacent', atk: 1 }, text: 'Benachbarte Verbündete +1 Angriff' },
  { id: 'walkuere', name: 'Walküre', faction: 'asen', rarity: 'selten', cost: 4, type: 'unit', atk: 3, hp: 3, keywords: ['sprung'] },
  { id: 'odinsrabe', name: 'Odins Rabe', faction: 'asen', rarity: 'selten', cost: 1, type: 'unit', atk: 0, hp: 1, move: 3, keywords: ['sprung'] },
  { id: 'speerwurf', name: 'Speerwurf', faction: 'asen', rarity: 'gewoehnlich', cost: 1, type: 'spell', onPlay: { kind: 'damage', amount: 2 }, text: '2 Schaden an einer feindlichen Einheit' },
  { id: 'iduns_apfel', name: 'Iduns Apfel', faction: 'asen', rarity: 'gewoehnlich', cost: 2, type: 'spell', onPlay: { kind: 'heal', amount: 3 }, text: 'Eigene Einheit heilt 3' },
  { id: 'thor', name: 'Thor', faction: 'asen', rarity: 'legendaer', cost: 6, type: 'unit', atk: 6, hp: 6, onPlay: { kind: 'aoeAdjacentEnemies', amount: 2 }, text: '2 Schaden an benachbarten Feinden' },
  { id: 'frostling', name: 'Frostling', faction: 'joetunn', rarity: 'gewoehnlich', cost: 1, type: 'unit', atk: 1, hp: 2 },
  { id: 'trollwaechter', name: 'Trollwächter', faction: 'joetunn', rarity: 'gewoehnlich', cost: 2, type: 'unit', atk: 2, hp: 4, move: 1 },
  { id: 'nebelwolf', name: 'Nebelwolf', faction: 'joetunn', rarity: 'gewoehnlich', cost: 2, type: 'unit', atk: 2, hp: 2, move: 3 },
  { id: 'steinwerfer', name: 'Steinwerfer', faction: 'joetunn', rarity: 'gewoehnlich', cost: 3, type: 'unit', atk: 2, hp: 2, range: 2, keywords: ['fernkampf'] },
  { id: 'reifriese', name: 'Reifriese', faction: 'joetunn', rarity: 'gewoehnlich', cost: 4, type: 'unit', atk: 4, hp: 5, move: 1 },
  { id: 'moorhexe', name: 'Moorhexe', faction: 'joetunn', rarity: 'selten', cost: 3, type: 'unit', atk: 2, hp: 3, keywords: ['schwimmen'], onPlay: { kind: 'debuffAdjacent', atk: 1 }, text: 'Benachbarte Feinde −1 Angriff' },
  { id: 'eisatem', name: 'Eisatem', faction: 'joetunn', rarity: 'gewoehnlich', cost: 2, type: 'spell', onPlay: { kind: 'damage', amount: 3 }, text: '3 Schaden an einer feindlichen Einheit' },
  { id: 'fenrir', name: 'Fenrir', faction: 'joetunn', rarity: 'legendaer', cost: 6, type: 'unit', atk: 7, hp: 5, keywords: ['wut'], condition: 'holdsRune', text: 'Nur spielbar, wenn du eine Rune hältst' },
  { id: 'joermungandr', name: 'Jörmungandr', faction: 'joetunn', rarity: 'legendaer', cost: 6, type: 'unit', atk: 5, hp: 8, move: 1, keywords: ['schwimmen'], onPlay: { kind: 'flood', rounds: 2 }, text: 'Flutet das Tal für 2 Runden' },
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
