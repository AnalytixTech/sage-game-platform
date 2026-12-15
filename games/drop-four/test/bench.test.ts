import { it } from 'vitest';
import { dropFourRules as rules, DropFourState, chooseDropFourMove, DropFourCell } from '@sagegames/game-drop-four';
it('bench', () => {
  for (const pop of [false, true])
  for (const [you, cpu] of [['easy','hard'],['medium','hard'],['hard','easy'],['hard','medium'],['hard','hard']] as const) {
    let wins = 0, losses = 0, max = 0;
    for (let g = 0; g < 6; g++) {
      let s: DropFourState = rules.init(`b${g}`, rules.parseConfig({ level: cpu, popOut: pop }));
      while (!s.over) {
        const t0 = performance.now();
        const m = chooseDropFourMove(s.board.map(c=>-c) as DropFourCell[], you, `y${g}`, s.plies, pop);
        s = rules.reduce(s, { type: 'MOVE', payload: m }, 0);
        max = Math.max(max, performance.now() - t0);
      }
      if (s.outcome === 'win') wins++; if (s.outcome==='loss') losses++;
    }
    console.log('pop', pop, you, 'vs cpu', cpu, 'you won', wins, 'lost', losses, 'max ms (both)', max.toFixed(1));
  }
});
