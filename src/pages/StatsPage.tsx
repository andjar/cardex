import React, { useMemo, useState } from 'react';
import {
  Award,
  Flame,
  MessageSquare,
  Repeat,
  Sparkles,
  Swords,
  TrendingDown,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAppData } from '../context/AppDataContext';
import {
  computeHeadToHead,
  computeLeaderboard,
  computeMilestones,
  computeRoundBreakdown,
  computeTrends,
  extractNotableNotes,
  filterMatches,
  LeaderboardRow,
  StatsFilter,
} from '../engine/stats';
import { useI18n } from '../i18n/I18nContext';
import { DeckSize } from '../types/domain';

type SortKey = 'wins' | 'winRate' | 'podiums' | 'avgRank' | 'avgScore' | 'matchesPlayed';

export const StatsPage: React.FC = () => {
  const { players, games, matches, loadSampleData } = useAppData();
  const { t, fmt, lang } = useI18n();

  const [filter, setFilter] = useState<StatsFilter>({
    gameId: 'all',
    deckSize: 'all',
    playerCount: 'all',
    period: 'all',
  });
  const [sortKey, setSortKey] = useState<SortKey>('wins');
  const [trendMode, setTrendMode] = useState<'winRate' | 'score'>('winRate');

  const playersMap = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);

  const distinctPlayerCounts = useMemo(() => {
    const counts = new Set<number>();
    for (const m of matches) counts.add(m.playerIds.length);
    return Array.from(counts).sort((a, b) => a - b);
  }, [matches]);

  const filteredMatches = useMemo(
    () => filterMatches(matches, filter),
    [matches, filter]
  );

  const leaderboard = useMemo(() => {
    const rows = computeLeaderboard(filteredMatches, players);
    return [...rows].sort((a: LeaderboardRow, b: LeaderboardRow) => {
      if (sortKey === 'avgRank' || sortKey === 'avgScore') {
        return a[sortKey] - b[sortKey];
      }
      return b[sortKey] - a[sortKey];
    });
  }, [filteredMatches, players, sortKey]);

  const activeParticipantIds = useMemo(
    () => leaderboard.map((r) => r.playerId),
    [leaderboard]
  );

  const trendSeries = useMemo(() => {
    const pts = computeTrends(filteredMatches, trendMode);
    return pts.map((pt) => ({
      name: `#${pt.index} (${pt.dateLabel})`,
      ...pt.values,
    }));
  }, [filteredMatches, trendMode]);

  // Fixed-round game for Per-Round Breakdown (uses selected game if fixed, else first fixed game with matches)
  const targetFixedGame = useMemo(() => {
    if (filter.gameId !== 'all') {
      const g = games.find((item) => item.id === filter.gameId);
      return g?.structure === 'fixed' ? g : undefined;
    }
    return games.find(
      (g) => g.structure === 'fixed' && filteredMatches.some((m) => m.gameId === g.id)
    );
  }, [filter.gameId, games, filteredMatches]);

  const roundBreakdown = useMemo(
    () => computeRoundBreakdown(filteredMatches, targetFixedGame),
    [filteredMatches, targetFixedGame]
  );

  const h2hMatrix = useMemo(
    () => computeHeadToHead(filteredMatches, activeParticipantIds),
    [filteredMatches, activeParticipantIds]
  );

  const milestones = useMemo(
    () => computeMilestones(filteredMatches),
    [filteredMatches]
  );

  const notableNotes = useMemo(
    () => extractNotableNotes(filteredMatches),
    [filteredMatches]
  );

  const formatDate = (iso: string) => {
    try {
      return new Intl.DateTimeFormat(lang === 'no' ? 'nb-NO' : 'en-US', {
        day: 'numeric',
        month: 'short',
      }).format(new Date(iso));
    } catch {
      return iso.slice(0, 10);
    }
  };

  const localizeTag = (tag: string) =>
    lang === 'en' ? tag.replace('kort', 'cards') : tag;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold">{t.stats.title}</h1>
        <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
          {t.stats.subtitle}
        </p>
      </div>

      {/* Filter Bar */}
      <section className="card-surface p-4 grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="space-y-1">
          <label className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            {t.stats.filterGame}
          </label>
          <select
            id="stats-filter-game"
            value={filter.gameId}
            onChange={(e) => setFilter({ ...filter, gameId: e.target.value })}
            className="input-field text-sm !py-2"
          >
            <option value="all">{t.stats.allGames}</option>
            {games.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            {t.stats.filterDeck}
          </label>
          <select
            id="stats-filter-deck"
            value={String(filter.deckSize)}
            onChange={(e) =>
              setFilter({
                ...filter,
                deckSize:
                  e.target.value === 'all' ? 'all' : (Number(e.target.value) as DeckSize),
              })
            }
            className="input-field text-sm !py-2"
          >
            <option value="all">{t.stats.allDecks}</option>
            <option value="60">{t.stats.deck60Short}</option>
            <option value="52">{t.stats.deck52Short}</option>
          </select>
        </div>

        <div className="space-y-1">
          <label className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            {t.stats.filterPlayers}
          </label>
          <select
            id="stats-filter-players"
            value={String(filter.playerCount)}
            onChange={(e) =>
              setFilter({
                ...filter,
                playerCount: e.target.value === 'all' ? 'all' : Number(e.target.value),
              })
            }
            className="input-field text-sm !py-2"
          >
            <option value="all">{t.stats.allCounts}</option>
            {distinctPlayerCounts.map((cnt) => (
              <option key={cnt} value={cnt}>
                {fmt(t.stats.playersCountUnit, { n: cnt })}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            {t.stats.filterPeriod}
          </label>
          <select
            id="stats-filter-period"
            value={filter.period}
            onChange={(e) =>
              setFilter({
                ...filter,
                period: e.target.value as StatsFilter['period'],
              })
            }
            className="input-field text-sm !py-2"
          >
            <option value="all">{t.stats.periodAll}</option>
            <option value="30d">{t.stats.period30d}</option>
            <option value="90d">{t.stats.period90d}</option>
            <option value="year">{t.stats.periodYear}</option>
          </select>
        </div>
      </section>

      {filteredMatches.length === 0 ? (
        <div className="card-surface p-10 text-center space-y-4">
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            {t.stats.noStatsData}
          </p>
          {matches.length === 0 && (
            <button onClick={loadSampleData} className="btn-secondary text-sm">
              <Sparkles className="w-4 h-4" style={{ color: 'var(--accent-brass)' }} />
              <span>{t.home.loadDemo}</span>
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Fun Records & Milestones */}
          <section className="space-y-3">
            <h2 className="font-display text-xl font-bold">{t.stats.recordsTitle}</h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {milestones.bestSingle && (
                <div className="card-surface p-4 space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-semibold" style={{ color: 'var(--status-ok)' }}>
                    <span className="inline-flex items-center gap-1">
                      <Award className="w-4 h-4" />
                      {t.stats.bestSingleScore}
                    </span>
                    <span className="px-1.5 py-0.5 rounded surface-subtle text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      {localizeTag(milestones.bestSingle.contextTag)}
                    </span>
                  </div>
                  <div className="font-display font-bold text-xl flex items-center justify-between">
                    <span>
                      {playersMap.get(milestones.bestSingle.playerId)?.avatar}{' '}
                      {playersMap.get(milestones.bestSingle.playerId)?.name}
                    </span>
                    <span className="font-mono-num">{milestones.bestSingle.valueLabel}</span>
                  </div>
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    {milestones.bestSingle.subLabel}
                  </div>
                </div>
              )}

              {milestones.biggestComeback && (
                <div className="card-surface p-4 space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-semibold" style={{ color: 'var(--accent-brass)' }}>
                    <span className="inline-flex items-center gap-1">
                      <TrendingUp className="w-4 h-4" />
                      {t.stats.biggestComeback}
                    </span>
                    <span className="px-1.5 py-0.5 rounded surface-subtle text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      {localizeTag(milestones.biggestComeback.contextTag)}
                    </span>
                  </div>
                  <div className="font-display font-bold text-xl">
                    {playersMap.get(milestones.biggestComeback.playerId)?.avatar}{' '}
                    {playersMap.get(milestones.biggestComeback.playerId)?.name}
                  </div>
                  <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    {fmt(t.stats.comebackDetail, {
                      deficit: milestones.biggestComeback.deficit,
                      round: milestones.biggestComeback.roundNumber,
                    })}
                  </div>
                </div>
              )}

              {milestones.longestStreak && (
                <div className="card-surface p-4 space-y-1.5">
                  <div className="text-xs font-semibold inline-flex items-center gap-1" style={{ color: 'var(--accent-felt)' }}>
                    <Flame className="w-4 h-4" />
                    {t.stats.longestStreak}
                  </div>
                  <div className="font-display font-bold text-xl">
                    {playersMap.get(milestones.longestStreak.playerId)?.avatar}{' '}
                    {playersMap.get(milestones.longestStreak.playerId)?.name}
                  </div>
                  <div className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    {fmt(t.stats.streakUnit, { n: milestones.longestStreak.streak })}
                  </div>
                </div>
              )}

              {milestones.worstSingle && (
                <div className="card-surface p-4 space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-semibold" style={{ color: 'var(--suit-red)' }}>
                    <span className="inline-flex items-center gap-1">
                      <TrendingDown className="w-4 h-4" />
                      {t.stats.worstSingleScore}
                    </span>
                    <span className="px-1.5 py-0.5 rounded surface-subtle text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      {localizeTag(milestones.worstSingle.contextTag)}
                    </span>
                  </div>
                  <div className="font-display font-bold text-xl flex items-center justify-between">
                    <span>
                      {playersMap.get(milestones.worstSingle.playerId)?.avatar}{' '}
                      {playersMap.get(milestones.worstSingle.playerId)?.name}
                    </span>
                    <span className="font-mono-num">{milestones.worstSingle.valueLabel}</span>
                  </div>
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    {milestones.worstSingle.subLabel}
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Overall Leaderboard */}
          <section className="card-surface p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-xl font-bold">{t.stats.leaderboardTitle}</h2>

            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr
                    className="border-b text-left text-xs uppercase tracking-wider"
                    style={{
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--text-muted)',
                    }}
                  >
                    <th className="py-2.5 pr-3">{t.stats.colPlayer}</th>
                    {(
                      [
                        ['matchesPlayed', t.stats.colMatches],
                        ['wins', t.stats.colWins],
                        ['winRate', t.stats.colWinRate],
                        ['podiums', t.stats.colPodiums],
                        ['avgRank', t.stats.colAvgRank],
                        ['avgScore', t.stats.colAvgScore],
                      ] as Array<[SortKey, string]>
                    ).map(([key, label]) => (
                      <th key={key} className="py-2.5 px-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => setSortKey(key)}
                          className="cursor-pointer font-semibold hover:underline"
                          style={{
                            color:
                              sortKey === key ? 'var(--accent-felt)' : 'var(--text-muted)',
                          }}
                        >
                          {label} {sortKey === key ? '▾' : ''}
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {leaderboard.map((row, idx) => {
                    const p = playersMap.get(row.playerId);
                    return (
                      <tr
                        key={row.playerId}
                        className="border-b"
                        style={{ borderColor: 'var(--border-hairline)' }}
                      >
                        <td className="py-3 pr-3">
                          <div className="flex items-center gap-2.5">
                            <span
                              className="font-mono-num text-xs font-bold w-5 text-center"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              {idx + 1}
                            </span>
                            <span className="text-lg">{p?.avatar || '♠️'}</span>
                            <span className="font-bold">{p?.name || row.playerId}</span>
                            {idx === 0 && row.wins > 0 && (
                              <Trophy
                                className="w-3.5 h-3.5"
                                style={{ color: 'var(--accent-brass)' }}
                              />
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-2.5 text-right font-mono-num">
                          {row.matchesPlayed}
                        </td>
                        <td className="py-3 px-2.5 text-right font-mono-num font-bold">
                          {row.wins}
                        </td>
                        <td className="py-3 px-2.5 text-right">
                          <div className="inline-flex items-center gap-2">
                            <div
                              className="w-14 h-1.5 rounded-full overflow-hidden hidden sm:block"
                              style={{ backgroundColor: 'var(--bg-subtle)' }}
                            >
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${Math.min(100, row.winRate)}%`,
                                  backgroundColor: p?.color || 'var(--accent-felt)',
                                }}
                              />
                            </div>
                            <span className="font-mono-num font-semibold">{row.winRate}%</span>
                          </div>
                        </td>
                        <td className="py-3 px-2.5 text-right font-mono-num">{row.podiums}</td>
                        <td className="py-3 px-2.5 text-right font-mono-num">{row.avgRank}</td>
                        <td className="py-3 px-2.5 text-right font-mono-num">{row.avgScore}p</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Trends Chart */}
          {trendSeries.length >= 2 && (
            <section className="card-surface p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-xl font-bold">{t.stats.trendsTitle}</h2>
                <div className="flex items-center gap-1 p-1 rounded-xl surface-subtle">
                  <button
                    type="button"
                    onClick={() => setTrendMode('winRate')}
                    className="px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors"
                    style={{
                      backgroundColor:
                        trendMode === 'winRate' ? 'var(--bg-surface)' : 'transparent',
                      color:
                        trendMode === 'winRate'
                          ? 'var(--text-primary)'
                          : 'var(--text-muted)',
                    }}
                  >
                    {t.stats.trendWinRateMode}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTrendMode('score')}
                    className="px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors"
                    style={{
                      backgroundColor:
                        trendMode === 'score' ? 'var(--bg-surface)' : 'transparent',
                      color:
                        trendMode === 'score'
                          ? 'var(--text-primary)'
                          : 'var(--text-muted)',
                    }}
                  >
                    {t.stats.trendScoreMode}
                  </button>
                </div>
              </div>

              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trendSeries} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-hairline)" />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                    />
                    <YAxis
                      unit={trendMode === 'winRate' ? '%' : 'p'}
                      tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-hairline)',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    {activeParticipantIds.map((pid) => {
                      const p = playersMap.get(pid);
                      return (
                        <Line
                          key={pid}
                          type="monotone"
                          dataKey={pid}
                          name={p?.name || pid}
                          stroke={p?.color || '#1E4D38'}
                          strokeWidth={2.5}
                          dot={{ r: 3.5 }}
                          connectNulls
                        />
                      );
                    })}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>
          )}

          {/* Per-Round Breakdown (e.g., Åttekamp) + R7 Choice Frequency */}
          {targetFixedGame && roundBreakdown.disciplines.length > 0 && (
            <section className="card-surface p-5 sm:p-6 space-y-5">
              <div>
                <h2 className="font-display text-xl font-bold">
                  {t.stats.roundBreakdownTitle} — {targetFixedGame.name}
                </h2>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr
                      className="border-b text-left text-xs uppercase tracking-wider"
                      style={{
                        borderColor: 'var(--border-hairline)',
                        color: 'var(--text-muted)',
                      }}
                    >
                      <th className="py-2.5 pr-3">{t.play.roundLabel}</th>
                      {activeParticipantIds.map((pid) => (
                        <th key={pid} className="py-2.5 px-2.5 text-right">
                          {playersMap.get(pid)?.avatar} {playersMap.get(pid)?.name || pid}
                        </th>
                      ))}
                      <th className="py-2.5 pl-3 text-right">{t.stats.bestInRound}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {roundBreakdown.disciplines.map((d) => {
                      const bestPlayer = d.bestPlayerId
                        ? playersMap.get(d.bestPlayerId)
                        : undefined;
                      return (
                        <tr
                          key={d.roundId}
                          className="border-b"
                          style={{ borderColor: 'var(--border-hairline)' }}
                        >
                          <td className="py-2.5 pr-3 font-medium">
                            <span className="font-mono-num text-xs mr-1.5" style={{ color: 'var(--text-muted)' }}>
                              R{d.roundIndex + 1}
                            </span>
                            <span>{d.roundName}</span>
                          </td>
                          {activeParticipantIds.map((pid) => {
                            const stat = d.playerAverages[pid];
                            const isBest = d.bestPlayerId === pid;
                            const isTough = d.toughestPlayerId === pid && activeParticipantIds.length > 1;
                            return (
                              <td
                                key={pid}
                                className="py-2.5 px-2.5 text-right font-mono-num"
                                style={{
                                  color: isBest
                                    ? 'var(--status-ok)'
                                    : isTough
                                    ? 'var(--suit-red)'
                                    : 'var(--text-primary)',
                                  fontWeight: isBest ? 700 : 500,
                                }}
                              >
                                {stat ? `${stat.avg > 0 ? `+${stat.avg}` : stat.avg}` : '—'}
                              </td>
                            );
                          })}
                          <td className="py-2.5 pl-3 text-right text-xs font-semibold">
                            {bestPlayer ? (
                              <span
                                className="px-2 py-0.5 rounded-md"
                                style={{
                                  backgroundColor: 'var(--status-ok-bg)',
                                  color: 'var(--status-ok)',
                                }}
                              >
                                {bestPlayer.avatar} {bestPlayer.name}
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* R7 Choice Frequency Sub-card */}
              {roundBreakdown.repeatFrequencies.length > 0 && (
                <div
                  className="p-4 rounded-xl border space-y-3"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  <div className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5" style={{ color: 'var(--accent-brass)' }}>
                    <Repeat className="w-3.5 h-3.5" />
                    <span>{t.stats.r7FrequencyTitle}</span>
                  </div>
                  <div className="grid sm:grid-cols-3 gap-2.5">
                    {roundBreakdown.repeatFrequencies.map((rf) => (
                      <div
                        key={rf.sourceRoundId}
                        className="p-3 rounded-xl surface-subtle flex items-center justify-between"
                      >
                        <span className="font-semibold text-sm">{rf.sourceRoundName}</span>
                        <span className="text-xs font-mono-num font-bold" style={{ color: 'var(--accent-felt)' }}>
                          {fmt(t.stats.timesChosen, { n: rf.count })} ({rf.percentage}%)
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Head-to-Head Matrix */}
          {activeParticipantIds.length >= 2 && (
            <section className="card-surface p-5 sm:p-6 space-y-4">
              <div>
                <h2 className="font-display text-xl font-bold flex items-center gap-2">
                  <Swords className="w-5 h-5" style={{ color: 'var(--accent-felt)' }} />
                  <span>{t.stats.h2hTitle}</span>
                </h2>
                <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  {t.stats.h2hSubtitle}
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs sm:text-sm border-collapse">
                  <thead>
                    <tr
                      className="border-b"
                      style={{ borderColor: 'var(--border-hairline)' }}
                    >
                      <th className="py-2 pr-3 text-left" style={{ color: 'var(--text-muted)' }}>
                        {lang === 'no' ? 'Rad vs. Kolonne' : 'Row vs. Column'}
                      </th>
                      {activeParticipantIds.map((colId) => (
                        <th key={colId} className="py-2 px-2 text-center font-semibold">
                          {playersMap.get(colId)?.avatar} {playersMap.get(colId)?.name}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {activeParticipantIds.map((rowId) => (
                      <tr
                        key={rowId}
                        className="border-b"
                        style={{ borderColor: 'var(--border-hairline)' }}
                      >
                        <td className="py-2.5 pr-3 font-bold">
                          {playersMap.get(rowId)?.avatar} {playersMap.get(rowId)?.name}
                        </td>
                        {activeParticipantIds.map((colId) => {
                          if (rowId === colId) {
                            return (
                              <td
                                key={colId}
                                className="py-2.5 px-2 text-center"
                                style={{ color: 'var(--text-muted)' }}
                              >
                                —
                              </td>
                            );
                          }
                          const cell = h2hMatrix[rowId]?.[colId];
                          if (!cell || cell.sharedMatches === 0) {
                            return (
                              <td key={colId} className="py-2.5 px-2 text-center">
                                0–0
                              </td>
                            );
                          }
                          const ahead = cell.winsA > cell.winsB;
                          const behind = cell.winsA < cell.winsB;
                          return (
                            <td key={colId} className="py-2.5 px-2 text-center">
                              <span
                                className="font-mono-num font-semibold px-2 py-0.5 rounded-md inline-block"
                                style={{
                                  backgroundColor: ahead
                                    ? 'var(--status-ok-bg)'
                                    : behind
                                    ? 'var(--suit-red-soft)'
                                    : 'var(--bg-subtle)',
                                  color: ahead
                                    ? 'var(--status-ok)'
                                    : behind
                                    ? 'var(--suit-red)'
                                    : 'var(--text-secondary)',
                                }}
                              >
                                {cell.winsA}–{cell.winsB}
                                {cell.ties > 0 ? ` (${cell.ties})` : ''}
                              </span>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Memorable Table Notes Feed */}
          {notableNotes.length > 0 && (
            <section className="card-surface p-5 sm:p-6 space-y-3.5">
              <h2 className="font-display text-xl font-bold flex items-center gap-2">
                <MessageSquare className="w-5 h-5" style={{ color: 'var(--accent-brass)' }} />
                <span>{t.stats.notesFeedTitle}</span>
              </h2>
              <div className="grid sm:grid-cols-2 gap-3">
                {notableNotes.slice(0, 12).map((item) => {
                  const p = item.playerId ? playersMap.get(item.playerId) : undefined;
                  return (
                    <div
                      key={item.id}
                      className="p-3.5 rounded-xl border space-y-1"
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        borderColor: 'var(--border-hairline)',
                      }}
                    >
                      <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        <span className="font-semibold">
                          {item.gameName}
                          {item.roundName ? ` · ${item.roundName}` : ''}
                          {p ? ` · ${p.avatar} ${p.name}` : ''}
                        </span>
                        <span>{formatDate(item.date)}</span>
                      </div>
                      <p className="text-sm italic">«{item.text}»</p>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
};
