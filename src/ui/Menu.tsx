/** The main menu sheet and the panel host. */
import { useCallback } from 'react';
import type { PanelId } from '../core/types';
import { Panel } from '../core/ui/kit';
import { useUI } from '../core/ui-store';
import { lazyComponent } from '../core/lazy';
import { WardrobePanel } from '../avatar';
import { CatalogPanel, InventoryPanel, ShopPanel, StarTreePanel, availableUnlocks, useProgress } from '../progression';
import { useQuests } from '../quests';
import { SeasonsPanel, seasonsBadgeCount, useSeasons } from '../seasons';
import { VillagerQuestsPanel, claimableQuestCount, useVillagers } from '../villagers';
import { Icon, type IconName } from './icons';
import { QuestLogPanel } from './QuestLog';
import { useUILocal } from './store';
import { TaskEditorPanel } from './TaskEditor';

// Code-split (prefetched when idle); the quest log and the task editor stay in the main bundle: adding or finishing
// a task never waits for a download.
const GoalsPanel = lazyComponent(() => import('./Goals').then((m) => m.GoalsPanel));
const TravelPanel = lazyComponent(() => import('./Travel').then((m) => m.TravelPanel));
const SettingsPanel = lazyComponent(() => import('./Settings').then((m) => m.SettingsPanel));
const StatsPanel = lazyComponent(() => import('./Stats').then((m) => m.StatsPanel));

interface MenuEntry {
  panel: PanelId;
  testId: string;
  label: string;
  icon: IconName;
  tint: string;
}

/** Two tidy shelves: what you are doing, and the island it builds. Every tile is one tap from any screen. */
const GROUPS: { id: string; title: string; entries: MenuEntry[] }[] = [
  {
    id: 'quests',
    title: 'Your quests',
    entries: [
      { panel: 'questLog', testId: 'menu-questLog', label: 'Quest Log', icon: 'list', tint: 'var(--c-mint)' },
      { panel: 'goals', testId: 'menu-goals', label: 'Goals', icon: 'flag', tint: 'var(--c-peach)' },
      { panel: 'villagerQuests', testId: 'menu-villagerQuests', label: 'Bonus Quests', icon: 'chat', tint: 'var(--c-pink)' },
      { panel: 'stats', testId: 'menu-stats', label: 'Stats', icon: 'chart', tint: '#d9c8ee' }
    ]
  },
  {
    id: 'island',
    title: 'Your island',
    entries: [
      { panel: 'starTree', testId: 'menu-starTree', label: 'Star Tree', icon: 'tree', tint: 'var(--c-lemon)' },
      { panel: 'shop', testId: 'menu-shop', label: 'Shop', icon: 'bag', tint: 'var(--c-sky)' },
      { panel: 'wardrobe', testId: 'menu-wardrobe', label: 'Wardrobe', icon: 'shirt', tint: 'var(--c-lilac)' },
      { panel: 'inventory', testId: 'menu-decorate', label: 'Decorate', icon: 'sofa', tint: 'var(--c-leaf)' },
      { panel: 'catalog', testId: 'menu-catalog', label: 'Catalog', icon: 'catalog', tint: '#f3c9a3' },
      { panel: 'travel', testId: 'menu-travel', label: 'Travel', icon: 'boat', tint: '#9fd5e6' },
      { panel: 'seasons', testId: 'menu-seasons', label: 'Seasons', icon: 'calendar', tint: '#ffd9c7' },
      { panel: 'settings', testId: 'menu-settings', label: 'Settings', icon: 'gear', tint: 'var(--c-panel-2)' }
    ]
  }
];

/** Live badge counts for menu entries. */
export function useMenuBadges(): { starTree: number; villagerQuests: number; seasons: number } {
  useProgress((s) => s.stars);
  useProgress((s) => s.claimedUnlocks);
  useVillagers((s) => s.quests);
  useSeasons((s) => seasonsBadgeCount(s));
  // Festival steps are counted from the completion log, so the same number is also re-read when quests change.
  const seasons = useQuests(() => seasonsBadgeCount(useSeasons.getState()));
  return { starTree: availableUnlocks().length, villagerQuests: claimableQuestCount(), seasons };
}

export function MenuSheet() {
  const open = useUILocal((s) => s.menuOpen);
  const setMenu = useUILocal((s) => s.setMenu);
  const badges = useMenuBadges();
  const onClose = useCallback(() => setMenu(false), [setMenu]);
  if (!open) return null;

  return (
    <Panel
      title={
        <span className="ql-title">
          <Icon name="map" size={24} /> Island Menu
        </span>
      }
      onClose={onClose}
      testId="menu-sheet"
      className="mn-panel"
      shortcuts="add"
    >
      <nav aria-label="Island menu" className="mn-nav">
        {GROUPS.map((g) => (
          <section key={g.id} className="mn-group" aria-labelledby={`mn-${g.id}`}>
            <h3 className="ql-section mn-group__title" id={`mn-${g.id}`}>
              {g.title}
            </h3>
            <ul className="mn-grid">
              {g.entries.map((e) => {
                const badge = e.panel === 'starTree' ? badges.starTree : e.panel === 'villagerQuests' ? badges.villagerQuests : e.panel === 'seasons' ? badges.seasons : 0;
                return (
                  <li key={e.testId}>
                    <button
                      type="button"
                      className="mn-tile"
                      data-testid={e.testId}
                      style={{ ['--tint' as string]: e.tint }}
                      onClick={() => {
                        setMenu(false);
                        useUI.getState().openPanel(e.panel);
                      }}
                    >
                      <span className="mn-tile__icon">
                        <Icon name={e.icon} size={26} />
                      </span>
                      <span className="mn-tile__label">{e.label}</span>
                      {badge > 0 && (
                        <span className="ui-badge mn-tile__badge">
                          {badge}
                          <span className="sr-only"> ready</span>
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </nav>
    </Panel>
  );
}

/** Renders the single open panel (CONTRACTS §4.6). */
export function PanelHost() {
  const panel = useUI((s) => s.panel);
  const params = useUI((s) => s.params);
  switch (panel) {
    case 'questLog':
      return <QuestLogPanel />;
    case 'taskEditor':
      // Remount per task so the editor re-reads its initial values.
      return <TaskEditorPanel key={params.taskId ?? `new-${params.goalId ?? ''}`} />;
    case 'goals':
      return <GoalsPanel />;
    case 'travel':
      return <TravelPanel />;
    case 'settings':
      return <SettingsPanel />;
    case 'stats':
      return <StatsPanel />;
    case 'wardrobe':
      return <WardrobePanel />;
    case 'shop':
      return <ShopPanel />;
    case 'catalog':
      return <CatalogPanel />;
    case 'inventory':
      return <InventoryPanel />;
    case 'starTree':
      return <StarTreePanel />;
    case 'seasons':
      return <SeasonsPanel />;
    case 'villagerQuests':
      return <VillagerQuestsPanel />;
    default:
      return null;
  }
}
