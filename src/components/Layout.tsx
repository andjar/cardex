import React from 'react';
import {
  BarChart3,
  Cloud,
  HardDrive,
  Home,
  Layers,
  Moon,
  Play,
  RefreshCw,
  Settings,
  Sun,
  Users,
} from 'lucide-react';
import { AppRoute, useAppData } from '../context/AppDataContext';
import { useTheme } from '../context/ThemeContext';
import { useI18n } from '../i18n/I18nContext';

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    route,
    setRoute,
    storageMode,
    googleConfig,
    isSyncing,
    pendingQueueCount,
    tokenExpiringSoon,
    syncFromGoogleNowOnGesture,
    signInWithGoogleOnGesture,
    activeDraft,
  } = useAppData();
  const { theme, toggleTheme } = useTheme();
  const { lang, toggleLang, t } = useI18n();

  const navItems: Array<{ id: AppRoute; label: string; icon: React.ReactNode; badge?: boolean }> = [
    { id: 'home', label: t.nav.home, icon: <Home className="w-4 h-4" /> },
    {
      id: 'play',
      label: t.nav.play,
      icon: <Play className="w-4 h-4" />,
      badge: Boolean(activeDraft),
    },
    { id: 'stats', label: t.nav.stats, icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'games', label: t.nav.games, icon: <Layers className="w-4 h-4" /> },
    { id: 'players', label: t.nav.players, icon: <Users className="w-4 h-4" /> },
    { id: 'settings', label: t.nav.settings, icon: <Settings className="w-4 h-4" /> },
  ];

  const handleStatusClick = async () => {
    if (storageMode === 'google') {
      if (tokenExpiringSoon) {
        try {
          await signInWithGoogleOnGesture();
        } catch {
          setRoute('settings');
        }
      } else {
        await syncFromGoogleNowOnGesture();
      }
    } else {
      setRoute('settings');
    }
  };

  return (
    <div className="min-h-dvh flex flex-col">
      {/* Top Header */}
      <header
        className="sticky top-0 z-30 backdrop-blur-md border-b"
        style={{
          backgroundColor:
            theme === 'dark' ? 'rgba(16, 24, 21, 0.86)' : 'rgba(246, 242, 234, 0.88)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          {/* Brand */}
          <button
            id="nav-brand-home"
            onClick={() => setRoute('home')}
            className="flex items-center gap-2.5 text-left cursor-pointer group"
          >
            <div
              className="w-9 h-9 rounded-xl flex items-center justify-center font-display text-lg shadow-sm transition-transform group-hover:scale-105"
              style={{
                backgroundColor: 'var(--accent-felt)',
                color: 'var(--accent-felt-text)',
              }}
            >
              ♠
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-display font-bold text-lg tracking-tight leading-none">
                  {t.appName}
                </span>
                <span
                  className="text-xs tracking-widest hidden sm:inline"
                  style={{ color: 'var(--suit-red)' }}
                  aria-hidden="true"
                >
                  ♥♣♦
                </span>
              </div>
              <p
                className="text-[11px] leading-tight hidden sm:block"
                style={{ color: 'var(--text-muted)' }}
              >
                {t.appTagline}
              </p>
            </div>
          </button>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-1" aria-label="Main navigation">
            {navItems.map((item) => {
              const isActive =
                route === item.id || (item.id === 'play' && route === 'spectate');
              return (
                <button
                  key={item.id}
                  id={`nav-desktop-${item.id}`}
                  onClick={() => setRoute(item.id)}
                  className="relative px-3 py-2 rounded-xl text-sm font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
                  style={{
                    backgroundColor: isActive ? 'var(--accent-felt-soft)' : 'transparent',
                    color: isActive ? 'var(--accent-felt)' : 'var(--text-secondary)',
                    fontWeight: isActive ? 600 : 500,
                  }}
                >
                  {item.icon}
                  <span>{item.label}</span>
                  {item.badge && (
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: 'var(--suit-red)' }}
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right Utilities: Sync Status, Language, Theme */}
          <div className="flex items-center gap-1.5">
            <button
              id="header-sync-status-btn"
              onClick={handleStatusClick}
              title={
                storageMode === 'google'
                  ? googleConfig.spreadsheetTitle || t.sync.googleConnected
                  : t.sync.localMode
              }
              className="px-2.5 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 border cursor-pointer transition-colors"
              style={{
                backgroundColor:
                  tokenExpiringSoon || pendingQueueCount > 0
                    ? 'var(--status-warn-bg)'
                    : 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                color:
                  tokenExpiringSoon || pendingQueueCount > 0
                    ? 'var(--status-warn)'
                    : 'var(--text-secondary)',
              }}
            >
              {isSyncing ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : storageMode === 'google' ? (
                <Cloud className="w-3.5 h-3.5" style={{ color: 'var(--accent-felt)' }} />
              ) : (
                <HardDrive className="w-3.5 h-3.5" />
              )}
              <span className="max-w-[115px] truncate hidden sm:inline">
                {isSyncing
                  ? t.sync.syncing
                  : tokenExpiringSoon
                  ? t.sync.tokenExpiring
                  : pendingQueueCount > 0
                  ? `${t.sync.pendingSync} (${pendingQueueCount})`
                  : storageMode === 'google'
                  ? googleConfig.spreadsheetTitle || t.sync.googleConnected
                  : t.sync.localMode}
              </span>
            </button>

            <button
              id="header-lang-toggle"
              onClick={toggleLang}
              className="btn-ghost text-xs font-bold px-2.5 py-1.5 uppercase tracking-wider"
              aria-label="Switch language"
            >
              {lang === 'no' ? 'NO' : 'EN'}
            </button>

            <button
              id="header-theme-toggle"
              onClick={toggleTheme}
              className="btn-ghost p-2"
              aria-label="Toggle color theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 pt-6 pb-24 md:pb-12">
        {children}
      </main>

      {/* Mobile Bottom Tab Bar */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t backdrop-blur-md"
        style={{
          backgroundColor:
            theme === 'dark' ? 'rgba(23, 34, 30, 0.94)' : 'rgba(255, 255, 255, 0.94)',
          borderColor: 'var(--border-hairline)',
          paddingBottom: 'env(safe-area-inset-bottom)',
        }}
        aria-label="Mobile navigation"
      >
        <div className="grid grid-cols-6 h-15">
          {navItems.map((item) => {
            const isActive =
              route === item.id || (item.id === 'play' && route === 'spectate');
            return (
              <button
                key={item.id}
                id={`nav-mobile-${item.id}`}
                onClick={() => setRoute(item.id)}
                className="relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer"
                style={{
                  color: isActive ? 'var(--accent-felt)' : 'var(--text-muted)',
                  fontWeight: isActive ? 700 : 500,
                }}
              >
                {item.icon}
                <span className="truncate max-w-full px-0.5">{item.label}</span>
                {item.badge && (
                  <span
                    className="absolute top-2 right-1/4 w-2 h-2 rounded-full"
                    style={{ backgroundColor: 'var(--suit-red)' }}
                  />
                )}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
