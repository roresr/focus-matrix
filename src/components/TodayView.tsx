import React, { useState } from 'react';
import { AlertCircle, Check, Clock, Flame, Play, Plus, Sparkles } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useTimer } from '../context/TimerContext';
import { QUADRANT_META, QUADRANT_ORDER, QuadrantId, TodoItem } from '../types';
import {
  formatKoreanDate,
  getDailyHabitSummary,
  getHabitStreak,
  getHabitWeeklyProgress,
  getTodayKey,
  isHabitDoneOn,
  isHabitScheduledOn,
} from '../utils/date';

interface TodayViewProps {
  onEditTodo: (todo: TodoItem) => void;
  onOpenNewHabit: () => void;
}

export function TodayView({ onEditTodo, onOpenNewHabit }: TodayViewProps) {
  const { data, toggleTodo, toggleHabitLog, addTodo } = useApp();
  const { openTimerForTodo } = useTimer();
  const today = getTodayKey();
  const [quickTitle, setQuickTitle] = useState('');
  const [quickQuadrant, setQuickQuadrant] = useState<QuadrantId>('q1');

  const todayHabits = data.habits.filter((h) => isHabitScheduledOn(h, today));
  const habitSummary = getDailyHabitSummary(data.habits, data.habitLogs, today);

  const relevantTodos = data.todos
    .filter((t) => {
      if (t.dueDate && t.dueDate <= today) return true;
      if (!t.dueDate && t.quadrant === 'q1' && !t.completed) return true;
      return false;
    })
    .sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1;
      const aOverdue = Boolean(a.dueDate && a.dueDate < today);
      const bOverdue = Boolean(b.dueDate && b.dueDate < today);
      if (aOverdue !== bOverdue) return aOverdue ? -1 : 1;
      return a.quadrant.localeCompare(b.quadrant);
    });

  const completedTodayTodos = relevantTodos.filter((t) => t.completed).length;

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    addTodo({
      title: quickTitle.trim(),
      quadrant: quickQuadrant,
      dueDate: today,
    });
    setQuickTitle('');
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-xs sm:flex-row sm:items-center dark:border-zinc-800 dark:bg-zinc-900">
        <div>
          <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400">오늘의 포커스</p>
          <h2 className="mt-0.5 text-xl font-bold tracking-tight">
            {formatKoreanDate(today, { includeYear: true })}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="rounded-xl border border-zinc-200/80 bg-zinc-50 px-3.5 py-2 dark:border-zinc-800 dark:bg-zinc-950/60">
            <span className="block text-[11px] text-zinc-500 dark:text-zinc-400">오늘의 할일</span>
            <span className="text-sm font-bold">
              {completedTodayTodos} / {relevantTodos.length} 완료
            </span>
          </div>
          <div className="min-w-[150px] rounded-xl border border-zinc-200/80 bg-zinc-50 px-3.5 py-2 dark:border-zinc-800 dark:bg-zinc-950/60">
            <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
              <span>오늘의 습관</span>
              <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                {habitSummary.completed}/{habitSummary.total}
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all"
                style={{ width: `${Math.round(habitSummary.ratio * 100)}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="space-y-3 rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-xs lg:col-span-5 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-emerald-500" />
              <h3 className="text-sm font-semibold">오늘의 습관</h3>
            </div>
            <button
              type="button"
              onClick={onOpenNewHabit}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            >
              <Plus className="h-3.5 w-3.5" />
              추가
            </button>
          </div>

          {todayHabits.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-200 p-6 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
              오늘 예정된 습관이 없습니다. 새 습관을 추가해 루틴을 시작해 보세요.
            </div>
          ) : (
            <ul className="space-y-2">
              {todayHabits.map((habit) => {
                const done = isHabitDoneOn(habit.id, today, data.habitLogs);
                const streak = getHabitStreak(habit, data.habitLogs, today);
                const weekProgress = getHabitWeeklyProgress(habit, data.habitLogs, today);
                return (
                  <li key={habit.id}>
                    <button
                      type="button"
                      onClick={() => toggleHabitLog(habit.id, today)}
                      className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition ${
                        done
                          ? 'border-emerald-200 bg-emerald-50/60 dark:border-emerald-900/50 dark:bg-emerald-950/30'
                          : 'border-zinc-200/80 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-800/50'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition ${
                            done
                              ? 'border-emerald-500 bg-emerald-500 text-white'
                              : 'border-zinc-300 bg-white dark:border-zinc-700 dark:bg-zinc-950'
                          }`}
                        >
                          {done && <Check className="h-3.5 w-3.5" />}
                        </span>
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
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
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              weekProgress.achieved
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300'
                            }`}
                          >
                            주 {weekProgress.completed}/{weekProgress.target}
                          </span>
                        )}
                        {streak.count > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
                            <Flame className="h-3 w-3" />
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

        <section className="space-y-4 rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-xs lg:col-span-7 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">오늘의 할일 · 긴급 과제</h3>
            <span className="text-xs text-zinc-500 dark:text-zinc-400">
              오늘 마감 + Q1 긴급 항목
            </span>
          </div>

          <form onSubmit={handleQuickAdd} className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              placeholder="오늘 할일을 빠르게 추가하고 Enter..."
              className="flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-sm text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-indigo-500 focus:bg-white dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-indigo-400 dark:focus:bg-zinc-900"
            />
            <div className="flex gap-2">
              <select
                value={quickQuadrant}
                onChange={(e) => setQuickQuadrant(e.target.value as QuadrantId)}
                className="rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-2 text-xs font-medium text-zinc-900 outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              >
                {QUADRANT_ORDER.map((qid) => (
                  <option key={qid} value={qid}>
                    {QUADRANT_META[qid].code} · {QUADRANT_META[qid].shortLabel}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-xl bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
              >
                <Plus className="h-3.5 w-3.5" />
                추가
              </button>
            </div>
          </form>

          {relevantTodos.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-200 p-8 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
              오늘 처리할 할일이 비어 있습니다. 위 입력창이나 매트릭스에서 추가해 보세요.
            </div>
          ) : (
            <ul className="space-y-2">
              {relevantTodos.map((todo) => {
                const meta = QUADRANT_META[todo.quadrant];
                const isOverdue = Boolean(todo.dueDate && todo.dueDate < today && !todo.completed);
                return (
                  <li
                    key={todo.id}
                    className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 transition ${
                      isOverdue
                        ? 'border-rose-200 bg-rose-50/40 dark:border-rose-900/60 dark:bg-rose-950/20'
                        : 'border-zinc-200/80 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-800/40'
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <button
                        type="button"
                        onClick={() => toggleTodo(todo.id)}
                        aria-label="완료 체크"
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition ${
                          todo.completed
                            ? 'border-indigo-500 bg-indigo-500 text-white'
                            : 'border-zinc-300 bg-white hover:border-indigo-400 dark:border-zinc-700 dark:bg-zinc-950'
                        }`}
                      >
                        {todo.completed && <Check className="h-3.5 w-3.5" />}
                      </button>

                      <button
                        type="button"
                        onClick={() => onEditTodo(todo)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`truncate text-sm font-medium ${
                              todo.completed ? 'text-zinc-400 line-through dark:text-zinc-500' : ''
                            }`}
                          >
                            {todo.title}
                          </span>
                          <span
                            className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${meta.badgeClass}`}
                          >
                            {meta.code}
                          </span>
                        </div>
                        {(todo.dueDate || todo.dueTime || todo.memo) && (
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                            {isOverdue && (
                              <span className="inline-flex items-center gap-1 font-medium text-rose-600 dark:text-rose-400">
                                <AlertCircle className="h-3 w-3" />
                                기한 지남 ({todo.dueDate})
                              </span>
                            )}
                            {!isOverdue && todo.dueTime && (
                              <span className="inline-flex items-center gap-1">
                                <Clock className="h-3 w-3" />
                                {todo.dueTime}
                              </span>
                            )}
                            {todo.memo && <span className="truncate">{todo.memo}</span>}
                          </div>
                        )}
                      </button>
                    </div>

                    {!todo.completed && (
                      <button
                        type="button"
                        onClick={() => openTimerForTodo(todo.id)}
                        title="이 할일로 집중 타이머 시작"
                        aria-label="집중 타이머 시작"
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-600 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:border-indigo-700 dark:hover:bg-indigo-950/50 dark:hover:text-indigo-300"
                      >
                        <Play className="h-3 w-3" />
                        집중
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
