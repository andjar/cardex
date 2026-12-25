import { describe, expect, it } from 'vitest';
import { generateDemoDataset } from '../presets';
import {
  computeHeadToHead,
  computeLeaderboard,
  computeMilestones,
  computeRoundBreakdown,
  extractNotableNotes,
  filterMatches,
} from '../stats';

describe('Cardex Statistics & Milestones Engine', () => {
  const demo = generateDemoDataset();

  it('filters matches by deck size (52 vs 60) and player count', () => {
    const only60 = filterMatches(demo.matches, {
      gameId: 'all',
      deckSize: 60,
      playerCount: 'all',
      period: 'all',
    });
    expect(only60.length).toBe(3);
    expect(only60.every((m) => m.deckSize === 60)).toBe(true);

    const only52 = filterMatches(demo.matches, {
      gameId: 'all',
      deckSize: 52,
      playerCount: 'all',
      period: 'all',
    });
    expect(only52.length).toBe(1);

    const fivePlayers = filterMatches(demo.matches, {
      gameId: 'all',
      deckSize: 'all',
      playerCount: 5,
      period: 'all',
    });
    expect(fivePlayers.length).toBe(2);
  });

  it('computes leaderboard, head-to-head matrix, R7 frequency, milestones, and notes', () => {
    const lb = computeLeaderboard(demo.matches, demo.players);
    expect(lb.length).toBe(5);
    expect(lb.reduce((sum, r) => sum + r.wins, 0)).toBeGreaterThanOrEqual(4);

    const pids = demo.players.map((p) => p.id);
    const h2h = computeHeadToHead(demo.matches, pids);
    const mVsP = h2h['p_mamma']['p_pappa'];
    expect(mVsP.sharedMatches).toBe(4);
    expect(mVsP.winsA + mVsP.winsB + mVsP.ties).toBe(4);

    const attekamp = demo.games[0];
    const breakdown = computeRoundBreakdown(demo.matches, attekamp);
    expect(breakdown.disciplines.length).toBe(8);
    expect(breakdown.repeatFrequencies.length).toBeGreaterThan(0);
    expect(
      breakdown.repeatFrequencies.reduce((sum, rf) => sum + rf.count, 0)
    ).toBe(4);

    const milestones = computeMilestones(demo.matches);
    expect(milestones.bestSingle).toBeDefined();
    expect(milestones.bestSingle?.contextTag).toContain('kort');
    expect(milestones.biggestComeback).toBeDefined();
    expect(milestones.longestStreak?.streak).toBeGreaterThanOrEqual(1);

    const notes = extractNotableNotes(demo.matches);
    expect(notes.length).toBeGreaterThanOrEqual(5);
  });
});
