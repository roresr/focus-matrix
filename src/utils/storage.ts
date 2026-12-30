import {
  AppData,
  HabitItem,
  HabitLogs,
  NOTE_COLORS,
  NoteColor,
  NoteItem,
  TODO_QUADRANT_ORDER,
  TodoItem,
  TodoQuadrant,
} from '../types';
import { addDays, getTodayKey, isHabitScheduledOn } from './date';

export const STORAGE_KEY = 'focus-matrix-app-v1';
export const GOOGLE_CLIENT_ID_KEY = 'focus-matrix-gdrive-client-id';
export const SYNC_KEY_STORAGE_KEY = 'focus-matrix-sync-key';
export const USER_TOKEN_STORAGE_KEY = 'focus-matrix-user-token';

export function createSeedData(): AppData {
  const today = getTodayKey();
  const nowIso = new Date().toISOString();

  const todos: TodoItem[] = [
    {
      id: 'todo-seed-1',
      title: '주간 핵심 프로젝트 마일스톤 정리',
      memo: '오늘 오후 리뷰 전까지 핵심 지표 3가지 확정하기',
      quadrant: 'q1',
      dueDate: today,
      dueTime: '14:00',
      completed: false,
      createdAt: nowIso,
      isSample: true,
    },
    {
      id: 'todo-seed-2',
      title: '분기 목표 로드맵 및 학습 계획 세우기',
      memo: '방해 없는 오전 시간에 1시간 집중',
      quadrant: 'q2',
      dueDate: addDays(today, 2),
      dueTime: '10:00',
      completed: false,
      createdAt: nowIso,
      isSample: true,
    },
    {
      id: 'todo-seed-3',
      title: '회의 일정 조율 메일 회신',
      quadrant: 'q3',
      dueDate: today,
      dueTime: '17:30',
      completed: false,
      createdAt: nowIso,
      isSample: true,
    },
    {
      id: 'todo-seed-4',
      title: '브라우저 북마크 & 바탕화면 파일 정리',
      quadrant: 'q4',
      dueDate: addDays(today, 4),
      completed: false,
      createdAt: nowIso,
      isSample: true,
    },
    {
      id: 'todo-seed-5',
      title: '읽고 싶은 아티클 스크랩 정리',
      memo: '캘린더에 드래그하거나 이동 버튼으로 원하는 날짜에 배치해보세요',
      quadrant: 'q2',
      completed: false,
      createdAt: nowIso,
      isSample: true,
    },
  ];

  const habits: HabitItem[] = [
    {
      id: 'habit-seed-1',
      title: '아침 물 한 잔 & 스트레칭 10분',
      color: '#10b981',
      frequency: 'daily',
      weeklyTarget: 7,
      createdAt: nowIso,
      isSample: true,
    },
    {
      id: 'habit-seed-2',
      title: '딥워크 50분 (방해금지 모드)',
      color: '#6366f1',
      frequency: 'weekly_target',
      weeklyTarget: 5,
      createdAt: nowIso,
      isSample: true,
    },
    {
      id: 'habit-seed-3',
      title: '독서 20분 & 하루 회고',
      color: '#f59e0b',
      frequency: 'daily',
      weeklyTarget: 7,
      createdAt: nowIso,
      isSample: true,
    },
  ];

  const habitLogs: HabitLogs = {};
  for (let i = 1; i <= 14; i++) {
    const key = addDays(today, -i);
    const done: string[] = [];
    for (const habit of habits) {
      if (!isHabitScheduledOn(habit, key)) continue;
      if (habit.id === 'habit-seed-1' && i <= 6) {
        done.push(habit.id);
      } else if ((i + habit.id.charCodeAt(habit.id.length - 1)) % 3 !== 0) {
        done.push(habit.id);
      }
    }
    if (done.length > 0) {
      habitLogs[key] = done;
    }
  }

  return {
    version: 1,
    updatedAt: 0, // Unmodified seed data must not overwrite an existing Drive backup
    todos,
    habits,
    habitLogs,
    notes: [],
    settings: {
      theme: 'light',
      hideCompleted: false,
    },
  };
}

export function normalizeTodo(raw: Partial<TodoItem>): TodoItem {
  const id = typeof raw.id === 'string' && raw.id ? raw.id : `todo-${Date.now().toString(36)}`;
  const validQuadrant: TodoQuadrant =
    raw.quadrant && TODO_QUADRANT_ORDER.includes(raw.quadrant as TodoQuadrant)
      ? (raw.quadrant as TodoQuadrant)
      : 'unassigned';
  const inferredSample =
    typeof raw.isSample === 'boolean' ? raw.isSample : id.startsWith('todo-seed-');

  return {
    id,
    title: typeof raw.title === 'string' && raw.title.trim() ? raw.title : '제목 없는 할일',
    memo: typeof raw.memo === 'string' && raw.memo.trim() ? raw.memo : undefined,
    quadrant: validQuadrant,
    dueDate: typeof raw.dueDate === 'string' && raw.dueDate ? raw.dueDate : undefined,
    archivedDueDate:
      typeof raw.archivedDueDate === 'string' && raw.archivedDueDate
        ? raw.archivedDueDate
        : undefined,
    dueTime: typeof raw.dueTime === 'string' && raw.dueTime ? raw.dueTime : undefined,
    googleEventId:
      typeof raw.googleEventId === 'string' && raw.googleEventId ? raw.googleEventId : undefined,
    completed: Boolean(raw.completed),
    completedAt: typeof raw.completedAt === 'string' ? raw.completedAt : undefined,
    createdAt: typeof raw.createdAt === 'string' && raw.createdAt ? raw.createdAt : new Date().toISOString(),
    isSample: inferredSample || undefined,
  };
}

export function normalizeHabit(raw: Partial<HabitItem> & { frequency?: string }): HabitItem {
  const id = raw.id || `habit-${Date.now().toString(36)}`;
  const isDaily = raw.frequency === 'daily';
  const legacyCount = Array.isArray(raw.weekdays) ? raw.weekdays.length : 3;
  const target = isDaily
    ? 7
    : Math.min(6, Math.max(1, typeof raw.weeklyTarget === 'number' ? raw.weeklyTarget : legacyCount));
  const inferredSample =
    typeof raw.isSample === 'boolean' ? raw.isSample : id.startsWith('habit-seed-');

  return {
    id,
    title: raw.title || '이름 없는 습관',
    color: raw.color || '#10b981',
    frequency: isDaily ? 'daily' : 'weekly_target',
    weeklyTarget: target,
    createdAt: raw.createdAt || new Date().toISOString(),
    isSample: inferredSample || undefined,
  };
}

const VALID_NOTE_COLORS = new Set<string>(NOTE_COLORS.map((c) => c.id));

export function normalizeNote(raw: Partial<NoteItem>): NoteItem {
  const nowIso = new Date().toISOString();
  const id = typeof raw.id === 'string' && raw.id ? raw.id : `note-${Date.now().toString(36)}`;
  const color: NoteColor =
    typeof raw.color === 'string' && VALID_NOTE_COLORS.has(raw.color)
      ? (raw.color as NoteColor)
      : 'default';
  const createdAt = typeof raw.createdAt === 'string' && raw.createdAt ? raw.createdAt : nowIso;
  const updatedAt = typeof raw.updatedAt === 'string' && raw.updatedAt ? raw.updatedAt : createdAt;

  return {
    id,
    title: typeof raw.title === 'string' ? raw.title : '',
    content: typeof raw.content === 'string' ? raw.content : '',
    color,
    pinned: Boolean(raw.pinned),
    createdAt,
    updatedAt,
  };
}

export function normalizeAppData(parsed: Partial<AppData>): AppData {
  return {
    version: 1,
    updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : 0,
    todos: Array.isArray(parsed.todos) ? parsed.todos.map(normalizeTodo) : [],
    habits: Array.isArray(parsed.habits) ? parsed.habits.map(normalizeHabit) : [],
    habitLogs: parsed.habitLogs && typeof parsed.habitLogs === 'object' ? parsed.habitLogs : {},
    notes: Array.isArray(parsed.notes) ? parsed.notes.map(normalizeNote) : [],
    settings: {
      theme: parsed.settings?.theme === 'dark' ? 'dark' : 'light',
      hideCompleted: Boolean(parsed.settings?.hideCompleted),
    },
  };
}

export function loadAppData(): AppData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedData();
      saveAppData(seed);
      return seed;
    }
    const parsed = JSON.parse(raw) as Partial<AppData>;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.todos) || !Array.isArray(parsed.habits)) {
      return createSeedData();
    }
    return normalizeAppData(parsed);
  } catch {
    return createSeedData();
  }
}

export function saveAppData(data: AppData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors safely
  }
}

export function exportAppData(data: AppData): void {
  const today = getTodayKey();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `focus-matrix-backup-${today}.json`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function parseImportedData(rawText: string): AppData {
  const parsed = JSON.parse(rawText) as Partial<AppData>;
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('올바른 JSON 형식이 아닙니다.');
  }
  if (!Array.isArray(parsed.todos) || !Array.isArray(parsed.habits)) {
    throw new Error('백업 파일에 todos 또는 habits 데이터가 없습니다.');
  }
  return normalizeAppData(parsed);
}

export function loadGoogleClientId(): string {
  try {
    const saved = localStorage.getItem(GOOGLE_CLIENT_ID_KEY);
    if (saved && saved.trim()) return saved.trim();
  } catch {
    // ignore
  }
  return (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() ?? '';
}

export function saveGoogleClientId(clientId: string): void {
  try {
    const trimmed = clientId.trim();
    if (trimmed) {
      localStorage.setItem(GOOGLE_CLIENT_ID_KEY, trimmed);
    } else {
      localStorage.removeItem(GOOGLE_CLIENT_ID_KEY);
    }
  } catch {
    // ignore
  }
}

export function loadSyncKey(): string {
  try {
    return (localStorage.getItem(SYNC_KEY_STORAGE_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function saveSyncKey(syncKey: string): void {
  try {
    const trimmed = syncKey.trim();
    if (trimmed) {
      localStorage.setItem(SYNC_KEY_STORAGE_KEY, trimmed);
    } else {
      localStorage.removeItem(SYNC_KEY_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
}

export function loadUserToken(): string {
  try {
    return (localStorage.getItem(USER_TOKEN_STORAGE_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function saveUserToken(userToken: string): void {
  try {
    const trimmed = userToken.trim();
    if (trimmed) {
      localStorage.setItem(USER_TOKEN_STORAGE_KEY, trimmed);
    } else {
      localStorage.removeItem(USER_TOKEN_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
}
