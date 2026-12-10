/** Stellschrauben fürs Balancing (Simulationen können sie per Umgebungsvariable überschreiben). */
export const TUNE = {
  /** Runen treffen am Anfang des eigenen Zugs (Rune muss den gegnerischen Zug überstehen) statt am Ende. */
  runeAtStart: false,
  /** Langhaus angreifbar aus Entfernung ≤ hqReach (1 = nur von den Einstiegen). */
  hqReach: 2,
  /** Schadensfaktor bei Angriffen aufs Langhaus. */
  hqMult: 1,
  /** Heldenkräfte aktiv. */
  heroPowers: true,
  /** Wer beginnt, hat im ersten Zug eine Aktion weniger. */
  firstApMalus: true,
  /** KI: Zug Richtung feindliches Langhaus je Feld. */
  aggression: 3,
  /** KI: Wert einer gehaltenen Rune. */
  runeWeight: 10,
  /** KI (Tiefe 2): Gewicht der gegnerischen Bedrohung. */
  threatWeight: 0.6,
};
