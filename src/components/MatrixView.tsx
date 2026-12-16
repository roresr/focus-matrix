import React, { useState } from 'react';
import {
  Calendar,
  Check,
  Eye,
  EyeOff,
  FileText,
  GripVertical,
  Play,
  Plus,
  RotateCcw,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useTimer } from '../context/TimerContext';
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
  const { openTimerForTodo } = useTimer();
  const today = getTodayKey();
  const [quickInputs, setQuickInputs] = useState<Record<QuadrantId, string>>({
    q1: '',
    q2: '',
    q3: '',
    q4: '',
  });
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverQuadrant, setDragOverQuadrant] = useState<TodoQuadrant | null>(null);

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
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight">아이젠하워 매트릭스</h2>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            각 사분면 칸에서 바로 추가하거나, 카드를 드래그해 옮길 수 있습니다.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleHideCompleted}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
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
            className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            <Plus className="h-3.5 w-3.5" />
            새 할일
          </button>
        </div>
      </div>

      {/* Primary 2x2 Eisenhower Matrix Grid (Direct Add in Each Quadrant) */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {QUADRANT_ORDER.map((qid) => {
          const meta = QUADRANT_META[qid];
          const items = data.todos
            .filter((t) => t.quadrant === qid && (!data.settings.hideCompleted || !t.completed))
            .sort((a, b) => Number(a.completed) - Number(b.completed));

          const isDragOver = dragOverQuadrant === qid;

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
              className={`flex min-h-[260px] flex-col rounded-2xl border bg-white p-4 shadow-xs transition dark:bg-zinc-900 ${
                isDragOver
                  ? 'border-indigo-500 ring-2 ring-indigo-500/40 dark:border-indigo-400'
                  : meta.borderClass
              }`}
            >
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-bold ring-1 ring-inset ${meta.badgeClass}`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
                    {meta.code} · {meta.title}
                  </span>
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {meta.subtitle}
                  </span>
                </div>
                <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-xs font-semibold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                  {items.filter((i) => !i.completed).length}
                </span>
              </div>

              {/* One-handed direct quadrant add form */}
              <form onSubmit={(e) => handleQuickSubmit(e, qid)} className="mb-3 flex gap-1.5">
                <input
                  type="text"
                  value={quickInputs[qid]}
                  onChange={(e) => setQuickInputs((prev) => ({ ...prev, [qid]: e.target.value }))}
                  placeholder={`${meta.code}에 바로 추가...`}
                  className="min-w-0 flex-1 rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-3 py-2 text-xs text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-indigo-500 focus:bg-white dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-100 dark:focus:border-indigo-400 dark:focus:bg-zinc-900"
                />
                <button
                  type="submit"
                  aria-label={`${meta.code}에 할일 추가`}
                  className="inline-flex min-h-[34px] shrink-0 items-center justify-center rounded-xl bg-zinc-900 px-3 text-xs font-semibold text-white transition active:scale-95 hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </form>

              <div className="flex-1 space-y-2 overflow-y-auto">
                {items.length === 0 ? (
                  <div className="flex h-28 items-center justify-center rounded-xl border border-dashed border-zinc-200/80 text-xs text-zinc-400 dark:border-zinc-800">
                    할일을 추가하거나 여기로 드래그하세요
                  </div>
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
                        className={`group flex items-start gap-2 rounded-xl border border-zinc-200/80 bg-zinc-50/40 px-2.5 py-2 transition hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950/40 dark:hover:bg-zinc-800/50 ${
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
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border transition ${
                            todo.completed
                              ? 'border-indigo-500 bg-indigo-500 text-white'
                              : 'border-zinc-300 bg-white hover:border-indigo-400 dark:border-zinc-700 dark:bg-zinc-900'
                          }`}
                        >
                          {todo.completed && <Check className="h-3 w-3" />}
                        </button>

                        <div className="min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => onEditTodo(todo)}
                            className="w-full text-left"
                          >
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p
                                className={`text-xs font-medium leading-snug ${
                                  todo.completed
                                    ? 'text-zinc-400 line-through dark:text-zinc-500'
                                    : 'text-zinc-800 dark:text-zinc-100'
                                }`}
                              >
                                {todo.title}
                              </p>
                              {todo.isSample && (
                                <span className="rounded bg-zinc-200/70 px-1 py-0.2 text-[9px] font-medium text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
                                  예시
                                </span>
                              )}
                            </div>
                            {(todo.dueDate || todo.memo) && (
                              <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px]">
                                {todo.dueDate && (
                                  <span
                                    className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium ${
                                      isOverdue
                                        ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                        : 'bg-zinc-200/70 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400'
                                    }`}
                                  >
                                    <Calendar className="h-2.5 w-2.5" />
                                    {formatShortDate(todo.dueDate)}
                                    {todo.dueTime ? ` ${todo.dueTime}` : ''}
                                  </span>
                                )}
                                {todo.memo && (
                                  <span className="inline-flex items-center gap-1 text-zinc-400">
                                    <FileText className="h-2.5 w-2.5" />
                                    메모
                                  </span>
                                )}
                              </div>
                            )}
                          </button>

                          {todo.archivedDueDate && (
                            <div className="mt-1 flex items-center gap-1.5 text-[10px]">
                              <span className="text-zinc-500 dark:text-zinc-400">
                                보관 ({formatShortDate(todo.archivedDueDate)})
                              </span>
                              <button
                                type="button"
                                onClick={() => restoreArchivedDueDate(todo.id)}
                                className="inline-flex items-center gap-0.5 font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                              >
                                <RotateCcw className="h-2.5 w-2.5" />
                                복원
                              </button>
                            </div>
                          )}
                        </div>

                        {!todo.completed && (
                          <button
                            type="button"
                            onClick={() => openTimerForTodo(todo.id)}
                            title="집중 타이머 시작"
                            aria-label="집중 타이머 시작"
                            className="inline-flex min-h-[30px] shrink-0 items-center gap-1 rounded-lg border border-zinc-200/80 bg-white px-2 py-1 text-[11px] font-medium text-zinc-600 transition active:scale-95 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-indigo-700 dark:hover:bg-indigo-950/60 dark:hover:text-indigo-300"
                          >
                            <Play className="h-3 w-3" />
                            <span className="sm:hidden md:inline">집중</span>
                          </button>
                        )}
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
          className={`rounded-2xl border border-dashed bg-white p-4 shadow-xs transition dark:bg-zinc-900 ${
            dragOverQuadrant === 'unassigned'
              ? 'border-indigo-500 ring-2 ring-indigo-500/40 dark:border-indigo-400'
              : 'border-zinc-300 dark:border-zinc-700'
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
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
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
                  className="flex flex-col gap-2 rounded-xl border border-zinc-200/80 bg-zinc-50/50 p-2.5 dark:border-zinc-800 dark:bg-zinc-950/40"
                >
                  <div className="flex items-start gap-2">
                    <button
                      type="button"
                      onClick={() => toggleTodo(todo.id)}
                      aria-label="완료 체크"
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border transition ${
                        todo.completed
                          ? 'border-indigo-500 bg-indigo-500 text-white'
                          : 'border-zinc-300 bg-white hover:border-indigo-400 dark:border-zinc-700 dark:bg-zinc-900'
                      }`}
                    >
                      {todo.completed && <Check className="h-3 w-3" />}
                    </button>

                    <button
                      type="button"
                      onClick={() => onEditTodo(todo)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p
                        className={`text-xs font-medium leading-snug ${
                          todo.completed
                            ? 'text-zinc-400 line-through dark:text-zinc-500'
                            : 'text-zinc-800 dark:text-zinc-100'
                        }`}
                      >
                        {todo.title}
                      </p>
                      {todo.dueDate && (
                        <span className="mt-0.5 inline-flex items-center gap-1 text-[10px] text-zinc-500">
                          <Calendar className="h-2.5 w-2.5" />
                          {formatShortDate(todo.dueDate)}
                        </span>
                      )}
                    </button>

                    {!todo.completed && (
                      <button
                        type="button"
                        onClick={() => openTimerForTodo(todo.id)}
                        className="inline-flex min-h-[28px] shrink-0 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2 py-0.5 text-[11px] font-medium text-zinc-600 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                      >
                        <Play className="h-3 w-3" />
                        집중
                      </button>
                    )}
                  </div>

                  {/* 1-tap mobile assignment buttons */}
                  <div className="flex items-center gap-1">
                    {QUADRANT_ORDER.map((qid) => (
                      <button
                        key={qid}
                        type="button"
                        onClick={() => moveTodoQuadrant(todo.id, qid)}
                        className="flex-1 rounded-md border border-zinc-200 bg-white py-1 text-[10px] font-semibold text-zinc-600 transition active:scale-95 hover:border-indigo-400 hover:text-indigo-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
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
