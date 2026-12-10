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
  for (let i = 0; i < 42; i++) {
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

export function isHabitScheduledOn(habit: HabitItem, dateKey: string): boolean {
  if (habit.frequency === 'daily') return true;
  const dayOfWeek = parseDateKey(dateKey).getDay();
  return habit.weekdays.includes(dayOfWeek);
}

export function isHabitDoneOn(habitId: string, dateKey: string, logs: HabitLogs): boolean {
  return Boolean(logs[dateKey]?.includes(habitId));
}

export function calculateStreak(habit: HabitItem, logs: HabitLogs, todayKey: string): number {
  let streak = 0;
  let cursor = todayKey;

  if (isHabitScheduledOn(habit, cursor) && !isHabitDoneOn(habit.id, cursor, logs)) {
    cursor = addDays(cursor, -1);
  }

  for (let i = 0; i < 365; i++) {
    if (isHabitScheduledOn(habit, cursor)) {
      if (isHabitDoneOn(habit.id, cursor, logs)) {
        streak += 1;
      } else {
        break;
      }
    }
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export function getHabitRate(
  habit: HabitItem,
  logs: HabitLogs,
  days: number,
  todayKey: string,
): { completed: number; scheduled: number; rate: number } {
  let completed = 0;
  let scheduled = 0;
  for (let i = 0; i < days; i++) {
    const key = addDays(todayKey, -i);
    if (isHabitScheduledOn(habit, key)) {
      scheduled += 1;
      if (isHabitDoneOn(habit.id, key, logs)) {
        completed += 1;
      }
    }
  }
  const rate = scheduled === 0 ? 0 : Math.round((completed / scheduled) * 100);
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
