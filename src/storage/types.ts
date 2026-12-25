import {
  ActiveMatchDraft,
  GameDefinition,
  LiveRemoteMatch,
  MatchRecord,
  Player,
} from '../types/domain';

export type StorageMode = 'local' | 'google';

export interface GoogleConfig {
  clientId: string;
  apiKey: string;
  spreadsheetId: string;
  spreadsheetTitle?: string;
}

export interface StorageSnapshot {
  players: Player[];
  games: GameDefinition[];
  matches: MatchRecord[];
  liveRemoteMatch?: LiveRemoteMatch | null;
}

export type PendingSyncOperation =
  | { id: string; type: 'upsert_player'; player: Player; createdAt: string }
  | { id: string; type: 'upsert_game'; game: GameDefinition; createdAt: string }
  | { id: string; type: 'delete_game'; gameId: string; createdAt: string }
  | { id: string; type: 'append_match'; match: MatchRecord; createdAt: string }
  | { id: string; type: 'update_match'; match: MatchRecord; createdAt: string }
  | { id: string; type: 'delete_match'; matchId: string; createdAt: string };

export interface BackupPayload {
  version: 2;
  exportedAt: string;
  players: Player[];
  games: GameDefinition[];
  matches: MatchRecord[];
}
