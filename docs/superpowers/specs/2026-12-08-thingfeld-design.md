# Thingfeld – Design (Arbeitstitel; nordisches Karten-Duell)

Stand: 2026-12-08 · Status: Entwurf zur Freigabe

Legende: **[Alex]** = von Alex entschieden · **[Vorschlag]** = Claudes Setzung, von Alex nicht einzeln bestätigt, im Prototyp korrigierbar

---

## 1. Absicht und Warum

Ein rundenbasiertes 1-gegen-1-Taktik-Kartenspiel auf einem Spielbrett, Fantasy mit Anlehnung an die nordische Mythologie. **[Alex]**

Gefühl: entspannter, taktischer Zeitvertreib, kein Stress. Vibe von Pokémon / Yu-Gi-Oh / Magic, Kartenanmutung wie Hearthstone, Brett-Grundidee wie das Brettspiel *Toy Battle* (Einheiten auf ein Brett setzen, Effekt auslösen, gegnerisches Hauptquartier angreifen). Die Referenzen geben ein Gefühl vor, sie sind keine Vorlagen. Es wird frei konzipiert. **[Alex]**

Digital soll es mehr Tiefe bekommen, als ein Brettspiel hergibt. Roguelike-Gefühl entsteht *innerhalb* eines Matches: Jede Partie entwickelt sich anders. **[Alex]**

## 2. Ziele, Nicht-Ziele, Anti-Ziele

**Ziele**
- Partien von etwa 10–20 Minuten **[Vorschlag]**
- Taktische Tiefe aus Positionierung, Kartenwahl und Timing
- Kein Match gleicht dem anderen (Draft, Upgrades)
- Fair: Beide Spieler starten jedes Match bei null **[Alex]**

**Nicht-Ziele (für jetzt)**
- Kein MMO und keine dauerhafte Spielwelt **[Alex]**
- Keine dauerhafte Progression oder Sammlung über Matches hinweg **[Alex]**
- Kein Spieler-Leveln (Avatar, Held). Leveln läuft nur über Karten und Einheiten **[Alex]**
- Kein Online-Multiplayer im ersten Schritt **[Alex]**
- Keine finale Grafik im Prototyp: erst grau, Mechanik zuerst **[Vorschlag]**

**Anti-Ziele (wäre ein Fehlschlag, selbst wenn es technisch läuft)**
- Stress oder Zeitdruck wie bei Clash Royale **[Alex]**
- Das Match ist mit dem ersten Zug entschieden, oder umgekehrt passiert lange gar nichts
- Zufall entscheidet mehr als Taktik
- Kopie einer Referenz statt eigenständigem Spiel

## 3. Rahmenbedingungen

- **Spielmodi Phase 1:** lokal. Zwei Menschen am selben Gerät (Hot-Seat) **und** ein KI-Gegner, falls keine zweite Person da ist. **[Alex]**
- **Später:** Bei Erfolg wird auf Online-1v1 umgebaut. Die Architektur muss das vorbereiten, ohne dass es jetzt gebaut wird. **[Alex]**
- **Plattform:** Web-Spiel im Browser, TypeScript, gehostet über GitHub Pages, spielbar am PC und am Handy. **[Alex, Ansatz B]**
- **Arbeitsweise:** Alex ist bei GitHub Anfänger, also immer Schritt-für-Schritt-Anleitungen. Kleine, abnehmbare Etappen. Vor jedem Schritt sagen, was der Output ist und was noch aussteht. **[Alex]**
- Abgrenzung zu Alex' anderem nordischen Projekt *RuneBlót* (Würfel-Roguelike, Godot). Beide teilen das Setting, das Duell ist mechanisch eigenständig (Karten, Brett, PvP). **[Vorschlag]**

## 4. Ansätze (Technik)

| Ansatz | Stärken | Schwächen |
|---|---|---|
| A – Godot (wie RuneBlót) | bekannte Pipeline, starke 2D/3D-Optik später | Online braucht eigenen Godot-Server oder Nakama; Web-Export lädt auf dem Handy zäh |
| **B – Web (TypeScript im Browser)** | schnellste Iteration, sofort am Handy spielbar, derselbe Regel-Code läuft später auf dem Server (Spielleitung, die Züge prüft, gegen Schummeln) | 3D-Optik mühsamer; hochwertiges 2D/2,5D reicht für ein Brett-/Kartenspiel |
| C – Unity | Industriestandard für Kartenspiele | komplett neue Umgebung, kein Vorteil hier, verworfen |

**Gewählt: B.** **[Alex]** Begründung: Ein rundenbasiertes Kartenspiel braucht keine Engine-Power, sondern schnelle Testrunden, Spielbarkeit am Handy und einen sauberen Weg zum Online-Modus.

**Pflicht unabhängig vom Ansatz:** Die Spielregeln sind ein eigener, reiner Logik-Kern ohne Grafik und ohne Browser-Abhängigkeiten. Er ist **deterministisch**: gleicher Startwert für den Zufall plus gleiche Züge ergeben das gleiche Ergebnis. Grafik, KI, Tests und der spätere Server sprechen alle nur mit diesem Kern. **[Vorschlag]**

## 5. Spielprinzip

### 5.1 Brett: eine grafische Karte, kein Schachbrett
- Das Spielbrett ist eine **illustrierte Landkarte** im Geist von Toy Battle, nur deutlich komplexer. Kein Raster. **[Alex]**
- Struktur **[Vorschlag]**: Die Karte besteht aus **Orten** (Knoten: Lichtung, Brücke, Furt, Hügel, Schrein …), die durch **Wege** verbunden sind. Einheiten stehen auf Orten, pro Ort eine Einheit. „Benachbart“ heißt: durch einen Weg verbunden. Mehrere Orte bilden **Regionen**, z. B. Wald, Fjord oder Moor, die Boni geben können.
- **Symmetrisch** in Spielwert (Spiegel- oder Punktsymmetrie), aber grafisch frei gestaltet. Beide HQs liegen an gegenüberliegenden Enden. **[Alex: symmetrisch; Vorschlag: Symmetrie im Wegenetz, nicht zwingend im Bild]**
- Größe: Startwert 25–35 Orte **[Vorschlag]**. Die Distanz soll so groß sein, dass die ersten Züge meist Positionierung sind. **[Alex]**
- **3 Einstiegspunkte pro Seite** nahe dem eigenen HQ, damit es keinen Stau gibt. **[Alex: mehrere Einstiegspunkte; Vorschlag: Anzahl 3]**
- **Neutrale Einstiegspunkte sind die Ausgucke** auf den Plateaus. Einsetzen darf dort, wer die angrenzende Rune desselben Plateaus mit einer Einheit besetzt, solange der Ausguck frei ist. **[Alex]** Wer eine Rune hält, bekommt damit bessere Draft-Chancen *und* einen vorgeschobenen Einstieg auf der Höhe. Das ist eine starke Belohnung und kann einen Vorsprung schnell vergrößern; im Test beobachten. **[Vorschlag: Beobachtungspunkt]**
- **Dynamische Elemente** **[Alex: grundsätzlich gewollt]** sitzen an Orten und Wegen, z. B. eine Brücke, die einstürzen kann; eine Furt, die bei Flut unpassierbar wird; ein Weg, der sich durch eine Karte öffnen lässt; ein Ort mit Spezialeffekt wie die Spezialbasen bei Toy Battle. Konkrete Liste: siehe Abschnitt 7.
- **Höhenebenen** **[Alex: Idee und Charakter der Ebenen; Vorschlag: konkrete Regeln]**. Jeder Ort liegt auf einer von drei Ebenen:
  - **Tal:** kürzeste Wege zum HQ, aber riskant. Ein **Flut-Zauber** setzt alle Einheiten im Tal fest **[Alex]**. Sie können sich 1–2 Runden nicht bewegen, aber angreifen. Flut ist teuer, es gibt Gegenspiel (Schlüsselwort *Schwimmen* oder Gegenkarte). **[Vorschlag]**
  - **Ebene:** längere Wege, dafür keine großen Zauber, die das Vorankommen verhindern. Die verlässliche Hauptroute. **[Alex]**
  - **Höhe:** kein Weg zum HQ, aber taktisch gut zu besetzen **[Alex]**. Vorteile **[Vorschlag]**: Fernkämpfer haben +1 Reichweite auf tiefere Orte, Angriff von oben +1, Angriff von unten −1. Aufstieg nur über wenige Serpentinen-Wege, die einen Extraschritt kosten. Runen liegen bevorzugt auf Höhen.
  - **Luft:** vorerst gestrichen; je nach Spielentwicklung später als Fähigkeit *Fliegen* (Variante A) oder eigene Schicht (Variante B). **[Alex]**
- **Runen-Orte:** Wer eine Einheit darauf hat, „hält“ die Rune (siehe 5.5). **[Alex]**
- **Datengetrieben** **[Vorschlag]**: Jede Karte ist eine Datendatei (Orte, Wege, Regionen, Spezialeffekte, Positionen auf dem Bild) plus ein Hintergrundbild. So lassen sich neue Karten bauen, ohne die Regeln anzufassen.

**Regeln für den Kartenbau** **[Vorschlag, von Alex in Richtung bestätigt]**
- Punktsymmetrisch: Um 180° gedreht ist die Karte für beide Seiten identisch.
- Die Tal-Route ist die kürzeste, die Ebenen-Flanken sind mindestens 50 % länger.
- Höhen führen nie direkt zum HQ. Jedes Plateau trägt eine Rune. Die Serpentinen sind ungleich verteilt (Zugang vom Tal *oder* von der Flanke), damit verschiedene Angriffswinkel entstehen.
- Querverbindungen zwischen Tal, Ebene und Höhe sorgen für Entscheidungen statt reiner Korridore.

**Referenzkarte v2 (Startpunkt für den Prototyp)** – 27 Orte, Struktur für Seite A (Seite B ist punktgespiegelt):
- HQ A – Einstiege E1, E2, E3
- **Neutrale Einstiege:** Ausguck links (Voraussetzung: Rune auf dem linken Plateau besetzt) und Ausguck rechts (Voraussetzung: Rune auf dem rechten Plateau besetzt). Die Furt ist kein Einstieg.
- **Tal:** E1, E2 und E3 → Bach → Furt (Mitte, Nadelöhr) → Bach (B-Seite) → B-Einstiege. Einstieg bis gegnerischer Einstieg: 4 Schritte.
- **Flanke links (Ebene):** E1 → Hof → Brücke → Wald → Moor → Weide → E3 (B). 6 Schritte.
- **Flanke rechts (Ebene):** E3 → Weide → Moor → Wald → Brücke → Hof → E1 (B).
- **Hain** (Ebene, von Alex ergänzt): verbunden mit Hof, Bach (Tal) und Ausguck (Höhe, über eine Serpentine). **[Alex]**
- **Plateau links:** Ausguck – Rune. Serpentinen: Ausguck ↔ Brücke, Ausguck ↔ Hain, Rune ↔ Bach (B-Seite).
- **Plateau rechts:** Rune – Ausguck. Serpentinen: Rune ↔ Bach (A-Seite), Ausguck ↔ Brücke (rechte Flanke) und Ausguck ↔ Hain (B-Seite).
- Kandidaten für dynamische Elemente: Brücke (kann einstürzen), Moor (verlangsamt), Furt (Flut).

### 5.2 Zugablauf **[Alex]**
1. **Eine Aktion auf dem Feld:** eine Einheit bewegen *oder* mit einer Einheit angreifen.
2. **Eine Karte spielen:** Einheit an einem freien eigenen Einstiegspunkt einsetzen *oder* Zauber wirken.
3. **Eine Karte nachziehen** am Zugende, damit man während des gegnerischen Zugs planen kann.

Ergänzungen **[Vorschlag]**:
- Schritt 1 und 2 sind freiwillig, man darf verzichten.
- Frisch gesetzte Einheiten handeln erst im nächsten eigenen Zug. Das ergibt sich aus der Reihenfolge.
- Sind alle eigenen Einstiegspunkte besetzt, kann man keine Einheiten legen, nur Zauber. Gegnerische Einstiegspunkte zu blockieren ist damit eine legitime Taktik.
- Einzelne Karten brechen die Einstiegsregel (z. B. Walküren-Sprung oder Rabe als Späher: Einsatz an beliebiger Stelle). So bleibt ein schneller Angriff möglich. **[Alex: muss möglich sein; Vorschlag: so gelöst]**
- Falls sich eine Aktion pro Zug zäh anfühlt, wird im Prototyp ein Aktionsbudget von 2–3 Punkten getestet. **[Vorschlag, offener Test]**

### 5.3 Einheiten und Kampf
- Einheiten bleiben auf dem Brett, bewegen sich und kämpfen selbst (Taktik-Brett wie Schach oder Into the Breach, nicht stationär wie Toy Battle und nicht automatisch marschierend). **[Alex, Option B]**
- Werte **[Vorschlag]**: Angriff, Leben, Bewegung (Wegschritte pro Zug), Reichweite (1 = benachbarter Ort), Schlüsselwörter (z. B. *Schild*, *Fernkampf*, *Schwimmen*, *Wut*). *Fliegen* erst, wenn Luft wieder aufgenommen wird.
- Angriff **[Vorschlag]**: Der Angreifer macht Schaden in Höhe seines Angriffs. Ein Verteidiger im Nahkampf schlägt zurück, wie in Hearthstone. Bei 0 Leben stirbt die Einheit. Schaden bleibt bestehen und heilt nicht automatisch.
- Bewegung nur entlang der Wege. Durch besetzte Orte kommt man nicht hindurch. Blockierte oder überflutete Wege sind gesperrt. **[Vorschlag]**

### 5.4 Siegbedingung **[Alex]**
- Das HQ hat **Lebenspunkte** (Startwert 20 **[Vorschlag]**). Einheiten neben dem HQ und manche Zauber machen Schaden. Bei 0 hat der Gegner gewonnen.
- HQ-Angriff kostet die Feld-Aktion des Zugs: Eine angrenzende Einheit greift das HQ an wie eine Einheit, das HQ schlägt nicht zurück. Kein automatischer Schaden. **[Vorschlag, Claudes Setzung nach Prüfung]**
- Das HQ ist ein eigener Ort am Kartenende. Angreifen kann es nur, wer auf einem per Weg verbundenen Ort steht; das sind die drei eigenen Einstiegspunkte des Verteidigers. Wer sie besetzt, blockiert also zugleich den gegnerischen Nachschub. **[Vorschlag, Claudes Setzung nach Prüfung]**
- Fallback **[Vorschlag]**: Hat ein Spieler keine Karten mehr im Deck, nimmt sein HQ bei jedem Ziehversuch steigend Schaden (Ermüdung). So endet jedes Match.

### 5.5 Karten, Fraktionen, Draft **[Alex: A+B]**
- **Fraktion wählen** vor dem Match. Die Fraktion liefert das feste **Startdeck** und prägt die Draft-Angebote.
- Startumfang **[Vorschlag]**: 2 Fraktionen, z. B. Asen und Jötunn; Startdeck 15 Karten; Starthand 4; Handlimit 7.
- **Mana light** **[Alex, Option B]**: Jede Karte hat Manakosten. Man startet mit 1 Mana, das Maximum steigt jede eigene Runde um 1 bis höchstens 6 und füllt sich zu Zugbeginn voll auf. Nicht genutztes Mana verfällt. Die Regel „eine Karte pro Zug“ bleibt bestehen. Legendäre Karten kosten 5–6, manche haben zusätzlich eine Bedingung (z. B. eine Rune halten). Zum Vergleich verworfen: keine Kosten (wenig Rhythmus) und Opfer-System (zu komplex für die Zugbewertung).
- **Draft-Moment** alle 3 Runden **[Vorschlag]**: 1 aus 3 Karten wählen. Die gewählte Karte wird ins Deck gemischt, sie kommt nicht direkt auf die Hand. **[Vorschlag]**
- **Alternative im Draft-Moment:** statt einer neuen Karte eine Karte im Deck oder eine Einheit auf dem Brett aufwerten („breiter oder stärker“). **[Vorschlag, von Alex bestätigt]**
- **Seltenheiten:** gewöhnlich, selten, episch, legendär. Legendäre Karten sind Götter und große Mythen (Thor, Fenrir, Jörmungandr …): spielentscheidend, aber an Bedingungen oder Kosten geknüpft. **[Vorschlag, von Alex bestätigt]**
- **Runen** erhöhen, solange man sie hält, die Chance auf legendäre und höhere Seltenheiten im Draft. Kein direkter Sieg darüber. **[Alex]**
- Karten haben mehrere „Gesichter“: früh stark oder spät stark, Eröffner oder Finisher. Daraus entsteht der Spannungsbogen ohne feste Vorbereitungsphase. **[Vorschlag, von Alex mitgetragen]**

### 5.6 Leveln im Match
- **Einheiten** steigen durch Kills oder Überleben auf, bis Stufe 3, mit mehr Werten oder neuem Schlüsselwort. Genaue Regel: siehe Abschnitt 7. **[Vorschlag]**
- **Karten** werden über Draft-Upgrades aufgewertet (siehe 5.5).
- Kein Spieler-Leveln. **[Alex]**

### 5.7 Keine Vorbereitungsphase **[Alex]**
Es gibt keine eigene Aufstellphase. Der ruhige Einstieg kommt aus der Brettdistanz und der Einstiegsregel, ein aggressiver Start bleibt über passende Karten möglich.

## 6. Prototyp-Umfang (erste Etappe) **[Vorschlag]**

Ziel: Herausfinden, ob das Kern-Spielprinzip Spaß macht.
- 1 Karte als Orte-und-Wege-Netz mit einfach gezeichnetem Kartenhintergrund (Wald, Wasser, Berge erkennbar, aber noch keine finale Illustration). Einheiten als Spielsteine oder Plättchen.
- 2 Fraktionen mit je etwa 12–15 verschiedenen Karten, kleiner Draft-Pool
- Hot-Seat und einfacher KI-Gegner (bewertet mögliche Züge und nimmt den besten nach einfacher Heuristik)
- Spielbar per GitHub-Pages-Link am PC und am Handy, Hochformat am Handy zuerst
- Automatische Tests für den Regel-Kern

Spätere Etappen (Reihenfolge noch offen): mehr dynamische Felder und Karten, Look und Animation, mehrere Bretter, Online-Modus.

## 7. Dem Builder überlassen (innerhalb dieser Leitplanken)

- Konkrete Kartenliste, Werte und Balancing der ersten zwei Fraktionen (nordisch, verständlich, „mehrere Gesichter“)
- Konkretes Wegenetz der ersten Karte und Liste der dynamischen Elemente (3–4 Typen reichen), solange die Leitplanken aus 5.1 gelten
- Genaue Level-Regel für Einheiten
- Technische Details: Bundler, Rendering-Bibliothek (Canvas oder DOM), Teststack, Projektstruktur
- KI-Stärke und -Methode, solange sie schnell und ausreichend fordernd ist
- UI-Layout im Graybox-Stil

## 8. Nachträge nach Test Etappe 2 (2026-12-08)
- **Fähigkeiten (A+B)** **[Alex]**: Jede Einheit hat eine Grundfähigkeit, auf Stufe 3 schaltet sie eine Meisterschaft frei. Werte und Texte stehen in `src/core/cards.ts` (Entwurf von Claude, von Alex freigegeben).
- **Einheitenlimit** **[Alex]**: höchstens 5 eigene Einheiten gleichzeitig auf dem Feld, damit niemand nur bunkert.
- **Darstellung** **[Alex]**: Blau spielt von unten nach oben, Rot/KI oben.
- **Langhaus-Angriffe ohne Höhenmodifikator** **[Vorschlag]** – nötig, damit Belagerung (Steinwerfer aus dem Tal) wirkt.

## 9. Nachträge nach Etappe 3 (2026-12-08)
- **Zug-System „3 Aktionen“** **[Alex, nach Simulation von 6 Varianten]**: pro Zug 3 Aktionen frei kombinierbar (Einheit ziehen, angreifen, Karte spielen, Karte ziehen); jede Einheit handelt einmal pro Zug; kein Gratis-Ziehen am Zugende; Mana gilt weiter für Karten. Ersetzt 5.2.
- **Runen-Druck** **[Alex: Variante A]**: jede gehaltene Rune macht 10 Schaden am gegnerischen Langhaus – am Ende des Zugs des Halters **[Vorschlag nach Sim, wegen Seiten-Fairness]**.
- **Banner** **[Alex]**: eigene Kartenart, 2 Plätze neben dem Langhaus, dauerhafte Wirkung; 9 Banner (siehe `cards.ts`), je 1 im Startdeck, Rest im Draft.
- **Ermüdung** **[Vorschlag nach Sim]**: gleichzeitig am Rundenende für alle mit leerem Deck; fallen beide Langhäuser, gewinnt das höhere, sonst Unentschieden. Ersetzt 5.4-Fallback.
- **Menü**: Gegen KI (einfach/stark) oder zu zweit, Fraktion je Seite wählbar.
- **Bewegung frei** **[Alex]**: Ziehen ist eine Aktion und beliebig oft möglich (auch dieselbe Einheit); Angriff höchstens 1× pro Einheit und Zug, danach ist sie fertig. Mehrfach-Angriffe bewusst nicht erlaubt (Alpha-Strike-Gefahr).
- **Ragnarök** **[Vorschlag nach Code-Review]**: ab Runde 12 verlieren beide Langhäuser am Rundenende 10, 20, 30 … – garantiert ein Ende.

## 10. Nachtrag Etappe 5 (Aufräumen & Balance)

- **Sprung** **[Alex]**: Sprung-Einheiten (Walküre, Odins Rabe) dürfen nicht direkt auf Runen und nicht ins geflutete Tal eingesetzt werden.
- **Banner**: Ein Banner liegt höchstens einmal pro Seite (auch nicht als Ersatz für sich selbst).
- **Walhall**: Rückkehr nur, wenn das Einheitenlimit (5) frei ist; gilt auch bei Tod durch Sumpfgift.
- **Brückensturz**: Die Einheit auf der Brücke weicht nicht ins geflutete Tal aus.
- **Eingestürzte Brücke & Fernkampf** **[Entscheidung]**: Die Lücke blockiert Bewegung, aber nicht Fernkampf – Reichweite wird weiter über die Kartenverbindung gemessen („über die Schlucht schießen“).
- **KI**: Gleichstände werden seitenneutral entschieden; Zug beendende Aktionen werden vor der Übergabe bewertet. Rot-Vorteil im KI-Spiegel von 60–68 % auf ~53 % gesenkt.
- **Fraktionsbalance** **[nach Sim, 600 Spiele]**: Nach KI-Fix lagen die Jötunn vorn (58 %). Asen gebufft: Bogenschütze 20/30 (vorher 20/20), Berserker 30/60 (vorher 30/40) → Asen ~48 %. Anti-Bunker-Werkzeug der Jötunn bleibt der Steinwerfer (Belagerung aus 2 Feldern); kein zusätzlicher Buff nötig.
- **Beobachtung**: Fast alle KI-Spiele enden erst durch Ragnarök (Ø 25 Züge) – die Seiten bunkern. Kandidat für Etappe 6 (Karten mit Durchbruch/Combos).

## 11. Nachtrag Etappe 6 (Kombos & neue Karten) **[Alex freigegeben]**

- **Bausteine**: Sippe (Krieger, Bestie, Riese, Gott, Untoter), Kampfschrei (auch mit Ziel: erst Feld, dann Ziel antippen), Vermächtnis, Rache, Wächter (wer neben einem feindlichen Wächter steht, darf nur Wächter angreifen), Ansturm (sofort ziehen/angreifen).
- **25 neue Karten**: Asen 8 (Hirdmann, Ulfhednar, Schlachtruf, Jarl, Gungnir, Heimdall, Tyr, Freya), Jötunn 9 + Token (Draugr, Angrboda + Wolfswelpe, Frostnacht, Garm, Hrungnir, Sköll & Hati, Skadi, Hel, Surtr), Neutral 7 (Plünderer, Ratatoskr, Völva, Zwergenschmied, Nornen, Sleipnir, Loki).
- **Abweichungen vom Vorschlag [Entscheidung]**: Hirdmann stärkt *einen* benachbarten Krieger (Ziel wählen). Loki tauscht *seinen eigenen* Platz mit einer beliebigen Einheit (statt zwei fremde zu tauschen – sonst drei Klicks). Nornen: die teuerste der obersten 3 Karten kommt automatisch auf die Hand (keine Auswahl-Maske nötig).
- **Meisterschaft**: Neue Einheiten haben vorerst keine Stufe-3-Meisterschaft (Stufe bringt weiter +10/+10). Offen für später.
- **Startdecks**: Asen: 1 Schildmaid → Hirdmann. Jötunn: 1 Frostling → Draugr, 2 Trollwächter → Angrboda + Nebelwolf, 1 Eisatem → Garm.
- **Balance [Sim, 1200 Spiele]**: Asen : Jötunn ≈ 51 : 49. Vor Ragnarök entschieden: vorher ~0 %, jetzt 15–44 %. Jötunn-Spiegel bleibt zäh (fast immer Ragnarök).
- **Seed per URL**: `?seed=123` startet ein bestimmtes Spiel (zum Nachstellen von Fehlern).

## 12. Nachtrag Nacht 08./09.12. (Balancing, Völker, Menü, Karte 2, Tutorial)

- **Diagnose [Sim]**: KI-Partien liefen fast immer bis Ragnarök; Einheiten blieben vor dem eigenen Langhaus stehen (Ø 5,8 Tote/Spiel, Langhaus-Angriffe ≈ 0). Startspieler gewann ~65 %.
- **Regeländerungen [Entscheidung]**: Langhaus angreifbar aus bis zu 2 Feldern, nimmt doppelten Schaden; Belagerung (Steinwerfer, Ballista, Belagerungsturm, Surtr) aus 3 Feldern. Wer beginnt, hat im ersten Zug 1 Aktion weniger (der Zweite weiter +1 Mana). KI drängt stärker nach vorn und bewertet Runen höher.
- **Heldenkraft (nach Hearthstone)**: je Volk, 1× pro Zug, kostet Mana, keine Aktion. Asen Walkürenkuss (2: +10/+10), Jötunn Felswurf (2: 20 Schaden), Vanen Seiðr (2: heilt 30 / Langhaus 20), Zwerge Schmiedehammer (3: Schild).
- **Neue Völker**: Vanen (Natur, Heilung, Meer; 12 Karten) und Zwerge (Wächter, Schilde, Runenschmiede, Belagerung; 11 Karten), je mit Startdeck.
- **Karte 2 „Rabenklippen“**: Runen auf Klippen an der eigenen Flanke, Zugang für den Gegner durch seinen Wald; zwei Brücken treffen sich an der Furt.
- **Startmenü neu** (Volk-Karten mit Heldenkraft, Gegner-Modus, Karte) und **Tutorial** (8 Schritte, Asen gegen leichte KI).
- **Sim-Stand (starke KI)**: Startspieler ≈ 55 %, ~45 % der Partien vor Ragnarök entschieden. Völker siehe Abschlussbericht.
