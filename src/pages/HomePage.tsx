import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Edit3,
  Eye,
  MessageSquare,
  Play,
  Radio,
  RotateCcw,
  Sparkles,
  Trash2,
  Trophy,
  UserCheck,
} from 'lucide-react';
import { ScoreboardMatrix } from '../components/ScoreboardMatrix';
import { useAppData } from '../context/AppDataContext';
import { useI18n } from '../i18n/I18nContext';
import { MatchRecord } from '../types/domain';

export const HomePage: React.FC = () => {
  const {
    players,
    games,
    matches,
    activeDraft,
    liveRemoteMatch,
    deviceId,
    setRoute,
    discardActiveDraft,
    loadSampleData,
    startEditingSavedMatch,
    deleteMatch,
    triggerRematchFromHistory,
    takeOverRemoteMatch,
  } = useAppData();
  const { t, lang } = useI18n();
  const [expandedMatchId, setExpandedMatchId] = useState<string | null>(null);

  const playersMap = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);

  const sortedMatches = useMemo(
    () =>
      [...matches].sort(
        (a, b) => new Date(b.finishedAt).getTime() - new Date(a.finishedAt).getTime()
      ),
    [matches]
  );

  const mostPlayedGame = useMemo(() => {
    if (matches.length === 0) return '—';
    const counts = new Map<string, { name: string; count: number }>();
    for (const m of matches) {
      const curr = counts.get(m.gameId) ?? { name: m.gameName, count: 0 };
      curr.count += 1;
      counts.set(m.gameId, curr);
    }
    return Array.from(counts.values()).sort((a, b) => b.count - a.count)[0]?.name ?? '—';
  }, [matches]);

  const latestWinnerNames = useMemo(() => {
    const latest = sortedMatches[0];
    if (!latest) return '—';
    return latest.winnerIds
      .map((id) => playersMap.get(id)?.name || id)
      .join(', ');
  }, [sortedMatches, playersMap]);

  const hasRemoteMatchFromOtherDevice =
    liveRemoteMatch &&
    liveRemoteMatch.status === 'active' &&
    liveRemoteMatch.draft &&
    liveRemoteMatch.deviceId !== deviceId;

  const formatDate = (iso: string) => {
    try {
      return new Intl.DateTimeFormat(lang === 'no' ? 'nb-NO' : 'en-US', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }).format(new Date(iso));
    } catch {
      return iso.slice(0, 10);
    }
  };

  const handleDelete = async (m: MatchRecord) => {
    if (window.confirm(t.home.confirmDeleteMatch)) {
      await deleteMatch(m.id);
    }
  };

  const handleTakeOver = async () => {
    if (window.confirm(t.play.takeOverConfirm)) {
      await takeOverRemoteMatch();
    }
  };

  return (
    <div className="space-y-7">
      {/* Hero Section */}
      <section className="card-surface p-6 sm:p-8 relative overflow-hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="max-w-xl space-y-2.5">
            <div
              className="inline-flex items-center gap-2 text-xs font-semibold tracking-wider uppercase"
              style={{ color: 'var(--accent-felt)' }}
            >
              <span>♠ ♥ ♣ ♦</span>
              <span>52 &amp; 60 kort</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold leading-tight">
              {t.home.heroTitle}
            </h1>
            <p className="text-sm sm:text-base leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {t.home.heroSub}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              id="home-start-new-match-btn"
              onClick={() => setRoute('play')}
              className="btn-primary text-base px-5 py-3 shadow-sm"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>{t.home.newMatch}</span>
            </button>
            {matches.length === 0 && (
              <button
                id="home-load-demo-btn"
                onClick={loadSampleData}
                className="btn-secondary text-sm px-4 py-3"
              >
                <Sparkles className="w-4 h-4" style={{ color: 'var(--accent-brass)' }} />
                <span>{t.home.loadDemo}</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Active Draft Resume Banner */}
      {activeDraft && (
        <section
          className="card-surface p-5 border-l-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          style={{ borderLeftColor: 'var(--accent-felt)' }}
        >
          <div className="space-y-1">
            <div className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--accent-felt)' }}>
              {activeDraft.editingExistingMatchId ? t.play.editingMatchBanner : t.home.resumeTitle}
            </div>
            <div className="font-display font-bold text-lg">
              {activeDraft.gameSnapshot.name}{' '}
              <span className="text-sm font-sans font-normal" style={{ color: 'var(--text-secondary)' }}>
                · {t.play.roundLabel} {activeDraft.currentRoundIndex + 1} ({activeDraft.deckSize} kort)
              </span>
            </div>
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {activeDraft.playerIds
                .map((id) => playersMap.get(id)?.name || id)
                .join(' → ')}
            </div>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              id="home-resume-draft-btn"
              onClick={() => setRoute('play')}
              className="btn-primary text-sm"
            >
              <Play className="w-4 h-4" />
              <span>{t.home.resumeBtn}</span>
            </button>
            <button
              id="home-discard-draft-btn"
              onClick={discardActiveDraft}
              className="btn-secondary text-sm"
            >
              {t.home.discardDraft}
            </button>
          </div>
        </section>
      )}

      {/* Live Remote Match Spectator / Takeover Banner */}
      {hasRemoteMatchFromOtherDevice && liveRemoteMatch?.draft && (
        <section
          className="card-surface p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          style={{ backgroundColor: 'var(--accent-brass-soft)' }}
        >
          <div className="space-y-1">
            <div
              className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider"
              style={{ color: 'var(--accent-brass)' }}
            >
              <Radio className="w-3.5 h-3.5" />
              <span>{t.home.liveRemoteTitle}</span>
            </div>
            <div className="font-display font-bold text-lg">
              {liveRemoteMatch.draft.gameSnapshot.name} · {t.play.roundLabel}{' '}
              {liveRemoteMatch.draft.currentRoundIndex + 1}
            </div>
            <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              {t.home.liveRemoteBy}: <strong>{liveRemoteMatch.scorekeeperName}</strong>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              id="home-spectate-live-btn"
              onClick={() => setRoute('spectate')}
              className="btn-primary text-sm"
            >
              <Eye className="w-4 h-4" />
              <span>{t.home.spectateBtn}</span>
            </button>
            <button
              id="home-takeover-live-btn"
              onClick={handleTakeOver}
              className="btn-secondary text-sm"
            >
              <UserCheck className="w-4 h-4" />
              <span>{t.home.takeoverBtn}</span>
            </button>
          </div>
        </section>
      )}

      {/* Family Quick Metrics */}
      <section aria-label={t.home.quickStats}>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="card-surface p-4">
            <div className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              {t.home.totalMatches}
            </div>
            <div className="font-display font-bold text-2xl mt-1 tabular-nums">
              {matches.length}
            </div>
          </div>
          <div className="card-surface p-4">
            <div className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              {t.home.activePlayers}
            </div>
            <div className="font-display font-bold text-2xl mt-1 tabular-nums">
              {players.filter((p) => p.active).length}
            </div>
          </div>
          <div className="card-surface p-4">
            <div className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              {t.home.mostPlayed}
            </div>
            <div className="font-display font-bold text-xl mt-1 truncate">
              {mostPlayedGame}
            </div>
          </div>
          <div className="card-surface p-4">
            <div className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              {t.home.lastWinner}
            </div>
            <div
              className="font-display font-bold text-xl mt-1 truncate flex items-center gap-1.5"
              style={{ color: 'var(--accent-felt)' }}
            >
              {sortedMatches.length > 0 && (
                <Trophy className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-brass)' }} />
              )}
              <span className="truncate">{latestWinnerNames}</span>
            </div>
          </div>
        </div>
      </section>

      {/* Recent Matches List */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold">{t.home.recentMatches}</h2>
          {games.length > 0 && (
            <button
              onClick={() => setRoute('stats')}
              className="btn-ghost text-xs font-semibold"
            >
              {t.nav.stats} →
            </button>
          )}
        </div>

        {sortedMatches.length === 0 ? (
          <div className="card-surface p-8 text-center space-y-4">
            <div className="text-3xl">🃏</div>
            <p className="text-sm max-w-md mx-auto" style={{ color: 'var(--text-secondary)' }}>
              {t.home.noMatchesYet}
            </p>
            <div className="flex justify-center gap-3">
              <button onClick={() => setRoute('play')} className="btn-primary text-sm">
                <Play className="w-4 h-4" />
                <span>{t.home.newMatch}</span>
              </button>
              <button onClick={loadSampleData} className="btn-secondary text-sm">
                <Sparkles className="w-4 h-4" style={{ color: 'var(--accent-brass)' }} />
                <span>{t.home.loadDemo}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {sortedMatches.map((m) => {
              const isExpanded = expandedMatchId === m.id;
              const winners = m.winnerIds
                .map((id) => playersMap.get(id)?.name || id)
                .join(' & ');

              return (
                <article key={m.id} className="card-surface overflow-hidden">
                  <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-display font-bold text-lg leading-none">
                          {m.gameName}
                        </h3>
                        <span
                          className="text-[11px] font-semibold px-2 py-0.5 rounded-md"
                          style={{
                            backgroundColor: 'var(--bg-subtle)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          {m.deckSize} kort
                        </span>
                        <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                          {formatDate(m.finishedAt)}
                        </span>
                      </div>

                      {/* Player score pills */}
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        {m.playerIds.map((pid) => {
                          const p = playersMap.get(pid);
                          const isWin = m.winnerIds.includes(pid);
                          return (
                            <span
                              key={pid}
                              className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg font-medium"
                              style={{
                                backgroundColor: isWin
                                  ? 'var(--accent-felt-soft)'
                                  : 'var(--bg-subtle)',
                                color: isWin ? 'var(--accent-felt)' : 'var(--text-secondary)',
                                fontWeight: isWin ? 700 : 500,
                              }}
                            >
                              {isWin && (
                                <Trophy
                                  className="w-3 h-3"
                                  style={{ color: 'var(--accent-brass)' }}
                                />
                              )}
                              <span>{p?.avatar}</span>
                              <span>{p?.name || pid}</span>
                              <span className="font-mono-num">{m.finalScores[pid] ?? 0}p</span>
                            </span>
                          );
                        })}
                      </div>

                      {m.notes && (
                        <p
                          className="text-xs italic flex items-center gap-1.5 pt-1"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          <MessageSquare
                            className="w-3.5 h-3.5 shrink-0"
                            style={{ color: 'var(--accent-brass)' }}
                          />
                          <span>«{m.notes}»</span>
                        </p>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                      <button
                        onClick={() => triggerRematchFromHistory(m)}
                        className="btn-secondary text-xs py-1.5 px-2.5"
                        title={`${t.home.rematch} (${winners})`}
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{t.home.rematch}</span>
                      </button>
                      <button
                        onClick={() => startEditingSavedMatch(m)}
                        className="btn-ghost text-xs py-1.5 px-2"
                        title={t.home.editMatch}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDelete(m)}
                        className="btn-ghost text-xs py-1.5 px-2"
                        title={t.home.deleteMatch}
                      >
                        <Trash2 className="w-3.5 h-3.5" style={{ color: 'var(--suit-red)' }} />
                      </button>
                      <button
                        onClick={() =>
                          setExpandedMatchId(isExpanded ? null : m.id)
                        }
                        className="btn-secondary text-xs py-1.5 px-2.5"
                      >
                        <span>{t.home.viewScorecard}</span>
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div
                      className="px-4 sm:px-5 pb-5 pt-2 border-t"
                      style={{
                        borderColor: 'var(--border-hairline)',
                        backgroundColor: 'var(--bg-elevated)',
                      }}
                    >
                      <ScoreboardMatrix
                        game={m.gameSnapshot}
                        deckSize={m.deckSize}
                        playerIds={m.playerIds}
                        playersMap={playersMap}
                        rounds={m.rounds}
                        initialDealerIndex={m.initialDealerIndex}
                      />
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
