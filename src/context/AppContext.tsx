import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  deleteGoogleCalendarEvent,
  fetchGoogleCalendarEvents,
  moveGoogleCalendarEvent,
  upsertTodoToGoogleCalendar,
} from '../services/googleCalendar';
import {
  DriveAuthExpiredError,
  consumeDriveRedirectTokenFromHash,
  consumeServerAuthQueryParams,
  downloadBackupFromDrive,
  fetchServerGoogleToken,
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
  FocusSessionLog,
  GoogleCalendarEvent,
  HabitItem,
  TodoItem,
  TodoQuadrant,
} from '../types';
import { formatKoreanDate, getTodayKey } from '../utils/date';
import {
  createSeedData,
  exportAppData,
  loadAppData,
  loadGoogleClientId,
  parseImportedData,
  saveAppData,
  saveGoogleClientId,
} from '../utils/storage';

interface AddTodoInput {
  title: string;
  memo?: string;
  quadrant?: TodoQuadrant;
  dueDate?: string;
  dueTime?: string;
}

export interface LogFocusSessionInput {
  sessionId: string;
  elapsedSeconds: number;
  todoId?: string;
  outcome: 'completed' | 'incomplete';
}

export interface LogFocusSessionResult {
  recorded: boolean;
  reason?: 'too_short' | 'duplicate';
  minutes: number;
  completedTodo: boolean;
}

interface AddHabitInput {
  title: string;
  color: string;
  frequency: 'daily' | 'weekly_target';
  weeklyTarget: number;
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
  toggleHabitLog: (habitId: string, dateKey: string) => void;
  logFocusMinutes: (minutes: number) => void;
  logFocusSession: (input: LogFocusSessionInput) => LogFocusSessionResult;
  toggleTheme: () => void;
  toggleHideCompleted: () => void;
  exportData: () => void;
  importData: (rawJson: string) => void;
  clearSampleData: () => void;
  resetDemoData: () => void;
  googleClientId: string;
  setGoogleClientId: (clientId: string) => void;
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
  const [driveStatus, setDriveStatus] = useState<DriveSyncStatus>('disconnected');
  const [driveLastSyncedAt, setDriveLastSyncedAt] = useState<string | null>(null);
  const [driveError, setDriveError] = useState<string | null>(null);

  const driveTokenRef = useRef<string | null>(null);
  const driveFileIdRef = useRef<string | null>(null);
  const usingServerAuthRef = useRef<boolean>(false);
  const tokenRefreshTimerRef = useRef<number | null>(null);
  const skipNextAutoUploadRef = useRef<boolean>(false);
  const loggedSessionIdsRef = useRef<Set<string>>(
    new Set((data.focusSessions ?? []).map((s) => s.id)),
  );
  const dataRef = useRef<AppData>(data);
  dataRef.current = data;
  // Sync in-memory idempotency set whenever data changes (e.g. Drive restore / JSON import / reset)
  useEffect(() => {
    loggedSessionIdsRef.current = new Set((data.focusSessions ?? []).map((s) => s.id));
  }, [data.focusSessions]);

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
      const res = await fetchServerGoogleToken();
      if (res.connected && res.accessToken) {
        driveTokenRef.current = res.accessToken;
        scheduleSilentServerRefresh(res.expiresIn);
      } else if (res.expired) {
        usingServerAuthRef.current = false;
        driveTokenRef.current = null;
        setDriveStatus('expired');
        setDriveError('Google 영구 연결이 만료되었습니다. 다시 연결해 주세요.');
      }
    }, refreshDelayMs);
  }, []);

  const handleDriveFailure = useCallback(
    async (err: unknown): Promise<boolean> => {
      if (err instanceof DriveAuthExpiredError) {
        if (usingServerAuthRef.current) {
          const refreshed = await fetchServerGoogleToken();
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

  // Debounced auto-backup to Google Drive whenever data.updatedAt changes while connected
  useEffect(() => {
    if (driveStatus !== 'synced' || !driveTokenRef.current) return;
    if (data.updatedAt === 0) return;
    if (skipNextAutoUploadRef.current) {
      skipNextAutoUploadRef.current = false;
      return;
    }

    const timer = window.setTimeout(async () => {
      const token = driveTokenRef.current;
      if (!token) return;
      try {
        setDriveStatus('syncing');
        const result = await uploadBackupToDrive(token, dataRef.current, driveFileIdRef.current);
        driveFileIdRef.current = result.fileId;
        setDriveStatus('synced');
        setDriveLastSyncedAt(formatSyncTime());
        setDriveError(null);
      } catch (err) {
        handleDriveFailure(err);
      }
    }, 2200);

    return () => window.clearTimeout(timer);
  }, [data.updatedAt, driveStatus, handleDriveFailure]);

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
          err instanceof Error ? err.message : 'Google 캘린더에 할일을 반영하지 못했습니다.',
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

      let latestData = dataRef.current;
      const remote = await downloadBackupFromDrive(token);
      if (remote) {
        driveFileIdRef.current = remote.fileId;
        if (latestData.updatedAt === 0 || remote.data.updatedAt > latestData.updatedAt) {
          skipNextAutoUploadRef.current = true;
          latestData = remote.data;
          setData(remote.data);
          setDriveStatus('synced');
          setDriveLastSyncedAt(formatSyncTime());
          showToast('구글 드라이브 백업 복원 및 캘린더 연동이 완료됐어요.');
        } else if (latestData.updatedAt > remote.data.updatedAt) {
          const uploaded = await uploadBackupToDrive(token, latestData, driveFileIdRef.current);
          driveFileIdRef.current = uploaded.fileId;
          setDriveStatus('synced');
          setDriveLastSyncedAt(formatSyncTime());
          if (!silent) showToast('구글 드라이브 및 캘린더 양방향 연동이 켜졌어요.');
        } else {
          setDriveStatus('synced');
          setDriveLastSyncedAt(formatSyncTime());
          if (!silent) showToast('구글 드라이브 및 캘린더 양방향 연동이 켜졌어요.');
        }
      } else {
        const uploaded = await uploadBackupToDrive(token, latestData, driveFileIdRef.current);
        driveFileIdRef.current = uploaded.fileId;
        setDriveStatus('synced');
        setDriveLastSyncedAt(formatSyncTime());
        if (!silent) showToast('구글 드라이브 및 캘린더 양방향 연동이 켜졌어요.');
      }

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

  // Restore session on mount: server cookie refresh token (permanent) OR hash token (redirect fallback)
  useEffect(() => {
    const serverQuery = consumeServerAuthQueryParams();
    if (serverQuery?.error) {
      setDriveStatus('error');
      setDriveError(serverQuery.error);
      return;
    }

    const redirectResult = consumeDriveRedirectTokenFromHash();
    if (redirectResult) {
      if (redirectResult.accessToken) {
        setDriveError(null);
        completeDriveConnection(redirectResult.accessToken).catch((err) => {
          driveTokenRef.current = null;
          void handleDriveFailure(err);
        });
      } else if (redirectResult.error) {
        setDriveStatus('error');
        setDriveError(redirectResult.error);
      }
      return;
    }

    let cancelled = false;
    void (async () => {
      const serverRes = await fetchServerGoogleToken();
      if (cancelled) return;
      if (serverRes.connected && serverRes.accessToken) {
        usingServerAuthRef.current = true;
        scheduleSilentServerRefresh(serverRes.expiresIn);
        try {
          await completeDriveConnection(serverRes.accessToken, {
            silent: !serverQuery?.justConnected,
          });
        } catch (err) {
          if (!cancelled) void handleDriveFailure(err);
        }
      } else if (serverRes.expired) {
        setDriveStatus('expired');
        setDriveError('Google 세션이 만료되었습니다. 다시 연결해 주세요.');
      }
    })();

    return () => {
      cancelled = true;
      if (tokenRefreshTimerRef.current !== null) {
        window.clearTimeout(tokenRefreshTimerRef.current);
      }
    };
  }, [completeDriveConnection, handleDriveFailure, scheduleSilentServerRefresh]);

  const connectGoogleDrive = useCallback(async () => {
    setDriveError(null);
    setDriveStatus('connecting');
    try {
      const tokenPromise = requestDriveAccessToken(googleClientId, 'select_account');
      const token = await tokenPromise;
      usingServerAuthRef.current = false;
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
    if (driveTokenRef.current) {
      revokeDriveToken(driveTokenRef.current);
    }
    if (usingServerAuthRef.current) {
      void logoutServerGoogle();
      usingServerAuthRef.current = false;
    }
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
      const uploaded = await uploadBackupToDrive(token, dataRef.current, driveFileIdRef.current);
      driveFileIdRef.current = uploaded.fileId;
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
      skipNextAutoUploadRef.current = true;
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
      showToast(quadrant === 'unassigned' ? '사분면을 미정으로 옮겼어요.' : '할일 사분면을 이동했어요.');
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

  const logFocusMinutes = useCallback((minutes: number) => {
    if (minutes <= 0) return;
    const today = getTodayKey();
    setData((prev) => {
      const currentMap = prev.focusMinutesByDate ?? {};
      const nextMinutes = (currentMap[today] ?? 0) + Math.round(minutes);
      return {
        ...prev,
        updatedAt: Date.now(),
        focusMinutesByDate: {
          ...currentMap,
          [today]: nextMinutes,
        },
      };
    });
  }, []);

  const logFocusSession = useCallback(
    (input: LogFocusSessionInput): LogFocusSessionResult => {
      const safeElapsed = Math.max(0, Math.floor(input.elapsedSeconds));
      const minutes = Math.floor(safeElapsed / 60);
      const today = getTodayKey();
      const alreadyLogged =
        loggedSessionIdsRef.current.has(input.sessionId) ||
        (dataRef.current.focusSessions ?? []).some((s) => s.id === input.sessionId);

      const targetTodo = input.todoId
        ? dataRef.current.todos.find((t) => t.id === input.todoId)
        : undefined;
      const shouldCompleteTodo =
        input.outcome === 'completed' && Boolean(targetTodo && !targetTodo.completed);

      if (alreadyLogged) {
        return {
          recorded: false,
          reason: 'duplicate',
          minutes: 0,
          completedTodo: false,
        };
      }

      if (safeElapsed < 60 || minutes < 1) {
        if (shouldCompleteTodo && targetTodo) {
          loggedSessionIdsRef.current.add(input.sessionId);
      const completedAt = new Date().toISOString();
          const updatedTodo: TodoItem = { ...targetTodo, completed: true, completedAt };
          setData((prev) => ({
            ...prev,
            updatedAt: Date.now(),
            todos: prev.todos.map((t) =>
              t.id === targetTodo.id ? { ...t, completed: true, completedAt } : t,
            ),
          }));
          if (updatedTodo.googleEventId && updatedTodo.dueDate) {
            void syncTodoToGoogle(updatedTodo);
          }
        }
        return {
          recorded: false,
          reason: 'too_short',
          minutes: 0,
          completedTodo: shouldCompleteTodo,
        };
      }

      loggedSessionIdsRef.current.add(input.sessionId);
      const completedAt = new Date().toISOString();
      const newLog: FocusSessionLog = {
        id: input.sessionId,
        dateKey: today,
        minutes,
        elapsedSeconds: safeElapsed,
        todoId: input.todoId || undefined,
        outcome: input.outcome,
        completedAt,
      };

      setData((prev) => {
        const existingSessions = prev.focusSessions ?? [];
        if (existingSessions.some((s) => s.id === input.sessionId)) {
          return prev;
        }
        const currentMap = prev.focusMinutesByDate ?? {};
        const nextMinutes = (currentMap[today] ?? 0) + minutes;
        const nextTodos =
          shouldCompleteTodo && input.todoId
            ? prev.todos.map((t) =>
                t.id === input.todoId && !t.completed
                  ? { ...t, completed: true, completedAt }
                  : t,
              )
            : prev.todos;

        return {
          ...prev,
          updatedAt: Date.now(),
          todos: nextTodos,
          focusMinutesByDate: {
            ...currentMap,
            [today]: nextMinutes,
          },
          focusSessions: [newLog, ...existingSessions],
        };
      });

      if (shouldCompleteTodo && targetTodo?.googleEventId && targetTodo.dueDate) {
        void syncTodoToGoogle({ ...targetTodo, completed: true, completedAt });
      }

      return {
        recorded: true,
        minutes,
        completedTodo: shouldCompleteTodo,
      };
    },
    [syncTodoToGoogle],
  );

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
        toggleHabitLog,
        logFocusMinutes,
        logFocusSession,
        toggleTheme,
        toggleHideCompleted,
        exportData,
        importData,
        clearSampleData,
        resetDemoData,
        googleClientId,
        setGoogleClientId,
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
