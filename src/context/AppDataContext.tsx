import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { generateDemoDataset } from '../engine/presets';
import {
  ActiveMatchDraft,
  DeckSize,
  GameDefinition,
  LiveRemoteMatch,
  MatchRecord,
  Player,
} from '../types/domain';
import { createInitialMatchDraft } from '../engine/scoring';
import {
  AuthSession,
  clearSavedAuthSession,
  isSessionExpiringSoon,
  loadSavedAuthSession,
  openGoogleSpreadsheetPicker,
  requestGoogleTokenOnGesture,
} from '../storage/googleAuth';
import {
  appendCompletedMatchToSheet,
  clearActiveMatchCheckpoint,
  createFamilySpreadsheet,
  deleteGameFromSheet,
  ensureSpreadsheetInitialized,
  fetchActiveRemoteMatchOnly,
  loadSpreadsheetSnapshot,
  replaceOrDeleteMatchInSheet,
  upsertGameInSheet,
  upsertPlayerInSheet,
  writeActiveMatchCheckpoint,
} from '../storage/googleSheetsProvider';
import {
  clearAllLocalData,
  exportBackupJson,
  getDeviceLabel,
  getOrCreateDeviceId,
  loadActiveDraft,
  loadGoogleConfig,
  loadLocalSnapshot,
  loadPendingQueue,
  loadStorageMode,
  parseBackupJson,
  saveActiveDraft,
  saveGoogleConfig,
  saveLocalSnapshot,
  savePendingQueue,
  saveStorageMode,
  setDeviceLabel,
} from '../storage/localProvider';
import { GoogleConfig, PendingSyncOperation, StorageMode } from '../storage/types';

export type AppRoute = 'home' | 'play' | 'spectate' | 'stats' | 'games' | 'players' | 'settings';

interface AppDataContextValue {
  route: AppRoute;
  setRoute: (r: AppRoute) => void;
  storageMode: StorageMode;
  googleConfig: GoogleConfig;
  authSession: AuthSession | null;
  tokenExpiringSoon: boolean;
  isSyncing: boolean;
  syncError: string | null;
  pendingQueueCount: number;
  deviceId: string;
  deviceLabel: string;
  updateDeviceLabel: (label: string) => void;

  players: Player[];
  games: GameDefinition[];
  matches: MatchRecord[];
  activeDraft: ActiveMatchDraft | null;
  liveRemoteMatch: LiveRemoteMatch | null;

  // Rematch prefill state
  rematchPrefill: { gameId: string; playerIds: string[]; deckSize: DeckSize; initialDealerIndex: number } | null;
  clearRematchPrefill: () => void;

  // Player actions
  upsertPlayer: (player: Player) => Promise<void>;
  createQuickPlayer: (name: string) => Promise<Player>;

  // Game actions
  upsertGame: (game: GameDefinition) => Promise<void>;
  deleteGame: (gameId: string) => Promise<void>;

  // Active Match & Scoring actions
  startNewMatch: (game: GameDefinition, playerIds: string[], deckSize: DeckSize, initialDealerIndex: number) => Promise<void>;
  updateDraftLocally: (nextDraft: ActiveMatchDraft) => void;
  syncDraftCheckpoint: (draftToSync?: ActiveMatchDraft, onGestureRefreshIfNeeded?: boolean) => Promise<void>;
  discardActiveDraft: () => Promise<void>;
  completeAndSaveMatch: (
    matchRecord: MatchRecord,
    rematchAfter?: boolean
  ) => Promise<void>;
  startEditingSavedMatch: (match: MatchRecord) => void;
  deleteMatch: (matchId: string) => Promise<void>;
  triggerRematchFromHistory: (match: MatchRecord) => void;

  // Spectator & Takeover
  refreshLiveRemoteMatch: () => Promise<void>;
  takeOverRemoteMatch: () => Promise<void>;

  // Google Auth & Sheet Setup
  updateGoogleConfig: (cfg: GoogleConfig) => void;
  signInWithGoogleOnGesture: () => Promise<AuthSession>;
  signOutGoogle: () => void;
  createNewFamilySheetOnGesture: (title?: string) => Promise<void>;
  pickSharedFamilySheetOnGesture: () => Promise<void>;
  switchToLocalMode: () => void;
  syncFromGoogleNowOnGesture: () => Promise<void>;

  // Demo & Backup
  loadSampleData: () => Promise<void>;
  downloadJsonBackup: () => void;
  restoreJsonBackup: (jsonText: string) => Promise<void>;
  resetLocalData: () => void;
}

const AppDataContext = createContext<AppDataContextValue | null>(null);

const QUICK_COLORS = ['#1E4D38', '#B8372B', '#A86F14', '#235789', '#7A3E65', '#2D6A4F'];
const QUICK_AVATARS = ['♠️', '♥️', '♣️', '♦️', '👑', '🦊', '🦉', '🌲'];

export const AppDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [route, setRoute] = useState<AppRoute>('home');
  const [storageMode, setStorageModeState] = useState<StorageMode>(() => loadStorageMode());
  const [googleConfig, setGoogleConfigState] = useState<GoogleConfig>(() => loadGoogleConfig());
  const [authSession, setAuthSession] = useState<AuthSession | null>(() => loadSavedAuthSession());

  const initialSnap = loadLocalSnapshot();
  const [players, setPlayers] = useState<Player[]>(initialSnap.players);
  const [games, setGames] = useState<GameDefinition[]>(initialSnap.games);
  const [matches, setMatches] = useState<MatchRecord[]>(initialSnap.matches);
  const [activeDraft, setActiveDraft] = useState<ActiveMatchDraft | null>(() => loadActiveDraft());
  const [liveRemoteMatch, setLiveRemoteMatch] = useState<LiveRemoteMatch | null>(null);
  const [pendingQueue, setPendingQueue] = useState<PendingSyncOperation[]>(() => loadPendingQueue());

  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [rematchPrefill, setRematchPrefill] = useState<{
    gameId: string;
    playerIds: string[];
    deckSize: DeckSize;
    initialDealerIndex: number;
  } | null>(null);

  const deviceId = useRef(getOrCreateDeviceId()).current;
  const [deviceLabel, setDeviceLabelState] = useState(() => getDeviceLabel());

  // Check URL hash for 1-click family setup link (#setup=base64 or #clientId=...&apiKey=...)
  useEffect(() => {
    const hash = window.location.hash;
    if (hash.startsWith('#setup=')) {
      try {
        const encoded = hash.slice('#setup='.length);
        const decoded = JSON.parse(atob(decodeURIComponent(encoded))) as Partial<GoogleConfig>;
        if (decoded.clientId) {
          const merged: GoogleConfig = {
            clientId: decoded.clientId,
            apiKey: decoded.apiKey || googleConfig.apiKey,
            spreadsheetId: googleConfig.spreadsheetId,
            spreadsheetTitle: googleConfig.spreadsheetTitle,
          };
          setGoogleConfigState(merged);
          saveGoogleConfig(merged);
          window.history.replaceState(null, '', window.location.pathname + window.location.search);
          setRoute('settings');
        }
      } catch {
        // ignore invalid setup hash
      }
    }
  }, []);

  // Persist local mirror whenever players, games, or matches change
  useEffect(() => {
    saveLocalSnapshot({ players, games, matches });
  }, [players, games, matches]);

  const tokenExpiringSoon =
    storageMode === 'google' && isSessionExpiringSoon(authSession, 5 * 60 * 1000);

  const updateDeviceLabel = (label: string) => {
    setDeviceLabel(label);
    setDeviceLabelState(getDeviceLabel());
  };

  const enqueueOp = useCallback((op: PendingSyncOperation) => {
    setPendingQueue((prev) => {
      const next = [...prev, op];
      savePendingQueue(next);
      return next;
    });
  }, []);

  const ensureValidToken = useCallback(
    async (allowGesturePrompt: boolean): Promise<string | null> => {
      const current = loadSavedAuthSession();
      if (current && !isSessionExpiringSoon(current, 60_000)) {
        setAuthSession(current);
        return current.accessToken;
      }
      if (!allowGesturePrompt || !googleConfig.clientId) {
        if (!current) setAuthSession(null);
        return current?.accessToken || null;
      }
      const refreshed = await requestGoogleTokenOnGesture(googleConfig.clientId, '');
      setAuthSession(refreshed);
      return refreshed.accessToken;
    },
    [googleConfig.clientId]
  );

  const flushPendingQueue = useCallback(
    async (token: string, spreadsheetId: string) => {
      const currentQueue = loadPendingQueue();
      if (currentQueue.length === 0) return;

      const remaining: PendingSyncOperation[] = [];
      for (let i = 0; i < currentQueue.length; i++) {
        const op = currentQueue[i];
        try {
          if (op.type === 'upsert_player') {
            await upsertPlayerInSheet(spreadsheetId, token, op.player);
          } else if (op.type === 'upsert_game') {
            await upsertGameInSheet(spreadsheetId, token, op.game);
          } else if (op.type === 'delete_game') {
            await deleteGameFromSheet(spreadsheetId, token, op.gameId);
          } else if (op.type === 'append_match') {
            await appendCompletedMatchToSheet(spreadsheetId, token, op.match);
          } else if (op.type === 'update_match') {
            await replaceOrDeleteMatchInSheet(spreadsheetId, token, op.match.id, op.match);
          } else if (op.type === 'delete_match') {
            await replaceOrDeleteMatchInSheet(spreadsheetId, token, op.matchId, undefined);
          }
        } catch (err) {
          remaining.push(...currentQueue.slice(i));
          throw err;
        }
      }
      setPendingQueue(remaining);
      savePendingQueue(remaining);
    },
    []
  );

  const pullFullGoogleSnapshot = useCallback(
    async (token: string, spreadsheetId: string) => {
      setIsSyncing(true);
      setSyncError(null);
      try {
        await flushPendingQueue(token, spreadsheetId);
        const snap = await loadSpreadsheetSnapshot(spreadsheetId, token);
        setPlayers(snap.players);
        setGames(snap.games);
        setMatches(snap.matches);
        setLiveRemoteMatch(snap.liveRemoteMatch ?? null);
      } catch (err: any) {
        setSyncError(err?.message || 'Kunne ikke synkronisere med Google Regneark.');
      } finally {
        setIsSyncing(false);
      }
    },
    [flushPendingQueue]
  );

  // Initial pull when connected to Google with a valid session
  useEffect(() => {
    if (storageMode === 'google' && googleConfig.spreadsheetId && authSession?.accessToken) {
      pullFullGoogleSnapshot(authSession.accessToken, googleConfig.spreadsheetId);
    }
  }, [storageMode, googleConfig.spreadsheetId]);

  // Background poll of ActiveMatch every 12 seconds in Google mode for live spectator updates
  useEffect(() => {
    if (storageMode !== 'google' || !googleConfig.spreadsheetId || !authSession) return;
    const timer = window.setInterval(async () => {
      const current = loadSavedAuthSession();
      if (!current) {
        setAuthSession(null);
        return;
      }
      try {
        const remote = await fetchActiveRemoteMatchOnly(
          googleConfig.spreadsheetId,
          current.accessToken
        );
        setLiveRemoteMatch(remote);
      } catch {
        // silent background poll ignore
      }
    }, 12_000);
    return () => window.clearInterval(timer);
  }, [storageMode, googleConfig.spreadsheetId, authSession]);

  const upsertPlayer = async (player: Player) => {
    setPlayers((prev) => {
      const idx = prev.findIndex((p) => p.id === player.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = player;
        return copy;
      }
      return [...prev, player];
    });

    if (storageMode === 'google' && googleConfig.spreadsheetId) {
      try {
        const token = await ensureValidToken(true);
        if (!token) throw new Error('No token');
        setIsSyncing(true);
        await upsertPlayerInSheet(googleConfig.spreadsheetId, token, player);
        setSyncError(null);
      } catch (err: any) {
        enqueueOp({
          id: `op_${Date.now()}`,
          type: 'upsert_player',
          player,
          createdAt: new Date().toISOString(),
        });
        setSyncError(err?.message || 'Lagret lokalt — synkroniseres når tilkoblet.');
      } finally {
        setIsSyncing(false);
      }
    }
  };

  const createQuickPlayer = async (name: string): Promise<Player> => {
    const now = new Date().toISOString();
    const idx = players.length;
    const newPlayer: Player = {
      id: `p_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: name.trim(),
      avatar: QUICK_AVATARS[idx % QUICK_AVATARS.length],
      color: QUICK_COLORS[idx % QUICK_COLORS.length],
      active: true,
      createdAt: now,
      updatedAt: now,
    };
    await upsertPlayer(newPlayer);
    return newPlayer;
  };

  const upsertGame = async (game: GameDefinition) => {
    const stamped = { ...game, updatedAt: new Date().toISOString() };
    setGames((prev) => {
      const idx = prev.findIndex((g) => g.id === stamped.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = stamped;
        return copy;
      }
      return [...prev, stamped];
    });

    if (storageMode === 'google' && googleConfig.spreadsheetId) {
      try {
        const token = await ensureValidToken(true);
        if (!token) throw new Error('No token');
        setIsSyncing(true);
        await upsertGameInSheet(googleConfig.spreadsheetId, token, stamped);
        setSyncError(null);
      } catch (err: any) {
        enqueueOp({
          id: `op_${Date.now()}`,
          type: 'upsert_game',
          game: stamped,
          createdAt: new Date().toISOString(),
        });
        setSyncError(err?.message || 'Lagret lokalt — synkroniseres når tilkoblet.');
      } finally {
        setIsSyncing(false);
      }
    }
  };

  const deleteGame = async (gameId: string) => {
    setGames((prev) => prev.filter((g) => g.id !== gameId));
    if (storageMode === 'google' && googleConfig.spreadsheetId) {
      try {
        const token = await ensureValidToken(true);
        if (!token) throw new Error('No token');
        setIsSyncing(true);
        await deleteGameFromSheet(googleConfig.spreadsheetId, token, gameId);
      } catch {
        enqueueOp({
          id: `op_${Date.now()}`,
          type: 'delete_game',
          gameId,
          createdAt: new Date().toISOString(),
        });
      } finally {
        setIsSyncing(false);
      }
    }
  };

  const updateDraftLocally = (nextDraft: ActiveMatchDraft) => {
    const stamped = { ...nextDraft, updatedAt: new Date().toISOString() };
    setActiveDraft(stamped);
    saveActiveDraft(stamped);
  };

  const syncDraftCheckpoint = async (
    draftToSync?: ActiveMatchDraft,
    onGestureRefreshIfNeeded = false
  ) => {
    const target = draftToSync ?? activeDraft;
    if (!target || target.editingExistingMatchId) return;
    if (storageMode !== 'google' || !googleConfig.spreadsheetId) return;

    try {
      const token = await ensureValidToken(onGestureRefreshIfNeeded);
      if (!token) return;
      const result = await writeActiveMatchCheckpoint({
        spreadsheetId: googleConfig.spreadsheetId,
        accessToken: token,
        draft: target,
        deviceId,
        scorekeeperName: deviceLabel,
      });

      if (result.conflictOwner) {
        setSyncError(`${result.conflictOwner} har tatt over føringen for dette partiet.`);
        setActiveDraft(null);
        saveActiveDraft(null);
        await refreshLiveRemoteMatch();
        setRoute('spectate');
      }
    } catch {
      // draft is safe in localStorage even if offline
    }
  };

  const startNewMatch = async (
    game: GameDefinition,
    playerIds: string[],
    deckSize: DeckSize,
    initialDealerIndex: number
  ) => {
    const draft = createInitialMatchDraft(game, playerIds, deckSize, initialDealerIndex);
    setActiveDraft(draft);
    saveActiveDraft(draft);
    setRematchPrefill(null);
    setRoute('play');

    if (storageMode === 'google' && googleConfig.spreadsheetId) {
      try {
        const token = await ensureValidToken(true);
        if (token) {
          await writeActiveMatchCheckpoint({
            spreadsheetId: googleConfig.spreadsheetId,
            accessToken: token,
            draft,
            deviceId,
            scorekeeperName: deviceLabel,
            forceTakeover: true,
          });
        }
      } catch {
        // local draft is already saved
      }
    }
  };

  const discardActiveDraft = async () => {
    const wasEditing = activeDraft?.editingExistingMatchId;
    setActiveDraft(null);
    saveActiveDraft(null);
    if (!wasEditing && storageMode === 'google' && googleConfig.spreadsheetId) {
      try {
        const token = await ensureValidToken(false);
        if (token) {
          await clearActiveMatchCheckpoint(googleConfig.spreadsheetId, token);
          setLiveRemoteMatch(null);
        }
      } catch {
        // ignore
      }
    }
  };

  const completeAndSaveMatch = async (matchRecord: MatchRecord, rematchAfter = false) => {
    const isEditing = Boolean(activeDraft?.editingExistingMatchId);

    // 1. Update local state immediately so zero data can ever be lost
    setMatches((prev) => {
      const idx = prev.findIndex((m) => m.id === matchRecord.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = matchRecord;
        return copy;
      }
      return [...prev, matchRecord];
    });

    setActiveDraft(null);
    saveActiveDraft(null);

    // 2. Sync to Google Sheets (inside gesture context so expired 60m tokens refresh cleanly!)
    if (storageMode === 'google' && googleConfig.spreadsheetId) {
      setIsSyncing(true);
      try {
        const token = await ensureValidToken(true);
        if (!token) throw new Error('Google-sesjonen er utløpt.');

        if (isEditing) {
          await replaceOrDeleteMatchInSheet(
            googleConfig.spreadsheetId,
            token,
            matchRecord.id,
            matchRecord
          );
        } else {
          await appendCompletedMatchToSheet(googleConfig.spreadsheetId, token, matchRecord);
          await clearActiveMatchCheckpoint(googleConfig.spreadsheetId, token);
          setLiveRemoteMatch(null);
        }
        await flushPendingQueue(token, googleConfig.spreadsheetId);
        setSyncError(null);
      } catch (err: any) {
        enqueueOp({
          id: `op_${Date.now()}`,
          type: isEditing ? 'update_match' : 'append_match',
          match: matchRecord,
          createdAt: new Date().toISOString(),
        });
        setSyncError(
          'Partiet er trygt lagret på enheten og sendes til Google Regneark så snart du er tilkoblet.'
        );
      } finally {
        setIsSyncing(false);
      }
    }

    // 3. Navigate or set up instant rematch with next clockwise starting dealer!
    if (rematchAfter) {
      const nextDealer = (matchRecord.initialDealerIndex + 1) % matchRecord.playerIds.length;
      const liveGame = games.find((g) => g.id === matchRecord.gameId) ?? matchRecord.gameSnapshot;
      await startNewMatch(liveGame, matchRecord.playerIds, matchRecord.deckSize, nextDealer);
    } else {
      setRoute('home');
    }
  };

  const startEditingSavedMatch = (match: MatchRecord) => {
    const draft: ActiveMatchDraft = {
      id: match.id,
      editingExistingMatchId: match.id,
      startedAt: match.startedAt,
      updatedAt: new Date().toISOString(),
      gameId: match.gameId,
      gameSnapshot: JSON.parse(JSON.stringify(match.gameSnapshot)),
      deckSize: match.deckSize,
      playerIds: [...match.playerIds],
      initialDealerIndex: match.initialDealerIndex,
      currentRoundIndex: 0,
      rounds: JSON.parse(JSON.stringify(match.rounds)),
      matchNote: match.notes,
    };
    setActiveDraft(draft);
    saveActiveDraft(draft);
    setRoute('play');
  };

  const deleteMatch = async (matchId: string) => {
    setMatches((prev) => prev.filter((m) => m.id !== matchId));
    if (storageMode === 'google' && googleConfig.spreadsheetId) {
      setIsSyncing(true);
      try {
        const token = await ensureValidToken(true);
        if (!token) throw new Error('No token');
        await replaceOrDeleteMatchInSheet(googleConfig.spreadsheetId, token, matchId, undefined);
      } catch {
        enqueueOp({
          id: `op_${Date.now()}`,
          type: 'delete_match',
          matchId,
          createdAt: new Date().toISOString(),
        });
      } finally {
        setIsSyncing(false);
      }
    }
  };

  const triggerRematchFromHistory = (match: MatchRecord) => {
    const nextDealer = (match.initialDealerIndex + 1) % Math.max(1, match.playerIds.length);
    setRematchPrefill({
      gameId: match.gameId,
      playerIds: [...match.playerIds],
      deckSize: match.deckSize,
      initialDealerIndex: nextDealer,
    });
    setRoute('play');
  };

  const refreshLiveRemoteMatch = async () => {
    if (storageMode !== 'google' || !googleConfig.spreadsheetId) return;
    try {
      const token = await ensureValidToken(true);
      if (!token) return;
      const remote = await fetchActiveRemoteMatchOnly(googleConfig.spreadsheetId, token);
      setLiveRemoteMatch(remote);
    } catch (err: any) {
      setSyncError(err?.message || 'Kunne ikke hente live-stilling.');
    }
  };

  const takeOverRemoteMatch = async () => {
    if (!liveRemoteMatch?.draft || !googleConfig.spreadsheetId) return;
    const token = await ensureValidToken(true);
    if (!token) return;

    const claimedDraft: ActiveMatchDraft = {
      ...liveRemoteMatch.draft,
      updatedAt: new Date().toISOString(),
    };

    await writeActiveMatchCheckpoint({
      spreadsheetId: googleConfig.spreadsheetId,
      accessToken: token,
      draft: claimedDraft,
      deviceId,
      scorekeeperName: deviceLabel,
      forceTakeover: true,
    });

    setActiveDraft(claimedDraft);
    saveActiveDraft(claimedDraft);
    setLiveRemoteMatch({
      matchId: claimedDraft.id,
      updatedAt: claimedDraft.updatedAt,
      deviceId,
      scorekeeperName: deviceLabel,
      status: 'active',
      draft: claimedDraft,
    });
    setRoute('play');
  };

  const updateGoogleConfig = (cfg: GoogleConfig) => {
    setGoogleConfigState(cfg);
    saveGoogleConfig(cfg);
  };

  const signInWithGoogleOnGesture = async (): Promise<AuthSession> => {
    setSyncError(null);
    const session = await requestGoogleTokenOnGesture(googleConfig.clientId, 'select_account');
    setAuthSession(session);
    if (googleConfig.spreadsheetId) {
      setStorageModeState('google');
      saveStorageMode('google');
      await pullFullGoogleSnapshot(session.accessToken, googleConfig.spreadsheetId);
    }
    return session;
  };

  const signOutGoogle = () => {
    clearSavedAuthSession(true);
    setAuthSession(null);
  };

  const createNewFamilySheetOnGesture = async (title?: string) => {
    setSyncError(null);
    const token = await ensureValidToken(true);
    if (!token) throw new Error('Logg inn med Google først.');

    setIsSyncing(true);
    try {
      const created = await createFamilySpreadsheet(token, title);
      const nextCfg: GoogleConfig = {
        ...googleConfig,
        spreadsheetId: created.spreadsheetId,
        spreadsheetTitle: created.spreadsheetTitle,
      };
      setGoogleConfigState(nextCfg);
      saveGoogleConfig(nextCfg);
      setStorageModeState('google');
      saveStorageMode('google');
      await pullFullGoogleSnapshot(token, created.spreadsheetId);
    } finally {
      setIsSyncing(false);
    }
  };

  const pickSharedFamilySheetOnGesture = async () => {
    setSyncError(null);
    const token = await ensureValidToken(true);
    if (!token) throw new Error('Logg inn med Google først.');

    const picked = await openGoogleSpreadsheetPicker({
      clientId: googleConfig.clientId,
      apiKey: googleConfig.apiKey,
      accessToken: token,
    });

    if (!picked) return;

    setIsSyncing(true);
    try {
      const info = await ensureSpreadsheetInitialized(picked.id, token);
      const nextCfg: GoogleConfig = {
        ...googleConfig,
        spreadsheetId: picked.id,
        spreadsheetTitle: info.title || picked.name,
      };
      setGoogleConfigState(nextCfg);
      saveGoogleConfig(nextCfg);
      setStorageModeState('google');
      saveStorageMode('google');
      await pullFullGoogleSnapshot(token, picked.id);
    } finally {
      setIsSyncing(false);
    }
  };

  const switchToLocalMode = () => {
    setStorageModeState('local');
    saveStorageMode('local');
    setSyncError(null);
  };

  const syncFromGoogleNowOnGesture = async () => {
    if (!googleConfig.spreadsheetId) return;
    const token = await ensureValidToken(true);
    if (!token) return;
    await pullFullGoogleSnapshot(token, googleConfig.spreadsheetId);
  };

  const loadSampleData = async () => {
    const demo = generateDemoDataset();
    setPlayers(demo.players);
    setGames(demo.games);
    setMatches(demo.matches);
    saveLocalSnapshot(demo);

    if (storageMode === 'google' && googleConfig.spreadsheetId) {
      const token = await ensureValidToken(true);
      if (token) {
        setIsSyncing(true);
        try {
          for (const p of demo.players) {
            await upsertPlayerInSheet(googleConfig.spreadsheetId, token, p);
          }
          for (const m of demo.matches) {
            await appendCompletedMatchToSheet(googleConfig.spreadsheetId, token, m);
          }
        } finally {
          setIsSyncing(false);
        }
      }
    }
  };

  const downloadJsonBackup = () => {
    const json = exportBackupJson({ players, games, matches });
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cardex-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const restoreJsonBackup = async (jsonText: string) => {
    const backup = parseBackupJson(jsonText);
    setPlayers(backup.players);
    setGames(backup.games);
    setMatches(backup.matches);
    saveLocalSnapshot(backup);
  };

  const resetLocalData = () => {
    const cleared = clearAllLocalData();
    setPlayers(cleared.players);
    setGames(cleared.games);
    setMatches(cleared.matches);
    setActiveDraft(null);
    setPendingQueue([]);
  };

  return (
    <AppDataContext.Provider
      value={{
        route,
        setRoute,
        storageMode,
        googleConfig,
        authSession,
        tokenExpiringSoon,
        isSyncing,
        syncError,
        pendingQueueCount: pendingQueue.length,
        deviceId,
        deviceLabel,
        updateDeviceLabel,
        players,
        games,
        matches,
        activeDraft,
        liveRemoteMatch,
        rematchPrefill,
        clearRematchPrefill: () => setRematchPrefill(null),
        upsertPlayer,
        createQuickPlayer,
        upsertGame,
        deleteGame,
        startNewMatch,
        updateDraftLocally,
        syncDraftCheckpoint,
        discardActiveDraft,
        completeAndSaveMatch,
        startEditingSavedMatch,
        deleteMatch,
        triggerRematchFromHistory,
        refreshLiveRemoteMatch,
        takeOverRemoteMatch,
        updateGoogleConfig,
        signInWithGoogleOnGesture,
        signOutGoogle,
        createNewFamilySheetOnGesture,
        pickSharedFamilySheetOnGesture,
        switchToLocalMode,
        syncFromGoogleNowOnGesture,
        loadSampleData,
        downloadJsonBackup,
        restoreJsonBackup,
        resetLocalData,
      }}
    >
      {children}
    </AppDataContext.Provider>
  );
};

export const useAppData = () => {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData must be used inside AppDataProvider');
  return ctx;
};
