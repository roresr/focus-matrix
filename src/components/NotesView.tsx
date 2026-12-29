import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckSquare,
  FileText,
  Pin,
  PinOff,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { NOTE_COLORS, NoteColor, NoteItem } from '../types';

function formatNoteDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (sameDay) {
    return date.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
  }
  const sameYear = date.getFullYear() === now.getFullYear();
  return date.toLocaleDateString('ko-KR', {
    ...(sameYear ? {} : { year: 'numeric' }),
    month: 'short',
    day: 'numeric',
  });
}

function getNoteDisplayTitle(note: NoteItem): string {
  if (note.title.trim()) return note.title.trim();
  const firstLine = note.content
    .split('\n')
    .map((line) => line.trim())
    .find(Boolean);
  return firstLine || '제목 없는 메모';
}

function getNotePreview(note: NoteItem): string {
  const lines = note.content
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  if (!note.title.trim()) {
    return lines.slice(1).join(' ') || '내용 없음';
  }
  return lines.join(' ') || '내용 없음';
}

function getNoteColorMeta(color: NoteColor) {
  return NOTE_COLORS.find((c) => c.id === color) ?? NOTE_COLORS[0];
}

interface NotesViewProps {
  initialNoteId?: string | null;
  onConsumeInitialNote?: () => void;
}

export function NotesView({ initialNoteId, onConsumeInitialNote }: NotesViewProps = {}) {
  const { data, addNote, updateNote, deleteNote, deleteNotes, togglePinNote, addTodo, showToast } =
    useApp();
  const [query, setQuery] = useState('');
  const [quickText, setQuickText] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(initialNoteId ?? null);
  const [mobileEditing, setMobileEditing] = useState(Boolean(initialNoteId));
  const [selectionMode, setSelectionMode] = useState(false);
  const [checkedIds, setCheckedIds] = useState<string[]>([]);

  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const contentInputRef = useRef<HTMLTextAreaElement | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const pressOriginRef = useRef<{ x: number; y: number } | null>(null);
  const suppressNextClickRef = useRef<boolean>(false);

  const sortedNotes = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? data.notes.filter(
          (n) => n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q),
        )
      : data.notes;

    return [...filtered].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    });
  }, [data.notes, query]);

  const activeNote = useMemo(
    () => data.notes.find((n) => n.id === selectedId) ?? null,
    [data.notes, selectedId],
  );

  // If opened directly for a specific note (e.g. from Today dashboard), select & open it
  useEffect(() => {
    if (!initialNoteId) return;
    setSelectedId(initialNoteId);
    setMobileEditing(true);
    onConsumeInitialNote?.();
  }, [initialNoteId, onConsumeInitialNote]);

  // On desktop, auto-select the first note if none is selected
  useEffect(() => {
    if (!activeNote && sortedNotes.length > 0 && !mobileEditing) {
      setSelectedId(sortedNotes[0].id);
    }
  }, [activeNote, sortedNotes, mobileEditing]);

  // Exit selection mode on Escape and clean up any pending long-press timer
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && selectionMode) {
        setSelectionMode(false);
        setCheckedIds([]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
      }
    };
  }, [selectionMode]);

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    pressOriginRef.current = null;
  };

  const exitSelectionMode = () => {
    setSelectionMode(false);
    setCheckedIds([]);
  };

  const toggleCheckedId = (id: string) => {
    setCheckedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
      if (next.length === 0) {
        setSelectionMode(false);
      }
      return next;
    });
  };

  const handleCardPointerDown = (noteId: string, e: React.PointerEvent<HTMLButtonElement>) => {
    if (selectionMode) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    clearLongPressTimer();
    pressOriginRef.current = { x: e.clientX, y: e.clientY };
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null;
      suppressNextClickRef.current = true;
      setSelectionMode(true);
      setCheckedIds([noteId]);
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(15);
      }
    }, 450);
  };

  const handleCardPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const origin = pressOriginRef.current;
    if (!origin) return;
    const dx = Math.abs(e.clientX - origin.x);
    const dy = Math.abs(e.clientY - origin.y);
    if (dx > 10 || dy > 10) {
      clearLongPressTimer();
    }
  };

  const handleCardClick = (noteId: string) => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    if (selectionMode) {
      toggleCheckedId(noteId);
      return;
    }
    handleSelectNote(noteId);
  };

  const handleToggleSelectAll = () => {
    const visibleIds = sortedNotes.map((n) => n.id);
    const allSelected = visibleIds.length > 0 && visibleIds.every((id) => checkedIds.includes(id));
    if (allSelected) {
      exitSelectionMode();
    } else {
      setCheckedIds(visibleIds);
    }
  };

  const handleDeleteSelected = () => {
    if (checkedIds.length === 0) return;
    const toDelete = new Set(checkedIds);
    if (selectedId && toDelete.has(selectedId)) {
      const nextRemaining = sortedNotes.find((n) => !toDelete.has(n.id))?.id ?? null;
      setSelectedId(nextRemaining);
      setMobileEditing(false);
    }
    deleteNotes(checkedIds);
    exitSelectionMode();
  };

  const handleCreateNew = () => {
    const created = addNote();
    setSelectedId(created.id);
    setMobileEditing(true);
    window.setTimeout(() => {
      titleInputRef.current?.focus();
    }, 30);
  };

  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickText.trim();
    if (!trimmed) return;
    const created = addNote({ title: '', content: trimmed });
    setQuickText('');
    setSelectedId(created.id);
    showToast('빠른 메모를 저장했어요.');
  };

  const handleSelectNote = (id: string) => {
    setSelectedId(id);
    setMobileEditing(true);
  };

  const handleDeleteNote = (note: NoteItem) => {
    const nextCandidate = sortedNotes.find((n) => n.id !== note.id)?.id ?? null;
    deleteNote(note.id);
    setSelectedId(nextCandidate);
    setMobileEditing(false);
  };

  const handleSendToTodo = (note: NoteItem) => {
    const title = getNoteDisplayTitle(note);
    if (title === '제목 없는 메모' && !note.content.trim()) {
      showToast('할일로 보낼 메모 내용을 먼저 입력해 주세요.');
      return;
    }
    const memoBody = note.title.trim() ? note.content.trim() : undefined;
    addTodo({
      title,
      memo: memoBody,
      quadrant: 'unassigned',
    });
    showToast('메모를 할일(미정)로 보냈어요.');
  };

  const activeColorMeta = activeNote ? getNoteColorMeta(activeNote.color) : NOTE_COLORS[0];

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold tracking-tight sm:text-2xl">메모장</h2>
            <span className="rounded-full bg-zinc-200/80 px-2 py-0.5 text-xs font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
              {data.notes.length}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            떠오르는 아이디어를 빠르게 적고 모든 기기에서 구글 드라이브로 동기화하세요.
          </p>
        </div>
        <button
          type="button"
          onClick={handleCreateNew}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#111214] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-zinc-800 active:scale-[0.98] dark:bg-zinc-100 dark:text-[#111214] dark:hover:bg-zinc-200"
        >
          <Plus className="h-4 w-4" />새 메모
        </button>
      </div>

      {/* Main Split View */}
      <div className="grid gap-4 lg:grid-cols-[330px_1fr] lg:items-start">
        {/* Left: Quick Add + Search + Note List */}
        <div className={`space-y-3 ${mobileEditing ? 'hidden lg:block' : 'block'}`}>
          {/* Quick Capture */}
          <form onSubmit={handleQuickAdd} className="flex gap-2">
            <input
              type="text"
              value={quickText}
              onChange={(e) => setQuickText(e.target.value)}
              placeholder="빠른 한 줄 메모 입력 후 Enter..."
              className="w-full rounded-xl border border-stone-200 bg-white px-3.5 py-2.5 text-sm text-zinc-900 outline-none placeholder:text-zinc-400 focus:border-[#111214] dark:border-zinc-800 dark:bg-[#141519] dark:text-zinc-100 dark:focus:border-zinc-300"
            />
            <button
              type="submit"
              disabled={!quickText.trim()}
              className="shrink-0 rounded-xl bg-zinc-900 px-3.5 py-2.5 text-xs font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-40 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
            >
              저장
            </button>
          </form>

          {/* Search */}
          {data.notes.length > 0 && (
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="메모 검색..."
                className="w-full rounded-xl border border-stone-200/80 bg-white/80 py-2 pr-8 pl-8 text-xs text-zinc-900 outline-none placeholder:text-zinc-400 focus:border-[#111214] dark:border-zinc-800 dark:bg-[#141519]/80 dark:text-zinc-100 dark:focus:border-zinc-300"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="검색어 지우기"
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-0.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Selection Mode Action Bar */}
          {selectionMode && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-stone-300 bg-stone-100/90 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800/80">
              <div className="flex items-center gap-2">
                <span className="font-bold text-[#111214] dark:text-zinc-100">
                  {checkedIds.length}개 선택
                </span>
                <button
                  type="button"
                  onClick={handleToggleSelectAll}
                  className="rounded-lg px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-stone-200/70 dark:text-zinc-300 dark:hover:bg-zinc-700"
                >
                  {sortedNotes.length > 0 && sortedNotes.every((n) => checkedIds.includes(n.id))
                    ? '전체 해제'
                    : '전체 선택'}
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={exitSelectionMode}
                  className="rounded-lg px-2 py-1 text-[11px] font-medium text-zinc-600 hover:bg-white/70 dark:text-zinc-300 dark:hover:bg-zinc-800"
                >
                  취소
                </button>
                <button
                  type="button"
                  disabled={checkedIds.length === 0}
                  onClick={handleDeleteSelected}
                  className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-rose-500 disabled:opacity-40"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  삭제
                </button>
              </div>
            </div>
          )}

          {/* Notes List */}
          {sortedNotes.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-300 bg-white/60 px-5 py-10 text-center dark:border-zinc-800 dark:bg-zinc-900/40">
              <FileText className="mx-auto mb-2.5 h-8 w-8 text-zinc-300 dark:text-zinc-700" />
              <p className="text-sm font-medium text-zinc-600 dark:text-zinc-300">
                {query ? '검색 결과가 없습니다.' : '아직 작성된 메모가 없어요.'}
              </p>
              <p className="mt-1 text-xs text-zinc-400 dark:text-zinc-500">
                {query
                  ? '다른 키워드로 검색해 보세요.'
                  : '위 입력창에 바로 적거나 [새 메모]를 눌러 시작해 보세요.'}
              </p>
            </div>
          ) : (
            <div className="space-y-2 lg:max-h-[calc(100vh-16rem)] lg:overflow-y-auto lg:pr-1">
              {sortedNotes.map((note) => {
                const isSelected = !selectionMode && activeNote?.id === note.id;
                const isChecked = selectionMode && checkedIds.includes(note.id);
                const colorMeta = getNoteColorMeta(note.color);
                return (
                  <button
                    key={note.id}
                    type="button"
                    onPointerDown={(e) => handleCardPointerDown(note.id, e)}
                    onPointerMove={handleCardPointerMove}
                    onPointerUp={clearLongPressTimer}
                    onPointerCancel={clearLongPressTimer}
                    onPointerLeave={clearLongPressTimer}
                    onContextMenu={(e) => e.preventDefault()}
                    onClick={() => handleCardClick(note.id)}
                    className={`w-full select-none rounded-2xl border p-3.5 text-left transition ${
                      colorMeta.cardClass
                    } ${
                      isChecked
                        ? 'border-[#111214] ring-2 ring-zinc-900/70 dark:border-zinc-200 dark:ring-zinc-100/70'
                        : isSelected
                          ? 'ring-2 ring-zinc-900/70 dark:ring-zinc-100/70'
                          : 'hover:border-zinc-300 dark:hover:border-zinc-700'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      {selectionMode && (
                        <span
                          className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition ${
                            isChecked
                              ? 'border-[#111214] bg-[#111214] text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-[#111214]'
                              : 'border-zinc-300 bg-white dark:border-zinc-600 dark:bg-zinc-900'
                          }`}
                        >
                          {isChecked && <Check className="h-3 w-3 stroke-[3]" />}
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-1.5">
                            {note.pinned && (
                              <Pin className="h-3.5 w-3.5 shrink-0 text-zinc-500 dark:text-zinc-400" />
                            )}
                            <h3 className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                              {getNoteDisplayTitle(note)}
                            </h3>
                          </div>
                          <span className="shrink-0 text-[11px] text-zinc-400 dark:text-zinc-500">
                            {formatNoteDate(note.updatedAt)}
                          </span>
                        </div>
                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
                          {getNotePreview(note)}
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Note Editor */}
        <div className={`${mobileEditing ? 'block' : 'hidden lg:block'}`}>
          {activeNote ? (
            <div
              className={`flex min-h-[62vh] flex-col rounded-2xl border p-4 shadow-xs sm:p-5 ${activeColorMeta.cardClass}`}
            >
              {/* Editor Toolbar */}
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200/70 pb-3 dark:border-zinc-800">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setMobileEditing(false)}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-100 lg:hidden dark:text-zinc-300 dark:hover:bg-zinc-800"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    목록
                  </button>

                  {/* Color Dots */}
                  <div className="flex items-center gap-1.5">
                    {NOTE_COLORS.map((c) => {
                      const active = activeNote.color === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          title={c.label}
                          aria-label={`${c.label} 색상`}
                          onClick={() => updateNote(activeNote.id, { color: c.id })}
                          className={`h-4 w-4 rounded-full transition ${c.dotClass} ${
                            active
                              ? 'scale-110 ring-2 ring-zinc-900 ring-offset-2 dark:ring-zinc-100 dark:ring-offset-zinc-900'
                              : 'opacity-65 hover:opacity-100'
                          }`}
                        />
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleSendToTodo(activeNote)}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white/80 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    <CheckSquare className="h-3.5 w-3.5 text-zinc-700 dark:text-zinc-300" />
                    할일로 보내기
                  </button>
                  <button
                    type="button"
                    onClick={() => togglePinNote(activeNote.id)}
                    title={activeNote.pinned ? '고정 해제' : '상단 고정'}
                    aria-label={activeNote.pinned ? '고정 해제' : '상단 고정'}
                    className={`rounded-lg p-1.5 transition ${
                      activeNote.pinned
                        ? 'bg-[#111214] text-white dark:bg-zinc-100 dark:text-[#111214]'
                        : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {activeNote.pinned ? (
                      <PinOff className="h-4 w-4" />
                    ) : (
                      <Pin className="h-4 w-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteNote(activeNote)}
                    title="메모 삭제"
                    aria-label="메모 삭제"
                    className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Title */}
              <input
                ref={titleInputRef}
                type="text"
                value={activeNote.title}
                onChange={(e) => updateNote(activeNote.id, { title: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    contentInputRef.current?.focus();
                  }
                }}
                placeholder="제목 (선택)"
                className="mb-3 w-full bg-transparent text-lg font-bold tracking-tight text-zinc-900 outline-none placeholder:text-zinc-400 dark:text-zinc-100 dark:placeholder:text-zinc-600"
              />

              {/* Body */}
              <textarea
                ref={contentInputRef}
                value={activeNote.content}
                onChange={(e) => updateNote(activeNote.id, { content: e.target.value })}
                placeholder="여기에 자유롭게 메모를 작성하세요..."
                className="min-h-[42vh] w-full flex-1 resize-none bg-transparent text-sm leading-relaxed text-zinc-800 outline-none placeholder:text-zinc-400 dark:text-zinc-200 dark:placeholder:text-zinc-600"
              />

              {/* Footer Meta */}
              <div className="mt-3 flex items-center justify-between border-t border-zinc-200/70 pt-2.5 text-[11px] text-zinc-400 dark:border-zinc-800 dark:text-zinc-500">
                <span>최근 수정 · {formatNoteDate(activeNote.updatedAt)}</span>
                <span>{activeNote.content.length.toLocaleString()}자 · 자동 저장됨</span>
              </div>
            </div>
          ) : (
            <div className="flex min-h-[55vh] flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-300 bg-white/50 p-8 text-center dark:border-zinc-800 dark:bg-zinc-900/30">
              <FileText className="mb-3 h-10 w-10 text-zinc-300 dark:text-zinc-700" />
              <p className="text-sm font-semibold text-zinc-600 dark:text-zinc-300">
                선택된 메모가 없습니다
              </p>
              <p className="mt-1 text-xs text-zinc-400 dark:text-zinc-500">
                왼쪽에서 메모를 선택하거나 새 메모를 만들어 보세요.
              </p>
              <button
                type="button"
                onClick={handleCreateNew}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#111214] px-4 py-2 text-xs font-semibold text-white transition hover:bg-zinc-800 dark:bg-zinc-100 dark:text-[#111214] dark:hover:bg-zinc-200"
              >
                <Plus className="h-4 w-4" />새 메모 만들기
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
