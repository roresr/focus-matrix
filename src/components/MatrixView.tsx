import React, { useEffect, useRef, useState } from 'react';
import {
  Calendar,
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  FileText,
  GripVertical,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { QUADRANT_META, QUADRANT_ORDER, TODO_QUADRANT_ORDER, QuadrantId, TodoItem, TodoQuadrant } from '../types';
import { formatShortDate, getTodayKey } from '../utils/date';

interface MatrixViewProps {
  onNewTodo: (quadrant?: TodoQuadrant) => void;
  onEditTodo: (todo: TodoItem) => void;
}

export function MatrixView({ onNewTodo, onEditTodo }: MatrixViewProps) {
  const {
    data,
    addTodo,
    toggleTodo,
    moveTodoQuadrant,
    restoreArchivedDueDate,
    toggleHideCompleted,
  } = useApp();
  const today = getTodayKey();
  const [quickInputs, setQuickInputs] = useState<Record<QuadrantId, string>>({
    q1: '',
    q2: '',
    q3: '',
    q4: '',
  });
  const [openQuickAdd, setOpenQuickAdd] = useState<QuadrantId | null>(null);
  const quickInputRef = useRef<HTMLInputElement | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverQuadrant, setDragOverQuadrant] = useState<TodoQuadrant | null>(null);

  useEffect(() => {
    if (openQuickAdd) {
      quickInputRef.current?.focus();
    }
  }, [openQuickAdd]);

  const handleQuickSubmit = (e: React.FormEvent, quadrant: QuadrantId) => {
    e.preventDefault();
    const title = quickInputs[quadrant].trim();
    if (!title) return;
    addTodo({ title, quadrant });
    setQuickInputs((prev) => ({ ...prev, [quadrant]: '' }));
  };

  const unassignedItems = data.todos
    .filter((t) => t.quadrant === 'unassigned' && (!data.settings.hideCompleted || !t.completed))
    .sort((a, b) => Number(a.completed) - Number(b.completed));

  const picker = useRef<HTMLDialogElement>(null);
  const [moving, setMoving] = useState<TodoItem | null>(null);
  const [recentlyMoved, setRecentlyMoved] = useState<{ id: string } | null>(null);
  const grouped = QUADRANT_ORDER.map((id) => ({
    id,
    items: data.todos
      .filter((t) => t.quadrant === id && (!data.settings.hideCompleted || !t.completed))
      .sort((a, b) => Number(a.completed) - Number(b.completed)),
  }));

  useEffect(() => {
    const dialog = picker.current;
    if (!moving || !dialog || dialog.open) return;
    dialog.showModal();
    dialog.querySelector<HTMLButtonElement>('[data-target]:enabled')?.focus();
  }, [moving]);

  useEffect(() => {
    if (!recentlyMoved) return;
    const item = document.getElementById(`matrix-item-${recentlyMoved.id}`);
    const control = item?.querySelector<HTMLButtonElement>('button[aria-haspopup]') ?? item?.querySelector('button');
    control?.focus({ preventScroll: true });
    item?.scrollIntoView({ block: 'nearest' });
    const timer = window.setTimeout(() => setRecentlyMoved(null), 1800);
    return () => window.clearTimeout(timer);
  }, [recentlyMoved]);

  const moveAndReveal = (id: string, target: TodoQuadrant) => {
    picker.current?.close();
    moveTodoQuadrant(id, target);
    setRecentlyMoved({ id });
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="view-header">
        <div>
          <p className="view-label">
            전체 남은 일 {data.todos.filter((todo) => !todo.completed).length}개
          </p>
          <h2 className="view-title">
            아이젠하워 매트릭스
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleHideCompleted}
            className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 transition hover:bg-stone-50 dark:border-zinc-800 dark:bg-[#141519] dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            {data.settings.hideCompleted ? (
              <>
                <Eye className="h-3.5 w-3.5" />
                완료 항목 보기
              </>
            ) : (
              <>
                <EyeOff className="h-3.5 w-3.5" />
                완료 숨기기
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => onNewTodo('unassigned')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#111214] px-3.5 py-2 text-xs font-semibold text-white transition active:scale-95 hover:bg-zinc-800 dark:bg-zinc-100 dark:text-[#111214] dark:hover:bg-zinc-200"
          >
            <Plus className="h-3.5 w-3.5" />
            새 할 일
          </button>
        </div>
      </header>

      <dialog
        ref={picker}
        aria-label="사분면 이동"
        onClose={() => setMoving(null)}
        onClick={(event) => {
          if (event.target === event.currentTarget) picker.current?.close();
        }}
        className="move-picker fixed inset-0 m-auto w-72 max-w-[90vw] rounded-2xl bg-white text-inherit shadow-xl backdrop:bg-black/25 dark:bg-zinc-900"
      >
        <div className="p-3">
          <div className="mb-1 flex items-center justify-between gap-2 pl-2">
            <h3 className="truncate text-sm font-bold">{moving?.title}</h3>
            <button type="button" aria-label="닫기" className="p-2" onClick={() => picker.current?.close()}>
              <X className="size-4" />
            </button>
          </div>
          {moving && TODO_QUADRANT_ORDER.map((id) => {
            const meta = QUADRANT_META[id];
            return (
              <button
                key={id}
                type="button"
                data-target={id}
                disabled={moving.quadrant === id}
                onClick={() => moveAndReveal(moving.id, id)}
                className="flex w-full items-center gap-3 rounded-xl p-3 text-sm hover:bg-stone-100 disabled:bg-stone-100 dark:hover:bg-zinc-800 dark:disabled:bg-zinc-800"
              >
                <span className={`size-2 rounded-full ${meta.dotClass}`} />
                <strong>{meta.code}</strong>
                {id !== 'unassigned' && meta.title}
                {moving.quadrant === id && <Check className="ml-auto size-4" />}
              </button>
            );
          })}
        </div>
      </dialog>

      <nav aria-label="사분면 바로가기" className="grid grid-cols-2 gap-2 lg:hidden">
        {grouped.map(({ id, items }) => {
          const meta = QUADRANT_META[id];
          const open = items.filter((item) => !item.completed);
          return (
            <button
              key={id}
              type="button"
              className={`min-w-0 rounded-xl p-3 text-left ring-1 ring-inset transition active:scale-95 ${meta.badgeClass}`}
              onClick={() => document.getElementById(`matrix-${id}`)?.scrollIntoView({ block: 'start' })}
            >
              <span className="flex items-center gap-1.5 text-xs font-semibold">
                {meta.code} · {meta.shortLabel}
                <span className="ml-auto text-sm tabular-nums">{open.length}</span>
              </span>
              <span className="mt-1 block truncate text-xs text-zinc-700 dark:text-zinc-300">
                {open[0]?.title ?? '남은 일 없음'}
              </span>
            </button>
          );
        })}
      </nav>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {grouped.map(({ id: qid, items }) => {
          const meta = QUADRANT_META[qid];
          const isDragOver = dragOverQuadrant === qid;
          const isQuickOpen = openQuickAdd === qid;

          return (
            <section
              key={qid}
              id={`matrix-${qid}`}
              onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                if (dragOverQuadrant !== qid) setDragOverQuadrant(qid);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                  setDragOverQuadrant(null);
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                const todoId = e.dataTransfer.getData('text/plain') || draggedId;
                if (todoId) {
                  moveTodoQuadrant(todoId, qid);
                }
                setDraggedId(null);
                setDragOverQuadrant(null);
              }}
              className={`flex min-w-0 scroll-mt-20 flex-col lg:min-h-[220px] rounded-2xl border bg-white p-4 transition dark:bg-[#141519] ${
                isDragOver
                  ? 'border-[#111214] ring-2 ring-zinc-900/15 dark:border-zinc-200 dark:ring-zinc-100/20'
                  : 'border-stone-200/80 dark:border-zinc-800/80'
              }`}
            >
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-bold ring-1 ring-inset ${meta.badgeClass}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
                    {meta.code} · {meta.title}
                  </span>
                  <span className="truncate text-xs text-zinc-600 dark:text-zinc-400">
                    {meta.subtitle}
                  </span>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <span className="text-xs font-bold text-zinc-600 tabular-nums dark:text-zinc-400">
                    {items.filter((i) => !i.completed).length}
                  </span>
                  <button
                    type="button"
                    onClick={() => setOpenQuickAdd(isQuickOpen ? null : qid)}
                    aria-label={isQuickOpen ? `${meta.code} 입력 닫기` : `${meta.code}에 할 일 추가`}
                    className={`flex h-9 w-9 items-center justify-center rounded-lg border transition active:scale-95 ${
                      isQuickOpen
                        ? 'border-[#111214] bg-[#111214] text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-[#111214]'
                        : 'border-stone-200 bg-[#fafaf9] text-zinc-600 hover:border-[#111214] hover:bg-[#111214] hover:text-white dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-zinc-100 dark:hover:bg-zinc-100 dark:hover:text-[#111214]'
                    }`}
                  >
                    {isQuickOpen ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>

              {/* On-demand direct quadrant add form */}
              {isQuickOpen && (
                <form onSubmit={(e) => handleQuickSubmit(e, qid)} className="mb-3 flex gap-1.5">
                  <input
                    ref={quickInputRef}
                    type="text"
                    value={quickInputs[qid]}
                    onChange={(e) => setQuickInputs((prev) => ({ ...prev, [qid]: e.target.value }))}
                    placeholder={`${meta.code}에 바로 추가...`}
                    className="min-w-0 flex-1 rounded-xl border border-stone-200 bg-[#fafaf9] px-3 py-2 text-[13px] text-zinc-900 outline-none transition placeholder:text-zinc-500 dark:placeholder:text-zinc-400 focus:border-[#111214] focus:bg-white dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-zinc-300 dark:focus:bg-zinc-900"
                  />
                  <button
                    type="submit"
                    className="inline-flex min-h-[34px] shrink-0 items-center justify-center rounded-xl bg-[#111214] px-3 text-xs font-semibold text-white transition active:scale-95 hover:bg-zinc-800 dark:bg-zinc-100 dark:text-[#111214] dark:hover:bg-zinc-200"
                  >
                    추가
                  </button>
                </form>
              )}

              <div className="flex-1 space-y-1.5">
                {items.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => setOpenQuickAdd(qid)}
                    className="flex h-14 w-full lg:h-24 items-center justify-center rounded-xl border border-dashed border-stone-200 text-xs text-zinc-400 transition hover:border-stone-300 hover:text-zinc-600 dark:border-zinc-800 dark:hover:border-zinc-700 dark:hover:text-zinc-300"
                  >
                    + 눌러서 추가하거나 여기로 드래그하세요
                  </button>
                ) : (
                  items.map((todo) => {
                    const isOverdue = Boolean(
                      todo.dueDate && todo.dueDate < today && !todo.completed,
                    );
                    return (
                      <div
                        key={todo.id}
                        id={`matrix-item-${todo.id}`}
                        tabIndex={-1}
                        data-moved={recentlyMoved?.id === todo.id}
                        draggable
                        onDragStart={(e) => {
                          setDraggedId(todo.id);
                          e.dataTransfer.setData('text/plain', todo.id);
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onDragEnd={() => {
                          setDraggedId(null);
                          setDragOverQuadrant(null);
                        }}
                        className={`group flex scroll-my-24 items-start data-[moved=true]:ring-2 data-[moved=true]:ring-inset data-[moved=true]:ring-zinc-500 gap-2 rounded-xl bg-[#fafaf9] px-2.5 py-2.5 transition hover:bg-stone-100/80 dark:bg-zinc-950/60 dark:hover:bg-zinc-800/60 ${
                          draggedId === todo.id ? 'opacity-40' : ''
                        }`}
                      >
                        <span className="mt-1 hidden cursor-grab text-zinc-300 group-hover:text-zinc-500 sm:inline dark:text-zinc-600 dark:group-hover:text-zinc-400">
                          <GripVertical className="h-3.5 w-3.5" />
                        </span>

                        <button
                          type="button"
                          onClick={() => toggleTodo(todo.id)}
                          aria-label="완료 체크"
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-[1.5px] transition ${
                            todo.completed
                              ? 'animate-check-pop border-[#111214] bg-[#111214] text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-[#111214]'
                              : 'border-stone-300 bg-white hover:border-[#111214] dark:border-zinc-700 dark:bg-zinc-900 dark:hover:border-zinc-300'
                          }`}
                        >
                          {todo.completed && <Check className="h-3 w-3 stroke-[2.5]" />}
                        </button>

                        <div className="min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => onEditTodo(todo)}
                            className="w-full text-left"
                          >
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p
                                className={`break-words text-sm font-medium leading-snug ${
                                  todo.completed
                                    ? 'text-zinc-400 line-through dark:text-zinc-500'
                                    : 'text-[#111214] dark:text-zinc-100'
                                }`}
                              >
                                {todo.title}
                              </p>
                              {todo.isSample && (
                                <span className="rounded bg-stone-200/70 px-1.5 py-0.5 text-[10px] font-medium text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
                                  예시
                                </span>
                              )}
                            </div>
                            {(todo.dueDate || todo.memo) && (
                              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                                {todo.dueDate && (
                                  <span
                                    className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium tabular-nums ${
                                      isOverdue
                                        ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                        : 'bg-stone-200/70 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400'
                                    }`}
                                  >
                                    <Calendar className="h-3 w-3" />
                                    {formatShortDate(todo.dueDate)}
                                    {todo.dueTime ? ` ${todo.dueTime}` : ''}
                                  </span>
                                )}
                                {todo.memo && (
                                  <span className="inline-flex items-center gap-1 text-zinc-500 dark:text-zinc-400">
                                    <FileText className="h-3 w-3" />
                                    메모
                                  </span>
                                )}
                              </div>
                            )}
                          </button>

                          {todo.archivedDueDate && (
                            <div className="mt-1 flex items-center gap-1.5 text-xs">
                              <span className="text-zinc-500 dark:text-zinc-400">
                                보관 ({formatShortDate(todo.archivedDueDate)})
                              </span>
                              <button
                                type="button"
                                onClick={() => restoreArchivedDueDate(todo.id)}
                                className="inline-flex items-center gap-0.5 font-semibold text-zinc-700 hover:underline dark:text-zinc-300"
                              >
                                <RotateCcw className="h-3 w-3" />
                                복원
                              </button>
                            </div>
                          )}
                        </div>

                        <button
                          type="button"
                          aria-label={`${todo.title} 사분면 이동`}
                          aria-haspopup="dialog"
                          onClick={() => setMoving(todo)}
                          className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg border border-stone-200 bg-white px-2 text-xs font-semibold text-zinc-700 transition hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                        >
                          {meta.code} <ChevronDown className="size-3.5" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          );
        })}
      </div>

      {/* Compact '미정' (Unassigned) Safety-Net Tray — No separate Inbox view */}
      {(unassignedItems.length > 0 || draggedId !== null) && (
        <section
          onDragOver={(e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            if (dragOverQuadrant !== 'unassigned') setDragOverQuadrant('unassigned');
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) {
              setDragOverQuadrant(null);
            }
          }}
          onDrop={(e) => {
            e.preventDefault();
            const todoId = e.dataTransfer.getData('text/plain') || draggedId;
            if (todoId) {
              moveTodoQuadrant(todoId, 'unassigned');
            }
            setDraggedId(null);
            setDragOverQuadrant(null);
          }}
          className={`rounded-2xl border border-dashed bg-white p-4 transition dark:bg-[#141519] ${
            dragOverQuadrant === 'unassigned'
              ? 'border-[#111214] ring-2 ring-zinc-900/15 dark:border-zinc-200 dark:ring-zinc-100/20'
              : 'border-stone-300 dark:border-zinc-700'
          }`}
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-bold ring-1 ring-inset ${QUADRANT_META.unassigned.badgeClass}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${QUADRANT_META.unassigned.dotClass}`} />
                미정 ({unassignedItems.filter((i) => !i.completed).length})
              </span>
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                사분면을 아직 고르지 않은 항목 · 버튼이나 드래그로 바로 배치하세요
              </span>
            </div>
          </div>

          {unassignedItems.length === 0 ? (
            <p className="py-4 text-center text-xs text-zinc-500 dark:text-zinc-400">
              여기로 드래그하면 사분면을 미정으로 보류합니다.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {unassignedItems.map((todo) => (
                <div
                  key={todo.id}
                  id={`matrix-item-${todo.id}`}
                  tabIndex={-1}
                  data-moved={recentlyMoved?.id === todo.id}
                  draggable
                  onDragStart={(e) => {
                    setDraggedId(todo.id);
                    e.dataTransfer.setData('text/plain', todo.id);
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                  onDragEnd={() => {
                    setDraggedId(null);
                    setDragOverQuadrant(null);
                  }}
                  className="flex scroll-my-24 flex-col gap-2 rounded-xl data-[moved=true]:ring-2 data-[moved=true]:ring-inset data-[moved=true]:ring-zinc-500 bg-[#fafaf9] p-3 dark:bg-zinc-950/60"
                >
                  <div className="flex items-start gap-2.5">
                    <button
                      type="button"
                      onClick={() => toggleTodo(todo.id)}
                      aria-label="완료 체크"
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-[1.5px] transition ${
                        todo.completed
                          ? 'animate-check-pop border-[#111214] bg-[#111214] text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-[#111214]'
                          : 'border-stone-300 bg-white hover:border-[#111214] dark:border-zinc-700 dark:bg-zinc-900 dark:hover:border-zinc-300'
                      }`}
                    >
                      {todo.completed && <Check className="h-3 w-3 stroke-[2.5]" />}
                    </button>

                    <button
                      type="button"
                      onClick={() => onEditTodo(todo)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p
                        className={`break-words text-sm font-medium leading-snug ${
                          todo.completed
                            ? 'text-zinc-400 line-through dark:text-zinc-500'
                            : 'text-[#111214] dark:text-zinc-100'
                        }`}
                      >
                        {todo.title}
                      </p>
                      {todo.dueDate && (
                        <span className="mt-0.5 inline-flex items-center gap-1 text-xs text-zinc-500">
                          <Calendar className="h-3 w-3" />
                          {formatShortDate(todo.dueDate)}
                        </span>
                      )}
                    </button>
                  </div>

                  {/* 1-tap mobile assignment buttons */}
                  <div className="flex items-center gap-1.5">
                    {QUADRANT_ORDER.map((qid) => (
                      <button
                        key={qid}
                        type="button"
                        onClick={() => moveAndReveal(todo.id, qid)}
                        className="flex-1 rounded-lg border border-stone-200 bg-white py-1 text-xs font-semibold text-zinc-600 transition active:scale-95 hover:border-[#111214] hover:bg-[#111214] hover:text-white dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-zinc-100 dark:hover:bg-zinc-100 dark:hover:text-[#111214]"
                      >
                        {QUADRANT_META[qid].code}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
