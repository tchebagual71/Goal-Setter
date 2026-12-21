import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../content', () => ({ CONTENT: { villagers: [], dialogue: [], questTemplates: [] }, getIsland: () => ({ name: 'Sprout Cove' }), getItem: () => undefined, giftTable: () => [] }));
vi.mock('../progression', () => ({ isVillagerUnlocked: () => true }));
vi.mock('../quests', () => ({ selectOpenTasks: () => [], tasksCompletedOn: () => 0, useQuests: { getState: () => ({ streak: { current: 0 } }) } }));
vi.mock('../avatar', () => ({ useAvatar: { getState: () => ({ look: { name: 'Ada' } }) } }));
vi.mock('../world', () => ({ getClock: () => ({ hour: 10, season: 'summer' }), useWorld: { getState: () => ({ currentIsland: 'sprout-cove' }) } }));
const babble = vi.fn();
const duck = vi.fn();
vi.mock('../juice', () => ({ playBabble: (...a: unknown[]) => babble(...a), duckMusic: (on: boolean) => duck(on) }));

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SPECIES, AVATAR_STYLES } from '../core/types';
import { inputState } from '../core/input';
import { useSettings } from '../core/settings';
import { setFrozenTime } from '../core/time';
import { mulberry32 } from '../core/rng';
import { setVillagerEnv } from './env';
import { useVillagers } from './store';
import { DialogueBox } from './DialogueBox';
import { VillagerQuestsPanel } from './VillagerQuestsPanel';
import { VillagerFace } from './VillagerPortrait';
import { SPECIES_SPECS, hatParts } from './model/parts';
import { FIXTURE_GIFTS, FIXTURE_LINES, FIXTURE_TEMPLATES, fixtureVillager } from './testFixtures';

const villagers = [fixtureVillager()];

beforeEach(() => {
  cleanup();
  setFrozenTime(new Date(2026, 5, 15, 10).getTime());
  setVillagerEnv({
    villagers: () => villagers,
    lines: () => FIXTURE_LINES,
    templates: () => FIXTURE_TEMPLATES,
    giftTable: () => FIXTURE_GIFTS,
    isUnlocked: () => true,
    openTasks: () => [],
    tasksToday: () => 0,
    streak: () => 1,
    playerName: () => 'Ada',
    hour: () => 10,
    season: () => 'summer',
    random: mulberry32(5)
  });
  useVillagers.setState({ quests: [], friendship: {}, lastTalkDay: {}, lastQuestDay: {}, dailyOfferDay: null, talkingTo: null, dialogue: null });
  useSettings.getState().update({ textSpeed: 'instant' });
});

afterAll(() => setFrozenTime(null));

describe('DialogueBox', () => {
  it('shows lines, advances, offers choices, blocks input and ducks music', () => {
    render(<DialogueBox />);
    expect(screen.queryByTestId('dialogue-box')).toBeNull();
    act(() => useVillagers.getState().startTalk('v_test'));
    expect(screen.getByTestId('dialogue-box')).toBeTruthy();
    expect(inputState.blocked).toBe(true);
    expect(duck).toHaveBeenLastCalledWith(true);
    let guard = 0;
    while (!screen.queryByTestId('dialogue-choice-0') && guard++ < 10) {
      fireEvent.click(screen.getByTestId('dialogue-advance'));
    }
    expect(screen.getByTestId('dialogue-choice-0').textContent).toBe('Accept');
    fireEvent.click(screen.getByTestId('dialogue-choice-0'));
    expect(useVillagers.getState().quests.some((q) => q.status === 'active')).toBe(true);
    act(() => {
      fireEvent.keyDown(window, { key: 'Escape' });
    });
    expect(screen.queryByTestId('dialogue-box')).toBeNull();
    expect(inputState.blocked).toBe(false);
    expect(duck).toHaveBeenLastCalledWith(false);
  });

  it('types with babble at normal speed and completes instantly on tap', () => {
    vi.useFakeTimers();
    useSettings.getState().update({ textSpeed: 'normal' });
    render(<DialogueBox />);
    act(() => useVillagers.getState().startTalk('v_test'));
    act(() => {
      vi.advanceTimersByTime(200);
    });
    const text = screen.getByTestId('dialogue-advance').querySelector('.dlg-text');
    const partial = text?.textContent ?? '';
    const full = useVillagers.getState().dialogue?.lines[0] ?? '';
    expect(full.startsWith(partial)).toBe(true);
    expect(partial.length).toBeLessThan(full.length);
    expect(babble).toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('dialogue-advance'));
    expect(text?.textContent).toBe(full);
    expect(useVillagers.getState().dialogue?.index).toBe(0);
    act(() => useVillagers.getState().endTalk());
    vi.useRealTimers();
  });
});

describe('VillagerQuestsPanel', () => {
  it('lists offers, accepts, and claims ready quests', () => {
    useVillagers.getState().refreshDaily();
    render(<VillagerQuestsPanel />);
    expect(screen.getByTestId('vquests-panel')).toBeTruthy();
    const q = useVillagers.getState().quests[0];
    fireEvent.click(screen.getByTestId(`vquest-accept-${q.id}`));
    expect(useVillagers.getState().quests[0].status).toBe('active');
    act(() => useVillagers.setState({ quests: [{ ...useVillagers.getState().quests[0], status: 'complete', progress: q.target }] }));
    fireEvent.click(screen.getByTestId(`vquest-claim-${q.id}`));
    expect(useVillagers.getState().quests[0].status).toBe('claimed');
  });

  it('shows an empty state', () => {
    render(<VillagerQuestsPanel />);
    expect(screen.getByText(/No bonus quests right now/)).toBeTruthy();
  });
});

describe('models & portraits', () => {
  it('every species has a model spec and renders a portrait', () => {
    for (const species of SPECIES) {
      expect(SPECIES_SPECS[species]).toBeDefined();
      const { container, unmount } = render(<VillagerFace def={fixtureVillager({ species })} size={40} />);
      expect(container.querySelector('svg')).toBeTruthy();
      unmount();
    }
  });

  it('every hat style is drawable (none draws nothing)', () => {
    for (const style of AVATAR_STYLES.hat) {
      const parts = hatParts(style, 0.26);
      if (style === 'none') expect(parts).toHaveLength(0);
      else expect(parts.length).toBeGreaterThan(0);
    }
  });
});
