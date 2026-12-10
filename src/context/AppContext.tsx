import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  DriveAuthExpiredError,
  consumeDriveRedirectTokenFromHash,
  downloadBackupFromDrive,
  loadGisScript,
  requestDriveAccessToken,
  revokeDriveToken,
  startDriveRedirectLogin,
  uploadBackupToDrive,
} from '../services/googleDrive';
import { AppData, HabitItem, QuadrantId, TodoItem } from '../types';
import { formatKoreanDate } from '../utils/date';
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
  quadrant: QuadrantId;
  dueDate?: string;
  dueTime?: string;
}

interface AddHabitInput {
  title: string;
  color: string;
  frequency: 'daily' | 'weekdays';
  weekdays: number[];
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
  moveTodoQuadrant: (id: string, quadrant: QuadrantId) => void;
  rescheduleTodo: (id: string, dueDate?: string, dueTime?: string) => void;
  addHabit: (input: AddHabitInput) => void;
  updateHabit: (id: string, patch: Partial<Omit<HabitItem, 'id' | 'createdAt'>>) => void;
  deleteHabit: (id: string) => void;
  toggleHabitLog: (habitId: string, dateKey: string) => void;
  toggleTheme: () => void;
  toggleHideCompleted: () => void;
  exportData: () => void;
  importData: (rawJson: string) => void;
  resetDemoData: () => void;
  googleClientId: string;
  setGoogleClientId: (clientId: string) => void;
  driveStatus: DriveSyncStatus;
  driveLastSyncedAt: string | null;
  driveError: string | null;
  connectGoogleDrive: () => Promise<void>;
  connectGoogleDriveRedirect: () => void;
  disconnectGoogleDrive: () => void;
  syncNowToDrive: () => Promise<void>;
  restoreFromDriveNow: () => Promise<void>;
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
  const skipNextAutoUploadRef = useRef<boolean>(false);
  const dataRef = useRef<AppData>(data);
  dataRef.current = data;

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
    document.documentElement.classList.toggle('dark', data.settings.theme === 'dark');
  }, [data.settings.theme]);

  useEffect(() => {
    loadGisScript().catch(() => {});
  }, []);

  const setGoogleClientId = useCallback((clientId: string) => {
    const trimmed = clientId.trim();
    setGoogleClientIdState(trimmed);
    saveGoogleClientId(trimmed);
  }, []);

  const handleDriveFailure = useCallback((err: unknown) => {
    if (err instanceof DriveAuthExpiredError) {
      driveTokenRef.current = null;
      setDriveStatus('expired');
      setDriveError(err.message);
    } else {
      setDriveStatus('error');
      setDriveError(err instanceof Error ? err.message : 'Google Drive 동기화 오류가 발생했습니다.');
    }
  }, []);

  // Debounced auto-backup to Google Drive whenever data.updatedAt changes while connected
  useEffect(() => {
    if (driveStatus !== 'synced' || !driveTokenRef.current) return;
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

  const completeDriveConnection = useCallback(
    async (token: string) => {
      driveTokenRef.current = token;
      setDriveStatus('syncing');

      const remote = await downloadBackupFromDrive(token);
      if (remote) {
        driveFileIdRef.current = remote.fileId;
        if (remote.data.updatedAt > dataRef.current.updatedAt) {
          skipNextAutoUploadRef.current = true;
          setData(remote.data);
          setDriveStatus('synced');
          setDriveLastSyncedAt(formatSyncTime());
          showToast('구글 드라이브의 최신 백업을 자동 복원했어요.');
          return;
        }
      }

      const uploaded = await uploadBackupToDrive(token, dataRef.current, driveFileIdRef.current);
      driveFileIdRef.current = uploaded.fileId;
      setDriveStatus('synced');
      setDriveLastSyncedAt(formatSyncTime());
      showToast('구글 드라이브 자동 백업이 연결되었어요.');
    },
    [showToast],
  );

  useEffect(() => {
    const redirectResult = consumeDriveRedirectTokenFromHash();
    if (!redirectResult) return;

    if (redirectResult.accessToken) {
      setDriveError(null);
      completeDriveConnection(redirectResult.accessToken).catch((err) => {
        driveTokenRef.current = null;
        handleDriveFailure(err);
      });
    } else if (redirectResult.error) {
      setDriveStatus('error');
      setDriveError(redirectResult.error);
    }
  }, [completeDriveConnection, handleDriveFailure]);

  const connectGoogleDrive = useCallback(async () => {
    setDriveError(null);
    setDriveStatus('connecting');
    try {
      const tokenPromise = requestDriveAccessToken(googleClientId, 'select_account');
      const token = await tokenPromise;
      await completeDriveConnection(token);
    } catch (err) {
      driveTokenRef.current = null;
      handleDriveFailure(err);
    }
  }, [googleClientId, completeDriveConnection, handleDriveFailure]);

  const connectGoogleDriveRedirect = useCallback(() => {
    setDriveError(null);
    try {
      startDriveRedirectLogin(googleClientId);
    } catch (err) {
      handleDriveFailure(err);
    }
  }, [googleClientId, handleDriveFailure]);

  const disconnectGoogleDrive = useCallback(() => {
    if (driveTokenRef.current) {
      revokeDriveToken(driveTokenRef.current);
    }
    driveTokenRef.current = null;
    driveFileIdRef.current = null;
    setDriveStatus('disconnected');
    setDriveError(null);
    showToast('구글 드라이브 연결을 해제했어요.');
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

  const addTodo = useCallback((input: AddTodoInput) => {
    const title = input.title.trim();
    if (!title) return;
    const item: TodoItem = {
      id: makeId('todo'),
      title,
      memo: input.memo?.trim() || undefined,
      quadrant: input.quadrant,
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
  }, []);

  const updateTodo = useCallback((id: string, patch: Partial<Omit<TodoItem, 'id' | 'createdAt'>>) => {
    setData((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      todos: prev.todos.map((t) => (t.id === id ? { ...t, ...patch } : t)),
    }));
  }, []);

  const deleteTodo = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      todos: prev.todos.filter((t) => t.id !== id),
    }));
  }, []);

  const toggleTodo = useCallback((id: string) => {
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
  }, []);

  const moveTodoQuadrant = useCallback(
    (id: string, quadrant: QuadrantId) => {
      let moved = false;
      setData((prev) => {
        const target = prev.todos.find((t) => t.id === id);
        if (!target || target.quadrant === quadrant) return prev;
        moved = true;
        return {
          ...prev,
          updatedAt: Date.now(),
          todos: prev.todos.map((t) => (t.id === id ? { ...t, quadrant } : t)),
        };
      });
      if (moved) {
        showToast('할일 사분면을 이동했어요.');
      }
    },
    [showToast],
  );

  const rescheduleTodo = useCallback(
    (id: string, dueDate?: string, dueTime?: string) => {
      let moved = false;
      setData((prev) => {
        const target = prev.todos.find((t) => t.id === id);
        if (!target) return prev;
        const nextDate = dueDate || undefined;
        const nextTime = dueTime !== undefined ? dueTime || undefined : target.dueTime;
        if (target.dueDate === nextDate && target.dueTime === nextTime) return prev;
        moved = true;
        return {
          ...prev,
          updatedAt: Date.now(),
          todos: prev.todos.map((t) =>
            t.id === id ? { ...t, dueDate: nextDate, dueTime: nextTime } : t,
          ),
        };
      });
      if (moved) {
        if (dueDate) {
          showToast(`일정을 ${formatKoreanDate(dueDate, { includeWeekday: true })}로 옮겼어요.`);
        } else {
          showToast('일정 날짜 지정을 해제했어요.');
        }
      }
    },
    [showToast],
  );

  const addHabit = useCallback((input: AddHabitInput) => {
    const title = input.title.trim();
    if (!title) return;
    const item: HabitItem = {
      id: makeId('habit'),
      title,
      color: input.color,
      frequency: input.frequency,
      weekdays: input.frequency === 'daily' ? [0, 1, 2, 3, 4, 5, 6] : input.weekdays,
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
        addHabit,
        updateHabit,
        deleteHabit,
        toggleHabitLog,
        toggleTheme,
        toggleHideCompleted,
        exportData,
        importData,
        resetDemoData,
        googleClientId,
        setGoogleClientId,
        driveStatus,
        driveLastSyncedAt,
        driveError,
        connectGoogleDrive,
        connectGoogleDriveRedirect,
        disconnectGoogleDrive,
        syncNowToDrive,
        restoreFromDriveNow,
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
