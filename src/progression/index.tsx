/**
 * Progression public API. OWNER: progression agent.
 * Wallet & levels, unlock tree, shop, catalog, inventory & decorating, landmarks and surprise gifts.
 */
import { lazyComponent } from '../core/lazy';
export {
  useProgress,
  grant,
  getUnlockTree,
  getUnlockNode,
  availableUnlocks,
  nextUnlock,
  isIslandUnlocked,
  isVillagerUnlocked,
  isLandmarkUnlocked,
  isToolUnlocked,
  hasTool,
  ownsItem,
  shopStock,
  buyBlocker,
  discoveredCount,
  landmarkPosition,
  homeStage,
  isHomeBuilt,
  homeRoomLevel,
  noteLifetimeTasks,
  activeCompanion,
  homeExterior,
  wishGoal,
  canWish,
  type WishGoal,
  blossomStatus,
  blossomTrackBase,
  claimableBlossoms,
  currentBlossomOffer,
  type HomeState,
  type ProgressState,
  type GrantSource
} from './store';
// The companion who follows the player (earned by real tasks; see ./companion.ts for the rules).
export { COMPANIONS, companionDef, earnedCompanions, followingCompanion, isEarned, needText, progressOf, type CompanionDef, type CompanionId, type CompanionState } from './companion';
export { levelForXp, xpToNext, totalXpForLevel } from './levels';
export { useDecor, type DecorState } from './decor-store';
export {
  BLOSSOM_STEP,
  BLOSSOM_COINS,
  blossomProgressText,
  isBlossomNodeId,
  rewardKey as blossomRewardKey,
  type BlossomPick,
  type BlossomReward,
  type BlossomState,
  type BlossomStatus
} from './blossoms';
export {
  HOME_STAGE_TASKS,
  HOME_STAGE_NAMES,
  HOME_ROOM_SIZES,
  HOME_WALLS,
  HOME_FLOORS,
  HOME_ROOF_STYLES,
  HOME_DOOR_STYLES,
  HOME_DOOR_CELLS,
  homeStageFor,
  homeProgress,
  homeProgressText,
  homeHintText,
  homeRoomArea,
  homeRoomLevelFor,
  homeWindowCount,
  isHomeNodeId,
  type HomeProgress,
  type HomeRoomLevel,
  type HomeFloorStyle,
  type HomeWallStyle,
  type HomeColorStyle
} from './home';
export { setProgressList, setReward, type SetProgress } from './sets';
export { initProgression } from './listeners';
export { ItemIcon } from './ItemIcon';
// Panels are code-split: these wrappers load their chunk on first render (prefetched when idle).
export const ShopPanel = lazyComponent(() => import('./ShopPanel').then((m) => m.ShopPanel));
export const CatalogPanel = lazyComponent(() => import('./CatalogPanel').then((m) => m.CatalogPanel));
export const InventoryPanel = lazyComponent(() => import('./InventoryPanel').then((m) => m.InventoryPanel));
export const StarTreePanel = lazyComponent(() => import('./StarTreePanel').then((m) => m.StarTreePanel));
export { DecorateToolbar } from './DecorateToolbar';
export { PlacedDecor } from './PlacedDecor';
export { Landmarks } from './Landmarks';
