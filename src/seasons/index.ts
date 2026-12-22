/**
 * Seasons public API: festivals, traveling visitors, the weekly Island Gazette and the calendar. OWNER: seasons.
 */
import { lazyComponent } from '../core/lazy';

export { initSeasons, newsNotice } from './init';
export {
  useSeasons,
  currentFestival,
  nextFestivals,
  lineSteps,
  claimableSteps,
  seasonsBadgeCount,
  unreadIssue,
  visitToday,
  type FestivalLine,
  type RefreshNews,
  type SeasonsPersisted,
  type SeasonsState,
  type VisitRecord,
  type VisitView
} from './store';
export type { FestivalOccurrence, StepView } from './logic/festivals';
export type { GazetteIssue } from './logic/gazette';
export { openSeasons, SEASONS_PANEL, type SeasonsTab } from './panel-id';
/** r3f: festival dressing (2 draw calls) and the visitor. Mount once inside the world scene. */
export { SeasonsScene, visitorRuntime } from './scene/SeasonsScene';
/** DOM: a chip for the HUD row and a row for the welcome-back card; both render nothing on ordinary days. */
export { SeasonsHudChip, SeasonsWelcomeRow } from './ui/surfaces';
// Code-split panel: loads its chunk on first render (prefetched when idle).
export const SeasonsPanel = lazyComponent(() => import('./ui/SeasonsPanel').then((m) => m.SeasonsPanel));
