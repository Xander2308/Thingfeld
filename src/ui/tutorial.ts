import type { Action } from '../core/actions';
import type { MatchState, Side } from '../core/types';

/** Ein Tutorial-Schritt: Text plus Bedingung, wann er erledigt ist (ohne Bedingung: „Weiter“-Knopf). */
interface Step {
  title: string;
  text: string;
  /** Erledigt durch eine Aktion des Menschen. */
  done?: (a: Action, s: MatchState, me: Side) => boolean;
  /** Erst zeigen, wenn diese Bedingung gilt (z. B. eigener Zug). */
  when?: (s: MatchState, me: Side) => boolean;
}

const myTurn = (s: MatchState, me: Side) => s.active === me && s.phase === 'aktion' && !s.winner;

const STEPS: Step[] = [
  { title: 'Willkommen auf dem Thingfeld!', text: 'Ziel: Bring das <b>feindliche Langhaus</b> (oben, 200 Leben) zu Fall. Jeder Zug hat <b>3 Aktionen</b> – du siehst sie rechts unten als Rauten.' },
  { title: 'Krieger rufen', text: 'Zieh eine <b>Einheitenkarte</b> aus deiner Hand auf ein leuchtendes Feld vor deinem Langhaus. Karten kosten <b>Mana</b> (blaue Zahl) und eine Aktion.', when: myTurn, done: (a) => a.type === 'play' },
  { title: 'Heldenkraft', text: 'Die <b>goldene Münze</b> links ist deine Heldenkraft: 1× pro Zug, kostet Mana, aber <b>keine Aktion</b>. Probier sie aus – oder klick auf „Weiter“.', when: myTurn, done: (a) => a.type === 'hero' },
  { title: 'Zug beenden', text: 'Frisch gerufene Einheiten handeln erst im nächsten Zug. Beende jetzt deinen Zug – oder nutze vorher noch Aktionen.', when: myTurn, done: (a) => a.type === 'endTurn' },
  { title: 'Vorrücken', text: 'Tippe eine deiner Einheiten an: <span class="y">gelbe Ringe</span> = ziehen, <span class="r">rote Ringe</span> = angreifen. Rücke in Richtung <b>Furt</b> (Mitte) vor.', when: (s, me) => myTurn(s, me) && s.units.some((u) => u.side === me && u.summonedOnTurn < s.turn), done: (a) => a.type === 'move' || a.type === 'attack' },
  { title: 'Runensteine', text: 'Die zwei <b>Runensteine</b> auf den Höhen: Steht dort deine Einheit, nimmt das feindliche Langhaus am Ende jedes deiner Züge <b>10 Schaden</b>.', when: myTurn },
  { title: 'Angriff aufs Langhaus', text: 'Aus <b>bis zu 2 Feldern</b> Entfernung kannst du das Langhaus angreifen – es nimmt <b>doppelten Schaden</b>. Ab Runde 12 kommt <b>Ragnarök</b>: beide Langhäuser verlieren jede Runde mehr Leben.', when: myTurn },
  { title: 'Alle 3 Runden: Draft', text: 'Regelmäßig darfst du eine neue Karte wählen oder eine Einheit stärken. Mehr steht unter <b>?</b> oben. Viel Glück, Krieger!', when: myTurn },
];

export class Tutorial {
  private i = 0;
  private el: HTMLDivElement;
  private shown = -1;

  private me: () => Side;

  constructor(parent: HTMLElement, me: () => Side) {
    this.me = me;
    this.el = document.createElement('div');
    this.el.className = 'tutbox';
    this.el.hidden = true;
    parent.append(this.el);
    this.el.addEventListener('click', (ev) => {
      const t = ev.target as HTMLElement;
      if (t.closest('[data-tut-next]')) { this.i++; this.shown = -1; this.onChange(); }
      if (t.closest('[data-tut-skip]')) { this.i = STEPS.length; this.onChange(); }
    });
  }

  /** Wird vom Controller gesetzt, um neu zu zeichnen. */
  onChange: () => void = () => {};

  action(a: Action, s: MatchState): void {
    const step = STEPS[this.i];
    if (step?.done && step.done(a, s, this.me())) { this.i++; this.shown = -1; }
  }

  update(s: MatchState, busy: boolean): void {
    const step = STEPS[this.i];
    const visible = !!step && !busy && !s.winner && (!step.when || step.when(s, this.me()));
    this.el.hidden = !visible;
    if (!visible || this.shown === this.i) return;
    this.shown = this.i;
    const last = this.i === STEPS.length - 1;
    this.el.innerHTML = `<div class="tstep">Tutorial ${this.i + 1}/${STEPS.length}</div><h3>${step.title}</h3><p>${step.text}</p>
      <div class="tbtns">${step.done ? '' : ''}<button class="tnext" data-tut-next>${last ? 'Los geht’s!' : 'Weiter'}</button>${last ? '' : '<button class="tskip" data-tut-skip>Überspringen</button>'}</div>`;
    this.el.classList.remove('pop');
    void this.el.offsetWidth;
    this.el.classList.add('pop');
  }
}
