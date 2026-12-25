import {
  ActiveMatchDraft,
  DeckSize,
  GameDefinition,
  MatchRoundState,
  PlayerRoundScore,
  RoundDefinition,
  StandingEntry,
  ValidationResult,
  WinCondition,
} from '../types/domain';

export interface DealInfo {
  cardsPerPlayer: number;
  leftoverCards: number;
  cardsPerSuit: number;
}

export function getDealInfo(deckSize: DeckSize, playerCount: number): DealInfo {
  const safePlayers = Math.max(1, playerCount);
  return {
    cardsPerPlayer: Math.floor(deckSize / safePlayers),
    leftoverCards: deckSize % safePlayers,
    cardsPerSuit: Math.floor(deckSize / 4),
  };
}

/**
 * Resolves the effective scoring/validation rule for a round.
 * If the round is `repeat_previous`, inherits inputMode, multiplier, multiFields,
 * and validation rules from the chosen earlier round while preserving round identity.
 */
export function resolveEffectiveRoundRule(
  game: GameDefinition,
  roundIndex: number,
  repeatedFromRoundId?: string
): { baseRound: RoundDefinition; effectiveRule: RoundDefinition; repeatedSource?: RoundDefinition } {
  const baseRound =
    game.structure === 'fixed'
      ? game.rounds[roundIndex] ?? game.rounds[game.rounds.length - 1]
      : game.rounds[0];

  if (baseRound.inputMode !== 'repeat_previous') {
    return { baseRound, effectiveRule: baseRound };
  }

  const candidateRounds = game.rounds
    .slice(0, roundIndex)
    .filter((r) => r.inputMode !== 'repeat_previous');

  const repeatedSource = candidateRounds.find((r) => r.id === repeatedFromRoundId);

  if (!repeatedSource) {
    return {
      baseRound,
      effectiveRule: {
        ...baseRound,
        inputMode: 'direct',
        validationMode: 'none',
      },
    };
  }

  return {
    baseRound,
    repeatedSource,
    effectiveRule: {
      ...repeatedSource,
      id: baseRound.id,
      name: baseRound.name,
      description: baseRound.description,
    },
  };
}

export function getRepeatableRounds(game: GameDefinition, roundIndex: number): RoundDefinition[] {
  return game.rounds
    .slice(0, roundIndex)
    .filter((r) => r.inputMode !== 'repeat_previous');
}

export function computePlayerRoundPoints(
  effectiveRule: RoundDefinition,
  entry?: Partial<PlayerRoundScore>
): number {
  if (!entry) return 0;

  if (entry.useDirectOverride || effectiveRule.inputMode === 'direct') {
    return Number.isFinite(entry.directPoints) ? Number(entry.directPoints) : 0;
  }

  if (effectiveRule.inputMode === 'count') {
    const count = Number.isFinite(entry.rawCount) ? Number(entry.rawCount) : 0;
    const mult = effectiveRule.multiplier ?? 1;
    const pts = count * mult;
    return Object.is(pts, -0) ? 0 : pts;
  }

  if (effectiveRule.inputMode === 'multi') {
    const fields = effectiveRule.multiFields ?? [];
    const values = entry.multiValues ?? {};
    const pts = fields.reduce((sum, field) => {
      const val = Number.isFinite(values[field.id]) ? Number(values[field.id]) : 0;
      return sum + val * field.multiplier;
    }, 0);
    return Object.is(pts, -0) ? 0 : pts;
  }

  return Number.isFinite(entry.directPoints) ? Number(entry.directPoints) : 0;
}

export function createEmptyPlayerScore(effectiveRule: RoundDefinition): PlayerRoundScore {
  const multiValues: Record<string, number> = {};
  if (effectiveRule.inputMode === 'multi' && effectiveRule.multiFields) {
    for (const f of effectiveRule.multiFields) {
      multiValues[f.id] = 0;
    }
  }
  return {
    rawCount: 0,
    multiValues,
    directPoints: 0,
    useDirectOverride: false,
    points: 0,
  };
}

export function recalculateRoundScores(
  game: GameDefinition,
  roundState: MatchRoundState,
  playerIds: string[]
): MatchRoundState {
  const { effectiveRule } = resolveEffectiveRoundRule(
    game,
    roundState.roundIndex,
    roundState.repeatedFromRoundId
  );

  const updatedScores: Record<string, PlayerRoundScore> = {};
  for (const pid of playerIds) {
    const existing = roundState.scores[pid] ?? createEmptyPlayerScore(effectiveRule);
    updatedScores[pid] = {
      ...existing,
      points: computePlayerRoundPoints(effectiveRule, existing),
    };
  }

  return {
    ...roundState,
    scores: updatedScores,
  };
}

export function validateRoundScores(
  effectiveRule: RoundDefinition,
  roundState: MatchRoundState,
  playerIds: string[],
  deckSize: DeckSize
): ValidationResult {
  const deal = getDealInfo(deckSize, playerIds.length);
  const unitLabel = effectiveRule.unitLabel || '';

  if (effectiveRule.validationMode === 'none' || playerIds.length === 0) {
    return {
      status: 'none',
      actual: 0,
      expected: 0,
      diff: 0,
      unitLabel,
      leftoverCards: deal.leftoverCards,
      leftoverExplainsDiff: false,
    };
  }

  let expected = 0;
  if (effectiveRule.validationMode === 'cards_per_player') {
    expected = deal.cardsPerPlayer;
  } else if (effectiveRule.validationMode === 'cards_per_suit') {
    expected = deal.cardsPerSuit;
  } else if (effectiveRule.validationMode === 'fixed') {
    expected = effectiveRule.validationTarget ?? 0;
  }

  const actual = playerIds.reduce((sum, pid) => {
    const entry = roundState.scores[pid];
    if (!entry) return sum;
    if (!entry.useDirectOverride && effectiveRule.inputMode === 'count') {
      return sum + (entry.rawCount ?? 0);
    }
    if (entry.useDirectOverride && effectiveRule.multiplier && effectiveRule.multiplier !== 0) {
      return sum + Math.round((entry.directPoints ?? 0) / effectiveRule.multiplier);
    }
    return sum + (entry.points ?? 0);
  }, 0);

  const diff = actual - expected;
  const missing = expected - actual;
  const leftoverExplainsDiff =
    deal.leftoverCards > 0 &&
    (effectiveRule.validationMode === 'cards_per_suit' || effectiveRule.validationMode === 'fixed') &&
    missing > 0 &&
    missing <= deal.leftoverCards;

  return {
    status: diff === 0 ? 'exact' : 'mismatch',
    actual,
    expected,
    diff,
    unitLabel,
    leftoverCards: deal.leftoverCards,
    leftoverExplainsDiff,
  };
}

export function getRoundDealerPlayerId(
  playerIds: string[],
  initialDealerIndex: number,
  roundIndex: number,
  overridePlayerId?: string
): string {
  if (playerIds.length === 0) return '';
  if (overridePlayerId && playerIds.includes(overridePlayerId)) {
    return overridePlayerId;
  }
  const safeInit = ((initialDealerIndex % playerIds.length) + playerIds.length) % playerIds.length;
  return playerIds[(safeInit + roundIndex) % playerIds.length];
}

export function computeCumulativeTotals(
  playerIds: string[],
  rounds: MatchRoundState[],
  upToRoundInclusive?: number
): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const pid of playerIds) {
    totals[pid] = 0;
  }
  const limit = upToRoundInclusive !== undefined ? upToRoundInclusive : rounds.length - 1;
  for (let i = 0; i <= limit && i < rounds.length; i++) {
    const r = rounds[i];
    for (const pid of playerIds) {
      totals[pid] += r.scores[pid]?.points ?? 0;
    }
  }
  return totals;
}

export function computeStandings(
  playerIds: string[],
  totals: Record<string, number>,
  winCondition: WinCondition
): StandingEntry[] {
  if (playerIds.length === 0) return [];

  const sorted = [...playerIds].sort((a, b) => {
    const ta = totals[a] ?? 0;
    const tb = totals[b] ?? 0;
    return winCondition === 'lowest' ? ta - tb : tb - ta;
  });

  const bestScore = totals[sorted[0]] ?? 0;
  const worstScore = totals[sorted[sorted.length - 1]] ?? 0;

  let currentRank = 1;
  return sorted.map((pid, idx) => {
    const total = totals[pid] ?? 0;
    if (idx > 0) {
      const prevTotal = totals[sorted[idx - 1]] ?? 0;
      if (total !== prevTotal) {
        currentRank = idx + 1;
      }
    }
    return {
      playerId: pid,
      total,
      rank: currentRank,
      isWinner: total === bestScore,
      isLastPlace: total === worstScore,
    };
  });
}

/**
 * Returns the player ID(s) currently in last place entering `roundIndex` (i.e., after roundIndex - 1).
 */
export function getLastPlacePlayerIds(
  playerIds: string[],
  rounds: MatchRoundState[],
  roundIndex: number,
  winCondition: WinCondition
): string[] {
  if (roundIndex <= 0 || playerIds.length === 0) return [];
  const totalsBefore = computeCumulativeTotals(playerIds, rounds, roundIndex - 1);
  const standings = computeStandings(playerIds, totalsBefore, winCondition);
  return standings.filter((s) => s.isLastPlace).map((s) => s.playerId);
}

export function createInitialMatchDraft(
  game: GameDefinition,
  playerIds: string[],
  deckSize: DeckSize,
  initialDealerIndex = 0
): ActiveMatchDraft {
  const now = new Date().toISOString();
  const initialRounds: MatchRoundState[] =
    game.structure === 'fixed'
      ? game.rounds.map((r, idx) => {
          const scores: Record<string, PlayerRoundScore> = {};
          for (const pid of playerIds) {
            scores[pid] = createEmptyPlayerScore(r);
          }
          return {
            roundIndex: idx,
            roundId: r.id,
            roundName: r.name,
            scores,
          };
        })
      : [
          {
            roundIndex: 0,
            roundId: `${game.rounds[0]?.id ?? 'round'}-1`,
            roundName: `${game.rounds[0]?.name ?? 'Runde'} 1`,
            scores: Object.fromEntries(
              playerIds.map((pid) => [pid, createEmptyPlayerScore(game.rounds[0])])
            ),
          },
        ];

  return {
    id: `match_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    startedAt: now,
    updatedAt: now,
    gameId: game.id,
    gameSnapshot: JSON.parse(JSON.stringify(game)),
    deckSize,
    playerIds: [...playerIds],
    initialDealerIndex,
    currentRoundIndex: 0,
    rounds: initialRounds,
  };
}
