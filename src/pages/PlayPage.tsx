import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Crown,
  Info,
  MessageSquare,
  Plus,
  Radio,
  RefreshCw,
  Repeat,
  RotateCcw,
  Save,
  Table,
  Trophy,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { ScoreboardMatrix } from '../components/ScoreboardMatrix';
import { useAppData } from '../context/AppDataContext';
import {
  computeCumulativeTotals,
  computePlayerRoundPoints,
  computeStandings,
  createEmptyPlayerScore,
  getDealInfo,
  getLastPlacePlayerIds,
  getRepeatableRounds,
  getRoundDealerPlayerId,
  recalculateRoundScores,
  resolveEffectiveRoundRule,
  validateRoundScores,
} from '../engine/scoring';
import { useI18n } from '../i18n/I18nContext';
import {
  DeckSize,
  MatchRecord,
  MatchRoundState,
  PlayerRoundScore,
} from '../types/domain';

export const PlayPage: React.FC = () => {
  const {
    route,
    setRoute,
    players,
    games,
    activeDraft,
    liveRemoteMatch,
    rematchPrefill,
    clearRematchPrefill,
    createQuickPlayer,
    startNewMatch,
    updateDraftLocally,
    syncDraftCheckpoint,
    completeAndSaveMatch,
    discardActiveDraft,
    refreshLiveRemoteMatch,
    takeOverRemoteMatch,
  } = useAppData();
  const { t, fmt } = useI18n();

  const playersMap = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const activePlayers = useMemo(() => players.filter((p) => p.active), [players]);

  // --- SETUP FORM STATE ---
  const [selectedGameId, setSelectedGameId] = useState<string>(
    () => rematchPrefill?.gameId || games[0]?.id || 'attekamp'
  );
  const selectedSetupGame = useMemo(
    () => games.find((g) => g.id === selectedGameId) ?? games[0],
    [games, selectedGameId]
  );

  const [selectedDeckSize, setSelectedDeckSize] = useState<DeckSize>(
    () => rematchPrefill?.deckSize || selectedSetupGame?.defaultDeckSize || 60
  );
  const [selectedPlayerIds, setSelectedPlayerIds] = useState<string[]>(() => {
    if (rematchPrefill?.playerIds && rematchPrefill.playerIds.length >= 2) {
      return rematchPrefill.playerIds;
    }
    return activePlayers.slice(0, 4).map((p) => p.id);
  });
  const [initialDealerIdx, setInitialDealerIdx] = useState<number>(
    () => rematchPrefill?.initialDealerIndex ?? 0
  );
  const [quickPlayerName, setQuickPlayerName] = useState('');

  // Sync setup defaults when rematchPrefill arrives
  useEffect(() => {
    if (rematchPrefill) {
      setSelectedGameId(rematchPrefill.gameId);
      setSelectedDeckSize(rematchPrefill.deckSize);
      setSelectedPlayerIds(rematchPrefill.playerIds);
      setInitialDealerIdx(rematchPrefill.initialDealerIndex);
    }
  }, [rematchPrefill]);

  // Update deck default when switching games (unless rematch prefill is active)
  const handleSelectSetupGame = (gid: string) => {
    setSelectedGameId(gid);
    const g = games.find((item) => item.id === gid);
    if (g && !rematchPrefill) {
      setSelectedDeckSize(g.defaultDeckSize);
    }
  };

  // --- ACTIVE MATCH UI STATE ---
  const [openNoteKeys, setOpenNoteKeys] = useState<Record<string, boolean>>({});
  const [showFullMatrix, setShowFullMatrix] = useState(false);
  const [showFinishModal, setShowFinishModal] = useState(false);

  // ============================================================================
  // SPECTATOR VIEW (`route === 'spectate'`)
  // ============================================================================
  if (route === 'spectate') {
    const remoteDraft = liveRemoteMatch?.draft;
    if (!remoteDraft) {
      return (
        <div className="card-surface p-8 text-center space-y-4">
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            Ingen aktivt live-spill funnet i regnearket akkurat nå.
          </p>
          <button onClick={() => setRoute('home')} className="btn-secondary text-sm">
            ← {t.nav.home}
          </button>
        </div>
      );
    }

    return (
      <div className="space-y-5">
        <div
          className="card-surface p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          style={{ backgroundColor: 'var(--accent-brass-soft)' }}
        >
          <div className="space-y-1">
            <div
              className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider"
              style={{ color: 'var(--accent-brass)' }}
            >
              <Radio className="w-3.5 h-3.5" />
              <span>
                {fmt(t.play.spectatorBanner, { name: liveRemoteMatch.scorekeeperName })}
              </span>
            </div>
            <h1 className="font-display text-2xl font-bold">
              {remoteDraft.gameSnapshot.name} ({remoteDraft.deckSize} kort)
            </h1>
          </div>
          <div className="flex items-center gap-2.5">
            <button onClick={refreshLiveRemoteMatch} className="btn-secondary text-sm">
              <RefreshCw className="w-4 h-4" />
              <span>{t.play.refreshLive}</span>
            </button>
            <button
              onClick={async () => {
                if (window.confirm(t.play.takeOverConfirm)) {
                  await takeOverRemoteMatch();
                }
              }}
              className="btn-primary text-sm"
            >
              <UserCheck className="w-4 h-4" />
              <span>{t.home.takeoverBtn}</span>
            </button>
          </div>
        </div>

        <div className="card-surface p-5">
          <ScoreboardMatrix
            game={remoteDraft.gameSnapshot}
            deckSize={remoteDraft.deckSize}
            playerIds={remoteDraft.playerIds}
            playersMap={playersMap}
            rounds={remoteDraft.rounds}
            initialDealerIndex={remoteDraft.initialDealerIndex}
            activeRoundIndex={remoteDraft.currentRoundIndex}
          />
        </div>
      </div>
    );
  }

  // ============================================================================
  // SETUP VIEW (No active draft)
  // ============================================================================
  if (!activeDraft) {
    const deal = getDealInfo(selectedDeckSize, Math.max(2, selectedPlayerIds.length));

    const togglePlayerSelection = (pid: string) => {
      setSelectedPlayerIds((prev) => {
        if (prev.includes(pid)) {
          const next = prev.filter((id) => id !== pid);
          if (initialDealerIdx >= next.length) setInitialDealerIdx(0);
          return next;
        }
        return [...prev, pid];
      });
    };

    const movePlayer = (idx: number, dir: -1 | 1) => {
      const target = idx + dir;
      if (target < 0 || target >= selectedPlayerIds.length) return;
      const copy = [...selectedPlayerIds];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      setSelectedPlayerIds(copy);
    };

    const handleQuickAddPlayer = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!quickPlayerName.trim()) return;
      const created = await createQuickPlayer(quickPlayerName.trim());
      setSelectedPlayerIds((prev) => [...prev, created.id]);
      setQuickPlayerName('');
    };

    const handleStart = async () => {
      if (!selectedSetupGame || selectedPlayerIds.length < 2) return;
      clearRematchPrefill();
      await startNewMatch(
        selectedSetupGame,
        selectedPlayerIds,
        selectedDeckSize,
        initialDealerIdx
      );
    };

    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold">{t.play.setupTitle}</h1>
        </div>

        {/* 1. Choose Game */}
        <section className="card-surface p-5 sm:p-6 space-y-3.5">
          <h2 className="font-display font-bold text-lg">{t.play.chooseGame}</h2>
          <div className="grid sm:grid-cols-2 gap-3">
            {games.map((g) => {
              const isSelected = g.id === selectedSetupGame?.id;
              return (
                <button
                  key={g.id}
                  id={`setup-game-${g.id}`}
                  type="button"
                  onClick={() => handleSelectSetupGame(g.id)}
                  className="text-left p-4 rounded-xl border cursor-pointer transition-all"
                  style={{
                    backgroundColor: isSelected ? 'var(--accent-felt-soft)' : 'var(--bg-elevated)',
                    borderColor: isSelected ? 'var(--accent-felt)' : 'var(--border-hairline)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display font-bold text-base">{g.name}</span>
                    {isSelected && (
                      <CheckCircle2
                        className="w-4 h-4 shrink-0"
                        style={{ color: 'var(--accent-felt)' }}
                      />
                    )}
                  </div>
                  <p
                    className="text-xs mt-1 line-clamp-2"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {g.description}
                  </p>
                  <div
                    className="flex items-center gap-2 mt-2.5 text-[11px] font-semibold"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <span>
                      {g.structure === 'fixed'
                        ? fmt(t.games.fixedRounds, { n: g.rounds.length })
                        : t.games.openRounds}
                    </span>
                    <span>·</span>
                    <span>
                      {g.winCondition === 'lowest' ? t.games.lowestWins : t.games.highestWins}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* 2. Choose Card Deck (52 vs 60) */}
        <section className="card-surface p-5 sm:p-6 space-y-3.5">
          <h2 className="font-display font-bold text-lg">{t.play.chooseDeck}</h2>
          <div className="grid sm:grid-cols-2 gap-3">
            {([52, 60] as DeckSize[]).map((size) => {
              const active = selectedDeckSize === size;
              return (
                <button
                  key={size}
                  id={`setup-deck-${size}`}
                  type="button"
                  onClick={() => setSelectedDeckSize(size)}
                  className="text-left p-4 rounded-xl border cursor-pointer transition-all"
                  style={{
                    backgroundColor: active ? 'var(--accent-felt-soft)' : 'var(--bg-elevated)',
                    borderColor: active ? 'var(--accent-felt)' : 'var(--border-hairline)',
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display font-bold text-base">
                      {size === 52 ? t.play.deck52 : t.play.deck60}
                    </span>
                    {active && (
                      <CheckCircle2
                        className="w-4 h-4 shrink-0"
                        style={{ color: 'var(--accent-felt)' }}
                      />
                    )}
                  </div>
                  <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
                    {size === 52 ? t.play.deck52Sub : t.play.deck60Sub}
                  </p>
                </button>
              );
            })}
          </div>

          {selectedPlayerIds.length >= 2 && (
            <div
              className="text-xs px-3.5 py-2.5 rounded-xl flex flex-wrap items-center gap-2 font-medium"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              <Info className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-felt)' }} />
              <span>
                <strong>{selectedPlayerIds.length} spillere:</strong>{' '}
                {fmt(t.play.cardsDealSummary, { perPlayer: deal.cardsPerPlayer })} ·{' '}
                {deal.leftoverCards === 0
                  ? t.play.evenDealSummary
                  : fmt(t.play.leftoverSummary, { leftover: deal.leftoverCards })}
              </span>
            </div>
          )}
        </section>

        {/* 3. Players & Clockwise Table Order */}
        <section className="card-surface p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="font-display font-bold text-lg">{t.play.choosePlayers}</h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              {t.play.seatingHint}
            </p>
          </div>

          {/* Available Roster Chips */}
          <div className="flex flex-wrap gap-2">
            {activePlayers.map((p) => {
              const isPicked = selectedPlayerIds.includes(p.id);
              return (
                <button
                  key={p.id}
                  id={`setup-player-toggle-${p.id}`}
                  type="button"
                  onClick={() => togglePlayerSelection(p.id)}
                  className="px-3 py-1.5 rounded-xl text-sm font-medium border flex items-center gap-1.5 cursor-pointer transition-all"
                  style={{
                    backgroundColor: isPicked ? 'var(--accent-felt)' : 'var(--bg-elevated)',
                    color: isPicked ? 'var(--accent-felt-text)' : 'var(--text-primary)',
                    borderColor: isPicked ? 'var(--accent-felt)' : 'var(--border-hairline)',
                  }}
                >
                  <span>{p.avatar}</span>
                  <span>{p.name}</span>
                  {isPicked && <Check className="w-3.5 h-3.5" />}
                </button>
              );
            })}
          </div>

          {/* Quick Add New Player Inline */}
          <form onSubmit={handleQuickAddPlayer} className="flex gap-2">
            <input
              id="setup-quick-player-input"
              type="text"
              value={quickPlayerName}
              onChange={(e) => setQuickPlayerName(e.target.value)}
              placeholder={t.play.playerNamePlaceholder}
              className="input-field text-sm"
            />
            <button
              id="setup-quick-player-add-btn"
              type="submit"
              disabled={!quickPlayerName.trim()}
              className="btn-secondary text-sm shrink-0"
            >
              <UserPlus className="w-4 h-4" />
              <span>{t.play.addBtn}</span>
            </button>
          </form>

          {/* Selected Seating Order & Starting Dealer */}
          {selectedPlayerIds.length > 0 && (
            <div className="space-y-2 pt-2">
              {selectedPlayerIds.map((pid, idx) => {
                const p = playersMap.get(pid);
                const isFirstDealer = initialDealerIdx === idx;
                return (
                  <div
                    key={pid}
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      borderColor: isFirstDealer
                        ? 'var(--accent-brass)'
                        : 'var(--border-hairline)',
                    }}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="font-mono-num text-xs font-bold w-6 h-6 rounded-lg flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: 'var(--bg-subtle)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        {idx + 1}
                      </span>
                      <span className="text-lg">{p?.avatar}</span>
                      <span className="font-semibold truncate">{p?.name || pid}</span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setInitialDealerIdx(idx)}
                        className="text-xs px-2.5 py-1 rounded-lg font-semibold cursor-pointer transition-colors"
                        style={{
                          backgroundColor: isFirstDealer
                            ? 'var(--accent-brass-soft)'
                            : 'var(--bg-subtle)',
                          color: isFirstDealer
                            ? 'var(--accent-brass)'
                            : 'var(--text-muted)',
                        }}
                      >
                        🃏 {t.play.selectFirstDealer}
                      </button>
                      <button
                        type="button"
                        onClick={() => movePlayer(idx, -1)}
                        disabled={idx === 0}
                        className="btn-ghost p-1.5 disabled:opacity-30"
                        aria-label="Move up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => movePlayer(idx, 1)}
                        disabled={idx === selectedPlayerIds.length - 1}
                        className="btn-ghost p-1.5 disabled:opacity-30"
                        aria-label="Move down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {selectedPlayerIds.length < 2 && (
            <p className="text-xs" style={{ color: 'var(--suit-red)' }}>
              {t.play.minPlayersHint}
            </p>
          )}
        </section>

        <div className="flex justify-end">
          <button
            id="setup-start-match-btn"
            type="button"
            disabled={!selectedSetupGame || selectedPlayerIds.length < 2}
            onClick={handleStart}
            className="btn-primary text-base px-6 py-3.5 w-full sm:w-auto"
          >
            <span>{t.play.startGameBtn}</span>
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      </div>
    );
  }

  // ============================================================================
  // ACTIVE SCORING / EDITING VIEW (`activeDraft !== null`)
  // ============================================================================
  const game = activeDraft.gameSnapshot;
  const rIdx = Math.min(activeDraft.currentRoundIndex, activeDraft.rounds.length - 1);
  const currentRound = activeDraft.rounds[rIdx];

  const { baseRound, effectiveRule, repeatedSource } = resolveEffectiveRoundRule(
    game,
    rIdx,
    currentRound.repeatedFromRoundId
  );

  const repeatableChoices =
    baseRound.inputMode === 'repeat_previous' ? getRepeatableRounds(game, rIdx) : [];

  const lastPlaceIds =
    baseRound.inputMode === 'repeat_previous'
      ? getLastPlacePlayerIds(activeDraft.playerIds, activeDraft.rounds, rIdx, game.winCondition)
      : [];
  const lastPlaceNames = lastPlaceIds
    .map((id) => playersMap.get(id)?.name || id)
    .join(' & ');

  const deal = getDealInfo(activeDraft.deckSize, activeDraft.playerIds.length);
  const validation = validateRoundScores(
    effectiveRule,
    currentRound,
    activeDraft.playerIds,
    activeDraft.deckSize
  );

  const currentDealerId = getRoundDealerPlayerId(
    activeDraft.playerIds,
    activeDraft.initialDealerIndex,
    rIdx,
    currentRound.dealerOverridePlayerId
  );
  const currentDealer = playersMap.get(currentDealerId);

  const runningTotals = computeCumulativeTotals(activeDraft.playerIds, activeDraft.rounds);
  const liveStandings = computeStandings(
    activeDraft.playerIds,
    runningTotals,
    game.winCondition
  );
  const standingByPlayer = new Map(liveStandings.map((s) => [s.playerId, s]));

  const updateCurrentRound = (updater: (r: MatchRoundState) => MatchRoundState) => {
    const nextRounds = [...activeDraft.rounds];
    const updated = recalculateRoundScores(game, updater(currentRound), activeDraft.playerIds);
    nextRounds[rIdx] = updated;
    updateDraftLocally({
      ...activeDraft,
      rounds: nextRounds,
    });
  };

  const updatePlayerEntry = (
    playerId: string,
    patch: Partial<PlayerRoundScore>
  ) => {
    updateCurrentRound((r) => {
      const prev = r.scores[playerId] ?? createEmptyPlayerScore(effectiveRule);
      const merged: PlayerRoundScore = { ...prev, ...patch };
      merged.points = computePlayerRoundPoints(effectiveRule, merged);
      return {
        ...r,
        scores: {
          ...r.scores,
          [playerId]: merged,
        },
      };
    });
  };

  const handleSelectRepeatedRound = (sourceRoundId: string) => {
    const nextRounds = [...activeDraft.rounds];
    const { effectiveRule: newEffective } = resolveEffectiveRoundRule(game, rIdx, sourceRoundId);
    const resetScores: Record<string, PlayerRoundScore> = {};
    for (const pid of activeDraft.playerIds) {
      const prevNote = currentRound.scores[pid]?.note;
      resetScores[pid] = {
        ...createEmptyPlayerScore(newEffective),
        note: prevNote,
      };
    }
    nextRounds[rIdx] = recalculateRoundScores(
      game,
      {
        ...currentRound,
        repeatedFromRoundId: sourceRoundId,
        scores: resetScores,
      },
      activeDraft.playerIds
    );
    const nextDraft = { ...activeDraft, rounds: nextRounds };
    updateDraftLocally(nextDraft);
    syncDraftCheckpoint(nextDraft, false);
  };

  const handleCycleDealer = () => {
    const currIdx = activeDraft.playerIds.indexOf(currentDealerId);
    const nextPid = activeDraft.playerIds[(currIdx + 1) % activeDraft.playerIds.length];
    updateCurrentRound((r) => ({
      ...r,
      dealerOverridePlayerId: nextPid,
    }));
  };

  const goToRound = async (targetIdx: number) => {
    if (targetIdx < 0 || targetIdx >= activeDraft.rounds.length) return;
    const nextDraft = {
      ...activeDraft,
      currentRoundIndex: targetIdx,
    };
    updateDraftLocally(nextDraft);
    await syncDraftCheckpoint(nextDraft, true);
  };

  const handleAddOpenRound = async () => {
    const newIndex = activeDraft.rounds.length;
    const templateRound = game.rounds[0];
    const newRoundState: MatchRoundState = {
      roundIndex: newIndex,
      roundId: `${templateRound.id}_${newIndex + 1}`,
      roundName: `${templateRound.name} ${newIndex + 1}`,
      scores: Object.fromEntries(
        activeDraft.playerIds.map((pid) => [pid, createEmptyPlayerScore(templateRound)])
      ),
    };
    const nextDraft = {
      ...activeDraft,
      rounds: [...activeDraft.rounds, newRoundState],
      currentRoundIndex: newIndex,
    };
    updateDraftLocally(nextDraft);
    await syncDraftCheckpoint(nextDraft, true);
  };

  const buildCompletedMatchRecord = (): MatchRecord => {
    const now = new Date().toISOString();
    const totals = computeCumulativeTotals(activeDraft.playerIds, activeDraft.rounds);
    const standings = computeStandings(activeDraft.playerIds, totals, game.winCondition);
    const winnerIds = standings.filter((s) => s.isWinner).map((s) => s.playerId);

    return {
      id: activeDraft.id,
      gameId: activeDraft.gameId,
      gameName: game.name,
      deckSize: activeDraft.deckSize,
      startedAt: activeDraft.startedAt,
      finishedAt: activeDraft.editingExistingMatchId ? activeDraft.startedAt : now,
      updatedAt: now,
      playerIds: activeDraft.playerIds,
      initialDealerIndex: activeDraft.initialDealerIndex,
      finalScores: totals,
      winnerIds,
      notes: activeDraft.matchNote,
      rounds: activeDraft.rounds,
      gameSnapshot: game,
    };
  };

  const isLastRound =
    game.structure === 'fixed' && rIdx === activeDraft.rounds.length - 1;

  return (
    <div className="space-y-5">
      {/* Editing Historical Match Notice */}
      {activeDraft.editingExistingMatchId && (
        <div
          className="px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between"
          style={{
            backgroundColor: 'var(--accent-brass-soft)',
            color: 'var(--accent-brass)',
          }}
        >
          <span>✏️ {t.play.editingMatchBanner}</span>
          <button
            onClick={discardActiveDraft}
            className="underline cursor-pointer font-bold"
          >
            {t.games.cancel}
          </button>
        </div>
      )}

      {/* Top Match Bar & Round Stepper */}
      <div className="card-surface p-4 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-xl sm:text-2xl font-bold leading-none">
                {game.name}
              </h1>
              <span
                className="text-xs font-semibold px-2 py-0.5 rounded-md"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                {activeDraft.deckSize} kort · {deal.cardsPerPlayer}/spiller
                {deal.leftoverCards > 0 ? ` (+${deal.leftoverCards} rest)` : ''}
              </span>
            </div>
          </div>

          <button
            id="play-toggle-matrix-btn"
            type="button"
            onClick={() => setShowFullMatrix((v) => !v)}
            className="btn-secondary text-xs py-1.5 px-3"
          >
            <Table className="w-3.5 h-3.5" />
            <span>{t.play.fullScoreboard}</span>
          </button>
        </div>

        {/* Horizontal Round Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {activeDraft.rounds.map((r, idx) => {
            const active = idx === rIdx;
            const hasNonZero = activeDraft.playerIds.some(
              (pid) => (r.scores[pid]?.points ?? 0) !== 0 || (r.scores[pid]?.rawCount ?? 0) !== 0
            );
            return (
              <button
                key={`${r.roundId}_${idx}`}
                id={`round-tab-${idx}`}
                type="button"
                onClick={() => goToRound(idx)}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 cursor-pointer border transition-all flex items-center gap-1.5"
                style={{
                  backgroundColor: active ? 'var(--accent-felt)' : 'var(--bg-elevated)',
                  color: active ? 'var(--accent-felt-text)' : 'var(--text-secondary)',
                  borderColor: active ? 'var(--accent-felt)' : 'var(--border-hairline)',
                }}
              >
                <span className="font-mono-num">{idx + 1}.</span>
                <span>{r.roundName}</span>
                {hasNonZero && !active && (
                  <span
                    className="w-1.5 h-1.5 rounded-full"
                    style={{ backgroundColor: 'var(--accent-felt)' }}
                  />
                )}
              </button>
            );
          })}

          {game.structure === 'open' && (
            <button
              id="play-add-open-round-btn"
              type="button"
              onClick={handleAddOpenRound}
              className="btn-secondary text-xs py-1.5 px-3 shrink-0"
            >
              {t.play.addOpenRound}
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Full Scoreboard Matrix */}
      {showFullMatrix && (
        <div className="card-surface p-4 sm:p-5">
          <ScoreboardMatrix
            game={game}
            deckSize={activeDraft.deckSize}
            playerIds={activeDraft.playerIds}
            playersMap={playersMap}
            rounds={activeDraft.rounds}
            initialDealerIndex={activeDraft.initialDealerIndex}
            activeRoundIndex={rIdx}
            onSelectRound={(idx) => goToRound(idx)}
          />
        </div>
      )}

      {/* Active Round Header, Dealer Badge, R7 Picker & Soft Validation */}
      <div className="card-surface p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--accent-felt)' }}>
              {t.play.roundLabel} {rIdx + 1}{' '}
              {game.structure === 'fixed' ? `${t.play.ofRounds} ${activeDraft.rounds.length}` : ''}
            </div>
            <h2 className="font-display text-2xl font-bold flex items-center gap-2 flex-wrap">
              <span>{baseRound.name}</span>
              {repeatedSource && (
                <span
                  className="text-xs font-sans font-semibold px-2.5 py-1 rounded-lg inline-flex items-center gap-1"
                  style={{
                    backgroundColor: 'var(--accent-brass-soft)',
                    color: 'var(--accent-brass)',
                  }}
                >
                  <Repeat className="w-3.5 h-3.5" />
                  {t.play.repeatingBadge}: {repeatedSource.name}
                </span>
              )}
            </h2>
            {(repeatedSource?.description || baseRound.description) && (
              <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                {repeatedSource
                  ? `${repeatedSource.description} (${t.play.earlierScoresUntouched})`
                  : baseRound.description}
              </p>
            )}
          </div>

          {/* Dealer ("Giver") Rotation Pill */}
          {currentDealer && (
            <div
              className="flex items-center gap-2 px-3.5 py-2 rounded-xl border shrink-0 self-start"
              style={{
                backgroundColor: 'var(--accent-brass-soft)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <span className="text-base">🃏</span>
              <div className="text-xs">
                <div className="font-medium" style={{ color: 'var(--text-muted)' }}>
                  {t.play.dealerLabel}
                </div>
                <div className="font-bold text-sm" style={{ color: 'var(--text-primary)' }}>
                  {currentDealer.avatar} {currentDealer.name}
                </div>
              </div>
              <button
                id="play-cycle-dealer-btn"
                type="button"
                onClick={handleCycleDealer}
                className="btn-ghost text-[11px] px-2 py-1 ml-1"
                title={t.play.changeDealer}
              >
                <RefreshCw className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>

        {/* Åttekamp R7 ("Valgfri runde") Repeat Selector */}
        {baseRound.inputMode === 'repeat_previous' && (
          <div
            className="p-4 rounded-xl border space-y-3"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-strong)',
            }}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <div className="text-sm font-bold flex items-center gap-1.5">
                <Repeat className="w-4 h-4" style={{ color: 'var(--accent-felt)' }} />
                <span>{t.play.repeatPickerTitle}</span>
              </div>
              {lastPlaceNames && (
                <span
                  className="text-xs font-semibold px-2.5 py-1 rounded-lg"
                  style={{
                    backgroundColor: 'var(--accent-brass-soft)',
                    color: 'var(--accent-brass)',
                  }}
                >
                  🎯 {fmt(t.play.lastPlacePicksHint, { names: lastPlaceNames })}
                </span>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {repeatableChoices.map((choice, cIdx) => {
                const isChosen = currentRound.repeatedFromRoundId === choice.id;
                return (
                  <button
                    key={choice.id}
                    id={`repeat-choice-${choice.id}`}
                    type="button"
                    onClick={() => handleSelectRepeatedRound(choice.id)}
                    className="px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer transition-all"
                    style={{
                      backgroundColor: isChosen ? 'var(--accent-felt)' : 'var(--bg-surface)',
                      color: isChosen ? 'var(--accent-felt-text)' : 'var(--text-primary)',
                      borderColor: isChosen ? 'var(--accent-felt)' : 'var(--border-hairline)',
                    }}
                  >
                    R{cIdx + 1}: {choice.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Soft Validation Live Bar */}
        {validation.status !== 'none' && (
          <div
            id="round-validation-banner"
            className="px-3.5 py-2.5 rounded-xl text-xs font-semibold flex flex-col sm:flex-row sm:items-center justify-between gap-1.5"
            style={{
              backgroundColor:
                validation.status === 'exact' ? 'var(--status-ok-bg)' : 'var(--status-warn-bg)',
              color:
                validation.status === 'exact' ? 'var(--status-ok)' : 'var(--status-warn)',
            }}
          >
            <div className="flex items-center gap-2">
              {validation.status === 'exact' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              <span>
                {validation.status === 'exact'
                  ? fmt(t.play.validationExact, {
                      actual: validation.actual,
                      expected: validation.expected,
                      unit: validation.unitLabel,
                    })
                  : fmt(t.play.validationMismatch, {
                      actual: validation.actual,
                      expected: validation.expected,
                      unit: validation.unitLabel,
                      diff: validation.diff > 0 ? `+${validation.diff}` : validation.diff,
                    })}
              </span>
            </div>
            {validation.leftoverExplainsDiff && (
              <span className="text-[11px] opacity-90">
                💡{' '}
                {fmt(t.play.validationLeftoverHint, {
                  leftover: validation.leftoverCards,
                  missing: validation.expected - validation.actual,
                })}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Player Score Entry Cards */}
      <div className="grid md:grid-cols-2 gap-3.5">
        {activeDraft.playerIds.map((pid) => {
          const p = playersMap.get(pid);
          const entry = currentRound.scores[pid] ?? createEmptyPlayerScore(effectiveRule);
          const standing = standingByPlayer.get(pid);
          const isDealer = pid === currentDealerId;
          const noteKey = `${rIdx}_${pid}`;
          const showNoteInput = openNoteKeys[noteKey] || Boolean(entry.note);

          const isDirectMode =
            effectiveRule.inputMode === 'direct' || Boolean(entry.useDirectOverride);

          return (
            <div
              key={pid}
              id={`player-score-card-${pid}`}
              className="card-surface p-4 space-y-3"
            >
              {/* Player Header + Live Total */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-9 h-9 rounded-xl flex items-center justify-center text-lg shrink-0"
                    style={{ backgroundColor: 'var(--bg-subtle)' }}
                  >
                    {p?.avatar || '♠️'}
                  </span>
                  <div className="min-w-0">
                    <div className="font-bold text-base truncate flex items-center gap-1.5">
                      <span>{p?.name || pid}</span>
                      {isDealer && (
                        <span
                          className="text-[10px] px-1.5 py-0.5 rounded font-semibold"
                          style={{
                            backgroundColor: 'var(--accent-brass-soft)',
                            color: 'var(--accent-brass)',
                          }}
                        >
                          🃏 {t.play.dealerLabel}
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-mono-num" style={{ color: 'var(--text-muted)' }}>
                      #{standing?.rank} · Totalt: <strong>{standing?.total ?? 0}p</strong>
                    </div>
                  </div>
                </div>

                {/* Computed Points Pill for This Round */}
                <div className="text-right shrink-0">
                  <div
                    className="font-mono-num font-bold text-lg px-2.5 py-1 rounded-xl"
                    style={{
                      backgroundColor:
                        entry.points < 0
                          ? 'var(--status-ok-bg)'
                          : entry.points > 0
                          ? 'var(--bg-subtle)'
                          : 'transparent',
                      color:
                        entry.points < 0
                          ? 'var(--status-ok)'
                          : 'var(--text-primary)',
                    }}
                  >
                    {entry.points > 0 ? `+${entry.points}` : entry.points}p
                  </div>
                </div>
              </div>

              {/* Input Controls by Effective Rule Mode */}
              {isDirectMode ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      updatePlayerEntry(pid, {
                        directPoints: (entry.directPoints ?? 0) - 5,
                      })
                    }
                    className="stepper-btn text-xs font-mono-num"
                  >
                    -5
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updatePlayerEntry(pid, {
                        directPoints: (entry.directPoints ?? 0) - 1,
                      })
                    }
                    className="stepper-btn"
                  >
                    −
                  </button>
                  <input
                    id={`score-direct-input-${pid}`}
                    type="number"
                    value={entry.directPoints ?? 0}
                    onChange={(e) =>
                      updatePlayerEntry(pid, {
                        directPoints: e.target.value === '' ? 0 : Number(e.target.value),
                      })
                    }
                    className="input-field text-center font-mono-num font-bold text-lg"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      updatePlayerEntry(pid, {
                        directPoints: (entry.directPoints ?? 0) + 1,
                      })
                    }
                    className="stepper-btn"
                  >
                    +
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updatePlayerEntry(pid, {
                        directPoints: (entry.directPoints ?? 0) + 5,
                      })
                    }
                    className="stepper-btn text-xs font-mono-num"
                  >
                    +5
                  </button>
                </div>
              ) : effectiveRule.inputMode === 'count' ? (
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 flex-1">
                    <button
                      id={`score-minus-${pid}`}
                      type="button"
                      onClick={() =>
                        updatePlayerEntry(pid, {
                          rawCount: Math.max(0, (entry.rawCount ?? 0) - 1),
                        })
                      }
                      className="stepper-btn"
                    >
                      −
                    </button>
                    <div className="flex-1 relative">
                      <input
                        id={`score-count-input-${pid}`}
                        type="number"
                        min={0}
                        value={entry.rawCount ?? 0}
                        onChange={(e) =>
                          updatePlayerEntry(pid, {
                            rawCount: e.target.value === '' ? 0 : Number(e.target.value),
                          })
                        }
                        className="input-field text-center font-mono-num font-bold text-lg"
                      />
                    </div>
                    <button
                      id={`score-plus-${pid}`}
                      type="button"
                      onClick={() =>
                        updatePlayerEntry(pid, {
                          rawCount: (entry.rawCount ?? 0) + 1,
                        })
                      }
                      className="stepper-btn"
                    >
                      +
                    </button>
                  </div>
                  <div className="text-xs font-medium shrink-0" style={{ color: 'var(--text-muted)' }}>
                    {effectiveRule.unitLabel} (×{effectiveRule.multiplier ?? 1})
                  </div>
                </div>
              ) : effectiveRule.inputMode === 'multi' ? (
                <div className="grid grid-cols-2 gap-2.5">
                  {(effectiveRule.multiFields ?? []).map((field) => {
                    const val = entry.multiValues?.[field.id] ?? 0;
                    const setFieldVal = (nextVal: number) => {
                      updatePlayerEntry(pid, {
                        multiValues: {
                          ...(entry.multiValues ?? {}),
                          [field.id]: Math.max(0, nextVal),
                        },
                      });
                    };
                    return (
                      <div
                        key={field.id}
                        className="p-2.5 rounded-xl border space-y-1.5"
                        style={{
                          backgroundColor: 'var(--bg-elevated)',
                          borderColor: 'var(--border-hairline)',
                        }}
                      >
                        <div
                          className="text-[11px] font-semibold flex justify-between"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          <span>{field.label}</span>
                          <span>×{field.multiplier}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setFieldVal(val - 1)}
                            className="stepper-btn !w-8 !h-8 !text-base"
                          >
                            −
                          </button>
                          <input
                            id={`score-multi-${pid}-${field.id}`}
                            type="number"
                            min={0}
                            value={val}
                            onChange={(e) =>
                              setFieldVal(e.target.value === '' ? 0 : Number(e.target.value))
                            }
                            className="input-field !py-1 !px-2 text-center font-mono-num font-bold text-base"
                          />
                          <button
                            type="button"
                            onClick={() => setFieldVal(val + 1)}
                            className="stepper-btn !w-8 !h-8 !text-base"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : null}

              {/* Footer Row: Direct Override Toggle & Player Note */}
              <div className="flex items-center justify-between pt-1">
                {effectiveRule.inputMode !== 'direct' ? (
                  <button
                    type="button"
                    onClick={() =>
                      updatePlayerEntry(pid, {
                        useDirectOverride: !entry.useDirectOverride,
                        directPoints: entry.points,
                      })
                    }
                    className="text-[11px] font-medium underline cursor-pointer"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {entry.useDirectOverride ? t.play.useFormula : t.play.overrideDirect}
                  </button>
                ) : (
                  <span />
                )}

                <button
                  type="button"
                  onClick={() =>
                    setOpenNoteKeys((prev) => ({ ...prev, [noteKey]: !prev[noteKey] }))
                  }
                  className="text-xs flex items-center gap-1 cursor-pointer"
                  style={{
                    color: entry.note ? 'var(--accent-brass)' : 'var(--text-muted)',
                  }}
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>{t.play.addNote}</span>
                </button>
              </div>

              {showNoteInput && (
                <input
                  type="text"
                  value={entry.note || ''}
                  onChange={(e) => updatePlayerEntry(pid, { note: e.target.value })}
                  placeholder={t.play.playerNotePlaceholder}
                  className="input-field text-xs !py-1.5"
                />
              )}
            </div>
          );
        })}
      </div>

      {/* Round-level Note Input */}
      <div className="card-surface p-4">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-4 h-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
          <input
            id="round-note-input"
            type="text"
            value={currentRound.roundNote || ''}
            onChange={(e) =>
              updateCurrentRound((r) => ({ ...r, roundNote: e.target.value }))
            }
            placeholder={t.play.roundNotePlaceholder}
            className="input-field text-xs !py-2"
          />
        </div>
      </div>

      {/* Bottom Round Navigation & Finish CTA */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <button
          id="play-prev-round-btn"
          type="button"
          disabled={rIdx === 0}
          onClick={() => goToRound(rIdx - 1)}
          className="btn-secondary text-sm"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>{t.play.prevRound}</span>
        </button>

        <div className="flex items-center gap-2.5">
          {game.structure === 'open' && (
            <button
              type="button"
              onClick={handleAddOpenRound}
              className="btn-secondary text-sm"
            >
              <Plus className="w-4 h-4" />
              <span>{t.play.nextRound}</span>
            </button>
          )}

          {!isLastRound && rIdx < activeDraft.rounds.length - 1 && (
            <button
              id="play-next-round-btn"
              type="button"
              onClick={() => goToRound(rIdx + 1)}
              className="btn-primary text-sm"
            >
              <span>{t.play.nextRound}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          )}

          {(isLastRound || game.structure === 'open' || activeDraft.editingExistingMatchId) && (
            <button
              id="play-open-finish-modal-btn"
              type="button"
              onClick={() => setShowFinishModal(true)}
              className="btn-primary text-sm px-5"
            >
              <Trophy className="w-4 h-4" />
              <span>
                {activeDraft.editingExistingMatchId
                  ? t.play.saveEditedMatchBtn
                  : t.play.finishMatchBtn}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Finish & Rematch Modal */}
      {showFinishModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="card-surface max-w-lg w-full p-6 space-y-5 max-h-[90dvh] overflow-y-auto">
            <div className="text-center space-y-1.5">
              <div
                className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center"
                style={{
                  backgroundColor: 'var(--accent-brass-soft)',
                  color: 'var(--accent-brass)',
                }}
              >
                <Crown className="w-6 h-6" />
              </div>
              <h2 className="font-display text-2xl font-bold">{t.play.finishModalTitle}</h2>
              <p className="text-xs font-semibold" style={{ color: 'var(--accent-felt)' }}>
                {liveStandings.filter((s) => s.isWinner).length > 1
                  ? t.play.sharedVictory
                  : t.play.winnerLabel}
                :{' '}
                {liveStandings
                  .filter((s) => s.isWinner)
                  .map((s) => playersMap.get(s.playerId)?.name || s.playerId)
                  .join(' & ')}
              </p>
            </div>

            {/* Final Standings List */}
            <div className="space-y-2">
              {liveStandings.map((st) => {
                const p = playersMap.get(st.playerId);
                return (
                  <div
                    key={st.playerId}
                    className="flex items-center justify-between px-4 py-2.5 rounded-xl"
                    style={{
                      backgroundColor: st.isWinner
                        ? 'var(--accent-felt-soft)'
                        : 'var(--bg-subtle)',
                    }}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono-num font-bold text-sm w-5">#{st.rank}</span>
                      <span>{p?.avatar}</span>
                      <span className="font-bold">{p?.name || st.playerId}</span>
                      {st.isWinner && (
                        <Trophy
                          className="w-4 h-4"
                          style={{ color: 'var(--accent-brass)' }}
                        />
                      )}
                    </div>
                    <span className="font-mono-num font-bold text-base">{st.total}p</span>
                  </div>
                );
              })}
            </div>

            {/* Match Summary Note */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold block" style={{ color: 'var(--text-secondary)' }}>
                {t.play.matchNoteLabel}
              </label>
              <input
                id="finish-match-note-input"
                type="text"
                value={activeDraft.matchNote || ''}
                onChange={(e) =>
                  updateDraftLocally({ ...activeDraft, matchNote: e.target.value })
                }
                placeholder={t.play.matchNotePlaceholder}
                className="input-field text-sm"
              />
            </div>

            {/* Save Actions */}
            <div className="space-y-2.5 pt-1">
              {!activeDraft.editingExistingMatchId && (
                <button
                  id="finish-save-and-rematch-btn"
                  type="button"
                  onClick={async () => {
                    const record = buildCompletedMatchRecord();
                    setShowFinishModal(false);
                    await completeAndSaveMatch(record, true);
                  }}
                  className="btn-primary w-full py-3"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>{t.play.saveAndRematch}</span>
                </button>
              )}

              <button
                id="finish-save-and-close-btn"
                type="button"
                onClick={async () => {
                  const record = buildCompletedMatchRecord();
                  setShowFinishModal(false);
                  await completeAndSaveMatch(record, false);
                }}
                className={
                  activeDraft.editingExistingMatchId
                    ? 'btn-primary w-full py-3'
                    : 'btn-secondary w-full py-2.5'
                }
              >
                <Save className="w-4 h-4" />
                <span>{t.play.saveAndClose}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowFinishModal(false)}
                className="btn-ghost w-full text-xs"
              >
                {t.games.cancel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
