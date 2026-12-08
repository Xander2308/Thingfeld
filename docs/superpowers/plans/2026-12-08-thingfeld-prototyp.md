# Thingfeld Prototyp – Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ein spielbarer Graybox-Prototyp des nordischen Karten-Duells im Browser: Referenzkarte v2, 2 Fraktionen, KI-Gegner ab der ersten spielbaren Etappe plus Hot-Seat, per GitHub-Pages-Link am PC und Handy spielbar.

**Architecture:** Reiner, deterministischer Regel-Kern in `src/core/` (keine DOM-Abhängigkeit, unveränderlicher Zustand, `applyAction(state, action) → state`). UI in `src/ui/` rendert die Karte als SVG und spricht nur über `legalActions` / `applyAction` mit dem Kern. KI nutzt dieselbe Schnittstelle.

**Tech Stack:** TypeScript (strict), Vite, Vitest, SVG-DOM ohne Framework, GitHub Actions → GitHub Pages.

**Spec:** `docs/superpowers/specs/2026-12-08-thingfeld-design.md`

## Global Constraints

- Projektordner: `/home/claude/thingfeld` (Spec und Plan werden in Task 1 nach `docs/superpowers/` im Repo verschoben).
- Kern ist deterministisch: aller Zufall über `src/core/rng.ts` mit Seed im Zustand; kein `Math.random` in `src/core/`.
- Kern importiert nichts aus `src/ui/` und nichts aus dem Browser.
- Werte aus der Spec: HQ 20 Leben; Startdeck 15; Starthand 4; Handlimit 7; Mana = min(6, eigene Runde); eine Feld-Aktion und eine Karte pro Zug, beide freiwillig; Ziehen am Zugende; Draft-Moment alle 3 eigenen Runden; Flut 1–2 Runden; Höhe: Fernkampf +1 Reichweite nach unten, Angriff von oben +1, von unten −1; Serpentine kostet 2 Bewegung; Luft/Fliegen nicht im Umfang.
- Texte im Spiel auf Deutsch.
- Handy: Hochformat zuerst, Tap-Ziele ≥ 44 px.
- Alex ist GitHub-Anfänger: Jeder Schritt, den er selbst ausführen muss, wird als nummerierte Klick-Anleitung an ihn gegeben.

## Entscheidungen dieses Plans (nicht in der Spec festgelegt)

- **Neutrale Einstiege = Ausgucke** (von Alex entschieden): Einsetzen auf einem Ausguck nur, wenn er frei ist und eine eigene Einheit auf der Rune desselben Plateaus steht (`ausguck_A` ↔ `rune_B`, `ausguck_B` ↔ `rune_A`). Feld `plateauRune` am Ausguck-Ort.
- **Level-Regel:** Ein Kill gibt +1 Stufe (max. 3), jede Stufe +1 Angriff / +1 Leben (max und aktuell).
- **Draft-Upgrade:** Im Prototyp nur „Einheit auf dem Brett stärken“ (+1/+1). Das Aufwerten von Deck-Karten folgt nach dem ersten Test.
- **Seltenheits-Gewichte:** gewöhnlich 60, selten 25, episch 12, legendär 3. Jede gehaltene Rune: legendär +5, episch +5, gewöhnlich −10. Ist eine Seltenheit im Pool leer, wird auf die nächstniedrigere ausgewichen.
- **Dynamische Elemente:** Flut (Tal), Moor (Betreten beendet die Bewegung), Brückensturz (Brücke dauerhaft unpassierbar), Serpentine.
- **Spieler A beginnt.** Ein Ausgleich für den Startvorteil kommt erst, wenn Tests ihn zeigen.

## Review Focus

1. **Kein legaler Zug außer Passen** (alle Einstiege besetzt, kein Mana, keine bewegliche Einheit) – Spiel darf nicht hängen, „Überspringen“ muss immer legal sein. → Test in Task 6.
2. **Ziehen bei voller Hand oder leerem Deck** – Karte verfällt bzw. Ermüdung schadet dem HQ, kein Absturz. → Test in Task 5/6.
3. **Gegenseitiger Tod im Kampf** (Angreifer stirbt am Rückschlag) – beide entfernt, kein Level-Up für den Toten. → Test in Task 4.
4. **Flut-Ende und Einheiten im Tal** – Flut endet exakt nach der angegebenen Dauer, eingeschlossene Einheiten dürfen angreifen, aber nicht ziehen. → Test in Task 10.
5. **Draft ohne eigene Einheiten / mit erschöpfter Seltenheit** – Upgrade-Option wird nicht angeboten bzw. Ausweichen auf niedrigere Seltenheit. → Test in Task 9.

## Etappen und Abnahme durch Alex

| Etappe | Tasks | Was Alex testet |
|---|---|---|
| 1 | 1 | Leere Seite ist per GitHub-Pages-Link am Handy erreichbar |
| 2 | 2–8 | Komplettes Match spielbar, **allein gegen einen einfachen KI-Gegner** oder zu zweit (ohne Draft) |
| 3 | 9–10 | Draft, Runen, Leveln, Flut/Moor/Brücke – die KI beherrscht alles mit |
| 4 | 11 | Stärkere KI, Menü, Handy-Feinschliff |

Nach jeder Etappe: Link an Alex, kurze Liste „was ist neu, was fehlt noch“, Feedback abwarten.

## Dateistruktur

```
thingfeld/
  index.html
  vite.config.ts            base: './'
  .github/workflows/pages.yml
  docs/superpowers/{specs,plans}/
  src/
    main.ts                 Einstieg, startet Menü
    core/
      types.ts              alle Kern-Typen
      rng.ts                Seed-Zufall
      maps/referenz-v2.ts   Kartendaten
      map.ts                Graph-Hilfen, Kartenprüfung
      movement.ts           erreichbare Orte
      combat.ts             Angriffsziele, Kampfauflösung
      cards.ts              Kartendaten, Startdecks, Draft-Pool
      match.ts              createMatch, ziehen
      actions.ts            legalActions, applyAction, Zugablauf, Effekte
      draft.ts              Angebot erzeugen, Wahl anwenden
      ai.ts                 Bewertung, Zugwahl
    ui/
      render-map.ts         SVG-Karte, Einheiten, Hervorhebungen
      render-hud.ts         Hand, Mana, HQ, Phasen-Knöpfe, Draft-Dialog
      controller.ts         Eingaben → Aktionen, Hot-Seat/KI-Takt
      menu.ts               Modus- und Fraktionswahl
      style.css
  tests/core/*.test.ts
```

---

### Task 1: Projekt-Gerüst und GitHub-Pages-Pipeline

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/main.ts`, `src/ui/style.css`, `.github/workflows/pages.yml`, `.gitignore`, `tests/core/smoke.test.ts`
- Move: Spec und dieser Plan nach `docs/superpowers/specs/` bzw. `docs/superpowers/plans/` im Repo

**Interfaces:**
- Produces: `npm run dev`, `npm test` (vitest run), `npm run build` (Ausgabe `dist/`)

- [ ] **Step 1:** `npm create vite@latest thingfeld -- --template vanilla-ts`, dann `npm i -D vitest`. Script `"test": "vitest run"`. `vite.config.ts` mit `base: './'`.
- [ ] **Step 2: Smoke-Test** `tests/core/smoke.test.ts`: `expect(1 + 1).toBe(2)`. Run `npm test` → PASS.
- [ ] **Step 3:** `index.html` zeigt Überschrift „Thingfeld – Prototyp“, Viewport-Meta für Handy.
- [ ] **Step 4:** Workflow `pages.yml`: bei Push auf `main` → `npm ci`, `npm test`, `npm run build`, Deploy mit `actions/upload-pages-artifact` + `actions/deploy-pages` (aktuelle Hauptversionen).
- [ ] **Step 5:** `git init`, Commit „chore: Projektgerüst mit Pages-Pipeline“.
- [ ] **Step 6: Anleitung an Alex** (Schritt für Schritt): neues öffentliches Repo `thingfeld` auf GitHub anlegen (ohne README), unter Settings → Pages als Quelle „GitHub Actions“ wählen. Dann `git remote add origin …` und `git push -u origin main` (über `gh`, falls angemeldet, sonst Alex führt den Push nach Anleitung aus).
- [ ] **Step 7: Verifikation:** Actions-Lauf grün, Pages-URL zeigt die Überschrift. Link an Alex → **Abnahme Etappe 1**.

---

### Task 2: Kern-Typen, Zufall und Referenzkarte v2

**Files:**
- Create: `src/core/types.ts`, `src/core/rng.ts`, `src/core/maps/referenz-v2.ts`, `src/core/map.ts`
- Test: `tests/core/rng.test.ts`, `tests/core/map.test.ts`

**Interfaces:**
- Produces (types.ts):
  - `type Side = 'A' | 'B'`; `type Level = 'tal' | 'ebene' | 'hoehe'`
  - `interface Place { id: string; name: string; level: Level; x: number; y: number; kind: 'hq' | 'entry' | 'normal'; side?: Side; rune?: boolean; neutralEntry?: boolean; plateauRune?: string; terrain?: 'moor' | 'bruecke' }`
  - `interface Edge { a: string; b: string; serpentine: boolean }`
  - `interface MapDef { id: string; places: Place[]; edges: Edge[] }`
- Produces (rng.ts): `nextInt(seed: number, maxExclusive: number): [value: number, nextSeed: number]` (mulberry32), `shuffle<T>(arr: T[], seed: number): [T[], number]`
- Produces (map.ts): `neighbors(map: MapDef, placeId: string): { id: string; serpentine: boolean }[]`, `distance(map: MapDef, from: string, to: string): number` (Kanten-Anzahl, BFS), `mirrorId(id: string): string`, `validateMap(map: MapDef): string[]` (Liste von Fehlern, leer = gültig)
- Produces (referenz-v2.ts): `export const REFERENZ_V2: MapDef`

- [ ] **Step 1: Failing tests** `rng.test.ts`: gleicher Seed → gleiche Folge; `shuffle` behält alle Elemente. `map.test.ts`:
  - `validateMap(REFERENZ_V2)` ist `[]`
  - `REFERENZ_V2.places.length === 27`
  - Punktsymmetrie: zu jedem Ort existiert `mirrorId(id)` mit gleichem `level`, und `x' = 680 − x`, `y' = 720 − y`; zu jeder Kante existiert die gespiegelte Kante
  - `distance(E2_A, E2_B) === 4` über das Tal; kürzester Weg E1_A → E3_B nur über Ebenen-Orte ist 6
  - Höhen-Orte haben keine Kante zu einem HQ- oder Einstiegs-Ort
  - genau 2 Rune-Orte, beide `level: 'hoehe'`; genau `ausguck_A` und `ausguck_B` haben `neutralEntry: true`, mit `plateauRune` `rune_B` bzw. `rune_A`, und sind jeweils per Kante mit dieser Rune verbunden
- [ ] **Step 2:** Run `npm test` → FAIL (Module fehlen).
- [ ] **Step 3:** Typen, `rng`, `map` implementieren. Kartendaten übernehmen die Koordinaten und Verbindungen aus der Referenzkarte v2 der Spec. IDs: `hq_A`, `e1_A`, `e2_A`, `e3_A`, `bach_A`, `furt`, `hain_A`, `hof_A`, `bruecke_A`, `wald_A`, `moor_A`, `weide_A`, `ausguck_A`, `rune_A` und die `_B`-Spiegel (`mirrorId` tauscht das Suffix; `furt` ist ihr eigener Spiegel). Zuordnung zu den Koordinaten: Seite A = obere Hälfte, also `hof_A` (110,180), `bruecke_A` (80,270), `wald_A` (80,360), `moor_B` (80,450), `weide_B` (110,540), `weide_A` (570,180), `moor_A` (600,270), `wald_B` (600,360), `ausguck_A` (200,300), `rune_B` (200,420), `rune_A` (480,300), `ausguck_B` (480,420), `hain_A` (230,215), `bach_A` (340,230), `furt` (340,360). `bruecke_*` haben `terrain: 'bruecke'`, `moor_*` haben `terrain: 'moor'`. Serpentinen: `ausguck_A–bruecke_A`, `ausguck_A–hain_A`, `rune_A–bach_A` plus Spiegel.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit „feat(core): Typen, Seed-Zufall, Referenzkarte v2“.

---

### Task 3: Bewegung

**Files:**
- Modify: `src/core/types.ts` (Einheit und Zustand ergänzen)
- Create: `src/core/movement.ts`
- Test: `tests/core/movement.test.ts`

**Interfaces:**
- Produces (types.ts):
  - `type Keyword = 'schild' | 'fernkampf' | 'schwimmen' | 'wut' | 'sprung'`
  - `interface Unit { uid: string; cardId: string; side: Side; place: string; atk: number; hp: number; maxHp: number; move: number; range: number; keywords: Keyword[]; level: number; shieldUsed: boolean; summonedOnTurn: number }`
  - `interface BoardState { map: MapDef; units: Unit[]; flood: { untilTurn: number } | null; collapsed: string[]; turn: number }` (in Task 5 wird daraus `MatchState extends BoardState`)
- Produces (movement.ts): `reachablePlaces(board: BoardState, uid: string): string[]`, `isFlooded(board: BoardState, placeId: string): boolean`

- [ ] **Step 1: Failing tests** (Hilfsfunktion `boardWith(units, opts)` im Test):
  - Einheit mit `move: 2` auf `e2_A` erreicht `bach_A` und `furt`, aber nicht `bach_B`
  - besetzte Orte sind weder Ziel noch Durchgang
  - HQ-Orte sind nie erreichbar
  - Serpentine kostet 2: `move: 2` von `hain_A` erreicht `ausguck_A`, aber nicht `rune_B` (Ausguck → Rune kostet 1 weitere)
  - Moor: Betreten beendet die Bewegung (von `wald_A` mit `move: 3` ist `moor_B` erreichbar, `weide_B` nicht)
  - `collapsed: ['bruecke_A']` → Brücke ist weder Ziel noch Durchgang
  - Flut aktiv (`flood.untilTurn > turn`): Einheit auf einem Tal-Ort hat `[]`; Tal-Orte nicht betretbar; mit Fähigkeit `schwimmen` beides erlaubt
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** `reachablePlaces` als Dijkstra über Kantenkosten (1 bzw. 2 bei Serpentine), Moor-Orte als Endpunkte ohne Weiterlauf.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit „feat(core): Bewegung entlang der Wege“.

---

### Task 4: Kampf

**Files:**
- Create: `src/core/combat.ts`
- Test: `tests/core/combat.test.ts`

**Interfaces:**
- Consumes: `BoardState`, `Unit`, `distance`, `neighbors`
- Produces:
  - `type AttackTarget = { kind: 'unit'; uid: string } | { kind: 'hq'; side: Side }`
  - `attackTargets(board: BoardState, uid: string): AttackTarget[]`
  - `resolveAttack(board: BoardState, uid: string, target: AttackTarget): { board: BoardState; hqDamage: number }` (die HQ-Leben verwaltet der Aufrufer)
  - `heightMod(attackerLevel: Level, defenderLevel: Level): -1 | 0 | 1` (Reihenfolge tal < ebene < hoehe)

- [ ] **Step 1: Failing tests:**
  - Nahkampf (`range: 1`): nur benachbarte gegnerische Einheiten
  - `fernkampf` (`range: 2`): Distanz ≤ 2; auf `hoehe` gegen tiefere Ziele Distanz ≤ 3
  - HQ als Ziel nur, wenn die Einheit auf einem mit dem gegnerischen HQ verbundenen Ort steht
  - Angriff von `hoehe` auf `ebene`: Schaden = atk + 1; von `tal` auf `ebene`: atk − 1 (mindestens 0)
  - Rückschlag nur, wenn der Verteidiger den Angreifer per Nahkampf erreicht (Distanz 1); Höhen-Modifikator aus Sicht des Verteidigers
  - `schild`: erster Schaden einer Einheit wird ignoriert, `shieldUsed` wird `true`
  - `wut`: +1 atk, solange `hp < maxHp`
  - Einheit mit hp ≤ 0 wird entfernt; Angreifer mit Kill steigt eine Stufe (+1/+1, max. Stufe 3)
  - **Review Focus 3:** Angreifer 2/2 gegen Verteidiger 2/2 im Nahkampf → beide entfernt, keine Stufe vergeben
  - HQ-Angriff: `hqDamage = atk` (inkl. Modifikatoren), kein Rückschlag
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implementieren.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit „feat(core): Kampf mit Höhen, Rückschlag, Leveln“.

---

### Task 5: Kartendaten und Match-Aufbau

**Files:**
- Create: `src/core/cards.ts`, `src/core/match.ts`
- Modify: `src/core/types.ts`
- Test: `tests/core/cards.test.ts`, `tests/core/match.test.ts`

**Interfaces:**
- Produces (types.ts):
  - `type Rarity = 'gewoehnlich' | 'selten' | 'episch' | 'legendaer'`; `type Faction = 'asen' | 'joetunn'`
  - `type Effect = { kind: 'damage'; amount: number } | { kind: 'heal'; amount: number } | { kind: 'buffAdjacent'; atk: number } | { kind: 'debuffAdjacent'; atk: number } | { kind: 'aoeAdjacentEnemies'; amount: number } | { kind: 'flood'; rounds: number } | { kind: 'collapseBridge' } | { kind: 'draw'; count: number }`
  - `interface CardDef { id: string; name: string; faction: Faction | 'neutral'; rarity: Rarity; cost: number; type: 'unit' | 'spell'; atk?: number; hp?: number; move?: number; range?: number; keywords?: Keyword[]; onPlay?: Effect; condition?: 'holdsRune' }`
  - `interface PlayerState { faction: Faction; deck: string[]; hand: string[]; mana: number; maxMana: number; hqHp: number; fatigue: number; round: number }`
  - `interface MatchState extends BoardState { seed: number; active: Side; phase: 'draft' | 'feld' | 'karte' | 'ende'; players: Record<Side, PlayerState>; draftOffer: DraftOffer | null; winner: Side | null; log: string[] }` (`DraftOffer` legt Task 8 fest; bis dahin `null`)
- Produces (cards.ts): `CARDS: Record<string, CardDef>`, `STARTDECK: Record<Faction, string[]>`, `draftPool(faction: Faction): string[]`
- Produces (match.ts): `createMatch(seed: number, factions: Record<Side, Faction>): MatchState`, `drawCard(state: MatchState, side: Side): MatchState`

**Kartenliste (Startwerte zum Tunen; Bewegung 2 / Reichweite 1, sofern nicht anders angegeben):**

| id | Name | Fraktion | Selt. | Kosten | Typ | Werte / Effekt |
|---|---|---|---|---|---|---|
| schildmaid | Schildmaid | asen | gew. | 1 | Einheit | 1/3 schild |
| bogenschuetze | Bogenschütze | asen | gew. | 2 | Einheit | 2/1 fernkampf (R2) |
| berserker | Berserker | asen | gew. | 3 | Einheit | 3/2 wut |
| einherjar | Einherjar | asen | gew. | 4 | Einheit | 3/5, Bew. 1 |
| skalde | Skalde | asen | selten | 2 | Einheit | 1/2, beim Ausspielen: benachbarte eigene +1 atk |
| walkuere | Walküre | asen | selten | 4 | Einheit | 3/3 sprung |
| odinsrabe | Odins Rabe | asen | selten | 1 | Einheit | 0/1 sprung, Bew. 3 |
| speerwurf | Speerwurf | asen | gew. | 1 | Zauber | 2 Schaden an gegnerischer Einheit |
| iduns_apfel | Iduns Apfel | asen | gew. | 2 | Zauber | eigene Einheit heilt 3 |
| thor | Thor | asen | legendär | 6 | Einheit | 6/6, beim Ausspielen: 2 Schaden an benachbarten Gegnern |
| frostling | Frostling | joetunn | gew. | 1 | Einheit | 1/2 |
| trollwaechter | Trollwächter | joetunn | gew. | 2 | Einheit | 2/4, Bew. 1 |
| nebelwolf | Nebelwolf | joetunn | gew. | 2 | Einheit | 2/2, Bew. 3 |
| steinwerfer | Steinwerfer | joetunn | gew. | 3 | Einheit | 2/2 fernkampf (R2) |
| reifriese | Reifriese | joetunn | gew. | 4 | Einheit | 4/5, Bew. 1 |
| moorhexe | Moorhexe | joetunn | selten | 3 | Einheit | 2/3 schwimmen, beim Ausspielen: benachbarte Gegner −1 atk |
| eisatem | Eisatem | joetunn | gew. | 2 | Zauber | 3 Schaden an gegnerischer Einheit |
| fenrir | Fenrir | joetunn | legendär | 6 | Einheit | 7/5 wut, Bedingung: hält eine Rune |
| joermungandr | Jörmungandr | joetunn | legendär | 6 | Einheit | 5/8 schwimmen, Bew. 1, beim Ausspielen: Flut 2 Runden |
| flut | Flut | neutral | selten | 4 | Zauber | Flut 2 Runden |
| brueckensturz | Brückensturz | neutral | gew. | 2 | Zauber | eine Brücke dauerhaft unpassierbar |
| seher | Seherin | neutral | episch | 3 | Zauber | 2 Karten ziehen |

Startdecks: Asen = schildmaid ×3, bogenschuetze ×3, berserker ×2, einherjar ×2, speerwurf ×2, skalde, iduns_apfel, walkuere. Jötunn = frostling ×3, trollwaechter ×3, nebelwolf ×2, steinwerfer ×2, reifriese ×2, eisatem ×2, moorhexe. Der Draft-Pool einer Fraktion enthält alle eigenen Karten (doppelt gewichtet), die Neutralen und die eigenen Legendären.

- [ ] **Step 1: Failing tests:**
  - jedes Startdeck hat 15 Karten, alle IDs existieren in `CARDS`
  - `createMatch(42, …)`: beide HQ 20, Hand 4, Deck 11, `active: 'A'`, `phase: 'feld'`, A hat `round: 1`, `maxMana: 1`, `mana: 1`
  - gleicher Seed → identische Hände; anderer Seed → (mit Seed 1 und 2) verschiedene
  - **Review Focus 2:** `drawCard` bei 7 Karten auf der Hand → Karte verfällt (Deck −1, Hand bleibt 7, Eintrag im Log); bei leerem Deck → `fatigue + 1`, HQ verliert `fatigue` Leben
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implementieren.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit „feat(core): Karten, Startdecks, Match-Aufbau“.

---

### Task 6: Zugablauf, Aktionen und Siegbedingung

**Files:**
- Create: `src/core/actions.ts`
- Test: `tests/core/actions.test.ts`

**Interfaces:**
- Consumes: `reachablePlaces`, `attackTargets`, `resolveAttack`, `drawCard`, `CARDS`
- Produces:
  - `type Action = { type: 'move'; uid: string; to: string } | { type: 'attack'; uid: string; target: AttackTarget } | { type: 'skipFeld' } | { type: 'play'; handIndex: number; place?: string; targetUid?: string } | { type: 'skipKarte' } | { type: 'draftPick'; choice: number; targetUid?: string }`
  - `legalActions(state: MatchState): Action[]`
  - `applyAction(state: MatchState, action: Action): MatchState` (wirft bei illegaler Aktion)
  - `deployPlaces(state: MatchState, side: Side, card: CardDef): string[]`

**Regeln:**
- Phase `feld`: `move` oder `attack` mit einer Einheit, deren `summonedOnTurn < state.turn`, oder `skipFeld` → Phase `karte`.
- Phase `karte`: `play` (Kosten ≤ Mana, Bedingung erfüllt) oder `skipKarte` → Zugende.
- Einheiten einsetzen: freie eigene Einstiege; ein freier Ausguck, wenn auf seiner `plateauRune` eine eigene Einheit steht; mit `sprung` jeder freie Ort außer HQ.
- Zugende: aktiver Spieler zieht, `turn + 1`, Seitenwechsel, beim neuen Spieler `round + 1`, `maxMana = min(6, round)`, `mana = maxMana`. Ist `round % 3 === 0`, ist die Phase `draft` (Task 8, bis dahin `feld`), sonst `feld`.
- Zauber-Ziele: `damage` und `debuff` auf gegnerische Einheiten, `heal` auf eigene, `collapseBridge` auf einen Brücken-Ort (als `place`).
- HQ ≤ 0 → `winner` gesetzt, `phase: 'ende'`, `legalActions` leer.

- [ ] **Step 1: Failing tests:**
  - in `feld` sind nur Feld-Aktionen und `skipFeld` legal; in `karte` nur `play` und `skipKarte`
  - frisch eingesetzte Einheit erscheint nicht in Feld-Aktionen desselben Zugs
  - Mana: Karte mit Kosten 2 bei `mana: 1` nicht legal; nach dem Ausspielen sinkt das Mana
  - nach `skipKarte`: B aktiv, A hat 1 Karte mehr, B `round: 1`, `mana: 1`; nächster A-Zug `maxMana: 2`; Kappung bei 6
  - Einstiege: Einheit nur auf freien eigenen Einstiegen; `sprung`-Karte auf beliebigem freien Nicht-HQ-Ort; `ausguck_A` nur, wenn eine eigene Einheit auf `rune_B` steht (für beide Spieler gleich); ohne Rune oder bei besetztem Ausguck nicht; die Furt ist nie ein Einstieg
  - Fenrir nicht spielbar ohne eigene Einheit auf einem Rune-Ort
  - Zauber `speerwurf` tötet eine 1/2-Einheit nicht, aber eine 1/1-Einheit
  - HQ-Angriff senkt `hqHp`; bei 0 `winner` und keine legalen Aktionen
  - **Review Focus 1:** alle drei Einstiege von A besetzt, Mana 0, keine bewegliche Einheit → `legalActions` enthält `skipFeld` bzw. `skipKarte`, und eine Folge von Skip-Aktionen führt zu B
  - Determinismus: dieselbe Aktionsfolge ab demselben Seed ergibt einen identischen Zustand (`toEqual`)
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implementieren; Effekte aus `onPlay` in einer Funktion `applyEffect(state, effect, ctx)`.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit „feat(core): Zugablauf, Aktionen, Siegbedingung“.

---

### Task 7: Einfacher KI-Gegner

Damit Alex ab Etappe 2 allein testen kann. Die KI arbeitet nur über `legalActions` / `applyAction` und wächst daher in späteren Tasks automatisch mit (Draft, Flut usw.).

**Files:**
- Create: `src/core/ai.ts`
- Test: `tests/core/ai.test.ts`

**Interfaces:**
- Consumes: `legalActions`, `applyAction`, `distance`
- Produces: `evaluate(state: MatchState, side: Side): number`, `chooseAction(state: MatchState): Action`

**Bewertung (Startwerte):** `3 × (eigenes HQ − gegnerisches HQ)` + Summe über eigene Einheiten (`atk + hp`) − dasselbe für den Gegner + `0,5 × (10 − Distanz der besten eigenen Einheit zum gegnerischen HQ)`; Sieg = +1000, Niederlage = −1000. `chooseAction` simuliert jede legale Aktion eine Ebene tief und nimmt die beste; bei Gleichstand die erste (deterministisch).

- [ ] **Step 1: Failing tests:**
  - wenn ein HQ-Angriff den Sieg bringt, wählt die KI ihn
  - kann die KI eine Einheit töten, ohne selbst zu sterben, zieht sie das einem Skip vor
  - mit spielbarer Einheit und freiem Einstieg spielt die KI eine Karte statt zu skippen
  - `chooseAction` liefert in jeder Phase eine legale Aktion; 200 KI-gegen-KI-Partien (Seeds 1–200) enden ohne Fehler mit einem Sieger oder nach höchstens 200 Halbzügen
  - Laufzeit: `chooseAction` < 50 ms im Schnitt bei vollem Brett
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implementieren.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit „feat(core): einfacher KI-Gegner“.

---

### Task 8: UI – allein gegen KI oder zu zweit

**Files:**
- Create: `src/ui/render-map.ts`, `src/ui/render-hud.ts`, `src/ui/controller.ts`
- Modify: `src/main.ts`, `src/ui/style.css`

**Interfaces:**
- Consumes: `createMatch`, `legalActions`, `applyAction`, `reachablePlaces`, `attackTargets`, `deployPlaces`, `chooseAction`, `CARDS`, `REFERENZ_V2`
- Produces:
  - `renderMap(svg: SVGSVGElement, state: MatchState, highlight: { places: string[]; targets: string[] }): void`
  - `renderHud(root: HTMLElement, state: MatchState, handlers: HudHandlers): void`
  - `startMatch(root: HTMLElement, opts: { seed: number; factions: Record<Side, Faction>; ai: Side | null }): void`

- [ ] **Step 1:** Karte als SVG (viewBox 0 0 680 720, skaliert auf die Bildschirmbreite): einfacher Hintergrund (blaues Band fürs Tal, braune Flächen für die Plateaus, grüne Grundfläche), Wege als Linien (Serpentinen gestrichelt), Orte als Kreise mit Namen, Runen und Furt markiert. Einheiten als Plättchen in Spielerfarbe mit `atk/hp` und Stufen-Punkten.
- [ ] **Step 2:** Interaktion: Tap auf eigene Einheit → erreichbare Orte und Ziele hervorheben → Tap auf Ziel führt `move`/`attack` aus. Tap auf eine Handkarte → gültige Einsatzorte bzw. Zauberziele hervorheben. Knöpfe „Feldzug überspringen“ / „Karte überspringen“ je nach Phase. Nur Aktionen aus `legalActions` sind klickbar.
- [ ] **Step 3:** HUD: HQ-Leben beider Seiten, Mana, Runde, aktiver Spieler, Handkarten (Name, Kosten, Werte, Effekt-Kurztext), letzte 3 Log-Zeilen. Hot-Seat: Zwischenbildschirm „Spieler B ist dran“ zum Verdecken der Hand.
- [ ] **Step 4:** Startbildschirm mit zwei Knöpfen „Gegen KI“ (Alex = Asen, KI = Jötunn) und „Zu zweit“. Im KI-Modus führt der Controller die KI-Aktionen automatisch mit je ca. 500 ms Pause aus und zeigt sie im Log; kein Zwischenbildschirm. Siegbildschirm mit „Neues Spiel“.
- [ ] **Step 5: Verifikation:** `npm test` grün, `npm run build` ohne Fehler. Lokal mit `npm run dev` je eine komplette Partie gegen die KI und zu zweit bis zum Sieg spielen; Handy-Hochformat im Browser-Emulator (390 px Breite) prüfen: Karte vollständig sichtbar, Tap-Ziele ≥ 44 px.
- [ ] **Step 6:** Commit, Push → Pages. Link an Alex → **Abnahme Etappe 2**.

---

### Task 9: Draft, Runen und Einheiten-Upgrade

**Files:**
- Create: `src/core/draft.ts`
- Modify: `src/core/types.ts`, `src/core/actions.ts`, `src/ui/render-hud.ts`
- Test: `tests/core/draft.test.ts`

**Interfaces:**
- Produces:
  - `interface DraftOffer { side: Side; cards: string[]; upgradeAvailable: boolean }`
  - `runesHeld(state: MatchState, side: Side): number`
  - `rarityWeights(runes: number): Record<Rarity, number>`
  - `createOffer(state: MatchState, side: Side): MatchState` (setzt `draftOffer`, aktualisiert `seed`)
  - In `applyAction`: `draftPick` mit `choice` 0–2 → Karte wird an zufälliger Position ins Deck gemischt; `choice: 3` mit `targetUid` → eigene Einheit +1 atk, +1 maxHp, +1 hp. Danach Phase `feld`.

- [ ] **Step 1: Failing tests:**
  - `rarityWeights(0)` = `{ gewoehnlich: 60, selten: 25, episch: 12, legendaer: 3 }`; `rarityWeights(2)` = `{ 40, 25, 22, 13 }`
  - Phase `draft` beginnt am Anfang jeder 3. eigenen Runde; legal sind nur `draftPick`-Aktionen
  - Angebot: 3 verschiedene IDs aus `draftPool(faction)`
  - gewählte Karte liegt danach im Deck (Deckgröße + 1)
  - **Review Focus 5:** keine eigenen Einheiten → `upgradeAvailable: false`, `choice: 3` nicht legal; ist eine gezogene Seltenheit im Pool erschöpft, wird die nächstniedrigere genommen
  - KI in Phase `draft`: `chooseAction` liefert ein legales `draftPick`; die 200-Partien-Prüfung aus Task 7 läuft mit Draft weiter fehlerfrei
  - `evaluate` bekommt den Zusatzterm `4 × gehaltene Runen`; Test: Bei sonst gleicher Lage bewertet die KI einen Zug auf eine Rune höher als einen Zug auf einen normalen Ort
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implementieren; UI: Draft-Dialog mit 3 Karten plus Knopf „Einheit stärken“ (danach Einheit auf der Karte antippen). Anzeige der gehaltenen Runen im HUD.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit „feat: Draft mit Runen-Gewichtung und Upgrade“.

---

### Task 10: Dynamische Elemente (Flut, Brückensturz)

**Files:**
- Modify: `src/core/actions.ts` (Effekte `flood`, `collapseBridge`), `src/ui/render-map.ts` (Flut- und Einsturz-Darstellung)
- Test: `tests/core/dynamic.test.ts`

**Interfaces:**
- Consumes: `isFlooded`, `BoardState.flood`, `BoardState.collapsed`
- Produces: Effekt `flood` setzt `flood = { untilTurn: state.turn + rounds * 2 }`; `collapseBridge` hängt den Ort an `collapsed` an (Einheit darauf wird auf den nächsten freien Nachbarort versetzt, bei keinem freien Nachbarn zerstört).

- [ ] **Step 1: Failing tests:**
  - nach `flut` (2 Runden) ist das Tal für die nächsten 4 Halbzüge geflutet und im 5. wieder frei (**Review Focus 4**)
  - Einheit auf `bach_A` während der Flut: keine `move`-Aktion, aber `attack` legal
  - Einheit mit `schwimmen` bewegt sich während der Flut im Tal
  - `brueckensturz` auf `bruecke_A` mit Einheit darauf: Einheit steht danach auf einem freien Nachbarort; die Brücke ist danach nicht mehr erreichbar
  - Jörmungandr-Ausspielen löst die Flut aus
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implementieren; geflutete Orte blau überlagert, eingestürzte Brücke durchgestrichen.
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit, Push. Link an Alex → **Abnahme Etappe 3**.

---

### Task 11: Stärkere KI, Menü, Handy-Feinschliff

**Files:**
- Create: `src/ui/menu.ts`
- Modify: `src/core/ai.ts`, `src/main.ts`, `src/ui/style.css`
- Test: `tests/core/ai.test.ts`

**Interfaces:**
- Consumes: `startMatch`, `chooseAction`, `evaluate`
- Produces: `showMenu(root: HTMLElement): void`; `chooseAction(state: MatchState, opts?: { depth: 1 | 2 }): Action` (Standard 1, „stark“ = 2: eigener Zug inklusive der besten Antwort des Gegners, über die nächste `feld` + `karte`-Phase des Gegners)

- [ ] **Step 1: Failing tests:**
  - Mit `depth: 2` vermeidet die KI einen Zug, nach dem der Gegner im nächsten Zug ihre Einheit kostenlos tötet, wenn es eine gleichwertige sichere Alternative gibt
  - Stark gegen Einfach: über die Seeds 1–50 gewinnt `depth: 2` mehr als die Hälfte der Partien
  - Laufzeit `depth: 2` < 300 ms im Schnitt
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implementieren. **Step 4:** Run → PASS.
- [ ] **Step 5:** Menü: Modus (gegen KI einfach / gegen KI stark / zu zweit), Fraktion je Spieler (Asen / Jötunn), Knopf „Spielen“; Seed aus `Date.now()`, Anzeige im Spiel (zum Nachstellen von Fehlern). Ersetzt den Startbildschirm aus Task 8.
- [ ] **Step 6:** Handy: Hand als horizontal scrollbare Leiste unten, Karte füllt die Breite, Knöpfe ≥ 44 px, kein Zoom per Doppeltap auf der Karte.
- [ ] **Step 7: Verifikation:** `npm test` grün, Build ohne Fehler; im Emulator mit 390 px und am Desktop je eine Partie gegen beide KI-Stufen bis zum Ende.
- [ ] **Step 8:** Commit, Push. Link an Alex mit Kurzliste „neu / bekannte Lücken“ → **Abnahme Etappe 4**.
