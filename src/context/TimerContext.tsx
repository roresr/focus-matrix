import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useApp } from './AppContext';

export type TimerMode = 'pomodoro' | 'timer';
export type PomodoroPhase = 'focus' | 'break';

export interface PendingFocusCompletion {
  sessionId: string;
  mode: TimerMode;
  elapsedSeconds: number;
  linkedTodoId: string | null;
  expiredAtMs: number;
}

interface PersistedTimerState {
  sessionId: string | null;
  mode: TimerMode;
  phase: PomodoroPhase;
  focusMinutes: number;
  breakMinutes: number;
  customTimerMinutes: number;
  segmentTotalSeconds: number;
  remainingSeconds: number;
  accumulatedElapsedSeconds: number;
  segmentStartedAtMs: number | null;
  endsAtMs: number | null;
  isRunning: boolean;
  soundEnabled: boolean;
  linkedTodoId: string | null;
  pendingCompletion: PendingFocusCompletion | null;
}

interface TimerContextValue {
  mode: TimerMode;
  phase: PomodoroPhase;
  focusMinutes: number;
  breakMinutes: number;
  customTimerMinutes: number;
  remainingSeconds: number;
  totalSeconds: number;
  isRunning: boolean;
  hasActiveSession: boolean;
  elapsedFocusSeconds: number;
  soundEnabled: boolean;
  linkedTodoId: string | null;
  pendingSwitchTodoId: string | null;
  modalOpen: boolean;
  pendingCompletion: PendingFocusCompletion | null;
  notificationPermission: NotificationPermission | 'unsupported';
  openTimerModal: () => void;
  openTimerForTodo: (todoId?: string) => void;
  closeTimerModal: () => void;
  confirmSwitchTodoSession: () => void;
  dismissSwitchTodoPrompt: () => void;
  start: () => void;
  pause: () => void;
  reset: () => void;
  finishFocusEarly: () => void;
  resolveCompletion: (outcome: 'completed' | 'incomplete') => void;
  extendFocus: (extraMinutes?: number) => void;
  discardCompletion: () => void;
  switchMode: (nextMode: TimerMode) => void;
  applyPomodoroPreset: (focusMin: number, breakMin: number) => void;
  setCustomMinutes: (minutes: number) => void;
  setLinkedTodoId: (todoId: string | null) => void;
  toggleSound: () => void;
  requestNotificationPermission: () => Promise<void>;
  skipPhase: () => void;
}

const TimerContext = createContext<TimerContextValue | null>(null);

export const ACTIVE_TIMER_STORAGE_KEY = 'focus-matrix-active-timer-v1';
const BASE_TITLE = '포커스 매트릭스';

function makeSessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `focus-${crypto.randomUUID().slice(0, 12)}`;
  }
  return `focus-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function getDefaultTimerState(): PersistedTimerState {
  return {
    sessionId: null,
    mode: 'pomodoro',
    phase: 'focus',
    focusMinutes: 25,
    breakMinutes: 5,
    customTimerMinutes: 15,
    segmentTotalSeconds: 25 * 60,
    remainingSeconds: 25 * 60,
    accumulatedElapsedSeconds: 0,
    segmentStartedAtMs: null,
    endsAtMs: null,
    isRunning: false,
    soundEnabled: true,
    linkedTodoId: null,
    pendingCompletion: null,
  };
}

function getPlannedSeconds(
  mode: TimerMode,
  phase: PomodoroPhase,
  focusMinutes: number,
  breakMinutes: number,
  customTimerMinutes: number,
): number {
  if (mode === 'pomodoro') {
    return (phase === 'focus' ? focusMinutes : breakMinutes) * 60;
  }
  return customTimerMinutes * 60;
}

function loadTimerState(): PersistedTimerState {
  const fallback = getDefaultTimerState();
  try {
    const raw = localStorage.getItem(ACTIVE_TIMER_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedTimerState>;
    if (!parsed || typeof parsed !== 'object') return fallback;

    const mode: TimerMode = parsed.mode === 'timer' ? 'timer' : 'pomodoro';
    const phase: PomodoroPhase = parsed.phase === 'break' ? 'break' : 'focus';
    const focusMinutes =
      typeof parsed.focusMinutes === 'number' && parsed.focusMinutes >= 1
        ? Math.min(180, Math.round(parsed.focusMinutes))
        : 25;
    const breakMinutes =
      typeof parsed.breakMinutes === 'number' && parsed.breakMinutes >= 1
        ? Math.min(60, Math.round(parsed.breakMinutes))
        : 5;
    const customTimerMinutes =
      typeof parsed.customTimerMinutes === 'number' && parsed.customTimerMinutes >= 1
        ? Math.min(180, Math.round(parsed.customTimerMinutes))
        : 15;
    const planned = getPlannedSeconds(mode, phase, focusMinutes, breakMinutes, customTimerMinutes);

    const segmentTotalSeconds =
      typeof parsed.segmentTotalSeconds === 'number' && parsed.segmentTotalSeconds > 0
        ? Math.round(parsed.segmentTotalSeconds)
        : planned;
    const endsAtMs =
      typeof parsed.endsAtMs === 'number' && Number.isFinite(parsed.endsAtMs)
        ? parsed.endsAtMs
        : null;
    const isRunning = Boolean(parsed.isRunning && endsAtMs !== null);
    const remainingSeconds = isRunning && endsAtMs !== null
      ? Math.max(0, Math.ceil((endsAtMs - Date.now()) / 1000))
      : typeof parsed.remainingSeconds === 'number' && parsed.remainingSeconds >= 0
        ? Math.round(parsed.remainingSeconds)
        : segmentTotalSeconds;

    let pendingCompletion: PendingFocusCompletion | null = null;
    if (
      parsed.pendingCompletion &&
      typeof parsed.pendingCompletion === 'object' &&
      typeof parsed.pendingCompletion.sessionId === 'string'
    ) {
      pendingCompletion = {
        sessionId: parsed.pendingCompletion.sessionId,
        mode: parsed.pendingCompletion.mode === 'timer' ? 'timer' : 'pomodoro',
        elapsedSeconds: Math.max(0, Math.floor(Number(parsed.pendingCompletion.elapsedSeconds) || 0)),
        linkedTodoId:
          typeof parsed.pendingCompletion.linkedTodoId === 'string'
            ? parsed.pendingCompletion.linkedTodoId
            : null,
        expiredAtMs: Number(parsed.pendingCompletion.expiredAtMs) || Date.now(),
      };
    }

    return {
      sessionId: typeof parsed.sessionId === 'string' ? parsed.sessionId : null,
      mode,
      phase,
      focusMinutes,
      breakMinutes,
      customTimerMinutes,
      segmentTotalSeconds,
      remainingSeconds,
      accumulatedElapsedSeconds: Math.max(
        0,
        Math.floor(Number(parsed.accumulatedElapsedSeconds) || 0),
      ),
      segmentStartedAtMs:
        typeof parsed.segmentStartedAtMs === 'number' && Number.isFinite(parsed.segmentStartedAtMs)
          ? parsed.segmentStartedAtMs
          : null,
      endsAtMs: isRunning ? endsAtMs : null,
      isRunning,
      soundEnabled: parsed.soundEnabled !== false,
      linkedTodoId: typeof parsed.linkedTodoId === 'string' ? parsed.linkedTodoId : null,
      pendingCompletion,
    };
  } catch {
    return fallback;
  }
}

function saveTimerState(state: PersistedTimerState): void {
  try {
    localStorage.setItem(ACTIVE_TIMER_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors safely
  }
}

function playCompletionChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [587.33, 880]; // D5 -> A5 gentle chime
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.16);

      gain.gain.setValueAtTime(0.0001, now + idx * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.16 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.16 + 0.65);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.16);
      osc.stop(now + idx * 0.16 + 0.7);
    });

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1500);
  } catch {
    // Ignore audio context restrictions
  }
}

function maybeSendCompletionNotification(title: string, body: string): void {
  try {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;
    new Notification(title, { body });
  } catch {
    // Lock-screen / browser notification is best-effort only
  }
}

export function formatTimerClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatDurationKorean(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (mins === 0) return `${secs}초`;
  if (secs === 0) return `${mins}분`;
  return `${mins}분 ${secs}초`;
}

export function TimerProvider({ children }: { children: React.ReactNode }) {
  const { data, logFocusSession, showToast } = useApp();

  const [state, setState] = useState<PersistedTimerState>(() => loadTimerState());
  const [modalOpen, setModalOpen] = useState<boolean>(() => {
    const initial = loadTimerState();
    if (initial.pendingCompletion) return true;
    if (initial.isRunning && initial.endsAtMs !== null && initial.endsAtMs <= Date.now()) {
      return true;
    }
    return false;
  });
  const [pendingSwitchTodoId, setPendingSwitchTodoId] = useState<string | null>(null);
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported',
  );

  const stateRef = useRef<PersistedTimerState>(state);
  stateRef.current = state;
  const expiredSessionIdsRef = useRef<Set<string>>(
    new Set(state.pendingCompletion ? [state.pendingCompletion.sessionId] : []),
  );
  const todosRef = useRef(data.todos);
  todosRef.current = data.todos;

  // Persist single global timer session to localStorage
  useEffect(() => {
    saveTimerState(state);
  }, [state]);

  // Update browser tab title while running or waiting for completion decision
  useEffect(() => {
    if (state.pendingCompletion) {
      document.title = `종료 확인 · ${BASE_TITLE}`;
    } else if (state.isRunning) {
      document.title = `${formatTimerClock(state.remainingSeconds)} · ${BASE_TITLE}`;
    } else {
      document.title = BASE_TITLE;
    }
    return () => {
      document.title = BASE_TITLE;
    };
  }, [state.isRunning, state.remainingSeconds, state.pendingCompletion]);

  const syncFromClock = useCallback(() => {
    const cur = stateRef.current;
    if (!cur.isRunning || cur.endsAtMs === null) return;

    const now = Date.now();
    const diffMs = cur.endsAtMs - now;

    if (diffMs > 0) {
      const nextRemaining = Math.ceil(diffMs / 1000);
      if (nextRemaining !== cur.remainingSeconds) {
        setState((prev) => {
          if (!prev.isRunning || prev.endsAtMs === null) return prev;
          const live = Math.max(0, Math.ceil((prev.endsAtMs - Date.now()) / 1000));
          return live === prev.remainingSeconds ? prev : { ...prev, remainingSeconds: live };
        });
      }
      return;
    }

    // Timer expired: handle once cleanly
    const isBreak = cur.mode === 'pomodoro' && cur.phase === 'break';
    if (isBreak) {
      if (cur.soundEnabled) playCompletionChime();
      maybeSendCompletionNotification('휴식 종료', '다시 집중해 볼까요?');
      showToast('휴식 시간이 끝났어요. 다시 집중해 볼까요?');
      const focusSec = cur.focusMinutes * 60;
      setState((prev) => ({
        ...prev,
        sessionId: null,
        phase: 'focus',
        segmentTotalSeconds: focusSec,
        remainingSeconds: focusSec,
        accumulatedElapsedSeconds: 0,
        segmentStartedAtMs: null,
        endsAtMs: null,
        isRunning: false,
      }));
      return;
    }

    const sessionId = cur.sessionId ?? makeSessionId();
    if (expiredSessionIdsRef.current.has(sessionId) || cur.pendingCompletion?.sessionId === sessionId) {
      return;
    }
    expiredSessionIdsRef.current.add(sessionId);

    const segmentPlannedSec =
      cur.segmentStartedAtMs !== null
        ? Math.max(0, Math.round((cur.endsAtMs - cur.segmentStartedAtMs) / 1000))
        : cur.segmentTotalSeconds;
    const totalElapsed = cur.accumulatedElapsedSeconds + segmentPlannedSec;
    const linkedTitle = cur.linkedTodoId
      ? todosRef.current.find((t) => t.id === cur.linkedTodoId)?.title
      : undefined;

    if (cur.soundEnabled) {
      playCompletionChime();
    }
    maybeSendCompletionNotification(
      '포커스 타이머 종료',
      linkedTitle
        ? `'${linkedTitle}' 집중이 끝났어요. 앱에서 결과를 선택해 주세요.`
        : '집중 시간이 끝났어요. 앱에서 결과를 선택해 주세요.',
    );

    const expiredAtMs = cur.endsAtMs;
    setState((prev) => ({
      ...prev,
      sessionId,
      isRunning: false,
      endsAtMs: null,
      segmentStartedAtMs: null,
      remainingSeconds: 0,
      accumulatedElapsedSeconds: totalElapsed,
      pendingCompletion: {
        sessionId,
        mode: prev.mode,
        elapsedSeconds: totalElapsed,
        linkedTodoId: prev.linkedTodoId,
        expiredAtMs,
      },
    }));
    setModalOpen(true);
  }, [showToast]);

  // Run wall-clock tick while running + immediate sync on mount, visibilitychange, focus, pageshow
  useEffect(() => {
    syncFromClock();
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        syncFromClock();
      }
    };
    const onFocusOrShow = () => syncFromClock();

    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onFocusOrShow);
    window.addEventListener('pageshow', onFocusOrShow);

    let intervalId: number | null = null;
    if (state.isRunning) {
      intervalId = window.setInterval(syncFromClock, 250);
    }

    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onFocusOrShow);
      window.removeEventListener('pageshow', onFocusOrShow);
      if (intervalId !== null) window.clearInterval(intervalId);
    };
  }, [state.isRunning, syncFromClock]);

  const openTimerModal = useCallback(() => {
    syncFromClock();
    setModalOpen(true);
  }, [syncFromClock]);

  const openTimerForTodo = useCallback(
    (todoId?: string) => {
      syncFromClock();
      const cur = stateRef.current;
      if (!todoId) {
        setModalOpen(true);
        return;
      }

      // If a pending completion is awaiting user decision, open sheet first without dropping it
      if (cur.pendingCompletion) {
        setModalOpen(true);
        return;
      }

      const activeFocus =
        (cur.isRunning || cur.accumulatedElapsedSeconds > 0) &&
        !(cur.mode === 'pomodoro' && cur.phase === 'break');

      if (activeFocus && cur.linkedTodoId && cur.linkedTodoId !== todoId) {
        // Single global session protection: ask before replacing another active session
        setPendingSwitchTodoId(todoId);
        setModalOpen(true);
        return;
      }

      setPendingSwitchTodoId(null);
      setState((prev) => ({ ...prev, linkedTodoId: todoId }));
      setModalOpen(true);
    },
    [syncFromClock],
  );

  const confirmSwitchTodoSession = useCallback(() => {
    if (!pendingSwitchTodoId) return;
    const targetId = pendingSwitchTodoId;
    setPendingSwitchTodoId(null);
    setState((prev) => {
      const planned = getPlannedSeconds(
        prev.mode,
        'focus',
        prev.focusMinutes,
        prev.breakMinutes,
        prev.customTimerMinutes,
      );
      return {
        ...prev,
        sessionId: null,
        phase: 'focus',
        segmentTotalSeconds: planned,
        remainingSeconds: planned,
        accumulatedElapsedSeconds: 0,
        segmentStartedAtMs: null,
        endsAtMs: null,
        isRunning: false,
        linkedTodoId: targetId,
        pendingCompletion: null,
      };
    });
  }, [pendingSwitchTodoId]);

  const dismissSwitchTodoPrompt = useCallback(() => {
    setPendingSwitchTodoId(null);
  }, []);

  const closeTimerModal = useCallback(() => {
    setPendingSwitchTodoId(null);
    setModalOpen(false);
  }, []);

  const start = useCallback(() => {
    setPendingSwitchTodoId(null);
    setState((prev) => {
      if (prev.pendingCompletion) return prev;
      const now = Date.now();
      const planned = getPlannedSeconds(
        prev.mode,
        prev.phase,
        prev.focusMinutes,
        prev.breakMinutes,
        prev.customTimerMinutes,
      );
      const baseSec = prev.remainingSeconds > 0 ? prev.remainingSeconds : planned;
      const isBreak = prev.mode === 'pomodoro' && prev.phase === 'break';
      const nextSessionId = isBreak ? null : prev.sessionId ?? makeSessionId();
      if (nextSessionId) {
        expiredSessionIdsRef.current.delete(nextSessionId);
      }
      return {
        ...prev,
        sessionId: nextSessionId,
        segmentTotalSeconds: prev.remainingSeconds > 0 ? prev.segmentTotalSeconds : planned,
        remainingSeconds: baseSec,
        segmentStartedAtMs: now,
        endsAtMs: now + baseSec * 1000,
        isRunning: true,
      };
    });
  }, []);

  const pause = useCallback(() => {
    setState((prev) => {
      if (!prev.isRunning || prev.endsAtMs === null) return prev;
      const now = Date.now();
      const left = Math.max(0, Math.ceil((prev.endsAtMs - now) / 1000));
      const isBreak = prev.mode === 'pomodoro' && prev.phase === 'break';
      const segElapsed =
        !isBreak && prev.segmentStartedAtMs !== null
          ? Math.max(0, Math.floor((now - prev.segmentStartedAtMs) / 1000))
          : 0;
      return {
        ...prev,
        remainingSeconds: left,
        accumulatedElapsedSeconds: prev.accumulatedElapsedSeconds + segElapsed,
        segmentStartedAtMs: null,
        endsAtMs: null,
        isRunning: false,
      };
    });
  }, []);

  const reset = useCallback(() => {
    setPendingSwitchTodoId(null);
    setState((prev) => {
      const planned = getPlannedSeconds(
        prev.mode,
        prev.phase,
        prev.focusMinutes,
        prev.breakMinutes,
        prev.customTimerMinutes,
      );
      return {
        ...prev,
        sessionId: null,
        segmentTotalSeconds: planned,
        remainingSeconds: planned,
        accumulatedElapsedSeconds: 0,
        segmentStartedAtMs: null,
        endsAtMs: null,
        isRunning: false,
        pendingCompletion: null,
      };
    });
  }, []);

  const finishFocusEarly = useCallback(() => {
    setState((prev) => {
      if (prev.pendingCompletion) return prev;
      if (prev.mode === 'pomodoro' && prev.phase === 'break') return prev;

      const now = Date.now();
      const segElapsed =
        prev.isRunning && prev.segmentStartedAtMs !== null
          ? Math.max(0, Math.floor((now - prev.segmentStartedAtMs) / 1000))
          : 0;
      const totalElapsed = prev.accumulatedElapsedSeconds + segElapsed;
      const sessionId = prev.sessionId ?? makeSessionId();
      expiredSessionIdsRef.current.add(sessionId);

      return {
        ...prev,
        sessionId,
        isRunning: false,
        endsAtMs: null,
        segmentStartedAtMs: null,
        accumulatedElapsedSeconds: totalElapsed,
        pendingCompletion: {
          sessionId,
          mode: prev.mode,
          elapsedSeconds: totalElapsed,
          linkedTodoId: prev.linkedTodoId,
          expiredAtMs: now,
        },
      };
    });
    setModalOpen(true);
  }, []);

  const resolveCompletion = useCallback(
    (outcome: 'completed' | 'incomplete') => {
      const pending = stateRef.current.pendingCompletion;
      if (!pending) return;

      const res = logFocusSession({
        sessionId: pending.sessionId,
        elapsedSeconds: pending.elapsedSeconds,
        todoId: pending.linkedTodoId ?? undefined,
        outcome,
      });

      if (res.reason === 'duplicate') {
        showToast('이미 저장된 집중 기록입니다.');
      } else if (res.reason === 'too_short') {
        if (res.completedTodo) {
          showToast('할일을 완료했어요. (1분 미만 세션은 기록 제외)');
        } else {
          showToast('1분 미만 집중은 기록에서 제외했어요.');
        }
      } else if (outcome === 'completed') {
        showToast(
          res.completedTodo
            ? `할일 완료! 집중 ${res.minutes}분이 기록되었어요.`
            : `집중 완료! ${res.minutes}분이 기록되었어요.`,
        );
      } else {
        showToast(`미완료 상태로 집중 ${res.minutes}분을 기록했어요.`);
      }

      setState((prev) => {
        const nextPhase: PomodoroPhase =
          prev.mode === 'pomodoro' && outcome === 'completed' ? 'break' : 'focus';
        const nextPlanned = getPlannedSeconds(
          prev.mode,
          nextPhase,
          prev.focusMinutes,
          prev.breakMinutes,
          prev.customTimerMinutes,
        );
        return {
          ...prev,
          sessionId: null,
          phase: nextPhase,
          segmentTotalSeconds: nextPlanned,
          remainingSeconds: nextPlanned,
          accumulatedElapsedSeconds: 0,
          segmentStartedAtMs: null,
          endsAtMs: null,
          isRunning: false,
          pendingCompletion: null,
        };
      });
    },
    [logFocusSession, showToast],
  );

  const extendFocus = useCallback(
    (extraMinutes = 10) => {
      const pending = stateRef.current.pendingCompletion;
      if (!pending) return;
      const extraSec = Math.max(1, Math.round(extraMinutes)) * 60;
      const now = Date.now();
      expiredSessionIdsRef.current.delete(pending.sessionId);

      setState((prev) => ({
        ...prev,
        sessionId: pending.sessionId,
        phase: 'focus',
        segmentTotalSeconds: extraSec,
        remainingSeconds: extraSec,
        accumulatedElapsedSeconds: pending.elapsedSeconds,
        segmentStartedAtMs: now,
        endsAtMs: now + extraSec * 1000,
        isRunning: true,
        pendingCompletion: null,
      }));
      showToast(`${extraMinutes}분 더 집중을 이어갑니다.`);
    },
    [showToast],
  );

  const discardCompletion = useCallback(() => {
    setState((prev) => {
      const planned = getPlannedSeconds(
        prev.mode,
        'focus',
        prev.focusMinutes,
        prev.breakMinutes,
        prev.customTimerMinutes,
      );
      return {
        ...prev,
        sessionId: null,
        phase: 'focus',
        segmentTotalSeconds: planned,
        remainingSeconds: planned,
        accumulatedElapsedSeconds: 0,
        segmentStartedAtMs: null,
        endsAtMs: null,
        isRunning: false,
        pendingCompletion: null,
      };
    });
    showToast('이번 집중 기록을 버렸어요.');
  }, [showToast]);

  const switchMode = useCallback((nextMode: TimerMode) => {
    setState((prev) => {
      if (prev.pendingCompletion) return prev;
      const planned = getPlannedSeconds(
        nextMode,
        'focus',
        prev.focusMinutes,
        prev.breakMinutes,
        prev.customTimerMinutes,
      );
      return {
        ...prev,
        sessionId: null,
        mode: nextMode,
        phase: 'focus',
        segmentTotalSeconds: planned,
        remainingSeconds: planned,
        accumulatedElapsedSeconds: 0,
        segmentStartedAtMs: null,
        endsAtMs: null,
        isRunning: false,
      };
    });
  }, []);

  const applyPomodoroPreset = useCallback((focusMin: number, breakMin: number) => {
    const safeFocus = Math.min(180, Math.max(1, Math.round(focusMin)));
    const safeBreak = Math.min(60, Math.max(1, Math.round(breakMin)));
    setState((prev) => {
      if (prev.pendingCompletion) return prev;
      return {
        ...prev,
        sessionId: null,
        mode: 'pomodoro',
        phase: 'focus',
        focusMinutes: safeFocus,
        breakMinutes: safeBreak,
        segmentTotalSeconds: safeFocus * 60,
        remainingSeconds: safeFocus * 60,
        accumulatedElapsedSeconds: 0,
        segmentStartedAtMs: null,
        endsAtMs: null,
        isRunning: false,
      };
    });
  }, []);

  const setCustomMinutes = useCallback((minutes: number) => {
    const safeMin = Math.min(180, Math.max(1, Math.round(minutes)));
    setState((prev) => {
      if (prev.pendingCompletion) return prev;
      return {
        ...prev,
        sessionId: null,
        mode: 'timer',
        phase: 'focus',
        customTimerMinutes: safeMin,
        segmentTotalSeconds: safeMin * 60,
        remainingSeconds: safeMin * 60,
        accumulatedElapsedSeconds: 0,
        segmentStartedAtMs: null,
        endsAtMs: null,
        isRunning: false,
      };
    });
  }, []);

  const setLinkedTodoId = useCallback((todoId: string | null) => {
    setState((prev) => ({ ...prev, linkedTodoId: todoId }));
  }, []);

  const toggleSound = useCallback(() => {
    setState((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }));
  }, []);

  const requestNotificationPermission = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const result = await Notification.requestPermission();
      setNotificationPermission(result);
      if (result === 'granted') {
        showToast('타이머 종료 브라우저 알림이 켜졌어요.');
      }
    } catch {
      // Ignore permission rejection
    }
  }, [showToast]);

  const skipPhase = useCallback(() => {
    setState((prev) => {
      if (prev.mode !== 'pomodoro' || prev.pendingCompletion) return prev;
      const nextPhase: PomodoroPhase = prev.phase === 'focus' ? 'break' : 'focus';
      const planned = getPlannedSeconds(
        'pomodoro',
        nextPhase,
        prev.focusMinutes,
        prev.breakMinutes,
        prev.customTimerMinutes,
      );
      return {
        ...prev,
        sessionId: null,
        phase: nextPhase,
        segmentTotalSeconds: planned,
        remainingSeconds: planned,
        accumulatedElapsedSeconds: 0,
        segmentStartedAtMs: null,
        endsAtMs: null,
        isRunning: false,
      };
    });
  }, []);

  const liveSegmentElapsed =
    state.isRunning &&
    state.segmentStartedAtMs !== null &&
    !(state.mode === 'pomodoro' && state.phase === 'break')
      ? Math.max(0, Math.floor((Date.now() - state.segmentStartedAtMs) / 1000))
      : 0;
  const elapsedFocusSeconds = state.accumulatedElapsedSeconds + liveSegmentElapsed;
  const hasActiveSession =
    Boolean(state.sessionId) ||
    state.isRunning ||
    state.accumulatedElapsedSeconds > 0 ||
    state.remainingSeconds < state.segmentTotalSeconds;

  return (
    <TimerContext.Provider
      value={{
        mode: state.mode,
        phase: state.phase,
        focusMinutes: state.focusMinutes,
        breakMinutes: state.breakMinutes,
        customTimerMinutes: state.customTimerMinutes,
        remainingSeconds: state.remainingSeconds,
        totalSeconds: state.segmentTotalSeconds,
        isRunning: state.isRunning,
        hasActiveSession,
        elapsedFocusSeconds,
        soundEnabled: state.soundEnabled,
        linkedTodoId: state.linkedTodoId,
        pendingSwitchTodoId,
        modalOpen,
        pendingCompletion: state.pendingCompletion,
        notificationPermission,
        openTimerModal,
        openTimerForTodo,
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
      }}
    >
      {children}
    </TimerContext.Provider>
  );
}

export function useTimer(): TimerContextValue {
  const ctx = useContext(TimerContext);
  if (!ctx) {
    throw new Error('useTimer must be used inside TimerProvider');
  }
  return ctx;
}
