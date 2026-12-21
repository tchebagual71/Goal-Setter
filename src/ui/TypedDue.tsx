/** Typed dates: "Call dentist tomorrow 3pm" is offered as a removable chip, never applied silently. */
import { useMemo, useState } from 'react';
import { now, todayKey } from '../core/time';
import { describeDue, parseDuePhrase, type ParsedDue } from '../quests';
import { Icon } from './icons';

export interface TypedDue {
  /** The date found in the title, unless the player removed the chip for exactly these words. */
  parsed: ParsedDue | null;
  /** Remove the chip: the words stay in the title and no date is taken from them. */
  dismiss: () => void;
}

/**
 * Watches a title for a trailing / leading date phrase. Removing the chip is remembered for that phrase only,
 * so typing a different date offers a new chip.
 */
export function useTypedDue(title: string, active = true): TypedDue {
  const [dismissed, setDismissed] = useState<string | null>(null);
  const found = useMemo(() => (active ? parseDuePhrase(title, now()) : null), [title, active]);
  const key = found ? found.phrase.toLowerCase() : null;
  return {
    parsed: found && key !== dismissed ? found : null,
    dismiss: () => setDismissed(key)
  };
}

/** "Tomorrow · 3:00 pm ✕": what was understood from the title. One tap (or Enter) removes it. */
export function TypedDueChip({ parsed, onRemove, testId }: { parsed: ParsedDue; onRemove: () => void; testId: string }) {
  const label = describeDue(parsed.dueDate, parsed.dueTime, todayKey());
  return (
    <div className="td-row" data-testid={`${testId}-row`}>
      <button
        type="button"
        className="td-chip"
        data-testid={testId}
        data-due-date={parsed.dueDate}
        data-due-time={parsed.dueTime ?? ''}
        aria-label={`Due ${label}, read from “${parsed.phrase}”. Remove and keep the words in the name`}
        title="Remove: keep the words in the name"
        onClick={onRemove}
      >
        <Icon name="calendar" size={16} />
        <span className="td-chip__label">{label}</span>
        <span className="td-chip__x" aria-hidden="true">
          <Icon name="close" size={14} />
        </span>
      </button>
      <span className="td-hint" aria-hidden="true">
        from “{parsed.phrase}”
      </span>
    </div>
  );
}
