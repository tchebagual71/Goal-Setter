/**
 * Juice public API (CONTRACTS §4.7). OWNER: juice.
 * Audio (sfx, babble, generative music), haptics, screen pop, confetti, celebration overlay, world effects.
 */
import type { SfxName } from '../core/events';
import type { IslandDef } from '../core/types';
import { unlockAudio as engineUnlock } from './audio/engine';
import { duckMusic as musicDuck, setMusicMood as musicSetMood } from './audio/music';
import { playSfx } from './audio/sfx';
import { confettiAt as fxConfettiAt } from './fx/confetti';

export function sfx(name: SfxName, opts?: { pitch?: number; volume?: number }): void {
  playSfx(name, opts);
}

export { playBabble } from './audio/babble';
export { haptic, type HapticPattern } from './fx/haptics';
export { screenPop } from './fx/screenPop';
export { confettiRain, sparkleAt } from './fx/confetti';

export function unlockAudio(): void {
  engineUnlock();
}

export function setMusicMood(mood: IslandDef['musicMood']): void {
  musicSetMood(mood);
}

export function duckMusic(on: boolean): void {
  musicDuck(on, 'external');
}

export function confettiAt(x: number, y: number, amount?: number): void {
  fxConfettiAt(x, y, amount);
}

export { CelebrationOverlay } from './celebration/CelebrationOverlay';
export { WorldEffects } from './world/WorldEffects';
export { triggerWorldBurst } from './world/fxRuntime';
export { useCelebration, dismissCelebration, isBigCelebrationShowing } from './celebration/store';
export { initJuice } from './init';

/* Reward ladder (GDD §11.1): what other modules can hook into. */
/** HUD counters that juice counts for you (holds the number while pieces fly, climbs as they land). */
export { useHudCounter } from './fx/hudCounter';
/** Press feel for a check-off control, if the ui wants to drive it itself (juice already listens by test id). */
export { pressFeel, releaseFeel } from './fx/press';
/** Celebration intensity: the setting, a ready-made settings control, and the pieces to build another. */
export { CelebrationIntensityControl, CELEBRATION_INTENSITY_OPTIONS, useCelebrationIntensity } from './celebration/IntensityControl';
export { setCelebrationIntensity } from './prefs';
export type { CelebrationIntensity, Rung } from './ladder/ladder';
export { STREAK_MILESTONES, isStreakMilestone } from './ladder/moments';
