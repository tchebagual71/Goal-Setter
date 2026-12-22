/** Quick-add: the 2-tap way to put a real task into the quest log. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { bus } from '../core/events';
import { addDays, todayKey } from '../core/time';
import { TASK_CATEGORIES, type Task, type TaskCategory, type TaskDraft, type TaskSize } from '../core/types';
import { Button, Panel } from '../core/ui/kit';
import { useUI } from '../core/ui-store';
import { DEFAULT_CATEGORY, useQuests } from '../quests';
import { CATEGORY_LABEL, SIZE_LABEL } from './hooks';
import { CATEGORY_ICON, Icon, type IconName } from './icons';
import { typingHandlers, useUILocal, useUIPrefs, type QuickAddDue } from './store';
import { suggestCategory } from './suggest';
import { TypedDueChip, useTypedDue } from './TypedDue';

export const SUGGESTIONS: { title: string; category: TaskCategory }[] = [
  { title: 'Drink a glass of water', category: 'health' },
  { title: 'Stretch for 5 minutes', category: 'health' },
  { title: 'Reply to that message', category: 'social' },
  { title: 'Tidy one shelf', category: 'home' },
  { title: 'Take a short walk outside', category: 'self-care' },
  { title: 'Read 10 pages', category: 'learning' }
];

const MAX_TITLE = 120;

/**
 * Chips and the Add button are pressed while the keyboard is up. Without this the press would move focus off
 * the field: the keyboard would drop and come back, and the sheet would jump twice. (Keyboard users are not
 * affected: this only stops a pointer press from stealing focus.)
 */
function keepFocus(e: ReactMouseEvent): void {
  e.preventDefault();
}

/** The row scrolls sideways on phones, so the default ("Other") comes first: what a new task gets is always in view. */
const CATEGORY_CHIPS: readonly TaskCategory[] = [DEFAULT_CATEGORY, ...TASK_CATEGORIES.filter((c) => c !== DEFAULT_CATEGORY)];

/** Optional due-date chips; at most one is on (tapping the active one turns it off). */
const DUE_CHIPS: { id: Exclude<QuickAddDue, 'none'>; label: string; icon: IconName }[] = [
  { id: 'today', label: 'Due today', icon: 'calendar' },
  { id: 'tomorrow', label: 'Tomorrow', icon: 'sun' }
];

export interface QuickAddFormProps {
  /** Called after each successful add. */
  onAdded?: (task: Task) => void;
  /** Show "More details" (hidden inside onboarding). */
  allowMore?: boolean;
  /** Label for the submit button. */
  submitLabel?: string;
  /** Show the size/today/category options row. */
  showOptions?: boolean;
  /** How many suggestion chips to offer while the field is empty. */
  suggestionCount?: number;
  /** Start from (and keep listening for) `useUILocal.quickAddDraft`. Only the sheet does; embedded forms stay as they are. */
  takeDraft?: boolean;
}

export function QuickAddForm({ onAdded, allowMore = true, submitLabel = 'Add', showOptions = true, suggestionCount = SUGGESTIONS.length, takeDraft = false }: QuickAddFormProps) {
  const [title, setTitle] = useState('');
  const [size, setSize] = useState<TaskSize>('S');
  const [category, setCategory] = useState<TaskCategory | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pulse, setPulse] = useState(0);
  const due = useUIPrefs((s) => s.quickAddDue);
  const setPrefs = useUIPrefs((s) => s.setPrefs);
  const inputRef = useRef<HTMLInputElement>(null);
  // A date typed into the title ("… tomorrow 3pm") is shown as a chip and wins over the due chips while it is kept.
  const typed = useTypedDue(title);
  // A guess from the words typed so far; offered on its chip, never applied by itself.
  const guess = useMemo(() => (category ? null : suggestCategory(typed.parsed ? typed.parsed.title : title)), [category, title, typed.parsed]);
  const categoryChips = useMemo(() => (guess ? [guess, ...CATEGORY_CHIPS.filter((c) => c !== guess)] : CATEGORY_CHIPS), [guess]);

  const draft = useUILocal((s) => (takeDraft ? s.quickAddDraft : null));
  useLayoutEffect(() => {
    if (!draft) return;
    setTitle(draft.title);
    if (draft.size) setSize(draft.size);
    if (draft.category) setCategory(draft.category);
    setError(null);
    useUILocal.getState().setQuickAddDraft(null);
    inputRef.current?.focus({ preventScroll: true });
  }, [draft]);

  useEffect(() => {
    if (!pulse) return;
    const t = setTimeout(() => setPulse(0), 1600);
    return () => clearTimeout(t);
  }, [pulse]);

  useEffect(
    () => () => {
      typingHandlers.onBlur();
    },
    []
  );

  const buildDraft = (t: string): TaskDraft => ({
    title: t,
    size,
    dueDate: typed.parsed ? typed.parsed.dueDate : due === 'today' ? todayKey() : due === 'tomorrow' ? addDays(todayKey(), 1) : null,
    ...(typed.parsed?.dueTime ? { dueTime: typed.parsed.dueTime } : {}),
    ...(category ? { category } : {})
  });
  /** The name to save: without the date words while their chip is kept. */
  const cleanTitle = () => (typed.parsed ? typed.parsed.title : title).trim();

  const submit = () => {
    const t = cleanTitle();
    if (!t) {
      setError('Give your quest a name first.');
      bus.emit('ui:sfx', { name: 'error' });
      inputRef.current?.focus();
      return;
    }
    if (t.length > MAX_TITLE) {
      setError(`Keep it under ${MAX_TITLE} characters.`);
      return;
    }
    const task = useQuests.getState().addTask(buildDraft(t));
    setTitle('');
    setError(null);
    setPulse((p) => p + 1);
    inputRef.current?.focus();
    onAdded?.(task);
  };

  const moreDetails = () => {
    useUILocal.getState().setEditorDraft(buildDraft(cleanTitle()));
    useUI.getState().openPanel('taskEditor');
  };

  return (
    <form
      className="qa-form"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="qa-row">
        <label htmlFor="qa-title" className="sr-only">
          Task title
        </label>
        <input
          id="qa-title"
          ref={inputRef}
          data-autofocus
          autoFocus
          data-testid="quickadd-input"
          className="ti-input qa-input"
          placeholder="What needs doing?"
          value={title}
          maxLength={MAX_TITLE + 20}
          autoComplete="off"
          enterKeyHint="done"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'qa-error' : undefined}
          onChange={(e) => {
            setTitle(e.target.value);
            if (error) setError(null);
          }}
          {...typingHandlers}
        />
        <Button type="submit" data-testid="quickadd-submit" className="qa-submit" sfx={null} onMouseDown={keepFocus}>
          <Icon name="plus" size={18} />
          {submitLabel}
        </Button>
      </div>
      <div className="qa-note">
        <div className="qa-status" aria-live="polite">
          {error ? (
            <span id="qa-error" className="qa-error">
              {error}
            </span>
          ) : pulse ? (
            <span key={pulse} className="qa-added">
              <Icon name="check" size={16} /> Added to your quest log! Add another?
            </span>
          ) : null}
        </div>
        {/* Says what the field can do, in the line the status uses; gone with the first letter, and nothing moves. */}
        {takeDraft && !title && !error && !pulse && <p className="qa-tip">Dates work too: “call Mom Friday 3pm”</p>}
      </div>

      {/* "When": a date read from the words typed comes first and wins; otherwise one tap on Today / Tomorrow. */}
      {(showOptions || typed.parsed) && (
        <div className="qa-when">
          {typed.parsed && (
            <TypedDueChip
              parsed={typed.parsed}
              testId="quickadd-typed-due"
              onRemove={() => {
                typed.dismiss();
                inputRef.current?.focus();
              }}
            />
          )}
          {showOptions && (
            <div className={`qa-due${typed.parsed ? ' is-overridden' : ''}`} role="group" aria-label="Due date">
              {DUE_CHIPS.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  role="switch"
                  aria-checked={due === d.id}
                  data-testid={`quickadd-due-${d.id}`}
                  className={`qa-today${due === d.id ? ' is-on' : ''}`}
                  onMouseDown={keepFocus}
                  onClick={() => setPrefs({ quickAddDue: due === d.id ? 'none' : d.id })}
                >
                  <Icon name={d.icon} size={16} />
                  {d.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {showOptions && (
        <div className="qa-options">
          <div className="qa-sizes" role="radiogroup" aria-label="Size">
            {(['S', 'M', 'L'] as TaskSize[]).map((s) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={size === s}
                aria-label={`${SIZE_LABEL[s]} task`}
                title={`${SIZE_LABEL[s]} task`}
                data-testid={`quickadd-size-${s}`}
                className={`qa-size qa-size--${s}`}
                onMouseDown={keepFocus}
                onClick={() => setSize(s)}
              >
                {s}
              </button>
            ))}
          </div>
          {allowMore && (
            <Button variant="ghost" small className="qa-more" data-testid="quickadd-more" onClick={moreDetails}>
              More details
              <Icon name="right" size={14} />
            </Button>
          )}
        </div>
      )}
      {showOptions && (
        <div className="qa-cats" role="radiogroup" aria-label="Category">
          {categoryChips.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={(category ?? DEFAULT_CATEGORY) === c}
              aria-label={c === guess ? `${CATEGORY_LABEL[c]} (suggested)` : undefined}
              data-testid={`quickadd-cat-${c}`}
              data-suggested={c === guess ? '' : undefined}
              className={`qa-cat${c === guess ? ' is-suggested' : ''}`}
              style={{ ['--cat' as string]: `var(--cat-${c})` }}
              onMouseDown={keepFocus}
              onClick={() => setCategory(c)}
            >
              <Icon name={c === guess ? 'sparkle' : CATEGORY_ICON[c]} size={15} />
              {CATEGORY_LABEL[c]}
              {c === guess && <span aria-hidden="true">?</span>}
            </button>
          ))}
        </div>
      )}

      {/* Last, so that starting to type (which puts the ideas away) moves nothing above it. */}
      {!title && suggestionCount > 0 && (
        <div className="qa-suggest" role="group" aria-label="Suggestions">
          {SUGGESTIONS.slice(0, suggestionCount).map((s) => (
            <button
              key={s.title}
              type="button"
              className="qa-suggest__chip"
              onMouseDown={keepFocus}
              onClick={() => {
                setTitle(s.title);
                if (!category) setCategory(s.category);
                inputRef.current?.focus();
              }}
            >
              <Icon name="sparkle" size={14} />
              {s.title}
            </button>
          ))}
        </div>
      )}
    </form>
  );
}

/** The quick-add bottom sheet opened by the + button (or N / + keys). */
export function QuickAddSheet() {
  const open = useUI((s) => s.quickAddOpen);
  const setQuickAdd = useUI((s) => s.setQuickAdd);
  if (!open) return null;
  return (
    <Panel title="New quest" onClose={() => setQuickAdd(false)} className="qa-panel" testId="quickadd-sheet" shortcuts="none">
      <QuickAddForm takeDraft />
    </Panel>
  );
}
