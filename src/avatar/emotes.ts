/**
 * Emotes the player can ask for: a small set of gestures, the wheel's open state, and a listener list so neighbours
 * can answer. Purely for fun: nothing is earned, spent or saved here.
 */
import { create } from 'zustand';
import type { AvatarMotion } from './anim';

export type PlayerEmote = 'wave' | 'cheer' | 'dance' | 'clap' | 'bow' | 'sit';

export interface EmoteDef {
  kind: PlayerEmote;
  label: string;
}

/** In wheel order, clockwise from the left. */
export const EMOTES: readonly EmoteDef[] = [
  { kind: 'sit', label: 'Sit' },
  { kind: 'bow', label: 'Bow' },
  { kind: 'wave', label: 'Wave' },
  { kind: 'cheer', label: 'Cheer' },
  { kind: 'dance', label: 'Dance' },
  { kind: 'clap', label: 'Clap' }
];

/** The motion that plays an emote (the wheel only offers motions the avatar has). */
export const motionOf = (kind: PlayerEmote): AvatarMotion => kind;

interface EmoteWheelStore {
  open: boolean;
  setOpen: (open: boolean) => void;
}
export const useEmoteWheel = create<EmoteWheelStore>((set, get) => ({
  open: false,
  setOpen: (open) => {
    if (get().open !== open) set({ open });
  }
}));

type EmoteListener = (kind: PlayerEmote) => void;
const listeners = new Set<EmoteListener>();

/** Be told when the player plays an emote. Returns the unsubscribe function. */
export function onPlayerEmote(fn: EmoteListener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Play an emote on the player's avatar and close the wheel. */
export function playEmote(kind: PlayerEmote): void {
  useEmoteWheel.getState().setOpen(false);
  for (const fn of [...listeners]) fn(kind);
}
