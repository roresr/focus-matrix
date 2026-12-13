import { useState } from 'react';
import { AppProvider } from './context/AppContext';
import { TimerProvider } from './context/TimerContext';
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
import { HabitItem, QuadrantId, TodoItem, ViewType } from './types';

function AppShell() {
  const [activeView, setActiveView] = useState<ViewType>('today');

  const [todoModalState, setTodoModalState] = useState<{
    open: boolean;
    todo: TodoItem | null;
    defaultQuadrant: QuadrantId;
    defaultDueDate: string;
  }>({
    open: false,
    todo: null,
    defaultQuadrant: 'q1',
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

  const openNewTodo = (quadrant: QuadrantId = 'q1', dueDate = '') => {
    setTodoModalState({
      open: true,
      todo: null,
      defaultQuadrant: quadrant,
      defaultDueDate: dueDate,
    });
  };

  const openEditTodo = (todo: TodoItem) => {
    setTodoModalState({
      open: true,
      todo,
      defaultQuadrant: todo.quadrant,
      defaultDueDate: todo.dueDate ?? '',
    });
  };

  const openNewHabit = () => {
    setHabitModalState({ open: true, habit: null });
  };

  const openEditHabit = (habit: HabitItem) => {
    setHabitModalState({ open: true, habit });
  };

  return (
    <>
      <SplashScreen />
      <Layout
        activeView={activeView}
        onChangeView={setActiveView}
        onOpenBackup={() => setBackupOpen(true)}
      >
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
        onClose={() => setTodoModalState((prev) => ({ ...prev, open: false }))}
      />

      <HabitModal
        open={habitModalState.open}
        habit={habitModalState.habit}
        onClose={() => setHabitModalState((prev) => ({ ...prev, open: false }))}
      />

      <BackupModal open={backupOpen} onClose={() => setBackupOpen(false)} />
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

