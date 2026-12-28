export type QuadrantId = 'q1' | 'q2' | 'q3' | 'q4';
export type TodoQuadrant = QuadrantId | 'unassigned';

export type ViewType = 'today' | 'matrix' | 'habits' | 'calendar' | 'notes';

export type NoteColor = 'default' | 'amber' | 'indigo' | 'emerald' | 'rose';

export interface NoteItem {
  id: string;
  title: string;
  content: string;
  color: NoteColor;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TodoItem {
  id: string;
  title: string;
  memo?: string;
  quadrant: TodoQuadrant;
  dueDate?: string; // YYYY-MM-DD
  archivedDueDate?: string; // Original dueDate saved when archived without due date
  dueTime?: string; // HH:mm
  googleEventId?: string; // Linked Google Calendar event ID
  completed: boolean;
  completedAt?: string;
  createdAt: string;
  isSample?: boolean;
}

export interface GoogleCalendarEvent {
  id: string;
  title: string;
  dateKey: string;
  time?: string;
  allDay: boolean;
  htmlLink?: string;
  description?: string;
  rawStart?: string;
  rawEnd?: string;
}

export interface HabitItem {
  id: string;
  title: string;
  color: string;
  frequency: 'daily' | 'weekly_target';
  weeklyTarget: number; // 7 for daily, 1..6 for weekly_target
  weekdays?: number[]; // Legacy migration field only
  createdAt: string;
  isSample?: boolean;
}

export type HabitLogs = Record<string, string[]>; // dateKey (YYYY-MM-DD) -> habitId[]

export interface AppSettings {
  theme: 'light' | 'dark';
  hideCompleted: boolean;
}

export interface AppData {
  version: 1;
  updatedAt: number; // Unix ms timestamp for Drive sync freshness comparison
  todos: TodoItem[];
  habits: HabitItem[];
  habitLogs: HabitLogs;
  notes: NoteItem[];
  settings: AppSettings;
}

export interface QuadrantMeta {
  id: TodoQuadrant;
  code: string;
  title: string;
  subtitle: string;
  shortLabel: string;
  badgeClass: string;
  borderClass: string;
  accentBgClass: string;
  blockClass: string;
  dotClass: string;
}

export const QUADRANT_ORDER: QuadrantId[] = ['q1', 'q2', 'q3', 'q4'];
export const TODO_QUADRANT_ORDER: TodoQuadrant[] = ['q1', 'q2', 'q3', 'q4', 'unassigned'];

export function compareTodoQuadrant(a: TodoQuadrant, b: TodoQuadrant): number {
  return TODO_QUADRANT_ORDER.indexOf(a) - TODO_QUADRANT_ORDER.indexOf(b);
}

export const QUADRANT_META: Record<TodoQuadrant, QuadrantMeta> = {
  q1: {
    id: 'q1',
    code: 'Q1',
    title: '긴급 · 중요',
    subtitle: '지금 바로 실행',
    shortLabel: '즉시 실행',
    badgeClass:
      'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:ring-rose-800/60',
    borderClass: 'border-rose-200/80 dark:border-rose-900/50',
    accentBgClass: 'bg-rose-500/10 dark:bg-rose-500/15',
    blockClass:
      'bg-rose-50 text-rose-900 border-rose-200 hover:bg-rose-100/80 dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-800/60 dark:hover:bg-rose-900/50',
    dotClass: 'bg-rose-500',
  },
  q2: {
    id: 'q2',
    code: 'Q2',
    title: '비긴급 · 중요',
    subtitle: '계획하고 집중',
    shortLabel: '계획 집중',
    badgeClass:
      'bg-indigo-50 text-indigo-700 ring-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:ring-indigo-800/60',
    borderClass: 'border-indigo-200/80 dark:border-indigo-900/50',
    accentBgClass: 'bg-indigo-500/10 dark:bg-indigo-500/15',
    blockClass:
      'bg-indigo-50 text-indigo-900 border-indigo-200 hover:bg-indigo-100/80 dark:bg-indigo-950/50 dark:text-indigo-200 dark:border-indigo-800/60 dark:hover:bg-indigo-900/50',
    dotClass: 'bg-indigo-500',
  },
  q3: {
    id: 'q3',
    code: 'Q3',
    title: '긴급 · 비중요',
    subtitle: '빠르게 처리·위임',
    shortLabel: '빠른 처리',
    badgeClass:
      'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-800/60',
    borderClass: 'border-amber-200/80 dark:border-amber-900/50',
    accentBgClass: 'bg-amber-500/10 dark:bg-amber-500/15',
    blockClass:
      'bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100/80 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-800/60 dark:hover:bg-amber-900/50',
    dotClass: 'bg-amber-500',
  },
  q4: {
    id: 'q4',
    code: 'Q4',
    title: '비긴급 · 비중요',
    subtitle: '보류·줄이기',
    shortLabel: '보류·정리',
    badgeClass:
      'bg-slate-100 text-slate-700 ring-slate-200 dark:bg-zinc-800 dark:text-zinc-300 dark:ring-zinc-700',
    borderClass: 'border-zinc-200 dark:border-zinc-800',
    accentBgClass: 'bg-zinc-500/10 dark:bg-zinc-500/15',
    blockClass:
      'bg-zinc-100 text-zinc-800 border-zinc-200 hover:bg-zinc-200/70 dark:bg-zinc-800/80 dark:text-zinc-200 dark:border-zinc-700 dark:hover:bg-zinc-800',
    dotClass: 'bg-slate-500',
  },
  unassigned: {
    id: 'unassigned',
    code: '미정',
    title: '사분면 미정',
    subtitle: '분류 전 임시 보관',
    shortLabel: '미정',
    badgeClass:
      'bg-zinc-100 text-zinc-600 ring-zinc-300/80 dark:bg-zinc-800/80 dark:text-zinc-300 dark:ring-zinc-700',
    borderClass: 'border-dashed border-zinc-300 dark:border-zinc-700',
    accentBgClass: 'bg-zinc-400/10 dark:bg-zinc-500/15',
    blockClass:
      'bg-zinc-50 text-zinc-700 border-dashed border-zinc-300 hover:bg-zinc-100 dark:bg-zinc-900 dark:text-zinc-300 dark:border-zinc-700 dark:hover:bg-zinc-800',
    dotClass: 'bg-zinc-400',
  },
};

export const HABIT_COLORS = [
  { id: 'emerald', label: '에메랄드', hex: '#10b981' },
  { id: 'indigo', label: '인디고', hex: '#6366f1' },
  { id: 'rose', label: '로즈', hex: '#f43f5e' },
  { id: 'amber', label: '앰버', hex: '#f59e0b' },
  { id: 'sky', label: '스카이', hex: '#0ea5e9' },
  { id: 'violet', label: '바이올렛', hex: '#8b5cf6' },
] as const;

export const NOTE_COLORS: {
  id: NoteColor;
  label: string;
  dotClass: string;
  cardClass: string;
}[] = [
  {
    id: 'default',
    label: '기본',
    dotClass: 'bg-zinc-400',
    cardClass: 'border-zinc-200/80 bg-white dark:border-zinc-800 dark:bg-zinc-900',
  },
  {
    id: 'amber',
    label: '노랑',
    dotClass: 'bg-amber-400',
    cardClass:
      'border-amber-200/80 bg-amber-50/50 dark:border-amber-900/50 dark:bg-amber-950/20',
  },
  {
    id: 'indigo',
    label: '인디고',
    dotClass: 'bg-indigo-400',
    cardClass:
      'border-indigo-200/80 bg-indigo-50/50 dark:border-indigo-900/50 dark:bg-indigo-950/20',
  },
  {
    id: 'emerald',
    label: '에메랄드',
    dotClass: 'bg-emerald-400',
    cardClass:
      'border-emerald-200/80 bg-emerald-50/50 dark:border-emerald-900/50 dark:bg-emerald-950/20',
  },
  {
    id: 'rose',
    label: '로즈',
    dotClass: 'bg-rose-400',
    cardClass: 'border-rose-200/80 bg-rose-50/50 dark:border-rose-900/50 dark:bg-rose-950/20',
  },
];

export const WEEKDAY_LABELS = ['일', '월', '화', '수', '목', '금', '토'] as const;
