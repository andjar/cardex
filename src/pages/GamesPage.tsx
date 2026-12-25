import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Download,
  Edit3,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import { useI18n } from '../i18n/I18nContext';
import {
  DeckSize,
  GameDefinition,
  GameStructure,
  RoundDefinition,
  RoundInputMode,
  ValidationMode,
  WinCondition,
} from '../types/domain';

function createBlankRound(idx: number): RoundDefinition {
  return {
    id: `r_${Date.now()}_${idx}`,
    name: `Runde ${idx + 1}`,
    description: '',
    inputMode: 'count',
    multiplier: 1,
    unitLabel: 'stikk',
    validationMode: 'cards_per_player',
  };
}

export const GamesPage: React.FC = () => {
  const { games, upsertGame, deleteGame } = useAppData();
  const { t, fmt } = useI18n();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [editing, setEditing] = useState<GameDefinition | null>(null);
  const [isNew, setIsNew] = useState(false);

  const openNewGame = () => {
    setIsNew(true);
    setEditing({
      id: `game_${Date.now()}`,
      name: '',
      description: '',
      winCondition: 'lowest',
      structure: 'fixed',
      defaultDeckSize: 60,
      targetScore: null,
      rounds: [createBlankRound(0)],
      updatedAt: new Date().toISOString(),
    });
  };

  const openEditGame = (g: GameDefinition) => {
    setIsNew(false);
    setEditing(JSON.parse(JSON.stringify(g)));
  };

  const handleDuplicate = async (g: GameDefinition) => {
    const copy: GameDefinition = {
      ...JSON.parse(JSON.stringify(g)),
      id: `game_${Date.now()}`,
      name: `${g.name} (Kopi)`,
      isBuiltIn: false,
      updatedAt: new Date().toISOString(),
    };
    await upsertGame(copy);
  };

  const handleExportGame = (g: GameDefinition) => {
    const blob = new Blob([JSON.stringify(g, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${g.id}.cardex-game.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const list: GameDefinition[] = Array.isArray(parsed) ? parsed : [parsed];
      for (const g of list) {
        if (g.name && Array.isArray(g.rounds)) {
          await upsertGame({
            ...g,
            id: g.id || `game_${Date.now()}`,
            defaultDeckSize: g.defaultDeckSize === 60 ? 60 : 52,
            updatedAt: new Date().toISOString(),
          });
        }
      }
    } catch {
      window.alert('Ugyldig JSON-fil for kortspill.');
    } finally {
      e.target.value = '';
    }
  };

  const updateRound = (idx: number, patch: Partial<RoundDefinition>) => {
    if (!editing) return;
    const copy = [...editing.rounds];
    const next = { ...copy[idx], ...patch };
    if (next.inputMode === 'multi' && (!next.multiFields || next.multiFields.length === 0)) {
      next.multiFields = [
        { id: 'f1', label: 'Pass', multiplier: 1 },
        { id: 'f2', label: 'Kort igjen', multiplier: 1 },
      ];
    }
    copy[idx] = next;
    setEditing({ ...editing, rounds: copy });
  };

  const moveRound = (idx: number, dir: -1 | 1) => {
    if (!editing) return;
    const target = idx + dir;
    if (target < 0 || target >= editing.rounds.length) return;
    const copy = [...editing.rounds];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    setEditing({ ...editing, rounds: copy });
  };

  const removeRound = (idx: number) => {
    if (!editing || editing.rounds.length <= 1) return;
    setEditing({
      ...editing,
      rounds: editing.rounds.filter((_, i) => i !== idx),
    });
  };

  const handleSaveEditor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.name.trim()) return;
    const normalizedRounds =
      editing.structure === 'open' ? [editing.rounds[0]] : editing.rounds;
    await upsertGame({
      ...editing,
      name: editing.name.trim(),
      rounds: normalizedRounds,
      updatedAt: new Date().toISOString(),
    });
    setEditing(null);
  };

  if (editing) {
    return (
      <form onSubmit={handleSaveEditor} className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="font-display text-2xl font-bold">
            {isNew ? t.games.editorTitleNew : t.games.editorTitleEdit}
          </h1>
          <button
            type="button"
            onClick={() => setEditing(null)}
            className="btn-secondary text-sm"
          >
            {t.games.cancel}
          </button>
        </div>

        {/* Game General Properties */}
        <div className="card-surface p-5 sm:p-6 space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-semibold">{t.games.gameName}</label>
              <input
                required
                type="text"
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                className="input-field"
                placeholder="f.eks. Åttekamp"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold">{t.games.winCondition}</label>
              <select
                value={editing.winCondition}
                onChange={(e) =>
                  setEditing({ ...editing, winCondition: e.target.value as WinCondition })
                }
                className="input-field"
              >
                <option value="lowest">{t.games.lowestWins}</option>
                <option value="highest">{t.games.highestWins}</option>
              </select>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold">{t.games.gameDesc}</label>
            <input
              type="text"
              value={editing.description}
              onChange={(e) => setEditing({ ...editing, description: e.target.value })}
              className="input-field"
            />
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-semibold">{t.games.structure}</label>
              <select
                value={editing.structure}
                onChange={(e) =>
                  setEditing({ ...editing, structure: e.target.value as GameStructure })
                }
                className="input-field"
              >
                <option value="fixed">{t.games.structureFixed}</option>
                <option value="open">{t.games.structureOpen}</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold">{t.games.defaultDeck}</label>
              <select
                value={editing.defaultDeckSize}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    defaultDeckSize: Number(e.target.value) as DeckSize,
                  })
                }
                className="input-field"
              >
                <option value={60}>60 kort (med 11 &amp; 12)</option>
                <option value={52}>52 kort (vanlig)</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold">{t.games.targetScoreOptional}</label>
              <input
                type="number"
                value={editing.targetScore ?? ''}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    targetScore: e.target.value === '' ? null : Number(e.target.value),
                  })
                }
                placeholder="—"
                className="input-field"
              />
            </div>
          </div>
        </div>

        {/* Rounds Configuration */}
        <div className="space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold">{t.games.roundsHeading}</h2>
            {editing.structure === 'fixed' && (
              <button
                type="button"
                onClick={() =>
                  setEditing({
                    ...editing,
                    rounds: [...editing.rounds, createBlankRound(editing.rounds.length)],
                  })
                }
                className="btn-secondary text-xs"
              >
                {t.games.addRound}
              </button>
            )}
          </div>

          {(editing.structure === 'open' ? [editing.rounds[0]] : editing.rounds).map(
            (round, idx) => (
              <div key={round.id} className="card-surface p-4 sm:p-5 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="font-mono-num text-xs font-bold px-2.5 py-1 rounded-lg"
                    style={{
                      backgroundColor: 'var(--accent-felt-soft)',
                      color: 'var(--accent-felt)',
                    }}
                  >
                    R{idx + 1}
                  </span>

                  {editing.structure === 'fixed' && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveRound(idx, -1)}
                        className="btn-ghost p-1.5 disabled:opacity-30"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === editing.rounds.length - 1}
                        onClick={() => moveRound(idx, 1)}
                        className="btn-ghost p-1.5 disabled:opacity-30"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={editing.rounds.length <= 1}
                        onClick={() => removeRound(idx)}
                        className="btn-ghost p-1.5 disabled:opacity-30"
                      >
                        <Trash2 className="w-3.5 h-3.5" style={{ color: 'var(--suit-red)' }} />
                      </button>
                    </div>
                  )}
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold">{t.games.roundName}</label>
                    <input
                      required
                      type="text"
                      value={round.name}
                      onChange={(e) => updateRound(idx, { name: e.target.value })}
                      className="input-field text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold">{t.games.roundDesc}</label>
                    <input
                      type="text"
                      value={round.description || ''}
                      onChange={(e) => updateRound(idx, { description: e.target.value })}
                      className="input-field text-sm"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold">{t.games.inputMode}</label>
                    <select
                      value={round.inputMode}
                      onChange={(e) =>
                        updateRound(idx, { inputMode: e.target.value as RoundInputMode })
                      }
                      className="input-field text-sm"
                    >
                      <option value="count">{t.games.modeCount}</option>
                      <option value="multi">{t.games.modeMulti}</option>
                      <option value="direct">{t.games.modeDirect}</option>
                      {editing.structure === 'fixed' && idx > 0 && (
                        <option value="repeat_previous">{t.games.modeRepeat}</option>
                      )}
                    </select>
                  </div>

                  {round.inputMode === 'count' && (
                    <>
                      <div className="space-y-1">
                        <label className="text-xs font-semibold">{t.games.pointsPerUnit}</label>
                        <input
                          type="number"
                          value={round.multiplier ?? 1}
                          onChange={(e) =>
                            updateRound(idx, { multiplier: Number(e.target.value) })
                          }
                          className="input-field text-sm font-mono-num"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-semibold">{t.games.unitLabel}</label>
                        <input
                          type="text"
                          value={round.unitLabel || ''}
                          onChange={(e) => updateRound(idx, { unitLabel: e.target.value })}
                          className="input-field text-sm"
                        />
                      </div>
                    </>
                  )}
                </div>

                {/* Multi-fields editor (e.g. Kabal) */}
                {round.inputMode === 'multi' && (
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold">{t.games.multiFieldsHeading}</span>
                      <button
                        type="button"
                        onClick={() =>
                          updateRound(idx, {
                            multiFields: [
                              ...(round.multiFields || []),
                              {
                                id: `f_${Date.now()}`,
                                label: 'Felt',
                                multiplier: 1,
                              },
                            ],
                          })
                        }
                        className="btn-secondary text-xs py-1 px-2.5"
                      >
                        {t.games.addSubField}
                      </button>
                    </div>
                    <div className="grid sm:grid-cols-2 gap-2">
                      {(round.multiFields || []).map((mf, mfIdx) => (
                        <div key={mf.id} className="flex items-center gap-2">
                          <input
                            type="text"
                            value={mf.label}
                            onChange={(e) => {
                              const nextFields = [...(round.multiFields || [])];
                              nextFields[mfIdx] = { ...mf, label: e.target.value };
                              updateRound(idx, { multiFields: nextFields });
                            }}
                            className="input-field text-xs"
                            placeholder="Feltnavn"
                          />
                          <input
                            type="number"
                            value={mf.multiplier}
                            onChange={(e) => {
                              const nextFields = [...(round.multiFields || [])];
                              nextFields[mfIdx] = {
                                ...mf,
                                multiplier: Number(e.target.value),
                              };
                              updateRound(idx, { multiFields: nextFields });
                            }}
                            className="input-field text-xs !w-20 font-mono-num"
                          />
                          {(round.multiFields?.length ?? 0) > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                updateRound(idx, {
                                  multiFields: (round.multiFields || []).filter(
                                    (_, i) => i !== mfIdx
                                  ),
                                })
                              }
                              className="btn-ghost p-1.5"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Validation Rule */}
                {round.inputMode !== 'repeat_previous' && (
                  <div className="grid sm:grid-cols-2 gap-3 pt-1">
                    <div className="space-y-1">
                      <label className="text-xs font-semibold">{t.games.validationMode}</label>
                      <select
                        value={round.validationMode}
                        onChange={(e) =>
                          updateRound(idx, {
                            validationMode: e.target.value as ValidationMode,
                          })
                        }
                        className="input-field text-sm"
                      >
                        <option value="none">{t.games.valNone}</option>
                        <option value="cards_per_player">{t.games.valCardsPerPlayer}</option>
                        <option value="cards_per_suit">{t.games.valCardsPerSuit}</option>
                        <option value="fixed">{t.games.valFixed}</option>
                      </select>
                    </div>

                    {round.validationMode === 'fixed' && (
                      <div className="space-y-1">
                        <label className="text-xs font-semibold">{t.games.fixedTargetLabel}</label>
                        <input
                          type="number"
                          value={round.validationTarget ?? 4}
                          onChange={(e) =>
                            updateRound(idx, { validationTarget: Number(e.target.value) })
                          }
                          className="input-field text-sm font-mono-num"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          )}
        </div>

        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={() => setEditing(null)}
            className="btn-secondary"
          >
            {t.games.cancel}
          </button>
          <button id="save-game-definition-btn" type="submit" className="btn-primary">
            {t.games.saveGame}
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold">{t.games.title}</h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
            {t.games.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="btn-secondary text-sm"
          >
            <Upload className="w-4 h-4" />
            <span>{t.games.importJson}</span>
          </button>
          <button
            id="games-new-game-btn"
            type="button"
            onClick={openNewGame}
            className="btn-primary text-sm"
          >
            <Plus className="w-4 h-4" />
            <span>{t.games.newGame}</span>
          </button>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        {games.map((g) => (
          <article key={g.id} className="card-surface p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-display text-xl font-bold">{g.name}</h2>
                <span
                  className="text-xs font-semibold px-2.5 py-1 rounded-lg shrink-0"
                  style={{
                    backgroundColor: 'var(--accent-felt-soft)',
                    color: 'var(--accent-felt)',
                  }}
                >
                  {fmt(t.games.defaultDeckBadge, { n: g.defaultDeckSize })}
                </span>
              </div>

              <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                {g.description}
              </p>

              <div className="flex flex-wrap gap-1.5 pt-1">
                <span className="text-xs px-2.5 py-1 rounded-lg surface-subtle font-medium">
                  {g.winCondition === 'lowest' ? t.games.lowestWins : t.games.highestWins}
                </span>
                <span className="text-xs px-2.5 py-1 rounded-lg surface-subtle font-medium">
                  {g.structure === 'fixed'
                    ? fmt(t.games.fixedRounds, { n: g.rounds.length })
                    : t.games.openRounds}
                </span>
                {g.targetScore != null && (
                  <span className="text-xs px-2.5 py-1 rounded-lg surface-subtle font-medium">
                    {fmt(t.games.targetScoreBadge, { n: g.targetScore })}
                  </span>
                )}
              </div>

              {g.structure === 'fixed' && (
                <div className="flex flex-wrap gap-1 pt-1">
                  {g.rounds.map((r, idx) => (
                    <span
                      key={r.id}
                      className="text-[11px] px-2 py-0.5 rounded-md border"
                      style={{
                        borderColor: 'var(--border-hairline)',
                        color: 'var(--text-muted)',
                      }}
                    >
                      {idx + 1}. {r.name}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div
              className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <button
                id={`edit-game-${g.id}`}
                type="button"
                onClick={() => openEditGame(g)}
                className="btn-secondary text-xs py-1.5 px-3"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>{t.games.edit}</span>
              </button>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleDuplicate(g)}
                  className="btn-ghost text-xs py-1.5 px-2.5"
                  title={t.games.duplicate}
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleExportGame(g)}
                  className="btn-ghost text-xs py-1.5 px-2.5"
                  title={t.games.exportJson}
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
                {games.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(`Slette ${g.name}?`)) {
                        deleteGame(g.id);
                      }
                    }}
                    className="btn-ghost text-xs py-1.5 px-2.5"
                    title={t.games.delete}
                  >
                    <Trash2 className="w-3.5 h-3.5" style={{ color: 'var(--suit-red)' }} />
                  </button>
                )}
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
};
