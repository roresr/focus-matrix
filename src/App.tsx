import { useCallback, useEffect, useRef, useState } from 'react';
import { AppProvider } from './context/AppContext';
import { BackupModal } from './components/BackupModal';
import { CalendarView } from './components/CalendarView';
import { HabitModal } from './components/HabitModal';
import { HabitsView } from './components/HabitsView';
import { Layout } from './components/Layout';
import { LegalPage } from './components/LegalPage';
import { MatrixView } from './components/MatrixView';
import { NotesView } from './components/NotesView';
import { SplashScreen } from './components/SplashScreen';
import { TodayView } from './components/TodayView';
import { TodoModal } from './components/TodoModal';
import { HabitItem, TodoItem, TodoQuadrant, ViewType } from './types';

type OverlayName = 'todo' | 'habit' | 'backup';

interface HistoryEntryState {
  fm: true;
  view: ViewType;
  overlay: OverlayName | null;
}

const VALID_VIEWS: ViewType[] = ['today', 'matrix', 'habits', 'calendar', 'notes'];

function isValidView(v: unknown): v is ViewType {
  return typeof v === 'string' && VALID_VIEWS.includes(v as ViewType);
}

function getInitialViewFromUrl(): ViewType {
  if (typeof window === 'undefined') return 'today';
  const params = new URLSearchParams(window.location.search);
  const v = params.get('view');
  if (isValidView(v)) {
    params.delete('view');
    const nextQuery = params.toString();
    const nextUrl =
      window.location.pathname + (nextQuery ? `?${nextQuery}` : '') + window.location.hash;
    window.history.replaceState(null, '', nextUrl);
    return v;
  }
  return 'today';
}

function getLegalRouteFromPathname(): 'privacy' | 'terms' | null {
  if (typeof window === 'undefined') return null;
  const path = window.location.pathname.replace(/\/+$/, '');
  if (path === '/privacy') return 'privacy';
  if (path === '/terms') return 'terms';
  return null;
}

function AppShell() {
  const [legalRoute, setLegalRoute] = useState<'privacy' | 'terms' | null>(() =>
    getLegalRouteFromPathname(),
  );
  const [activeView, setActiveView] = useState<ViewType>(() => getInitialViewFromUrl());
  const [pendingNoteId, setPendingNoteId] = useState<string | null>(null);

  const [todoModalState, setTodoModalState] = useState<{
    open: boolean;
    todo: TodoItem | null;
    defaultQuadrant: TodoQuadrant;
    defaultDueDate: string;
  }>({
    open: false,
    todo: null,
    defaultQuadrant: 'unassigned',
    defaultDueDate: '',
  });

  const [habitModalState, setHabitModalState] = useState<{
    open: boolean;
    habit: HabitItem | null;
  }>({
    open: false,
    habit: null,
  });

  const [backupOpen, setBackupOpen] = useState(false);

  const ignoringPopRef = useRef(false);

  const latestRef = useRef({
    activeView,
    todoOpen: todoModalState.open,
    habitOpen: habitModalState.open,
    backupOpen,
  });
  latestRef.current = {
    activeView,
    todoOpen: todoModalState.open,
    habitOpen: habitModalState.open,
    backupOpen,
  };

  // Initialize base history entry so mobile Back button navigates within the app
  useEffect(() => {
    const current = window.history.state as Partial<HistoryEntryState> | null;
    if (!current?.fm) {
      const base: HistoryEntryState = { fm: true, view: 'today', overlay: null };
      window.history.replaceState(base, '');
    }
  }, []);

  const pushHistory = useCallback((view: ViewType, overlay: OverlayName | null) => {
    const cur = window.history.state as Partial<HistoryEntryState> | null;
    if (cur?.fm && cur.view === view && cur.overlay === overlay) return;
    const entry: HistoryEntryState = { fm: true, view, overlay };
    window.history.pushState(entry, '');
  }, []);

  const popOverlayHistoryIfTop = useCallback((overlay: OverlayName) => {
    const cur = window.history.state as Partial<HistoryEntryState> | null;
    if (cur?.fm && cur.overlay === overlay) {
      ignoringPopRef.current = true;
      window.history.back();
    }
  }, []);

  // Handle hardware/browser Back button without accidentally exiting the app
  useEffect(() => {
    const onPopState = (event: PopStateEvent) => {
      const nextLegal = getLegalRouteFromPathname();
      setLegalRoute(nextLegal);
      if (nextLegal) return;

      if (ignoringPopRef.current) {
        ignoringPopRef.current = false;
        return;
      }

      const cur = latestRef.current;
      if (cur.backupOpen) {
        setBackupOpen(false);
        return;
      }
      if (cur.habitOpen) {
        setHabitModalState((prev) => ({ ...prev, open: false }));
        return;
      }
      if (cur.todoOpen) {
        setTodoModalState((prev) => ({ ...prev, open: false }));
        return;
      }

      const state = event.state as Partial<HistoryEntryState> | null;
      if (state?.fm && isValidView(state.view)) {
        setActiveView(state.view);
      } else if (cur.activeView !== 'today') {
        setActiveView('today');
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleChangeView = useCallback(
    (nextView: ViewType) => {
      if (nextView === latestRef.current.activeView) return;
      setActiveView(nextView);
      pushHistory(nextView, null);
    },
    [pushHistory],
  );

  const handleOpenNotes = useCallback(
    (noteId?: string) => {
      setPendingNoteId(noteId ?? null);
      if (latestRef.current.activeView !== 'notes') {
        setActiveView('notes');
        pushHistory('notes', null);
      }
    },
    [pushHistory],
  );

  const handleConsumePendingNote = useCallback(() => {
    setPendingNoteId(null);
  }, []);

  const openNewTodo = useCallback(
    (quadrant: TodoQuadrant = 'unassigned', dueDate = '') => {
      setTodoModalState({
        open: true,
        todo: null,
        defaultQuadrant: quadrant,
        defaultDueDate: dueDate,
      });
      pushHistory(latestRef.current.activeView, 'todo');
    },
    [pushHistory],
  );

  const openEditTodo = useCallback(
    (todo: TodoItem) => {
      setTodoModalState({
        open: true,
        todo,
        defaultQuadrant: todo.quadrant,
        defaultDueDate: todo.dueDate ?? '',
      });
      pushHistory(latestRef.current.activeView, 'todo');
    },
    [pushHistory],
  );

  const closeTodoModal = useCallback(() => {
    setTodoModalState((prev) => ({ ...prev, open: false }));
    popOverlayHistoryIfTop('todo');
  }, [popOverlayHistoryIfTop]);

  const openNewHabit = useCallback(() => {
    setHabitModalState({ open: true, habit: null });
    pushHistory(latestRef.current.activeView, 'habit');
  }, [pushHistory]);

  const openEditHabit = useCallback(
    (habit: HabitItem) => {
      setHabitModalState({ open: true, habit });
      pushHistory(latestRef.current.activeView, 'habit');
    },
    [pushHistory],
  );

  const closeHabitModal = useCallback(() => {
    setHabitModalState((prev) => ({ ...prev, open: false }));
    popOverlayHistoryIfTop('habit');
  }, [popOverlayHistoryIfTop]);

  const openBackup = useCallback(() => {
    setBackupOpen(true);
    pushHistory(latestRef.current.activeView, 'backup');
  }, [pushHistory]);

  const closeBackup = useCallback(() => {
    setBackupOpen(false);
    popOverlayHistoryIfTop('backup');
  }, [popOverlayHistoryIfTop]);

  if (legalRoute) {
    return (
      <LegalPage
        type={legalRoute}
        onBack={() => {
          window.history.pushState({ fm: true, view: activeView, overlay: null }, '', '/');
          setLegalRoute(null);
        }}
      />
    );
  }

  return (
    <>
      <SplashScreen />
      <Layout activeView={activeView} onChangeView={handleChangeView} onOpenBackup={openBackup}>
        {activeView === 'today' && (
          <TodayView
            onEditTodo={openEditTodo}
            onOpenNewHabit={openNewHabit}
            onOpenNotes={handleOpenNotes}
          />
        )}
        {activeView === 'matrix' && (
          <MatrixView onNewTodo={(q) => openNewTodo(q)} onEditTodo={openEditTodo} />
        )}
        {activeView === 'habits' && (
          <HabitsView onNewHabit={openNewHabit} onEditHabit={openEditHabit} />
        )}
        {activeView === 'calendar' && (
          <CalendarView
            onNewTodo={(q, dateKey) => openNewTodo(q, dateKey)}
            onEditTodo={openEditTodo}
          />
        )}
        {activeView === 'notes' && (
          <NotesView
            initialNoteId={pendingNoteId}
            onConsumeInitialNote={handleConsumePendingNote}
          />
        )}
      </Layout>

      {todoModalState.open && (
        <TodoModal
          open
          todo={todoModalState.todo}
          defaultQuadrant={todoModalState.defaultQuadrant}
          defaultDueDate={todoModalState.defaultDueDate}
          onClose={closeTodoModal}
        />
      )}

      <HabitModal
        open={habitModalState.open}
        habit={habitModalState.habit}
        onClose={closeHabitModal}
      />

      <BackupModal open={backupOpen} onClose={closeBackup} />
    </>
  );
}

export function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}

export default App;
