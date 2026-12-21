import { weekdayOf } from '../core/time';
import { addMonthsClamped, describeRecurrence, nextDueDate, nextOccurrenceDue, spawnRecurrence } from './recurrence';
import { cleanRecurrence } from './sanitize';

// 2024-01-01 is a Monday.
describe('nextDueDate', () => {
  it('sanity: calendar anchor', () => {
    expect(weekdayOf('2024-01-01')).toBe(1);
  });

  it('daily, every N days, across month/year ends', () => {
    expect(nextDueDate({ kind: 'daily', interval: 1 }, '2024-01-01')).toBe('2024-01-02');
    expect(nextDueDate({ kind: 'daily', interval: 3 }, '2024-01-30')).toBe('2024-02-02');
    expect(nextDueDate({ kind: 'daily', interval: 1 }, '2024-12-31')).toBe('2025-01-01');
  });

  it('invalid interval falls back to 1', () => {
    expect(nextDueDate({ kind: 'daily', interval: 0 }, '2024-01-01')).toBe('2024-01-02');
    expect(nextDueDate({ kind: 'daily', interval: Number.NaN }, '2024-01-01')).toBe('2024-01-02');
  });

  it('weekdays skips the weekend', () => {
    expect(nextDueDate({ kind: 'weekdays', interval: 1 }, '2024-01-01')).toBe('2024-01-02'); // Mon -> Tue
    expect(nextDueDate({ kind: 'weekdays', interval: 1 }, '2024-01-05')).toBe('2024-01-08'); // Fri -> Mon
    expect(nextDueDate({ kind: 'weekdays', interval: 1 }, '2024-01-06')).toBe('2024-01-08'); // Sat -> Mon
  });

  it('weekly with no days repeats on the same weekday every N weeks', () => {
    expect(nextDueDate({ kind: 'weekly', interval: 1 }, '2024-01-03')).toBe('2024-01-10');
    expect(nextDueDate({ kind: 'weekly', interval: 2 }, '2024-01-03')).toBe('2024-01-17');
  });

  it('weekly on multiple days picks the next listed day in the same week', () => {
    const rec = { kind: 'weekly' as const, interval: 1, daysOfWeek: [4, 1] }; // Mon, Thu
    expect(nextDueDate(rec, '2024-01-01')).toBe('2024-01-04'); // Mon -> Thu
    expect(nextDueDate(rec, '2024-01-04')).toBe('2024-01-08'); // Thu -> next Mon
    expect(nextDueDate(rec, '2024-01-02')).toBe('2024-01-04'); // Tue -> Thu
  });

  it('weekly interval applies only when the week wraps', () => {
    const rec = { kind: 'weekly' as const, interval: 2, daysOfWeek: [1, 4] };
    expect(nextDueDate(rec, '2024-01-01')).toBe('2024-01-04'); // same week
    expect(nextDueDate(rec, '2024-01-04')).toBe('2024-01-15'); // skip a week
    const sun = { kind: 'weekly' as const, interval: 1, daysOfWeek: [0] };
    expect(nextDueDate(sun, '2024-01-07')).toBe('2024-01-14');
  });

  it('monthly, every N months, clamped to month end', () => {
    expect(nextDueDate({ kind: 'monthly', interval: 1 }, '2024-01-15')).toBe('2024-02-15');
    expect(nextDueDate({ kind: 'monthly', interval: 1 }, '2024-01-31')).toBe('2024-02-29'); // leap year
    expect(nextDueDate({ kind: 'monthly', interval: 1 }, '2023-01-31')).toBe('2023-02-28');
    expect(nextDueDate({ kind: 'monthly', interval: 3 }, '2024-11-30')).toBe('2025-02-28');
    expect(nextDueDate({ kind: 'monthly', interval: 12 }, '2024-02-29')).toBe('2025-02-28');
    expect(addMonthsClamped('2024-12-10', 1)).toBe('2025-01-10');
  });
});

describe('nextOccurrenceDue', () => {
  const daily = { kind: 'daily' as const, interval: 1 };

  it('uses the due date when it is today or in the future', () => {
    expect(nextOccurrenceDue({ recurrence: daily, dueDate: '2024-01-10' }, '2024-01-10')).toBe('2024-01-11');
    expect(nextOccurrenceDue({ recurrence: { kind: 'weekly', interval: 1 }, dueDate: '2024-01-12' }, '2024-01-10')).toBe('2024-01-19');
  });

  it('uses today when the task had no due date', () => {
    expect(nextOccurrenceDue({ recurrence: daily, dueDate: null }, '2024-01-10')).toBe('2024-01-11');
  });

  it('uses today when the task was overdue, result strictly after today', () => {
    expect(nextOccurrenceDue({ recurrence: daily, dueDate: '2024-01-01' }, '2024-01-10')).toBe('2024-01-11');
    expect(nextOccurrenceDue({ recurrence: { kind: 'monthly', interval: 1 }, dueDate: '2023-12-31' }, '2024-01-10')).toBe('2024-02-10');
  });

  it('returns null for non-recurring tasks', () => {
    expect(nextOccurrenceDue({ recurrence: null, dueDate: null }, '2024-01-10')).toBeNull();
  });
});

describe('describeRecurrence', () => {
  it('reads naturally', () => {
    expect(describeRecurrence({ kind: 'daily', interval: 1 })).toBe('Every day');
    expect(describeRecurrence({ kind: 'daily', interval: 3 })).toBe('Every 3 days');
    expect(describeRecurrence({ kind: 'weekdays', interval: 1 })).toBe('Every weekday');
    expect(describeRecurrence({ kind: 'weekly', interval: 2, daysOfWeek: [4, 1] })).toBe('Every 2 weeks on Mon, Thu');
    expect(describeRecurrence({ kind: 'monthly', interval: 1 })).toBe('Every month');
  });
});

describe('monthly on the 31st (regression: drifted to the 28th after February)', () => {
  it('keeps the intended day of month across short months', () => {
    let task = { recurrence: { kind: 'monthly' as const, interval: 1 }, dueDate: '2025-01-31' as string | null };
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) {
      const today = task.dueDate as string;
      const next = nextOccurrenceDue(task, today) as string;
      seen.push(next);
      task = { recurrence: spawnRecurrence(task, today) as typeof task.recurrence, dueDate: next };
    }
    expect(seen).toEqual(['2025-02-28', '2025-03-31', '2025-04-30', '2025-05-31']);
  });
  it('preserves dayOfMonth through sanitize and ignores it for other kinds', () => {
    expect(cleanRecurrence({ kind: 'monthly', interval: 1, dayOfMonth: 31 })).toEqual({ kind: 'monthly', interval: 1, dayOfMonth: 31 });
    expect(cleanRecurrence({ kind: 'daily', interval: 1, dayOfMonth: 31 })).toEqual({ kind: 'daily', interval: 1 });
    expect(cleanRecurrence({ kind: 'monthly', interval: 1, dayOfMonth: 40 })).toEqual({ kind: 'monthly', interval: 1 });
  });
});
