/** Juice public API. OWNER: juice agent. (Phase-0 stub; replaced in Phase 1.) */
import type { SfxName } from '../core/events';
import type { IslandDef } from '../core/types';
export function sfx(_n: SfxName, _o?: { pitch?: number; volume?: number }): void {}
export function playBabble(_c: string, _v: { pitch: number; speed: number }): void {}
export function haptic(_p: 'tick' | 'success' | 'big' | 'error'): void {}
export function unlockAudio(): void {}
export function setMusicMood(_m: IslandDef['musicMood']): void {}
export function duckMusic(_on: boolean): void {}
export function screenPop(_s?: number): void {}
export function confettiAt(_x: number, _y: number, _a?: number): void {}
export function CelebrationOverlay() {
  return null;
}
export function WorldEffects() {
  return null;
}
export function initJuice(): void {}
