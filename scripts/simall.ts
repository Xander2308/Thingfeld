import { applyTrusted } from '../src/core/actions';
import { chooseAction } from '../src/core/ai';
import { createMatch } from '../src/core/match';
import type { Faction, Rules } from '../src/core/types';
import { TUNE } from '../src/core/tuning';
import { HERO_POWERS } from '../src/core/heroes';
import { CARDS } from '../src/core/cards';
for (const kv of (process.env.TUNE ?? '').split(',').filter(Boolean)) { const [k, v] = kv.split('='); (TUNE as Record<string, unknown>)[k] = v === 'true' ? true : v === 'false' ? false : Number(v); }
for (const kv of (process.env.HERO ?? '').split(',').filter(Boolean)) { const [k, v] = kv.split('='); const path = k.split('.'); let o: any = HERO_POWERS; for (const q of path.slice(0, -1)) o = o[q]; o[path[path.length - 1]] = isNaN(Number(v)) ? v : Number(v); }
for (const kv of (process.env.BUFF ?? '').split(',').filter(Boolean)) { const [k, v] = kv.split('='); const [id, f] = k.split('.'); (CARDS[id] as unknown as Record<string, number>)[f] = Number(v); }
const RULES: Rules = { mode: 'ap', ap: 3, endDraw: false, multiMove: true };
const N = Number(process.argv[2] ?? 10);
const D = Number(process.env.D ?? 1) as 1 | 2;
const F: Faction[] = (process.env.F?.split(',') as Faction[]) ?? ['asen', 'joetunn', 'vanen', 'zwerge'];
const win: Record<string, number> = {}, games: Record<string, number> = {};
const pair: Record<string, number> = {};
let firstWins = 0, decided = 0, turns = 0, total = 0;
for (const fa of F) for (const fb of F) {
  if (fa === fb) continue;
  for (let i = 0; i < N; i++) {
    const seed = 5000 + i * 7 + F.indexOf(fa) * 101 + F.indexOf(fb) * 13;
    const first = i % 2 ? 'A' : 'B';
    let s = createMatch(seed, { A: fa, B: fb }, RULES, first);
    let g = 0;
    while (!s.winner && g++ < 3000) s = applyTrusted(s, chooseAction(s, { depth: D }));
    total++; turns += s.turn;
    games[fa] = (games[fa] ?? 0) + 1; games[fb] = (games[fb] ?? 0) + 1;
    if (s.winner === 'A' || s.winner === 'B') {
      const wf = s.winner === 'A' ? fa : fb;
      win[wf] = (win[wf] ?? 0) + 1; decided++;
      if (s.winner === first) firstWins++;
      const k = [fa, fb].sort().join('-');
      pair[k + ':' + wf] = (pair[k + ':' + wf] ?? 0) + 1;
    }
  }
}
console.log(`D=${D} N=${N}`, F.map((f) => `${f} ${Math.round((100 * (win[f] ?? 0)) / games[f])}%`).join(' | '), `| first ${Math.round((100 * firstWins) / decided)}% | Ø Züge ${(turns / total).toFixed(1)}`);
console.log(Object.entries(pair).sort().map(([k, v]) => `${k}=${v}`).join('  '));
