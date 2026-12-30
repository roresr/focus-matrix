import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  deleteGoogleCalendarEvent,
  fetchGoogleCalendarEvents,
  moveGoogleCalendarEvent,
  upsertTodoToGoogleCalendar,
} from '../services/googleCalendar';
import {
  DriveAuthExpiredError,
  QuickUrlAction,
  consumeDriveRedirectTokenFromHash,
  consumeQuickActionFromUrl,
  consumeServerAuthQueryParams,
  consumeSyncKeyFromUrl,
  consumeUserTokenFromUrl,
  downloadBackupFromDrive,
  fetchServerGoogleToken,
  findBackupFile,
  loadGisScript,
  logoutServerGoogle,
  requestDriveAccessToken,
  revokeDriveToken,
  startDriveRedirectLogin,
  startServerGoogleLogin,
  uploadBackupToDrive,
} from '../services/googleDrive';
import {
  AppData,
  QUADRANT_META,
  GoogleCalendarEvent,
  HabitItem,
  NoteColor,
  NoteItem,
  TodoItem,
  TodoQuadrant,
} from '../types';
import { formatKoreanDate } from '../utils/date';
import {
  createSeedData,
  exportAppData,
  loadAppData,
  loadGoogleClientId,
  loadSyncKey,
  loadUserToken,
  parseImportedData,
  saveAppData,
  saveGoogleClientId,
  saveSyncKey,
  saveUserToken,
} from '../utils/storage';

interface AddTodoInput {
  title: string;
  memo?: string;
  quadrant?: TodoQuadrant;
  dueDate?: string;
  dueTime?: string;
}

interface AddHabitInput {
  title: string;
  color: string;
  frequency: 'daily' | 'weekly_target';
  weeklyTarget: number;
}

interface AddNoteInput {
  title?: string;
  content?: string;
  color?: NoteColor;
}

export type DriveSyncStatus =
  | 'disconnected'
  | 'connecting'
  | 'syncing'
  | 'synced'
  | 'expired'
  | 'error';

interface AppContextValue {
  data: AppData;
  toast: string | null;
  showToast: (message: string) => void;
  addTodo: (input: AddTodoInput) => void;
  updateTodo: (id: string, patch: Partial<Omit<TodoItem, 'id' | 'createdAt'>>) => void;
  deleteTodo: (id: string) => void;
  toggleTodo: (id: string) => void;
  moveTodoQuadrant: (id: string, quadrant: TodoQuadrant) => void;
  rescheduleTodo: (id: string, dueDate?: string, dueTime?: string) => void;
  archiveOverdueTodo: (id: string) => void;
  restoreArchivedDueDate: (id: string) => void;
  addHabit: (input: AddHabitInput) => void;
  updateHabit: (id: string, patch: Partial<Omit<HabitItem, 'id' | 'createdAt'>>) => void;
  deleteHabit: (id: string) => void;
  deleteHabits: (ids: string[]) => void;
  toggleHabitLog: (habitId: string, dateKey: string) => void;
  addNote: (input?: AddNoteInput) => NoteItem;
  updateNote: (id: string, patch: Partial<Omit<NoteItem, 'id' | 'createdAt'>>) => void;
  deleteNote: (id: string) => void;
  deleteNotes: (ids: string[]) => void;
  togglePinNote: (id: string) => void;
  toggleTheme: () => void;
  toggleHideCompleted: () => void;
  exportData: () => void;
  importData: (rawJson: string) => void;
  clearSampleData: () => void;
  resetDemoData: () => void;
  googleClientId: string;
  setGoogleClientId: (clientId: string) => void;
  syncKey: string;
  userToken: string;
  authMode: 'sync_key' | 'user_token' | 'cookie' | 'client' | null;
  connectWithSyncKey: (key: string) => Promise<boolean>;
  driveStatus: DriveSyncStatus;
  driveLastSyncedAt: string | null;
  driveError: string | null;
  connectGoogleDrive: () => Promise<void>;
  connectGoogleDriveRedirect: () => void;
  connectGooglePermanent: () => void;
  disconnectGoogleDrive: () => void;
  syncNowToDrive: () => Promise<void>;
  restoreFromDriveNow: () => Promise<void>;
  isGoogleConnected: boolean;
  googleEvents: GoogleCalendarEvent[];
  calendarSyncLoading: boolean;
  calendarSyncError: string | null;
  refreshGoogleCalendar: (startDateKey: string, endDateKey: string) => Promise<void>;
  moveGoogleEventToDate: (event: GoogleCalendarEvent, targetDateKey: string) => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function formatSyncTime(isoOrDate = new Date()): string {
  return isoOrDate.toLocaleTimeString('ko-KR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<AppData>(() => loadAppData());
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const [googleClientId, setGoogleClientIdState] = useState<string>(() => loadGoogleClientId());
  const [syncKey, setSyncKeyState] = useState<string>(() => loadSyncKey());
  const [userToken, setUserTokenState] = useState<string>(() => loadUserToken());
  const [authMode, setAuthMode] = useState<'sync_key' | 'user_token' | 'cookie' | 'client' | null>(
    null,
  );
  const [driveStatus, setDriveStatus] = useState<DriveSyncStatus>('disconnected');
  const [driveLastSyncedAt, setDriveLastSyncedAt] = useState<string | null>(null);
  const [driveError, setDriveError] = useState<string | null>(null);

  const syncKeyRef = useRef<string>(syncKey);
  syncKeyRef.current = syncKey;
  const userTokenRef = useRef<string>(userToken);
  userTokenRef.current = userToken;
  const authModeRef = useRef<'sync_key' | 'user_token' | 'cookie' | 'client' | null>(authMode);
  authModeRef.current = authMode;
  const driveTokenRef = useRef<string | null>(null);
  const driveFileIdRef = useRef<string | null>(null);
  const usingServerAuthRef = useRef<boolean>(false);
  const tokenRefreshTimerRef = useRef<number | null>(null);
  const skipNextAutoUploadRef = useRef<boolean>(false);
  const lastUploadedAtRef = useRef<number>(data.updatedAt);
  const lastRemoteModifiedTimeRef = useRef<string | null>(null);
  const lastPullCheckRef = useRef<number>(0);
  const isPullingRef = useRef<boolean>(false);
  const isUploadingRef = useRef<boolean>(false);
  const dataRef = useRef<AppData>(data);
  dataRef.current = data;

  const [googleEvents, setGoogleEvents] = useState<GoogleCalendarEvent[]>([]);
  const [calendarSyncLoading, setCalendarSyncLoading] = useState(false);
  const [calendarSyncError, setCalendarSyncError] = useState<string | null>(null);
  const lastCalendarRangeRef = useRef<{ start: string; end: string } | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 2600);
  }, []);

  useEffect(() => {
    saveAppData(data);
  }, [data]);

  useEffect(() => {
    const isDark = data.settings.theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#09090b' : '#fafafa');
    }
  }, [data.settings.theme]);

  useEffect(() => {
    loadGisScript().catch(() => {});
  }, []);

  const setGoogleClientId = useCallback((clientId: string) => {
    const trimmed = clientId.trim();
    setGoogleClientIdState(trimmed);
    saveGoogleClientId(trimmed);
  }, []);

  const scheduleSilentServerRefresh = useCallback((expiresInSeconds = 3600) => {
    if (tokenRefreshTimerRef.current !== null) {
      window.clearTimeout(tokenRefreshTimerRef.current);
    }
    const refreshDelayMs = Math.max(60_000, (expiresInSeconds - 180) * 1000);
    tokenRefreshTimerRef.current = window.setTimeout(async () => {
      if (!usingServerAuthRef.current) return;
      const res = await fetchServerGoogleToken(syncKeyRef.current, userTokenRef.current);
      if (res.connected && res.accessToken) {
        driveTokenRef.current = res.accessToken;
        scheduleSilentServerRefresh(res.expiresIn);
      } else if (res.expired) {
        usingServerAuthRef.current = false;
        driveTokenRef.current = null;
        setDriveStatus('expired');
        setDriveError(
          res.mode === 'sync_key'
            ? '서버 고정 GOOGLE_REFRESH_TOKEN이 만료되었습니다. 새 토큰을 발급해 Vercel 환경변수를 갱신해 주세요.'
            : 'Google 영구 연결이 만료되었습니다. 다시 연결해 주세요.',
        );
      }
    }, refreshDelayMs);
  }, []);

  const handleDriveFailure = useCallback(
    async (err: unknown): Promise<boolean> => {
      if (err instanceof DriveAuthExpiredError) {
        if (usingServerAuthRef.current) {
          const refreshed = await fetchServerGoogleToken(syncKeyRef.current, userTokenRef.current);
          if (refreshed.connected && refreshed.accessToken) {
            driveTokenRef.current = refreshed.accessToken;
            scheduleSilentServerRefresh(refreshed.expiresIn);
            return true;
          }
          usingServerAuthRef.current = false;
        }
        driveTokenRef.current = null;
        setDriveStatus('expired');
        setDriveError(err.message);
        return false;
      }
      setDriveStatus('error');
      setDriveError(err instanceof Error ? err.message : 'Google Drive 동기화 오류가 발생했습니다.');
      return false;
    },
    [scheduleSilentServerRefresh],
  );

  // Debounced auto-backup to Google Drive ONLY when local data.updatedAt is newer than lastUploadedAtRef
  useEffect(() => {
    if (driveStatus !== 'synced' || !driveTokenRef.current) return;
    if (data.updatedAt === 0) return;
    if (skipNextAutoUploadRef.current) {
      skipNextAutoUploadRef.current = false;
      return;
    }
    if (data.updatedAt <= lastUploadedAtRef.current) return;

    const timer = window.setTimeout(async () => {
      const token = driveTokenRef.current;
      if (!token || isUploadingRef.current) return;
      const snapshot = dataRef.current;
      if (snapshot.updatedAt <= lastUploadedAtRef.current) return;

      isUploadingRef.current = true;
      try {
        setDriveStatus('syncing');
        const result = await uploadBackupToDrive(token, snapshot, driveFileIdRef.current);
        driveFileIdRef.current = result.fileId;
        if (result.modifiedTime) {
          lastRemoteModifiedTimeRef.current = result.modifiedTime;
        }
        lastUploadedAtRef.current = Math.max(lastUploadedAtRef.current, snapshot.updatedAt);
        setDriveStatus('synced');
        setDriveLastSyncedAt(formatSyncTime());
        setDriveError(null);
      } catch (err) {
        handleDriveFailure(err);
      } finally {
        isUploadingRef.current = false;
      }
    }, 250);

    return () => window.clearTimeout(timer);
  }, [data.updatedAt, driveStatus, handleDriveFailure]);

  // Flush pending upload immediately when tab/WebView hides or closes (important for quick watch/Muse adds)
  useEffect(() => {
    const flushPendingUpload = () => {
      const token = driveTokenRef.current;
      const snapshot = dataRef.current;
      if (!token || snapshot.updatedAt === 0) return;
      if (snapshot.updatedAt <= lastUploadedAtRef.current) return;
      lastUploadedAtRef.current = snapshot.updatedAt;
      void uploadBackupToDrive(token, snapshot, driveFileIdRef.current, { keepalive: true }).catch(
        () => {},
      );
    };

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        flushPendingUpload();
      }
    };

    window.addEventListener('pagehide', flushPendingUpload);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flushPendingUpload);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const refreshGoogleCalendar = useCallback(
    async (startDateKey: string, endDateKey: string) => {
      lastCalendarRangeRef.current = { start: startDateKey, end: endDateKey };
      const token = driveTokenRef.current;
      if (!token) {
        setGoogleEvents([]);
        return;
      }
      setCalendarSyncLoading(true);
      setCalendarSyncError(null);
      try {
        const events = await fetchGoogleCalendarEvents(token, startDateKey, endDateKey);
        setGoogleEvents(events);
      } catch (err) {
        if (err instanceof DriveAuthExpiredError) {
          driveTokenRef.current = null;
          setDriveStatus('expired');
          setDriveError(err.message);
        } else {
          setCalendarSyncError(
            err instanceof Error ? err.message : 'Google 캘린더 일정을 불러오지 못했습니다.',
          );
        }
      } finally {
        setCalendarSyncLoading(false);
      }
    },
    [],
  );

  const syncTodoToGoogle = useCallback(async (todo: TodoItem) => {
    const token = driveTokenRef.current;
    if (!token) return;
    try {
      if (todo.dueDate) {
        const eventId = await upsertTodoToGoogleCalendar(token, todo);
        if (eventId && eventId !== todo.googleEventId) {
          setData((prev) => ({
            ...prev,
            updatedAt: Date.now(),
            todos: prev.todos.map((t) => (t.id === todo.id ? { ...t, googleEventId: eventId } : t)),
          }));
        }
      } else if (todo.googleEventId) {
        await deleteGoogleCalendarEvent(token, todo.googleEventId);
        setData((prev) => ({
          ...prev,
          updatedAt: Date.now(),
          todos: prev.todos.map((t) =>
            t.id === todo.id ? { ...t, googleEventId: undefined } : t,
          ),
        }));
      }
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        driveTokenRef.current = null;
        setDriveStatus('expired');
        setDriveError(err.message);
      } else {
        setCalendarSyncError(
          err instanceof Error ? err.message : 'Google 캘린더에 할 일을 반영하지 못했습니다.',
        );
      }
    }
  }, []);

  const moveGoogleEventToDate = useCallback(
    async (event: GoogleCalendarEvent, targetDateKey: string) => {
      if (event.dateKey === targetDateKey) return;
      const token = driveTokenRef.current;
      if (!token) {
        showToast('Google 캘린더에 먼저 연결해 주세요.');
        return;
      }

      // Optimistically update local list
      setGoogleEvents((prev) =>
        prev.map((ev) => (ev.id === event.id ? { ...ev, dateKey: targetDateKey } : ev)),
      );

      try {
        await moveGoogleCalendarEvent(token, event, targetDateKey);
        showToast(
          `구글 일정을 ${formatKoreanDate(targetDateKey, { includeWeekday: true })}로 옮겼어요.`,
        );
        if (lastCalendarRangeRef.current) {
          void refreshGoogleCalendar(
            lastCalendarRangeRef.current.start,
            lastCalendarRangeRef.current.end,
          );
        }
      } catch (err) {
        setGoogleEvents((prev) =>
          prev.map((ev) => (ev.id === event.id ? { ...ev, dateKey: event.dateKey } : ev)),
        );
        if (err instanceof DriveAuthExpiredError) {
          driveTokenRef.current = null;
          setDriveStatus('expired');
          setDriveError(err.message);
        } else {
          setCalendarSyncError(
            err instanceof Error ? err.message : 'Google 캘린더 일정 이동에 실패했습니다.',
          );
        }
      }
    },
    [refreshGoogleCalendar, showToast],
  );

  const completeDriveConnection = useCallback(
    async (token: string, options?: { silent?: boolean }) => {
      const silent = Boolean(options?.silent);
      driveTokenRef.current = token;
      setDriveStatus('syncing');
      setCalendarSyncError(null);

      const initialUpdatedAt = dataRef.current.updatedAt;
      const remote = await downloadBackupFromDrive(token);
      let latestData = dataRef.current;

      if (remote) {
        driveFileIdRef.current = remote.fileId;
        if (remote.modifiedTime) {
          lastRemoteModifiedTimeRef.current = remote.modifiedTime;
        }
        if (initialUpdatedAt === 0 && latestData.updatedAt > 0) {
          // User added items on a fresh session (e.g. Muse) before initial Drive download finished:
          // merge newly created non-sample items into remote data instead of overwriting either side.
          const remoteTodoIds = new Set(remote.data.todos.map((t) => t.id));
          const newLocalTodos = latestData.todos.filter(
            (t) => !t.isSample && !remoteTodoIds.has(t.id),
          );
          const remoteHabitIds = new Set(remote.data.habits.map((h) => h.id));
          const newLocalHabits = latestData.habits.filter(
            (h) => !h.isSample && !remoteHabitIds.has(h.id),
          );
          const remoteNoteIds = new Set(remote.data.notes.map((n) => n.id));
          const newLocalNotes = latestData.notes.filter((n) => !remoteNoteIds.has(n.id));
          const merged: AppData = {
            ...remote.data,
            updatedAt: Date.now(),
            todos: [...newLocalTodos, ...remote.data.todos],
            habits: [...remote.data.habits, ...newLocalHabits],
            notes: [...newLocalNotes, ...remote.data.notes],
          };
          skipNextAutoUploadRef.current = true;
          latestData = merged;
          setData(merged);
          const uploaded = await uploadBackupToDrive(token, merged, driveFileIdRef.current);
          driveFileIdRef.current = uploaded.fileId;
          if (uploaded.modifiedTime) {
            lastRemoteModifiedTimeRef.current = uploaded.modifiedTime;
          }
          lastUploadedAtRef.current = merged.updatedAt;
          setDriveStatus('synced');
          setDriveLastSyncedAt(formatSyncTime());
          if (!silent) showToast('구글 드라이브 데이터와 새로 추가한 항목을 병합했어요.');
        } else if (latestData.updatedAt === 0 || remote.data.updatedAt > latestData.updatedAt) {
          skipNextAutoUploadRef.current = true;
          latestData = remote.data;
          lastUploadedAtRef.current = remote.data.updatedAt;
          setData(remote.data);
          setDriveStatus('synced');
          setDriveLastSyncedAt(formatSyncTime());
          if (!silent) showToast('구글 드라이브 백업 복원 및 캘린더 연동이 완료됐어요.');
        } else if (latestData.updatedAt > remote.data.updatedAt) {
          const uploaded = await uploadBackupToDrive(token, latestData, driveFileIdRef.current);
          driveFileIdRef.current = uploaded.fileId;
          if (uploaded.modifiedTime) {
            lastRemoteModifiedTimeRef.current = uploaded.modifiedTime;
          }
          lastUploadedAtRef.current = latestData.updatedAt;
          setDriveStatus('synced');
          setDriveLastSyncedAt(formatSyncTime());
          if (!silent) showToast('구글 드라이브 및 캘린더 양방향 연동이 켜졌어요.');
        } else {
          lastUploadedAtRef.current = latestData.updatedAt;
          setDriveStatus('synced');
          setDriveLastSyncedAt(formatSyncTime());
          if (!silent) showToast('구글 드라이브 및 캘린더 양방향 연동이 켜졌어요.');
        }
      } else {
        const uploaded = await uploadBackupToDrive(token, latestData, driveFileIdRef.current);
        driveFileIdRef.current = uploaded.fileId;
        if (uploaded.modifiedTime) {
          lastRemoteModifiedTimeRef.current = uploaded.modifiedTime;
        }
        lastUploadedAtRef.current = latestData.updatedAt;
        setDriveStatus('synced');
        setDriveLastSyncedAt(formatSyncTime());
        if (!silent) showToast('구글 드라이브 및 캘린더 양방향 연동이 켜졌어요.');
      }

      lastPullCheckRef.current = Date.now();

      const unlinkedDated = latestData.todos.filter((t) => t.dueDate && !t.googleEventId && !t.completed);
      for (const todo of unlinkedDated) {
        await syncTodoToGoogle(todo);
      }

      if (lastCalendarRangeRef.current) {
        await refreshGoogleCalendar(
          lastCalendarRangeRef.current.start,
          lastCalendarRangeRef.current.end,
        );
      }
    },
    [refreshGoogleCalendar, showToast, syncTodoToGoogle],
  );

  // Real-time multi-device sync:
  // 1) Immediate pull on tab focus / visibility return / pageshow / online (1s throttle)
  // 2) Lightweight 5s metadata poll while tab is visible (only downloads when Drive modifiedTime changed)
  useEffect(() => {
    const pullIfRemoteNewer = async (options?: { force?: boolean }) => {
      if (document.visibilityState !== 'visible') return;
      const token = driveTokenRef.current;
      if (!token || isPullingRef.current || isUploadingRef.current) return;
      const minGapMs = options?.force ? 1_000 : 4_500;
      if (Date.now() - lastPullCheckRef.current < minGapMs) return;
      if (dataRef.current.updatedAt > lastUploadedAtRef.current) return;

      isPullingRef.current = true;
      lastPullCheckRef.current = Date.now();
      try {
        const meta = await findBackupFile(token);
        if (!meta) return;
        driveFileIdRef.current = meta.id;

        if (
          !options?.force &&
          meta.modifiedTime &&
          lastRemoteModifiedTimeRef.current === meta.modifiedTime
        ) {
          return;
        }

        const remote = await downloadBackupFromDrive(token);
        if (remote) {
          driveFileIdRef.current = remote.fileId;
          if (remote.modifiedTime) {
            lastRemoteModifiedTimeRef.current = remote.modifiedTime;
          }
          // Re-check local dirty flag after async download so we never clobber an edit made mid-flight
          if (
            dataRef.current.updatedAt <= lastUploadedAtRef.current &&
            remote.data.updatedAt > dataRef.current.updatedAt
          ) {
            skipNextAutoUploadRef.current = true;
            lastUploadedAtRef.current = remote.data.updatedAt;
            setData(remote.data);
            setDriveLastSyncedAt(formatSyncTime());
            if (lastCalendarRangeRef.current) {
              void refreshGoogleCalendar(
                lastCalendarRangeRef.current.start,
                lastCalendarRangeRef.current.end,
              );
            }
          }
        }
      } catch (err) {
        if (err instanceof DriveAuthExpiredError) {
          await handleDriveFailure(err);
        }
      } finally {
        isPullingRef.current = false;
      }
    };

    const onFocus = () => {
      void pullIfRemoteNewer({ force: true });
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void pullIfRemoteNewer({ force: true });
      }
    };
    const onPageShow = () => {
      void pullIfRemoteNewer({ force: true });
    };
    const onOnline = () => {
      void pullIfRemoteNewer({ force: true });
    };

    const pollTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void pullIfRemoteNewer();
      }
    }, 5_000);

    window.addEventListener('focus', onFocus);
    window.addEventListener('pageshow', onPageShow);
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(pollTimer);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('pageshow', onPageShow);
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [handleDriveFailure, refreshGoogleCalendar]);

  // Restore session on mount: URL/saved user token (?ut=), sync key (?key=), server cookie refresh token, OR hash token
  useEffect(() => {
    const urlUserToken = consumeUserTokenFromUrl();
    if (urlUserToken) {
      saveUserToken(urlUserToken);
      userTokenRef.current = urlUserToken;
      setUserTokenState(urlUserToken);
    }

    const urlSyncKey = consumeSyncKeyFromUrl();
    if (urlSyncKey) {
      saveSyncKey(urlSyncKey);
      syncKeyRef.current = urlSyncKey;
      setSyncKeyState(urlSyncKey);
    }

    const quickAction: QuickUrlAction | null = consumeQuickActionFromUrl();
    const runQuickAction = () => {
      if (!quickAction) return;
      if (quickAction.type === 'add_todo') {
        const item: TodoItem = {
          id: makeId('todo'),
          title: quickAction.title,
          memo: quickAction.memo,
          quadrant: quickAction.quadrant ?? 'unassigned',
          dueDate: quickAction.dueDate,
          dueTime: quickAction.dueTime,
          completed: false,
          createdAt: new Date().toISOString(),
        };
        setData((prev) => ({
          ...prev,
          updatedAt: Date.now(),
          todos: [item, ...prev.todos],
        }));
        if (item.dueDate) {
          void syncTodoToGoogle(item);
        }
        showToast(`할일을 추가했어요: ${item.title}`);
      } else if (quickAction.type === 'add_note') {
        const nowIso = new Date().toISOString();
        const noteItem: NoteItem = {
          id: makeId('note'),
          title: quickAction.title ?? '',
          content: quickAction.content,
          color: 'default',
          pinned: false,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        setData((prev) => ({
          ...prev,
          updatedAt: Date.now(),
          notes: [noteItem, ...prev.notes],
        }));
        showToast('메모를 바로 저장했어요.');
      }
    };

    const serverQuery = consumeServerAuthQueryParams();
    if (serverQuery?.error) {
      setDriveStatus('error');
      setDriveError(serverQuery.error);
      runQuickAction();
      return;
    }

    const redirectResult = consumeDriveRedirectTokenFromHash();
    if (redirectResult) {
      if (redirectResult.accessToken) {
        setDriveError(null);
        setAuthMode('client');
        completeDriveConnection(redirectResult.accessToken)
          .then(() => runQuickAction())
          .catch((err) => {
            driveTokenRef.current = null;
            void handleDriveFailure(err);
            runQuickAction();
          });
      } else if (redirectResult.error) {
        setDriveStatus('error');
        setDriveError(redirectResult.error);
        runQuickAction();
      }
      return;
    }

    let cancelled = false;
    void (async () => {
      const serverRes = await fetchServerGoogleToken(syncKeyRef.current, userTokenRef.current);
      if (cancelled) return;
      if (serverRes.connected && serverRes.accessToken) {
        usingServerAuthRef.current = true;
        setAuthMode(serverRes.mode || 'cookie');
        scheduleSilentServerRefresh(serverRes.expiresIn);
        try {
          await completeDriveConnection(serverRes.accessToken, {
            silent: !serverQuery?.justConnected && !urlSyncKey && !urlUserToken,
          });
        } catch (err) {
          if (!cancelled) void handleDriveFailure(err);
        } finally {
          if (!cancelled) runQuickAction();
        }
      } else if (serverRes.invalidUserToken) {
        saveUserToken('');
        userTokenRef.current = '';
        setUserTokenState('');
        setDriveStatus('error');
        setDriveError('개인 연동 링크가 유효하지 않습니다. 다시 Google 로그인 후 링크를 새로 발급해 주세요.');
        runQuickAction();
      } else if (serverRes.invalidSyncKey) {
        setDriveStatus('error');
        setDriveError(
          serverRes.serverSyncConfigured === false
            ? 'Vercel 환경변수에 GOOGLE_REFRESH_TOKEN과 APP_SYNC_KEY를 먼저 등록하고 재배포해 주세요.'
            : '전용 연동 키(?key=...)가 서버의 APP_SYNC_KEY와 일치하지 않습니다.',
        );
        runQuickAction();
      } else if (serverRes.expired) {
        setDriveStatus('expired');
        setDriveError(
          serverRes.mode === 'sync_key'
            ? '서버 고정 GOOGLE_REFRESH_TOKEN이 만료되었습니다. 새 토큰을 발급해 Vercel 환경변수를 갱신해 주세요.'
            : 'Google 세션이 만료되었습니다. 다시 연결해 주세요.',
        );
        runQuickAction();
      } else {
        runQuickAction();
      }
    })();

    return () => {
      cancelled = true;
      if (tokenRefreshTimerRef.current !== null) {
        window.clearTimeout(tokenRefreshTimerRef.current);
      }
    };
  }, [completeDriveConnection, handleDriveFailure, scheduleSilentServerRefresh, showToast, syncTodoToGoogle]);

  const connectWithSyncKey = useCallback(
    async (rawKey: string): Promise<boolean> => {
      const trimmed = rawKey.trim();
      if (!trimmed) {
        setDriveError('전용 연동 키(APP_SYNC_KEY)를 입력해 주세요.');
        return false;
      }
      setDriveError(null);
      setDriveStatus('connecting');
      const serverRes = await fetchServerGoogleToken(trimmed);
      if (serverRes.connected && serverRes.accessToken) {
        saveSyncKey(trimmed);
        syncKeyRef.current = trimmed;
        setSyncKeyState(trimmed);
        usingServerAuthRef.current = true;
        setAuthMode(serverRes.mode || 'sync_key');
        scheduleSilentServerRefresh(serverRes.expiresIn);
        try {
          await completeDriveConnection(serverRes.accessToken);
          return true;
        } catch (err) {
          void handleDriveFailure(err);
          return false;
        }
      }
      if (serverRes.invalidSyncKey) {
        setDriveStatus('error');
        setDriveError(
          serverRes.serverSyncConfigured === false
            ? 'Vercel 환경변수에 GOOGLE_REFRESH_TOKEN과 APP_SYNC_KEY를 먼저 등록하고 재배포해 주세요.'
            : '전용 연동 키가 서버의 APP_SYNC_KEY와 일치하지 않습니다.',
        );
        return false;
      }
      if (serverRes.expired) {
        setDriveStatus('expired');
        setDriveError(
          '서버 고정 GOOGLE_REFRESH_TOKEN이 만료되었습니다. 새 토큰을 발급해 Vercel 환경변수를 갱신해 주세요.',
        );
        return false;
      }
      setDriveStatus('error');
      setDriveError('서버 전용 키 연동에 실패했습니다. Vercel 환경변수 설정을 확인해 주세요.');
      return false;
    },
    [completeDriveConnection, handleDriveFailure, scheduleSilentServerRefresh],
  );

  const connectGoogleDrive = useCallback(async () => {
    setDriveError(null);
    setDriveStatus('connecting');
    try {
      const tokenPromise = requestDriveAccessToken(googleClientId, 'select_account');
      const token = await tokenPromise;
      usingServerAuthRef.current = false;
      setAuthMode('client');
      await completeDriveConnection(token);
    } catch (err) {
      driveTokenRef.current = null;
      void handleDriveFailure(err);
    }
  }, [googleClientId, completeDriveConnection, handleDriveFailure]);

  const connectGoogleDriveRedirect = useCallback(() => {
    setDriveError(null);
    try {
      startDriveRedirectLogin(googleClientId);
    } catch (err) {
      void handleDriveFailure(err);
    }
  }, [googleClientId, handleDriveFailure]);

  const connectGooglePermanent = useCallback(() => {
    setDriveError(null);
    startServerGoogleLogin();
  }, []);

  const disconnectGoogleDrive = useCallback(() => {
    if (tokenRefreshTimerRef.current !== null) {
      window.clearTimeout(tokenRefreshTimerRef.current);
      tokenRefreshTimerRef.current = null;
    }
    // Only revoke client-only tokens; never revoke shared server GOOGLE_REFRESH_TOKEN
    if (driveTokenRef.current && authModeRef.current === 'client') {
      revokeDriveToken(driveTokenRef.current);
    }
    if (usingServerAuthRef.current) {
      void logoutServerGoogle();
      usingServerAuthRef.current = false;
    }
    saveSyncKey('');
    syncKeyRef.current = '';
    setSyncKeyState('');
    saveUserToken('');
    userTokenRef.current = '';
    setUserTokenState('');
    setAuthMode(null);
    driveTokenRef.current = null;
    driveFileIdRef.current = null;
    setDriveStatus('disconnected');
    setDriveError(null);
    setGoogleEvents([]);
    setCalendarSyncError(null);
    showToast('구글 연결을 해제했어요.');
  }, [showToast]);

  const syncNowToDrive = useCallback(async () => {
    const token = driveTokenRef.current;
    if (!token) {
      await connectGoogleDrive();
      return;
    }
    setDriveStatus('syncing');
    setDriveError(null);
    try {
      const snapshot = dataRef.current;
      const uploaded = await uploadBackupToDrive(token, snapshot, driveFileIdRef.current);
      driveFileIdRef.current = uploaded.fileId;
      if (uploaded.modifiedTime) {
        lastRemoteModifiedTimeRef.current = uploaded.modifiedTime;
      }
      lastUploadedAtRef.current = Math.max(lastUploadedAtRef.current, snapshot.updatedAt);
      setDriveStatus('synced');
      setDriveLastSyncedAt(formatSyncTime());
      showToast('구글 드라이브에 지금 백업했어요.');
    } catch (err) {
      handleDriveFailure(err);
    }
  }, [connectGoogleDrive, handleDriveFailure, showToast]);

  const restoreFromDriveNow = useCallback(async () => {
    const token = driveTokenRef.current;
    if (!token) {
      await connectGoogleDrive();
      return;
    }
    setDriveStatus('syncing');
    setDriveError(null);
    try {
      const remote = await downloadBackupFromDrive(token);
      if (!remote) {
        setDriveStatus('synced');
        showToast('드라이브에 저장된 백업 파일이 아직 없습니다.');
        return;
      }
      driveFileIdRef.current = remote.fileId;
      if (remote.modifiedTime) {
        lastRemoteModifiedTimeRef.current = remote.modifiedTime;
      }
      skipNextAutoUploadRef.current = true;
      lastUploadedAtRef.current = remote.data.updatedAt;
      setData(remote.data);
      setDriveStatus('synced');
      setDriveLastSyncedAt(formatSyncTime());
      showToast('구글 드라이브 백업에서 복원했어요.');
    } catch (err) {
      handleDriveFailure(err);
    }
  }, [connectGoogleDrive, handleDriveFailure, showToast]);

  const addTodo = useCallback(
    (input: AddTodoInput) => {
      const title = input.title.trim();
      if (!title) return;
      const item: TodoItem = {
        id: makeId('todo'),
        title,
        memo: input.memo?.trim() || undefined,
        quadrant: input.quadrant ?? 'unassigned',
        dueDate: input.dueDate || undefined,
        dueTime: input.dueTime || undefined,
        completed: false,
        createdAt: new Date().toISOString(),
      };
      setData((prev) => ({
        ...prev,
        updatedAt: Date.now(),
        todos: [item, ...prev.todos],
      }));
      if (item.dueDate) {
        void syncTodoToGoogle(item);
      }
    },
    [syncTodoToGoogle],
  );

  const updateTodo = useCallback(
    (id: string, patch: Partial<Omit<TodoItem, 'id' | 'createdAt'>>) => {
      const existing = dataRef.current.todos.find((t) => t.id === id);
      const effectivePatch: Partial<Omit<TodoItem, 'id' | 'createdAt'>> = {
        ...patch,
        ...(patch.dueDate ? { archivedDueDate: undefined } : {}),
        isSample: undefined,
      };
      const updated = existing ? { ...existing, ...effectivePatch } : null;
      setData((prev) => ({
        ...prev,
        updatedAt: Date.now(),
        todos: prev.todos.map((t) => (t.id === id ? { ...t, ...effectivePatch } : t)),
      }));
      if (updated && (updated.dueDate || updated.googleEventId)) {
        void syncTodoToGoogle(updated);
      }
    },
    [syncTodoToGoogle],
  );

  const deleteTodo = useCallback((id: string) => {
    const target = dataRef.current.todos.find((t) => t.id === id);
    setData((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      todos: prev.todos.filter((t) => t.id !== id),
    }));
    if (target?.googleEventId && driveTokenRef.current) {
      void deleteGoogleCalendarEvent(driveTokenRef.current, target.googleEventId).catch(() => {});
    }
  }, []);

  const toggleTodo = useCallback(
    (id: string) => {
      const existing = dataRef.current.todos.find((t) => t.id === id);
      const updated = existing
        ? {
            ...existing,
            completed: !existing.completed,
            completedAt: !existing.completed ? new Date().toISOString() : undefined,
          }
        : null;
      setData((prev) => ({
        ...prev,
        updatedAt: Date.now(),
        todos: prev.todos.map((t) =>
          t.id === id
            ? {
                ...t,
                completed: !t.completed,
                completedAt: !t.completed ? new Date().toISOString() : undefined,
              }
            : t,
        ),
      }));
      if (updated?.googleEventId && updated.dueDate) {
        void syncTodoToGoogle(updated);
      }
    },
    [syncTodoToGoogle],
  );

  const moveTodoQuadrant = useCallback(
    (id: string, quadrant: TodoQuadrant) => {
      const existing = dataRef.current.todos.find((t) => t.id === id);
      if (!existing || existing.quadrant === quadrant) return;
      const updated = { ...existing, quadrant };
      setData((prev) => ({
        ...prev,
        updatedAt: Date.now(),
        todos: prev.todos.map((t) => (t.id === id ? { ...t, quadrant } : t)),
      }));
      showToast(`${QUADRANT_META[existing.quadrant].code} → ${QUADRANT_META[quadrant].code} 이동 완료`);
      if (updated.googleEventId && updated.dueDate) {
        void syncTodoToGoogle(updated);
      }
    },
    [showToast, syncTodoToGoogle],
  );

  const rescheduleTodo = useCallback(
    (id: string, dueDate?: string, dueTime?: string) => {
      const existing = dataRef.current.todos.find((t) => t.id === id);
      if (!existing) return;
      const nextDate = dueDate || undefined;
      const nextTime = dueTime !== undefined ? dueTime || undefined : existing.dueTime;
      const nextArchivedDueDate = nextDate ? undefined : existing.archivedDueDate;
      if (
        existing.dueDate === nextDate &&
        existing.dueTime === nextTime &&
        existing.archivedDueDate === nextArchivedDueDate
      ) {
        return;
      }

      const updated: TodoItem = {
        ...existing,
        dueDate: nextDate,
        dueTime: nextTime,
        archivedDueDate: nextArchivedDueDate,
      };
      setData((prev) => ({
        ...prev,
        updatedAt: Date.now(),
        todos: prev.todos.map((t) =>
          t.id === id
            ? {
                ...t,
                dueDate: nextDate,
                dueTime: nextTime,
                archivedDueDate: nextArchivedDueDate,
              }
            : t,
        ),
      }));

      if (nextDate) {
        showToast(`일정을 ${formatKoreanDate(nextDate, { includeWeekday: true })}로 옮겼어요.`);
      } else {
        showToast('일정 날짜 지정을 해제했어요.');
      }
      if (updated.dueDate || updated.googleEventId) {
        void syncTodoToGoogle(updated);
      }
    },
    [showToast, syncTodoToGoogle],
  );

  const archiveOverdueTodo = useCallback(
    (id: string) => {
      const existing = dataRef.current.todos.find((t) => t.id === id);
      if (!existing || !existing.dueDate) return;

      const originalDue = existing.dueDate;
      const updated: TodoItem = {
        ...existing,
        dueDate: undefined,
        archivedDueDate: originalDue,
      };
      setData((prev) => ({
        ...prev,
        updatedAt: Date.now(),
        todos: prev.todos.map((t) =>
          t.id === id ? { ...t, dueDate: undefined, archivedDueDate: originalDue } : t,
        ),
      }));
      showToast('기한 없이 보관했어요. 원래 기한으로 언제든 되돌릴 수 있어요.');
      if (existing.googleEventId) {
        void syncTodoToGoogle(updated);
      }
    },
    [showToast, syncTodoToGoogle],
  );

  const restoreArchivedDueDate = useCallback(
    (id: string) => {
      const existing = dataRef.current.todos.find((t) => t.id === id);
      if (!existing || !existing.archivedDueDate) return;

      const restoredDate = existing.archivedDueDate;
      const updated: TodoItem = {
        ...existing,
        dueDate: restoredDate,
        archivedDueDate: undefined,
      };
      setData((prev) => ({
        ...prev,
        updatedAt: Date.now(),
        todos: prev.todos.map((t) =>
          t.id === id ? { ...t, dueDate: restoredDate, archivedDueDate: undefined } : t,
        ),
      }));
      showToast(`원래 기한(${formatKoreanDate(restoredDate, { includeWeekday: true })})으로 복원했어요.`);
      void syncTodoToGoogle(updated);
    },
    [showToast, syncTodoToGoogle],
  );

  const addHabit = useCallback((input: AddHabitInput) => {
    const title = input.title.trim();
    if (!title) return;
    const item: HabitItem = {
      id: makeId('habit'),
      title,
      color: input.color,
      frequency: input.frequency,
      weeklyTarget:
        input.frequency === 'daily' ? 7 : Math.min(6, Math.max(1, input.weeklyTarget || 3)),
      createdAt: new Date().toISOString(),
    };
    setData((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      habits: [...prev.habits, item],
    }));
  }, []);

  const updateHabit = useCallback((id: string, patch: Partial<Omit<HabitItem, 'id' | 'createdAt'>>) => {
    setData((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      habits: prev.habits.map((h) => (h.id === id ? { ...h, ...patch } : h)),
    }));
  }, []);

  const deleteHabit = useCallback((id: string) => {
    setData((prev) => {
      const nextLogs: Record<string, string[]> = {};
      for (const [dateKey, ids] of Object.entries(prev.habitLogs)) {
        const filtered = ids.filter((item) => item !== id);
        if (filtered.length > 0) nextLogs[dateKey] = filtered;
      }
      return {
        ...prev,
        updatedAt: Date.now(),
        habits: prev.habits.filter((h) => h.id !== id),
        habitLogs: nextLogs,
      };
    });
  }, []);

  const deleteHabits = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return;
      const idSet = new Set(ids);
      setData((prev) => {
        const nextLogs: Record<string, string[]> = {};
        for (const [dateKey, logIds] of Object.entries(prev.habitLogs)) {
          const filtered = logIds.filter((item) => !idSet.has(item));
          if (filtered.length > 0) nextLogs[dateKey] = filtered;
        }
        return {
          ...prev,
          updatedAt: Date.now(),
          habits: prev.habits.filter((h) => !idSet.has(h.id)),
          habitLogs: nextLogs,
        };
      });
      showToast(ids.length === 1 ? '습관을 삭제했어요.' : `${ids.length}개의 습관을 삭제했어요.`);
    },
    [showToast],
  );

  const toggleHabitLog = useCallback((habitId: string, dateKey: string) => {
    setData((prev) => {
      const existing = prev.habitLogs[dateKey] ?? [];
      const isDone = existing.includes(habitId);
      const updated = isDone ? existing.filter((id) => id !== habitId) : [...existing, habitId];
      const nextLogs = { ...prev.habitLogs };
      if (updated.length > 0) {
        nextLogs[dateKey] = updated;
      } else {
        delete nextLogs[dateKey];
      }
      return {
        ...prev,
        updatedAt: Date.now(),
        habitLogs: nextLogs,
      };
    });
  }, []);

  const addNote = useCallback((input?: AddNoteInput): NoteItem => {
    const nowIso = new Date().toISOString();
    const item: NoteItem = {
      id: makeId('note'),
      title: input?.title ?? '',
      content: input?.content ?? '',
      color: input?.color ?? 'default',
      pinned: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    setData((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      notes: [item, ...prev.notes],
    }));
    return item;
  }, []);

  const updateNote = useCallback(
    (id: string, patch: Partial<Omit<NoteItem, 'id' | 'createdAt'>>) => {
      const nowIso = new Date().toISOString();
      setData((prev) => ({
        ...prev,
        updatedAt: Date.now(),
        notes: prev.notes.map((n) =>
          n.id === id ? { ...n, ...patch, updatedAt: nowIso } : n,
        ),
      }));
    },
    [],
  );

  const deleteNote = useCallback(
    (id: string) => {
      setData((prev) => ({
        ...prev,
        updatedAt: Date.now(),
        notes: prev.notes.filter((n) => n.id !== id),
      }));
      showToast('메모를 삭제했어요.');
    },
    [showToast],
  );

  const deleteNotes = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return;
      const idSet = new Set(ids);
      setData((prev) => ({
        ...prev,
        updatedAt: Date.now(),
        notes: prev.notes.filter((n) => !idSet.has(n.id)),
      }));
      showToast(ids.length === 1 ? '메모를 삭제했어요.' : `${ids.length}개의 메모를 삭제했어요.`);
    },
    [showToast],
  );

  const togglePinNote = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      notes: prev.notes.map((n) => (n.id === id ? { ...n, pinned: !n.pinned } : n)),
    }));
  }, []);

  const toggleTheme = useCallback(() => {
    setData((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      settings: {
        ...prev.settings,
        theme: prev.settings.theme === 'dark' ? 'light' : 'dark',
      },
    }));
  }, []);

  const toggleHideCompleted = useCallback(() => {
    setData((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      settings: {
        ...prev.settings,
        hideCompleted: !prev.settings.hideCompleted,
      },
    }));
  }, []);

  const exportData = useCallback(() => {
    exportAppData(data);
    showToast('JSON 백업 파일을 다운로드했어요.');
  }, [data, showToast]);

  const importData = useCallback(
    (rawJson: string) => {
      const next = parseImportedData(rawJson);
      setData({ ...next, updatedAt: Date.now() });
      showToast('백업 데이터를 성공적으로 복원했어요.');
    },
    [showToast],
  );

  const clearSampleData = useCallback(() => {
    const sampleHabitIds = new Set(
      dataRef.current.habits.filter((h) => h.isSample).map((h) => h.id),
    );
    setData((prev) => {
      const nextLogs: Record<string, string[]> = {};
      for (const [dateKey, ids] of Object.entries(prev.habitLogs)) {
        const filtered = ids.filter((id) => !sampleHabitIds.has(id));
        if (filtered.length > 0) nextLogs[dateKey] = filtered;
      }
      return {
        ...prev,
        updatedAt: Date.now(),
        todos: prev.todos.filter((t) => !t.isSample),
        habits: prev.habits.filter((h) => !h.isSample),
        habitLogs: nextLogs,
      };
    });
    showToast('예시 데이터를 깔끔하게 정리했어요.');
  }, [showToast]);

  const resetDemoData = useCallback(() => {
    const seed = createSeedData();
    setData(seed);
    showToast('기본 샘플 데이터로 초기화했어요.');
  }, [showToast]);

  return (
    <AppContext.Provider
      value={{
        data,
        toast,
        showToast,
        addTodo,
        updateTodo,
        deleteTodo,
        toggleTodo,
        moveTodoQuadrant,
        rescheduleTodo,
        archiveOverdueTodo,
        restoreArchivedDueDate,
        addHabit,
        updateHabit,
        deleteHabit,
        deleteHabits,
        toggleHabitLog,
        addNote,
        updateNote,
        deleteNote,
        deleteNotes,
        togglePinNote,
        toggleTheme,
        toggleHideCompleted,
        exportData,
        importData,
        clearSampleData,
        resetDemoData,
        googleClientId,
        setGoogleClientId,
        syncKey,
        userToken,
        authMode,
        connectWithSyncKey,
        driveStatus,
        driveLastSyncedAt,
        driveError,
        connectGoogleDrive,
        connectGoogleDriveRedirect,
        connectGooglePermanent,
        disconnectGoogleDrive,
        syncNowToDrive,
        restoreFromDriveNow,
        isGoogleConnected: driveStatus === 'synced' || driveStatus === 'syncing',
        googleEvents,
        calendarSyncLoading,
        calendarSyncError,
        refreshGoogleCalendar,
        moveGoogleEventToDate,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}
