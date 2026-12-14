import { describe, expect, it } from 'vitest';
import { combineFeedback, gameSoundFor, soundPackFeedback, webSoundFeedback } from '@sagegames/react-headless';

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('board sounds', () => {
  it('picks the biggest moment in a batch', () => {
    expect(gameSoundFor([{ kind: 'piecesCaptured', pieces: 1 }, { kind: 'crowned' }])).toBe('crown');
    expect(gameSoundFor([{ kind: 'seedsCaptured', seeds: 3 }])).toBe('capture');
    expect(gameSoundFor([{ kind: 'cardsPicked', cards: 2 }])).toBe('deal');
    expect(gameSoundFor([{ kind: 'complete' }])).toBeNull();
  });

  it('plays sound files, making each player once and rewinding it', async () => {
    const made: string[] = [];
    const played: string[] = [];
    const feedback = combineFeedback(
      soundPackFeedback({
        sounds: { sow: 'sow.wav', capture: 'capture.wav' },
        createPlayer: (src: string) => {
          made.push(src);
          return { play: () => played.push(src), seekTo: () => undefined };
        },
      })
    );
    feedback.gameSound?.('sow');
    feedback.gameSound?.('sow');
    feedback.gameSound?.('crown'); // no file: silent
    feedback.sound?.('tap'); // no file: silent
    await flush();
    await flush();
    expect(made).toEqual(['sow.wav']);
    expect(played).toEqual(['sow.wav', 'sow.wav']);
  });

  it('stays quiet when muted or when a player fails', async () => {
    let on = false;
    const played: string[] = [];
    const muted = soundPackFeedback({ sounds: { move: 'm' }, createPlayer: () => ({ play: () => played.push('m') }), enabled: () => on });
    muted.gameSound?.('move');
    await flush();
    expect(played).toEqual([]);
    on = true;
    muted.gameSound?.('move');
    await flush();
    await flush();
    expect(played).toEqual(['m']);
    const broken = soundPackFeedback({ sounds: { move: 'm' }, createPlayer: () => Promise.reject(new Error('no audio')) });
    expect(() => broken.gameSound?.('move')).not.toThrow();
  });

  it('keeps browser board sounds off unless asked for', () => {
    const calls: string[] = [];
    (globalThis as Record<string, unknown>).AudioContext = class {
      currentTime = 0;
      state = 'running';
      destination = {};
      resume() {
        return Promise.resolve();
      }
      createOscillator() {
        calls.push('osc');
        return { type: '', frequency: { value: 0 }, connect() {}, start() {}, stop() {} };
      }
      createGain() {
        return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} };
      }
    };
    try {
      webSoundFeedback().gameSound?.('sow');
      expect(calls).toHaveLength(0);
      webSoundFeedback({ boardSounds: true }).gameSound?.('sow');
      expect(calls).toHaveLength(3);
    } finally {
      delete (globalThis as Record<string, unknown>).AudioContext;
    }
  });
});
