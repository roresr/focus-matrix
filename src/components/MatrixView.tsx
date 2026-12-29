import React, { useEffect, useRef, useState } from 'react';
import {
  Calendar,
  Check,
  Eye,
  EyeOff,
  FileText,
  GripVertical,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { QUADRANT_META, QUADRANT_ORDER, QuadrantId, TodoItem, TodoQuadrant } from '../types';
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

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-stone-200/80 pb-5 dark:border-zinc-800/80">
        <div>
          <p className="text-xs font-semibold tracking-wide text-zinc-400 dark:text-zinc-500">
            우선순위 정리
          </p>
          <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-[#111214] dark:text-zinc-100">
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
            새 할일
          </button>
        </div>
      </header>

      {/* Primary 2x2 Eisenhower Matrix Grid (On-Demand Quick Add + 1-Tap Reassign) */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {QUADRANT_ORDER.map((qid) => {
          const meta = QUADRANT_META[qid];
          const items = data.todos
            .filter((t) => t.quadrant === qid && (!data.settings.hideCompleted || !t.completed))
            .sort((a, b) => Number(a.completed) - Number(b.completed));

          const isDragOver = dragOverQuadrant === qid;
          const isQuickOpen = openQuickAdd === qid;

          return (
            <section
              key={qid}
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
              className={`flex min-h-[220px] flex-col rounded-2xl border bg-white p-4 transition dark:bg-[#141519] ${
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
                  <span className="truncate text-xs text-zinc-400 dark:text-zinc-500">
                    {meta.subtitle}
                  </span>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <span className="text-xs font-bold text-zinc-400 tabular-nums dark:text-zinc-500">
                    {items.filter((i) => !i.completed).length}
                  </span>
                  <button
                    type="button"
                    onClick={() => setOpenQuickAdd(isQuickOpen ? null : qid)}
                    aria-label={isQuickOpen ? `${meta.code} 입력 닫기` : `${meta.code}에 할일 추가`}
                    className={`flex h-7 w-7 items-center justify-center rounded-lg border transition active:scale-95 ${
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
                    className="min-w-0 flex-1 rounded-xl border border-stone-200 bg-[#fafaf9] px-3 py-2 text-[13px] text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-[#111214] focus:bg-white dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-zinc-300 dark:focus:bg-zinc-900"
                  />
                  <button
                    type="submit"
                    className="inline-flex min-h-[34px] shrink-0 items-center justify-center rounded-xl bg-[#111214] px-3 text-xs font-semibold text-white transition active:scale-95 hover:bg-zinc-800 dark:bg-zinc-100 dark:text-[#111214] dark:hover:bg-zinc-200"
                  >
                    추가
                  </button>
                </form>
              )}

              <div className="flex-1 space-y-1.5 overflow-y-auto">
                {items.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => setOpenQuickAdd(qid)}
                    className="flex h-24 w-full items-center justify-center rounded-xl border border-dashed border-stone-200 text-xs text-zinc-400 transition hover:border-stone-300 hover:text-zinc-600 dark:border-zinc-800 dark:hover:border-zinc-700 dark:hover:text-zinc-300"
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
                        className={`group flex items-start gap-2 rounded-xl bg-[#fafaf9] px-2.5 py-2.5 transition hover:bg-stone-100/80 dark:bg-zinc-950/60 dark:hover:bg-zinc-800/60 ${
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
                                className={`text-[13.5px] font-medium leading-snug ${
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
                              <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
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
                                  <span className="inline-flex items-center gap-1 text-zinc-400">
                                    <FileText className="h-3 w-3" />
                                    메모
                                  </span>
                                )}
                              </div>
                            )}
                          </button>

                          {todo.archivedDueDate && (
                            <div className="mt-1 flex items-center gap-1.5 text-[11px]">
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

                        {/* 1-tap quadrant move (especially helpful on mobile touch screens) */}
                        <select
                          aria-label="사분면 이동"
                          value={todo.quadrant}
                          onChange={(e) =>
                            moveTodoQuadrant(todo.id, e.target.value as TodoQuadrant)
                          }
                          className="shrink-0 rounded-lg border border-stone-200 bg-white px-1.5 py-1 text-[11px] font-semibold text-zinc-500 outline-none transition hover:border-zinc-400 hover:text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:border-zinc-600 dark:hover:text-zinc-200"
                        >
                          {QUADRANT_ORDER.map((opt) => (
                            <option key={opt} value={opt}>
                              {QUADRANT_META[opt].code}
                            </option>
                          ))}
                          <option value="unassigned">미정</option>
                        </select>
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
            <p className="py-4 text-center text-xs text-zinc-400">
              여기로 드래그하면 사분면을 미정으로 보류합니다.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {unassignedItems.map((todo) => (
                <div
                  key={todo.id}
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
                  className="flex flex-col gap-2 rounded-xl bg-[#fafaf9] p-3 dark:bg-zinc-950/60"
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
                        className={`text-[13.5px] font-medium leading-snug ${
                          todo.completed
                            ? 'text-zinc-400 line-through dark:text-zinc-500'
                            : 'text-[#111214] dark:text-zinc-100'
                        }`}
                      >
                        {todo.title}
                      </p>
                      {todo.dueDate && (
                        <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-zinc-500">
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
                        onClick={() => moveTodoQuadrant(todo.id, qid)}
                        className="flex-1 rounded-lg border border-stone-200 bg-white py-1 text-[11px] font-semibold text-zinc-600 transition active:scale-95 hover:border-[#111214] hover:bg-[#111214] hover:text-white dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-zinc-100 dark:hover:bg-zinc-100 dark:hover:text-[#111214]"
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
