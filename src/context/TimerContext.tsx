import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useApp } from './AppContext';

export type TimerMode = 'pomodoro' | 'timer';
export type PomodoroPhase = 'focus' | 'break';

interface TimerContextValue {
  mode: TimerMode;
  phase: PomodoroPhase;
  focusMinutes: number;
  breakMinutes: number;
  customTimerMinutes: number;
  remainingSeconds: number;
  totalSeconds: number;
  isRunning: boolean;
  soundEnabled: boolean;
  linkedTodoId: string | null;
  modalOpen: boolean;
  justFinishedPhase: PomodoroPhase | null;
  openTimerModal: () => void;
  openTimerForTodo: (todoId?: string) => void;
  closeTimerModal: () => void;
  start: () => void;
  pause: () => void;
  reset: () => void;
  switchMode: (nextMode: TimerMode) => void;
  applyPomodoroPreset: (focusMin: number, breakMin: number) => void;
  setCustomMinutes: (minutes: number) => void;
  setLinkedTodoId: (todoId: string | null) => void;
  toggleSound: () => void;
  skipPhase: () => void;
}

const TimerContext = createContext<TimerContextValue | null>(null);

const BASE_TITLE = '포커스 매트릭스';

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

export function formatTimerClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function TimerProvider({ children }: { children: React.ReactNode }) {
  const { logFocusMinutes, showToast } = useApp();

  const [mode, setMode] = useState<TimerMode>('pomodoro');
  const [phase, setPhase] = useState<PomodoroPhase>('focus');
  const [focusMinutes, setFocusMinutes] = useState(25);
  const [breakMinutes, setBreakMinutes] = useState(5);
  const [customTimerMinutes, setCustomTimerMinutes] = useState(15);

  const [remainingSeconds, setRemainingSeconds] = useState(25 * 60);
  const [isRunning, setIsRunning] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [linkedTodoId, setLinkedTodoId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [justFinishedPhase, setJustFinishedPhase] = useState<PomodoroPhase | null>(null);

  const endTimeMsRef = useRef<number | null>(null);

  const totalSeconds =
    mode === 'pomodoro'
      ? (phase === 'focus' ? focusMinutes : breakMinutes) * 60
      : customTimerMinutes * 60;

  // Update browser tab title while running
  useEffect(() => {
    if (isRunning) {
      document.title = `${formatTimerClock(remainingSeconds)} · ${BASE_TITLE}`;
    } else {
      document.title = BASE_TITLE;
    }
    return () => {
      document.title = BASE_TITLE;
    };
  }, [isRunning, remainingSeconds]);

  // Accurate wall-clock interval so backgrounded tabs never drift
  useEffect(() => {
    if (!isRunning) return;

    if (endTimeMsRef.current === null) {
      endTimeMsRef.current = Date.now() + remainingSeconds * 1000;
    }

    const tick = () => {
      if (endTimeMsRef.current === null) return;
      const diffSec = Math.max(0, Math.ceil((endTimeMsRef.current - Date.now()) / 1000));
      setRemainingSeconds(diffSec);

      if (diffSec <= 0) {
        endTimeMsRef.current = null;
        setIsRunning(false);

        if (soundEnabled) {
          playCompletionChime();
        }

        if (mode === 'pomodoro') {
          if (phase === 'focus') {
            logFocusMinutes(focusMinutes);
            setJustFinishedPhase('focus');
            showToast(`집중 세션 완료! ${focusMinutes}분이 기록되었어요.`);
            setPhase('break');
            setRemainingSeconds(breakMinutes * 60);
          } else {
            setJustFinishedPhase('break');
            showToast('휴식 시간이 끝났어요. 다시 집중해 볼까요?');
            setPhase('focus');
            setRemainingSeconds(focusMinutes * 60);
          }
        } else {
          logFocusMinutes(customTimerMinutes);
          setJustFinishedPhase('focus');
          showToast(`타이머 완료! ${customTimerMinutes}분이 기록되었어요.`);
          setRemainingSeconds(customTimerMinutes * 60);
        }
      }
    };

    const intervalId = window.setInterval(tick, 250);
    return () => window.clearInterval(intervalId);
  }, [
    isRunning,
    mode,
    phase,
    focusMinutes,
    breakMinutes,
    customTimerMinutes,
    soundEnabled,
    logFocusMinutes,
    showToast,
    remainingSeconds,
  ]);

  const openTimerModal = useCallback(() => {
    setModalOpen(true);
  }, []);

  const openTimerForTodo = useCallback((todoId?: string) => {
    if (todoId) {
      setLinkedTodoId(todoId);
    }
    setModalOpen(true);
  }, []);

  const closeTimerModal = useCallback(() => {
    setModalOpen(false);
  }, []);

  const start = useCallback(() => {
    setJustFinishedPhase(null);
    const baseSec = remainingSeconds > 0 ? remainingSeconds : totalSeconds;
    endTimeMsRef.current = Date.now() + baseSec * 1000;
    setRemainingSeconds(baseSec);
    setIsRunning(true);
  }, [remainingSeconds, totalSeconds]);

  const pause = useCallback(() => {
    if (endTimeMsRef.current !== null) {
      const left = Math.max(0, Math.ceil((endTimeMsRef.current - Date.now()) / 1000));
      setRemainingSeconds(left);
      endTimeMsRef.current = null;
    }
    setIsRunning(false);
  }, []);

  const reset = useCallback(() => {
    endTimeMsRef.current = null;
    setIsRunning(false);
    setJustFinishedPhase(null);
    setRemainingSeconds(totalSeconds);
  }, [totalSeconds]);

  const switchMode = useCallback(
    (nextMode: TimerMode) => {
      endTimeMsRef.current = null;
      setIsRunning(false);
      setJustFinishedPhase(null);
      setMode(nextMode);
      if (nextMode === 'pomodoro') {
        setPhase('focus');
        setRemainingSeconds(focusMinutes * 60);
      } else {
        setRemainingSeconds(customTimerMinutes * 60);
      }
    },
    [focusMinutes, customTimerMinutes],
  );

  const applyPomodoroPreset = useCallback((focusMin: number, breakMin: number) => {
    const safeFocus = Math.min(180, Math.max(1, Math.round(focusMin)));
    const safeBreak = Math.min(60, Math.max(1, Math.round(breakMin)));
    endTimeMsRef.current = null;
    setIsRunning(false);
    setJustFinishedPhase(null);
    setMode('pomodoro');
    setPhase('focus');
    setFocusMinutes(safeFocus);
    setBreakMinutes(safeBreak);
    setRemainingSeconds(safeFocus * 60);
  }, []);

  const setCustomMinutes = useCallback((minutes: number) => {
    const safeMin = Math.min(180, Math.max(1, Math.round(minutes)));
    endTimeMsRef.current = null;
    setIsRunning(false);
    setJustFinishedPhase(null);
    setMode('timer');
    setCustomTimerMinutes(safeMin);
    setRemainingSeconds(safeMin * 60);
  }, []);

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => !prev);
  }, []);

  const skipPhase = useCallback(() => {
    if (mode !== 'pomodoro') return;
    endTimeMsRef.current = null;
    setIsRunning(false);
    setJustFinishedPhase(null);
    const nextPhase: PomodoroPhase = phase === 'focus' ? 'break' : 'focus';
    setPhase(nextPhase);
    setRemainingSeconds((nextPhase === 'focus' ? focusMinutes : breakMinutes) * 60);
  }, [mode, phase, focusMinutes, breakMinutes]);

  return (
    <TimerContext.Provider
      value={{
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
        justFinishedPhase,
        openTimerModal,
        openTimerForTodo,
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
