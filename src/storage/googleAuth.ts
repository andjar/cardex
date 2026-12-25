// Non-sensitive scope: only files created by Cardex or selected by the user in Google Picker
export const GOOGLE_DRIVE_FILE_SCOPE = 'https://www.googleapis.com/auth/drive.file';

export interface AuthSession {
  accessToken: string;
  expiresAt: number;
}

export interface PickedSpreadsheet {
  id: string;
  name: string;
  url: string;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (resp: {
              access_token?: string;
              expires_in?: number;
              error?: string;
              error_description?: string;
            }) => void;
            error_callback?: (err: { type?: string; message?: string }) => void;
          }) => {
            requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
          };
          revoke: (token: string, done?: () => void) => void;
        };
      };
      picker?: any;
    };
    gapi?: {
      load: (apiName: string, callback: () => void) => void;
    };
  }
}

const SESSION_STORAGE_KEY = 'cardex_google_token_session';

export function loadSavedAuthSession(): AuthSession | null {
  const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as AuthSession;
    if (parsed.accessToken && parsed.expiresAt > Date.now() + 15_000) {
      return parsed;
    }
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
    return null;
  } catch {
    return null;
  }
}

export function clearSavedAuthSession(revokeRemote = false): void {
  const current = loadSavedAuthSession();
  sessionStorage.removeItem(SESSION_STORAGE_KEY);
  if (revokeRemote && current?.accessToken && window.google?.accounts?.oauth2?.revoke) {
    window.google.accounts.oauth2.revoke(current.accessToken);
  }
}

export function isSessionExpiringSoon(session: AuthSession | null, bufferMs = 5 * 60 * 1000): boolean {
  if (!session) return true;
  return Date.now() + bufferMs >= session.expiresAt;
}

/**
 * IMPORTANT: Call this synchronously inside a user click handler so mobile browsers
 * never block the Google OAuth popup window.
 */
export function requestGoogleTokenOnGesture(
  clientId: string,
  prompt: '' | 'consent' | 'select_account' = ''
): Promise<AuthSession> {
  return new Promise((resolve, reject) => {
    const trimmedClientId = clientId.trim();
    if (!trimmedClientId) {
      reject(new Error('Mangler Google OAuth Client ID. Legg den inn under Lagring.'));
      return;
    }

    const oauth2 = window.google?.accounts?.oauth2;
    if (!oauth2) {
      reject(
        new Error(
          'Google Identity Services er ikke lastet inn ennå. Sjekk internettforbindelsen og prøv igjen.'
        )
      );
      return;
    }

    const tokenClient = oauth2.initTokenClient({
      client_id: trimmedClientId,
      scope: GOOGLE_DRIVE_FILE_SCOPE,
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(new Error(resp.error_description || resp.error || 'Google-innlogging ble avbrutt.'));
          return;
        }
        const expiresInSec = resp.expires_in ?? 3599;
        const session: AuthSession = {
          accessToken: resp.access_token,
          expiresAt: Date.now() + expiresInSec * 1000,
        };
        sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
        resolve(session);
      },
      error_callback: (err) => {
        reject(new Error(err?.message || 'Kunne ikke åpne Google-innlogging.'));
      },
    });

    tokenClient.requestAccessToken({ prompt });
  });
}

function ensurePickerLoaded(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.google?.picker) {
      resolve();
      return;
    }
    if (!window.gapi?.load) {
      reject(new Error('Google Picker-skriptet er ikke tilgjengelig. Sjekk nettforbindelsen.'));
      return;
    }
    window.gapi.load('picker', () => {
      if (window.google?.picker) {
        resolve();
      } else {
        reject(new Error('Kunne ikke initialisere Google Picker.'));
      }
    });
  });
}

export function extractAppIdFromClientId(clientId: string): string {
  const match = clientId.trim().match(/^(\d+)-/);
  return match ? match[1] : '';
}

/**
 * Opens the official Google Drive Picker modal filtered to Google Spreadsheets.
 * Selecting a shared Sheet in Google Picker automatically grants `drive.file` access
 * to that file for the signed-in user without requiring sensitive OAuth scopes!
 */
export async function openGoogleSpreadsheetPicker(params: {
  clientId: string;
  apiKey: string;
  accessToken: string;
}): Promise<PickedSpreadsheet | null> {
  await ensurePickerLoaded();

  const pickerNs = window.google?.picker;
  if (!pickerNs) {
    throw new Error('Google Picker er ikke tilgjengelig.');
  }
  const appId = extractAppIdFromClientId(params.clientId);

  return new Promise((resolve, reject) => {
    try {
      const view = new pickerNs.DocsView(pickerNs.ViewId.SPREADSHEETS)
        .setIncludeFolders(true)
        .setMode(pickerNs.DocsViewMode.LIST);

      const builder = new pickerNs.PickerBuilder()
        .addView(view)
        .enableFeature(pickerNs.Feature.SUPPORT_DRIVES)
        .setOAuthToken(params.accessToken)
        .setTitle('Velg familiens Cardex-regneark')
        .setCallback((data: any) => {
          if (data[pickerNs.Response.ACTION] === pickerNs.Action.PICKED) {
            const doc = data[pickerNs.Response.DOCUMENTS]?.[0];
            if (doc) {
              resolve({
                id: doc[pickerNs.Document.ID],
                name: doc[pickerNs.Document.NAME] || 'Cardex Regneark',
                url: doc[pickerNs.Document.URL] || '',
              });
              return;
            }
          }
          if (data[pickerNs.Response.ACTION] === pickerNs.Action.CANCEL) {
            resolve(null);
          }
        });

      if (params.apiKey.trim()) {
        builder.setDeveloperKey(params.apiKey.trim());
      }
      if (appId) {
        builder.setAppId(appId);
      }

      const picker = builder.build();
      picker.setVisible(true);
    } catch (err: any) {
      reject(new Error(err?.message || 'Kunne ikke åpne Google Drive-velgeren.'));
    }
  });
}
