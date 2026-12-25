import React, { useState } from 'react';
import { Archive, RotateCcw, UserPlus } from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import { PLAYER_AVATARS, PLAYER_COLORS } from '../engine/presets';
import { useI18n } from '../i18n/I18nContext';
import { Player } from '../types/domain';

export const PlayersPage: React.FC = () => {
  const { players, upsertPlayer } = useAppData();
  const { t } = useI18n();

  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState(PLAYER_AVATARS[0]);
  const [color, setColor] = useState(PLAYER_COLORS[0]);

  const activeList = players.filter((p) => p.active);
  const archivedList = players.filter((p) => !p.active);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const now = new Date().toISOString();
    const nextPlayer: Player = {
      id: `p_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: name.trim(),
      avatar,
      color,
      active: true,
      createdAt: now,
      updatedAt: now,
    };
    await upsertPlayer(nextPlayer);
    setName('');
    setAvatar(PLAYER_AVATARS[(players.length + 1) % PLAYER_AVATARS.length]);
    setColor(PLAYER_COLORS[(players.length + 1) % PLAYER_COLORS.length]);
  };

  const toggleArchive = async (p: Player) => {
    await upsertPlayer({
      ...p,
      active: !p.active,
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold">{t.players.title}</h1>
        <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
          {t.players.subtitle}
        </p>
      </div>

      {/* Add Player Card */}
      <form onSubmit={handleAdd} className="card-surface p-5 sm:p-6 space-y-4">
        <h2 className="font-display font-bold text-lg">{t.players.addPlayerTitle}</h2>

        <div className="grid sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold">{t.players.nameLabel}</label>
            <input
              id="players-new-name-input"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="f.eks. Bestemor"
              className="input-field"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold">{t.players.avatarLabel}</label>
            <div className="flex flex-wrap gap-1.5">
              {PLAYER_AVATARS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setAvatar(em)}
                  className="w-9 h-9 rounded-xl text-lg flex items-center justify-center border cursor-pointer"
                  style={{
                    backgroundColor:
                      avatar === em ? 'var(--accent-felt-soft)' : 'var(--bg-elevated)',
                    borderColor:
                      avatar === em ? 'var(--accent-felt)' : 'var(--border-hairline)',
                  }}
                >
                  {em}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold">{t.players.colorLabel}:</span>
            {PLAYER_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                className="w-6 h-6 rounded-full cursor-pointer transition-transform"
                style={{
                  backgroundColor: c,
                  transform: color === c ? 'scale(1.22)' : 'scale(1)',
                  outline: color === c ? '2px solid var(--text-primary)' : 'none',
                  outlineOffset: '2px',
                }}
              />
            ))}
          </div>

          <button id="players-save-new-btn" type="submit" className="btn-primary text-sm">
            <UserPlus className="w-4 h-4" />
            <span>{t.players.savePlayer}</span>
          </button>
        </div>
      </form>

      {/* Active Roster */}
      <section className="space-y-3">
        <h2 className="font-display font-bold text-lg">
          {t.players.activeSection} ({activeList.length})
        </h2>
        <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-3">
          {activeList.map((p) => (
            <div
              key={p.id}
              className="card-surface p-4 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="w-10 h-10 rounded-xl flex items-center justify-center text-xl shrink-0"
                  style={{ backgroundColor: `${p.color}22` }}
                >
                  {p.avatar}
                </span>
                <span className="font-bold truncate">{p.name}</span>
              </div>
              <button
                type="button"
                onClick={() => toggleArchive(p)}
                className="btn-ghost text-xs p-2"
                title={t.players.archive}
              >
                <Archive className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Archived Roster */}
      {archivedList.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display font-bold text-base" style={{ color: 'var(--text-muted)' }}>
            {t.players.archivedSection} ({archivedList.length})
          </h2>
          <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-3">
            {archivedList.map((p) => (
              <div
                key={p.id}
                className="card-surface p-3.5 opacity-70 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span>{p.avatar}</span>
                  <span className="font-medium truncate">{p.name}</span>
                </div>
                <button
                  type="button"
                  onClick={() => toggleArchive(p)}
                  className="btn-secondary text-xs py-1 px-2.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{t.players.restore}</span>
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
