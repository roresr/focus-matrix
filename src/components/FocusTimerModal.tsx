import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  Check,
  CheckCircle2,
  Coffee,
  Flag,
  Maximize2,
  Pause,
  Play,
  PlusCircle,
  RotateCcw,
  SkipForward,
  Timer,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatDurationKorean, formatTimerClock, useTimer } from '../context/TimerContext';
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
    hasActiveSession,
    elapsedFocusSeconds,
    soundEnabled,
    linkedTodoId,
    pendingSwitchTodoId,
    modalOpen,
    pendingCompletion,
    notificationPermission,
    openTimerModal,
    closeTimerModal,
    confirmSwitchTodoSession,
    dismissSwitchTodoPrompt,
    start,
    pause,
    reset,
    finishFocusEarly,
    resolveCompletion,
    extendFocus,
    discardCompletion,
    switchMode,
    applyPomodoroPreset,
    setCustomMinutes,
    setLinkedTodoId,
    toggleSound,
    requestNotificationPermission,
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
  const switchCandidateTodo = useMemo(
    () =>
      pendingSwitchTodoId ? data.todos.find((t) => t.id === pendingSwitchTodoId) ?? null : null,
    [data.todos, pendingSwitchTodoId],
  );
  const pendingTodo = useMemo(
    () =>
      pendingCompletion?.linkedTodoId
        ? data.todos.find((t) => t.id === pendingCompletion.linkedTodoId) ?? null
        : null,
    [data.todos, pendingCompletion],
  );

  const todayKey = getTodayKey();
  const todayFocusMinutes = data.focusMinutesByDate?.[todayKey] ?? 0;
  const todaySessionCount = useMemo(
    () => (data.focusSessions ?? []).filter((s) => s.dateKey === todayKey).length,
    [data.focusSessions, todayKey],
  );

  const progress =
    totalSeconds > 0 ? Math.min(1, Math.max(0, (totalSeconds - remainingSeconds) / totalSeconds)) : 0;
  const radius = 84;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  const isBreakPhase = mode === 'pomodoro' && phase === 'break';
  const showFloatingBar = !modalOpen && (Boolean(pendingCompletion) || hasActiveSession);
  const canFinishEarly = !isBreakPhase && !pendingCompletion && (isRunning || elapsedFocusSeconds > 0);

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
      {/* Full Focus Timer Sheet (bottom-sheet on mobile for one-handed reach) */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          onClick={closeTimerModal}
        >
          <div
            className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-zinc-200 bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl sm:pb-5 dark:border-zinc-800 dark:bg-zinc-900"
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
                    오늘{' '}
                    <strong className="text-zinc-800 dark:text-zinc-200">{todayFocusMinutes}분</strong>
                    {todaySessionCount > 0 ? ` (${todaySessionCount}건)` : ''}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1">
                {notificationPermission !== 'unsupported' && (
                  <button
                    type="button"
                    onClick={() => void requestNotificationPermission()}
                    aria-label="종료 알림 권한"
                    title={
                      notificationPermission === 'granted'
                        ? '종료 브라우저 알림 허용됨 (권한 허용 시에만 발송)'
                        : '종료 브라우저 알림 켜기 (선택)'
                    }
                    className={`rounded-lg p-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800 ${
                      notificationPermission === 'granted'
                        ? 'text-indigo-600 dark:text-indigo-400'
                        : 'text-zinc-400'
                    }`}
                  >
                    {notificationPermission === 'granted' ? (
                      <Bell className="h-4 w-4" />
                    ) : (
                      <BellOff className="h-4 w-4" />
                    )}
                  </button>
                )}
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

            {/* Single Global Session Switch Notice */}
            {pendingSwitchTodoId && switchCandidateTodo && !pendingCompletion && (
              <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50/80 p-3 text-xs dark:border-amber-900/60 dark:bg-amber-950/30">
                <p className="font-semibold text-amber-900 dark:text-amber-200">
                  이미 진행 중인 집중 세션이 있어요
                </p>
                <p className="mt-0.5 text-[11px] text-amber-800/90 dark:text-amber-300/90">
                  전역 세션은 1개만 실행됩니다. &ldquo;{switchCandidateTodo.title}&rdquo;(으)로
                  전환할까요?
                </p>
                <div className="mt-2.5 flex gap-2">
                  <button
                    type="button"
                    onClick={confirmSwitchTodoSession}
                    className="flex-1 rounded-xl bg-amber-600 py-1.5 text-[11px] font-semibold text-white hover:bg-amber-500"
                  >
                    이 할일로 전환
                  </button>
                  <button
                    type="button"
                    onClick={dismissSwitchTodoPrompt}
                    className="flex-1 rounded-xl border border-amber-300 bg-white py-1.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100/60 dark:border-amber-800 dark:bg-zinc-900 dark:text-amber-200"
                  >
                    현재 세션 유지
                  </button>
                </div>
              </div>
            )}

            {/* Completion Choice Sheet (Shown immediately upon expiry or return after expiry) */}
            {pendingCompletion ? (
              <div className="space-y-4">
                <div className="rounded-2xl border border-indigo-200/80 bg-indigo-50/60 p-4 text-center dark:border-indigo-900/60 dark:bg-indigo-950/30">
                  <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-900/60 dark:text-indigo-300">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    집중 세션 종료
                  </span>
                  <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums">
                    {formatDurationKorean(pendingCompletion.elapsedSeconds)}
                  </p>
                  {pendingTodo && (
                    <p className="mt-1 truncate text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      연결된 할일: {pendingTodo.title}
                    </p>
                  )}
                  {pendingCompletion.elapsedSeconds < 60 ? (
                    <p className="mt-2 rounded-lg bg-amber-100/80 px-2.5 py-1 text-[11px] font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                      1분 미만 집중은 통계 기록에서 자동 제외됩니다.
                    </p>
                  ) : (
                    <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                      기록 저장 시 {Math.floor(pendingCompletion.elapsedSeconds / 60)}분으로 1회만
                      안전하게 저장됩니다.
                    </p>
                  )}
                </div>

                {/* 4 Explicit Completion Choices */}
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => resolveCompletion('completed')}
                    className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-4 py-3 text-sm font-bold text-white shadow-xs transition active:scale-[0.98] hover:bg-indigo-500"
                  >
                    <Check className="h-4 w-4" />
                    완료했어요
                  </button>

                  <button
                    type="button"
                    onClick={() => extendFocus(10)}
                    className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-sm font-semibold text-indigo-700 transition active:scale-[0.98] hover:bg-indigo-100/80 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-300 dark:hover:bg-indigo-950/70"
                  >
                    <PlusCircle className="h-4 w-4" />
                    계속 집중 / 10분 더
                  </button>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => resolveCompletion('incomplete')}
                      className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-2xl border border-zinc-200 bg-white px-3 py-2.5 text-xs font-semibold text-zinc-800 transition active:scale-[0.98] hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800"
                    >
                      <Flag className="h-3.5 w-3.5" />
                      미완료로 기록
                    </button>

                    <button
                      type="button"
                      onClick={discardCompletion}
                      className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-2xl border border-zinc-200 bg-white px-3 py-2.5 text-xs font-medium text-rose-600 transition active:scale-[0.98] hover:bg-rose-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-rose-400 dark:hover:bg-rose-950/40"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      기록 버리기
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <>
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
                <div className="mb-4 rounded-2xl border border-zinc-200/80 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-950/50">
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
                      <option value={linkedTodo.id}>[완료] {linkedTodo.title}</option>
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
                  <div className="relative flex h-44 w-44 items-center justify-center sm:h-48 sm:w-48">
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
                      {!isBreakPhase && elapsedFocusSeconds > 0 && (
                        <span className="mt-1 text-[10px] text-zinc-400">
                          진행 {formatDurationKorean(elapsedFocusSeconds)}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Main Controls */}
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={reset}
                      aria-label="초기화"
                      title="타이머 초기화"
                      className="flex h-11 w-11 items-center justify-center rounded-full border border-zinc-200 text-zinc-600 transition hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                    >
                      <RotateCcw className="h-4 w-4" />
                    </button>

                    <button
                      type="button"
                      onClick={isRunning ? pause : start}
                      className={`inline-flex h-12 min-w-[140px] items-center justify-center gap-2 rounded-full px-6 text-sm font-bold text-white shadow-sm transition active:scale-95 ${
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
                          {elapsedFocusSeconds > 0 ? '계속하기' : '집중 시작'}
                        </>
                      )}
                    </button>

                    {canFinishEarly ? (
                      <button
                        type="button"
                        onClick={finishFocusEarly}
                        title="지금 종료하고 기록 선택"
                        className="inline-flex h-11 items-center gap-1 rounded-full border border-zinc-200 px-3.5 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                      >
                        <Flag className="h-3.5 w-3.5" />
                        종료
                      </button>
                    ) : (
                      mode === 'pomodoro' && (
                        <button
                          type="button"
                          onClick={skipPhase}
                          aria-label="다음 단계로"
                          title={phase === 'focus' ? '휴식 시간으로 전환' : '집중 시간으로 전환'}
                          className="flex h-11 w-11 items-center justify-center rounded-full border border-zinc-200 text-zinc-600 transition hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                        >
                          <SkipForward className="h-4 w-4" />
                        </button>
                      )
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

                <p className="mt-3 text-center text-[10px] text-zinc-400 dark:text-zinc-500">
                  화면 잠금이나 앱 전환 후 돌아와도 남은 시간이 정확히 복구됩니다.
                </p>
              </>
            )}
          </div>
        </div>
      )}

      {/* Floating Mini-Player Pill / Pending Completion Banner when minimized */}
      {showFloatingBar && (
        <div
          className={`fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] left-4 z-40 flex max-w-[calc(100vw-2rem)] items-center gap-2 rounded-full border py-1.5 pr-2 pl-3 shadow-lg backdrop-blur md:bottom-6 md:left-64 ${
            pendingCompletion
              ? 'border-indigo-500 bg-indigo-600 text-white dark:border-indigo-400'
              : 'border-zinc-200/90 bg-white/95 dark:border-zinc-700 dark:bg-zinc-900/95'
          }`}
        >
          {pendingCompletion ? (
            <button
              type="button"
              onClick={openTimerModal}
              className="flex min-w-0 items-center gap-2 py-0.5 pr-1 text-left text-xs font-semibold"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span className="truncate">집중 완료 · 결과 선택하기</span>
            </button>
          ) : (
            <>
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
            </>
          )}
        </div>
      )}
    </>
  );
}
