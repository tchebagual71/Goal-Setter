/** Bus wiring for progression. `initProgression()` is idempotent. */
import { bus } from '../core/events';
import { useUI } from '../core/ui-store';
import { handleDecorGroundTap, useDecor } from './decor-store';
import { isHomeNodeId } from './home';
import {
  autoClaimFreeNodes,
  buildLandmark,
  companionDef,
  grant,
  introduceCompanions,
  noteCompanionProgress,
  handleSpotUsed,
  handleTaskCompleted,
  packIndoorDecor,
  registerAllObstacles,
  revertCompletion,
  settleWallPieces,
  setupFreshSave,
  useProgress
} from './store';

let offs: (() => void)[] | null = null;

const STAGE_TOAST = [
  '',
  'Your home has a foundation! Keep finishing tasks to raise the frame.',
  'The timber frame is up! A few more tasks and your home is done.',
  'Your home is finished! Step inside and make it yours.'
] as const;

/** Wall pieces used to stand on the floor: hang them up, with one gentle note. */
function hangWallPieces(): void {
  const { moved, packed } = settleWallPieces();
  if (moved + packed === 0) return;
  const text = packed === 0 ? 'Your wall pieces now hang on the walls. Decorate any time to rearrange them.' : 'Your wall pieces now hang on the walls. What did not fit is safe in your bag.';
  useUI.getState().toast({ text, tone: 'info', ttlMs: 6000 });
}

/** Older saves had indoor furniture out on the islands: pack it for the new home, with one gentle note. */
function packForHome(): void {
  if (packIndoorDecor() > 0) {
    useUI.getState().toast({ text: 'Your furniture is packed and waiting for your new home.', tone: 'info', ttlMs: 6000 });
  }
}

/** A note for each companion that was just earned, with a way to choose who follows. */
function meetCompanions(): void {
  const fresh = introduceCompanions();
  if (fresh.length === 0) return;
  const def = companionDef(fresh[fresh.length - 1]);
  const first = useProgress.getState().companion.seen.length === fresh.length;
  useUI.getState().toast({
    text: first ? `${def.name} wants to tag along! Your finished tasks brought a little friend.` : fresh.length > 1 ? `${fresh.length} new little friends would like to follow you!` : `${def.name} would like to follow you!`,
    tone: 'reward',
    ttlMs: 7000,
    action: { label: 'Meet them', run: () => useUI.getState().openPanel('villagerQuests', { tab: 'friends' }) }
  });
}

export function initProgression(): void {
  if (offs) return;
  offs = [
    bus.on('task:completed', ({ record }) => handleTaskCompleted(record)),
    bus.on('task:uncompleted', ({ record }) => revertCompletion(record)),
    bus.on('goal:completed', ({ goal, reward }) => {
      const r = reward ?? { coins: 0, stars: 0, xp: 0, items: [] };
      if (r.coins > 0 || r.stars > 0 || r.xp > 0 || (r.items?.length ?? 0) > 0) grant(r, 'goal');
      buildLandmark(goal);
      noteCompanionProgress({ goalBuilt: true });
      setTimeout(meetCompanions, 2600);
    }),
    // The longest streak ever reached earns companion variants; a streak that ends takes nothing back.
    bus.on('streak:changed', ({ best, current }) => {
      noteCompanionProgress({ streakBest: Math.max(best, current) });
      setTimeout(meetCompanions, 1800);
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
      if (prev.decorating && !s.decorating) useDecor.getState().forget();
    }),
    bus.on('world:islandChanged', () => {
      useDecor.getState().cancel();
      registerAllObstacles();
    }),
    bus.on('world:locationChanged', () => {
      // Decorating is per place: stepping through the door ends the session.
      if (useUI.getState().decorating) useDecor.getState().finish();
      else useDecor.getState().cancel();
    }),
    bus.on('unlock:claimed', ({ node }) => {
      if (!isHomeNodeId(node.id)) return;
      // The walls just moved outward: carry their pictures along.
      useDecor.getState().forget();
      settleWallPieces();
    }),
    bus.on('home:stageChanged', ({ stage }) => {
      useUI.getState().toast({ text: STAGE_TOAST[stage], tone: 'success', ttlMs: 6000, notice: true });
    }),
    bus.on('save:loaded', ({ fresh }) => {
      if (fresh) setupFreshSave();
      else autoClaimFreeNodes();
      // After core has reported the lifetime task count for this save.
      setTimeout(meetCompanions, 1500);
      packForHome();
      hangWallPieces();
      registerAllObstacles();
    }),
    bus.on('save:reset', () => {
      useDecor.getState().forget();
      setupFreshSave();
      registerAllObstacles();
    }),
    bus.on('save:imported', () => {
      useDecor.getState().forget();
      autoClaimFreeNodes();
      packForHome();
      hangWallPieces();
      registerAllObstacles();
    })
  ];
}

/** Test helper: detach listeners so init can run again. */
export function __resetProgressionListeners(): void {
  offs?.forEach((off) => off());
  offs = null;
}
