import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Flame, Pencil, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { HabitItem, WEEKDAY_LABELS } from '../types';
import {
  addDays,
  getDailyHabitSummary,
  getHabitRate,
  getHabitStreak,
  getHabitWeeklyProgress,
  getTodayKey,
  getWeekDates,
  isHabitDoneOn,
  isHabitScheduledOn,
  parseDateKey,
} from '../utils/date';

interface HabitsViewProps {
  onNewHabit: () => void;
  onEditHabit: (habit: HabitItem) => void;
}

export function HabitsView({ onNewHabit, onEditHabit }: HabitsViewProps) {
  const { data, toggleHabitLog, updateHabit, deleteHabits, showToast } = useApp();
  const today = getTodayKey();
  const weekDates = useMemo(() => getWeekDates(today), [today]);
  const [selectedHabitFilter, setSelectedHabitFilter] = useState<string>('all');

  // Inline rename state
  const [editingHabitId, setEditingHabitId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const renameInputRef = useRef<HTMLInputElement | null>(null);

  // Long-press multi-select state
  const [selectionMode, setSelectionMode] = useState(false);
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const longPressTimerRef = useRef<number | null>(null);
  const pressOriginRef = useRef<{ x: number; y: number } | null>(null);
  const suppressNextClickRef = useRef<boolean>(false);

  useEffect(() => {
    if (editingHabitId) {
      renameInputRef.current?.focus();
      renameInputRef.current?.select();
    }
  }, [editingHabitId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && selectionMode) {
        setSelectionMode(false);
        setCheckedIds([]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
      }
    };
  }, [selectionMode]);

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    pressOriginRef.current = null;
  };

  const exitSelectionMode = () => {
    setSelectionMode(false);
    setCheckedIds([]);
  };

  const toggleCheckedId = (id: string) => {
    setCheckedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
      if (next.length === 0) {
        setSelectionMode(false);
      }
      return next;
    });
  };

  const startInlineRename = (habit: HabitItem) => {
    if (selectionMode) return;
    setEditingHabitId(habit.id);
    setEditingTitle(habit.title);
  };

  const commitInlineRename = (habit: HabitItem) => {
    const trimmed = editingTitle.trim();
    setEditingHabitId(null);
    if (!trimmed || trimmed === habit.title) return;
    updateHabit(habit.id, { title: trimmed });
    showToast('습관 이름을 변경했어요.');
  };

  const cancelInlineRename = () => {
    setEditingHabitId(null);
    setEditingTitle('');
  };

  const handleRowPointerDown = (habitId: string, e: React.PointerEvent<HTMLDivElement>) => {
    if (selectionMode || editingHabitId === habitId) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('input') || target.closest('[data-no-longpress="true"]')) return;

    clearLongPressTimer();
    pressOriginRef.current = { x: e.clientX, y: e.clientY };
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null;
      suppressNextClickRef.current = true;
      setEditingHabitId(null);
      setSelectionMode(true);
      setCheckedIds([habitId]);
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(15);
      }
    }, 450);
  };

  const handleRowPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const origin = pressOriginRef.current;
    if (!origin) return;
    const dx = Math.abs(e.clientX - origin.x);
    const dy = Math.abs(e.clientY - origin.y);
    if (dx > 10 || dy > 10) {
      clearLongPressTimer();
    }
  };

  const handleToggleSelectAll = () => {
    const allIds = data.habits.map((h) => h.id);
    const allSelected = allIds.length > 0 && allIds.every((id) => checkedIds.includes(id));
    if (allSelected) {
      exitSelectionMode();
    } else {
      setCheckedIds(allIds);
    }
  };

  const handleDeleteSelected = () => {
    if (checkedIds.length === 0) return;
    if (selectedHabitFilter !== 'all' && checkedIds.includes(selectedHabitFilter)) {
      setSelectedHabitFilter('all');
    }
    deleteHabits(checkedIds);
    exitSelectionMode();
  };

  const heatmapWeeks = useMemo(() => {
    const currentWeekStart = weekDates[0];
    const startSunday = addDays(currentWeekStart, -11 * 7);
    const weeks: string[][] = [];
    for (let w = 0; w < 12; w++) {
      const col: string[] = [];
      for (let d = 0; d < 7; d++) {
        col.push(addDays(startSunday, w * 7 + d));
      }
      weeks.push(col);
    }
    return weeks;
  }, [weekDates]);

  const weeklyAvgRate = useMemo(() => {
    if (data.habits.length === 0) return 0;
    let totalRate = 0;
    for (const h of data.habits) {
      totalRate += getHabitRate(h, data.habitLogs, 7, today).rate;
    }
    return Math.round(totalRate / data.habits.length);
  }, [data.habits, data.habitLogs, today]);

  const getHeatmapCellColor = (dateKey: string): { bg: string; label: string } => {
    if (dateKey > today) {
      return {
        bg: 'bg-zinc-100/60 dark:bg-zinc-900/40',
        label: `${dateKey} · 예정`,
      };
    }

    if (selectedHabitFilter !== 'all') {
      const target = data.habits.find((h) => h.id === selectedHabitFilter);
      if (!target) return { bg: 'bg-zinc-100 dark:bg-zinc-800', label: dateKey };
      const scheduled = isHabitScheduledOn(target, dateKey);
      if (!scheduled) {
        return {
          bg: 'bg-zinc-100/60 dark:bg-zinc-900/40',
          label: `${dateKey} · 휴식일`,
        };
      }
      const done = isHabitDoneOn(target.id, dateKey, data.habitLogs);
      return {
        bg: done ? 'bg-emerald-500 dark:bg-emerald-500' : 'bg-zinc-200 dark:bg-zinc-800',
        label: `${dateKey} · ${done ? '완료' : '미완료'}`,
      };
    }

    const summary = getDailyHabitSummary(data.habits, data.habitLogs, dateKey);
    if (summary.total === 0) {
      return { bg: 'bg-zinc-100 dark:bg-zinc-800', label: `${dateKey} · 예정 없음` };
    }
    const r = summary.ratio;
    let bg = 'bg-zinc-200 dark:bg-zinc-800';
    if (r > 0 && r < 0.4) bg = 'bg-emerald-200 dark:bg-emerald-950';
    else if (r >= 0.4 && r < 0.75) bg = 'bg-emerald-300 dark:bg-emerald-800';
    else if (r >= 0.75 && r < 1) bg = 'bg-emerald-400 dark:bg-emerald-600';
    else if (r === 1) bg = 'bg-emerald-500 dark:bg-emerald-500';
    return {
      bg,
      label: `${dateKey} · ${summary.completed}/${summary.total} 완료`,
    };
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header className="view-header">
        <div>
          <p className="view-label">최근 7일 평균 달성률 {weeklyAvgRate}%</p>
          <h2 className="view-title">습관 트래커</h2>
        </div>
        <button
          type="button"
          onClick={onNewHabit}
          className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
        >
          <Plus className="h-3.5 w-3.5" />
          새 습관
        </button>
      </header>

      <section className="rounded-2xl border border-zinc-200/80 bg-white p-3 sm:p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold">이번 주 기록</h3>
            <p className="mt-0.5 text-xs text-zinc-600 dark:text-zinc-400">
              이름을 눌러 수정 · 길게 눌러 선택
            </p>
          </div>
          <span className="hidden lg:block text-xs text-zinc-500 dark:text-zinc-400">일 ~ 토</span>
        </div>

        {selectionMode && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-300 bg-stone-100/90 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800/80">
            <div className="flex items-center gap-2">
              <span className="font-bold text-[#111214] dark:text-zinc-100">
                {checkedIds.length}개 선택
              </span>
              <button
                type="button"
                onClick={handleToggleSelectAll}
                className="rounded-lg px-2 py-1 text-xs font-medium text-zinc-700 hover:bg-stone-200/70 dark:text-zinc-300 dark:hover:bg-zinc-700"
              >
                {data.habits.length > 0 && data.habits.every((h) => checkedIds.includes(h.id))
                  ? '전체 해제'
                  : '전체 선택'}
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={exitSelectionMode}
                className="rounded-lg px-2 py-1 text-xs font-medium text-zinc-600 hover:bg-white/70 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                취소
              </button>
              <button
                type="button"
                disabled={checkedIds.length === 0}
                onClick={handleDeleteSelected}
                className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-rose-500 disabled:opacity-40"
              >
                <Trash2 className="h-3.5 w-3.5" />
                삭제
              </button>
            </div>
          </div>
        )}

        {data.habits.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-200 p-8 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
            아직 등록된 습관이 없습니다. 상단의 &ldquo;새 습관&rdquo; 버튼으로 첫 루틴을 만들어 보세요.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <div className="min-w-0">
              <div className="mb-2 hidden lg:grid grid-cols-[1fr_repeat(7,40px)_80px] items-center gap-1 px-1 border-b border-zinc-100 pb-2 text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                <span>습관</span>
                {weekDates.map((dateKey) => {
                  const d = parseDateKey(dateKey);
                  const isToday = dateKey === today;
                  return (
                    <div key={dateKey} className="text-center">
                      <span
                        className={`block text-xs ${
                          isToday ? 'font-bold text-[#111214] dark:text-zinc-100' : ''
                        }`}
                      >
                        {WEEKDAY_LABELS[d.getDay()]}
                      </span>
                      <span
                        className={`mt-0.5 inline-flex h-5 w-5 items-center justify-center rounded-full text-xs ${
                          isToday
                            ? 'bg-[#111214] font-bold text-white dark:bg-zinc-100 dark:text-[#111214]'
                            : 'text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        {d.getDate()}
                      </span>
                    </div>
                  );
                })}
                <span className="text-right">스트릭 · 30일</span>
              </div>

              <div className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                {data.habits.map((habit) => {
                  const streak = getHabitStreak(habit, data.habitLogs, today);
                  const monthStats = getHabitRate(habit, data.habitLogs, 30, today);
                  const weekProgress = getHabitWeeklyProgress(habit, data.habitLogs, today);
                  const isChecked = selectionMode && checkedIds.includes(habit.id);
                  const isRenaming = editingHabitId === habit.id;

                  return (
                    <div
                      key={habit.id}
                      onPointerDown={(e) => handleRowPointerDown(habit.id, e)}
                      onPointerMove={handleRowPointerMove}
                      onPointerUp={clearLongPressTimer}
                      onPointerCancel={clearLongPressTimer}
                      onPointerLeave={clearLongPressTimer}
                      onContextMenu={(e) => {
                        if (!isRenaming) e.preventDefault();
                      }}
                      onClick={() => {
                        if (suppressNextClickRef.current) {
                          suppressNextClickRef.current = false;
                          return;
                        }
                        if (selectionMode) {
                          toggleCheckedId(habit.id);
                        }
                      }}
                      className={`grid select-none grid-cols-7 items-center gap-x-1 gap-y-2 rounded-xl py-4 lg:grid-cols-[1fr_repeat(7,40px)_80px] lg:px-1 lg:py-3 transition ${
                        isChecked
                          ? 'bg-stone-100 ring-1 ring-zinc-400 dark:bg-zinc-800/70 dark:ring-zinc-600'
                          : selectionMode
                            ? 'cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800/40'
                            : ''
                      }`}
                    >
                      <div className="col-span-7 flex min-w-0 items-center gap-2 lg:col-span-1">
                        {selectionMode ? (
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition ${
                              isChecked
                                ? 'border-[#111214] bg-[#111214] text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-[#111214]'
                                : 'border-zinc-300 bg-white dark:border-zinc-600 dark:bg-zinc-900'
                            }`}
                          >
                            {isChecked && <Check className="h-3 w-3 stroke-[3]" />}
                          </span>
                        ) : (
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: habit.color }}
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          {isRenaming ? (
                            <input
                              ref={renameInputRef}
                              type="text"
                              value={editingTitle}
                              onChange={(e) => setEditingTitle(e.target.value)}
                              onBlur={() => commitInlineRename(habit)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  commitInlineRename(habit);
                                } else if (e.key === 'Escape') {
                                  e.preventDefault();
                                  cancelInlineRename();
                                }
                              }}
                              onClick={(e) => e.stopPropagation()}
                              className="w-full rounded-lg border border-[#111214] bg-white px-2 py-0.5 text-sm font-medium text-zinc-900 outline-none dark:border-zinc-300 dark:bg-zinc-950 dark:text-zinc-100"
                            />
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => {
                                if (suppressNextClickRef.current) {
                                  suppressNextClickRef.current = false;
                                  e.stopPropagation();
                                  return;
                                }
                                if (selectionMode) return;
                                e.stopPropagation();
                                startInlineRename(habit);
                              }}
                              title="클릭해서 이름 변경"
                              className="block max-w-full break-words rounded px-1 -ml-1 text-left text-sm font-medium transition hover:bg-zinc-100 dark:hover:bg-zinc-800"
                            >
                              {habit.title}
                            </button>
                          )}
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                            <span>
                              {habit.frequency === 'daily'
                                ? '매일'
                                : `주 ${weekProgress.target}회`}
                            </span>
                            {habit.frequency === 'weekly_target' && (
                              <span
                                className={`rounded px-1.5 py-0.2 text-[10px] font-semibold ${
                                  weekProgress.achieved
                                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                    : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300'
                                }`}
                              >
                                이번 주 {weekProgress.completed}/{weekProgress.target}
                              </span>
                            )}
                            <span className="lg:hidden">· 연속 {streak.count}{streak.unit} · 30일 {monthStats.rate}%</span>
                          </div>
                        </div>
                        {!selectionMode && (
                          <button
                            type="button"
                            data-no-longpress="true"
                            onClick={(e) => {
                              e.stopPropagation();
                              onEditHabit(habit);
                            }}
                            aria-label="습관 상세 수정"
                            className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      {weekDates.map((dateKey) => {
                        const scheduled = isHabitScheduledOn(habit, dateKey);
                        const done = isHabitDoneOn(habit.id, dateKey, data.habitLogs);
                        const isFuture = dateKey > today;

                        return (
                          <div key={dateKey} className="flex flex-col items-center gap-1.5">
                            <span className={`text-xs lg:hidden ${dateKey === today ? 'font-bold text-[#111214] dark:text-white' : 'text-zinc-500 dark:text-zinc-400'}`}>
                              {WEEKDAY_LABELS[parseDateKey(dateKey).getDay()]}
                            </span>
                            <button
                              type="button"
                              data-no-longpress="true"
                              disabled={!scheduled || isFuture || selectionMode}
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleHabitLog(habit.id, dateKey);
                              }}
                              aria-label={`${habit.title} ${dateKey}`}
                              aria-pressed={done}
                              aria-current={dateKey === today ? 'date' : undefined}
                              className={`flex h-9 w-full max-w-10 items-center aria-[current=date]:ring-1 aria-[current=date]:ring-zinc-600 aria-[current=date]:ring-offset-1 dark:aria-[current=date]:ring-zinc-200 dark:ring-offset-zinc-900 justify-center rounded-lg border text-xs transition ${
                                !scheduled || isFuture
                                  ? 'cursor-default border-transparent bg-zinc-100/60 text-zinc-300 dark:bg-zinc-800/30 dark:text-zinc-700'
                                  : done
                                    ? 'border-transparent text-white shadow-xs'
                                    : 'border-zinc-200 bg-white hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-950 dark:hover:border-zinc-500'
                              } ${selectionMode ? 'pointer-events-none opacity-65' : ''}`}
                              style={done && scheduled && !isFuture ? { backgroundColor: habit.color } : undefined}
                            >
                              {done && scheduled && !isFuture ? (
                                <Check className="h-4 w-4" />
                              ) : !scheduled ? (
                                '·'
                              ) : null}
                            </button>
                          </div>
                        );
                      })}

                      <div className="hidden text-right lg:block">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400">
                          <Flame className="h-3.5 w-3.5" />
                          {streak.count}
                          {streak.unit}
                        </span>
                        <span className="block text-xs text-zinc-500 dark:text-zinc-400">
                          {monthStats.rate}%
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </section>

      <section className="grid gap-5 rounded-2xl border border-zinc-200/80 bg-white p-3 shadow-xs sm:p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,25rem)] lg:items-center lg:gap-8 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 lg:flex-col lg:items-start lg:gap-4">
          <div>
            <h3 className="text-sm font-semibold">최근 12주 활동 잔디</h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              하루에 완료한 습관 비율이 높을수록 짙어집니다.
            </p>
          </div>

          <select
            value={selectedHabitFilter}
            onChange={(e) => setSelectedHabitFilter(e.target.value)}
            aria-label="습관 기록 필터"
            className="max-w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-900 outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          >
            <option value="all">전체 습관 합산</option>
            {data.habits.map((h) => (
              <option key={h.id} value={h.id}>
                {h.title}
              </option>
            ))}
          </select>
        </div>

        <div className="mx-auto w-full max-w-[25rem] min-w-0">
          <div className="grid grid-cols-[auto_repeat(12,minmax(0,1fr))] gap-1 p-0.5 sm:gap-1.5">
            <div className="grid grid-rows-7 gap-1 pr-1 text-xs text-zinc-500 sm:gap-1.5 dark:text-zinc-400">
              {WEEKDAY_LABELS.map((wd) => (
                <span key={wd} className="flex items-center leading-none">
                  {wd}
                </span>
              ))}
            </div>

            {heatmapWeeks.map((week, wi) => (
              <div key={wi} className="grid grid-rows-7 gap-1 sm:gap-1.5">
                {week.map((dateKey) => {
                  const cell = getHeatmapCellColor(dateKey);
                  return (
                    <div
                      key={dateKey}
                      title={cell.label}
                      className={`aspect-square w-full rounded-[4px] transition-transform hover:scale-105 ${cell.bg} ${
                        dateKey === today ? 'ring-1 ring-[#111214] ring-offset-1 dark:ring-zinc-200 dark:ring-offset-zinc-900' : ''
                      }`}
                    />
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
