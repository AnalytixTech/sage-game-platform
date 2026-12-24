import { describe, expect, it } from 'vitest';
import { DEVICES, deviceOf, fitScale, outerOf, screenOf } from '../src/preview/devices';
import { isReady, readRequest, readyMessage, requestMessage } from '../src/preview/message';
import { sanitize } from '../src/themeExport';

describe('device preview sizes', () => {
  it('turns phones and tablets on their side, but not a browser', () => {
    expect(screenOf(deviceOf('phone'), true)).toEqual({ width: 844, height: 390 });
    expect(screenOf(deviceOf('tablet'), true)).toEqual({ width: 1180, height: 820 });
    expect(screenOf(deviceOf('web'), true)).toEqual({ width: 1280, height: 800 });
  });

  it('fits the whole device, frame included, in any space', () => {
    for (const device of DEVICES) {
      for (const sideways of [false, true]) {
        for (const space of [{ width: 300, height: 500 }, { width: 700, height: 640 }, { width: 1800, height: 300 }]) {
          const scale = fitScale(device, sideways, space);
          const outer = outerOf(device, sideways);
          expect(outer.width * scale).toBeLessThanOrEqual(space.width + 0.001);
          expect(outer.height * scale).toBeLessThanOrEqual(space.height + 0.001);
        }
      }
    }
  });

  it('never enlarges a device, and copes before the space is measured', () => {
    expect(fitScale(deviceOf('phone'), false, { width: 5000, height: 5000 })).toBe(1);
    expect(fitScale(deviceOf('phone'), false, { width: 0, height: 0 })).toBe(1);
  });
});

describe('device preview messages', () => {
  const request = { gameId: 'game_quiz_001', view: 'game' as const, theme: sanitize({}), run: 'a' };

  it('reads what the portal sends', () => {
    expect(readRequest(requestMessage(request))).toEqual(request);
    expect(isReady(readyMessage)).toBe(true);
  });

  it('ignores anything else', () => {
    for (const data of [null, undefined, 'hello', 4, {}, { type: 'sg-preview' }, { type: 'other', request }, { type: 'sg-preview', request: { ...request, gameId: 4 } }, { type: 'sg-preview', request: { ...request, theme: null } }]) {
      expect(readRequest(data)).toBeNull();
      expect(isReady(data)).toBe(false);
    }
  });

  it('shows the full flow unless only the game is asked for', () => {
    expect(readRequest({ type: 'sg-preview', request: { ...request, view: 'nonsense' } })?.view).toBe('flow');
  });
});
