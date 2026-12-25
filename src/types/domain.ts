export type DeckSize = 52 | 60;
export type WinCondition = 'lowest' | 'highest';
export type GameStructure = 'fixed' | 'open';
export type RoundInputMode = 'count' | 'multi' | 'direct' | 'repeat_previous';
export type ValidationMode = 'none' | 'fixed' | 'cards_per_player' | 'cards_per_suit';

export interface MultiFieldConfig {
  id: string;
  label: string;
  multiplier: number;
}

export interface RoundDefinition {
  id: string;
  name: string;
  description?: string;
  suit?: 'spades' | 'clubs' | 'hearts' | 'diamonds' | 'crown' | 'layers' | 'repeat' | 'sparkles';
  inputMode: RoundInputMode;
  multiplier?: number;
  unitLabel?: string;
  multiFields?: MultiFieldConfig[];
  validationMode: ValidationMode;
  validationTarget?: number;
}

export interface GameDefinition {
  id: string;
  name: string;
  description: string;
  winCondition: WinCondition;
  structure: GameStructure;
  defaultDeckSize: DeckSize;
  targetScore?: number | null;
  rounds: RoundDefinition[];
  isBuiltIn?: boolean;
  updatedAt: string;
}

export interface Player {
  id: string;
  name: string;
  avatar: string;
  color: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PlayerRoundScore {
  rawCount?: number;
  multiValues?: Record<string, number>;
  directPoints?: number;
  useDirectOverride?: boolean;
  points: number;
  note?: string;
}

export interface MatchRoundState {
  roundIndex: number;
  roundId: string;
  roundName: string;
  repeatedFromRoundId?: string;
  dealerOverridePlayerId?: string;
  roundNote?: string;
  scores: Record<string, PlayerRoundScore>;
}

export interface ActiveMatchDraft {
  id: string;
  editingExistingMatchId?: string;
  startedAt: string;
  updatedAt: string;
  gameId: string;
  gameSnapshot: GameDefinition;
  deckSize: DeckSize;
  playerIds: string[];
  initialDealerIndex: number;
  currentRoundIndex: number;
  rounds: MatchRoundState[];
  matchNote?: string;
}

export interface MatchRecord {
  id: string;
  gameId: string;
  gameName: string;
  deckSize: DeckSize;
  startedAt: string;
  finishedAt: string;
  updatedAt: string;
  playerIds: string[];
  initialDealerIndex: number;
  finalScores: Record<string, number>;
  winnerIds: string[];
  notes?: string;
  rounds: MatchRoundState[];
  gameSnapshot: GameDefinition;
}

export interface LiveRemoteMatch {
  matchId: string;
  updatedAt: string;
  deviceId: string;
  scorekeeperName: string;
  status: 'active' | 'idle';
  draft?: ActiveMatchDraft | null;
}

export interface ValidationResult {
  status: 'none' | 'exact' | 'mismatch';
  actual: number;
  expected: number;
  diff: number;
  unitLabel: string;
  leftoverCards: number;
  leftoverExplainsDiff: boolean;
}

export interface StandingEntry {
  playerId: string;
  total: number;
  rank: number;
  isWinner: boolean;
  isLastPlace: boolean;
}
