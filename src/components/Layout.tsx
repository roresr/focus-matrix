import React from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Database,
  Flame,
  LayoutGrid,
  Moon,
  StickyNote,
  Sun,
  Target,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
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
  { id: 'notes', label: '메모', icon: StickyNote },
];

export function Layout({ activeView, onChangeView, onOpenBackup, children }: LayoutProps) {
  const { data, toast, toggleTheme, driveStatus } = useApp();
  const today = getTodayKey();
  const habitSummary = getDailyHabitSummary(data.habits, data.habitLogs, today);
  const openTodosCount = data.todos.filter((t) => !t.completed).length;
  const todayDueTodos = data.todos.filter((t) => t.dueDate === today);
  const todayDueCompleted = todayDueTodos.filter((t) => t.completed).length;
  const todayRemaining = todayDueTodos.length - todayDueCompleted;

  const driveDotClass =
    driveStatus === 'synced'
      ? 'bg-emerald-500'
      : driveStatus === 'syncing' || driveStatus === 'connecting'
        ? 'bg-zinc-500 animate-pulse'
        : driveStatus === 'expired' || driveStatus === 'error'
          ? 'bg-amber-500'
          : null;

  return (
    <div className="min-h-screen bg-[#fafaf9] text-[#111214] transition-colors dark:bg-[#0c0d10] dark:text-zinc-100">
      <div className="mx-auto flex min-h-screen max-w-[1440px]">
        {/* Desktop Sidebar */}
        <aside className="hidden w-60 shrink-0 flex-col border-r border-stone-200/80 bg-white/90 px-4 py-5 backdrop-blur md:flex dark:border-zinc-800/80 dark:bg-[#141519]/90">
          <div className="mb-6 flex items-center gap-2.5 px-2">
            <BrandMark className="h-8 w-8 shrink-0 rounded-lg shadow-xs" />
            <div>
              <h1 className="text-sm font-bold tracking-tight">포커스 매트릭스</h1>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">할 일 · 습관 · 캘린더 · 메모</p>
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
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => onChangeView(item.id)}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-[13px] font-medium transition-colors ${
                    isActive
                      ? 'bg-[#111214] font-semibold text-white dark:bg-zinc-100 dark:text-[#111214]'
                      : 'text-zinc-600 hover:bg-stone-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/70 dark:hover:text-zinc-100'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </span>
                  {item.id === 'today' && todayRemaining > 0 && (
                    <span
                      className={`text-xs font-semibold tabular-nums ${
                        isActive ? 'opacity-80' : 'text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      {todayRemaining}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Mini Daily Status — unified emerald for habits */}
          <div className="mt-6 rounded-xl bg-stone-100/80 p-3.5 dark:bg-zinc-900/80">
            <div className="mb-2 flex items-center justify-between text-xs font-medium text-zinc-500 dark:text-zinc-400">
              <span>오늘의 습관</span>
              <span className="font-semibold text-zinc-800 tabular-nums dark:text-zinc-200">
                {habitSummary.completed}/{habitSummary.total}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-stone-200/90 dark:bg-zinc-800">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${Math.round(habitSummary.ratio * 100)}%` }}
              />
            </div>
            <div className="mt-3 space-y-1 text-xs text-zinc-600 dark:text-zinc-400">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                <span>전체 남은 할 일 {openTodosCount}개</span>
              </div>
              <div className="pl-5 text-xs text-zinc-500 tabular-nums dark:text-zinc-400">
                오늘 완료 {todayDueCompleted}/{todayDueTodos.length}
              </div>
            </div>
          </div>

          <div className="mt-auto space-y-1.5 pt-4">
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
          <header className="sticky top-0 z-20 flex items-center justify-between border-b border-stone-200/70 bg-[#fafaf9]/85 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 backdrop-blur-xl md:hidden dark:border-zinc-800/70 dark:bg-[#0c0d10]/85">
            <div className="flex items-center gap-2.5">
              <BrandMark className="h-7 w-7 shrink-0 rounded-lg shadow-xs" />
              <span className="text-sm font-bold tracking-tight">
                {NAV_ITEMS.find((i) => i.id === activeView)?.label}
              </span>
            </div>
            <div className="flex items-center gap-1">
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

      {/* Mobile Bottom Tab Bar — Monochrome Active Pill */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid select-none grid-cols-5 border-t border-stone-200/80 bg-white/90 px-1.5 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-xl md:hidden dark:border-zinc-800/80 dark:bg-[#141519]/90">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onChangeView(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-xs font-semibold transition active:scale-95 ${
                isActive
                  ? 'text-[#111214] dark:text-zinc-100'
                  : 'text-zinc-600 dark:text-zinc-400'
              }`}
            >
              <span
                className={`flex h-7 w-11 items-center justify-center rounded-full transition-colors ${
                  isActive
                    ? 'bg-[#111214] text-white dark:bg-zinc-100 dark:text-[#111214]'
                    : ''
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
        <div role="status" className="pointer-events-none fixed right-4 max-w-[calc(100vw-2rem)] bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-50 rounded-xl border border-zinc-200 bg-zinc-900 px-4 py-2.5 text-xs font-medium text-white shadow-lg md:bottom-6 dark:border-zinc-700 dark:bg-zinc-100 dark:text-zinc-900">
          {toast}
        </div>
      )}
    </div>
  );
}
