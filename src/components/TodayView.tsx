import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Archive,
  ArrowRight,
  Calendar as CalendarIcon,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Flame,
  Pin,
  Plus,
  RotateCcw,
  Sparkles,
  StickyNote,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  compareTodoQuadrant,
  NOTE_COLORS,
  NoteItem,
  QUADRANT_META,
  TodoItem,
  TodoQuadrant,
} from '../types';
import {
  formatKoreanDate,
  formatShortDate,
  getDailyHabitSummary,
  getHabitStreak,
  getHabitWeeklyProgress,
  getTodayKey,
  isHabitDoneOn,
  isHabitScheduledOn,
} from '../utils/date';
import { QuadrantChips } from './QuadrantChips';

interface TodayViewProps {
  onEditTodo: (todo: TodoItem) => void;
  onOpenNewHabit: () => void;
  onOpenNotes: (noteId?: string) => void;
}

function getNoteTitle(note: NoteItem): string {
  if (note.title.trim()) return note.title.trim();
  const firstLine = note.content
    .split('\n')
    .map((line) => line.trim())
    .find(Boolean);
  return firstLine || '제목 없는 메모';
}

function formatNoteShortTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) {
    return d.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString('ko-KR', { month: 'short', day: 'numeric' });
}

export function TodayView({ onEditTodo, onOpenNewHabit, onOpenNotes }: TodayViewProps) {
  const {
    data,
    toggleTodo,
    toggleHabitLog,
    addTodo,
    addNote,
    rescheduleTodo,
    archiveOverdueTodo,
    restoreArchivedDueDate,
    showToast,
  } = useApp();
  const today = getTodayKey();

  const [quickTitle, setQuickTitle] = useState('');
  const [quickQuadrant, setQuickQuadrant] = useState<TodoQuadrant>('unassigned');
  const [quickNoteText, setQuickNoteText] = useState('');
  const [editingDateId, setEditingDateId] = useState<string | null>(null);
  const [rescheduleDateValue, setRescheduleDateValue] = useState<string>(today);
  const [overdueExpanded, setOverdueExpanded] = useState<boolean>(true);

  const todayHabits = data.habits.filter((h) => isHabitScheduledOn(h, today));
  const habitSummary = getDailyHabitSummary(data.habits, data.habitLogs, today);
  const habitPct = Math.round(habitSummary.ratio * 100);

  // Explicit counters per spec:
  // 1) 전체 남은 할일 N개 (all uncompleted todos across the app)
  const totalRemainingCount = useMemo(
    () => data.todos.filter((t) => !t.completed).length,
    [data.todos],
  );

  // 2) 오늘 완료 a/b (strictly dueDate === today as denominator)
  const todayDueTodos = useMemo(
    () => data.todos.filter((t) => t.dueDate === today),
    [data.todos, today],
  );
  const todayDueCompletedCount = useMemo(
    () => todayDueTodos.filter((t) => t.completed).length,
    [todayDueTodos],
  );
  const allTodayDueDone =
    todayDueTodos.length > 0 && todayDueCompletedCount === todayDueTodos.length;

  // Overdue items strictly separated into top group (never mixed into today body)
  const overdueTodos = useMemo(
    () =>
      data.todos
        .filter((t) => !t.completed && Boolean(t.dueDate && t.dueDate < today))
        .sort((a, b) => {
          const dateDiff = (a.dueDate ?? '').localeCompare(b.dueDate ?? '');
          if (dateDiff !== 0) return dateDiff;
          return compareTodoQuadrant(a.quadrant, b.quadrant);
        }),
    [data.todos, today],
  );

  // Today main list: ALL non-overdue today items + undated active items,
  // sorted strictly Q1 -> Q2 -> Q3 -> Q4 -> 미정 (never restricted to Q1/Q2 only)
  const todayMainTodos = useMemo(
    () =>
      data.todos
        .filter((t) => {
          if (t.dueDate === today) return true;
          if (!t.dueDate && !t.completed) return true;
          return false;
        })
        .sort((a, b) => {
          if (a.completed !== b.completed) return a.completed ? 1 : -1;
          const qDiff = compareTodoQuadrant(a.quadrant, b.quadrant);
          if (qDiff !== 0) return qDiff;
          const aHasToday = a.dueDate === today ? 0 : 1;
          const bHasToday = b.dueDate === today ? 0 : 1;
          if (aHasToday !== bHasToday) return aHasToday - bHasToday;
          if (a.dueTime && b.dueTime) return a.dueTime.localeCompare(b.dueTime);
          if (a.dueTime) return -1;
          if (b.dueTime) return 1;
          return 0;
        }),
    [data.todos, today],
  );

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    addTodo({
      title: quickTitle.trim(),
      quadrant: quickQuadrant,
      dueDate: today,
    });
    setQuickTitle('');
    setQuickQuadrant('unassigned');
  };

  // Slim notes strip: show top 4 pinned/recent notes so Today stays focused
  const recentNotes = useMemo(
    () =>
      [...data.notes]
        .sort((a, b) => {
          if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
          return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
        })
        .slice(0, 4),
    [data.notes],
  );

  const handleQuickNoteAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickNoteText.trim();
    if (!trimmed) return;
    addNote({ title: '', content: trimmed });
    setQuickNoteText('');
    showToast('메모를 저장했어요.');
  };

  const openInlineDatePicker = (todo: TodoItem) => {
    if (editingDateId === todo.id) {
      setEditingDateId(null);
      return;
    }
    setEditingDateId(todo.id);
    setRescheduleDateValue(today);
  };

  const applyInlineDateChange = (todoId: string) => {
    if (!rescheduleDateValue) return;
    rescheduleTodo(todoId, rescheduleDateValue);
    setEditingDateId(null);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Editorial Hero Header — Typography-first, no Box-in-Box clutter */}
      <header className="flex flex-col justify-between gap-4 border-b border-stone-200/80 pb-5 sm:flex-row sm:items-end dark:border-zinc-800/80">
        <div>
          <p className="text-xs font-semibold tracking-wide text-zinc-400 dark:text-zinc-500">
            오늘의 포커스
          </p>
          <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-[#111214] dark:text-zinc-100">
            {formatKoreanDate(today, { includeYear: true })}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-5">
          <div className="flex flex-col">
            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              전체 남은 할일
            </span>
            <span className="mt-0.5 text-[15px] font-bold tabular-nums">
              {totalRemainingCount}개
            </span>
          </div>

          <span className="h-6 w-px bg-stone-200 dark:bg-zinc-800" aria-hidden="true" />

          <div
            title="분모는 기한이 오늘인 할일만 포함합니다"
            className="flex flex-col"
          >
            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              오늘 완료 <span className="opacity-75">(오늘 기한)</span>
            </span>
            <span className="mt-0.5 text-[15px] font-bold tabular-nums">
              {todayDueCompletedCount} / {todayDueTodos.length}
            </span>
          </div>

          <span className="h-6 w-px bg-stone-200 dark:bg-zinc-800" aria-hidden="true" />

          <div className="flex flex-col">
            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              습관 달성
            </span>
            <span className="mt-0.5 text-[15px] font-bold text-emerald-600 tabular-nums dark:text-emerald-400">
              {habitPct}%{' '}
              <span className="text-xs font-medium text-zinc-400 dark:text-zinc-500">
                ({habitSummary.completed}/{habitSummary.total})
              </span>
            </span>
          </div>
        </div>
      </header>

      {/* Separated Overdue Group — Calm, collapsible, never mixed into Today list */}
      {overdueTodos.length > 0 && (
        <section className="rounded-2xl border border-rose-200/80 bg-rose-50/55 px-4 py-3.5 dark:border-rose-900/50 dark:bg-rose-950/20">
          <button
            type="button"
            onClick={() => setOverdueExpanded((prev) => !prev)}
            className="flex w-full items-center justify-between gap-2 text-left"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-rose-600 dark:text-rose-400" />
              <h3 className="text-[13px] font-bold text-rose-700 dark:text-rose-300">
                기한 지남 {overdueTodos.length}개
              </h3>
              <span className="hidden text-xs text-rose-600/75 sm:inline dark:text-rose-300/75">
                · 오늘 목록과 분리됨
              </span>
            </div>
            <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-700/80 dark:text-rose-300/80">
              {overdueExpanded ? '접기' : '펼치기'}
              {overdueExpanded ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </span>
          </button>

          {overdueExpanded && (
            <ul className="mt-3 divide-y divide-rose-200/60 border-t border-rose-200/60 dark:divide-rose-900/40 dark:border-rose-900/40">
              {overdueTodos.map((todo) => {
                const meta = QUADRANT_META[todo.quadrant];
                const isPickingDate = editingDateId === todo.id;
                return (
                  <li key={todo.id} className="py-3 first:pt-3 last:pb-0.5">
                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 flex-1 items-start gap-2.5">
                        <button
                          type="button"
                          onClick={() => toggleTodo(todo.id)}
                          aria-label="완료 체크"
                          className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-rose-300 bg-white transition hover:border-[#111214] dark:border-rose-800 dark:bg-zinc-950 dark:hover:border-zinc-200"
                        />
                        <button
                          type="button"
                          onClick={() => onEditTodo(todo)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                              {todo.title}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${meta.badgeClass}`}
                            >
                              <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
                              {meta.code}
                            </span>
                            {todo.isSample && (
                              <span className="rounded bg-zinc-200/80 px-1.5 py-0.5 text-[11px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                                예시
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs font-medium text-rose-600 dark:text-rose-400">
                            원래 기한 {todo.dueDate ? formatShortDate(todo.dueDate) : ''}
                            {todo.dueTime ? ` ${todo.dueTime}` : ''}
                          </p>
                        </button>
                      </div>

                      {/* 3 Overdue Action Buttons */}
                      <div className="flex flex-wrap items-center gap-1.5 pl-7 sm:pl-0">
                        <button
                          type="button"
                          onClick={() => rescheduleTodo(todo.id, today)}
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-[#111214] px-2.5 py-1 text-xs font-semibold text-white transition active:scale-95 hover:bg-zinc-800 dark:bg-zinc-100 dark:text-[#111214] dark:hover:bg-zinc-200"
                        >
                          오늘로
                        </button>
                        <button
                          type="button"
                          onClick={() => openInlineDatePicker(todo)}
                          className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition active:scale-95 ${
                            isPickingDate
                              ? 'border-[#111214] bg-[#111214] text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-[#111214]'
                              : 'border-stone-200 bg-white text-zinc-700 hover:bg-stone-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800'
                          }`}
                        >
                          <CalendarIcon className="h-3.5 w-3.5" />
                          날짜 변경
                        </button>
                        <button
                          type="button"
                          onClick={() => archiveOverdueTodo(todo.id)}
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-600 transition active:scale-95 hover:bg-stone-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                        >
                          <Archive className="h-3.5 w-3.5" />
                          보관
                        </button>
                      </div>
                    </div>

                    {isPickingDate && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-2 rounded-xl border border-stone-200 bg-white p-2 dark:border-zinc-800 dark:bg-zinc-900">
                        <input
                          type="date"
                          value={rescheduleDateValue}
                          onChange={(e) => setRescheduleDateValue(e.target.value)}
                          className="min-w-0 flex-1 rounded-lg border border-stone-200 bg-[#fafaf9] px-2.5 py-1.5 text-xs text-zinc-900 outline-none focus:border-[#111214] dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-zinc-300"
                        />
                        <button
                          type="button"
                          onClick={() => applyInlineDateChange(todo.id)}
                          className="rounded-lg bg-[#111214] px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-[#111214]"
                        >
                          변경
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingDateId(null)}
                          className="rounded-lg px-2 py-1.5 text-xs text-zinc-500 hover:bg-stone-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                        >
                          취소
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {/* Achievement Banner when all today-due tasks are completed */}
      {allTodayDueDone && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-4 py-2.5 text-[13px] font-semibold text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300">
          <span className="flex items-center gap-2">
            <Sparkles className="h-4 w-4" />
            오늘 기한 할일을 모두 마쳤어요!
          </span>
          <span className="text-xs font-medium opacity-80">수고하셨습니다</span>
        </div>
      )}

      {/* Main Grid: Today Todos (Primary Hero) + Today Habits (Quiet Companion) */}
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        <section className="space-y-4 lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold tracking-tight">오늘의 할일</h3>
            <span className="text-xs text-zinc-400 dark:text-zinc-500">
              Q1 → Q4 · 미정 순
            </span>
          </div>

          {/* Clean Quick Add without Q1 default */}
          <form
            onSubmit={handleQuickAdd}
            className="space-y-2.5 rounded-2xl border border-stone-200/90 bg-white p-3 shadow-2xs transition focus-within:border-[#111214] dark:border-zinc-800 dark:bg-[#141519] dark:focus-within:border-zinc-400"
          >
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
                placeholder="오늘 집중할 일 빠르게 추가..."
                className="min-w-0 flex-1 bg-transparent px-1.5 py-1 text-sm text-zinc-900 outline-none placeholder:text-zinc-400 dark:text-zinc-100 dark:placeholder:text-zinc-500"
              />
              <button
                type="submit"
                className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-xl bg-[#111214] px-3.5 py-1.5 text-xs font-semibold text-white transition active:scale-95 hover:bg-zinc-800 dark:bg-zinc-100 dark:text-[#111214] dark:hover:bg-zinc-200"
              >
                <Plus className="h-3.5 w-3.5" />
                추가
              </button>
            </div>
            <QuadrantChips value={quickQuadrant} onChange={setQuickQuadrant} compact />
          </form>

          {todayMainTodos.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-stone-300/80 px-6 py-10 text-center text-[13px] text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
              오늘 처리할 할일이 비어 있습니다. 위 입력창이나 매트릭스에서 바로 추가해 보세요.
            </div>
          ) : (
            <ul className="divide-y divide-stone-200/70 dark:divide-zinc-800/70">
              {todayMainTodos.map((todo) => {
                const meta = QUADRANT_META[todo.quadrant];
                return (
                  <li
                    key={todo.id}
                    className="group flex items-start gap-3 rounded-xl px-2.5 py-3 transition hover:bg-white dark:hover:bg-[#141519]"
                  >
                    <button
                      type="button"
                      onClick={() => toggleTodo(todo.id)}
                      aria-label="완료 체크"
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-[1.5px] transition ${
                        todo.completed
                          ? 'animate-check-pop border-[#111214] bg-[#111214] text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-[#111214]'
                          : 'border-stone-300 bg-white hover:border-[#111214] dark:border-zinc-700 dark:bg-zinc-950 dark:hover:border-zinc-300'
                      }`}
                    >
                      {todo.completed && <Check className="h-3.5 w-3.5 stroke-[2.5]" />}
                    </button>

                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => onEditTodo(todo)}
                        className="w-full text-left"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-sm font-medium leading-snug transition-colors ${
                              todo.completed
                                ? 'text-zinc-400 line-through dark:text-zinc-500'
                                : 'text-[#111214] dark:text-zinc-100'
                            }`}
                          >
                            {todo.title}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${meta.badgeClass}`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
                            {meta.code}
                          </span>
                          {todo.isSample && (
                            <span className="rounded bg-stone-200/70 px-1.5 py-0.5 text-[11px] font-medium text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
                              예시
                            </span>
                          )}
                        </div>

                        {(todo.dueTime || !todo.dueDate || todo.memo) && (
                          <div className="mt-1 flex flex-wrap items-center gap-2.5 text-xs text-zinc-500 dark:text-zinc-400">
                            {todo.dueTime && (
                              <span className="inline-flex items-center gap-1 tabular-nums">
                                <Clock className="h-3 w-3" />
                                {todo.dueTime}
                              </span>
                            )}
                            {!todo.dueDate && !todo.archivedDueDate && (
                              <span className="text-zinc-400 dark:text-zinc-500">기한 없음</span>
                            )}
                            {todo.memo && <span className="truncate">{todo.memo}</span>}
                          </div>
                        )}
                      </button>

                      {todo.archivedDueDate && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-2">
                          <span className="rounded-md bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                            보관됨 (원래 {formatShortDate(todo.archivedDueDate)})
                          </span>
                          <button
                            type="button"
                            onClick={() => restoreArchivedDueDate(todo.id)}
                            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold text-zinc-700 underline-offset-2 hover:underline dark:text-zinc-300"
                          >
                            <RotateCcw className="h-3 w-3" />
                            원래 기한 복원
                          </button>
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Quiet Companion: Today Habits */}
        <section className="space-y-3.5 rounded-2xl border border-stone-200/80 bg-white p-5 dark:border-zinc-800/80 dark:bg-[#141519] lg:col-span-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold tracking-tight">오늘의 습관</h3>
              <span className="text-xs font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
                {habitSummary.completed}/{habitSummary.total}
              </span>
            </div>
            <button
              type="button"
              onClick={onOpenNewHabit}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-zinc-500 transition hover:bg-stone-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            >
              <Plus className="h-3.5 w-3.5" />
              추가
            </button>
          </div>

          <div className="h-1.5 w-full overflow-hidden rounded-full bg-stone-100 dark:bg-zinc-800">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${habitPct}%` }}
            />
          </div>

          {todayHabits.length === 0 ? (
            <div className="rounded-xl border border-dashed border-stone-200 p-6 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
              오늘 예정된 습관이 없습니다. 새 습관을 추가해 루틴을 시작해 보세요.
            </div>
          ) : (
            <ul className="space-y-1.5">
              {todayHabits.map((habit) => {
                const done = isHabitDoneOn(habit.id, today, data.habitLogs);
                const streak = getHabitStreak(habit, data.habitLogs, today);
                const weekProgress = getHabitWeeklyProgress(habit, data.habitLogs, today);
                return (
                  <li key={habit.id}>
                    <button
                      type="button"
                      onClick={() => toggleHabitLog(habit.id, today)}
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left transition ${
                        done
                          ? 'bg-emerald-50/75 dark:bg-emerald-950/30'
                          : 'hover:bg-stone-100/70 dark:hover:bg-zinc-800/50'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-[1.5px] transition ${
                            done
                              ? 'animate-check-pop border-emerald-500 bg-emerald-500 text-white'
                              : 'border-stone-300 bg-white dark:border-zinc-700 dark:bg-zinc-950'
                          }`}
                        >
                          {done && <Check className="h-3.5 w-3.5 stroke-[2.5]" />}
                        </span>
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: habit.color }}
                        />
                        <span
                          className={`truncate text-sm font-medium ${
                            done ? 'text-zinc-400 line-through dark:text-zinc-500' : ''
                          }`}
                        >
                          {habit.title}
                        </span>
                      </div>
                      <div className="ml-2 flex shrink-0 items-center gap-1.5">
                        {habit.frequency === 'weekly_target' && (
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              weekProgress.achieved
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'bg-stone-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300'
                            }`}
                          >
                            주 {weekProgress.completed}/{weekProgress.target}
                          </span>
                        )}
                        {streak.count > 0 && (
                          <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-amber-600 tabular-nums dark:text-amber-400">
                            <Flame className="h-3.5 w-3.5" />
                            {streak.count}
                            {streak.unit}
                          </span>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {/* Slim Notes Strip — Keeps Today focused while retaining quick capture */}
      <section className="space-y-3 border-t border-stone-200/80 pt-5 dark:border-zinc-800/80">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <StickyNote className="h-4 w-4 text-zinc-400 dark:text-zinc-500" />
            <h3 className="text-[13px] font-bold text-zinc-600 dark:text-zinc-300">
              최근 메모
            </h3>
            {data.notes.length > 0 && (
              <span className="text-xs font-semibold text-zinc-400 tabular-nums dark:text-zinc-500">
                {data.notes.length}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => onOpenNotes()}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-zinc-600 transition hover:bg-stone-100 hover:text-[#111214] dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            전체 보기
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <form onSubmit={handleQuickNoteAdd} className="flex gap-2">
          <input
            type="text"
            value={quickNoteText}
            onChange={(e) => setQuickNoteText(e.target.value)}
            placeholder="빠른 메모 남기기..."
            className="min-w-0 flex-1 rounded-xl border border-stone-200/90 bg-white px-3.5 py-2 text-sm text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-[#111214] dark:border-zinc-800 dark:bg-[#141519] dark:text-zinc-100 dark:focus:border-zinc-400"
          />
          <button
            type="submit"
            disabled={!quickNoteText.trim()}
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl bg-[#111214] px-3.5 py-2 text-xs font-semibold text-white transition active:scale-95 hover:bg-zinc-800 disabled:opacity-35 dark:bg-zinc-100 dark:text-[#111214] dark:hover:bg-zinc-200"
          >
            <Plus className="h-3.5 w-3.5" />
            저장
          </button>
        </form>

        {recentNotes.length > 0 && (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {recentNotes.map((note) => {
              const colorMeta =
                NOTE_COLORS.find((c) => c.id === note.color) ?? NOTE_COLORS[0];
              return (
                <button
                  key={note.id}
                  type="button"
                  onClick={() => onOpenNotes(note.id)}
                  className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition hover:border-zinc-400 dark:hover:border-zinc-600 ${colorMeta.cardClass}`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    {note.pinned && (
                      <Pin className="h-3.5 w-3.5 shrink-0 text-zinc-500 dark:text-zinc-400" />
                    )}
                    <span className="truncate text-[13px] font-semibold text-[#111214] dark:text-zinc-100">
                      {getNoteTitle(note)}
                    </span>
                  </div>
                  <span className="shrink-0 text-[11px] text-zinc-400 tabular-nums dark:text-zinc-500">
                    {formatNoteShortTime(note.updatedAt)}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
