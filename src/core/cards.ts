import type { CardDef, Faction, Keyword, Tribe } from './types';

const list: CardDef[] = [
  { id: 'schildmaid', name: 'Schildmaid', faction: 'asen', rarity: 'gewoehnlich', cost: 1, type: 'unit', atk: 10, hp: 60, keywords: ['schild'], mastery: 'schildwall', abilityText: 'Schild: Der erste Schaden wird abgewehrt.', masteryText: 'Schildwall: Benachbarte Verbündete erleiden 10 Schaden weniger.' },
  { id: 'bogenschuetze', name: 'Bogenschütze', faction: 'asen', rarity: 'gewoehnlich', cost: 2, type: 'unit', atk: 20, hp: 30, range: 2, keywords: ['fernkampf'], mastery: 'salve', abilityText: 'Fernkampf: greift bis 2 Felder weit an.', masteryText: 'Salve: Jeder Angriff trifft zusätzlich einen zweiten Feind in Reichweite mit 10 Schaden.' },
  { id: 'berserker', name: 'Berserker', faction: 'asen', rarity: 'gewoehnlich', cost: 3, type: 'unit', atk: 30, hp: 60, keywords: ['wut'], ability: 'blutrausch', mastery: 'raserei', abilityText: 'Blutrausch: Nach einem Kill darf er sofort noch einmal angreifen (1× pro Zug). Wut: +10 Angriff, solange verletzt.', masteryText: 'Raserei: Wut gibt +20 statt +10.' },
  { id: 'einherjar', name: 'Einherjar', faction: 'asen', rarity: 'gewoehnlich', cost: 4, type: 'unit', atk: 30, hp: 100, move: 1, ability: 'walhall', mastery: 'walhall', abilityText: 'Walhall: Stirbt er, kehrt er einmal als 10/20 auf einem freien eigenen Einstieg zurück.', masteryText: 'Walhall: Er kehrt als 30/60 zurück.' },
  { id: 'skalde', name: 'Skalde', faction: 'asen', rarity: 'selten', cost: 2, type: 'unit', atk: 10, hp: 40, ability: 'heldenlied', mastery: 'marschlied', abilityText: 'Heldenlied: Benachbarte Verbündete haben +10 Angriff, solange er lebt.', masteryText: 'Marschlied: Benachbarte Verbündete haben außerdem +1 Bewegung.' },
  { id: 'walkuere', name: 'Walküre', faction: 'asen', rarity: 'selten', cost: 4, type: 'unit', atk: 30, hp: 60, keywords: ['sprung'], mastery: 'seelenfang', abilityText: 'Sprung: Darf auf jedem freien Ort deiner Hälfte eingesetzt werden – außer auf Runen.', masteryText: 'Seelenfang: Jeder Kill bringt dir eine Karte.' },
  { id: 'odinsrabe', name: 'Odins Rabe', faction: 'asen', rarity: 'selten', cost: 1, type: 'unit', atk: 10, hp: 20, move: 2, keywords: ['sprung'], ability: 'spaeher', mastery: 'auge', abilityText: 'Späher: Sprung. Eigene Fernkämpfer neben ihm haben +1 Reichweite.', masteryText: 'Auge Odins: Deine Karten kosten 1 Mana weniger (mindestens 1), solange er lebt.' },
  { id: 'speerwurf', name: 'Speerwurf', faction: 'asen', rarity: 'gewoehnlich', cost: 1, type: 'spell', onPlay: { kind: 'damage', amount: 20 }, comboOnPlay: { kind: 'damage', amount: 30 }, text: '20 Schaden an einer feindlichen Einheit. Kombo: 30' },
  { id: 'iduns_apfel', name: 'Iduns Apfel', faction: 'asen', rarity: 'gewoehnlich', cost: 2, type: 'spell', onPlay: { kind: 'heal', amount: 30 }, text: 'Eigene Einheit heilt 30' },
  { id: 'thor', name: 'Thor', faction: 'asen', rarity: 'legendaer', cost: 6, type: 'unit', atk: 60, hp: 120, onPlay: { kind: 'aoeAdjacentEnemies', amount: 20 }, mastery: 'mjoelnir', abilityText: 'Donner: Beim Ausspielen 20 Schaden an benachbarten Feinden.', masteryText: 'Mjölnir: Seine Angriffe treffen auch alle Feinde neben dem Ziel mit 20 Schaden.' },
  { id: 'frostling', name: 'Frostling', faction: 'joetunn', rarity: 'gewoehnlich', cost: 1, type: 'unit', atk: 10, hp: 40, ability: 'frostbiss', mastery: 'frostbiss', abilityText: 'Frostbiss: Wen er angreift, der kann sich im nächsten Zug nicht bewegen.', masteryText: 'Frostbiss friert auch beim Rückschlag ein.' },
  { id: 'trollwaechter', name: 'Trollwächter', faction: 'joetunn', rarity: 'gewoehnlich', cost: 2, type: 'unit', atk: 20, hp: 80, move: 1, ability: 'regeneration', mastery: 'regeneration', abilityText: 'Regeneration: Heilt zu Beginn deines Zuges 10.', masteryText: 'Heilt 20 und benachbarte Verbündete je 10.' },
  { id: 'nebelwolf', name: 'Nebelwolf', faction: 'joetunn', rarity: 'gewoehnlich', cost: 2, type: 'unit', atk: 20, hp: 40, move: 2, ability: 'rudel', mastery: 'hetzjagd', abilityText: 'Rudel: +10 Angriff für jeden benachbarten Verbündeten.', masteryText: 'Hetzjagd: Darf nach einem Angriff noch 1 Feld ziehen.' },
  { id: 'steinwerfer', name: 'Steinwerfer', faction: 'joetunn', rarity: 'gewoehnlich', cost: 3, type: 'unit', atk: 20, hp: 40, range: 2, keywords: ['fernkampf'], ability: 'belagerung', mastery: 'belagerung', abilityText: 'Belagerung: Fernkampf; greift das Langhaus aus bis zu 3 Feldern Entfernung an.', masteryText: '+20 Schaden gegen Langhäuser.' },
  { id: 'reifriese', name: 'Reifriese', faction: 'joetunn', rarity: 'gewoehnlich', cost: 4, type: 'unit', atk: 40, hp: 100, move: 1, ability: 'stampfen', mastery: 'frostpanzer', abilityText: 'Stampfen: Sein Angriff trifft zusätzlich alle Feinde neben dem Ziel mit 10 Schaden.', masteryText: 'Frostpanzer: Er erleidet 10 Schaden weniger.' },
  { id: 'moorhexe', name: 'Moorhexe', faction: 'joetunn', rarity: 'selten', cost: 3, type: 'unit', atk: 20, hp: 60, keywords: ['schwimmen'], onPlay: { kind: 'debuffAdjacent', atk: 10 }, mastery: 'sumpfgift', abilityText: 'Fluch: Schwimmen. Beim Ausspielen haben benachbarte Feinde dauerhaft −10 Angriff.', masteryText: 'Sumpfgift: Zu Beginn deines Zuges 10 Schaden an einem benachbarten Feind.' },
  { id: 'eisatem', name: 'Eisatem', faction: 'joetunn', rarity: 'gewoehnlich', cost: 2, type: 'spell', onPlay: { kind: 'damage', amount: 30 }, text: '30 Schaden an einer feindlichen Einheit' },
  { id: 'fenrir', name: 'Fenrir', faction: 'joetunn', rarity: 'legendaer', cost: 6, type: 'unit', atk: 70, hp: 100, keywords: ['wut'], condition: 'holdsRune', mastery: 'verschlinger', abilityText: 'Wut. Nur spielbar, wenn du eine Rune hältst.', masteryText: 'Verschlinger: Heilt sich bei jedem Kill komplett.' },
  { id: 'joermungandr', name: 'Jörmungandr', faction: 'joetunn', rarity: 'legendaer', cost: 6, type: 'unit', atk: 50, hp: 160, move: 1, keywords: ['schwimmen'], onPlay: { kind: 'flood', rounds: 2 }, mastery: 'wuergegriff', abilityText: 'Weltenschlange: Schwimmen. Beim Ausspielen wird das Tal für 2 Runden geflutet.', masteryText: 'Würgegriff: Benachbarte Feinde können sich nicht bewegen.' },
  { id: 'flut', name: 'Flut', faction: 'neutral', rarity: 'selten', cost: 4, type: 'spell', onPlay: { kind: 'flood', rounds: 2 }, text: 'Flutet das Tal für 2 Runden' },
  { id: 'brueckensturz', name: 'Brückensturz', faction: 'neutral', rarity: 'gewoehnlich', cost: 2, type: 'spell', onPlay: { kind: 'collapseBridge' }, text: 'Eine Brücke stürzt dauerhaft ein' },
  { id: 'kriegsbanner', name: 'Kriegsbanner', faction: 'neutral', rarity: 'gewoehnlich', cost: 2, type: 'banner', text: 'Banner: Eigene Einheiten +15 % Angriff.' },
  { id: 'schildstandarte', name: 'Schildstandarte', faction: 'neutral', rarity: 'gewoehnlich', cost: 2, type: 'banner', text: 'Banner: Eigene Einheiten erleiden 15 % weniger Schaden.' },
  { id: 'rudelhorn', name: 'Rudelhorn', faction: 'neutral', rarity: 'selten', cost: 3, type: 'banner', text: 'Banner: Alle eigenen Einheiten haben Rudel (+10 Angriff je benachbartem Verbündeten).' },
  { id: 'odinsauge', name: 'Odins Auge', faction: 'neutral', rarity: 'selten', cost: 3, type: 'banner', text: 'Banner: Eigene Fernkämpfer +1 Reichweite.' },
  { id: 'walhallsruf', name: 'Walhalls Ruf', faction: 'neutral', rarity: 'selten', cost: 3, type: 'banner', text: 'Banner: Jeder eigene Kill heilt dein Langhaus um 10.' },
  { id: 'frostaltar', name: 'Frostaltar', faction: 'neutral', rarity: 'selten', cost: 3, type: 'banner', text: 'Banner: Eigene Angriffe im oder aus dem Tal frieren das Ziel ein.' },
  { id: 'yggdrasil', name: 'Yggdrasils Wurzel', faction: 'neutral', rarity: 'episch', cost: 4, type: 'banner', text: 'Banner: Zu Beginn deines Zuges heilen alle eigenen Einheiten 10.' },
  { id: 'belagerungsturm', name: 'Belagerungsturm', faction: 'neutral', rarity: 'episch', cost: 4, type: 'banner', text: 'Banner: Eigene Einheiten greifen das Langhaus aus 3 Feldern an.' },
  { id: 'runenmeister', name: 'Runenmeister', faction: 'neutral', rarity: 'legendaer', cost: 5, type: 'banner', text: 'Banner: Jede gehaltene Rune zählt doppelt (Draft und Runen-Druck).' },
  { id: 'seher', name: 'Seherin', faction: 'neutral', rarity: 'episch', cost: 3, type: 'spell', onPlay: { kind: 'draw', count: 2 }, text: 'Ziehe 2 Karten' },
  // — Etappe 6: Asen —
  { id: 'hirdmann', name: 'Hirdmann', faction: 'asen', rarity: 'gewoehnlich', cost: 2, type: 'unit', atk: 20, hp: 30, tribe: 'krieger', onPlay: { kind: 'buffTarget', atk: 10, hp: 10, tribe: 'krieger' }, abilityText: 'Kampfschrei: Ein benachbarter Krieger bekommt dauerhaft +10/+10.' },
  { id: 'ulfhednar', name: 'Ulfhednar', faction: 'asen', rarity: 'gewoehnlich', cost: 3, type: 'unit', atk: 30, hp: 30, tribe: 'krieger', keywords: ['ansturm'], abilityText: 'Ansturm: Darf sofort ziehen und angreifen.' },
  { id: 'schlachtruf', name: 'Schlachtruf', faction: 'asen', rarity: 'gewoehnlich', cost: 2, type: 'spell', onPlay: { kind: 'tempBuffTribe', tribe: 'krieger', atk: 10 }, text: 'Deine Krieger haben diesen Zug +10 Angriff' },
  { id: 'jarl', name: 'Jarl', faction: 'asen', rarity: 'selten', cost: 4, type: 'unit', atk: 30, hp: 60, tribe: 'krieger', ability: 'kriegsherr', abilityText: 'Kriegsherr: Deine anderen Krieger haben +10 Angriff.' },
  { id: 'gungnir', name: 'Gungnir', faction: 'asen', rarity: 'selten', cost: 3, type: 'spell', onPlay: { kind: 'damageOrHq', amount: 40, hq: 20 }, text: '40 Schaden an einer feindlichen Einheit oder 20 am feindlichen Langhaus' },
  { id: 'heimdall', name: 'Heimdall', faction: 'asen', rarity: 'episch', cost: 4, type: 'unit', atk: 20, hp: 80, tribe: 'gott', keywords: ['waechter'], onPlay: { kind: 'draw', count: 1 }, abilityText: 'Wächter. Kampfschrei: Ziehe 1 Karte.' },
  { id: 'tyr', name: 'Tyr', faction: 'asen', rarity: 'episch', cost: 5, type: 'unit', atk: 40, hp: 70, tribe: 'gott', ability: 'rache', abilityText: 'Rache: Stirbt eine eigene Einheit, bekommt er +10/+10.' },
  { id: 'freya', name: 'Freya', faction: 'asen', rarity: 'legendaer', cost: 6, type: 'unit', atk: 40, hp: 90, tribe: 'gott', onPlay: { kind: 'resurrectLast' }, abilityText: 'Kampfschrei: Deine zuletzt gefallene Einheit kehrt auf einen freien Einstieg zurück.' },
  // — Etappe 6: Jötunn —
  { id: 'draugr', name: 'Draugr', faction: 'joetunn', rarity: 'gewoehnlich', cost: 1, type: 'unit', atk: 10, hp: 20, tribe: 'untoter', onDeath: { kind: 'aoeAdjacentEnemies', amount: 10 }, abilityText: 'Vermächtnis: Stirbt er, nehmen benachbarte Feinde 10 Schaden.' },
  { id: 'angrboda', name: 'Angrboda', faction: 'joetunn', rarity: 'selten', cost: 3, type: 'unit', atk: 20, hp: 40, tribe: 'riese', onPlay: { kind: 'summonAdjacent', cardId: 'wolfswelpe' }, abilityText: 'Kampfschrei: Ein Wolfswelpe (10/20, Bestie) erscheint auf einem freien Nachbarfeld.' },
  { id: 'wolfswelpe', name: 'Wolfswelpe', faction: 'joetunn', rarity: 'gewoehnlich', cost: 1, type: 'unit', atk: 10, hp: 20, tribe: 'bestie', token: true, abilityText: 'Von Angrboda gerufen.' },
  { id: 'frostnacht', name: 'Frostnacht', faction: 'joetunn', rarity: 'selten', cost: 3, type: 'spell', onPlay: { kind: 'freezeNearTribe', tribe: 'riese' }, text: 'Alle Feinde neben deinen Riesen sind eingefroren' },
  { id: 'garm', name: 'Garm', faction: 'joetunn', rarity: 'selten', cost: 3, type: 'unit', atk: 30, hp: 50, tribe: 'bestie', keywords: ['waechter'], ability: 'blutrache', abilityText: 'Wächter. Rache: Stirbt eine eigene Einheit, +20 Angriff.' },
  { id: 'hrungnir', name: 'Hrungnir', faction: 'joetunn', rarity: 'selten', cost: 5, type: 'unit', atk: 30, hp: 120, tribe: 'riese', keywords: ['waechter'], abilityText: 'Wächter: Feinde neben ihm müssen zuerst ihn angreifen.' },
  { id: 'skoell_hati', name: 'Sköll & Hati', faction: 'joetunn', rarity: 'episch', cost: 4, type: 'unit', atk: 30, hp: 40, move: 2, tribe: 'bestie', keywords: ['ansturm'], ability: 'rudelfuehrer', abilityText: 'Ansturm. Rudelführer: Deine anderen Bestien haben +1 Bewegung.' },
  { id: 'skadi', name: 'Skadi', faction: 'joetunn', rarity: 'episch', cost: 4, type: 'unit', atk: 30, hp: 50, range: 2, tribe: 'riese', keywords: ['fernkampf'], ability: 'frostbiss', abilityText: 'Fernkampf. Ihre Angriffe frieren das Ziel ein.' },
  { id: 'hel', name: 'Hel', faction: 'joetunn', rarity: 'legendaer', cost: 6, type: 'unit', atk: 50, hp: 100, tribe: 'gott', ability: 'totenreich', abilityText: 'Totenreich: Stirbt ein Feind, steht an seiner Stelle ein Draugr für dich auf.' },
  { id: 'surtr', name: 'Surtr', faction: 'joetunn', rarity: 'legendaer', cost: 6, type: 'unit', atk: 60, hp: 100, tribe: 'riese', keywords: ['ansturm'], ability: 'flammenschwert', abilityText: 'Ansturm. Flammenschwert: greift das Langhaus aus bis zu 3 Feldern an.' },
  // — Etappe 6: Neutral —
  { id: 'pluenderer', name: 'Plünderer', faction: 'neutral', rarity: 'gewoehnlich', cost: 2, type: 'unit', atk: 20, hp: 20, tribe: 'krieger', keywords: ['ansturm'], abilityText: 'Ansturm: Darf sofort ziehen und angreifen.' },
  { id: 'ratatoskr', name: 'Ratatoskr', faction: 'neutral', rarity: 'gewoehnlich', cost: 1, type: 'unit', atk: 10, hp: 10, move: 2, tribe: 'bestie', keywords: ['sprung'], onDeath: { kind: 'draw', count: 1 }, abilityText: 'Sprung. Vermächtnis: Ziehe 1 Karte.' },
  { id: 'voelva', name: 'Völva', faction: 'neutral', rarity: 'gewoehnlich', cost: 2, type: 'unit', atk: 10, hp: 30, onPlay: { kind: 'draw', count: 1 }, abilityText: 'Kampfschrei: Ziehe 1 Karte.' },
  { id: 'zwergenschmied', name: 'Zwergenschmied', faction: 'neutral', rarity: 'selten', cost: 2, type: 'unit', atk: 10, hp: 40, onPlay: { kind: 'buffTarget', atk: 20, hp: 0 }, abilityText: 'Kampfschrei: Eine benachbarte eigene Einheit bekommt dauerhaft +20 Angriff.' },
  { id: 'nornen', name: 'Nornen', faction: 'neutral', rarity: 'episch', cost: 3, type: 'spell', onPlay: { kind: 'drawBestOfTop', count: 3 }, text: 'Von den obersten 3 Karten deines Decks kommt die teuerste auf die Hand' },
  { id: 'sleipnir', name: 'Sleipnir', faction: 'neutral', rarity: 'episch', cost: 4, type: 'unit', atk: 30, hp: 50, move: 3, tribe: 'bestie', keywords: ['ansturm'], abilityText: 'Ansturm. Achtbeinig: Bewegung 3.' },
  // — Ereigniskarten (global, höchstens eine pro Zug) —
  { id: 'fjordfrost', name: 'Fjordfrost', faction: 'neutral', rarity: 'selten', cost: 3, type: 'spell', event: true, onPlay: { kind: 'globalEvent', id: 'fjordfrost' }, text: 'Ereignis: Niemand kann Einheiten bewegen (Angreifen geht) – bis zum Ende deines nächsten Zugs' },
  { id: 'bergnebel', name: 'Bergnebel', faction: 'neutral', rarity: 'selten', cost: 2, type: 'spell', event: true, onPlay: { kind: 'globalEvent', id: 'bergnebel' }, text: 'Ereignis: Einheiten auf den Höhen greifen nicht an und werden nicht angegriffen – bis zum Ende deines nächsten Zugs' },
  { id: 'freyas_segen', name: 'Freyas Segen', faction: 'neutral', rarity: 'selten', cost: 3, type: 'spell', event: true, onPlay: { kind: 'healAll', amount: 20, hq: 20 }, text: 'Ereignis: Alle eigenen Einheiten und dein Langhaus heilen 20' },
  { id: 'fimbulwinter', name: 'Fimbulwinter', faction: 'neutral', rarity: 'episch', cost: 4, type: 'spell', event: true, onPlay: { kind: 'damageAll', amount: 10 }, text: 'Ereignis: Alle Einheiten beider Seiten erleiden 10 Schaden' },
  { id: 'odins_blick', name: 'Odins Blick', faction: 'neutral', rarity: 'gewoehnlich', cost: 2, type: 'spell', event: true, onPlay: { kind: 'draw', count: 2 }, text: 'Ereignis: Ziehe 2 Karten' },
  { id: 'ragnaroeks_vorbote', name: 'Ragnaröks Vorbote', faction: 'neutral', rarity: 'legendaer', cost: 5, type: 'spell', event: true, onPlay: { kind: 'hqDamageBoth', amount: 20 }, text: 'Ereignis: Beide Langhäuser erleiden 20 Schaden' },
  { id: 'eir', name: 'Eir', faction: 'asen', rarity: 'selten', cost: 4, type: 'unit', atk: 20, hp: 60, tribe: 'gott', onPlay: { kind: 'healAll', amount: 20, hq: 10 }, abilityText: 'Kampfschrei: Alle eigenen Einheiten heilen 20, dein Langhaus 10.' },
  { id: 'trollblut', name: 'Trollblut', faction: 'joetunn', rarity: 'gewoehnlich', cost: 2, type: 'spell', onPlay: { kind: 'healAll', amount: 20, hq: 0 }, comboOnPlay: { kind: 'healAll', amount: 30, hq: 10 }, text: 'Alle eigenen Einheiten heilen 20. Kombo: 30 und Langhaus 10' },
  { id: 'heilquelle', name: 'Heilquelle', faction: 'neutral', rarity: 'gewoehnlich', cost: 1, type: 'spell', onPlay: { kind: 'heal', amount: 30 }, text: 'Eigene Einheit heilt 30' },
  { id: 'loki', name: 'Loki', faction: 'neutral', rarity: 'legendaer', cost: 5, type: 'unit', atk: 30, hp: 50, tribe: 'gott', onPlay: { kind: 'swapWithTarget' }, abilityText: 'Kampfschrei: Tauscht den Platz mit einer beliebigen Einheit.' },
  // — Vanen: Natur, Heilung, Meer —
  { id: 'hainhueterin', name: 'Hainhüterin', faction: 'vanen', rarity: 'gewoehnlich', cost: 1, type: 'unit', atk: 10, hp: 60, tribe: 'krieger', keywords: ['waechter'], mastery: 'schildwall', abilityText: 'Wächter: Feinde neben ihr müssen zuerst sie angreifen.', masteryText: 'Schildwall: Benachbarte Verbündete erleiden 10 Schaden weniger.' },
  { id: 'seidkona', name: 'Seiðkona', faction: 'vanen', rarity: 'gewoehnlich', cost: 2, type: 'unit', atk: 20, hp: 40, range: 2, tribe: 'krieger', keywords: ['fernkampf'], onPlay: { kind: 'healAll', amount: 20, hq: 0 }, abilityText: 'Fernkampf. Kampfschrei: Alle eigenen Einheiten heilen 20.' },
  { id: 'fjordrobbe', name: 'Fjordrobbe', faction: 'vanen', rarity: 'gewoehnlich', cost: 2, type: 'unit', atk: 20, hp: 60, tribe: 'bestie', keywords: ['schwimmen'], ability: 'regeneration', mastery: 'regeneration', abilityText: 'Schwimmen. Regeneration: Heilt zu Beginn deines Zuges 10.', masteryText: 'Heilt 20 und benachbarte Verbündete je 10.' },
  { id: 'freyjas_katze', name: 'Freyjas Katze', faction: 'vanen', rarity: 'gewoehnlich', cost: 2, type: 'unit', atk: 30, hp: 40, move: 2, tribe: 'bestie', keywords: ['sprung'], mastery: 'hetzjagd', abilityText: 'Sprung: Darf auf jedem freien Ort deiner Hälfte eingesetzt werden – außer auf Runen.', masteryText: 'Hetzjagd: Darf nach einem Angriff noch 1 Feld ziehen.' },
  { id: 'vanenkrieger', name: 'Vanenkrieger', faction: 'vanen', rarity: 'gewoehnlich', cost: 3, type: 'unit', atk: 40, hp: 80, tribe: 'krieger', mastery: 'schildwall', abilityText: 'Treuer Speerträger der Vanen.', masteryText: 'Schildwall: Benachbarte Verbündete erleiden 10 Schaden weniger.' },
  { id: 'gullinborsti', name: 'Gullinborsti', faction: 'vanen', rarity: 'selten', cost: 3, type: 'unit', atk: 30, hp: 50, move: 2, tribe: 'bestie', keywords: ['ansturm'], ability: 'blutrausch', abilityText: 'Ansturm. Blutrausch: Nach einem Kill darf er sofort noch einmal angreifen.' },
  { id: 'njoerd', name: 'Njörd', faction: 'vanen', rarity: 'episch', cost: 4, type: 'unit', atk: 30, hp: 80, tribe: 'gott', keywords: ['schwimmen'], onPlay: { kind: 'flood', rounds: 1 }, abilityText: 'Schwimmen. Kampfschrei: Flutet das Tal für 1 Runde.' },
  { id: 'freyja', name: 'Vanadís', faction: 'vanen', rarity: 'episch', cost: 5, type: 'unit', atk: 40, hp: 70, tribe: 'gott', keywords: ['sprung'], onPlay: { kind: 'healAll', amount: 20, hq: 10 }, mastery: 'seelenfang', abilityText: 'Sprung. Kampfschrei: Alle eigenen Einheiten heilen 20, dein Langhaus 10.', masteryText: 'Seelenfang: Jeder Kill bringt dir eine Karte.' },
  { id: 'freyr', name: 'Freyr', faction: 'vanen', rarity: 'legendaer', cost: 6, type: 'unit', atk: 50, hp: 110, tribe: 'gott', onPlay: { kind: 'buffAdjacent', atk: 20 }, mastery: 'marschlied', abilityText: 'Kampfschrei: Benachbarte Verbündete erhalten dauerhaft +20 Angriff.', masteryText: 'Marschlied: Benachbarte Verbündete haben +1 Bewegung.' },
  { id: 'wachstum', name: 'Wachstum', faction: 'vanen', rarity: 'gewoehnlich', cost: 1, type: 'spell', onPlay: { kind: 'buffTarget', atk: 10, hp: 10 }, text: 'Eigene Einheit erhält dauerhaft +10/+10' },
  { id: 'seidr_fluch', name: 'Seiðr-Fluch', faction: 'vanen', rarity: 'gewoehnlich', cost: 2, type: 'spell', onPlay: { kind: 'damageFreeze', amount: 20 }, comboOnPlay: { kind: 'damageFreeze', amount: 30 }, text: '20 Schaden an einer feindlichen Einheit, sie ist im nächsten Zug eingefroren. Kombo: 30' },
  { id: 'lebensbaum', name: 'Lebensbaum', faction: 'vanen', rarity: 'selten', cost: 2, type: 'spell', onPlay: { kind: 'healAll', amount: 30, hq: 20 }, text: 'Alle eigenen Einheiten heilen 30, dein Langhaus 20' },
  // — Zwerge: Schmiede, Runen, Stein —
  { id: 'schildzwerg', name: 'Schildzwerg', faction: 'zwerge', rarity: 'gewoehnlich', cost: 1, type: 'unit', atk: 10, hp: 40, tribe: 'zwerg', keywords: ['waechter'], mastery: 'frostpanzer', abilityText: 'Wächter: Feinde neben ihm müssen zuerst ihn angreifen.', masteryText: 'Steinhaut: Erleidet 10 Schaden weniger.' },
  { id: 'armbrustzwerg', name: 'Armbrustzwerg', faction: 'zwerge', rarity: 'gewoehnlich', cost: 2, type: 'unit', atk: 20, hp: 30, range: 2, tribe: 'zwerg', keywords: ['fernkampf'], mastery: 'salve', abilityText: 'Fernkampf: greift bis 2 Felder weit an.', masteryText: 'Salve: Jeder Angriff trifft zusätzlich einen zweiten Feind in Reichweite mit 10 Schaden.' },
  { id: 'axtzwerg', name: 'Axtzwerg', faction: 'zwerge', rarity: 'gewoehnlich', cost: 3, type: 'unit', atk: 30, hp: 40, tribe: 'zwerg', keywords: ['wut'], mastery: 'raserei', abilityText: 'Wut: +10 Angriff, solange verletzt.', masteryText: 'Raserei: Wut gibt +20 statt +10.' },
  { id: 'bergwacht', name: 'Bergwacht', faction: 'zwerge', rarity: 'gewoehnlich', cost: 3, type: 'unit', atk: 20, hp: 60, tribe: 'zwerg', keywords: ['waechter'], mastery: 'schildwall', abilityText: 'Wächter: Feinde neben ihr müssen zuerst sie angreifen.', masteryText: 'Schildwall: Benachbarte Verbündete erleiden 10 Schaden weniger.' },
  { id: 'runenschmied', name: 'Runenschmied', faction: 'zwerge', rarity: 'selten', cost: 2, type: 'unit', atk: 10, hp: 40, tribe: 'zwerg', onPlay: { kind: 'buffTarget', atk: 10, hp: 10 }, abilityText: 'Kampfschrei: Eine benachbarte eigene Einheit erhält dauerhaft +10/+10.' },
  { id: 'ballista', name: 'Ballista', faction: 'zwerge', rarity: 'selten', cost: 4, type: 'unit', atk: 20, hp: 40, range: 2, move: 1, tribe: 'zwerg', keywords: ['fernkampf'], ability: 'belagerung', mastery: 'belagerung', abilityText: 'Belagerung: Fernkampf; greift das Langhaus aus bis zu 3 Feldern Entfernung an.', masteryText: '+20 Schaden gegen Langhäuser.' },
  { id: 'brokk', name: 'Brokk & Sindri', faction: 'zwerge', rarity: 'episch', cost: 5, type: 'unit', atk: 30, hp: 80, tribe: 'zwerg', onPlay: { kind: 'buffAdjacent', atk: 10 }, mastery: 'schildwall', abilityText: 'Kampfschrei: Benachbarte Verbündete erhalten dauerhaft +10 Angriff.', masteryText: 'Schildwall: Benachbarte Verbündete erleiden 10 Schaden weniger.' },
  { id: 'durin', name: 'Durin', faction: 'zwerge', rarity: 'legendaer', cost: 6, type: 'unit', atk: 50, hp: 130, tribe: 'zwerg', keywords: ['waechter'], onPlay: { kind: 'shieldAll' }, abilityText: 'Wächter. Kampfschrei: Alle eigenen Einheiten erhalten einen Schild.' },
  { id: 'schmiedefeuer', name: 'Schmiedefeuer', faction: 'zwerge', rarity: 'gewoehnlich', cost: 3, type: 'spell', onPlay: { kind: 'buffTarget', atk: 20, hp: 0 }, comboOnPlay: { kind: 'buffTarget', atk: 20, hp: 20 }, text: 'Eigene Einheit erhält dauerhaft +20 Angriff. Kombo: +20/+20' },
  { id: 'runenschild', name: 'Runenschild', faction: 'zwerge', rarity: 'gewoehnlich', cost: 1, type: 'spell', onPlay: { kind: 'grantShield' }, text: 'Eigene Einheit erhält einen Schild' },
  { id: 'steinschlag', name: 'Steinschlag', faction: 'zwerge', rarity: 'selten', cost: 3, type: 'spell', onPlay: { kind: 'damage', amount: 40 }, text: '40 Schaden an einer feindlichen Einheit' },
];

/** Sippen der Karten aus Etappe 1–5. */
const TRIBES: Record<string, Tribe> = {
  schildmaid: 'krieger', bogenschuetze: 'krieger', berserker: 'krieger', einherjar: 'krieger', skalde: 'krieger',
  walkuere: 'gott', thor: 'gott', odinsrabe: 'bestie',
  frostling: 'riese', trollwaechter: 'riese', steinwerfer: 'riese', reifriese: 'riese', moorhexe: 'riese',
  nebelwolf: 'bestie', fenrir: 'bestie', joermungandr: 'bestie',
};
for (const c of list) if (!c.tribe && TRIBES[c.id]) c.tribe = TRIBES[c.id];

export const CARDS: Record<string, CardDef> = Object.fromEntries(list.map((c) => [c.id, c]));

const rep = (id: string, n: number) => Array<string>(n).fill(id);

export const STARTDECK: Record<Faction, string[]> = {
  asen: [
    ...rep('schildmaid', 2), 'hirdmann', ...rep('bogenschuetze', 3), ...rep('berserker', 2), ...rep('einherjar', 2),
    'speerwurf', 'kriegsbanner', 'skalde', 'iduns_apfel', 'walkuere',
  ],
  joetunn: [
    'frostling', 'draugr', 'schildstandarte', 'trollwaechter', 'angrboda', ...rep('nebelwolf', 2), 'trollblut', 'garm', ...rep('steinwerfer', 2),
    ...rep('reifriese', 2), 'eisatem', 'moorhexe',
  ],
  vanen: [
    ...rep('hainhueterin', 2), ...rep('seidkona', 2), ...rep('fjordrobbe', 2), 'freyjas_katze', ...rep('vanenkrieger', 2),
    'gullinborsti', 'wachstum', 'seidr_fluch', 'lebensbaum', 'njoerd', 'heilquelle', 'kriegsbanner',
  ],
  zwerge: [
    ...rep('schildzwerg', 2), ...rep('armbrustzwerg', 2), 'kriegsbanner', ...rep('axtzwerg', 2), ...rep('bergwacht', 2),
    'runenschmied', 'ballista', 'schmiedefeuer', 'runenschild', 'steinschlag', 'brokk', 'schildstandarte',
  ],
};

export function draftPool(faction: Faction): string[] {
  const own = list.filter((c) => c.faction === faction && !c.token).map((c) => c.id);
  const neutral = list.filter((c) => c.faction === 'neutral' && !c.token).map((c) => c.id);
  return [...own, ...own, ...neutral];
}

export const KEYWORD_TEXT: Record<Keyword, string> = {
  schild: 'Schild: Der erste Schaden wird komplett abgewehrt.',
  fernkampf: 'Fernkampf: Greift auf Distanz an. Nur im Nahkampf gibt es Rückschlag.',
  schwimmen: 'Schwimmen: Bewegt sich auch durch das geflutete Tal.',
  wut: 'Wut: +10 Angriff, solange verletzt.',
  sprung: 'Sprung: Kann auf jedem freien Ort deiner Hälfte eingesetzt werden, außer auf Runen.',
  waechter: 'Wächter: Feinde neben ihm müssen zuerst ihn angreifen.',
  ansturm: 'Ansturm: Darf im Zug des Ausspielens noch ziehen und angreifen.',
};
