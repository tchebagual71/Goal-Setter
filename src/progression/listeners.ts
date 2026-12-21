/** Bus wiring for progression. `initProgression()` is idempotent. */
import { bus } from '../core/events';
import { useUI } from '../core/ui-store';
import { handleDecorGroundTap, useDecor } from './decor-store';
import {
  autoClaimFreeNodes,
  buildLandmark,
  grant,
  handleSpotUsed,
  handleTaskCompleted,
  registerAllObstacles,
  revertCompletion,
  setupFreshSave,
  useProgress
} from './store';

let offs: (() => void)[] | null = null;

export function initProgression(): void {
  if (offs) return;
  offs = [
    bus.on('task:completed', ({ record }) => handleTaskCompleted(record)),
    bus.on('task:uncompleted', ({ record }) => revertCompletion(record)),
    bus.on('goal:completed', ({ goal, reward }) => {
      const r = reward ?? { coins: 0, stars: 0, xp: 0, items: [] };
      if (r.coins > 0 || r.stars > 0 || r.xp > 0 || (r.items?.length ?? 0) > 0) grant(r, 'goal');
      buildLandmark(goal);
    }),
    bus.on('reward:grant', ({ source, reward }) => grant(reward, source)),
    bus.on('world:spotUsed', ({ kind }) => {
      handleSpotUsed(kind);
    }),
    bus.on('world:landmarkTap', ({ goalId }) => {
      const lm = useProgress.getState().landmarks.find((l) => l.goalId === goalId);
      if (lm) useUI.getState().toast({ text: `Built by finishing: ${lm.goalTitle}`, tone: 'info', ttlMs: 4000 });
    }),
    bus.on('world:groundTap', ({ x, z }) => handleDecorGroundTap(x, z)),
    useUI.subscribe((s, prev) => {
      if (prev.decorating && !s.decorating) useDecor.getState().cancel();
    }),
    bus.on('world:islandChanged', () => {
      useDecor.getState().cancel();
      registerAllObstacles();
    }),
    bus.on('save:loaded', ({ fresh }) => {
      if (fresh) setupFreshSave();
      else autoClaimFreeNodes();
      registerAllObstacles();
    }),
    bus.on('save:reset', () => {
      useDecor.getState().cancel();
      setupFreshSave();
      registerAllObstacles();
    }),
    bus.on('save:imported', () => {
      useDecor.getState().cancel();
      autoClaimFreeNodes();
      registerAllObstacles();
    })
  ];
}

/** Test helper: detach listeners so init can run again. */
export function __resetProgressionListeners(): void {
  offs?.forEach((off) => off());
  offs = null;
}
