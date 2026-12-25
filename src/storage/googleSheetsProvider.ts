import { BUILT_IN_GAMES } from '../engine/presets';
import {
  ActiveMatchDraft,
  DeckSize,
  GameDefinition,
  LiveRemoteMatch,
  MatchRecord,
  MatchRoundState,
  Player,
} from '../types/domain';
import { StorageSnapshot } from './types';

const SHEETS_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';

const TABS = {
  PLAYERS: 'Players',
  GAMES: 'Games',
  MATCHES: 'Matches',
  ROUND_SCORES: 'RoundScores',
  ACTIVE_MATCH: 'ActiveMatch',
} as const;

const HEADERS: Record<string, string[]> = {
  [TABS.PLAYERS]: ['id', 'name', 'avatar', 'color', 'active', 'createdAt', 'updatedAt'],
  [TABS.GAMES]: [
    'id',
    'name',
    'description',
    'winCondition',
    'structure',
    'defaultDeckSize',
    'targetScore',
    'configJson',
    'updatedAt',
  ],
  [TABS.MATCHES]: [
    'id',
    'gameId',
    'gameName',
    'deckSize',
    'startedAt',
    'finishedAt',
    'updatedAt',
    'playerIdsJson',
    'initialDealerIndex',
    'finalScoresJson',
    'winnerIdsJson',
    'notes',
    'gameSnapshotJson',
  ],
  [TABS.ROUND_SCORES]: [
    'matchId',
    'roundIndex',
    'roundId',
    'roundName',
    'repeatedFromRoundId',
    'dealerOverridePlayerId',
    'roundNote',
    'playerId',
    'rawInputsJson',
    'points',
    'playerNote',
  ],
  [TABS.ACTIVE_MATCH]: [
    'matchId',
    'updatedAt',
    'deviceId',
    'scorekeeperName',
    'status',
    'draftJson',
  ],
};

// Serialize write operations inside this browser tab so concurrent round saves don't race
let writeChain: Promise<unknown> = Promise.resolve();
function withWriteLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = writeChain.then(fn, fn);
  writeChain = next.catch(() => {});
  return next;
}

export class SheetsApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function sheetsFetch<T>(
  url: string,
  accessToken: string,
  init: RequestInit = {}
): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });

  if (!res.ok) {
    let detail = res.statusText;
    try {
      const errJson = await res.json();
      detail = errJson?.error?.message || detail;
    } catch {
      // ignore json parse failure
    }
    throw new SheetsApiError(detail || `HTTP ${res.status}`, res.status);
  }
  return (await res.json()) as T;
}

function serializePlayerRow(p: Player): string[] {
  return [
    p.id,
    p.name,
    p.avatar,
    p.color,
    p.active ? 'TRUE' : 'FALSE',
    p.createdAt,
    p.updatedAt,
  ];
}

function parsePlayerRow(row: string[]): Player | null {
  if (!row[0] || !row[1]) return null;
  const now = new Date().toISOString();
  return {
    id: row[0],
    name: row[1],
    avatar: row[2] || '♠️',
    color: row[3] || '#1E4D38',
    active: row[4] !== 'FALSE',
    createdAt: row[5] || now,
    updatedAt: row[6] || now,
  };
}

function serializeGameRow(g: GameDefinition): string[] {
  return [
    g.id,
    g.name,
    g.description || '',
    g.winCondition,
    g.structure,
    String(g.defaultDeckSize || 52),
    g.targetScore != null ? String(g.targetScore) : '',
    JSON.stringify(g),
    g.updatedAt || new Date().toISOString(),
  ];
}

function parseGameRow(row: string[]): GameDefinition | null {
  if (!row[0]) return null;
  if (row[7]) {
    try {
      return JSON.parse(row[7]) as GameDefinition;
    } catch {
      // fallback below
    }
  }
  return null;
}

function serializeMatchRow(m: MatchRecord): string[] {
  return [
    m.id,
    m.gameId,
    m.gameName,
    String(m.deckSize || 52),
    m.startedAt,
    m.finishedAt,
    m.updatedAt || m.finishedAt,
    JSON.stringify(m.playerIds),
    String(m.initialDealerIndex ?? 0),
    JSON.stringify(m.finalScores),
    JSON.stringify(m.winnerIds),
    m.notes || '',
    JSON.stringify(m.gameSnapshot),
  ];
}

function serializeRoundScoreRows(m: MatchRecord): string[][] {
  const rows: string[][] = [];
  for (const r of m.rounds) {
    for (const pid of m.playerIds) {
      const sc = r.scores[pid];
      if (!sc) continue;
      const rawInputs = {
        rawCount: sc.rawCount,
        multiValues: sc.multiValues,
        directPoints: sc.directPoints,
        useDirectOverride: sc.useDirectOverride,
      };
      rows.push([
        m.id,
        String(r.roundIndex),
        r.roundId,
        r.roundName,
        r.repeatedFromRoundId || '',
        r.dealerOverridePlayerId || '',
        r.roundNote || '',
        pid,
        JSON.stringify(rawInputs),
        String(sc.points ?? 0),
        sc.note || '',
      ]);
    }
  }
  return rows;
}

function parseMatchesAndRounds(matchRows: string[][], roundRows: string[][]): MatchRecord[] {
  const roundsByMatch = new Map<string, Map<number, MatchRoundState>>();

  for (const rr of roundRows) {
    const matchId = rr[0];
    if (!matchId) continue;
    const roundIdx = Number(rr[1] ?? 0);
    if (!roundsByMatch.has(matchId)) {
      roundsByMatch.set(matchId, new Map());
    }
    const rMap = roundsByMatch.get(matchId)!;
    if (!rMap.has(roundIdx)) {
      rMap.set(roundIdx, {
        roundIndex: roundIdx,
        roundId: rr[2] || `r_${roundIdx}`,
        roundName: rr[3] || `Runde ${roundIdx + 1}`,
        repeatedFromRoundId: rr[4] || undefined,
        dealerOverridePlayerId: rr[5] || undefined,
        roundNote: rr[6] || undefined,
        scores: {},
      });
    }
    const rState = rMap.get(roundIdx)!;
    const pid = rr[7];
    if (pid) {
      let rawInputs: any = {};
      try {
        if (rr[8]) rawInputs = JSON.parse(rr[8]);
      } catch {
        rawInputs = {};
      }
      rState.scores[pid] = {
        rawCount: rawInputs.rawCount,
        multiValues: rawInputs.multiValues,
        directPoints: rawInputs.directPoints,
        useDirectOverride: rawInputs.useDirectOverride,
        points: Number(rr[9] ?? 0),
        note: rr[10] || undefined,
      };
    }
  }

  const results: MatchRecord[] = [];
  for (const mr of matchRows) {
    if (!mr[0]) continue;
    try {
      const id = mr[0];
      const playerIds = JSON.parse(mr[7] || '[]') as string[];
      const finalScores = JSON.parse(mr[9] || '{}') as Record<string, number>;
      const winnerIds = JSON.parse(mr[10] || '[]') as string[];
      const gameSnapshot = mr[12]
        ? (JSON.parse(mr[12]) as GameDefinition)
        : BUILT_IN_GAMES[0];

      const rMap = roundsByMatch.get(id);
      const rounds: MatchRoundState[] = rMap
        ? Array.from(rMap.values()).sort((a, b) => a.roundIndex - b.roundIndex)
        : [];

      const deckNum = Number(mr[3]);
      const deckSize: DeckSize = deckNum === 60 ? 60 : 52;

      results.push({
        id,
        gameId: mr[1] || gameSnapshot.id,
        gameName: mr[2] || gameSnapshot.name,
        deckSize,
        startedAt: mr[4] || new Date().toISOString(),
        finishedAt: mr[5] || new Date().toISOString(),
        updatedAt: mr[6] || mr[5] || new Date().toISOString(),
        playerIds,
        initialDealerIndex: Number(mr[8] ?? 0),
        finalScores,
        winnerIds,
        notes: mr[11] || undefined,
        rounds,
        gameSnapshot,
      });
    } catch {
      // skip malformed row
    }
  }

  return results;
}

export function parseActiveMatchRow(row?: string[]): LiveRemoteMatch | null {
  if (!row || !row[0]) return null;
  let draft: ActiveMatchDraft | null = null;
  if (row[5]) {
    try {
      draft = JSON.parse(row[5]) as ActiveMatchDraft;
    } catch {
      draft = null;
    }
  }
  return {
    matchId: row[0],
    updatedAt: row[1] || new Date().toISOString(),
    deviceId: row[2] || '',
    scorekeeperName: row[3] || 'Familie',
    status: row[4] === 'active' ? 'active' : 'idle',
    draft,
  };
}

export async function createFamilySpreadsheet(
  accessToken: string,
  title = 'Cardex — Familiens Kortspill & Statistikk'
): Promise<{ spreadsheetId: string; spreadsheetTitle: string; spreadsheetUrl: string }> {
  const tabNames = Object.values(TABS);
  const createBody = {
    properties: { title },
    sheets: tabNames.map((name) => ({
      properties: {
        title: name,
        gridProperties: { frozenRowCount: 1 },
      },
    })),
  };

  const created = await sheetsFetch<{
    spreadsheetId: string;
    spreadsheetUrl: string;
    properties: { title: string };
  }>(SHEETS_BASE, accessToken, {
    method: 'POST',
    body: JSON.stringify(createBody),
  });

  const spreadsheetId = created.spreadsheetId;

  // Populate headers and seed built-in games immediately
  const data = tabNames.map((tab) => ({
    range: `${tab}!A1`,
    values:
      tab === TABS.GAMES
        ? [HEADERS[tab], ...BUILT_IN_GAMES.map(serializeGameRow)]
        : [HEADERS[tab]],
  }));

  await sheetsFetch(
    `${SHEETS_BASE}/${spreadsheetId}/values:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'RAW',
        data,
      }),
    }
  );

  return {
    spreadsheetId,
    spreadsheetTitle: created.properties.title,
    spreadsheetUrl: created.spreadsheetUrl,
  };
}

export async function ensureSpreadsheetInitialized(
  spreadsheetId: string,
  accessToken: string
): Promise<{ title: string }> {
  const meta = await sheetsFetch<{
    properties: { title: string };
    sheets: Array<{ properties: { title: string } }>;
  }>(`${SHEETS_BASE}/${spreadsheetId}?fields=properties.title,sheets.properties.title`, accessToken);

  const existingTitles = new Set(meta.sheets.map((s) => s.properties.title));
  const missingTabs = Object.values(TABS).filter((t) => !existingTitles.has(t));

  if (missingTabs.length > 0) {
    await sheetsFetch(`${SHEETS_BASE}/${spreadsheetId}:batchUpdate`, accessToken, {
      method: 'POST',
      body: JSON.stringify({
        requests: missingTabs.map((t) => ({
          addSheet: {
            properties: {
              title: t,
              gridProperties: { frozenRowCount: 1 },
            },
          },
        })),
      }),
    });

    await sheetsFetch(`${SHEETS_BASE}/${spreadsheetId}/values:batchUpdate`, accessToken, {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'RAW',
        data: missingTabs.map((t) => ({
          range: `${t}!A1`,
          values: [HEADERS[t]],
        })),
      }),
    });
  }

  return { title: meta.properties.title };
}

export async function loadSpreadsheetSnapshot(
  spreadsheetId: string,
  accessToken: string
): Promise<StorageSnapshot> {
  const ranges = [
    `${TABS.PLAYERS}!A2:G`,
    `${TABS.GAMES}!A2:I`,
    `${TABS.MATCHES}!A2:M`,
    `${TABS.ROUND_SCORES}!A2:K`,
    `${TABS.ACTIVE_MATCH}!A2:F2`,
  ]
    .map((r) => `ranges=${encodeURIComponent(r)}`)
    .join('&');

  const resp = await sheetsFetch<{
    valueRanges: Array<{ range: string; values?: string[][] }>;
  }>(`${SHEETS_BASE}/${spreadsheetId}/values:batchGet?${ranges}`, accessToken);

  const [pRange, gRange, mRange, rsRange, activeRange] = resp.valueRanges;

  const players = (pRange?.values || [])
    .map(parsePlayerRow)
    .filter((p): p is Player => p !== null);

  let games = (gRange?.values || [])
    .map(parseGameRow)
    .filter((g): g is GameDefinition => g !== null);

  if (games.length === 0) {
    games = JSON.parse(JSON.stringify(BUILT_IN_GAMES));
    // Seed built-in games into the sheet so everyone sees them
    await sheetsFetch(
      `${SHEETS_BASE}/${spreadsheetId}/values/${TABS.GAMES}!A1:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({ values: games.map(serializeGameRow) }),
      }
    );
  }

  const matches = parseMatchesAndRounds(mRange?.values || [], rsRange?.values || []);
  const liveRemoteMatch = parseActiveMatchRow(activeRange?.values?.[0]);

  return {
    players,
    games,
    matches,
    liveRemoteMatch,
  };
}

export async function fetchActiveRemoteMatchOnly(
  spreadsheetId: string,
  accessToken: string
): Promise<LiveRemoteMatch | null> {
  const resp = await sheetsFetch<{ values?: string[][] }>(
    `${SHEETS_BASE}/${spreadsheetId}/values/${TABS.ACTIVE_MATCH}!A2:F2`,
    accessToken
  );
  return parseActiveMatchRow(resp.values?.[0]);
}

export async function writeActiveMatchCheckpoint(params: {
  spreadsheetId: string;
  accessToken: string;
  draft: ActiveMatchDraft;
  deviceId: string;
  scorekeeperName: string;
  forceTakeover?: boolean;
}): Promise<{ conflictOwner?: string }> {
  return withWriteLock(async () => {
    if (!params.forceTakeover) {
      const current = await fetchActiveRemoteMatchOnly(params.spreadsheetId, params.accessToken);
      if (
        current &&
        current.status === 'active' &&
        current.matchId === params.draft.id &&
        current.deviceId &&
        current.deviceId !== params.deviceId
      ) {
        return { conflictOwner: current.scorekeeperName || 'En annen enhet' };
      }
    }

    const row = [
      params.draft.id,
      new Date().toISOString(),
      params.deviceId,
      params.scorekeeperName,
      'active',
      JSON.stringify(params.draft),
    ];

    await sheetsFetch(
      `${SHEETS_BASE}/${params.spreadsheetId}/values/${TABS.ACTIVE_MATCH}!A2:F2?valueInputOption=RAW`,
      params.accessToken,
      {
        method: 'PUT',
        body: JSON.stringify({ values: [row] }),
      }
    );
    return {};
  });
}

export async function clearActiveMatchCheckpoint(
  spreadsheetId: string,
  accessToken: string
): Promise<void> {
  return withWriteLock(async () => {
    const idleRow = ['none', new Date().toISOString(), '', '', 'idle', ''];
    await sheetsFetch(
      `${SHEETS_BASE}/${spreadsheetId}/values/${TABS.ACTIVE_MATCH}!A2:F2?valueInputOption=RAW`,
      accessToken,
      {
        method: 'PUT',
        body: JSON.stringify({ values: [idleRow] }),
      }
    );
  });
}

export async function upsertPlayerInSheet(
  spreadsheetId: string,
  accessToken: string,
  player: Player
): Promise<void> {
  return withWriteLock(async () => {
    const resp = await sheetsFetch<{ values?: string[][] }>(
      `${SHEETS_BASE}/${spreadsheetId}/values/${TABS.PLAYERS}!A2:G`,
      accessToken
    );
    const rows = resp.values || [];
    const idx = rows.findIndex((r) => r[0] === player.id);
    const serialized = serializePlayerRow(player);

    if (idx >= 0) {
      const sheetRow = idx + 2;
      await sheetsFetch(
        `${SHEETS_BASE}/${spreadsheetId}/values/${TABS.PLAYERS}!A${sheetRow}:G${sheetRow}?valueInputOption=RAW`,
        accessToken,
        {
          method: 'PUT',
          body: JSON.stringify({ values: [serialized] }),
        }
      );
    } else {
      await sheetsFetch(
        `${SHEETS_BASE}/${spreadsheetId}/values/${TABS.PLAYERS}!A1:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
        accessToken,
        {
          method: 'POST',
          body: JSON.stringify({ values: [serialized] }),
        }
      );
    }
  });
}

export async function upsertGameInSheet(
  spreadsheetId: string,
  accessToken: string,
  game: GameDefinition
): Promise<void> {
  return withWriteLock(async () => {
    const resp = await sheetsFetch<{ values?: string[][] }>(
      `${SHEETS_BASE}/${spreadsheetId}/values/${TABS.GAMES}!A2:I`,
      accessToken
    );
    const rows = resp.values || [];
    const idx = rows.findIndex((r) => r[0] === game.id);
    const serialized = serializeGameRow(game);

    if (idx >= 0) {
      const sheetRow = idx + 2;
      await sheetsFetch(
        `${SHEETS_BASE}/${spreadsheetId}/values/${TABS.GAMES}!A${sheetRow}:I${sheetRow}?valueInputOption=RAW`,
        accessToken,
        {
          method: 'PUT',
          body: JSON.stringify({ values: [serialized] }),
        }
      );
    } else {
      await sheetsFetch(
        `${SHEETS_BASE}/${spreadsheetId}/values/${TABS.GAMES}!A1:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
        accessToken,
        {
          method: 'POST',
          body: JSON.stringify({ values: [serialized] }),
        }
      );
    }
  });
}

export async function deleteGameFromSheet(
  spreadsheetId: string,
  accessToken: string,
  gameId: string
): Promise<void> {
  return withWriteLock(async () => {
    const resp = await sheetsFetch<{ values?: string[][] }>(
      `${SHEETS_BASE}/${spreadsheetId}/values/${TABS.GAMES}!A2:I`,
      accessToken
    );
    const remaining = (resp.values || []).filter((r) => r[0] !== gameId);
    await sheetsFetch(
      `${SHEETS_BASE}/${spreadsheetId}/values/${TABS.GAMES}!A2:I:clear`,
      accessToken,
      { method: 'POST', body: JSON.stringify({}) }
    );
    if (remaining.length > 0) {
      await sheetsFetch(
        `${SHEETS_BASE}/${spreadsheetId}/values/${TABS.GAMES}!A2?valueInputOption=RAW`,
        accessToken,
        {
          method: 'PUT',
          body: JSON.stringify({ values: remaining }),
        }
      );
    }
  });
}

export async function appendCompletedMatchToSheet(
  spreadsheetId: string,
  accessToken: string,
  match: MatchRecord
): Promise<void> {
  return withWriteLock(async () => {
    // Prevent duplicate append if retried from offline queue
    const existing = await sheetsFetch<{ values?: string[][] }>(
      `${SHEETS_BASE}/${spreadsheetId}/values/${TABS.MATCHES}!A2:A`,
      accessToken
    );
    const alreadyExists = (existing.values || []).some((r) => r[0] === match.id);
    if (alreadyExists) return;

    await sheetsFetch(
      `${SHEETS_BASE}/${spreadsheetId}/values/${TABS.MATCHES}!A1:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({ values: [serializeMatchRow(match)] }),
      }
    );

    const roundRows = serializeRoundScoreRows(match);
    if (roundRows.length > 0) {
      await sheetsFetch(
        `${SHEETS_BASE}/${spreadsheetId}/values/${TABS.ROUND_SCORES}!A1:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
        accessToken,
        {
          method: 'POST',
          body: JSON.stringify({ values: roundRows }),
        }
      );
    }
  });
}

export async function replaceOrDeleteMatchInSheet(
  spreadsheetId: string,
  accessToken: string,
  matchId: string,
  replacementMatch?: MatchRecord
): Promise<void> {
  return withWriteLock(async () => {
    const ranges = [
      `${TABS.MATCHES}!A2:M`,
      `${TABS.ROUND_SCORES}!A2:K`,
    ]
      .map((r) => `ranges=${encodeURIComponent(r)}`)
      .join('&');

    const resp = await sheetsFetch<{
      valueRanges: Array<{ values?: string[][] }>;
    }>(`${SHEETS_BASE}/${spreadsheetId}/values:batchGet?${ranges}`, accessToken);

    const matchRows = resp.valueRanges[0]?.values || [];
    const roundRows = resp.valueRanges[1]?.values || [];

    const nextMatches: string[][] = [];
    let replaced = false;
    for (const row of matchRows) {
      if (row[0] === matchId) {
        if (replacementMatch) {
          nextMatches.push(serializeMatchRow(replacementMatch));
          replaced = true;
        }
      } else if (row[0]) {
        nextMatches.push(row);
      }
    }
    if (replacementMatch && !replaced) {
      nextMatches.push(serializeMatchRow(replacementMatch));
    }

    const nextRounds = roundRows.filter((r) => r[0] && r[0] !== matchId);
    if (replacementMatch) {
      nextRounds.push(...serializeRoundScoreRows(replacementMatch));
    }

    // Clear and atomically rewrite Matches and RoundScores
    await sheetsFetch(
      `${SHEETS_BASE}/${spreadsheetId}/values:batchClear`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          ranges: [`${TABS.MATCHES}!A2:M`, `${TABS.ROUND_SCORES}!A2:K`],
        }),
      }
    );

    const updateData: Array<{ range: string; values: string[][] }> = [];
    if (nextMatches.length > 0) {
      updateData.push({ range: `${TABS.MATCHES}!A2`, values: nextMatches });
    }
    if (nextRounds.length > 0) {
      updateData.push({ range: `${TABS.ROUND_SCORES}!A2`, values: nextRounds });
    }

    if (updateData.length > 0) {
      await sheetsFetch(
        `${SHEETS_BASE}/${spreadsheetId}/values:batchUpdate`,
        accessToken,
        {
          method: 'POST',
          body: JSON.stringify({
            valueInputOption: 'RAW',
            data: updateData,
          }),
        }
      );
    }
  });
}
