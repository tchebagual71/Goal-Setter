/**
 * Paces the 3D world's frame rate. OWNER: lead (src/core).
 *
 * The world renders at the display's full rate while anything is happening, and at ~30 fps when
 *  - a modal panel covers it (it stays visible, dimmed, behind the sheet), or
 *  - nothing has happened for a few seconds: no input, the player and camera are still, no island travel and no
 *    celebration. Only ambient motion (water, particles, villagers pottering about) is left, which reads fine at
 *    30 fps and roughly halves GPU/battery use on a phone left on the table.
 *
 * Full rate returns immediately: input listeners and game events switch back synchronously, before the next
 * frame, so the first frame of a walk or a camera move is never a slow one.
 *
 * The decision itself is `framePace()`, a pure function (unit-tested); the component only gathers its inputs.
 */
import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { bus, type GameEvents } from '../events';
import { useUI } from '../ui-store';

/** Quiet time before the world drops to the reduced rate. */
export const IDLE_AFTER_MS = 3000;
/** Minimum time between frames at the reduced rate (~30 fps on 60, 90 and 120 Hz displays alike). */
export const REDUCED_FRAME_MS = 31;

/** Read by adaptive quality: while throttled, frame times are not a performance signal. */
export const frameGovernor = { throttled: false };

/**
 * Motion the governor cannot see for itself. The world writes these every frame (plain fields, no React);
 * anything else that animates the scene without input can call `noteFrameActivity()`.
 */
export const frameActivity = { playerMoving: false, cameraMoving: false, traveling: false };

export type FramePace = 'full' | 'reduced';

export interface FramePaceInput {
  /** A modal panel covers the world (and the player is not decorating). */
  covered: boolean;
  /** A celebration card (with its world burst) is on screen. */
  celebrating: boolean;
  playerMoving: boolean;
  cameraMoving: boolean;
  /** Island travel / door transition in progress. */
  traveling: boolean;
  /** Milliseconds since the last input or game event. */
  idleMs: number;
}

/** Decide the frame pace. Pure. */
export function framePace(i: FramePaceInput): FramePace {
  if (i.celebrating) return 'full';
  if (i.covered) return 'reduced';
  if (i.playerMoving || i.cameraMoving || i.traveling) return 'full';
  return i.idleMs >= IDLE_AFTER_MS ? 'reduced' : 'full';
}

let lastActivityAt = typeof performance !== 'undefined' ? performance.now() : 0;
let wake: (() => void) | null = null;

/** Something visible just happened (or is about to): restart the idle timer and return to full rate now. */
export function noteFrameActivity(): void {
  lastActivityAt = performance.now();
  wake?.();
}

const INPUT_EVENTS = ['pointerdown', 'pointermove', 'pointerup', 'touchstart', 'touchmove', 'keydown', 'keyup', 'wheel'] as const;

/** Game events that change what the world shows without any input of their own (reactions, effects, loads). */
const ACTIVITY_EVENTS: (keyof GameEvents)[] = [
  'task:completed',
  'task:uncompleted',
  'goal:completed',
  'level:up',
  'unlock:claimed',
  'item:placed',
  'home:stageChanged',
  'landmark:built',
  'gift:received',
  'shop:purchased',
  'villager:talkStart',
  'villager:talkEnd',
  'villagerQuest:claimed',
  'world:islandChanged',
  'world:locationChanged',
  'world:spotUsed',
  'avatar:outfitChanged',
  'save:loaded',
  'save:imported',
  'day:changed'
];

export function FrameGovernor() {
  const setFrameloop = useThree((s) => s.setFrameloop);
  const invalidate = useThree((s) => s.invalidate);

  useEffect(() => {
    let celebrations = 0;
    let pace: FramePace = 'full';
    let lastFrameAt = 0;
    let raf = 0;

    const decide = (now: number): FramePace => {
      const ui = useUI.getState();
      return framePace({
        covered: ui.panel !== null && !ui.decorating,
        celebrating: celebrations > 0,
        playerMoving: frameActivity.playerMoving,
        cameraMoving: frameActivity.cameraMoving,
        traveling: frameActivity.traveling,
        idleMs: now - lastActivityAt
      });
    };
    const apply = (next: FramePace) => {
      if (next === pace) return;
      pace = next;
      frameGovernor.throttled = next === 'reduced';
      setFrameloop(next === 'reduced' ? 'demand' : 'always');
      invalidate();
    };
    // One cheap rAF ticker: re-evaluates every display frame and, at the reduced pace, requests the frames.
    const tick = (t: number) => {
      raf = requestAnimationFrame(tick);
      apply(decide(performance.now()));
      if (pace === 'reduced' && t - lastFrameAt >= REDUCED_FRAME_MS) {
        lastFrameAt = t;
        invalidate();
      }
    };
    raf = requestAnimationFrame(tick);

    // Waking must not wait for the ticker: switch back inside the event that caused it.
    wake = () => {
      if (pace === 'reduced') apply(decide(performance.now()));
    };
    const onInput = () => noteFrameActivity();
    for (const type of INPUT_EVENTS) window.addEventListener(type, onInput, { capture: true, passive: true });
    const offs = ACTIVITY_EVENTS.map((type) => bus.on(type, noteFrameActivity));
    offs.push(
      bus.on('celebration:start', () => {
        celebrations++;
        noteFrameActivity();
      }),
      bus.on('celebration:end', () => {
        celebrations = Math.max(0, celebrations - 1);
        noteFrameActivity();
      }),
      useUI.subscribe(() => noteFrameActivity())
    );
    noteFrameActivity();

    return () => {
      cancelAnimationFrame(raf);
      wake = null;
      for (const type of INPUT_EVENTS) window.removeEventListener(type, onInput, { capture: true });
      for (const off of offs) off();
      frameGovernor.throttled = false;
      setFrameloop('always');
    };
  }, [setFrameloop, invalidate]);

  return null;
}
