import { it } from 'vitest';
import { chooseHeartsCard, chooseHeartsPass, heartsRules, HeartsState, HeartsLevel } from '@sagegames/game-hearts';
function act(s: HeartsState, lvl: HeartsLevel) {
  if (s.phase === 'pass') return heartsRules.reduce(s, { type: 'PASS', payload: { cards: chooseHeartsPass(s, 0, lvl) } }, 0);
  return heartsRules.reduce(s, { type: 'PLAY', payload: { card: chooseHeartsCard(s, 0, lvl) } }, 0);
}
it('sim', () => {
  for (const [me, cpu] of [['easy','hard'],['hard','easy'],['medium','medium'],['hard','hard'],['easy','easy']] as const) {
    let mine = 0, theirs = 0, wins = 0, max = 0, hands = 0;
    for (let g = 0; g < 30; g++) {
      let s = heartsRules.init(`g${g}`, heartsRules.parseConfig({ level: cpu }));
      let n = 0;
      while (!s.over && n < 1000) { const t = performance.now(); const nx = act(s, me); max = Math.max(max, performance.now() - t); if (nx === s) throw new Error('stuck'); s = nx; n++; }
      mine += s.scores[0]; theirs += (s.scores[1]+s.scores[2]+s.scores[3])/3; hands += s.handNo + 1;
      if (s.outcome === 'win') wins++;
    }
    console.log(me, 'vs', cpu, 'me', (mine/30).toFixed(1), 'them', (theirs/30).toFixed(1), 'wins', wins, 'hands', hands/30, 'max', max.toFixed(1));
  }
});
