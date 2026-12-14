import { describe, expect, it } from 'vitest';
import { allGames, gameArt } from '@sagegames/react';
import { GAME_META, GAME_ORDER, gameName, sortGameIds } from '../src/games';
import { passwordRules } from '../src/ui/password';

describe('game metadata', () => {
  it('covers every game the SDK ships, in the order the portal lists them', () => {
    const ids = allGames.map((g) => g.rules.gameId);
    expect([...ids].sort()).toEqual(Object.keys(GAME_META).sort());
    expect([...GAME_ORDER].sort()).toEqual([...ids].sort());
  });

  it('draws each game the same way in the portal and in the SDK', () => {
    for (const [id, meta] of Object.entries(GAME_META)) expect(gameArt(id), id).toBe(meta.art);
  });

  it('keeps the drawings to fixed shapes, with nothing that runs', () => {
    for (const meta of Object.values(GAME_META)) expect(meta.art).not.toMatch(/<script|on[a-z]+=|href|url\(/i);
  });

  it('names unknown games by their fallback or id, and sorts them after known ones', () => {
    expect(gameName('game_ayo_001')).toBe('Ayo Olopon');
    expect(gameName('game_custom_001', 'Custom')).toBe('Custom');
    expect(gameName('game_custom_001')).toBe('game_custom_001');
    expect(sortGameIds(['game_custom_001', 'game_ayo_001', 'game_quiz_001'])).toEqual(['game_quiz_001', 'game_ayo_001', 'game_custom_001']);
  });
});

describe('password rules', () => {
  it('ticks each rule the server checks as the password meets it', () => {
    const met = (pw: string) => passwordRules(pw).filter((r) => r.met).length;
    expect(passwordRules('').every((r) => !r.met)).toBe(true);
    expect(met('Abcdefghi1')).toBe(passwordRules('').length);
    expect(met('abcdefghij')).toBe(met('Abcdefghij') - 1);
  });
});
