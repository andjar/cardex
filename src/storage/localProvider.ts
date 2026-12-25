import { BUILT_IN_GAMES } from '../engine/presets';
import { ActiveMatchDraft, GameDefinition, MatchRecord, Player } from '../types/domain';
import { BackupPayload, GoogleConfig, PendingSyncOperation, StorageMode, StorageSnapshot } from './types';

const KEYS = {
  MODE: 'cardex_storage_mode',
  GOOGLE_CFG: 'cardex_google_config',
  PLAYERS: 'cardex_players',
  GAMES: 'cardex_games',
  MATCHES: 'cardex_matches',
  DRAFT: 'cardex_active_draft',
  PENDING_QUEUE: 'cardex_pending_queue',
  DEVICE_ID: 'cardex_device_id',
  DEVICE_LABEL: 'cardex_device_label',
};

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function getOrCreateDeviceId(): string {
  let id = localStorage.getItem(KEYS.DEVICE_ID);
  if (!id) {
    id = `dev_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;
    localStorage.setItem(KEYS.DEVICE_ID, id);
  }
  return id;
}

export function getDeviceLabel(): string {
  return localStorage.getItem(KEYS.DEVICE_LABEL) || 'Mobil ved bordet';
}

export function setDeviceLabel(label: string): void {
  localStorage.setItem(KEYS.DEVICE_LABEL, label.trim() || 'Mobil ved bordet');
}

export function loadStorageMode(): StorageMode {
  const saved = localStorage.getItem(KEYS.MODE);
  return saved === 'google' ? 'google' : 'local';
}

export function saveStorageMode(mode: StorageMode): void {
  localStorage.setItem(KEYS.MODE, mode);
}

export function loadGoogleConfig(): GoogleConfig {
  const envClientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) || '';
  const envApiKey = (import.meta.env.VITE_GOOGLE_API_KEY as string | undefined) || '';

  const saved = safeParse<Partial<GoogleConfig>>(localStorage.getItem(KEYS.GOOGLE_CFG), {});
  return {
    clientId: saved.clientId || envClientId,
    apiKey: saved.apiKey || envApiKey,
    spreadsheetId: saved.spreadsheetId || '',
    spreadsheetTitle: saved.spreadsheetTitle || '',
  };
}

export function saveGoogleConfig(cfg: GoogleConfig): void {
  localStorage.setItem(KEYS.GOOGLE_CFG, JSON.stringify(cfg));
}

export function loadLocalSnapshot(): StorageSnapshot {
  const players = safeParse<Player[]>(localStorage.getItem(KEYS.PLAYERS), []);
  let games = safeParse<GameDefinition[]>(localStorage.getItem(KEYS.GAMES), []);
  if (games.length === 0) {
    games = JSON.parse(JSON.stringify(BUILT_IN_GAMES));
    localStorage.setItem(KEYS.GAMES, JSON.stringify(games));
  }
  const matches = safeParse<MatchRecord[]>(localStorage.getItem(KEYS.MATCHES), []);
  return { players, games, matches, liveRemoteMatch: null };
}

export function saveLocalSnapshot(snapshot: Pick<StorageSnapshot, 'players' | 'games' | 'matches'>): void {
  localStorage.setItem(KEYS.PLAYERS, JSON.stringify(snapshot.players));
  localStorage.setItem(KEYS.GAMES, JSON.stringify(snapshot.games));
  localStorage.setItem(KEYS.MATCHES, JSON.stringify(snapshot.matches));
}

export function loadActiveDraft(): ActiveMatchDraft | null {
  return safeParse<ActiveMatchDraft | null>(localStorage.getItem(KEYS.DRAFT), null);
}

export function saveActiveDraft(draft: ActiveMatchDraft | null): void {
  if (!draft) {
    localStorage.removeItem(KEYS.DRAFT);
  } else {
    localStorage.setItem(KEYS.DRAFT, JSON.stringify(draft));
  }
}

export function loadPendingQueue(): PendingSyncOperation[] {
  return safeParse<PendingSyncOperation[]>(localStorage.getItem(KEYS.PENDING_QUEUE), []);
}

export function savePendingQueue(ops: PendingSyncOperation[]): void {
  localStorage.setItem(KEYS.PENDING_QUEUE, JSON.stringify(ops));
}

export function exportBackupJson(snapshot: Pick<StorageSnapshot, 'players' | 'games' | 'matches'>): string {
  const payload: BackupPayload = {
    version: 2,
    exportedAt: new Date().toISOString(),
    players: snapshot.players,
    games: snapshot.games,
    matches: snapshot.matches,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseBackupJson(jsonText: string): BackupPayload {
  const parsed = JSON.parse(jsonText);
  if (!parsed || !Array.isArray(parsed.players) || !Array.isArray(parsed.games) || !Array.isArray(parsed.matches)) {
    throw new Error('Invalid Cardex backup JSON format');
  }
  return {
    version: 2,
    exportedAt: parsed.exportedAt || new Date().toISOString(),
    players: parsed.players,
    games: parsed.games,
    matches: parsed.matches,
  };
}

export function clearAllLocalData(): StorageSnapshot {
  const games = JSON.parse(JSON.stringify(BUILT_IN_GAMES));
  localStorage.removeItem(KEYS.PLAYERS);
  localStorage.setItem(KEYS.GAMES, JSON.stringify(games));
  localStorage.removeItem(KEYS.MATCHES);
  localStorage.removeItem(KEYS.DRAFT);
  localStorage.removeItem(KEYS.PENDING_QUEUE);
  return { players: [], games, matches: [], liveRemoteMatch: null };
}
