import React from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Database,
  Flame,
  LayoutGrid,
  Moon,
  Sun,
  Target,
  Timer,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatTimerClock, useTimer } from '../context/TimerContext';
import { ViewType } from '../types';
import { getDailyHabitSummary, getTodayKey } from '../utils/date';
import { BrandMark } from './BrandMark';

interface LayoutProps {
  activeView: ViewType;
  onChangeView: (view: ViewType) => void;
  onOpenBackup: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: { id: ViewType; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'today', label: '오늘', icon: Target },
  { id: 'matrix', label: '매트릭스', icon: LayoutGrid },
  { id: 'habits', label: '습관', icon: Flame },
  { id: 'calendar', label: '캘린더', icon: CalendarDays },
];

export function Layout({ activeView, onChangeView, onOpenBackup, children }: LayoutProps) {
  const { data, toast, toggleTheme, driveStatus } = useApp();
  const { openTimerModal, isRunning, remainingSeconds, pendingCompletion } = useTimer();
  const today = getTodayKey();
  const habitSummary = getDailyHabitSummary(data.habits, data.habitLogs, today);
  const openTodosCount = data.todos.filter((t) => !t.completed).length;
  const todayDueTodos = data.todos.filter((t) => t.dueDate === today);
  const todayDueCompleted = todayDueTodos.filter((t) => t.completed).length;
  const todayFocusMinutes = data.focusMinutesByDate?.[today] ?? 0;

  const driveDotClass =
    driveStatus === 'synced'
      ? 'bg-emerald-500'
      : driveStatus === 'syncing' || driveStatus === 'connecting'
        ? 'bg-indigo-500 animate-pulse'
        : driveStatus === 'expired' || driveStatus === 'error'
          ? 'bg-amber-500'
          : null;

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 transition-colors dark:bg-zinc-950 dark:text-zinc-100">
      <div className="mx-auto flex min-h-screen max-w-[1440px]">
        {/* Desktop Sidebar */}
        <aside className="hidden w-60 shrink-0 flex-col border-r border-zinc-200/80 bg-white/80 px-4 py-5 backdrop-blur md:flex dark:border-zinc-800/80 dark:bg-zinc-900/60">
          <div className="mb-6 flex items-center gap-2.5 px-2">
            <BrandMark className="h-8 w-8 shrink-0 rounded-lg shadow-xs" />
            <div>
              <h1 className="text-sm font-bold tracking-tight">포커스 매트릭스</h1>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">습관 · 할일 · 캘린더</p>
            </div>
          </div>

          <nav className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangeView(item.id)}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                      : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/70 dark:hover:text-zinc-100'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Mini Daily Status */}
          <div className="mt-6 rounded-xl border border-zinc-200/80 bg-zinc-50/80 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/60">
            <div className="mb-2 flex items-center justify-between text-xs font-medium text-zinc-500 dark:text-zinc-400">
              <span>오늘의 진행</span>
              <span>
                {habitSummary.completed}/{habitSummary.total} 습관
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
              <div
                className="h-full rounded-full bg-indigo-500 transition-all"
                style={{ width: `${Math.round(habitSummary.ratio * 100)}%` }}
              />
            </div>
            <div className="mt-2.5 space-y-1 text-xs text-zinc-600 dark:text-zinc-400">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                <span>전체 남은 할일 {openTodosCount}개</span>
              </div>
              <div className="pl-5 text-[11px] text-zinc-500 dark:text-zinc-400">
                오늘 완료 {todayDueCompleted}/{todayDueTodos.length} (오늘 기한)
              </div>
            </div>
          </div>

          <div className="mt-auto space-y-1.5 pt-4">
            <button
              type="button"
              onClick={openTimerModal}
              className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-medium text-zinc-600 transition hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800/70"
            >
              <span className="flex items-center gap-2">
                <Timer
                  className={`h-4 w-4 ${isRunning || pendingCompletion ? 'text-indigo-500' : ''}`}
                />
                <span>포커스 타이머</span>
              </span>
              {pendingCompletion ? (
                <span className="rounded-md bg-indigo-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  종료 확인
                </span>
              ) : isRunning ? (
                <span className="rounded-md bg-indigo-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-indigo-600 tabular-nums dark:bg-indigo-950/60 dark:text-indigo-300">
                  {formatTimerClock(remainingSeconds)}
                </span>
              ) : todayFocusMinutes > 0 ? (
                <span className="text-[11px] text-zinc-400">{todayFocusMinutes}분</span>
              ) : null}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-medium text-zinc-600 transition hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800/70"
            >
              <span className="flex items-center gap-2">
                {data.settings.theme === 'dark' ? (
                  <Sun className="h-4 w-4 text-amber-400" />
                ) : (
                  <Moon className="h-4 w-4 text-zinc-500" />
                )}
                {data.settings.theme === 'dark' ? '라이트 모드' : '다크 모드'}
              </span>
            </button>
            <button
              type="button"
              onClick={onOpenBackup}
              className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-medium text-zinc-600 transition hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800/70"
            >
              <span className="flex items-center gap-2">
                <Database className="h-4 w-4" />
                <span>백업 및 복원</span>
              </span>
              {driveDotClass && <span className={`h-2 w-2 rounded-full ${driveDotClass}`} />}
            </button>
          </div>
        </aside>

        {/* Main Content Area */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Mobile Header */}
          <header className="sticky top-0 z-20 flex items-center justify-between border-b border-zinc-200/70 bg-white/80 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 backdrop-blur-xl md:hidden dark:border-zinc-800/70 dark:bg-zinc-950/80">
            <div className="flex items-center gap-2.5">
              <BrandMark className="h-7 w-7 shrink-0 rounded-lg shadow-xs" />
              <span className="text-sm font-bold tracking-tight">
                {NAV_ITEMS.find((i) => i.id === activeView)?.label}
              </span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={openTimerModal}
                aria-label="포커스 타이머"
                className={`relative rounded-lg p-2 hover:bg-zinc-100 dark:hover:bg-zinc-800 ${
                  isRunning || pendingCompletion
                    ? 'text-indigo-600 dark:text-indigo-400'
                    : 'text-zinc-600 dark:text-zinc-300'
                }`}
              >
                <Timer className="h-4 w-4" />
                {(isRunning || pendingCompletion) && (
                  <span className="absolute top-1.5 right-1.5 h-2 w-2 animate-pulse rounded-full bg-indigo-500" />
                )}
              </button>
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="테마 전환"
                className="rounded-lg p-2 text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                {data.settings.theme === 'dark' ? (
                  <Sun className="h-4 w-4 text-amber-400" />
                ) : (
                  <Moon className="h-4 w-4" />
                )}
              </button>
              <button
                type="button"
                onClick={onOpenBackup}
                aria-label="백업 및 복원"
                className="relative rounded-lg p-2 text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                <Database className="h-4 w-4" />
                {driveDotClass && (
                  <span className={`absolute top-1.5 right-1.5 h-2 w-2 rounded-full ${driveDotClass}`} />
                )}
              </button>
            </div>
          </header>

          <main className="flex-1 px-4 py-5 pb-28 md:px-8 md:py-7 md:pb-8">
            <div key={activeView} className="animate-view-enter">
              {children}
            </div>
          </main>
        </div>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid select-none grid-cols-4 border-t border-zinc-200/70 bg-white/85 px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-xl md:hidden dark:border-zinc-800/70 dark:bg-zinc-950/85">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeView(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium transition active:scale-95 ${
                isActive
                  ? 'text-indigo-600 dark:text-indigo-400'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              <span
                className={`flex h-7 w-11 items-center justify-center rounded-full transition-colors ${
                  isActive ? 'bg-indigo-50 dark:bg-indigo-950/60' : ''
                }`}
              >
                <Icon className="h-4 w-4" />
              </span>
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Toast Banner */}
      {toast && (
        <div className="fixed right-4 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-50 rounded-xl border border-zinc-200 bg-zinc-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg md:bottom-6 dark:border-zinc-700 dark:bg-zinc-100 dark:text-zinc-900">
          {toast}
        </div>
      )}
    </div>
  );
}
