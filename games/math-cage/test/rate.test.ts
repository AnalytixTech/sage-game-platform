import { it } from 'vitest';
import { createRng } from '@sagegames/engine';
import { generateMathCage } from '../src/puzzle';
it('rate', () => {
  for (const n of [4, 5, 6]) for (const anyOp of [false, true]) {
    const t0 = performance.now(); let worst = 0;
    for (let i = 0; i < 30; i++) { const t = performance.now(); generateMathCage(n, createRng('x' + i), anyOp); worst = Math.max(worst, performance.now() - t); }
    console.log(n, anyOp, ((performance.now() - t0) / 30).toFixed(1), 'avg ms, worst', worst.toFixed(1));
  }
});
