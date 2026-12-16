import { QUADRANT_META, TodoQuadrant } from '../types';

interface QuadrantChipsProps {
  value: TodoQuadrant;
  onChange: (next: TodoQuadrant) => void;
  compact?: boolean;
}

export function QuadrantChips({ value, onChange, compact = false }: QuadrantChipsProps) {
  const isImportant = value === 'q1' || value === 'q2';
  const isUrgent = value === 'q1' || value === 'q3';
  const isNeither = value === 'q4';

  const toggleImportant = () => {
    const nextImportant = !isImportant;
    const nextUrgent = isNeither ? false : isUrgent;
    if (nextImportant && nextUrgent) onChange('q1');
    else if (nextImportant) onChange('q2');
    else if (nextUrgent) onChange('q3');
    else onChange('unassigned');
  };

  const toggleUrgent = () => {
    const nextUrgent = !isUrgent;
    const nextImportant = isNeither ? false : isImportant;
    if (nextImportant && nextUrgent) onChange('q1');
    else if (nextImportant) onChange('q2');
    else if (nextUrgent) onChange('q3');
    else onChange('unassigned');
  };

  const toggleNeither = () => {
    onChange(isNeither ? 'unassigned' : 'q4');
  };

  const meta = QUADRANT_META[value];
  const padClass = compact ? 'px-2.5 py-1 text-[11px] min-h-[30px]' : 'px-3 py-1.5 text-xs min-h-[34px]';

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        aria-pressed={isImportant}
        onClick={toggleImportant}
        className={`inline-flex items-center rounded-lg border font-medium transition active:scale-95 ${padClass} ${
          isImportant
            ? 'border-indigo-500 bg-indigo-600 text-white shadow-xs dark:border-indigo-400 dark:bg-indigo-500'
            : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800'
        }`}
      >
        중요함
      </button>

      <button
        type="button"
        aria-pressed={isUrgent}
        onClick={toggleUrgent}
        className={`inline-flex items-center rounded-lg border font-medium transition active:scale-95 ${padClass} ${
          isUrgent
            ? 'border-rose-500 bg-rose-600 text-white shadow-xs dark:border-rose-400 dark:bg-rose-500'
            : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800'
        }`}
      >
        급함
      </button>

      <button
        type="button"
        aria-pressed={isNeither}
        onClick={toggleNeither}
        className={`inline-flex items-center rounded-lg border font-medium transition active:scale-95 ${padClass} ${
          isNeither
            ? 'border-zinc-700 bg-zinc-800 text-white shadow-xs dark:border-zinc-300 dark:bg-zinc-200 dark:text-zinc-900'
            : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800'
        }`}
      >
        둘 다 아님
      </button>

      <span
        className={`ml-auto inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${meta.badgeClass}`}
      >
        <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
        {value === 'unassigned' ? '미정 (미선택)' : `${meta.code} · ${meta.shortLabel}`}
      </span>
    </div>
  );
}
