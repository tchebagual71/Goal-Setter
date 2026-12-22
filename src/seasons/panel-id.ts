/** Opening the Seasons panel. OWNER: seasons. */
import type { PanelId } from '../core/types';
import { useUI } from '../core/ui-store';

export type SeasonsTab = 'festival' | 'calendar' | 'gazette' | 'visitor';

export const SEASONS_PANEL: PanelId = 'seasons';

export function openSeasons(tab?: SeasonsTab): void {
  useUI.getState().openPanel(SEASONS_PANEL, tab ? { tab } : {});
}

/** The one "what is new today" toast that may be up; the welcome-back card says the same, so its row takes it down. */
let newsToast: string | null = null;
export const setNewsToast = (id: string): void => {
  newsToast = id;
};
export const dismissNewsToast = (): void => {
  if (newsToast) useUI.getState().dismissToast(newsToast);
  newsToast = null;
};
