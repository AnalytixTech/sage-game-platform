import { it } from 'vitest';
import { chooseWordGridMove, wordGridRules as rules, WordGridState } from '@sagegames/game-word-grid';
import { preloadDictionary } from '@sagegames/game-word-rush';
it('sim', () => {
  preloadDictionary();
  for (const [a, b] of [['easy','hard'],['medium','hard'],['hard','hard']] as const) {
    for (let g = 0; g < 3; g++) {
      let s: WordGridState = rules.init(`sim${g}`, rules.parseConfig({ level: b }));
      let maxMs = 0;
      for (let k = 0; k < 60 && !s.over; k++) {
        const t0 = performance.now();
        const act = chooseWordGridMove(s, 0, a);
        const t1 = performance.now();
        const before = s;
        s = rules.reduce(s, act, 0);
        const t2 = performance.now();
        if (s === before) { console.log('illegal', JSON.stringify(act)); break; }
        maxMs = Math.max(maxMs, t2 - t1 - 0);
      }
      console.log(a, 'vs', b, g, s.scores, s.outcome, s.endReason, 'maxcpu', maxMs.toFixed(0), 'turns', s.moves);
    }
  }
});
