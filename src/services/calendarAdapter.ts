import { compareTodoQuadrant, TodoItem, TodoQuadrant } from '../types';

export interface CalendarEvent {
  id: string;
  source: 'local' | 'external';
  todoId?: string;
  title: string;
  dateKey: string;
  time?: string;
  quadrant: TodoQuadrant;
  completed: boolean;
}

export interface CalendarAdapter {
  providerName: string;
  getEventsForRange: (startDateKey: string, endDateKey: string) => CalendarEvent[];
  moveEventToDate: (eventId: string, targetDateKey: string) => void;
}

export function createLocalCalendarAdapter(
  todos: TodoItem[],
  onRescheduleTodo: (todoId: string, targetDateKey: string) => void,
): CalendarAdapter {
  return {
    providerName: '내장 캘린더',
    getEventsForRange(startDateKey, endDateKey) {
      return todos
        .filter((todo) => todo.dueDate && todo.dueDate >= startDateKey && todo.dueDate <= endDateKey)
        .map((todo) => ({
          id: todo.id,
          source: 'local' as const,
          todoId: todo.id,
          title: todo.title,
          dateKey: todo.dueDate as string,
          time: todo.dueTime,
          quadrant: todo.quadrant,
          completed: todo.completed,
        }))
        .sort((a, b) => {
          if (a.completed !== b.completed) return a.completed ? 1 : -1;
          if (a.time && b.time) return a.time.localeCompare(b.time);
          if (a.time) return -1;
          if (b.time) return 1;
          return compareTodoQuadrant(a.quadrant, b.quadrant);
        });
    },
    moveEventToDate(eventId, targetDateKey) {
      onRescheduleTodo(eventId, targetDateKey);
    },
  };
}
