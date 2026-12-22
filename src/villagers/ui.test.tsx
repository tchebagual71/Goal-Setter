import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../content', () => ({ CONTENT: { villagers: [], dialogue: [], questTemplates: [] }, getIsland: () => ({ name: 'Sprout Cove' }), getItem: () => undefined, giftTable: () => [] }));
vi.mock('../progression', async () => {
  const rules = await import('../progression/companion');
  const state = { companion: rules.defaultCompanion(), home: { tasksBest: 0 }, setCompanion: () => {} };
  return { isVillagerUnlocked: () => true, ...rules, useProgress: Object.assign((pick: (s: typeof state) => unknown) => pick(state), { getState: () => state }) };
});
vi.mock('../quests', () => ({ selectOpenTasks: () => [], tasksCompletedOn: () => 0, useQuests: { getState: () => ({ streak: { current: 0 } }) } }));
vi.mock('../avatar', () => ({ useAvatar: { getState: () => ({ look: { name: 'Ada' } }) } }));
vi.mock('../world', () => ({ getClock: () => ({ hour: 10, season: 'summer' }), useWorld: { getState: () => ({ currentIsland: 'sprout-cove' }) } }));
const babble = vi.fn();
const duck = vi.fn();
vi.mock('../juice', () => ({ playBabble: (...a: unknown[]) => babble(...a), duckMusic: (on: boolean) => duck(on) }));

import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { SPECIES, AVATAR_STYLES, type CompletionRecord } from '../core/types';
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
import { FIXTURE_GIFTS, FIXTURE_LINES, FIXTURE_TEMPLATES, fixtureRecord, fixtureSocialEnv, fixtureVillager } from './testFixtures';
import { BonusQuestSummary } from './BonusQuestSummary';
import { SpeechBubble } from './SpeechBubble';
import { MIN_LABEL_CONTRAST, contrastRatio, labelInk } from './contrast';
import { useUI } from '../core/ui-store';

const villagers = [fixtureVillager()];
let records: CompletionRecord[] = [];

beforeEach(() => {
  cleanup();
  records = [];
  setFrozenTime(new Date(2026, 5, 15, 10).getTime());
  setVillagerEnv({
    ...fixtureSocialEnv(),
    villagers: () => villagers,
    lines: () => FIXTURE_LINES,
    templates: () => FIXTURE_TEMPLATES,
    giftTable: () => FIXTURE_GIFTS,
    isUnlocked: () => true,
    openTasks: () => [],
    tasksToday: () => 0,
    completionsOn: (day) => records.filter((r) => r.dayKey === day),
    taskById: () => null,
    streak: () => 1,
    playerName: () => 'Ada',
    hour: () => 10,
    season: () => 'summer',
    random: mulberry32(5)
  });
  useVillagers.setState({ quests: [], friendship: {}, lastTalkDay: {}, lastQuestDay: {}, dailyOfferDay: null, milestones: {}, birthdayQuestDay: {}, party: null, talkingTo: null, dialogue: null });
  useSettings.getState().update({ textSpeed: 'instant' });
});

afterAll(() => setFrozenTime(null));

describe('DialogueBox', () => {
  it('shows lines, advances, offers the claim, blocks input and ducks music', () => {
    records = [1, 2, 3, 4].map(() => fixtureRecord({ category: 'health' }));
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
    expect(screen.getByTestId('dialogue-choice-0').textContent).toBe('Claim reward');
    fireEvent.click(screen.getByTestId('dialogue-choice-0'));
    expect(useVillagers.getState().quests.some((q) => q.status === 'claimed')).toBe(true);
    act(() => {
      fireEvent.keyDown(window, { key: 'Escape' });
    });
    expect(screen.queryByTestId('dialogue-box')).toBeNull();
    expect(inputState.blocked).toBe(false);
    expect(duck).toHaveBeenLastCalledWith(false);
  });

  it('a quest in progress is explained without any accept button', () => {
    render(<DialogueBox />);
    act(() => useVillagers.getState().startTalk('v_test'));
    let guard = 0;
    while (screen.queryByTestId('dialogue-box') && guard++ < 12) {
      expect(screen.queryByTestId('dialogue-choice-0')).toBeNull();
      fireEvent.click(screen.getByTestId('dialogue-advance'));
    }
    expect(screen.queryByTestId('dialogue-box')).toBeNull();
    expect(useVillagers.getState().quests[0].status).toBe('active');
  });

  it('name tag and bubble name use an ink that is readable on the accent', () => {
    const rgb = (hex: string) => {
      const n = parseInt(hex.slice(1), 16);
      return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
    };
    for (const accent of ['#ffffff', '#fdf6e9', '#4a4f55']) {
      cleanup();
      const def = fixtureVillager({ colors: { body: '#c99a6b', accent, eyes: '#3a2a22' } });
      setVillagerEnv({ ...fixtureSocialEnv(), villagers: () => [def], lines: () => FIXTURE_LINES, templates: () => [], completionsOn: () => [], taskById: () => null, isUnlocked: () => true, openTasks: () => [], tasksToday: () => 0, streak: () => 1, playerName: () => 'Ada', hour: () => 10, season: () => 'summer', random: mulberry32(5) });
      render(<DialogueBox />);
      act(() => useVillagers.getState().startTalk('v_test'));
      const tag = screen.getByTestId('dialogue-box').querySelector('.dlg-tag') as HTMLElement;
      expect(tag.style.color).toBe(rgb(labelInk(accent).color));
      expect(contrastRatio(labelInk(accent).color, accent)).toBeGreaterThanOrEqual(MIN_LABEL_CONTRAST);
      expect(tag.classList.contains('dlg-tag--ink')).toBe(accent !== '#4a4f55');
      act(() => useVillagers.getState().endTalk());
      cleanup();
      render(<SpeechBubble def={def} text="Hello!" />);
      const name = screen.getByTestId('villager-bubble').querySelector('.vl-bubble__name') as HTMLElement;
      expect(name.style.color).toBe(rgb(labelInk(accent).color));
    }
  });

  it('types with babble at normal speed and completes instantly on tap', () => {
    vi.useFakeTimers();
    useSettings.getState().update({ textSpeed: 'normal' });
    render(<DialogueBox />);
    act(() => useVillagers.getState().startTalk('v_test'));
    act(() => {
      vi.advanceTimersByTime(200);
    });
    const text = screen.getByTestId('dialogue-box').querySelector('.dlg-text');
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
  it('lists today\'s quests with progress and no accept step, then claims a ready one', () => {
    records = [fixtureRecord({ category: 'health' })];
    useVillagers.getState().refreshDaily();
    render(<VillagerQuestsPanel />);
    expect(screen.getByTestId('vquests-panel')).toBeTruthy();
    const q = useVillagers.getState().quests[0];
    expect(document.querySelector('[data-testid^="vquest-accept-"]')).toBeNull();
    const card = screen.getByTestId('vquest-card');
    expect(card.getAttribute('data-status')).toBe('active');
    expect(screen.getByTestId('vquest-progress').textContent).toBe(`${q.progress}/${q.target}`);
    expect(q.progress).toBe(1); // the task done before the quest existed
    expect(screen.queryByTestId(`vquest-claim-${q.id}`)).toBeNull();
    act(() => useVillagers.setState({ quests: [{ ...useVillagers.getState().quests[0], status: 'complete', progress: q.target }] }));
    fireEvent.click(screen.getByTestId(`vquest-claim-${q.id}`));
    expect(useVillagers.getState().quests[0].status).toBe('claimed');
  });

  it('shows an empty state', () => {
    render(<VillagerQuestsPanel />);
    expect(screen.getByText(/No bonus quests right now/)).toBeTruthy();
  });
});

describe('BonusQuestSummary', () => {
  it('renders nothing without quests', () => {
    const { container } = render(<BonusQuestSummary />);
    expect(container.innerHTML).toBe('');
  });

  it('lists tracked quests with progress and opens the Bonus Quests panel', () => {
    records = [fixtureRecord({ category: 'health' })];
    useVillagers.getState().refreshDaily();
    render(<BonusQuestSummary />);
    const q = useVillagers.getState().quests[0];
    const row = screen.getByTestId('vquest-summary-item');
    expect(row.getAttribute('data-status')).toBe('active');
    expect(row.textContent).toContain(`1/${q.target}`);
    expect(row.textContent).toContain(q.title);
    act(() => useVillagers.setState({ quests: [{ ...q, status: 'complete', progress: q.target }] }));
    expect(screen.getByTestId('vquest-summary-item').textContent).toContain('Claim!');
    useUI.getState().closeAll();
    fireEvent.click(screen.getByTestId('vquest-summary-item'));
    expect(useUI.getState().panel).toBe('villagerQuests');
    useUI.getState().closeAll();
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

describe('friendship in the UI', () => {
  it('the dialogue shows the hearts and how far the next milestone is', () => {
    useVillagers.setState({ friendship: { v_test: 40 }, milestones: { v_test: 1 }, dailyOfferDay: '2026-06-15', lastTalkDay: { v_test: '2026-06-15' } });
    render(<DialogueBox />);
    act(() => useVillagers.getState().startTalk('v_test'));
    const bond = screen.getByTestId('dialogue-bond');
    expect(bond.textContent).toBe('Friends · 2 hearts to Close friends');
    expect(bond.getAttribute('data-tier')).toBe('1');
    expect(within(bond).getByRole('progressbar').getAttribute('aria-valuenow')).toBe('33');
    expect(screen.getByRole('img', { name: 'Friendship 4 of 10 hearts. Friends. 2 hearts to Close friends.' })).toBeTruthy();
    act(() => useVillagers.getState().endTalk());
  });

  it('the Friends tab lists neighbors with progress, keepsakes and the birthdays coming up', () => {
    const others = [
      fixtureVillager({ id: 'v_soon', name: 'Soony', birthday: { month: 6, day: 15 } }),
      fixtureVillager({ id: 'v_later', name: 'Latera', birthday: { month: 6, day: 20 } }),
      fixtureVillager({ id: 'v_locked', name: 'Locky', birthday: { month: 6, day: 16 } })
    ];
    setVillagerEnv({ ...fixtureSocialEnv(), villagers: () => [...villagers, ...others], lines: () => FIXTURE_LINES, templates: () => [], completionsOn: () => [], taskById: () => null, isUnlocked: (id) => id !== 'v_locked', openTasks: () => [], tasksToday: () => 0, streak: () => 1, playerName: () => 'Ada', hour: () => 10, season: () => 'summer', random: mulberry32(5) });
    useVillagers.setState({ friendship: { v_later: 100, v_test: 15 }, milestones: { v_later: 3 }, dailyOfferDay: '2026-06-15' });
    render(<VillagerQuestsPanel />);
    expect(screen.queryByTestId('vfriends')).toBeNull();
    fireEvent.click(screen.getByRole('tab', { name: 'Friends' }));
    // Soonest first; a villager who has not moved in is not listed; next year's birthday wraps round.
    const bdays = screen.getAllByTestId('vbirthday-row');
    expect(bdays.map((r) => r.getAttribute('data-villager-id'))).toEqual(['v_soon', 'v_later', 'v_test']);
    expect(bdays[0].textContent).toContain('Today! Say hello');
    expect(bdays[1].textContent).toContain('Jun 20');
    expect(bdays[1].textContent).toContain('In 5 days');
    expect(bdays[2].textContent).toContain('In 201 days');
    const rows = screen.getAllByTestId('vfriend-row');
    expect(rows.map((r) => r.getAttribute('data-villager-id'))).toEqual(['v_later', 'v_test', 'v_soon']);
    expect(within(rows[0]).getByTestId('vfriend-next').textContent).toBe('Best friends · Every milestone reached');
    expect(within(rows[0]).getByTestId('vfriend-keepsakes').textContent).toBe('3 of 3 keepsakes');
    expect(within(rows[1]).getByTestId('vfriend-next').textContent).toBe('1½ hearts to Friends');
    expect(within(rows[2]).getByTestId('vfriend-next').textContent).toBe('3 hearts to Friends');
  });

  it('opens on the Friends tab when asked to, and marks a birthday quest and better gift odds', () => {
    const bday = fixtureVillager({ id: 'v_bday', name: 'Candle', birthday: { month: 6, day: 15 } });
    setVillagerEnv({ ...fixtureSocialEnv(), villagers: () => [bday], lines: () => FIXTURE_LINES, templates: () => FIXTURE_TEMPLATES, giftTable: () => FIXTURE_GIFTS, completionsOn: () => [], taskById: () => null, isUnlocked: () => true, openTasks: () => [], tasksToday: () => 0, streak: () => 1, playerName: () => 'Ada', hour: () => 10, season: () => 'summer', random: mulberry32(5) });
    act(() => useVillagers.getState().refreshDaily());
    useUI.setState({ panel: 'villagerQuests', params: { tab: 'friends' } });
    const first = render(<VillagerQuestsPanel />);
    expect(screen.getByTestId('vfriends')).toBeTruthy();
    first.unmount();
    useUI.setState({ panel: 'villagerQuests', params: {} });
    render(<VillagerQuestsPanel />);
    const card = screen.getByTestId('vquest-card');
    expect(card.textContent).toContain('Candle · Birthday');
    expect(card.textContent).toContain('+ keepsake');
    expect(card.className).toContain('vq-card--birthday');
    useUI.setState({ panel: null, params: {} });
  });
});
