import React, { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { HABIT_COLORS, HabitItem, WEEKDAY_LABELS } from '../types';

interface HabitModalProps {
  open: boolean;
  habit?: HabitItem | null;
  onClose: () => void;
}

export function HabitModal({ open, habit, onClose }: HabitModalProps) {
  const { addHabit, updateHabit, deleteHabit } = useApp();
  const [title, setTitle] = useState('');
  const [color, setColor] = useState<string>(HABIT_COLORS[0].hex);
  const [frequency, setFrequency] = useState<'daily' | 'weekdays'>('daily');
  const [weekdays, setWeekdays] = useState<number[]>([1, 2, 3, 4, 5]);

  useEffect(() => {
    if (!open) return;
    if (habit) {
      setTitle(habit.title);
      setColor(habit.color);
      setFrequency(habit.frequency);
      setWeekdays(habit.weekdays.length > 0 ? habit.weekdays : [1, 2, 3, 4, 5]);
    } else {
      setTitle('');
      setColor(HABIT_COLORS[0].hex);
      setFrequency('daily');
      setWeekdays([1, 2, 3, 4, 5]);
    }
  }, [open, habit]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const toggleDay = (day: number) => {
    setWeekdays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b),
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const targetDays = frequency === 'daily' ? [0, 1, 2, 3, 4, 5, 6] : weekdays.length > 0 ? weekdays : [1];
    if (habit) {
      updateHabit(habit.id, {
        title: title.trim(),
        color,
        frequency,
        weekdays: targetDays,
      });
    } else {
      addHabit({
        title: title.trim(),
        color,
        frequency,
        weekdays: targetDays,
      });
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-5 shadow-xl dark:border-zinc-800 dark:bg-zinc-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-semibold">{habit ? '습관 수정' : '새 습관 만들기'}</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
              습관 이름
            </label>
            <input
              type="text"
              autoFocus
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="예: 영어 아티클 1편 읽기"
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm outline-none transition focus:border-indigo-500 focus:bg-white dark:border-zinc-700 dark:bg-zinc-950"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
              강조 색상
            </label>
            <div className="flex items-center gap-2.5">
              {HABIT_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setColor(c.hex)}
                  aria-label={c.label}
                  className={`h-7 w-7 rounded-full transition ${
                    color === c.hex
                      ? 'ring-2 ring-zinc-900 ring-offset-2 dark:ring-zinc-100 dark:ring-offset-zinc-900'
                      : 'opacity-80 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
              반복 주기
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setFrequency('daily')}
                className={`rounded-xl border px-3 py-2 text-xs font-medium transition ${
                  frequency === 'daily'
                    ? 'border-indigo-500 bg-indigo-50/70 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-950/40 dark:text-indigo-300'
                    : 'border-zinc-200 text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800/50'
                }`}
              >
                매일 반복
              </button>
              <button
                type="button"
                onClick={() => setFrequency('weekdays')}
                className={`rounded-xl border px-3 py-2 text-xs font-medium transition ${
                  frequency === 'weekdays'
                    ? 'border-indigo-500 bg-indigo-50/70 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-950/40 dark:text-indigo-300'
                    : 'border-zinc-200 text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800/50'
                }`}
              >
                특정 요일 선택
              </button>
            </div>

            {frequency === 'weekdays' && (
              <div className="mt-2.5 flex justify-between gap-1.5">
                {WEEKDAY_LABELS.map((label, idx) => {
                  const active = weekdays.includes(idx);
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => toggleDay(idx)}
                      className={`flex h-9 flex-1 items-center justify-center rounded-lg text-xs font-semibold transition ${
                        active
                          ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                          : 'border border-zinc-200 text-zinc-500 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-400'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between pt-2">
            {habit ? (
              <button
                type="button"
                onClick={() => {
                  deleteHabit(habit.id);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                삭제
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl px-3.5 py-2 text-xs font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
              >
                취소
              </button>
              <button
                type="submit"
                className="rounded-xl bg-zinc-900 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
              >
                {habit ? '저장하기' : '만들기'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
