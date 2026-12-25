import { DeckSize, GameDefinition, MatchRecord, Player } from '../types/domain';
import { computeCumulativeTotals, computeStandings } from './scoring';

export interface StatsFilter {
  gameId: string | 'all';
  deckSize: DeckSize | 'all';
  playerCount: number | 'all';
  period: 'all' | '30d' | '90d' | 'year';
}

export interface LeaderboardRow {
  playerId: string;
  matchesPlayed: number;
  wins: number;
  winRate: number;
  podiums: number;
  avgRank: number;
  avgScore: number;
}

export interface TrendPoint {
  index: number;
  matchId: string;
  dateLabel: string;
  gameName: string;
  values: Record<string, number>;
}

export interface HeadToHeadCell {
  playerA: string;
  playerB: string;
  winsA: number;
  winsB: number;
  ties: number;
  sharedMatches: number;
}

export interface RoundDisciplineStat {
  roundIndex: number;
  roundId: string;
  roundName: string;
  isRepeatSlot: boolean;
  playerAverages: Record<string, { avg: number; count: number }>;
  bestPlayerId?: string;
  bestAvg?: number;
  toughestPlayerId?: string;
  toughestAvg?: number;
}

export interface RepeatChoiceFrequency {
  sourceRoundId: string;
  sourceRoundName: string;
  count: number;
  percentage: number;
}

export interface MilestoneRecord {
  playerId: string;
  valueLabel: string;
  subLabel: string;
  contextTag: string;
  matchId?: string;
}

export interface NotableNoteItem {
  id: string;
  matchId: string;
  date: string;
  gameName: string;
  roundName?: string;
  playerId?: string;
  text: string;
}

export function filterMatches(matches: MatchRecord[], filter: StatsFilter, now = new Date()): MatchRecord[] {
  return [...matches]
    .filter((m) => {
      if (filter.gameId !== 'all' && m.gameId !== filter.gameId) return false;
      if (filter.deckSize !== 'all' && m.deckSize !== filter.deckSize) return false;
      if (filter.playerCount !== 'all' && m.playerIds.length !== filter.playerCount) return false;

      if (filter.period !== 'all') {
        const finished = new Date(m.finishedAt);
        const diffDays = (now.getTime() - finished.getTime()) / (1000 * 60 * 60 * 24);
        if (filter.period === '30d' && diffDays > 30) return false;
        if (filter.period === '90d' && diffDays > 90) return false;
        if (filter.period === 'year' && finished.getFullYear() !== now.getFullYear()) return false;
      }
      return true;
    })
    .sort((a, b) => new Date(a.finishedAt).getTime() - new Date(b.finishedAt).getTime());
}

export function computeLeaderboard(matches: MatchRecord[], players: Player[]): LeaderboardRow[] {
  const map = new Map<
    string,
    { played: number; wins: number; podiums: number; rankSum: number; scoreSum: number }
  >();

  for (const p of players) {
    map.set(p.id, { played: 0, wins: 0, podiums: 0, rankSum: 0, scoreSum: 0 });
  }

  for (const m of matches) {
    const winCondition = m.gameSnapshot?.winCondition ?? 'lowest';
    const standings = computeStandings(m.playerIds, m.finalScores, winCondition);
    for (const st of standings) {
      const curr = map.get(st.playerId) ?? {
        played: 0,
        wins: 0,
        podiums: 0,
        rankSum: 0,
        scoreSum: 0,
      };
      curr.played += 1;
      if (st.isWinner) curr.wins += 1;
      if (st.rank <= 3) curr.podiums += 1;
      curr.rankSum += st.rank;
      curr.scoreSum += st.total;
      map.set(st.playerId, curr);
    }
  }

  return Array.from(map.entries())
    .filter(([, v]) => v.played > 0)
    .map(([playerId, v]) => ({
      playerId,
      matchesPlayed: v.played,
      wins: v.wins,
      winRate: Math.round((v.wins / v.played) * 1000) / 10,
      podiums: v.podiums,
      avgRank: Math.round((v.rankSum / v.played) * 100) / 100,
      avgScore: Math.round((v.scoreSum / v.played) * 10) / 10,
    }))
    .sort((a, b) => {
      if (b.wins !== a.wins) return b.wins - a.wins;
      if (b.winRate !== a.winRate) return b.winRate - a.winRate;
      return a.avgRank - b.avgRank;
    });
}

export function computeTrends(
  matches: MatchRecord[],
  mode: 'score' | 'winRate'
): TrendPoint[] {
  const playedCounts: Record<string, number> = {};
  const winCounts: Record<string, number> = {};

  return matches.map((m, idx) => {
    const d = new Date(m.finishedAt);
    const dateLabel = `${d.getDate()}.${d.getMonth() + 1}`;
    const values: Record<string, number> = {};

    for (const pid of m.playerIds) {
      playedCounts[pid] = (playedCounts[pid] ?? 0) + 1;
      if (m.winnerIds.includes(pid)) {
        winCounts[pid] = (winCounts[pid] ?? 0) + 1;
      }
      if (mode === 'score') {
        values[pid] = m.finalScores[pid] ?? 0;
      }
    }

    if (mode === 'winRate') {
      for (const pid of Object.keys(playedCounts)) {
        if (playedCounts[pid] > 0) {
          values[pid] = Math.round(((winCounts[pid] ?? 0) / playedCounts[pid]) * 1000) / 10;
        }
      }
    }

    return {
      index: idx + 1,
      matchId: m.id,
      dateLabel,
      gameName: m.gameName,
      values,
    };
  });
}

export function computeHeadToHead(
  matches: MatchRecord[],
  playerIds: string[]
): Record<string, Record<string, HeadToHeadCell>> {
  const matrix: Record<string, Record<string, HeadToHeadCell>> = {};

  for (const a of playerIds) {
    matrix[a] = {};
    for (const b of playerIds) {
      matrix[a][b] = {
        playerA: a,
        playerB: b,
        winsA: 0,
        winsB: 0,
        ties: 0,
        sharedMatches: 0,
      };
    }
  }

  for (const m of matches) {
    const winCond = m.gameSnapshot?.winCondition ?? 'lowest';
    const present = m.playerIds.filter((id) => matrix[id] !== undefined);
    for (let i = 0; i < present.length; i++) {
      for (let j = i + 1; j < present.length; j++) {
        const a = present[i];
        const b = present[j];
        const sa = m.finalScores[a] ?? 0;
        const sb = m.finalScores[b] ?? 0;

        matrix[a][b].sharedMatches += 1;
        matrix[b][a].sharedMatches += 1;

        if (sa === sb) {
          matrix[a][b].ties += 1;
          matrix[b][a].ties += 1;
        } else {
          const aBetter = winCond === 'lowest' ? sa < sb : sa > sb;
          if (aBetter) {
            matrix[a][b].winsA += 1;
            matrix[b][a].winsB += 1;
          } else {
            matrix[a][b].winsB += 1;
            matrix[b][a].winsA += 1;
          }
        }
      }
    }
  }

  return matrix;
}

export function computeRoundBreakdown(
  matches: MatchRecord[],
  game?: GameDefinition
): {
  disciplines: RoundDisciplineStat[];
  repeatFrequencies: RepeatChoiceFrequency[];
} {
  if (!game || game.structure !== 'fixed' || matches.length === 0) {
    return { disciplines: [], repeatFrequencies: [] };
  }

  const gameMatches = matches.filter((m) => m.gameId === game.id);
  if (gameMatches.length === 0) {
    return { disciplines: [], repeatFrequencies: [] };
  }

  const repeatCounts = new Map<string, number>();
  let totalRepeatRounds = 0;

  const disciplines: RoundDisciplineStat[] = game.rounds.map((roundDef, rIdx) => {
    const sums: Record<string, { sum: number; count: number }> = {};

    for (const m of gameMatches) {
      const rState = m.rounds[rIdx];
      if (!rState) continue;

      if (roundDef.inputMode === 'repeat_previous' && rState.repeatedFromRoundId) {
        repeatCounts.set(
          rState.repeatedFromRoundId,
          (repeatCounts.get(rState.repeatedFromRoundId) ?? 0) + 1
        );
        totalRepeatRounds += 1;
      }

      for (const pid of m.playerIds) {
        const entry = rState.scores[pid];
        if (!entry) continue;
        if (!sums[pid]) sums[pid] = { sum: 0, count: 0 };
        sums[pid].sum += entry.points;
        sums[pid].count += 1;
      }
    }

    const playerAverages: Record<string, { avg: number; count: number }> = {};
    let bestPlayerId: string | undefined;
    let bestAvg: number | undefined;
    let toughestPlayerId: string | undefined;
    let toughestAvg: number | undefined;

    for (const [pid, { sum, count }] of Object.entries(sums)) {
      if (count === 0) continue;
      const avg = Math.round((sum / count) * 10) / 10;
      playerAverages[pid] = { avg, count };

      const isBetter =
        bestAvg === undefined || (game.winCondition === 'lowest' ? avg < bestAvg : avg > bestAvg);
      if (isBetter) {
        bestAvg = avg;
        bestPlayerId = pid;
      }

      const isTougher =
        toughestAvg === undefined ||
        (game.winCondition === 'lowest' ? avg > toughestAvg : avg < toughestAvg);
      if (isTougher) {
        toughestAvg = avg;
        toughestPlayerId = pid;
      }
    }

    return {
      roundIndex: rIdx,
      roundId: roundDef.id,
      roundName: roundDef.name,
      isRepeatSlot: roundDef.inputMode === 'repeat_previous',
      playerAverages,
      bestPlayerId,
      bestAvg,
      toughestPlayerId,
      toughestAvg,
    };
  });

  const repeatFrequencies: RepeatChoiceFrequency[] = Array.from(repeatCounts.entries())
    .map(([sourceRoundId, count]) => {
      const src = game.rounds.find((r) => r.id === sourceRoundId);
      return {
        sourceRoundId,
        sourceRoundName: src?.name ?? sourceRoundId,
        count,
        percentage: totalRepeatRounds > 0 ? Math.round((count / totalRepeatRounds) * 100) : 0,
      };
    })
    .sort((a, b) => b.count - a.count);

  return { disciplines, repeatFrequencies };
}

export function computeMilestones(matches: MatchRecord[]): {
  bestSingle?: MilestoneRecord;
  worstSingle?: MilestoneRecord;
  biggestComeback?: MilestoneRecord & { deficit: number; roundNumber: number };
  longestStreak?: MilestoneRecord & { streak: number };
} {
  if (matches.length === 0) return {};

  let bestSingle: (MilestoneRecord & { numeric: number; winCond: 'lowest' | 'highest' }) | undefined;
  let worstSingle: (MilestoneRecord & { numeric: number; winCond: 'lowest' | 'highest' }) | undefined;
  let biggestComeback:
    | (MilestoneRecord & { deficit: number; roundNumber: number })
    | undefined;

  // Streak tracking across chronological matches
  const activeStreaks: Record<string, number> = {};
  let bestStreak = { playerId: '', streak: 0 };

  for (const m of matches) {
    const winCond = m.gameSnapshot?.winCondition ?? 'lowest';
    const contextTag = `${m.playerIds.length}p · ${m.deckSize} kort`;

    // Update streaks for participants in this match
    for (const pid of m.playerIds) {
      if (m.winnerIds.includes(pid)) {
        activeStreaks[pid] = (activeStreaks[pid] ?? 0) + 1;
        if (activeStreaks[pid] > bestStreak.streak) {
          bestStreak = { playerId: pid, streak: activeStreaks[pid] };
        }
      } else {
        activeStreaks[pid] = 0;
      }

      const score = m.finalScores[pid] ?? 0;

      if (!bestSingle) {
        bestSingle = {
          playerId: pid,
          numeric: score,
          winCond,
          valueLabel: `${score}p`,
          subLabel: m.gameName,
          contextTag,
          matchId: m.id,
        };
      } else if (winCond === bestSingle.winCond) {
        const better = winCond === 'lowest' ? score < bestSingle.numeric : score > bestSingle.numeric;
        if (better) {
          bestSingle = {
            playerId: pid,
            numeric: score,
            winCond,
            valueLabel: `${score}p`,
            subLabel: m.gameName,
            contextTag,
            matchId: m.id,
          };
        }
      }

      if (!worstSingle) {
        worstSingle = {
          playerId: pid,
          numeric: score,
          winCond,
          valueLabel: `${score}p`,
          subLabel: m.gameName,
          contextTag,
          matchId: m.id,
        };
      } else if (winCond === worstSingle.winCond) {
        const worse = winCond === 'lowest' ? score > worstSingle.numeric : score < worstSingle.numeric;
        if (worse) {
          worstSingle = {
            playerId: pid,
            numeric: score,
            winCond,
            valueLabel: `${score}p`,
            subLabel: m.gameName,
            contextTag,
            matchId: m.id,
          };
        }
      }
    }

    // Check comebacks across intermediate rounds for eventual winners
    if (m.rounds.length >= 2) {
      for (let rIdx = 0; rIdx < m.rounds.length - 1; rIdx++) {
        const running = computeCumulativeTotals(m.playerIds, m.rounds, rIdx);
        const standingsAtR = computeStandings(m.playerIds, running, winCond);
        const leaderScore = standingsAtR[0]?.total ?? 0;

        for (const winnerId of m.winnerIds) {
          const winnerScoreAtR = running[winnerId] ?? 0;
          const deficit =
            winCond === 'lowest'
              ? winnerScoreAtR - leaderScore
              : leaderScore - winnerScoreAtR;

          if (deficit > 0 && (!biggestComeback || deficit > biggestComeback.deficit)) {
            biggestComeback = {
              playerId: winnerId,
              deficit,
              roundNumber: rIdx + 1,
              valueLabel: `${deficit}p`,
              subLabel: m.gameName,
              contextTag,
              matchId: m.id,
            };
          }
        }
      }
    }
  }

  return {
    bestSingle,
    worstSingle,
    biggestComeback,
    longestStreak:
      bestStreak.streak > 0
        ? {
            playerId: bestStreak.playerId,
            streak: bestStreak.streak,
            valueLabel: `${bestStreak.streak}`,
            subLabel: '',
            contextTag: '',
          }
        : undefined,
  };
}

export function extractNotableNotes(matches: MatchRecord[]): NotableNoteItem[] {
  const items: NotableNoteItem[] = [];

  for (const m of [...matches].reverse()) {
    if (m.notes && m.notes.trim()) {
      items.push({
        id: `${m.id}_match`,
        matchId: m.id,
        date: m.finishedAt,
        gameName: m.gameName,
        text: m.notes.trim(),
      });
    }

    for (const r of m.rounds) {
      if (r.roundNote && r.roundNote.trim()) {
        items.push({
          id: `${m.id}_r_${r.roundIndex}`,
          matchId: m.id,
          date: m.finishedAt,
          gameName: m.gameName,
          roundName: `R${r.roundIndex + 1}: ${r.roundName}`,
          text: r.roundNote.trim(),
        });
      }
      for (const [pid, sc] of Object.entries(r.scores)) {
        if (sc.note && sc.note.trim()) {
          items.push({
            id: `${m.id}_r_${r.roundIndex}_${pid}`,
            matchId: m.id,
            date: m.finishedAt,
            gameName: m.gameName,
            roundName: `R${r.roundIndex + 1}: ${r.roundName}`,
            playerId: pid,
            text: sc.note.trim(),
          });
        }
      }
    }
  }

  return items;
}
