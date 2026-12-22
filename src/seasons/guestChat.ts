/** Talking to a traveling visitor (uses the villagers' dialogue box). OWNER: seasons. */
import type { VisitorDef } from '../content';
import { fillTokens, VISITOR_QUEST_COINS } from '../content';
import { useAvatar } from '../avatar';
import { bus } from '../core/events';
import { hashString } from '../core/rng';
import type { VillagerDef } from '../core/types';
import { useUI } from '../core/ui-store';
import { useVillagers, type GuestTalk } from '../villagers';
import { env } from './env';
import { openSeasons } from './panel-id';
import { useSeasons, visitToday, type VisitView } from './store';

/** A visitor in the shape the villager model, portrait and dialogue box draw. */
export function visitorAsVillager(v: VisitorDef): VillagerDef {
  return {
    id: v.id,
    name: v.name,
    species: v.species,
    personality: 'cheerful',
    islandId: 'sprout-cove',
    unlockStars: 0,
    colors: v.colors,
    outfit: v.outfit,
    voice: v.voice,
    catchphrase: '',
    favoriteCategory: 'home',
    bio: v.bio,
    birthday: { month: 1, day: 1 }
  };
}

const itemName = (id: string): string => env.item(id)?.name ?? 'something special';

/** Show what the visitor gave with the gift card. */
export function revealGift(itemId: string, message: string): void {
  bus.emit('gift:received', { itemId, fromVillagerId: null, message });
}

export function buyNow(view: VisitView): void {
  const r = useSeasons.getState().buyFromVisitor();
  if (r === 'ok') revealGift(view.visit.offer.itemId, `${view.visitor.name}: "${view.visitor.thanks}"`);
  else if (r === 'short') useUI.getState().toast({ text: 'Not quite enough coins right now. That is all right, travelers come back.', tone: 'info' });
}

export function tradeNow(view: VisitView, give: string): void {
  if (useSeasons.getState().tradeWithVisitor(give) === 'ok') revealGift(view.visit.offer.itemId, `${view.visitor.name}: "${view.visitor.thanks}"`);
}

export function claimNow(view: VisitView): void {
  if (useSeasons.getState().claimVisitorQuest() === 'ok') revealGift(view.visit.offer.itemId, `${view.visitor.name}: "${view.visitor.thanks}" (and ${VISITOR_QUEST_COINS} coins)`);
}

/** What the visitor says and which replies there are, for the state of today's visit. */
export function guestTalk(view: VisitView, player: string, coins: number): GuestTalk {
  const { visit, visitor, quest } = view;
  const { offer } = visit;
  const say = (t: string): string => fillTokens(t, { player, item: itemName(offer.itemId) });
  const hello = say(visitor.hello[hashString(`${visit.day}|${visitor.id}`) % visitor.hello.length]);
  const talk: GuestTalk = { def: visitorAsVillager(visitor), subtitle: `Traveling ${visitor.role.toLowerCase()}`, lines: [hello] };
  if (visit.done) {
    talk.lines = [say(visitor.thanks)];
    return talk;
  }
  if (offer.kind === 'sale') {
    const price = offer.price ?? 0;
    talk.lines.push(say(visitor.sale));
    talk.choices = [
      ...(coins >= price ? [{ label: `Buy it (${price} coins)`, run: () => buyNow(view) }] : []),
      { label: 'Let me look', run: () => openSeasons('visitor') },
      { label: 'Another time' }
    ];
  } else if (offer.kind === 'trade') {
    talk.lines.push(say(visitor.trade));
    talk.choices = [{ label: 'See what I have', run: () => openSeasons('visitor') }, { label: 'Not today' }];
  } else if (quest) {
    if (quest.complete) {
      talk.lines.push('You did it! I could tell from the way you walked up.');
      talk.choices = [{ label: 'Collect the thank-you', run: () => claimNow(view) }];
    } else {
      talk.lines.push(say(visitor.quest), `${quest.title}: ${quest.note}`);
      talk.choices = [{ label: 'Pick a task', run: () => useUI.getState().openPanel('questLog') }, { label: 'Good idea!' }];
    }
  }
  return talk;
}

export function startGuestChat(id: string): boolean {
  const view = visitToday(useSeasons.getState());
  if (!view || view.visitor.id !== id) return false;
  useSeasons.getState().meetVisitor();
  useVillagers.getState().startGuestTalk(guestTalk(view, useAvatar.getState().look.name || 'friend', env.coins()));
  return true;
}
