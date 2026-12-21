/**
 * Juice wiring: attaches bus listeners and the one-time audio unlock gesture listener. Idempotent.
 */
import { bus, type GameEvents } from '../core/events';
import { getIsland } from '../content';
import { getClock, useWorld } from '../world';
import { unlockAudio } from './audio/engine';
import { duckMusic, initMusic, setMusicInterior, setMusicMood, setMusicPhaseProvider } from './audio/music';
import { playSfx } from './audio/sfx';
import { captureOrigin, purchaseFeedback, startCelebrationController } from './celebration/controller';
import { hasPendingTask, pushCelebration, resetCelebrations, useCelebration } from './celebration/store';
import { sparkleAt } from './fx/confetti';
import type { IslandId } from '../core/types';

let initialized = false;
const offs: (() => void)[] = [];

function moodFor(id: IslandId) {
  try {
    return getIsland(id).musicMood;
  } catch {
    return 'breezy' as const;
  }
}

function attachGestureUnlock(): void {
  if (typeof window === 'undefined') return;
  // Kept for the whole session: iOS can leave the context suspended or "interrupted" (a call, Siri, a
  // first gesture it did not count), and any later touch must be able to bring the sound back.
  const handler = () => unlockAudio();
  window.addEventListener('pointerdown', handler, true);
  window.addEventListener('pointerup', handler, true);
  window.addEventListener('keydown', handler, true);
  window.addEventListener('touchend', handler, true);
}

export function initJuice(): void {
  if (initialized) return;
  initialized = true;

  attachGestureUnlock();
  setMusicPhaseProvider(() => {
    try {
      return getClock().phase;
    } catch {
      return 'day';
    }
  });
  initMusic();
  startCelebrationController();

  const on = <K extends keyof GameEvents>(type: K, h: (p: GameEvents[K]) => void) => {
    offs.push(bus.on(type, h));
  };

  on('ui:sfx', ({ name }) => playSfx(name));

  on('task:completed', ({ record }) => {
    captureOrigin();
    pushCelebration({ type: 'task', record });
  });
  on('task:uncompleted', () => playSfx('undo'));
  on('task:added', () => playSfx('add'));

  on('goal:completed', ({ goal, reward }) => pushCelebration({ type: 'goal', goalId: goal.id, goalTitle: goal.title, landmarkId: goal.landmarkId, reward }));
  on('landmark:built', ({ landmark }) => pushCelebration({ type: 'landmark', landmark }));
  on('level:up', ({ level, reward }) => pushCelebration({ type: 'levelUp', level, reward }));
  on('unlock:claimed', ({ node }) => {
    // cost-0 nodes are auto-claimed on a fresh save without a ceremony
    if (node.starCost <= 0) return;
    pushCelebration({ type: 'unlock', node });
  });
  on('home:stageChanged', ({ stage }) => pushCelebration({ type: 'home', stage }));
  on('unlock:available', () => playSfx('star', { volume: 0.7 }));
  on('villagerQuest:claimed', ({ quest }) => pushCelebration({ type: 'questClaim', quest }));
  on('villagerQuest:completed', () => playSfx('chime'));
  on('villagerQuest:offered', () => playSfx('questOffer', { volume: 0.8 }));
  on('gift:received', ({ itemId, fromVillagerId, message }) => pushCelebration({ type: 'gift', itemId, fromVillagerId, message }));
  on('shop:purchased', () => {
    captureOrigin();
    purchaseFeedback();
  });
  on('item:acquired', ({ source }) => {
    if (source === 'shop' || source === 'starter' || source === 'gift') return;
    // Progression may emit this before juice hears task:completed in the same tick, so decide after
    // the batch flushed: drops that belong to a task completion are revealed on the task card instead.
    setTimeout(() => {
      if (source === 'drop' && (hasPendingTask() || taskCardActive())) return;
      playSfx('pickup');
      if (source === 'drop' && typeof window !== 'undefined') sparkleAt(window.innerWidth / 2, window.innerHeight * 0.4, 6);
    }, 0);
  });
  on('item:placed', () => playSfx('place'));
  on('avatar:outfitChanged', () => playSfx('equip'));
  on('world:spotUsed', ({ kind }) => playSfx(kind === 'fish' ? 'splash' : kind === 'dig' ? 'place' : kind === 'flower' ? 'splash' : 'whoosh'));

  on('world:islandChanged', ({ from, to }) => {
    if (from !== null && from !== to) playSfx('travel');
    setMusicMood(moodFor(to));
  });
  // indoors the music moves "next door": filtered, warmer, fewer voices
  on('world:locationChanged', ({ location }) => setMusicInterior(location === 'home'));
  const syncMusicToWorld = () => {
    const w = useWorld.getState();
    setMusicMood(moodFor(w.currentIsland));
    setMusicInterior(w.location === 'home');
  };
  on('save:loaded', syncMusicToWorld);
  on('save:reset', () => resetCelebrations());
  on('save:imported', syncMusicToWorld);

  on('villager:talkStart', () => duckMusic(true, 'dialogue'));
  on('villager:talkEnd', () => duckMusic(false, 'dialogue'));
  on('ui:panelOpened', () => playSfx('open', { volume: 0.7 }));
}

function taskCardActive(): boolean {
  const s = useCelebration.getState();
  const isTask = (k: string | undefined) => k === 'task' || k === 'bigTask';
  return isTask(s.current?.kind) || s.queue.some((c) => isTask(c.kind));
}

/** Test helper: detach listeners so initJuice can run again. */
export function __resetJuiceForTests(): void {
  for (const off of offs.splice(0)) off();
  initialized = false;
}
