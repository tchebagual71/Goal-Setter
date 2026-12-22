/** Bus wiring for the seasons module (idempotent). OWNER: seasons. */
import { eventItemIds } from '../content';
import { bus } from '../core/events';
import { useUI } from '../core/ui-store';
import { todayKey } from '../core/time';
import { onFriendshipMilestone, setFestivalGreeter, setGuestTalkHandler } from '../villagers';
import { env } from './env';
import { completionsBetween, stepViews, occurrenceId } from './logic/festivals';
import { openSeasons, setNewsToast, type SeasonsTab } from './panel-id';
import { countingCompletions, currentFestival, useSeasons, visitToday, type RefreshNews } from './store';
import { startGuestChat } from './guestChat';

/** One gentle notice at most, for whatever is new today. Pure, so the wording is testable. */
export function newsNotice(n: RefreshNews): { text: string; tab: SeasonsTab } | null {
  if (n.leftBehind) return { text: `${n.leftBehind.visitor} left a thank-you for you: ${env.item(n.leftBehind.itemId)?.name ?? 'a small gift'}.`, tab: 'calendar' };
  const bits: string[] = [];
  if (n.festival) bits.push(`${n.festival.name} is here!`);
  if (n.visitor) bits.push(`${n.visitor.name} the ${n.visitor.role.toLowerCase()} is visiting the plaza today.`);
  if (n.issue) bits.push('A new Island Gazette is out.');
  if (n.settled && !n.festival) bits.push(`${n.settled.festival} left ${n.settled.tokens} festival ${n.settled.tokens === 1 ? 'token' : 'tokens'} in your pouch.`);
  if (bits.length === 0) return null;
  return { text: bits.slice(0, 2).join(' '), tab: n.festival ? 'festival' : n.visitor ? 'visitor' : n.issue ? 'gazette' : 'festival' };
}

function refresh(): void {
  const news = useSeasons.getState().refresh();
  // A brand-new island has enough to say on its first day; the HUD chip and the menu still show what is on.
  if (news.firstDay || !env.onboarded()) return;
  const notice = newsNotice(news);
  if (!notice) return;
  const id = useUI.getState().toast({ text: notice.text, tone: 'info', ttlMs: 7000, action: { label: 'Look', run: () => openSeasons(notice.tab) } });
  // The welcome-back card repeats these, but not the token or thank-you deliveries: those keep their toast.
  if (!news.leftBehind && (!news.settled || news.festival)) setNewsToast(id);
}

let started = false;

export function initSeasons(): void {
  if (started) return;
  started = true;

  setFestivalGreeter((def) => currentFestival()?.festival.greetings[def.personality] ?? null);
  setGuestTalkHandler((id) => startGuestChat(id));

  bus.on('save:loaded', refresh);
  bus.on('save:imported', refresh);
  bus.on('save:reset', refresh);
  bus.on('day:changed', refresh);

  /* festival steps finished by this very task: say so once, with the way to collect */
  bus.on('task:completed', ({ record }) => {
    const o = currentFestival();
    if (o) {
      const claimed = useSeasons.getState().lines[occurrenceId(o)]?.claimed ?? [];
      const after = countingCompletions(o.start, o.end);
      const before = after.filter((c) => c.id !== record.id);
      const was = new Set(stepViews(o.festival, before, claimed).filter((v) => v.done).map((v) => v.step.id));
      const fresh = stepViews(o.festival, after, claimed).filter((v) => v.done && !was.has(v.step.id));
      if (fresh.length > 0) {
        const tokens = fresh.reduce((n, v) => n + v.step.tokens, 0);
        useUI.getState().toast({
          text: fresh.length === 1 ? `${o.festival.name}: "${fresh[0].step.title}" is done!` : `${o.festival.name}: ${fresh.length} steps are done!`,
          tone: 'reward',
          ttlMs: 5000,
          action: { label: `Collect ${tokens}`, run: () => openSeasons('festival') }
        });
      }
    }
    const v = visitToday(useSeasons.getState());
    if (v?.quest && !v.visit.done && v.quest.complete && completionsBetween(env.completions(), todayKey(), todayKey()).length > 0) {
      const others = countingCompletions(v.visit.day, v.visit.day).filter((c) => c.id !== record.id);
      const wasReady = (v.quest.categories.length ? others.filter((c) => v.quest?.categories.includes(c.category)) : others).length >= v.quest.target;
      if (!wasReady && v.visit.met) {
        useUI.getState().toast({ text: `${v.visitor.name} has a thank-you for you.`, tone: 'reward', ttlMs: 5000, action: { label: 'Look', run: () => openSeasons('visitor') } });
      }
    }
  });

  /* the diary behind the gazette */
  const note = useSeasons.getState().noteDiary;
  bus.on('item:acquired', ({ itemId, source }) => {
    if (source !== 'starter') note({ day: todayKey(), kind: 'item', itemId });
  });
  bus.on('task:uncompleted', ({ record }) => {
    if (record.reward.items.length > 0) useSeasons.getState().forgetItems(record.dayKey, record.reward.items);
  });
  bus.on('unlock:claimed', ({ node }) => {
    if (node.kind === 'villager') note({ day: todayKey(), kind: 'neighbor', villagerId: node.targetId });
    else if (node.kind === 'island') note({ day: todayKey(), kind: 'island', islandId: node.targetId });
  });
  bus.on('level:up', ({ level }) => note({ day: todayKey(), kind: 'level', level }));
  onFriendshipMilestone((g) => note({ day: todayKey(), kind: 'friend', villagerId: g.villagerId, tier: g.tier }));
}

/** True for items that only the seasons module hands out (for shops and lists that want to label them). */
export const isEventItem = (id: string): boolean => eventItemIds().has(id);
