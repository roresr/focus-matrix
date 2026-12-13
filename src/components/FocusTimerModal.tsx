import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Coffee,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Timer,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatTimerClock, useTimer } from '../context/TimerContext';
import { QUADRANT_META } from '../types';
import { getTodayKey } from '../utils/date';

const POMODORO_PRESETS = [
  { label: '기본 25/5', focus: 25, breakMin: 5 },
  { label: '딥워크 50/10', focus: 50, breakMin: 10 },
  { label: '가볍게 15/3', focus: 15, breakMin: 3 },
];

const TIMER_PRESETS = [5, 10, 15, 30, 45, 60];

export function FocusTimerModal() {
  const { data, toggleTodo } = useApp();
  const {
    mode,
    phase,
    focusMinutes,
    breakMinutes,
    customTimerMinutes,
    remainingSeconds,
    totalSeconds,
    isRunning,
    soundEnabled,
    linkedTodoId,
    modalOpen,
    openTimerModal,
    closeTimerModal,
    start,
    pause,
    reset,
    switchMode,
    applyPomodoroPreset,
    setCustomMinutes,
    setLinkedTodoId,
    toggleSound,
    skipPhase,
  } = useTimer();

  const [customFocusInput, setCustomFocusInput] = useState(String(focusMinutes));
  const [customBreakInput, setCustomBreakInput] = useState(String(breakMinutes));
  const [customTimerInput, setCustomTimerInput] = useState(String(customTimerMinutes));

  useEffect(() => {
    setCustomFocusInput(String(focusMinutes));
    setCustomBreakInput(String(breakMinutes));
  }, [focusMinutes, breakMinutes]);

  useEffect(() => {
    setCustomTimerInput(String(customTimerMinutes));
  }, [customTimerMinutes]);

  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeTimerModal();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modalOpen, closeTimerModal]);

  const openTodos = useMemo(() => data.todos.filter((t) => !t.completed), [data.todos]);
  const linkedTodo = useMemo(
    () => (linkedTodoId ? data.todos.find((t) => t.id === linkedTodoId) ?? null : null),
    [data.todos, linkedTodoId],
  );

  const todayFocusMinutes = data.focusMinutesByDate?.[getTodayKey()] ?? 0;

  const progress =
    totalSeconds > 0 ? Math.min(1, Math.max(0, (totalSeconds - remainingSeconds) / totalSeconds)) : 0;
  const radius = 84;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  const isBreakPhase = mode === 'pomodoro' && phase === 'break';
  const showFloatingBar = !modalOpen && (isRunning || remainingSeconds < totalSeconds);

  const handleApplyCustomPomodoro = () => {
    const f = Number(customFocusInput);
    const b = Number(customBreakInput);
    if (!Number.isFinite(f) || f < 1) return;
    if (!Number.isFinite(b) || b < 1) return;
    applyPomodoroPreset(f, b);
  };

  const handleApplyCustomTimer = () => {
    const m = Number(customTimerInput);
    if (!Number.isFinite(m) || m < 1) return;
    setCustomMinutes(m);
  };

  return (
    <>
      {/* Full Focus Timer Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
          onClick={closeTimerModal}
        >
          <div
            className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl border border-zinc-200 bg-white p-5 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
                  <Timer className="h-4 w-4" />
                </span>
                <div>
                  <h3 className="text-sm font-bold">포커스 타이머</h3>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    오늘 집중 누적{' '}
                    <strong className="text-zinc-800 dark:text-zinc-200">{todayFocusMinutes}분</strong>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={toggleSound}
                  aria-label={soundEnabled ? '알림음 끄기' : '알림음 켜기'}
                  title={soundEnabled ? '완료 알림음 켜짐' : '완료 알림음 꺼짐'}
                  className="rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                >
                  {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={closeTimerModal}
                  aria-label="최소화"
                  title="최소화 (타이머는 백그라운드에서 계속 유지됩니다)"
                  className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Mode Segmented Toggle */}
            <div className="mb-4 grid grid-cols-2 rounded-xl border border-zinc-200/80 bg-zinc-100/70 p-1 dark:border-zinc-800 dark:bg-zinc-950">
              <button
                type="button"
                onClick={() => switchMode('pomodoro')}
                className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                  mode === 'pomodoro'
                    ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-100'
                    : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
                }`}
              >
                뽀모도로 (집중/휴식)
              </button>
              <button
                type="button"
                onClick={() => switchMode('timer')}
                className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                  mode === 'timer'
                    ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-100'
                    : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
                }`}
              >
                자유 타이머
              </button>
            </div>

            {/* Linked Todo Selector / Active Banner */}
            <div className="mb-5 rounded-2xl border border-zinc-200/80 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-950/50">
              <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                <span>집중할 할일 연결</span>
                {linkedTodo && (
                  <button
                    type="button"
                    onClick={() => toggleTodo(linkedTodo.id)}
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold transition ${
                      linkedTodo.completed
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-zinc-200/70 text-zinc-700 hover:bg-emerald-100 hover:text-emerald-700 dark:bg-zinc-800 dark:text-zinc-300'
                    }`}
                  >
                    <Check className="h-3 w-3" />
                    {linkedTodo.completed ? '완료됨' : '완료 체크'}
                  </button>
                )}
              </div>

              <select
                value={linkedTodoId ?? ''}
                onChange={(e) => setLinkedTodoId(e.target.value || null)}
                className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-900 outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              >
                <option value="">할일 연결 없이 집중하기</option>
                {linkedTodo && linkedTodo.completed && (
                  <option value={linkedTodo.id}>
                    [완료] {linkedTodo.title}
                  </option>
                )}
                {openTodos.map((t) => (
                  <option key={t.id} value={t.id}>
                    [{QUADRANT_META[t.quadrant].code}] {t.title}
                  </option>
                ))}
              </select>
            </div>

            {/* Circular Timer Ring */}
            <div className="mb-5 flex flex-col items-center">
              <div className="relative flex h-48 w-48 items-center justify-center">
                <svg className="h-full w-full -rotate-90" viewBox="0 0 196 196">
                  <circle
                    cx="98"
                    cy="98"
                    r={radius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="8"
                    className="text-zinc-100 dark:text-zinc-800"
                  />
                  <circle
                    cx="98"
                    cy="98"
                    r={radius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={dashOffset}
                    className={`transition-[stroke-dashoffset] duration-300 ${
                      isBreakPhase
                        ? 'text-emerald-500'
                        : 'text-indigo-600 dark:text-indigo-400'
                    }`}
                  />
                </svg>

                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span
                    className={`mb-1 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      isBreakPhase
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                    }`}
                  >
                    {isBreakPhase && <Coffee className="h-3 w-3" />}
                    {mode === 'pomodoro'
                      ? isBreakPhase
                        ? '휴식 시간'
                        : '집중 시간'
                      : '타이머'}
                  </span>
                  <span className="font-mono text-4xl font-bold tracking-tight tabular-nums">
                    {formatTimerClock(remainingSeconds)}
                  </span>
                </div>
              </div>

              {/* Main Controls */}
              <div className="mt-4 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={reset}
                  aria-label="초기화"
                  title="타이머 초기화"
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-zinc-200 text-zinc-600 transition hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={isRunning ? pause : start}
                  className={`inline-flex h-11 min-w-[132px] items-center justify-center gap-2 rounded-full px-6 text-xs font-bold text-white shadow-sm transition active:scale-95 ${
                    isBreakPhase
                      ? 'bg-emerald-600 hover:bg-emerald-500'
                      : 'bg-zinc-900 hover:bg-zinc-800 dark:bg-indigo-600 dark:hover:bg-indigo-500'
                  }`}
                >
                  {isRunning ? (
                    <>
                      <Pause className="h-4 w-4" />
                      일시정지
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4" />
                      시작하기
                    </>
                  )}
                </button>

                {mode === 'pomodoro' && (
                  <button
                    type="button"
                    onClick={skipPhase}
                    aria-label="다음 단계로"
                    title={phase === 'focus' ? '휴식 시간으로 전환' : '집중 시간으로 전환'}
                    className="flex h-10 w-10 items-center justify-center rounded-full border border-zinc-200 text-zinc-600 transition hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  >
                    <SkipForward className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Presets & Custom Time Setting */}
            {mode === 'pomodoro' ? (
              <div className="space-y-3 rounded-2xl border border-zinc-200/80 p-3.5 dark:border-zinc-800">
                <div className="grid grid-cols-3 gap-1.5">
                  {POMODORO_PRESETS.map((p) => {
                    const active = focusMinutes === p.focus && breakMinutes === p.breakMin;
                    return (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => applyPomodoroPreset(p.focus, p.breakMin)}
                        className={`rounded-xl border px-2 py-2 text-[11px] font-semibold transition ${
                          active
                            ? 'border-indigo-500 bg-indigo-50/70 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-950/40 dark:text-indigo-300'
                            : 'border-zinc-200 text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800/50'
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <label className="mb-1 block text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
                      집중 (분)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={180}
                      value={customFocusInput}
                      onChange={(e) => setCustomFocusInput(e.target.value)}
                      className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-900 outline-none focus:border-indigo-500 focus:bg-white dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:bg-zinc-900"
                    />
                  </div>
                  <div className="flex-1">
                    <label className="mb-1 block text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
                      휴식 (분)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={customBreakInput}
                      onChange={(e) => setCustomBreakInput(e.target.value)}
                      className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-900 outline-none focus:border-indigo-500 focus:bg-white dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:bg-zinc-900"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleApplyCustomPomodoro}
                    className="rounded-xl bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900"
                  >
                    적용
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3 rounded-2xl border border-zinc-200/80 p-3.5 dark:border-zinc-800">
                <div className="grid grid-cols-6 gap-1.5">
                  {TIMER_PRESETS.map((mins) => {
                    const active = customTimerMinutes === mins;
                    return (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => setCustomMinutes(mins)}
                        className={`rounded-xl border py-1.5 text-[11px] font-semibold transition ${
                          active
                            ? 'border-indigo-500 bg-indigo-50/70 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-950/40 dark:text-indigo-300'
                            : 'border-zinc-200 text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800/50'
                        }`}
                      >
                        {mins}분
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <label className="mb-1 block text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
                      직접 입력 (분)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={180}
                      value={customTimerInput}
                      onChange={(e) => setCustomTimerInput(e.target.value)}
                      className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-900 outline-none focus:border-indigo-500 focus:bg-white dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:bg-zinc-900"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleApplyCustomTimer}
                    className="rounded-xl bg-zinc-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900"
                  >
                    적용
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Floating Mini-Player Pill when minimized */}
      {showFloatingBar && (
        <div className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] left-4 z-40 flex max-w-[calc(100vw-2rem)] items-center gap-2 rounded-full border border-zinc-200/90 bg-white/95 py-1.5 pr-2 pl-3 shadow-lg backdrop-blur md:bottom-6 md:left-64 dark:border-zinc-700 dark:bg-zinc-900/95">
          <button
            type="button"
            onClick={openTimerModal}
            className="flex min-w-0 items-center gap-2 text-left"
          >
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                isRunning
                  ? isBreakPhase
                    ? 'animate-pulse bg-emerald-500'
                    : 'animate-pulse bg-indigo-500'
                  : 'bg-zinc-400'
              }`}
            />
            <span className="font-mono text-xs font-bold tabular-nums">
              {formatTimerClock(remainingSeconds)}
            </span>
            {linkedTodo && (
              <span className="max-w-[140px] truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                {linkedTodo.title}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={isRunning ? pause : start}
            aria-label={isRunning ? '일시정지' : '계속하기'}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-indigo-600 dark:hover:bg-indigo-500"
          >
            {isRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={openTimerModal}
            aria-label="타이머 크게 보기"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </>
  );
}
