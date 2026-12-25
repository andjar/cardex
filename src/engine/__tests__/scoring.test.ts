import { describe, expect, it } from 'vitest';
import { BUILT_IN_GAMES } from '../presets';
import {
  computeCumulativeTotals,
  computePlayerRoundPoints,
  computeStandings,
  createInitialMatchDraft,
  getDealInfo,
  getLastPlacePlayerIds,
  getRoundDealerPlayerId,
  recalculateRoundScores,
  resolveEffectiveRoundRule,
  validateRoundScores,
} from '../scoring';

describe('Cardex Scoring & 52/60-Card Validation Engine', () => {
  const attekamp = BUILT_IN_GAMES[0];
  const players4 = ['p1', 'p2', 'p3', 'p4'];
  const players5 = ['p1', 'p2', 'p3', 'p4', 'p5'];
  const players3 = ['p1', 'p2', 'p3'];

  it('calculates deal info accurately for 52-card and 60-card custom decks', () => {
    // 60-card deck divides evenly for 3, 4, 5, 6 players and has 15 cards per suit
    expect(getDealInfo(60, 4)).toEqual({
      cardsPerPlayer: 15,
      leftoverCards: 0,
      cardsPerSuit: 15,
    });
    expect(getDealInfo(60, 5)).toEqual({
      cardsPerPlayer: 12,
      leftoverCards: 0,
      cardsPerSuit: 15,
    });
    expect(getDealInfo(60, 3)).toEqual({
      cardsPerPlayer: 20,
      leftoverCards: 0,
      cardsPerSuit: 15,
    });

    // 52-card deck has 13 per suit and leftover cards for 3 & 5 players
    expect(getDealInfo(52, 4)).toEqual({
      cardsPerPlayer: 13,
      leftoverCards: 0,
      cardsPerSuit: 13,
    });
    expect(getDealInfo(52, 3)).toEqual({
      cardsPerPlayer: 17,
      leftoverCards: 1,
      cardsPerSuit: 13,
    });
    expect(getDealInfo(52, 5)).toEqual({
      cardsPerPlayer: 10,
      leftoverCards: 2,
      cardsPerSuit: 13,
    });
  });

  it('validates Kløver (cards_per_suit = 15 for 60-deck, 13 for 52-deck) and explains unseen leftovers', () => {
    const kloverRule = attekamp.rounds[1]; // r2_klover

    // 60-card deck with 5 players expects 15 clubs
    const round60 = {
      roundIndex: 1,
      roundId: 'r2_klover',
      roundName: 'Kløver',
      scores: {
        p1: { rawCount: 3, points: 3 },
        p2: { rawCount: 4, points: 4 },
        p3: { rawCount: 2, points: 2 },
        p4: { rawCount: 3, points: 3 },
        p5: { rawCount: 3, points: 3 },
      },
    };
    const val60 = validateRoundScores(kloverRule, round60, players5, 60);
    expect(val60.status).toBe('exact');
    expect(val60.expected).toBe(15);
    expect(val60.actual).toBe(15);

    // 52-card deck with 3 players: 1 card set aside unseen -> 12 clubs entered is explained by leftover
    const round52Three = {
      roundIndex: 1,
      roundId: 'r2_klover',
      roundName: 'Kløver',
      scores: {
        p1: { rawCount: 4, points: 4 },
        p2: { rawCount: 5, points: 5 },
        p3: { rawCount: 3, points: 3 },
      },
    };
    const val52 = validateRoundScores(kloverRule, round52Three, players3, 52);
    expect(val52.status).toBe('mismatch');
    expect(val52.expected).toBe(13);
    expect(val52.actual).toBe(12);
    expect(val52.leftoverCards).toBe(1);
    expect(val52.leftoverExplainsDiff).toBe(true);
  });

  it('computes Queens (+4), Kabal multi-field, and Minus rounds (-1) properly', () => {
    const queensRule = attekamp.rounds[2];
    expect(computePlayerRoundPoints(queensRule, { rawCount: 3 })).toBe(12);

    const kabalRule = attekamp.rounds[3];
    expect(
      computePlayerRoundPoints(kabalRule, {
        multiValues: { pass: 2, cards_left: 5 },
      })
    ).toBe(7);

    const minusStikkRule = attekamp.rounds[4];
    expect(computePlayerRoundPoints(minusStikkRule, { rawCount: 4 })).toBe(-4);
    expect(computePlayerRoundPoints(minusStikkRule, { rawCount: 0 })).toBe(0);
  });

  it('resolves Åttekamp Round 7 (Valgfri runde) repeat inheritance and identifies last-place chooser', () => {
    const draft = createInitialMatchDraft(attekamp, players4, 60, 1);

    // Enter points in R1 so p3 has highest score (last place in lowest-wins)
    draft.rounds[0].scores.p1 = { rawCount: 2, points: 2 };
    draft.rounds[0].scores.p2 = { rawCount: 4, points: 4 };
    draft.rounds[0].scores.p3 = { rawCount: 6, points: 6 };
    draft.rounds[0].scores.p4 = { rawCount: 3, points: 3 };

    const lastPlace = getLastPlacePlayerIds(players4, draft.rounds, 6, 'lowest');
    expect(lastPlace).toEqual(['p3']);

    // R7 chooses to repeat R3 (Dronninger: x4, fixed 4)
    const { effectiveRule, repeatedSource } = resolveEffectiveRoundRule(
      attekamp,
      6,
      'r3_dronninger'
    );
    expect(repeatedSource?.id).toBe('r3_dronninger');
    expect(effectiveRule.inputMode).toBe('count');
    expect(effectiveRule.multiplier).toBe(4);
    expect(effectiveRule.validationTarget).toBe(4);

    draft.rounds[6].repeatedFromRoundId = 'r3_dronninger';
    draft.rounds[6].scores.p3 = { rawCount: 2, points: 0 };
    const recalcedR7 = recalculateRoundScores(attekamp, draft.rounds[6], players4);
    expect(recalcedR7.scores.p3.points).toBe(8);
    // Earlier R3 score remains untouched
    expect(draft.rounds[2].scores.p3.points).toBe(0);
  });

  it('rotates dealer clockwise and supports per-round override', () => {
    expect(getRoundDealerPlayerId(players4, 2, 0)).toBe('p3');
    expect(getRoundDealerPlayerId(players4, 2, 1)).toBe('p4');
    expect(getRoundDealerPlayerId(players4, 2, 2)).toBe('p1');
    expect(getRoundDealerPlayerId(players4, 2, 2, 'p2')).toBe('p2');
  });

  it('computes competition rankings (1, 1, 3) and shared winners on ties', () => {
    const totals = { p1: 14, p2: 14, p3: 19, p4: 25 };
    const standings = computeStandings(players4, totals, 'lowest');
    expect(standings[0]).toMatchObject({ playerId: 'p1', rank: 1, isWinner: true });
    expect(standings[1]).toMatchObject({ playerId: 'p2', rank: 1, isWinner: true });
    expect(standings[2]).toMatchObject({ playerId: 'p3', rank: 3, isWinner: false });
    expect(standings[3]).toMatchObject({
      playerId: 'p4',
      rank: 4,
      isWinner: false,
      isLastPlace: true,
    });
    expect(computeCumulativeTotals(players4, []).p1).toBe(0);
  });
});
