/**
 * Look customization controls (name, skin, hair style & color, eye color, blush) shared by the onboarding
 * CharacterCreator and the wardrobe's Look tab. OWNER: avatar.
 */
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactElement, type ReactNode } from 'react';
import { bus } from '../core/events';
import { inputState } from '../core/input';
import { AVATAR_STYLES } from '../core/types';
import { cleanName, EYE_COLORS, HAIR_COLORS, HAIR_LABELS, NAME_MAX, SKIN_TONES, type HairStyle } from './looks';
import { useAvatar } from './store';
import './avatar.css';

export interface RadioOption<T extends string> {
  value: T;
  label: string;
  content: ReactNode;
}

/** Accessible radiogroup with roving tabindex and arrow/Home/End keys. */
export function RadioGroup<T extends string>({
  label,
  options,
  value,
  onChange,
  className = '',
  testIdPrefix
}: {
  label: string;
  options: RadioOption<T>[];
  value: T;
  onChange: (v: T) => void;
  className?: string;
  testIdPrefix?: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const labelId = useId();
  const found = options.findIndex((o) => o.value === value);
  const idx = Math.max(0, found);
  const select = (i: number, focus: boolean) => {
    const n = options.length;
    const j = ((i % n) + n) % n;
    const opt = options[j];
    if (opt.value !== value) {
      bus.emit('ui:sfx', { name: 'toggle' });
      onChange(opt.value);
    }
    if (focus) refs.current[j]?.focus();
  };
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const keys: Record<string, number> = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: options.length - 1 };
    if (e.key in keys) {
      e.preventDefault();
      select(keys[e.key], true);
    }
  };
  return (
    <div className="wd-group">
      <span className="ti-label" id={labelId}>
        {label}
      </span>
      <div role="radiogroup" aria-labelledby={labelId} className={`wd-radios ${className}`}>
        {options.map((o, i) => (
          <button
            key={o.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={i === found}
            aria-label={o.label}
            title={o.label}
            tabIndex={i === idx ? 0 : -1}
            className="wd-radio"
            data-testid={testIdPrefix ? `${testIdPrefix}-${o.value}` : undefined}
            onClick={() => select(i, false)}
            onKeyDown={(e) => onKey(e, i)}
          >
            {o.content}
          </button>
        ))}
      </div>
    </div>
  );
}

function SwatchDot({ color }: { color: string }) {
  return (
    <span className="wd-dot" style={{ background: color }} aria-hidden="true">
      <svg className="wd-dot__check" width="16" height="16" viewBox="0 0 16 16">
        <path d="M3.5 8.5l3 3 6-7" stroke="#fff" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

const HAIR_SHAPES: Record<HairStyle, (c: string) => ReactElement> = {
  bob: (c) => <path d="M7 22a13 13 0 0126 0v8h-4v-9q-9-1-18 0v9H7z" fill={c} />,
  pigtails: (c) => (
    <>
      <path d="M8 20a12 12 0 0124 0q-12-5-24 0z" fill={c} />
      <ellipse cx="5" cy="24" rx="3.5" ry="6" fill={c} />
      <ellipse cx="35" cy="24" rx="3.5" ry="6" fill={c} />
    </>
  ),
  spiky: (c) => <path d="M8 21l-2-8 6 3 2-8 4 6 4-8 3 8 5-5v8l4 2-4 2q-12-6-22 0z" fill={c} />,
  long: (c) => <path d="M7 21a13 13 0 0126 0v15h-5V21q-8-4-16 0v15H7z" fill={c} />,
  bun: (c) => (
    <>
      <circle cx="20" cy="6.5" r="5" fill={c} />
      <path d="M8 20a12 12 0 0124 0q-12-4-24 0z" fill={c} />
    </>
  ),
  curly: (c) => (
    <>
      {[
        [9, 18],
        [13, 12],
        [20, 9.5],
        [27, 12],
        [31, 18],
        [7.5, 25],
        [32.5, 25]
      ].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="4.6" fill={c} />
      ))}
    </>
  ),
  short: (c) => <path d="M8 21a12 12 0 0124 0q-4-4-10-3-6-1-14 3z" fill={c} />,
  ponytail: (c) => (
    <>
      <path d="M31 14q8 4 5 16-2-8-6-10z" fill={c} />
      <path d="M8 20a12 12 0 0124 0q-12-4-24 0z" fill={c} />
    </>
  ),
  buzz: (c) => <path d="M9 19a11 11 0 0122 0q-11-3-22 0z" fill={c} opacity="0.85" />,
  wavy: (c) => <path d="M7 21a13 13 0 0126 0q2 4 0 7 2 4-1 7h-3q2-3 0-6 2-4-1-7-8-3-16 0-3 3-1 7-2 3 0 6H8q-3-3-1-7-2-3 0-7z" fill={c} />
};

/** Mini SVG head showing a hair style (decorative). */
export function HairIcon({ style, color, skin, size = 40 }: { style: HairStyle; color: string; skin: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="22" r="12" fill={skin} />
      <circle cx="16" cy="24" r="1.4" fill="#3b2f2a" />
      <circle cx="24" cy="24" r="1.4" fill="#3b2f2a" />
      {HAIR_SHAPES[style](color)}
    </svg>
  );
}

/** Name field: keeps a local draft so spaces can be typed, commits a cleaned name to the store. */
export function NameField({ autoFocus = false, onValidChange }: { autoFocus?: boolean; onValidChange?: (valid: boolean) => void }) {
  const name = useAvatar((s) => s.look.name);
  const setLook = useAvatar((s) => s.setLook);
  const [draft, setDraft] = useState(name);
  const focused = useRef(false);
  const id = useId();
  const hintId = useId();
  const valid = cleanName(draft) !== null;

  useEffect(() => {
    onValidChange?.(valid);
  }, [valid, onValidChange]);
  useEffect(() => {
    // Follow external changes (save import / reset) while the field is not being edited.
    if (!focused.current) setDraft(name);
  }, [name]);
  useEffect(
    () => () => {
      inputState.typing = false;
    },
    []
  );

  return (
    <div className="ti-field wd-name">
      <label htmlFor={id}>Your name</label>
      <input
        id={id}
        className="ti-input"
        data-testid="creator-name"
        value={draft}
        maxLength={NAME_MAX}
        autoComplete="nickname"
        autoFocus={autoFocus}
        enterKeyHint="done"
        aria-describedby={hintId}
        aria-invalid={!valid}
        onFocus={() => {
          focused.current = true;
          inputState.typing = true;
        }}
        onBlur={() => {
          focused.current = false;
          inputState.typing = false;
          const clean = cleanName(draft);
          if (clean) setDraft(clean);
        }}
        onChange={(e) => {
          setDraft(e.target.value);
          const clean = cleanName(e.target.value);
          if (clean) setLook({ name: clean });
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        }}
      />
      <span id={hintId} className={`wd-hint${valid ? '' : ' wd-hint--warn'}`}>
        {valid ? `Up to ${NAME_MAX} characters. Villagers will call you this.` : 'Pick a name with at least one letter.'}
      </span>
    </div>
  );
}

/** Skin, hair, eyes and blush pickers bound to the avatar store. */
export function LookPickers() {
  const look = useAvatar((s) => s.look);
  const setLook = useAvatar((s) => s.setLook);
  const blushId = useId();
  const swatchOpts = (list: readonly { color: string; label: string }[]): RadioOption<string>[] =>
    list.map((c) => ({ value: c.color, label: c.label, content: <SwatchDot color={c.color} /> }));
  const skinOpts = swatchOpts(SKIN_TONES);
  const skinValue = SKIN_TONES.some((s) => s.color === look.skin) ? look.skin : SKIN_TONES[0].color;
  const hairOpts: RadioOption<HairStyle>[] = AVATAR_STYLES.hair.map((h) => ({
    value: h,
    label: HAIR_LABELS[h],
    content: (
      <span className="wd-hair-opt">
        <HairIcon style={h} color={look.hairColor} skin={look.skin} size={36} />
        <span className="wd-hair-opt__label">{HAIR_LABELS[h]}</span>
      </span>
    )
  }));

  return (
    <div className="wd-pickers">
      <RadioGroup label="Skin tone" options={skinOpts} value={skinValue} onChange={(skin) => setLook({ skin })} className="wd-radios--swatches" testIdPrefix="creator-skin" />
      <RadioGroup label="Hair style" options={hairOpts} value={look.hairStyle} onChange={(hairStyle) => setLook({ hairStyle })} className="wd-radios--hair" testIdPrefix="creator-hair" />
      <RadioGroup
        label="Hair color"
        options={swatchOpts(HAIR_COLORS)}
        value={look.hairColor}
        onChange={(hairColor) => setLook({ hairColor })}
        className="wd-radios--swatches"
        testIdPrefix="creator-haircolor"
      />
      <RadioGroup label="Eye color" options={swatchOpts(EYE_COLORS)} value={look.eyeColor} onChange={(eyeColor) => setLook({ eyeColor })} className="wd-radios--swatches" testIdPrefix="creator-eyes" />
      <div className="wd-group wd-switch-row">
        <span className="ti-label" id={blushId}>
          Rosy cheeks
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={look.blush}
          aria-labelledby={blushId}
          className="wd-switch"
          data-testid="creator-blush"
          onClick={() => {
            bus.emit('ui:sfx', { name: 'toggle' });
            setLook({ blush: !look.blush });
          }}
        >
          <span className="wd-switch__knob" aria-hidden="true" />
          <span className="wd-switch__text">{look.blush ? 'On' : 'Off'}</span>
        </button>
      </div>
    </div>
  );
}
