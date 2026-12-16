import React, { useEffect, useState } from 'react';
import { RotateCcw, Trash2, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { TodoItem, TodoQuadrant } from '../types';
import { formatShortDate } from '../utils/date';
import { QuadrantChips } from './QuadrantChips';

interface TodoModalProps {
  open: boolean;
  todo?: TodoItem | null;
  defaultQuadrant?: TodoQuadrant;
  defaultDueDate?: string;
  onClose: () => void;
}

export function TodoModal({
  open,
  todo,
  defaultQuadrant = 'unassigned',
  defaultDueDate = '',
  onClose,
}: TodoModalProps) {
  const { addTodo, updateTodo, deleteTodo, restoreArchivedDueDate } = useApp();
  const [title, setTitle] = useState('');
  const [memo, setMemo] = useState('');
  const [quadrant, setQuadrant] = useState<TodoQuadrant>(defaultQuadrant);
  const [dueDate, setDueDate] = useState(defaultDueDate);
  const [dueTime, setDueTime] = useState('');

  useEffect(() => {
    if (!open) return;
    if (todo) {
      setTitle(todo.title);
      setMemo(todo.memo ?? '');
      setQuadrant(todo.quadrant);
      setDueDate(todo.dueDate ?? '');
      setDueTime(todo.dueTime ?? '');
    } else {
      setTitle('');
      setMemo('');
      setQuadrant(defaultQuadrant);
      setDueDate(defaultDueDate);
      setDueTime('');
    }
  }, [open, todo, defaultQuadrant, defaultDueDate]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    if (todo) {
      updateTodo(todo.id, {
        title: title.trim(),
        memo: memo.trim() || undefined,
        quadrant,
        dueDate: dueDate || undefined,
        dueTime: dueTime || undefined,
      });
    } else {
      addTodo({
        title: title.trim(),
        memo: memo.trim() || undefined,
        quadrant,
        dueDate: dueDate || undefined,
        dueTime: dueTime || undefined,
      });
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 backdrop-blur-[1px] sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-zinc-200 bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-xl sm:rounded-2xl sm:pb-5 dark:border-zinc-800 dark:bg-zinc-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-semibold">{todo ? '할일 수정' : '새 할일 추가'}</h3>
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
              할일 제목
            </label>
            <input
              type="text"
              autoFocus
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="예: 주간 보고서 초안 작성"
              className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-indigo-500 focus:bg-white dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-indigo-400 dark:focus:bg-zinc-900"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
              우선순위 선택 (안 고르면 미정으로 보관)
            </label>
            <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-2.5 dark:border-zinc-800 dark:bg-zinc-950/50">
              <QuadrantChips value={quadrant} onChange={setQuadrant} />
            </div>
          </div>

          {todo?.archivedDueDate && !dueDate && (
            <div className="flex items-center justify-between rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-950">
              <span className="text-zinc-600 dark:text-zinc-400">
                보관 전 원래 기한: <strong>{formatShortDate(todo.archivedDueDate)}</strong>
              </span>
              <button
                type="button"
                onClick={() => {
                  restoreArchivedDueDate(todo.id);
                  setDueDate(todo.archivedDueDate ?? '');
                }}
                className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
              >
                <RotateCcw className="h-3 w-3" />
                복원
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                날짜 (캘린더 연동)
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900 outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-indigo-400"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                시간 (선택)
              </label>
              <input
                type="time"
                value={dueTime}
                onChange={(e) => setDueTime(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900 outline-none focus:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-indigo-400"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-zinc-600 dark:text-zinc-400">
              메모
            </label>
            <textarea
              rows={2}
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              placeholder="세부 내용을 남겨두세요 (선택)"
              className="w-full resize-none rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-900 outline-none placeholder:text-zinc-400 focus:border-indigo-500 focus:bg-white dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-indigo-400 dark:focus:bg-zinc-900"
            />
          </div>

          <div className="flex items-center justify-between pt-2">
            {todo ? (
              <button
                type="button"
                onClick={() => {
                  deleteTodo(todo.id);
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
                {todo ? '저장하기' : '추가하기'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
