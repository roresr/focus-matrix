import { HabitItem, HabitLogs, WEEKDAY_LABELS } from '../types';

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

/**
 * Converts a Date object to a local YYYY-MM-DD key without UTC conversion drift.
 */
export function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/**
 * Parses a YYYY-MM-DD key into a local Date at 00:00:00.
 */
export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function getTodayKey(): string {
  return toDateKey(new Date());
}

export function addDays(dateKey: string, delta: number): string {
  const d = parseDateKey(dateKey);
  d.setDate(d.getDate() + delta);
  return toDateKey(d);
}

export function getMonthGrid(year: number, monthIndexZeroBased: number): string[] {
  const firstDay = new Date(year, monthIndexZeroBased, 1);
  const startOffset = firstDay.getDay();
  const startDate = new Date(year, monthIndexZeroBased, 1 - startOffset);
  const cells: string[] = [];
  const daysInMonth = new Date(year, monthIndexZeroBased + 1, 0).getDate();
  const gridSize = Math.ceil((startOffset + daysInMonth) / 7) * 7;
  for (let i = 0; i < gridSize; i++) {
    const d = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i);
    cells.push(toDateKey(d));
  }
  return cells;
}

export function getWeekDates(anchorDateKey: string): string[] {
  const anchor = parseDateKey(anchorDateKey);
  const day = anchor.getDay();
  const sunday = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - day);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(sunday.getFullYear(), sunday.getMonth(), sunday.getDate() + i);
    return toDateKey(d);
  });
}

export function formatKoreanDate(
  dateKey: string,
  options?: { includeYear?: boolean; includeWeekday?: boolean },
): string {
  const d = parseDateKey(dateKey);
  const y = d.getFullYear();
  const m = d.getMonth() + 1;
  const day = d.getDate();
  const wd = WEEKDAY_LABELS[d.getDay()];

  const parts: string[] = [];
  if (options?.includeYear) parts.push(`${y}년`);
  parts.push(`${m}월 ${day}일`);
  if (options?.includeWeekday !== false) parts.push(`(${wd})`);
  return parts.join(' ');
}

export function formatShortDate(dateKey: string): string {
  const d = parseDateKey(dateKey);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

export function isHabitScheduledOn(_habit: HabitItem, _dateKey: string): boolean {
  return true;
}

export function isHabitDoneOn(habitId: string, dateKey: string, logs: HabitLogs): boolean {
  return Boolean(logs[dateKey]?.includes(habitId));
}

export function getHabitWeeklyTarget(habit: HabitItem): number {
  if (habit.frequency === 'daily') return 7;
  return Math.min(6, Math.max(1, habit.weeklyTarget || 3));
}

export function getHabitWeeklyProgress(
  habit: HabitItem,
  logs: HabitLogs,
  anchorDateKey: string,
): { completed: number; target: number; achieved: boolean } {
  const weekDates = getWeekDates(anchorDateKey);
  const completed = weekDates.filter((key) => isHabitDoneOn(habit.id, key, logs)).length;
  const target = getHabitWeeklyTarget(habit);
  return {
    completed,
    target,
    achieved: completed >= target,
  };
}

export function calculateStreak(habit: HabitItem, logs: HabitLogs, todayKey: string): number {
  let streak = 0;
  let cursor = todayKey;

  if (!isHabitDoneOn(habit.id, cursor, logs)) {
    cursor = addDays(cursor, -1);
  }

  for (let i = 0; i < 365; i++) {
    if (isHabitDoneOn(habit.id, cursor, logs)) {
      streak += 1;
    } else {
      break;
    }
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export function getHabitStreak(
  habit: HabitItem,
  logs: HabitLogs,
  todayKey: string,
): { count: number; unit: '일' | '주' } {
  if (habit.frequency === 'daily') {
    return { count: calculateStreak(habit, logs, todayKey), unit: '일' };
  }

  let streak = 0;
  let cursor = todayKey;
  const currentWeek = getHabitWeeklyProgress(habit, logs, cursor);
  if (!currentWeek.achieved) {
    cursor = addDays(cursor, -7);
  }

  for (let w = 0; w < 52; w++) {
    const prog = getHabitWeeklyProgress(habit, logs, cursor);
    if (prog.achieved) {
      streak += 1;
    } else {
      break;
    }
    cursor = addDays(cursor, -7);
  }

  return { count: streak, unit: '주' };
}

export function getHabitRate(
  habit: HabitItem,
  logs: HabitLogs,
  days: number,
  todayKey: string,
): { completed: number; scheduled: number; rate: number } {
  let completed = 0;
  for (let i = 0; i < days; i++) {
    const key = addDays(todayKey, -i);
    if (isHabitDoneOn(habit.id, key, logs)) {
      completed += 1;
    }
  }
  const scheduled =
    habit.frequency === 'daily'
      ? days
      : Math.max(1, Math.round((days / 7) * getHabitWeeklyTarget(habit)));
  const rate = Math.min(100, Math.round((completed / scheduled) * 100));
  return { completed, scheduled, rate };
}

export function getDailyHabitSummary(
  habits: HabitItem[],
  logs: HabitLogs,
  dateKey: string,
): { completed: number; total: number; ratio: number } {
  const scheduled = habits.filter((h) => isHabitScheduledOn(h, dateKey));
  if (scheduled.length === 0) {
    return { completed: 0, total: 0, ratio: 0 };
  }
  const doneIds = logs[dateKey] ?? [];
  const completed = scheduled.filter((h) => doneIds.includes(h.id)).length;
  return {
    completed,
    total: scheduled.length,
    ratio: completed / scheduled.length,
  };
}
