/**
 * Settings control for the celebration intensity (calm / standard / party). Drop-in: the settings panel can
 * mount this as it is, or build its own control from `CELEBRATION_INTENSITY_OPTIONS`, `useCelebrationIntensity`
 * and `setCelebrationIntensity`. Picking an option plays a sample of it from the button.
 */
import type { MouseEvent as ReactMouseEvent } from 'react';
import { useSettings } from '../../core/settings';
import type { CelebrationIntensity } from '../ladder/ladder';
import { setCelebrationIntensity, useJuicePrefs } from '../prefs';
import { previewCelebration } from './controller';
import './celebration.css';

export const CELEBRATION_INTENSITY_OPTIONS: readonly { id: CelebrationIntensity; label: string; hint: string }[] = [
  { id: 'calm', label: 'Calm', hint: 'Soft and still' },
  { id: 'standard', label: 'Standard', hint: 'Just right' },
  { id: 'party', label: 'Party', hint: 'Extra confetti' }
];

export function useCelebrationIntensity(): CelebrationIntensity {
  return useJuicePrefs((s) => s.celebrationIntensity);
}

export function CelebrationIntensityControl() {
  const value = useCelebrationIntensity();
  const reduced = useSettings((s) => s.settings.reducedMotion);
  const pick = (id: CelebrationIntensity, e: ReactMouseEvent<HTMLButtonElement>) => {
    setCelebrationIntensity(id);
    const r = e.currentTarget.getBoundingClientRect();
    previewCelebration(r.left + r.width / 2, r.top + r.height / 2);
  };
  return (
    <fieldset className="cel-intensity" role="radiogroup" aria-label="Celebrations" data-testid="settings-celebrations">
      <legend className="cel-intensity__legend">Celebrations</legend>
      {CELEBRATION_INTENSITY_OPTIONS.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={value === o.id} className="cel-intensity__opt" data-testid={`settings-celebrations-${o.id}`} onClick={(e) => pick(o.id, e)}>
          {o.label}
          <small>{o.hint}</small>
        </button>
      ))}
      {reduced && <p className="cel-intensity__note">Reduced motion is on, so every celebration is the still, gentle kind.</p>}
    </fieldset>
  );
}
