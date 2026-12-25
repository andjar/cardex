import React from 'react';
import { Layout } from './components/Layout';
import { AppDataProvider, useAppData } from './context/AppDataContext';
import { ThemeProvider } from './context/ThemeContext';
import { I18nProvider } from './i18n/I18nContext';
import { GamesPage } from './pages/GamesPage';
import { HomePage } from './pages/HomePage';
import { PlayersPage } from './pages/PlayersPage';
import { PlayPage } from './pages/PlayPage';
import { SettingsPage } from './pages/SettingsPage';
import { StatsPage } from './pages/StatsPage';

const RouterView: React.FC = () => {
  const { route } = useAppData();

  switch (route) {
    case 'play':
    case 'spectate':
      return <PlayPage />;
    case 'stats':
      return <StatsPage />;
    case 'games':
      return <GamesPage />;
    case 'players':
      return <PlayersPage />;
    case 'settings':
      return <SettingsPage />;
    case 'home':
    default:
      return <HomePage />;
  }
};

export const App: React.FC = () => {
  return (
    <ThemeProvider>
      <I18nProvider>
        <AppDataProvider>
          <Layout>
            <RouterView />
          </Layout>
        </AppDataProvider>
      </I18nProvider>
    </ThemeProvider>
  );
};

export default App;
