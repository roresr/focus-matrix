import { AppData } from '../types';
import { parseImportedData } from '../utils/storage';

const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client';
export const GOOGLE_SCOPES =
  'https://www.googleapis.com/auth/drive.appdata https://www.googleapis.com/auth/calendar.events';
const BACKUP_FILENAME = 'focus-matrix-backup.json';
const OAUTH_REDIRECT_STATE = 'focus_matrix_gdrive';

interface TokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
}

interface TokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: '' | 'consent' | 'select_account' }) => void;
}

interface GoogleAccountsOAuth2 {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    callback: (response: TokenResponse) => void;
    error_callback?: (err: { type?: string; message?: string }) => void;
  }) => TokenClient;
  revoke: (token: string, done?: () => void) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: GoogleAccountsOAuth2;
      };
    };
  }
}

export class DriveAuthExpiredError extends Error {
  constructor() {
    super('Google Drive 로그인 세션이 만료되었습니다. 다시 연결해 주세요.');
    this.name = 'DriveAuthExpiredError';
  }
}

let gisLoadPromise: Promise<void> | null = null;

export function loadGisScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('브라우저 환경에서만 지원됩니다.'));
  }
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }
  if (gisLoadPromise) return gisLoadPromise;

  gisLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${GIS_SCRIPT_URL}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Google 로그인 스크립트를 불러오지 못했습니다.')), {
        once: true,
      });
      return;
    }

    const script = document.createElement('script');
    script.src = GIS_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      if (window.google?.accounts?.oauth2) {
        resolve();
      } else {
        reject(new Error('Google OAuth 클라이언트를 초기화할 수 없습니다.'));
      }
    };
    script.onerror = () => {
      gisLoadPromise = null;
      reject(new Error('Google 로그인 스크립트를 불러오지 못했습니다. 네트워크를 확인하세요.'));
    };
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

function openTokenPopup(
  oauth2: GoogleAccountsOAuth2,
  clientId: string,
  prompt: '' | 'consent' | 'select_account',
): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: GOOGLE_SCOPES,
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(new Error(resp.error_description || resp.error || 'Google 로그인에 실패했습니다.'));
          return;
        }
        resolve(resp.access_token);
      },
      error_callback: (err) => {
        if (
          err?.type === 'popup_failed_to_open' ||
          err?.message?.toLowerCase().includes('popup')
        ) {
          reject(
            new Error(
              '팝업 창을 열지 못했습니다. 브라우저(또는 사파리) 설정에서 팝업 차단을 해제한 뒤 다시 눌러주세요.',
            ),
          );
          return;
        }
        reject(new Error(err?.message || 'Google 로그인 팝업이 닫혔거나 차단되었습니다.'));
      },
    });
    client.requestAccessToken({ prompt });
  });
}

export function requestDriveAccessToken(
  clientId: string,
  prompt: '' | 'consent' | 'select_account' = 'select_account',
): Promise<string> {
  const trimmed = clientId.trim();
  if (!trimmed) {
    return Promise.reject(new Error('Google OAuth Client ID를 먼저 입력해 주세요.'));
  }

  // Call synchronously inside the user click gesture whenever GIS is already loaded
  const oauth2 = window.google?.accounts?.oauth2;
  if (oauth2) {
    return openTokenPopup(oauth2, trimmed, prompt);
  }

  return loadGisScript().then(() => {
    const loadedOAuth2 = window.google?.accounts?.oauth2;
    if (!loadedOAuth2) {
      throw new Error('Google OAuth 라이브러리를 찾을 수 없습니다.');
    }
    return openTokenPopup(loadedOAuth2, trimmed, prompt);
  });
}

export function revokeDriveToken(accessToken: string): void {
  try {
    window.google?.accounts?.oauth2?.revoke(accessToken);
  } catch {
    // ignore
  }
}

export function startDriveRedirectLogin(clientId: string): void {
  const trimmed = clientId.trim();
  if (!trimmed) {
    throw new Error('Google OAuth Client ID를 먼저 입력해 주세요.');
  }

  const params = new URLSearchParams({
    client_id: trimmed,
    redirect_uri: window.location.origin,
    response_type: 'token',
    scope: GOOGLE_SCOPES,
    include_granted_scopes: 'true',
    prompt: 'select_account',
    state: OAUTH_REDIRECT_STATE,
  });

  window.location.assign(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
}

export function consumeDriveRedirectTokenFromHash(): {
  accessToken?: string;
  error?: string;
} | null {
  if (typeof window === 'undefined') return null;
  const hash = window.location.hash;
  if (!hash || hash.length < 2) return null;

  const params = new URLSearchParams(hash.slice(1));
  if (params.get('state') !== OAUTH_REDIRECT_STATE) return null;

  window.history.replaceState(null, '', window.location.pathname + window.location.search);

  const accessToken = params.get('access_token');
  if (accessToken) {
    return { accessToken };
  }

  const error = params.get('error_description') || params.get('error') || 'Google 로그인에 실패했습니다.';
  return { error };
}

export interface ServerTokenResult {
  connected: boolean;
  accessToken?: string;
  expiresIn?: number;
  expired?: boolean;
  missingEnv?: boolean;
  serverUnavailable?: boolean;
  invalidSyncKey?: boolean;
  invalidUserToken?: boolean;
  serverSyncConfigured?: boolean;
  mode?: 'sync_key' | 'user_token' | 'cookie';
}

export function consumeUserTokenFromUrl(): string | null {
  if (typeof window === 'undefined') return null;

  const searchParams = new URLSearchParams(window.location.search);
  const queryToken = searchParams.get('ut')?.trim();
  if (queryToken) {
    searchParams.delete('ut');
    const nextQuery = searchParams.toString();
    const nextUrl =
      window.location.pathname + (nextQuery ? `?${nextQuery}` : '') + window.location.hash;
    window.history.replaceState(null, '', nextUrl);
    return queryToken;
  }

  const hash = window.location.hash;
  if (hash && hash.length > 1) {
    const hashParams = new URLSearchParams(hash.slice(1));
    if (hashParams.get('state') !== OAUTH_REDIRECT_STATE) {
      const hashToken = hashParams.get('ut')?.trim();
      if (hashToken) {
        hashParams.delete('ut');
        const nextHash = hashParams.toString();
        const nextUrl =
          window.location.pathname + window.location.search + (nextHash ? `#${nextHash}` : '');
        window.history.replaceState(null, '', nextUrl);
        return hashToken;
      }
    }
  }

  return null;
}

export type QuickUrlAction =
  | {
      type: 'add_todo';
      title: string;
      memo?: string;
      dueDate?: string;
      dueTime?: string;
      quadrant?: 'q1' | 'q2' | 'q3' | 'q4' | 'unassigned';
    }
  | {
      type: 'add_note';
      title?: string;
      content: string;
    };

export function consumeQuickActionFromUrl(): QuickUrlAction | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);

  const addTodoText = params.get('add_todo')?.trim();
  const addNoteText = params.get('add_note')?.trim();
  const shareTitle = params.get('share_title')?.trim() || '';
  const shareText = params.get('share_text')?.trim() || '';
  const shareUrl = params.get('share_url')?.trim() || '';

  if (!addTodoText && !addNoteText && !shareTitle && !shareText && !shareUrl) {
    return null;
  }

  let action: QuickUrlAction | null = null;

  if (addTodoText) {
    const qRaw = params.get('quadrant')?.trim();
    const quadrant =
      qRaw === 'q1' || qRaw === 'q2' || qRaw === 'q3' || qRaw === 'q4' || qRaw === 'unassigned'
        ? qRaw
        : undefined;
    action = {
      type: 'add_todo',
      title: addTodoText,
      memo: params.get('memo')?.trim() || undefined,
      dueDate: params.get('due')?.trim() || undefined,
      dueTime: params.get('time')?.trim() || undefined,
      quadrant,
    };
  } else if (addNoteText) {
    action = {
      type: 'add_note',
      title: params.get('title')?.trim() || '',
      content: addNoteText,
    };
  } else {
    const combined = [shareText, shareUrl].filter(Boolean).join('\n');
    action = {
      type: 'add_note',
      title: shareTitle,
      content: combined || shareTitle,
    };
  }

  for (const key of [
    'add_todo',
    'add_note',
    'title',
    'memo',
    'due',
    'time',
    'quadrant',
    'share_title',
    'share_text',
    'share_url',
  ]) {
    params.delete(key);
  }
  const nextQuery = params.toString();
  const nextUrl =
    window.location.pathname + (nextQuery ? `?${nextQuery}` : '') + window.location.hash;
  window.history.replaceState(null, '', nextUrl);

  return action;
}

export function consumeSyncKeyFromUrl(): string | null {
  if (typeof window === 'undefined') return null;

  const searchParams = new URLSearchParams(window.location.search);
  const queryKey = searchParams.get('key')?.trim();
  if (queryKey) {
    searchParams.delete('key');
    const nextQuery = searchParams.toString();
    const nextUrl =
      window.location.pathname + (nextQuery ? `?${nextQuery}` : '') + window.location.hash;
    window.history.replaceState(null, '', nextUrl);
    return queryKey;
  }

  const hash = window.location.hash;
  if (hash && hash.length > 1) {
    const hashParams = new URLSearchParams(hash.slice(1));
    if (hashParams.get('state') !== OAUTH_REDIRECT_STATE) {
      const hashKey = hashParams.get('key')?.trim();
      if (hashKey) {
        hashParams.delete('key');
        const nextHash = hashParams.toString();
        const nextUrl =
          window.location.pathname + window.location.search + (nextHash ? `#${nextHash}` : '');
        window.history.replaceState(null, '', nextUrl);
        return hashKey;
      }
    }
  }

  return null;
}

export function startServerGoogleLogin(): void {
  window.location.assign('/api/auth/login');
}

export async function fetchServerGoogleToken(
  syncKey?: string,
  userToken?: string,
): Promise<ServerTokenResult> {
  try {
    const headers: Record<string, string> = {};
    const trimmedUt = userToken?.trim();
    if (trimmedUt) {
      headers['x-user-token'] = trimmedUt;
    }
    const trimmedKey = syncKey?.trim();
    if (trimmedKey) {
      headers['x-sync-key'] = trimmedKey;
    }

    const res = await fetch('/api/auth/token', {
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
      headers,
    });
    const contentType = res.headers.get('content-type') || '';
    if (!res.ok || !contentType.includes('application/json')) {
      return { connected: false, serverUnavailable: true };
    }
    const json = (await res.json()) as {
      connected?: boolean;
      access_token?: string;
      expires_in?: number;
      expired?: boolean;
      missingEnv?: boolean;
      invalidSyncKey?: boolean;
      invalidUserToken?: boolean;
      serverSyncConfigured?: boolean;
      mode?: 'sync_key' | 'user_token' | 'cookie';
    };
    return {
      connected: Boolean(json.connected && json.access_token),
      accessToken: json.access_token,
      expiresIn: json.expires_in,
      expired: json.expired,
      missingEnv: json.missingEnv,
      invalidSyncKey: json.invalidSyncKey,
      invalidUserToken: json.invalidUserToken,
      serverSyncConfigured: json.serverSyncConfigured,
      mode: json.mode,
    };
  } catch {
    return { connected: false, serverUnavailable: true };
  }
}

export async function fetchPersonalSyncToken(userToken?: string): Promise<{
  ok: boolean;
  userToken?: string;
  error?: string;
}> {
  try {
    const headers: Record<string, string> = {};
    if (userToken?.trim()) {
      headers['x-user-token'] = userToken.trim();
    }
    const res = await fetch('/api/auth/personal-link', {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
      headers,
    });
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return { ok: false, error: '배포된 웹 환경에서만 개인 연동 URL을 발급할 수 있습니다.' };
    }
    const json = (await res.json()) as { ok?: boolean; userToken?: string; error?: string };
    if (!res.ok || !json.ok || !json.userToken) {
      if (json.error === 'not_authenticated') {
        return { ok: false, error: '먼저 Google 계정으로 로그인한 뒤 다시 눌러주세요.' };
      }
      return { ok: false, error: json.error || '개인 연동 URL을 발급하지 못했습니다.' };
    }
    return { ok: true, userToken: json.userToken };
  } catch {
    return { ok: false, error: '네트워크 오류로 개인 연동 URL을 발급하지 못했습니다.' };
  }
}

export async function fetchServerSetupRefreshToken(syncKey?: string): Promise<{
  ok: boolean;
  refreshToken?: string;
  serverSyncConfigured?: boolean;
  error?: string;
}> {
  try {
    const headers: Record<string, string> = {};
    const trimmedKey = syncKey?.trim();
    if (trimmedKey) {
      headers['x-sync-key'] = trimmedKey;
    }
    const res = await fetch('/api/auth/setup-token', {
      method: 'POST',
      credentials: 'include',
      cache: 'no-store',
      headers,
    });
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return { ok: false, error: 'Vercel 배포 환경에서만 서버 토큰을 발급할 수 있습니다.' };
    }
    const json = (await res.json()) as {
      ok?: boolean;
      refreshToken?: string;
      serverSyncConfigured?: boolean;
      error?: string;
    };
    if (!res.ok || !json.ok || !json.refreshToken) {
      if (json.error === 'not_authenticated') {
        return {
          ok: false,
          error: '먼저 [Google 영구 자동 연동]으로 로그인한 뒤 다시 눌러주세요.',
        };
      }
      return {
        ok: false,
        error: json.error || '서버 토큰을 불러오지 못했습니다.',
      };
    }
    return {
      ok: true,
      refreshToken: json.refreshToken,
      serverSyncConfigured: json.serverSyncConfigured,
    };
  } catch {
    return { ok: false, error: '네트워크 오류로 서버 토큰을 불러오지 못했습니다.' };
  }
}

export async function logoutServerGoogle(): Promise<void> {
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
    });
  } catch {
    // ignore
  }
}

const SERVER_AUTH_ERROR_MAP: Record<string, string> = {
  missing_server_env:
    'Vercel 환경변수에 GOOGLE_CLIENT_SECRET과 VITE_GOOGLE_CLIENT_ID를 먼저 등록해 주세요.',
  invalid_state: '로그인 보안 검증에 실패했습니다. 다시 시도해 주세요.',
  no_refresh_token:
    'Google에서 영구 로그인 토큰을 받지 못했습니다. Google 계정 권한에서 앱을 제거한 뒤 다시 연결해 주세요.',
  token_exchange_failed: 'Google 인증 토큰 발급에 실패했습니다. 잠시 후 다시 시도해 주세요.',
  access_denied: 'Google 로그인 권한 동의가 취소되었습니다.',
};

export function consumeServerAuthQueryParams(): {
  justConnected?: boolean;
  error?: string;
} | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const connected = params.get('google_connected');
  const authError = params.get('auth_error');
  if (!connected && !authError) return null;

  params.delete('google_connected');
  params.delete('auth_error');
  const nextQuery = params.toString();
  const nextUrl =
    window.location.pathname + (nextQuery ? `?${nextQuery}` : '') + window.location.hash;
  window.history.replaceState(null, '', nextUrl);

  if (authError) {
    return {
      error: SERVER_AUTH_ERROR_MAP[authError] || `Google 로그인 오류: ${authError}`,
    };
  }
  return { justConnected: true };
}

interface DriveFileMeta {
  id: string;
  name: string;
  modifiedTime?: string;
}

export async function findBackupFile(accessToken: string): Promise<DriveFileMeta | null> {
  const q = encodeURIComponent(`name='${BACKUP_FILENAME}' and trashed=false`);
  const url = `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${q}&fields=files(id,name,modifiedTime)&orderBy=modifiedTime desc`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (res.status === 401) throw new DriveAuthExpiredError();
  if (!res.ok) {
    throw new Error(`Google Drive 조회 실패 (HTTP ${res.status})`);
  }

  const json = (await res.json()) as { files?: DriveFileMeta[] };
  return json.files && json.files.length > 0 ? json.files[0] : null;
}

export async function downloadBackupFromDrive(
  accessToken: string,
): Promise<{ fileId: string; modifiedTime?: string; data: AppData } | null> {
  const file = await findBackupFile(accessToken);
  if (!file) return null;

  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${file.id}?alt=media`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (res.status === 401) throw new DriveAuthExpiredError();
  if (!res.ok) {
    throw new Error(`Google Drive 백업 다운로드 실패 (HTTP ${res.status})`);
  }

  const text = await res.text();
  const data = parseImportedData(text);
  return {
    fileId: file.id,
    modifiedTime: file.modifiedTime,
    data,
  };
}

export async function uploadBackupToDrive(
  accessToken: string,
  data: AppData,
  existingFileId?: string | null,
  options?: { keepalive?: boolean },
): Promise<{ fileId: string; modifiedTime?: string }> {
  const content = JSON.stringify(data, null, 2);
  const useKeepalive = Boolean(options?.keepalive && content.length < 55_000);

  if (existingFileId) {
    const res = await fetch(
      `https://www.googleapis.com/upload/drive/v3/files/${existingFileId}?uploadType=media&fields=id,modifiedTime`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: content,
        keepalive: useKeepalive,
      },
    );
    if (res.status === 401) throw new DriveAuthExpiredError();
    if (res.ok) {
      const json = (await res.json()) as { id: string; modifiedTime?: string };
      return { fileId: json.id, modifiedTime: json.modifiedTime };
    }
    if (res.status !== 404) {
      throw new Error(`Google Drive 업로드 실패 (HTTP ${res.status})`);
    }
  }

  const boundary = 'focus_matrix_multipart_boundary';
  const metadata = {
    name: BACKUP_FILENAME,
    parents: ['appDataFolder'],
    mimeType: 'application/json',
  };

  const multipartBody = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    content,
    `--${boundary}--`,
  ].join('\r\n');

  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,modifiedTime',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    },
  );

  if (res.status === 401) throw new DriveAuthExpiredError();
  if (!res.ok) {
    throw new Error(`Google Drive 백업 생성 실패 (HTTP ${res.status})`);
  }

  const json = (await res.json()) as { id: string; modifiedTime?: string };
  return { fileId: json.id, modifiedTime: json.modifiedTime };
}
