import { useCallback, useEffect, useRef, useState } from 'react';
import { AppProvider } from './context/AppContext';
import { TimerProvider, useTimer } from './context/TimerContext';
import { BackupModal } from './components/BackupModal';
import { CalendarView } from './components/CalendarView';
import { FocusTimerModal } from './components/FocusTimerModal';
import { HabitModal } from './components/HabitModal';
import { HabitsView } from './components/HabitsView';
import { Layout } from './components/Layout';
import { MatrixView } from './components/MatrixView';
import { SplashScreen } from './components/SplashScreen';
import { TodayView } from './components/TodayView';
import { TodoModal } from './components/TodoModal';
import { HabitItem, TodoItem, TodoQuadrant, ViewType } from './types';

type OverlayName = 'todo' | 'habit' | 'backup' | 'timer';

interface HistoryEntryState {
  fm: true;
  view: ViewType;
  overlay: OverlayName | null;
}

const VALID_VIEWS: ViewType[] = ['today', 'matrix', 'habits', 'calendar'];

function isValidView(v: unknown): v is ViewType {
  return typeof v === 'string' && VALID_VIEWS.includes(v as ViewType);
}

function AppShell() {
  const { modalOpen: timerModalOpen, closeTimerModal } = useTimer();
  const [activeView, setActiveView] = useState<ViewType>('today');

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
  const closedByPopRef = useRef(false);
  const prevTimerOpenRef = useRef(timerModalOpen);

  const latestRef = useRef({
    activeView,
    todoOpen: todoModalState.open,
    habitOpen: habitModalState.open,
    backupOpen,
    timerModalOpen,
  });
  latestRef.current = {
    activeView,
    todoOpen: todoModalState.open,
    habitOpen: habitModalState.open,
    backupOpen,
    timerModalOpen,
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

  // Synchronize timerModalOpen (which lives in TimerContext) with browser history
  useEffect(() => {
    const wasOpen = prevTimerOpenRef.current;
    prevTimerOpenRef.current = timerModalOpen;

    if (!wasOpen && timerModalOpen) {
      pushHistory(latestRef.current.activeView, 'timer');
    } else if (wasOpen && !timerModalOpen) {
      if (closedByPopRef.current) {
        closedByPopRef.current = false;
      } else {
        popOverlayHistoryIfTop('timer');
      }
    }
  }, [timerModalOpen, pushHistory, popOverlayHistoryIfTop]);

  // Handle hardware/browser Back button without accidentally exiting the app
  useEffect(() => {
    const onPopState = (event: PopStateEvent) => {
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
      if (cur.timerModalOpen) {
        closedByPopRef.current = true;
        closeTimerModal();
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
  }, [closeTimerModal]);

  const handleChangeView = useCallback(
    (nextView: ViewType) => {
      if (nextView === latestRef.current.activeView) return;
      setActiveView(nextView);
      pushHistory(nextView, null);
    },
    [pushHistory],
  );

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

  return (
    <>
      <SplashScreen />
      <Layout activeView={activeView} onChangeView={handleChangeView} onOpenBackup={openBackup}>
        {activeView === 'today' && (
          <TodayView onEditTodo={openEditTodo} onOpenNewHabit={openNewHabit} />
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
      </Layout>

      <TodoModal
        open={todoModalState.open}
        todo={todoModalState.todo}
        defaultQuadrant={todoModalState.defaultQuadrant}
        defaultDueDate={todoModalState.defaultDueDate}
        onClose={closeTodoModal}
      />

      <HabitModal
        open={habitModalState.open}
        habit={habitModalState.habit}
        onClose={closeHabitModal}
      />

      <BackupModal open={backupOpen} onClose={closeBackup} />
      <FocusTimerModal />
    </>
  );
}

export function App() {
  return (
    <AppProvider>
      <TimerProvider>
        <AppShell />
      </TimerProvider>
    </AppProvider>
  );
}

export default App;
