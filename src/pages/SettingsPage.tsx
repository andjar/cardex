import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Cloud,
  Copy,
  Download,
  ExternalLink,
  FolderOpen,
  HardDrive,
  HelpCircle,
  LogIn,
  LogOut,
  PlusCircle,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import { useI18n } from '../i18n/I18nContext';

export const SettingsPage: React.FC = () => {
  const {
    storageMode,
    googleConfig,
    authSession,
    tokenExpiringSoon,
    isSyncing,
    syncError,
    pendingQueueCount,
    deviceLabel,
    updateDeviceLabel,
    updateGoogleConfig,
    signInWithGoogleOnGesture,
    signOutGoogle,
    createNewFamilySheetOnGesture,
    pickSharedFamilySheetOnGesture,
    switchToLocalMode,
    syncFromGoogleNowOnGesture,
    loadSampleData,
    downloadJsonBackup,
    restoreJsonBackup,
    resetLocalData,
  } = useAppData();
  const { t } = useI18n();

  const [clientId, setClientId] = useState(googleConfig.clientId);
  const [apiKey, setApiKey] = useState(googleConfig.apiKey);
  const [localDeviceName, setLocalDeviceName] = useState(deviceLabel);
  const [copiedSetupLink, setCopiedSetupLink] = useState(false);
  const [savedCfgToast, setSavedCfgToast] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [showGuide, setShowGuide] = useState(false);

  const restoreFileRef = useRef<HTMLInputElement>(null);

  const handleSaveOAuthConfig = (e: React.FormEvent) => {
    e.preventDefault();
    updateGoogleConfig({
      ...googleConfig,
      clientId: clientId.trim(),
      apiKey: apiKey.trim(),
    });
    updateDeviceLabel(localDeviceName);
    setSavedCfgToast(true);
    window.setTimeout(() => setSavedCfgToast(false), 2400);
  };

  const handleCopyFamilyLink = async () => {
    const payload = btoa(
      JSON.stringify({
        clientId: clientId.trim(),
        apiKey: apiKey.trim(),
      })
    );
    const baseUrl = `${window.location.origin}${window.location.pathname}`;
    const fullLink = `${baseUrl}#setup=${encodeURIComponent(payload)}`;
    await navigator.clipboard.writeText(fullLink);
    setCopiedSetupLink(true);
    window.setTimeout(() => setCopiedSetupLink(false), 2800);
  };

  const handleSignIn = async () => {
    setActionError(null);
    updateGoogleConfig({
      ...googleConfig,
      clientId: clientId.trim(),
      apiKey: apiKey.trim(),
    });
    try {
      await signInWithGoogleOnGesture();
    } catch (err: any) {
      setActionError(err?.message || 'Innlogging feilet.');
    }
  };

  const handleCreateSheet = async () => {
    setActionError(null);
    try {
      await createNewFamilySheetOnGesture();
    } catch (err: any) {
      setActionError(err?.message || 'Kunne ikke opprette regneark.');
    }
  };

  const handlePickSheet = async () => {
    setActionError(null);
    try {
      await pickSharedFamilySheetOnGesture();
    } catch (err: any) {
      setActionError(err?.message || 'Kunne ikke åpne Google Drive Picker.');
    }
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      await restoreJsonBackup(text);
    } catch {
      setActionError('Ugyldig JSON-sikkerhetskopi.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold">{t.settings.title}</h1>
        <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
          {t.settings.subtitle}
        </p>
      </div>

      {(syncError || actionError) && (
        <div
          className="p-4 rounded-xl text-sm flex items-start gap-2.5"
          style={{
            backgroundColor: 'var(--status-warn-bg)',
            color: 'var(--status-warn)',
          }}
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{actionError || syncError}</span>
        </div>
      )}

      {/* Active Storage Status Card */}
      <section className="card-surface p-5 sm:p-6 space-y-4">
        <div className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
          {t.settings.currentMode}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div
              className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor:
                  storageMode === 'google' ? 'var(--accent-felt-soft)' : 'var(--bg-subtle)',
                color:
                  storageMode === 'google' ? 'var(--accent-felt)' : 'var(--text-secondary)',
              }}
            >
              {storageMode === 'google' ? (
                <Cloud className="w-5 h-5" />
              ) : (
                <HardDrive className="w-5 h-5" />
              )}
            </div>
            <div>
              <h2 className="font-display font-bold text-lg">
                {storageMode === 'google'
                  ? t.settings.modeGoogleTitle
                  : t.settings.modeLocalTitle}
              </h2>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                {storageMode === 'google'
                  ? t.settings.modeGoogleDesc
                  : t.settings.modeLocalDesc}
              </p>
            </div>
          </div>

          {storageMode === 'google' && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={syncFromGoogleNowOnGesture}
                disabled={isSyncing}
                className="btn-secondary text-xs"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>
                  {t.sync.syncNow}
                  {pendingQueueCount > 0 ? ` (${pendingQueueCount})` : ''}
                </span>
              </button>
              <button
                type="button"
                onClick={switchToLocalMode}
                className="btn-ghost text-xs"
              >
                {t.settings.switchToLocal}
              </button>
            </div>
          )}
        </div>

        {googleConfig.spreadsheetId && (
          <div
            className="p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div>
              <span style={{ color: 'var(--text-muted)' }}>
                {t.settings.connectedSheetLabel}:{' '}
              </span>
              <strong>{googleConfig.spreadsheetTitle || googleConfig.spreadsheetId}</strong>
            </div>
            <a
              href={`https://docs.google.com/spreadsheets/d/${googleConfig.spreadsheetId}/edit`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-semibold underline"
              style={{ color: 'var(--accent-felt)' }}
            >
              <span>{t.settings.openInSheets}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        )}
      </section>

      {/* Step 1: Google Cloud Client ID + Picker API Key */}
      <form onSubmit={handleSaveOAuthConfig} className="card-surface p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display font-bold text-lg">{t.settings.oauthConfigHeading}</h2>
          <button
            type="button"
            onClick={() => setShowGuide((v) => !v)}
            className="btn-ghost text-xs"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>4-min guide</span>
          </button>
        </div>

        {showGuide && (
          <div
            className="p-4 rounded-xl text-xs space-y-2 leading-relaxed border"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-secondary)',
            }}
          >
            <div className="font-bold text-sm" style={{ color: 'var(--text-primary)' }}>
              {t.settings.setupGuideTitle}
            </div>
            <ol className="list-decimal pl-4 space-y-1.5">
              <li>
                Opprett et gratis prosjekt i <strong>Google Cloud Console</strong> og aktiver{' '}
                <strong>Google Sheets API</strong> og <strong>Google Picker API</strong>.
              </li>
              <li>
                Under <strong>OAuth consent screen</strong>: velg External, legg kun til det
                ikke-sensitive scopet <code>.../auth/drive.file</code>, og sett appen til{' '}
                <strong>In Production</strong> (krever ingen Google-verifisering og gir ingen
                advarselsskjerm!).
              </li>
              <li>
                Under <strong>Credentials</strong>: opprett en <strong>OAuth 2.0 Web Client ID</strong>{' '}
                med din GitHub Pages-URL (f.eks. <code>https://andjar.github.io</code>) under{' '}
                <em>Authorized JavaScript origins</em>.
              </li>
              <li>
                Opprett også en <strong>API Key</strong> begrenset til <em>Google Picker API</em>{' '}
                slik at familiemedlemmer kan velge det delte regnearket fra Google Drive.
              </li>
              <li>
                Lim inn nøklene under og trykk <strong>Kopier ferdig oppsettlenke til familien</strong>{' '}
                (eller legg dem inn som GitHub Actions-variablene{' '}
                <code>VITE_GOOGLE_CLIENT_ID</code> og <code>VITE_GOOGLE_API_KEY</code> så slipper
                familien å lime inn noe som helst!).
              </li>
            </ol>
          </div>
        )}

        <div className="space-y-3">
          <div className="space-y-1">
            <label className="text-xs font-semibold">{t.settings.clientIdLabel}</label>
            <input
              id="settings-client-id-input"
              type="text"
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              placeholder="1234567890-abcdefg.apps.googleusercontent.com"
              className="input-field text-sm font-mono-num"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold">{t.settings.apiKeyLabel}</label>
            <input
              id="settings-api-key-input"
              type="text"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="AIzaSy..."
              className="input-field text-sm font-mono-num"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold">
              Enhetsnavn ved live poengføring
            </label>
            <input
              id="settings-device-label-input"
              type="text"
              value={localDeviceName}
              onChange={(e) => setLocalDeviceName(e.target.value)}
              placeholder="f.eks. Mamma sin mobil"
              className="input-field text-sm"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
          <button type="submit" className="btn-primary text-sm">
            {savedCfgToast ? <Check className="w-4 h-4" /> : null}
            <span>{t.settings.saveConfigBtn}</span>
          </button>

          {clientId.trim() && (
            <button
              id="settings-copy-family-link-btn"
              type="button"
              onClick={handleCopyFamilyLink}
              className="btn-secondary text-xs"
            >
              {copiedSetupLink ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>{t.settings.copiedLink}</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>{t.settings.copyFamilyLink}</span>
                </>
              )}
            </button>
          )}
        </div>
      </form>

      {/* Step 2: Google Sign-In & Sheet Create / Picker */}
      <section className="card-surface p-5 sm:p-6 space-y-4">
        <h2 className="font-display font-bold text-lg">{t.settings.accountHeading}</h2>

        <div className="flex flex-wrap items-center gap-3">
          {!authSession || tokenExpiringSoon ? (
            <button
              id="settings-google-signin-btn"
              type="button"
              disabled={!clientId.trim()}
              onClick={handleSignIn}
              className="btn-primary text-sm"
            >
              <LogIn className="w-4 h-4" />
              <span>
                {authSession ? t.settings.refreshTokenBtn : t.settings.signInGoogle}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={signOutGoogle}
              className="btn-secondary text-sm"
            >
              <LogOut className="w-4 h-4" />
              <span>{t.settings.signOutGoogle}</span>
            </button>
          )}
        </div>

        <div className="grid sm:grid-cols-2 gap-3 pt-1">
          <button
            id="settings-create-sheet-btn"
            type="button"
            disabled={!clientId.trim() || isSyncing}
            onClick={handleCreateSheet}
            className="btn-secondary text-sm py-3 justify-start px-4"
          >
            <PlusCircle className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-felt)' }} />
            <span className="text-left">{t.settings.createSheetBtn}</span>
          </button>

          <button
            id="settings-pick-sheet-btn"
            type="button"
            disabled={!clientId.trim() || isSyncing}
            onClick={handlePickSheet}
            className="btn-secondary text-sm py-3 justify-start px-4"
          >
            <FolderOpen className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-brass)' }} />
            <span className="text-left">{t.settings.pickSheetBtn}</span>
          </button>
        </div>
      </section>

      {/* Backup & Sample Data */}
      <section className="card-surface p-5 sm:p-6 space-y-4">
        <h2 className="font-display font-bold text-lg">{t.settings.backupHeading}</h2>

        <div className="flex flex-wrap gap-2.5">
          <button
            id="settings-export-backup-btn"
            type="button"
            onClick={downloadJsonBackup}
            className="btn-secondary text-xs"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t.settings.exportBackup}</span>
          </button>

          <input
            ref={restoreFileRef}
            type="file"
            accept="application/json,.json"
            onChange={handleRestoreFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => restoreFileRef.current?.click()}
            className="btn-secondary text-xs"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{t.settings.importBackup}</span>
          </button>

          <button
            id="settings-seed-sample-btn"
            type="button"
            onClick={loadSampleData}
            className="btn-secondary text-xs"
          >
            <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--accent-brass)' }} />
            <span>{t.settings.seedSampleData}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (window.confirm('Tømme lokale data på denne enheten?')) {
                resetLocalData();
              }
            }}
            className="btn-ghost text-xs"
          >
            <Trash2 className="w-3.5 h-3.5" style={{ color: 'var(--suit-red)' }} />
            <span>{t.settings.clearLocalData}</span>
          </button>
        </div>
      </section>
    </div>
  );
};
