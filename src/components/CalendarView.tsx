import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRightLeft,
  Calendar as CalendarIcon,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  GripVertical,
  Plus,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { createLocalCalendarAdapter } from '../services/calendarAdapter';
import {
  GoogleCalendarEvent,
  QUADRANT_META,
  TodoItem,
  TodoQuadrant,
  WEEKDAY_LABELS,
} from '../types';
import { QuadrantChips } from './QuadrantChips';
import {
  addDays,
  formatKoreanDate,
  getDailyHabitSummary,
  getMonthGrid,
  getTodayKey,
  getWeekDates,
  isHabitDoneOn,
  isHabitScheduledOn,
  parseDateKey,
  toDateKey,
} from '../utils/date';

interface CalendarViewProps {
  onNewTodo: (quadrant?: TodoQuadrant, dueDate?: string) => void;
  onEditTodo: (todo: TodoItem) => void;
}

type MovingItem =
  | { kind: 'todo'; id: string; title: string }
  | { kind: 'gcal'; event: GoogleCalendarEvent; title: string };

const GCAL_DRAG_PREFIX = 'gcal:';

export function CalendarView({ onNewTodo, onEditTodo }: CalendarViewProps) {
  const {
    data,
    toggleTodo,
    toggleHabitLog,
    addTodo,
    rescheduleTodo,
    isGoogleConnected,
    googleEvents,
    calendarSyncLoading,
    calendarSyncError,
    refreshGoogleCalendar,
    moveGoogleEventToDate,
  } = useApp();
  const today = getTodayKey();

  const [mode, setMode] = useState<'month' | 'week'>('month');
  const calendarRef = useRef<HTMLElement>(null);
  const agendaRef = useRef<HTMLElement>(null);
  const [selectedDate, setSelectedDate] = useState<string>(today);

  // Desktop Drag-and-Drop state
  const [draggingKey, setDraggingKey] = useState<string | null>(null);
  const [dropTargetDate, setDropTargetDate] = useState<string | null>(null);
  const [dropOverBacklog, setDropOverBacklog] = useState(false);

  // Mobile/Touch Tap-to-Move state
  const [movingItem, setMovingItem] = useState<MovingItem | null>(null);

  // Inline quick add inside the selected-date panel (no forced default quadrant)
  const [panelTitle, setPanelTitle] = useState('');
  const [panelQuadrant, setPanelQuadrant] = useState<TodoQuadrant>('unassigned');

  const cursorParsed = parseDateKey(selectedDate);
  const cursorYear = cursorParsed.getFullYear();
  const cursorMonth = cursorParsed.getMonth();

  const monthCells = useMemo(() => getMonthGrid(cursorYear, cursorMonth), [cursorYear, cursorMonth]);
  const weekCells = useMemo(() => getWeekDates(selectedDate), [selectedDate]);

  const visibleStart = mode === 'month' ? monthCells[0] : weekCells[0];
  const visibleEnd = mode === 'month' ? monthCells[monthCells.length - 1] : weekCells[6];

  useEffect(() => {
    void refreshGoogleCalendar(visibleStart, visibleEnd);
  }, [visibleStart, visibleEnd, isGoogleConnected, refreshGoogleCalendar]);

  const adapter = useMemo(
    () => createLocalCalendarAdapter(data.todos, (id, dateKey) => rescheduleTodo(id, dateKey)),
    [data.todos, rescheduleTodo],
  );

  const visibleEvents = useMemo(
    () => adapter.getEventsForRange(visibleStart, visibleEnd),
    [adapter, visibleStart, visibleEnd],
  );

  const eventsByDate = useMemo(() => {
    const map: Record<string, typeof visibleEvents> = {};
    for (const ev of visibleEvents) {
      if (!map[ev.dateKey]) map[ev.dateKey] = [];
      map[ev.dateKey].push(ev);
    }
    return map;
  }, [visibleEvents]);

  // Exclude Google events already mirrored from local Todos so they aren't duplicated
  const externalGoogleEvents = useMemo(() => {
    const linkedIds = new Set(
      data.todos.map((t) => t.googleEventId).filter((id): id is string => Boolean(id)),
    );
    return googleEvents.filter((ev) => !linkedIds.has(ev.id));
  }, [data.todos, googleEvents]);

  const googleEventsByDate = useMemo(() => {
    const map: Record<string, GoogleCalendarEvent[]> = {};
    for (const ev of externalGoogleEvents) {
      if (!map[ev.dateKey]) map[ev.dateKey] = [];
      map[ev.dateKey].push(ev);
    }
    return map;
  }, [externalGoogleEvents]);

  const googleEventById = useMemo(() => {
    const map: Record<string, GoogleCalendarEvent> = {};
    for (const ev of externalGoogleEvents) map[ev.id] = ev;
    return map;
  }, [externalGoogleEvents]);

  const todoById = useMemo(() => {
    const map: Record<string, TodoItem> = {};
    for (const t of data.todos) map[t.id] = t;
    return map;
  }, [data.todos]);

  const unscheduledTodos = useMemo(
    () => data.todos.filter((t) => !t.dueDate && !t.completed),
    [data.todos],
  );

  const selectedTodos = useMemo(
    () =>
      data.todos
        .filter((t) => t.dueDate === selectedDate)
        .sort((a, b) => Number(a.completed) - Number(b.completed)),
    [data.todos, selectedDate],
  );

  const selectedGoogleEvents = useMemo(
    () => googleEventsByDate[selectedDate] ?? [],
    [googleEventsByDate, selectedDate],
  );

  const selectedHabits = useMemo(
    () => data.habits.filter((h) => isHabitScheduledOn(h, selectedDate)),
    [data.habits, selectedDate],
  );

  const handleNavigate = (direction: -1 | 1) => {
    if (mode === 'week') {
      setSelectedDate(addDays(selectedDate, direction * 7));
      return;
    }
    // The visible period and both add forms always share a single anchor.
    const first = toDateKey(new Date(cursorYear, cursorMonth + direction, 1));
    setSelectedDate(first.slice(0, 7) === today.slice(0, 7) ? today : first);
  };

  const handleJumpToday = () => setSelectedDate(today);

  useEffect(() => {
    if (movingItem && window.matchMedia('(max-width: 1023px)').matches) {
      calendarRef.current?.scrollIntoView({ block: 'start' });
    }
  }, [movingItem]);

  const handleDateCellClick = (dateKey: string) => {
    if (movingItem) {
      if (movingItem.kind === 'todo') {
        adapter.moveEventToDate(movingItem.id, dateKey);
      } else {
        void moveGoogleEventToDate(movingItem.event, dateKey);
      }
      setMovingItem(null);
    }
    setSelectedDate(dateKey);
    if (window.matchMedia('(max-width: 1023px)').matches) {
      // Expose the first row above the fixed tab bar without losing the calendar.
      requestAnimationFrame(() => {
        const top = agendaRef.current?.getBoundingClientRect().top;
        if (top !== undefined && top > window.innerHeight - 260) {
          window.scrollBy({ top: top - window.innerHeight + 260 });
        }
      });
    }
  };

  const startTodoDrag = (e: React.DragEvent, todoId: string) => {
    setDraggingKey(todoId);
    e.dataTransfer.setData('text/plain', todoId);
    e.dataTransfer.effectAllowed = 'move';
  };

  const startGoogleEventDrag = (e: React.DragEvent, eventId: string) => {
    const key = `${GCAL_DRAG_PREFIX}${eventId}`;
    setDraggingKey(key);
    e.dataTransfer.setData('text/plain', key);
    e.dataTransfer.effectAllowed = 'move';
  };

  const endBlockDrag = () => {
    setDraggingKey(null);
    setDropTargetDate(null);
    setDropOverBacklog(false);
  };

  const handleDropOnDate = (e: React.DragEvent, targetDateKey: string) => {
    e.preventDefault();
    const payload = e.dataTransfer.getData('text/plain') || draggingKey;
    if (payload) {
      if (payload.startsWith(GCAL_DRAG_PREFIX)) {
        const eventId = payload.slice(GCAL_DRAG_PREFIX.length);
        const ev = googleEventById[eventId];
        if (ev) {
          void moveGoogleEventToDate(ev, targetDateKey);
          setSelectedDate(targetDateKey);
        }
      } else {
        adapter.moveEventToDate(payload, targetDateKey);
        setSelectedDate(targetDateKey);
      }
    }
    endBlockDrag();
  };

  const handleDropOnBacklog = (e: React.DragEvent) => {
    e.preventDefault();
    const payload = e.dataTransfer.getData('text/plain') || draggingKey;
    if (payload && !payload.startsWith(GCAL_DRAG_PREFIX)) {
      rescheduleTodo(payload, undefined);
    }
    endBlockDrag();
  };

  const handlePanelQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!panelTitle.trim()) return;
    addTodo({
      title: panelTitle.trim(),
      quadrant: panelQuadrant,
      dueDate: selectedDate,
    });
    setPanelTitle('');
    setPanelQuadrant('unassigned');
  };

  const headerTitle =
    mode === 'month'
      ? `${cursorYear}년 ${cursorMonth + 1}월`
      : `${formatKoreanDate(weekCells[0], { includeWeekday: false })} ~ ${formatKoreanDate(weekCells[6], { includeWeekday: false })}`;

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      {/* Top Toolbar */}
      <div className="view-header">
        <div className="flex w-full flex-wrap items-end justify-between gap-2 sm:w-auto sm:gap-3">
          <div>
            <p className="view-label">일정 관리</p>
            <h2 className="view-title">{headerTitle}</h2>
          </div>

          <div className="flex items-center rounded-xl border border-zinc-200 bg-white p-0.5 dark:border-zinc-800 dark:bg-zinc-900">
            <button
              type="button"
              onClick={() => handleNavigate(-1)}
              aria-label="이전"
              className="rounded-lg p-1.5 text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleJumpToday}
              className="rounded-lg px-2.5 py-1 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              오늘
            </button>
            <button
              type="button"
              onClick={() => handleNavigate(1)}
              aria-label="다음"
              className="rounded-lg p-1.5 text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {isGoogleConnected && (
            <button
              type="button"
              onClick={() => void refreshGoogleCalendar(visibleStart, visibleEnd)}
              className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50/80 px-2.5 py-1 text-[11px] font-medium text-sky-700 transition hover:bg-sky-100 dark:border-sky-900/60 dark:bg-sky-950/40 dark:text-sky-300"
            >
              <RefreshCw className={`h-3 w-3 ${calendarSyncLoading ? 'animate-spin' : ''}`} />
              Google 캘린더 연동됨
            </button>
          )}
        </div>

        <div className="flex w-full items-center justify-between gap-2 sm:w-auto">
          <div className="flex rounded-xl border border-zinc-200 bg-white p-0.5 dark:border-zinc-800 dark:bg-zinc-900">
            <button
              type="button"
              onClick={() => setMode('month')}
              aria-pressed={mode === 'month'}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                mode === 'month'
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
              }`}
            >
              월간
            </button>
            <button
              type="button"
              onClick={() => setMode('week')}
              aria-pressed={mode === 'week'}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                mode === 'week'
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
              }`}
            >
              주간
            </button>
          </div>

          <button
            type="button"
            onClick={() => onNewTodo('unassigned', selectedDate)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            <Plus className="h-3.5 w-3.5" />
            일정 추가
          </button>
        </div>
      </div>

      {/* Calendar API Notice / Error */}
      {calendarSyncError && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
          {calendarSyncError}
        </div>
      )}

      {/* Tap-to-Move Banner */}
      {movingItem && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-zinc-300 bg-zinc-50 px-4 py-2.5 text-xs text-zinc-900 shadow-xs dark:border-zinc-700 dark:bg-zinc-950/60 dark:text-zinc-100">
          <div className="flex min-w-0 items-center gap-2">
            <ArrowRightLeft className="h-4 w-4 shrink-0 text-zinc-600 dark:text-zinc-400" />
            <span className="line-clamp-2 break-all">
              <strong>&ldquo;{movingItem.title}&rdquo;</strong> 이동할 날짜를 선택하세요.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMovingItem(null)}
            className="shrink-0 rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-700 shadow-xs hover:bg-zinc-100 dark:bg-zinc-800 dark:text-zinc-200"
          >
            취소
          </button>
        </div>
      )}

      {/* Main Layout: Calendar + Right Detail Panel */}
      <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(320px,32%)] lg:gap-5">
        {/* Calendar Surface */}
        <section
          ref={calendarRef}
          className={`scroll-mt-32 overflow-hidden rounded-2xl border bg-white shadow-xs dark:bg-zinc-900 ${
            movingItem
              ? 'border-zinc-400 ring-2 ring-zinc-500/30 dark:border-zinc-600'
              : 'border-zinc-200/80 dark:border-zinc-800'
          }`}
        >
          {/* Weekday Header */}
          <div className="grid grid-cols-7 border-b border-zinc-200/80 bg-zinc-50/70 dark:border-zinc-800 dark:bg-zinc-950/40">
            {WEEKDAY_LABELS.map((label, idx) => (
              <div
                key={label}
                className={`py-2 text-center text-[11px] font-semibold ${
                  idx === 0
                    ? 'text-rose-500'
                    : idx === 6
                      ? 'text-zinc-500'
                      : 'text-zinc-500 dark:text-zinc-400'
                }`}
              >
                {label}
              </div>
            ))}
          </div>

          {/* Narrow screens use the shared agenda below for full titles and times. */}
          <div className="grid grid-cols-7 gap-y-1 py-2 xl:hidden">
            {(mode === 'month' ? monthCells : weekCells).map((dateKey) => {
              const date = parseDateKey(dateKey);
              const local = eventsByDate[dateKey] ?? [];
              const count = local.length + (googleEventsByDate[dateKey]?.length ?? 0);
              const selected = selectedDate === dateKey;
              return (
                <button
                  key={dateKey}
                  type="button"
                  aria-label={`${formatKoreanDate(dateKey)} 일정 ${count}개`}
                  aria-pressed={selected}
                  aria-current={dateKey === today ? 'date' : undefined}
                  onClick={() => handleDateCellClick(dateKey)}
                  onDragOver={(event) => {
                    event.preventDefault();
                    setDropTargetDate(dateKey);
                  }}
                  onDragLeave={() => setDropTargetDate(null)}
                  onDrop={(event) => handleDropOnDate(event, dateKey)}
                  className={`flex h-12 flex-col items-center rounded-xl text-sm tabular-nums transition-colors ${
                    dropTargetDate === dateKey ? 'ring-2 ring-inset ring-zinc-500' : selected ? 'bg-stone-100 dark:bg-zinc-800' : 'hover:bg-stone-50 dark:hover:bg-zinc-800'
                  }`}
                >
                  <span className={`grid size-7 place-items-center rounded-full ${
                    selected ? 'bg-[#111214] font-bold text-white dark:bg-white dark:text-zinc-950'
                      : dateKey === today ? 'font-bold ring-1 ring-inset ring-current'
                      : mode === 'month' && date.getMonth() !== cursorMonth ? 'text-zinc-500 dark:text-zinc-400' : ''
                  }`}>{date.getDate()}</span>
                  {count > 0 && (
                    <span className="flex items-center gap-1 text-xs font-semibold">
                      <span className={`size-1.5 rounded-full ${local.length ? QUADRANT_META[local[0].quadrant].dotClass : 'bg-sky-500'}`} />
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {mode === 'month' ? (
            <div className="hidden grid-cols-7 xl:grid divide-x divide-y divide-zinc-200/70 dark:divide-zinc-800/80">
              {monthCells.map((dateKey) => {
                const d = parseDateKey(dateKey);
                const isCurrentMonth = d.getMonth() === cursorMonth;
                const isToday = dateKey === today;
                const isSelected = dateKey === selectedDate;
                const isDropTarget = dropTargetDate === dateKey;
                const dayTodos = eventsByDate[dateKey] ?? [];
                const dayGcal = googleEventsByDate[dateKey] ?? [];
                const habitSum = getDailyHabitSummary(data.habits, data.habitLogs, dateKey);

                // Merge todos and external Google events cleanly for month cell display (max 3 pills)
                const totalItemsCount = dayTodos.length + dayGcal.length;
                const shownTodos = dayTodos.slice(0, 3);
                const remainingSlots = Math.max(0, 3 - shownTodos.length);
                const shownGcal = dayGcal.slice(0, remainingSlots);

                return (
                  <div
                    key={dateKey}
                    onClick={() => handleDateCellClick(dateKey)}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dropTargetDate !== dateKey) setDropTargetDate(dateKey);
                    }}
                    onDragLeave={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                        setDropTargetDate((prev) => (prev === dateKey ? null : prev));
                      }
                    }}
                    onDrop={(e) => handleDropOnDate(e, dateKey)}
                    className={`min-h-[98px] cursor-pointer p-1.5 transition sm:min-h-[118px] ${
                      isDropTarget
                        ? 'bg-zinc-50/80 ring-2 ring-inset ring-zinc-500 dark:bg-zinc-950/50'
                        : movingItem
                          ? 'hover:bg-zinc-50/60 dark:hover:bg-zinc-950/30'
                          : isSelected
                            ? 'bg-zinc-50/90 ring-1 ring-inset ring-zinc-400 dark:bg-zinc-800/50 dark:ring-zinc-600'
                            : isCurrentMonth
                              ? 'bg-white hover:bg-zinc-50/60 dark:bg-zinc-900 dark:hover:bg-zinc-800/30'
                              : 'bg-zinc-50/50 text-zinc-500 dark:bg-zinc-950/40 dark:text-zinc-400'
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between gap-1">
                      <span
                        className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-semibold ${
                          isToday
                            ? 'bg-[#111214] text-white dark:bg-white dark:text-zinc-950'
                            : isCurrentMonth
                              ? 'text-zinc-700 dark:text-zinc-200'
                              : 'text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        {d.getDate()}
                      </span>

                      {habitSum.completed > 0 && dateKey <= today && (
                        <span
                          title={`습관 ${habitSum.completed}/${habitSum.total} 완료`}
                          className={`rounded-full px-1.5 py-0.2 text-[10px] font-semibold ${
                            habitSum.ratio === 1
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                              : habitSum.completed > 0
                                ? 'bg-amber-100/80 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                                : 'bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400'
                          }`}
                        >
                          {habitSum.completed}/{habitSum.total}
                        </span>
                      )}
                    </div>

                    <div className="space-y-1">
                      {shownTodos.map((ev) => {
                        const meta = QUADRANT_META[ev.quadrant];
                        const todo = ev.todoId ? todoById[ev.todoId] : undefined;
                        return (
                          <div
                            key={ev.id}
                            draggable
                            onDragStart={(e) => {
                              e.stopPropagation();
                              startTodoDrag(e, ev.id);
                            }}
                            onDragEnd={endBlockDrag}
                            onClick={(e) => {
                              if (movingItem) return;
                              e.stopPropagation();
                              setSelectedDate(dateKey);
                              if (todo) onEditTodo(todo);
                            }}
                            title={`${ev.title} (드래그해서 날짜 이동)`}
                            className={`flex cursor-grab items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium transition active:cursor-grabbing ${meta.blockClass} ${
                              ev.completed ? 'opacity-50 line-through' : ''
                            } ${draggingKey === ev.id ? 'opacity-40' : ''}`}
                          >
                            <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${meta.dotClass}`} />
                            {ev.time && (
                              <span className="hidden shrink-0 font-semibold sm:inline">
                                {ev.time}
                              </span>
                            )}
                            <span className="truncate">{ev.title}</span>
                          </div>
                        );
                      })}

                      {shownGcal.map((gev) => (
                        <div
                          key={gev.id}
                          draggable
                          onDragStart={(e) => {
                            e.stopPropagation();
                            startGoogleEventDrag(e, gev.id);
                          }}
                          onDragEnd={endBlockDrag}
                          onClick={(e) => {
                            if (movingItem) return;
                            e.stopPropagation();
                            setSelectedDate(dateKey);
                          }}
                          title={`[Google 캘린더] ${gev.title} (드래그해서 날짜 이동)`}
                          className={`flex cursor-grab items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-1.5 py-0.5 text-[10px] font-medium text-sky-900 transition hover:bg-sky-100/80 active:cursor-grabbing dark:border-sky-800/60 dark:bg-sky-950/50 dark:text-sky-200 ${
                            draggingKey === `${GCAL_DRAG_PREFIX}${gev.id}` ? 'opacity-40' : ''
                          }`}
                        >
                          <span className="shrink-0 text-[9px] font-bold text-sky-600 dark:text-sky-400">
                            G
                          </span>
                          {gev.time && (
                            <span className="hidden shrink-0 font-semibold sm:inline">
                              {gev.time}
                            </span>
                          )}
                          <span className="truncate">{gev.title}</span>
                        </div>
                      ))}

                      {totalItemsCount > 3 && (
                        <div className="px-1 text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
                          +{totalItemsCount - 3}개 더보기
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="hidden grid-cols-7 xl:grid divide-x divide-zinc-200/70 dark:divide-zinc-800/80">
              {weekCells.map((dateKey) => {
                const d = parseDateKey(dateKey);
                const isToday = dateKey === today;
                const isSelected = dateKey === selectedDate;
                const isDropTarget = dropTargetDate === dateKey;
                const dayTodos = eventsByDate[dateKey] ?? [];
                const dayGcal = googleEventsByDate[dateKey] ?? [];
                const habitSum = getDailyHabitSummary(data.habits, data.habitLogs, dateKey);

                return (
                  <div
                    key={dateKey}
                    onClick={() => handleDateCellClick(dateKey)}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dropTargetDate !== dateKey) setDropTargetDate(dateKey);
                    }}
                    onDragLeave={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                        setDropTargetDate((prev) => (prev === dateKey ? null : prev));
                      }
                    }}
                    onDrop={(e) => handleDropOnDate(e, dateKey)}
                    className={`flex min-w-0 min-h-[380px] cursor-pointer flex-col p-2 transition ${
                      isDropTarget
                        ? 'bg-zinc-50/80 ring-2 ring-inset ring-zinc-500 dark:bg-zinc-950/50'
                        : movingItem
                          ? 'hover:bg-zinc-50/60 dark:hover:bg-zinc-950/30'
                          : isSelected
                            ? 'bg-zinc-50/90 ring-1 ring-inset ring-zinc-400 dark:bg-zinc-800/50 dark:ring-zinc-600'
                            : 'bg-white hover:bg-zinc-50/60 dark:bg-zinc-900 dark:hover:bg-zinc-800/30'
                    }`}
                  >
                    <div className="mb-2 flex items-center justify-between border-b border-zinc-100 pb-2 dark:border-zinc-800">
                      <span
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                          isToday ? 'bg-[#111214] text-white dark:bg-white dark:text-zinc-950' : 'text-zinc-700 dark:text-zinc-200'
                        }`}
                      >
                        {d.getDate()}
                      </span>
                      {habitSum.completed > 0 && (
                        <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                          {habitSum.completed}/{habitSum.total}
                        </span>
                      )}
                    </div>

                    <div className="flex-1 space-y-1.5">
                      {dayTodos.map((ev) => {
                        const meta = QUADRANT_META[ev.quadrant];
                        const todo = ev.todoId ? todoById[ev.todoId] : undefined;
                        return (
                          <div
                            key={ev.id}
                            draggable
                            onDragStart={(e) => {
                              e.stopPropagation();
                              startTodoDrag(e, ev.id);
                            }}
                            onDragEnd={endBlockDrag}
                            onClick={(e) => {
                              if (movingItem) return;
                              e.stopPropagation();
                              setSelectedDate(dateKey);
                              if (todo) onEditTodo(todo);
                            }}
                            className={`cursor-grab rounded-lg border p-2 text-xs transition active:cursor-grabbing ${meta.blockClass} ${
                              ev.completed ? 'opacity-50 line-through' : ''
                            } ${draggingKey === ev.id ? 'opacity-40' : ''}`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] font-semibold opacity-80">
                              <span>{meta.code}</span>
                              {ev.time && <span>{ev.time}</span>}
                            </div>
                            <p className="mt-0.5 line-clamp-2 break-words font-medium leading-snug">{ev.title}</p>
                          </div>
                        );
                      })}

                      {dayGcal.map((gev) => (
                        <div
                          key={gev.id}
                          draggable
                          onDragStart={(e) => {
                            e.stopPropagation();
                            startGoogleEventDrag(e, gev.id);
                          }}
                          onDragEnd={endBlockDrag}
                          onClick={(e) => {
                            if (movingItem) return;
                            e.stopPropagation();
                            setSelectedDate(dateKey);
                          }}
                          className={`cursor-grab rounded-lg border border-sky-200 bg-sky-50 p-2 text-xs text-sky-900 transition hover:bg-sky-100/80 active:cursor-grabbing dark:border-sky-800/60 dark:bg-sky-950/50 dark:text-sky-200 ${
                            draggingKey === `${GCAL_DRAG_PREFIX}${gev.id}` ? 'opacity-40' : ''
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] font-semibold text-sky-700 dark:text-sky-400">
                            <span>Google</span>
                            {gev.time && <span>{gev.time}</span>}
                          </div>
                          <p className="mt-0.5 line-clamp-2 break-words font-medium leading-snug">{gev.title}</p>
                        </div>
                      ))}

                      {dayTodos.length === 0 && dayGcal.length === 0 && (
                        <div className="flex h-20 items-center justify-center rounded-lg border border-dashed border-zinc-200/80 text-[10px] text-zinc-400 dark:border-zinc-800">
                          드롭하여 이동
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right Detail Panel + Draggable/Movable Backlog */}
        <aside ref={agendaRef} className="min-w-0 space-y-4">
          <div className="flex flex-col rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-medium text-zinc-600 dark:text-zinc-400">
                  선택한 날짜
                </p>
                <h3 aria-live="polite" className="text-base font-bold">{formatKoreanDate(selectedDate)}</h3>
              </div>
              {selectedDate !== today && (
                <button
                  type="button"
                  onClick={handleJumpToday}
                  className="rounded-lg px-2 py-1 text-[11px] font-medium text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                >
                  오늘로
                </button>
              )}
            </div>

            {/* Selected Date Todos */}
            <div className="mb-4">
              <h4 className="mb-2 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                할 일 ({selectedTodos.length})
              </h4>
              {selectedTodos.length === 0 ? (
                <p className="rounded-xl border border-dashed border-zinc-200 py-4 text-center text-xs text-zinc-400 dark:border-zinc-800">
                  등록된 할 일이 없습니다.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {selectedTodos.map((todo) => {
                    const meta = QUADRANT_META[todo.quadrant];
                    const isMoving = movingItem?.kind === 'todo' && movingItem.id === todo.id;
                    return (
                      <li
                        key={todo.id}
                        draggable
                        onDragStart={(e) => startTodoDrag(e, todo.id)}
                        onDragEnd={endBlockDrag}
                        className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 max-[360px]:flex-wrap transition ${
                          isMoving
                            ? 'border-zinc-500 bg-zinc-50/70 dark:border-zinc-400 dark:bg-zinc-950/40'
                            : 'border-zinc-200/80 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-800/50'
                        }`}
                      >
                        <GripVertical className="hidden h-3.5 w-3.5 shrink-0 cursor-grab text-zinc-300 xl:block dark:text-zinc-600" />
                        <button
                          type="button"
                          onClick={() => toggleTodo(todo.id)}
                          aria-label={`${todo.title} 완료`}
                          aria-pressed={todo.completed}
                          className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded border ${
                            todo.completed
                              ? 'border-[#111214] bg-[#111214] text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-[#111214]'
                              : 'border-zinc-300 bg-white dark:border-zinc-700 dark:bg-zinc-950'
                          }`}
                        >
                          {todo.completed && <Check className="h-3 w-3" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditTodo(todo)}
                          className="min-w-0 flex-1 text-left max-[360px]:basis-3/4"
                        >
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`min-w-0 break-words text-sm font-medium ${
                                todo.completed ? 'text-zinc-400 line-through' : ''
                              }`}
                            >
                              {todo.title}
                            </span>
                            <span
                              className={`shrink-0 rounded px-1 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${meta.badgeClass}`}
                            >
                              {meta.code}
                            </span>
                          </div>
                          {todo.dueTime && (
                            <span className="mt-0.5 inline-flex items-center gap-1 text-xs text-zinc-600 dark:text-zinc-400">
                              <Clock className="h-2.5 w-2.5" />
                              {todo.dueTime}
                            </span>
                          )}
                        </button>
                        <button
                          type="button"
                          title="다른 날짜로 옮기기"
                          onClick={() =>
                            setMovingItem((prev) =>
                              prev?.kind === 'todo' && prev.id === todo.id
                                ? null
                                : { kind: 'todo', id: todo.id, title: todo.title },
                            )
                          }
                          className={`ml-auto inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg px-1.5 py-1 text-xs font-semibold transition ${
                            isMoving
                              ? 'bg-[#111214] text-white dark:bg-white dark:text-zinc-950'
                              : 'text-zinc-500 hover:bg-zinc-200/70 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800'
                          }`}
                        >
                          <ArrowRightLeft className="h-3 w-3" />
                          이동
                        </button>
                        <button
                          type="button"
                          title="날짜 지정 해제"
                          onClick={() => rescheduleTodo(todo.id, undefined)}
                          className="rounded p-1 text-zinc-400 hover:bg-zinc-200/60 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <form onSubmit={handlePanelQuickAdd} className="mb-4 space-y-2">
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={panelTitle}
                  onChange={(e) => setPanelTitle(e.target.value)}
                  placeholder="이 날짜에 할 일 추가..."
                  className="min-w-0 flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs text-zinc-900 outline-none placeholder:text-zinc-500 dark:placeholder:text-zinc-400 focus:border-zinc-500 focus:bg-white dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-zinc-400 dark:focus:bg-zinc-900"
                />
                <button
                  type="submit"
                  aria-label="선택한 날짜에 추가"
                  className="rounded-xl bg-zinc-900 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
              <QuadrantChips value={panelQuadrant} onChange={setPanelQuadrant} compact />
            </form>

            {/* External Google Calendar Events for Selected Date */}
            {isGoogleConnected && (
              <div className="mb-4">
                <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-sky-600 dark:text-sky-400">
                  <CalendarIcon className="h-3.5 w-3.5" />
                  Google 캘린더 일정 ({selectedGoogleEvents.length})
                </h4>
                {selectedGoogleEvents.length === 0 ? (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">이 날짜의 Google 캘린더 일정이 없습니다.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {selectedGoogleEvents.map((gev) => {
                      const isMoving = movingItem?.kind === 'gcal' && movingItem.event.id === gev.id;
                      return (
                        <li
                          key={gev.id}
                          draggable
                          onDragStart={(e) => startGoogleEventDrag(e, gev.id)}
                          onDragEnd={endBlockDrag}
                          className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 max-[360px]:flex-wrap transition ${
                            isMoving
                              ? 'border-sky-500 bg-sky-50/80 dark:border-sky-400 dark:bg-sky-950/40'
                              : 'border-sky-200/80 bg-sky-50/40 dark:border-sky-900/50 dark:bg-sky-950/20'
                          }`}
                        >
                          <span className="shrink-0 rounded bg-sky-100 px-1 py-0.5 text-[10px] font-bold text-sky-700 dark:bg-sky-900/60 dark:text-sky-300">
                            G
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="break-words text-sm font-medium text-zinc-800 dark:text-zinc-100">
                              {gev.title}
                            </p>
                            <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
                              {gev.allDay ? '종일 일정' : gev.time}
                            </p>
                          </div>
                          <button
                            type="button"
                            title="Google 일정 날짜 이동"
                            onClick={() =>
                              setMovingItem((prev) =>
                                prev?.kind === 'gcal' && prev.event.id === gev.id
                                  ? null
                                  : { kind: 'gcal', event: gev, title: gev.title },
                              )
                            }
                            className={`ml-auto inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg px-1.5 py-1 text-xs font-semibold transition ${
                              isMoving
                                ? 'bg-sky-600 text-white'
                                : 'text-sky-700 hover:bg-sky-100 dark:text-sky-300 dark:hover:bg-sky-900/50'
                            }`}
                          >
                            <ArrowRightLeft className="h-3 w-3" />
                            이동
                          </button>
                          {gev.htmlLink && (
                            <a
                              href={gev.htmlLink}
                              target="_blank"
                              rel="noreferrer"
                              title="Google 캘린더에서 열기"
                              className="rounded p-1 text-zinc-400 hover:bg-sky-100 hover:text-sky-700 dark:hover:bg-sky-900/50"
                            >
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}

            {/* Selected Date Habits */}
            <div>
              <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                <Sparkles className="h-3.5 w-3.5 text-emerald-500" />
                습관 체크 ({selectedHabits.length}){selectedDate > today && ' · 당일부터 기록 가능'}
              </h4>
              {selectedHabits.length === 0 ? (
                <p className="text-xs text-zinc-500 dark:text-zinc-400">예정된 습관이 없습니다.</p>
              ) : (
                <ul className="space-y-1.5">
                  {selectedHabits.map((habit) => {
                    const done = isHabitDoneOn(habit.id, selectedDate, data.habitLogs);
                    return (
                      <li key={habit.id}>
                        <button
                          type="button"
                          onClick={() => toggleHabitLog(habit.id, selectedDate)}
                          disabled={selectedDate > today}
                          aria-pressed={done}
                          className={`flex w-full items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-xs transition ${
                            done
                              ? 'border-emerald-200 bg-emerald-50/60 dark:border-emerald-900/50 dark:bg-emerald-950/30'
                              : 'border-zinc-200/80 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-800/50'
                          }`}
                        >
                          <span
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                              done
                                ? 'border-emerald-500 bg-emerald-500 text-white'
                                : 'border-zinc-300 bg-white dark:border-zinc-700 dark:bg-zinc-950'
                            }`}
                          >
                            {done && <Check className="h-3 w-3" />}
                          </span>
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: habit.color }}
                          />
                          <span className={`min-w-0 break-words font-medium ${done ? 'text-zinc-400 line-through' : ''}`}>
                            {habit.title}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = 'move';
              if (!dropOverBacklog) setDropOverBacklog(true);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                setDropOverBacklog(false);
              }
            }}
            onDrop={handleDropOnBacklog}
            className={`rounded-2xl border bg-white p-4 shadow-xs transition dark:bg-zinc-900 ${
              dropOverBacklog
                ? 'border-zinc-500 ring-2 ring-zinc-500/40'
                : 'border-zinc-200/80 dark:border-zinc-800'
            }`}
          >
            <div className="mb-2 flex items-center justify-between">
              <h4 className="text-xs font-semibold">날짜 미지정 할 일 ({unscheduledTodos.length})</h4>
              <span className="text-[10px] text-zinc-400">드래그 또는 이동</span>
            </div>

            {unscheduledTodos.length === 0 ? (
              <p className="rounded-xl border border-dashed border-zinc-200 py-4 text-center text-[11px] text-zinc-400 dark:border-zinc-800">
                모든 미완료 할 일에 날짜가 지정되어 있습니다.
              </p>
            ) : (
              <div className="max-h-56 space-y-1.5 overflow-y-auto pr-0.5">
                {unscheduledTodos.map((todo) => {
                  const meta = QUADRANT_META[todo.quadrant];
                  const isMoving = movingItem?.kind === 'todo' && movingItem.id === todo.id;
                  return (
                    <div
                      key={todo.id}
                      draggable
                      onDragStart={(e) => startTodoDrag(e, todo.id)}
                      onDragEnd={endBlockDrag}
                      className={`flex cursor-grab items-center gap-2 rounded-xl border px-2.5 py-1.5 text-xs transition active:cursor-grabbing ${meta.blockClass} ${
                        draggingKey === todo.id ? 'opacity-40' : ''
                      } ${isMoving ? 'ring-2 ring-zinc-500' : ''}`}
                    >
                      <GripVertical className="hidden h-3.5 w-3.5 shrink-0 opacity-60 sm:block" />
                      <button
                        type="button"
                        onClick={() => onEditTodo(todo)}
                        className="min-w-0 flex-1 break-words text-left font-medium"
                      >
                        {todo.title}
                      </button>
                      <span className="shrink-0 text-[10px] font-bold opacity-75">{meta.code}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setMovingItem((prev) =>
                            prev?.kind === 'todo' && prev.id === todo.id
                              ? null
                              : { kind: 'todo', id: todo.id, title: todo.title },
                          )
                        }
                        className={`inline-flex shrink-0 items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                          isMoving ? 'bg-[#111214] text-white dark:bg-white dark:text-zinc-950' : 'bg-white/70 dark:bg-zinc-900/60'
                        }`}
                      >
                        <ArrowRightLeft className="h-2.5 w-2.5" />
                        배치
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
