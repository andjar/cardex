import { GameDefinition, MatchRecord, MatchRoundState, Player } from '../types/domain';
import { computeCumulativeTotals, computeStandings, recalculateRoundScores } from './scoring';

export const BUILT_IN_GAMES: GameDefinition[] = [
  {
    id: 'attekamp',
    name: 'Åttekamp',
    description:
      'Klassisk familiekortspill over 8 varierte runder med stikk, kløver, dronninger, kabal, minusrunder, valgfri runde og finale. Færrest poeng til slutt vinner!',
    winCondition: 'lowest',
    structure: 'fixed',
    defaultDeckSize: 60,
    targetScore: null,
    isBuiltIn: true,
    updatedAt: '2026-01-01T12:00:00.000Z',
    rounds: [
      {
        id: 'r1_stikk',
        name: 'Stikk',
        description: '+1 poeng for hvert stikk du tar.',
        suit: 'spades',
        inputMode: 'count',
        multiplier: 1,
        unitLabel: 'stikk',
        validationMode: 'cards_per_player',
      },
      {
        id: 'r2_klover',
        name: 'Kløver',
        description: '+1 poeng for hver kløver du får i stikkene dine.',
        suit: 'clubs',
        inputMode: 'count',
        multiplier: 1,
        unitLabel: 'kløver',
        validationMode: 'cards_per_suit',
      },
      {
        id: 'r3_dronninger',
        name: 'Dronninger',
        description: '+4 poeng for hver dronning.',
        suit: 'crown',
        inputMode: 'count',
        multiplier: 4,
        unitLabel: 'dronninger',
        validationMode: 'fixed',
        validationTarget: 4,
      },
      {
        id: 'r4_kabal',
        name: 'Kabal',
        description: '+1 poeng per pass + 1 poeng for hvert kort du har igjen når første spiller går ut.',
        suit: 'layers',
        inputMode: 'multi',
        validationMode: 'none',
        multiFields: [
          { id: 'pass', label: 'Pass', multiplier: 1 },
          { id: 'cards_left', label: 'Kort igjen', multiplier: 1 },
        ],
      },
      {
        id: 'r5_minus_stikk',
        name: 'Minus stikk',
        description: '-1 poeng for hvert stikk du tar.',
        suit: 'hearts',
        inputMode: 'count',
        multiplier: -1,
        unitLabel: 'stikk',
        validationMode: 'cards_per_player',
      },
      {
        id: 'r6_minus_klover',
        name: 'Minus kløver',
        description: '-1 poeng for hver kløver.',
        suit: 'clubs',
        inputMode: 'count',
        multiplier: -1,
        unitLabel: 'kløver',
        validationMode: 'cards_per_suit',
      },
      {
        id: 'r7_valgfri',
        name: 'Valgfri runde',
        description: 'Spilleren på sisteplass velger én av rundene 1–6 som spilles på nytt (tidligere poeng endres ikke).',
        suit: 'repeat',
        inputMode: 'repeat_previous',
        validationMode: 'none',
      },
      {
        id: 'r8_finale',
        name: 'Finale',
        description: 'Åttende og avgjørende runde med mye poeng på spill! (Kan tilpasses under Kortspill).',
        suit: 'sparkles',
        inputMode: 'direct',
        validationMode: 'none',
      },
    ],
  },
  {
    id: 'vri_atter',
    name: 'Vri åtter / Uno',
    description: ' Tell gjenstående kort på hånden etter hver runde. Førstemann over 100 poeng taper — lavest sum vinner.',
    winCondition: 'lowest',
    structure: 'open',
    defaultDeckSize: 52,
    targetScore: 100,
    isBuiltIn: true,
    updatedAt: '2026-01-01T12:00:00.000Z',
    rounds: [
      {
        id: 'open_hand_points',
        name: 'Håndpoeng',
        description: 'Poeng for kortene du sitter igjen med.',
        suit: 'diamonds',
        inputMode: 'direct',
        validationMode: 'none',
      },
    ],
  },
  {
    id: 'rummy_500',
    name: '500 / Rummy',
    description: 'Saml serier og tress! Legg sammen utlagte kort minus kort igjen på hånden til noen passerer 500 poeng.',
    winCondition: 'highest',
    structure: 'open',
    defaultDeckSize: 52,
    targetScore: 500,
    isBuiltIn: true,
    updatedAt: '2026-01-01T12:00:00.000Z',
    rounds: [
      {
        id: 'rummy_round',
        name: 'Rundescore',
        description: 'Nettopoeng for runden.',
        suit: 'hearts',
        inputMode: 'direct',
        validationMode: 'none',
      },
    ],
  },
];

export const PLAYER_COLORS = [
  '#1E4D38',
  '#B8372B',
  '#A86F14',
  '#235789',
  '#7A3E65',
  '#2D6A4F',
  '#C85A32',
  '#3D5A80',
];

export const PLAYER_AVATARS = ['♠️', '♥️', '♣️', '♦️', '👑', '🦊', '🦉', '🌲', '☕', '🏔️', '🎲', '⭐'];

export function generateDemoDataset(): {
  players: Player[];
  games: GameDefinition[];
  matches: MatchRecord[];
} {
  const now = '2026-12-20T20:00:00.000Z';
  const players: Player[] = [
    { id: 'p_mamma', name: 'Mamma', avatar: '♥️', color: '#B8372B', active: true, createdAt: now, updatedAt: now },
    { id: 'p_pappa', name: 'Pappa', avatar: '♠️', color: '#1E4D38', active: true, createdAt: now, updatedAt: now },
    { id: 'p_emilie', name: 'Emilie', avatar: '👑', color: '#A86F14', active: true, createdAt: now, updatedAt: now },
    { id: 'p_sander', name: 'Sander', avatar: '♣️', color: '#235789', active: true, createdAt: now, updatedAt: now },
    { id: 'p_bestefar', name: 'Bestefar', avatar: '🦉', color: '#7A3E65', active: true, createdAt: now, updatedAt: now },
  ];

  const attekamp = BUILT_IN_GAMES[0];

  const buildAttekampMatch = (opts: {
    id: string;
    date: string;
    deckSize: 52 | 60;
    pids: string[];
    dealer: number;
    r1: number[];
    r2: number[];
    r3: number[];
    r4: Array<[number, number]>;
    r5: number[];
    r6: number[];
    r7Choice: string;
    r7Counts?: number[];
    r7Multi?: Array<[number, number]>;
    r8: number[];
    matchNote?: string;
    roundNotes?: Record<number, string>;
    playerNotes?: Record<string, string>;
  }): MatchRecord => {
    const rawRounds: MatchRoundState[] = [
      {
        roundIndex: 0,
        roundId: 'r1_stikk',
        roundName: 'Stikk',
        roundNote: opts.roundNotes?.[0],
        scores: Object.fromEntries(
          opts.pids.map((pid, i) => [
            pid,
            { rawCount: opts.r1[i], points: 0, note: opts.playerNotes?.[`0_${pid}`] },
          ])
        ),
      },
      {
        roundIndex: 1,
        roundId: 'r2_klover',
        roundName: 'Kløver',
        roundNote: opts.roundNotes?.[1],
        scores: Object.fromEntries(
          opts.pids.map((pid, i) => [pid, { rawCount: opts.r2[i], points: 0 }])
        ),
      },
      {
        roundIndex: 2,
        roundId: 'r3_dronninger',
        roundName: 'Dronninger',
        roundNote: opts.roundNotes?.[2],
        scores: Object.fromEntries(
          opts.pids.map((pid, i) => [
            pid,
            { rawCount: opts.r3[i], points: 0, note: opts.playerNotes?.[`2_${pid}`] },
          ])
        ),
      },
      {
        roundIndex: 3,
        roundId: 'r4_kabal',
        roundName: 'Kabal',
        roundNote: opts.roundNotes?.[3],
        scores: Object.fromEntries(
          opts.pids.map((pid, i) => [
            pid,
            {
              multiValues: { pass: opts.r4[i][0], cards_left: opts.r4[i][1] },
              points: 0,
            },
          ])
        ),
      },
      {
        roundIndex: 4,
        roundId: 'r5_minus_stikk',
        roundName: 'Minus stikk',
        scores: Object.fromEntries(
          opts.pids.map((pid, i) => [pid, { rawCount: opts.r5[i], points: 0 }])
        ),
      },
      {
        roundIndex: 5,
        roundId: 'r6_minus_klover',
        roundName: 'Minus kløver',
        scores: Object.fromEntries(
          opts.pids.map((pid, i) => [pid, { rawCount: opts.r6[i], points: 0 }])
        ),
      },
      {
        roundIndex: 6,
        roundId: 'r7_valgfri',
        roundName: 'Valgfri runde',
        repeatedFromRoundId: opts.r7Choice,
        roundNote: opts.roundNotes?.[6],
        scores: Object.fromEntries(
          opts.pids.map((pid, i) => [
            pid,
            opts.r7Multi
              ? {
                  multiValues: { pass: opts.r7Multi[i][0], cards_left: opts.r7Multi[i][1] },
                  points: 0,
                }
              : { rawCount: opts.r7Counts?.[i] ?? 0, points: 0 },
          ])
        ),
      },
      {
        roundIndex: 7,
        roundId: 'r8_finale',
        roundName: 'Finale',
        roundNote: opts.roundNotes?.[7],
        scores: Object.fromEntries(
          opts.pids.map((pid, i) => [
            pid,
            { directPoints: opts.r8[i], points: 0, note: opts.playerNotes?.[`7_${pid}`] },
          ])
        ),
      },
    ];

    const calculatedRounds = rawRounds.map((r) => recalculateRoundScores(attekamp, r, opts.pids));
    const totals = computeCumulativeTotals(opts.pids, calculatedRounds);
    const standings = computeStandings(opts.pids, totals, 'lowest');
    const winnerIds = standings.filter((s) => s.isWinner).map((s) => s.playerId);

    return {
      id: opts.id,
      gameId: attekamp.id,
      gameName: attekamp.name,
      deckSize: opts.deckSize,
      startedAt: opts.date,
      finishedAt: opts.date,
      updatedAt: opts.date,
      playerIds: opts.pids,
      initialDealerIndex: opts.dealer,
      finalScores: totals,
      winnerIds,
      notes: opts.matchNote,
      rounds: calculatedRounds,
      gameSnapshot: JSON.parse(JSON.stringify(attekamp)),
    };
  };

  const matches: MatchRecord[] = [
    buildAttekampMatch({
      id: 'demo_m1',
      date: '2026-11-28T20:30:00.000Z',
      deckSize: 60,
      pids: ['p_mamma', 'p_pappa', 'p_emilie', 'p_sander'],
      dealer: 0,
      r1: [3, 5, 4, 3], // 15 tricks (60/4)
      r2: [2, 6, 4, 3], // 15 clubs
      r3: [0, 2, 1, 1], // 4 queens
      r4: [
        [1, 0],
        [3, 5],
        [2, 3],
        [2, 6],
      ],
      r5: [4, 2, 5, 4], // 15 tricks
      r6: [5, 2, 4, 4], // 15 clubs
      r7Choice: 'r5_minus_stikk',
      r7Counts: [3, 6, 3, 3],
      r8: [8, 12, 10, 18],
      matchNote: 'Premiere med 60-kortstokken (11 og 12)! Alt gikk opp uten restkort.',
      playerNotes: {
        '2_p_pappa': 'Fikk spar- og kløverdronning i samme stikk',
      },
    }),
    buildAttekampMatch({
      id: 'demo_m2',
      date: '2026-12-06T21:15:00.000Z',
      deckSize: 60,
      pids: ['p_mamma', 'p_pappa', 'p_emilie', 'p_sander', 'p_bestefar'],
      dealer: 2,
      r1: [2, 3, 2, 3, 2], // 12 tricks (60/5)
      r2: [3, 4, 1, 2, 5], // 15 clubs
      r3: [0, 0, 1, 0, 3], // Bestefar 3 queens!
      r4: [
        [2, 4],
        [1, 0],
        [2, 2],
        [3, 7],
        [1, 3],
      ],
      r5: [2, 3, 4, 1, 2], // 12 tricks
      r6: [2, 3, 5, 1, 4], // 15 clubs
      r7Choice: 'r6_minus_klover',
      r7Counts: [2, 2, 4, 5, 2],
      r8: [14, 10, 6, 12, 9],
      matchNote: 'Emilie lå langt bak etter runde 3, men snudde alt i minusrundene!',
      roundNotes: {
        2: 'Bestefar satt med tre dronninger på hånden!',
      },
    }),
    buildAttekampMatch({
      id: 'demo_m3',
      date: '2026-12-14T19:45:00.000Z',
      deckSize: 52,
      pids: ['p_mamma', 'p_pappa', 'p_emilie', 'p_sander'],
      dealer: 1,
      r1: [4, 3, 2, 4], // 13 tricks
      r2: [5, 3, 2, 3], // 13 clubs
      r3: [1, 1, 0, 2], // 4 queens
      r4: [
        [2, 5],
        [2, 2],
        [0, 0],
        [3, 6],
      ],
      r5: [3, 4, 4, 2],
      r6: [3, 3, 4, 3],
      r7Choice: 'r4_kabal',
      r7Multi: [
        [1, 2],
        [2, 4],
        [1, 0],
        [2, 5],
      ],
      r8: [12, 9, 8, 16],
      matchNote: 'Spilte med vanlig 52-kortstokk på besøk. Emilie gikk ut uten ett eneste pass i Kabal!',
    }),
    buildAttekampMatch({
      id: 'demo_m4',
      date: '2026-12-23T22:10:00.000Z',
      deckSize: 60,
      pids: ['p_mamma', 'p_pappa', 'p_emilie', 'p_sander', 'p_bestefar'],
      dealer: 4,
      r1: [4, 1, 3, 2, 2],
      r2: [5, 1, 3, 3, 3],
      r3: [2, 0, 1, 1, 0],
      r4: [
        [3, 8],
        [1, 2],
        [2, 4],
        [0, 0],
        [2, 3],
      ],
      r5: [1, 4, 2, 3, 2],
      r6: [2, 5, 3, 3, 2],
      r7Choice: 'r5_minus_stikk',
      r7Counts: [4, 2, 2, 2, 2],
      r8: [15, 6, 11, 8, 10],
      matchNote: 'Lille julaften-turnering ved peisen!',
      playerNotes: {
        '7_p_pappa': 'Drømmefinale med bare 6 poeng!',
      },
    }),
  ];

  return {
    players,
    games: JSON.parse(JSON.stringify(BUILT_IN_GAMES)),
    matches,
  };
}
