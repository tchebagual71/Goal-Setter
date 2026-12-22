/**
 * Look customization controls (name, body, face, eyes, hair, details) shared by the onboarding CharacterCreator and
 * the wardrobe's Look tab, plus the colour picker used for dyes. OWNER: avatar.
 */
import { memo, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { bus } from '../core/events';
import { inputState } from '../core/input';
import { LOOK_OPTIONS, type AvatarLook, type LookOptionKey } from '../core/types';
import { Tabs } from '../core/ui/kit';
import { drawFace, EYES, EYE_X, EYE_Y, MOUTH, faceKey } from './face';
import { BLUSH_COLORS, cleanName, EYE_COLORS, FABRIC_COLORS, HAIR_COLORS, HAIR_GROUPS, HAIR_LABELS, isCovered, LOOK_LABELS, NAME_MAX, SKIN_TONES, type HairStyle, type PaletteColor } from './looks';
import { useAvatar } from './store';
import { BodyThumb, HeadThumb } from './thumbs';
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

function SwatchDot({ color, auto = false }: { color: string; auto?: boolean }) {
  return (
    <span className={`wd-dot${auto ? ' wd-dot--auto' : ''}`} style={{ background: color }} aria-hidden="true">
      <svg className="wd-dot__check" width="16" height="16" viewBox="0 0 16 16">
        <path d="M3.5 8.5l3 3 6-7" stroke="#fff" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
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

const HAS_COLOR = (list: readonly PaletteColor[], v: string) => list.some((c) => c.color.toLowerCase() === v.toLowerCase());

/**
 * Colour choices as swatches plus a free "any colour" picker. `none` adds a first choice that means "automatic" or
 * "as it came"; its value is null.
 */
export function ColorPicker({ label, palette, value, onChange, testIdPrefix, none, row = false }: {
  label: string;
  palette: readonly PaletteColor[];
  value: string | null;
  onChange: (color: string | null) => void;
  testIdPrefix?: string;
  none?: { label: string; color: string };
  /** One horizontally scrolling line instead of wrapping. */
  row?: boolean;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const labelId = useId();
  const opts: { value: string | null; label: string; color: string }[] = [...(none ? [{ value: null, label: none.label, color: none.color }] : []), ...palette.map((c) => ({ value: c.color, label: c.label, color: c.color }))];
  const custom = value !== null && !HAS_COLOR(palette, value);
  const found = value === null ? (none ? 0 : -1) : opts.findIndex((o) => o.value?.toLowerCase() === value.toLowerCase());
  const pick = (i: number, focus: boolean) => {
    const j = (i + opts.length) % opts.length;
    if (j !== found) {
      bus.emit('ui:sfx', { name: 'toggle' });
      onChange(opts[j].value);
    }
    if (focus) refs.current[j]?.focus();
  };
  return (
    <div className="wd-group">
      <span className="ti-label" id={labelId}>
        {label}
      </span>
      <div className={`wd-colors${row ? ' wd-colors--row' : ''}`}>
        <div role="radiogroup" aria-labelledby={labelId} className="wd-colors__set">
          {opts.map((o, i) => (
            <button
              key={o.value ?? 'none'}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={i === found}
              aria-label={o.label}
              title={o.label}
              tabIndex={i === Math.max(0, found) ? 0 : -1}
              className="wd-radio"
              data-testid={testIdPrefix ? `${testIdPrefix}-${o.value ?? 'auto'}` : undefined}
              onClick={() => pick(i, false)}
              onKeyDown={(e) => {
                const keys: Record<string, number> = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: opts.length - 1 };
                if (e.key in keys) {
                  e.preventDefault();
                  pick(keys[e.key], true);
                }
              }}
            >
              <SwatchDot color={o.color} auto={o.value === null} />
            </button>
          ))}
        </div>
        <label className={`wd-radio wd-any${custom ? ' is-on' : ''}`} title="Any colour">
          <span className="wd-dot wd-dot--any" style={custom && value ? { background: value } : undefined} aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 16 16">
              {custom ? <path d="M3.5 8.5l3 3 6-7" stroke="#fff" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" /> : <path d="M8 3v10M3 8h10" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />}
            </svg>
          </span>
          <input type="color" aria-label={`${label}: any colour`} data-testid={testIdPrefix ? `${testIdPrefix}-any` : undefined} value={value ?? none?.color ?? palette[0].color} onChange={(e) => onChange(e.target.value)} />
        </label>
      </div>
    </div>
  );
}

/** Parts of the face shown on option buttons: centre and width in metres around the head centre. */
const CROPS = {
  eyes: { x: EYE_X, y: EYE_Y + 0.006, w: 0.13 },
  brows: { x: EYE_X, y: EYE_Y + 0.032, w: 0.15 },
  mouth: { x: 0, y: -0.116, w: 0.115 },
  face: { x: 0, y: -0.038, w: 0.39 }
} as const;

/** A drawn close-up of one facial feature. */
const FaceCrop = memo(
  function FaceCrop({ look, crop, size = 52 }: { look: AvatarLook; crop: keyof typeof CROPS; size?: number }) {
    const ref = useRef<HTMLCanvasElement>(null);
    const key = faceKey(look);
    useEffect(() => {
      const c = ref.current?.getContext('2d');
      if (!c) return;
      const px = size * 2;
      const { x, y, w } = CROPS[crop];
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.fillStyle = look.skin;
      c.fillRect(0, 0, px, px);
      // drawFace covers 0.4 m around the head centre.
      const full = (px * 0.4) / w;
      c.translate(px / 2 - full / 2 - (x / 0.4) * full, px / 2 - full / 2 + (y / 0.4) * full);
      drawFace(c, look, EYES.open, MOUTH.rest, full, 0, true);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key, crop, size]);
    return <canvas ref={ref} width={size * 2} height={size * 2} style={{ width: size, height: size }} className="wd-facecrop" aria-hidden="true" />;
  },
  (a, b) => a.crop === b.crop && a.size === b.size && faceKey(a.look) === faceKey(b.look)
);

function Captioned({ children, text }: { children: ReactNode; text: string }) {
  return (
    <span className="wd-opt">
      {children}
      <span className="wd-opt__label">{text}</span>
    </span>
  );
}

function Switch({ label, on, onChange, testId }: { label: string; on: boolean; onChange: (v: boolean) => void; testId: string }) {
  const id = useId();
  return (
    <div className="wd-group wd-switch-row">
      <span className="ti-label" id={id}>
        {label}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-labelledby={id}
        className="wd-switch"
        data-testid={testId}
        onClick={() => {
          bus.emit('ui:sfx', { name: 'toggle' });
          onChange(!on);
        }}
      >
        <span className="wd-switch__knob" aria-hidden="true" />
        {on ? 'On' : 'Off'}
      </button>
    </div>
  );
}

export type LookTab = 'body' | 'face' | 'eyes' | 'hair' | 'extras';
const LOOK_TABS: { id: LookTab; label: string }[] = [
  { id: 'body', label: 'Body' },
  { id: 'hair', label: 'Hair' },
  { id: 'eyes', label: 'Eyes' },
  { id: 'face', label: 'Face' },
  { id: 'extras', label: 'Details' }
];
/** Tabs that are easier to judge close up. */
export const isFaceTab = (t: LookTab): boolean => t !== 'body';

/** Every look option, in tabs. `onTab` lets the owner move the preview's camera to match. */
export function LookEditor({ tab, onTab, withName = false }: { tab: LookTab; onTab: (t: LookTab) => void; withName?: boolean }) {
  const look = useAvatar((s) => s.look);
  const equipped = useAvatar((s) => s.equipped);
  const dyes = useAvatar((s) => s.dyes);
  const setLook = useAvatar((s) => s.setLook);

  /** Options of one look field, drawn by `pic`. */
  const options = <K extends LookOptionKey>(key: K, pic: (l: AvatarLook) => ReactNode): RadioOption<AvatarLook[K] & string>[] =>
    (LOOK_OPTIONS[key] as readonly string[] as readonly (AvatarLook[K] & string)[]).map((v) => {
      const label = (LOOK_LABELS[key] as Record<string, string>)[v];
      return { value: v, label, content: <Captioned text={label}>{pic({ ...look, [key]: v })}</Captioned> };
    });
  const group = <K extends LookOptionKey>(key: K, label: string, pic: (l: AvatarLook) => ReactNode) => (
    <RadioGroup label={label} options={options(key, pic)} value={look[key] as AvatarLook[K] & string} onChange={(v) => setLook({ [key]: v } as Partial<AvatarLook>)} className="wd-radios--pics" testIdPrefix={`creator-${key}`} />
  );
  const covered = isCovered(look.hairStyle);

  return (
    <div className="wd-pickers">
      <Tabs label="Look sections" tabs={LOOK_TABS} value={tab} onChange={onTab} />
      <div role="tabpanel" aria-label={LOOK_TABS.find((t) => t.id === tab)?.label} className="wd-pickers__page">
        {tab === 'body' && (
          <>
            {withName && <NameField />}
            <ColorPicker label="Skin tone" palette={SKIN_TONES} value={look.skin} onChange={(c) => c && setLook({ skin: c })} testIdPrefix="creator-skin" />
            {group('build', 'Build', (l) => (
              <BodyThumb look={l} equipped={equipped} dyes={dyes} size={76} />
            ))}
            {group('height', 'Height', (l) => (
              <BodyThumb look={l} equipped={equipped} dyes={dyes} size={76} />
            ))}
          </>
        )}
        {tab === 'hair' && (
          <>
            {covered && <ColorPicker label="Fabric colour" palette={FABRIC_COLORS} value={look.coverColor} onChange={(c) => c && setLook({ coverColor: c })} testIdPrefix="creator-cover" />}
            <ColorPicker label={covered ? 'Hair and brow colour' : 'Hair colour'} palette={HAIR_COLORS} value={look.hairColor} onChange={(c) => c && setLook({ hairColor: c })} testIdPrefix="creator-haircolor" />
            {HAIR_GROUPS.map((g) => (
              <RadioGroup<HairStyle>
                key={g.label}
                label={g.label}
                options={g.styles.map((h) => ({
                  value: h,
                  label: HAIR_LABELS[h],
                  content: (
                    <Captioned text={HAIR_LABELS[h]}>
                      <HeadThumb look={{ ...look, hairStyle: h, facialHair: 'none', mark: 'none' }} size={68} yaw={0.5} />
                    </Captioned>
                  )
                }))}
                value={look.hairStyle}
                onChange={(hairStyle) => setLook({ hairStyle })}
                className="wd-radios--pics"
                testIdPrefix="creator-hair"
              />
            ))}
          </>
        )}
        {tab === 'eyes' && (
          <>
            {group('eyeShape', 'Eye shape', (l) => (
              <FaceCrop look={l} crop="eyes" />
            ))}
            <ColorPicker label="Eye colour" palette={EYE_COLORS} value={look.eyeColor} onChange={(c) => c && setLook({ eyeColor: c })} testIdPrefix="creator-eyes" />
            {group('lashes', 'Lashes', (l) => (
              <FaceCrop look={l} crop="eyes" />
            ))}
            {group('brows', 'Brows', (l) => (
              <FaceCrop look={l} crop="brows" />
            ))}
            <ColorPicker label="Brow colour" palette={HAIR_COLORS} value={look.browColor} none={{ label: 'Match hair', color: look.hairColor }} onChange={(browColor) => setLook({ browColor })} testIdPrefix="creator-browcolor" />
          </>
        )}
        {tab === 'face' && (
          <>
            {group('faceShape', 'Face shape', (l) => (
              <HeadThumb look={{ ...l, hairStyle: 'buzz', facialHair: 'none' }} size={68} yaw={0} />
            ))}
            {group('mouth', 'Mouth', (l) => (
              <FaceCrop look={{ ...l, facialHair: 'none' }} crop="mouth" />
            ))}
            {group('nose', 'Nose', (l) => (
              <HeadThumb look={{ ...l, facialHair: 'none' }} size={68} yaw={0.75} />
            ))}
            {group('facialHair', 'Facial hair', (l) => (
              <HeadThumb look={l} size={68} yaw={0.25} />
            ))}
          </>
        )}
        {tab === 'extras' && (
          <>
            <Switch label="Rosy cheeks" on={look.blush} onChange={(blush) => setLook({ blush })} testId="creator-blush" />
            {look.blush && <ColorPicker label="Cheek colour" palette={BLUSH_COLORS} value={look.blushColor} onChange={(c) => c && setLook({ blushColor: c })} testIdPrefix="creator-blushcolor" />}
            <Switch label="Freckles" on={look.freckles} onChange={(freckles) => setLook({ freckles })} testId="creator-freckles" />
            {group('mark', 'Face details', (l) => (
              <FaceCrop look={l} crop="face" size={64} />
            ))}
          </>
        )}
      </div>
    </div>
  );
}
