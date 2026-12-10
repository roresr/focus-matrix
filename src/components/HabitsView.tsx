import { useMemo, useState } from 'react';
import { Check, Flame, Pencil, Plus } from 'lucide-react';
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
  const { data, toggleHabitLog } = useApp();
  const today = getTodayKey();
  const weekDates = useMemo(() => getWeekDates(today), [today]);
  const [selectedHabitFilter, setSelectedHabitFilter] = useState<string>('all');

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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight">습관 트래커</h2>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            이번 주 평균 달성률 <strong className="text-zinc-800 dark:text-zinc-200">{weeklyAvgRate}%</strong> ·
            연속 스트릭을 이어가 보세요.
          </p>
        </div>

        <button
          type="button"
          onClick={onNewHabit}
          className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
        >
          <Plus className="h-3.5 w-3.5" />
          새 습관
        </button>
      </div>

      <section className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-sm font-semibold">이번 주 체크 보드</h3>
          <span className="text-xs text-zinc-500 dark:text-zinc-400">일 ~ 토</span>
        </div>

        {data.habits.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-200 p-8 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
            아직 등록된 습관이 없습니다. 상단의 &ldquo;새 습관&rdquo; 버튼으로 첫 루틴을 만들어 보세요.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <div className="min-w-[600px]">
              <div className="mb-2 grid grid-cols-[1fr_repeat(7,44px)_88px] items-center gap-2 border-b border-zinc-100 pb-2 text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                <span>습관</span>
                {weekDates.map((dateKey) => {
                  const d = parseDateKey(dateKey);
                  const isToday = dateKey === today;
                  return (
                    <div key={dateKey} className="text-center">
                      <span
                        className={`block text-[11px] ${
                          isToday ? 'font-bold text-indigo-600 dark:text-indigo-400' : ''
                        }`}
                      >
                        {WEEKDAY_LABELS[d.getDay()]}
                      </span>
                      <span
                        className={`mt-0.5 inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] ${
                          isToday
                            ? 'bg-indigo-600 font-bold text-white'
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

                  return (
                    <div
                      key={habit.id}
                      className="grid grid-cols-[1fr_repeat(7,44px)_88px] items-center gap-2 py-2.5"
                    >
                      <div className="flex min-w-0 items-center gap-2 pr-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: habit.color }}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{habit.title}</p>
                          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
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
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onEditHabit(habit)}
                          aria-label="습관 수정"
                          className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {weekDates.map((dateKey) => {
                        const scheduled = isHabitScheduledOn(habit, dateKey);
                        const done = isHabitDoneOn(habit.id, dateKey, data.habitLogs);
                        const isFuture = dateKey > today;

                        return (
                          <div key={dateKey} className="flex justify-center">
                            <button
                              type="button"
                              disabled={!scheduled || isFuture}
                              onClick={() => toggleHabitLog(habit.id, dateKey)}
                              aria-label={`${habit.title} ${dateKey}`}
                              className={`flex h-8 w-8 items-center justify-center rounded-lg border text-xs transition ${
                                !scheduled || isFuture
                                  ? 'cursor-default border-transparent bg-zinc-100/60 text-zinc-300 dark:bg-zinc-800/30 dark:text-zinc-700'
                                  : done
                                    ? 'border-transparent text-white shadow-xs'
                                    : 'border-zinc-200 bg-white hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-950 dark:hover:border-zinc-500'
                              }`}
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

                      <div className="text-right">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400">
                          <Flame className="h-3.5 w-3.5" />
                          {streak.count}
                          {streak.unit}
                        </span>
                        <span className="block text-[11px] text-zinc-500 dark:text-zinc-400">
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

      <section className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold">최근 12주 활동 잔디</h3>
            <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
              하루에 완료한 습관 비율이 높을수록 짙어집니다.
            </p>
          </div>

          <select
            value={selectedHabitFilter}
            onChange={(e) => setSelectedHabitFilter(e.target.value)}
            className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-900 outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          >
            <option value="all">전체 습관 합산</option>
            {data.habits.map((h) => (
              <option key={h.id} value={h.id}>
                {h.title}
              </option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto pb-1">
          <div className="inline-flex items-start gap-1.5">
            <div className="grid grid-rows-7 gap-1.5 pr-1 text-[10px] text-zinc-400">
              {WEEKDAY_LABELS.map((wd) => (
                <span key={wd} className="flex h-4 items-center">
                  {wd}
                </span>
              ))}
            </div>

            {heatmapWeeks.map((week, wi) => (
              <div key={wi} className="grid grid-rows-7 gap-1.5">
                {week.map((dateKey) => {
                  const cell = getHeatmapCellColor(dateKey);
                  return (
                    <div
                      key={dateKey}
                      title={cell.label}
                      className={`h-4 w-4 rounded-[4px] transition-transform hover:scale-110 ${cell.bg} ${
                        dateKey === today ? 'ring-1 ring-indigo-500 ring-offset-1 dark:ring-offset-zinc-900' : ''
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
