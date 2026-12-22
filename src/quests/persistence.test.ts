import { applySaveFile, buildSaveFile, getRegisteredSliceKeys } from '../core/save';
import { addDays, dayKeyToMs, setFrozenTime } from '../core/time';
import { hydrateQuests, resetQuests, serializeQuests, setDropTableSource, setQuestsRng, useQuests } from './store';
import { isGoalReady } from './selectors';
import { scriptedRng } from './test-helpers';

const DAY = '2024-06-03';
const q = () => useQuests.getState();

beforeEach(() => {
  resetQuests();
  setFrozenTime(dayKeyToMs(DAY) + 10 * 3600_000);
  setQuestsRng(scriptedRng([0.99]));
  setDropTableSource(() => []);
});
afterEach(() => {
  setFrozenTime(null);
  setQuestsRng(null);
  setDropTableSource(null);
});

describe('quests persistence', () => {
  it('registers the quests slice', () => {
    expect(getRegisteredSliceKeys()).toContain('quests');
  });

  it('round-trips through the save file (JSON)', () => {
    const g = q().addGoal({ title: 'Garden', landmarkId: 'lm', islandId: 'mossy-hollow' });
    const a = q().addTask({ title: 'Dig', goalId: g.id, subtasks: [{ title: 'gloves', done: true }], recurrence: { kind: 'weekly', interval: 1, daysOfWeek: [1, 3] } });
    q().addTask({ title: 'Plant', dueDate: addDays(DAY, 2), size: 'L', category: 'creative', pinned: true, pinnedDay: DAY });
    q().completeTask(a.id);
    const snapshot = serializeQuests();
    const json = JSON.stringify(buildSaveFile());
    resetQuests();
    expect(q().tasks).toHaveLength(0);
    applySaveFile(JSON.parse(json));
    expect(serializeQuests()).toEqual(snapshot);
  });

  it('old saves: completed goals stay completed, day pins are optional and validated', () => {
    hydrateQuests({
      tasks: [
        { id: 'a', title: 'Old step', status: 'done', completedAt: 5, goalId: 'built' },
        { id: 'b', title: 'Step', status: 'done', completedAt: 6, goalId: 'open' },
        { id: 'c', title: 'Pinned', pinnedDay: DAY },
        { id: 'd', title: 'Bad pin', pinnedDay: '2024-13-40' }
      ],
      goals: [
        { id: 'built', title: 'Built', landmarkId: 'lm', islandId: 'sprout-cove', status: 'complete', completedAt: 9, rewardClaimed: true },
        { id: 'open', title: 'Open', landmarkId: 'lm', islandId: 'sprout-cove', status: 'active' }
      ]
    });
    expect(q().goals.find((g) => g.id === 'built')).toMatchObject({ status: 'complete', completedAt: 9, rewardClaimed: true });
    expect(isGoalReady(q(), 'built')).toBe(false);
    // An active goal whose steps are all done waits for the player's confirmation.
    expect(q().goals.find((g) => g.id === 'open')).toMatchObject({ status: 'active', rewardClaimed: false });
    expect(isGoalReady(q(), 'open')).toBe(true);
    expect(q().tasks.find((t) => t.id === 'c')?.pinnedDay).toBe(DAY);
    expect('pinnedDay' in q().tasks.find((t) => t.id === 'd')!).toBe(false);
    expect('pinnedDay' in q().tasks.find((t) => t.id === 'a')!).toBe(false);
  });

  it('hydrate tolerates malformed data and drops bad entries', () => {
    hydrateQuests({
      tasks: [
        { id: 'ok', title: 'Fine task', status: 'done', completedAt: 5, size: 'XL', category: 'nope', dueDate: '2024-02-31', goalId: 'ghost', subtasks: [{ title: 'a' }, 3] },
        { id: 'ok', title: 'duplicate id' },
        { title: 'no id' },
        { id: 'blank', title: '   ' },
        'garbage',
        null
      ],
      goals: [{ id: 'g', title: 'Goal', islandId: 'atlantis', status: 'complete' }, { id: 'bad' }],
      completions: [
        { id: 'c1', taskId: 'ok', dayKey: addDays(DAY, -1), category: 'work', reward: { coins: 12.4, bonuses: [{ kind: 'weird' }] } },
        { id: 'c2', taskId: 'ok', dayKey: 'yesterday' }
      ],
      dailyCounts: { [addDays(DAY, -2)]: 2, junk: 4, [addDays(DAY, -3)]: -1 },
      streak: 'broken'
    });
    const s = q();
    expect(s.tasks).toHaveLength(1);
    expect(s.tasks[0]).toMatchObject({ id: 'ok', size: 'S', category: 'other', dueDate: null, goalId: null, status: 'done', completedAt: 5 });
    expect(s.tasks[0].subtasks).toHaveLength(1);
    expect(s.goals).toEqual([expect.objectContaining({ id: 'g', islandId: 'sprout-cove', status: 'complete', rewardClaimed: true })]);
    expect(s.completions).toHaveLength(1);
    expect(s.completions[0].reward.coins).toBe(12);
    expect(s.completions[0].reward.bonuses).toEqual([]);
    expect(s.dailyCounts).toEqual({ [addDays(DAY, -2)]: 2, [addDays(DAY, -1)]: 1 });
    expect(s.categoryCounts.work).toBe(1);
    // streak re-derived from day counts: two consecutive days ending yesterday
    expect(s.streak).toMatchObject({ current: 2, best: 2, lastActiveDay: addDays(DAY, -1) });
  });

  it('non-object data resets to defaults; actions still work after hydrate', () => {
    hydrateQuests(42);
    expect(q().tasks).toEqual([]);
    expect(q().streak.graceAvailable).toBe(1);
    const t = q().addTask({ title: 'After load' });
    expect(q().completeTask(t.id)).not.toBeNull();
  });

  it('applySaveFile resets the slice when validation fails', () => {
    q().addTask({ title: 'Will vanish' });
    applySaveFile({ game: 'tidy-isles', version: 1, savedAt: 0, slices: { quests: { version: 1, data: 'nope' } } });
    expect(q().tasks).toEqual([]);
  });
});
