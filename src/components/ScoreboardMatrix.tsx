import React from 'react';
import { MessageSquare, Repeat, Trophy } from 'lucide-react';
import {
  computeCumulativeTotals,
  computeStandings,
  getRoundDealerPlayerId,
  resolveEffectiveRoundRule,
} from '../engine/scoring';
import { useI18n } from '../i18n/I18nContext';
import {
  DeckSize,
  GameDefinition,
  MatchRoundState,
  Player,
} from '../types/domain';

interface ScoreboardMatrixProps {
  game: GameDefinition;
  deckSize: DeckSize;
  playerIds: string[];
  playersMap: Map<string, Player>;
  rounds: MatchRoundState[];
  initialDealerIndex: number;
  activeRoundIndex?: number;
  onSelectRound?: (roundIndex: number) => void;
}

export const ScoreboardMatrix: React.FC<ScoreboardMatrixProps> = ({
  game,
  deckSize,
  playerIds,
  playersMap,
  rounds,
  initialDealerIndex,
  activeRoundIndex,
  onSelectRound,
}) => {
  const { t } = useI18n();
  const totals = computeCumulativeTotals(playerIds, rounds);
  const standings = computeStandings(playerIds, totals, game.winCondition);
  const rankByPlayer = new Map(standings.map((s) => [s.playerId, s]));

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm border-collapse">
        <thead>
          <tr
            className="border-b text-left"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            <th className="py-2.5 pr-3 font-semibold text-xs uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              {t.play.roundLabel} ({deckSize})
            </th>
            {playerIds.map((pid) => {
              const p = playersMap.get(pid);
              const st = rankByPlayer.get(pid);
              return (
                <th key={pid} className="py-2.5 px-2.5 text-right font-semibold min-w-[78px]">
                  <div className="inline-flex items-center justify-end gap-1.5">
                    <span>{p?.avatar || '♠️'}</span>
                    <span className="truncate max-w-[90px]">{p?.name || pid}</span>
                    {st?.rank === 1 && (
                      <Trophy
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: 'var(--accent-brass)' }}
                      />
                    )}
                  </div>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rounds.map((r, idx) => {
            const isActive = activeRoundIndex === idx;
            const { repeatedSource } = resolveEffectiveRoundRule(
              game,
              idx,
              r.repeatedFromRoundId
            );
            const dealerId = getRoundDealerPlayerId(
              playerIds,
              initialDealerIndex,
              idx,
              r.dealerOverridePlayerId
            );
            const dealer = playersMap.get(dealerId);

            return (
              <tr
                key={`${r.roundId}_${idx}`}
                onClick={onSelectRound ? () => onSelectRound(idx) : undefined}
                className={`border-b transition-colors ${onSelectRound ? 'cursor-pointer' : ''}`}
                style={{
                  borderColor: 'var(--border-hairline)',
                  backgroundColor: isActive ? 'var(--accent-felt-soft)' : 'transparent',
                }}
              >
                <td className="py-2.5 pr-3">
                  <div className="flex items-center gap-2">
                    <span
                      className="font-mono-num text-xs font-semibold w-5 h-5 rounded-md inline-flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: isActive ? 'var(--accent-felt)' : 'var(--bg-subtle)',
                        color: isActive ? 'var(--accent-felt-text)' : 'var(--text-secondary)',
                      }}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="font-medium leading-snug flex items-center gap-1.5 flex-wrap">
                        <span>{r.roundName}</span>
                        {repeatedSource && (
                          <span
                            className="inline-flex items-center gap-0.5 text-[11px] px-1.5 py-0.5 rounded-md"
                            style={{
                              backgroundColor: 'var(--accent-brass-soft)',
                              color: 'var(--accent-brass)',
                            }}
                          >
                            <Repeat className="w-2.5 h-2.5" />
                            {repeatedSource.name}
                          </span>
                        )}
                        {r.roundNote && (
                          <span title={r.roundNote}>
                            <MessageSquare
                              className="w-3.5 h-3.5"
                              style={{ color: 'var(--accent-brass)' }}
                            />
                          </span>
                        )}
                      </div>
                      {dealer && (
                        <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          {t.play.dealerLabel}: {dealer.name}
                        </div>
                      )}
                    </div>
                  </div>
                </td>
                {playerIds.map((pid) => {
                  const sc = r.scores[pid];
                  const pts = sc?.points ?? 0;
                  return (
                    <td
                      key={pid}
                      className="py-2.5 px-2.5 text-right font-mono-num font-medium"
                      style={{
                        color:
                          pts < 0
                            ? 'var(--status-ok)'
                            : pts > 0
                            ? 'var(--text-primary)'
                            : 'var(--text-muted)',
                      }}
                    >
                      <div className="inline-flex items-center justify-end gap-1">
                        {sc?.note && (
                          <span title={sc.note}>
                            <MessageSquare
                              className="w-3 h-3"
                              style={{ color: 'var(--accent-brass)' }}
                            />
                          </span>
                        )}
                        <span>{pts > 0 ? `+${pts}` : pts}</span>
                      </div>
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr
            className="font-bold text-base"
            style={{ backgroundColor: 'var(--bg-subtle)' }}
          >
            <td className="py-3 pl-2 pr-3 rounded-l-xl">Sum</td>
            {playerIds.map((pid, idx) => {
              const st = rankByPlayer.get(pid);
              const isLastCol = idx === playerIds.length - 1;
              return (
                <td
                  key={pid}
                  className={`py-3 px-2.5 text-right font-mono-num ${isLastCol ? 'rounded-r-xl' : ''}`}
                >
                  <div>{st?.total ?? 0}</div>
                  <div
                    className="text-[11px] font-sans font-semibold"
                    style={{
                      color: st?.isWinner ? 'var(--accent-felt)' : 'var(--text-muted)',
                    }}
                  >
                    #{st?.rank}
                  </div>
                </td>
              );
            })}
          </tr>
        </tfoot>
      </table>
    </div>
  );
};
