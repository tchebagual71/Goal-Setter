/**
 * Celebration overlay (DOM, z 80). Shows the current card of the celebration queue. Effects (sound, confetti,
 * haptics, payout) are fired by the controller; this is the readable summary.
 *
 * Two kinds of card, and neither may get between the player and their next task:
 *  - task cards are not modal. Nothing but their small Continue button takes taps, focus stays where it was,
 *    and they leave on their own; the quest log, the + button and the Undo toast work straight through them.
 *  - the bigger cards (goal, level-up, unlock, gift, bonus quest, home) dim the world and take focus. A tap
 *    anywhere continues, and a tap that lands on a toast button, the + button, the quest-log button or a
 *    task checkbox under the card also does what it was for, so adding or completing never costs an extra tap.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import { CoinIcon, StarIcon } from '../../core/ui/kit';
import { useSettings } from '../../core/settings';
import { useUI } from '../../core/ui-store';
import type { CompletionRecord, Rarity, RewardBundle, TaskSize, ToolKind } from '../../core/types';
import { getIsland, getItem, getLandmark, getVillager, TOOL_ITEM_IDS } from '../../content';
import { ItemIcon } from '../../progression';
import { VillagerPortrait } from '../../villagers';
import { playSfx } from '../audio/sfx';
import { currentKey, playSting } from '../audio/stings';
import { semi } from '../audio/synth';
import { confettiAt, sparkleAt } from '../fx/confetti';
import { haptic } from '../fx/haptics';
import { glowAt } from '../fx/stage';
import type { Moment } from '../ladder/moments';
import { comboStep, keyShift } from '../ladder/phrase';
import { BlossomCoinsArt, IslandArt, LandmarkArt, ShopArt } from './art';
import { CountUp } from './CountUp';
import { taskTotals, type Card, type GiftCard, type GoalCard, type HomeCard, type LevelCard, type QuestCard, type TaskCard, type UnlockCard } from './queue';
import { dismissCelebration, useCelebration } from './store';
import './celebration.css';

const SIZE_LABEL: Record<TaskSize, string> = { S: 'Small quest', M: 'Quest reward', L: 'Big quest!' };
const RARITY_LABEL: Record<Rarity, string> = { common: 'Common', uncommon: 'Uncommon', rare: 'Rare', epic: 'Epic', legendary: 'Legendary' };
const LINE_MS = 260;

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

function rewardText(r: { coins: number; stars: number; xp: number }): string {
  const parts: string[] = [];
  if (r.coins) parts.push(`${r.coins} coins`);
  if (r.stars) parts.push(plural(r.stars, 'star', 'stars'));
  if (r.xp) parts.push(`${r.xp} XP`);
  return parts.join(', ');
}

/* ------------------------------------------------------------------ */
/* Small presentational pieces                                         */
/* ------------------------------------------------------------------ */

function Chips({ coins, stars, xp }: { coins: number; stars: number; xp: number }) {
  return (
    <span className="cel-chips">
      {coins !== 0 && (
        <span className="cel-chip cel-chip--coin">
          <CoinIcon size={16} />+{coins}
        </span>
      )}
      {stars !== 0 && (
        <span className="cel-chip cel-chip--star">
          <StarIcon size={16} />+{stars}
        </span>
      )}
      {xp !== 0 && <span className="cel-chip cel-chip--xp">+{xp} XP</span>}
    </span>
  );
}

interface Amounts {
  coins: number;
  stars: number;
  xp: number;
}

/**
 * Reward totals. A currency the card does not pay is left out entirely (no "+0"): `final` says what the card
 * ends up paying, so a task card that is still counting up keeps a stable layout from its first frame.
 */
function Totals({ coins, stars, xp, final }: Amounts & { final?: Amounts }) {
  const end = final ?? { coins, stars, xp };
  if (end.coins <= 0 && end.stars <= 0 && end.xp <= 0) return null;
  return (
    <div className="cel-totals" aria-hidden="true">
      {end.coins > 0 && (
        <span className="cel-total cel-total--coin">
          <CoinIcon size={26} />
          <CountUp value={coins} prefix="+" />
        </span>
      )}
      {end.stars > 0 && (
        <span className="cel-total cel-total--star">
          <StarIcon size={26} />
          <CountUp value={stars} prefix="+" />
        </span>
      )}
      {end.xp > 0 && (
        <span className="cel-total cel-total--xp">
          <span className="cel-xp-badge">XP</span>
          <CountUp value={xp} prefix="+" />
        </span>
      )}
    </div>
  );
}

function FlameIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true">
      <path d="M10 1.8c.6 3-2.6 4.6-2.6 7.6 0 1 .5 1.8 1.2 2.2-.2-1.6.9-2.7 1.9-3.6.2 2 2.4 2.7 2.4 5 0 2.1-1.6 3.6-3.6 3.6S5.6 15 5.6 12.3C5.6 7.9 9.6 6 10 1.8z" fill="#ff8a4c" />
      <path d="M10.2 11c.9 1.1 1.6 1.8 1.6 3.1 0 1-.8 1.8-1.8 1.8s-1.8-.8-1.8-1.8c0-1.3 1.2-1.9 2-3.1z" fill="#ffd166" />
    </svg>
  );
}

function GiftBoxIcon({ color }: { color: string }) {
  return (
    <svg width="84" height="84" viewBox="0 0 84 84" aria-hidden="true" className="cel-giftbox-svg">
      <g>
        <rect x="12" y="24" width="60" height="14" rx="5" fill={color} />
        <rect x="37" y="24" width="10" height="14" fill="#fff6d6" />
        <path d="M42 24c-6-10-18-10-16-3 1 4 10 3 16 3zm0 0c6-10 18-10 16-3-1 4-10 3-16 3z" fill="#fff6d6" stroke="#e8c97a" strokeWidth="1.5" />
      </g>
      <rect x="16" y="38" width="52" height="34" rx="6" fill={color} />
      <rect x="16" y="38" width="52" height="34" rx="6" fill="rgba(0,0,0,0.08)" />
      <rect x="37" y="38" width="10" height="34" fill="#fff6d6" />
    </svg>
  );
}

function Shell({ kind, children, tone }: { kind: Card['kind']; children: ReactNode; tone?: string }) {
  return (
    <div className={`cel-card cel-card--${kind}`} style={tone ? ({ '--cel-tone': tone } as CSSProperties) : undefined}>
      <div className="cel-card__rays" aria-hidden="true" />
      {children}
    </div>
  );
}

function CheckIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 12.5l4.6 4.6L19.5 7.2" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function SunIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true">
      <circle cx="10" cy="10" r="4.2" fill="#ffb347" />
      <g stroke="#ffb347" strokeWidth="1.8" strokeLinecap="round">
        <path d="M10 1.6v2.2M10 16.2v2.2M1.6 10h2.2M16.2 10h2.2M4 4l1.6 1.6M14.4 14.4L16 16M16 4l-1.6 1.6M5.6 14.4L4 16" />
      </g>
    </svg>
  );
}

const TUNE_SHOWN = 12;

/**
 * The day's tune so far, one dot per finished task at the height of the note it played (ladder/phrase.ts).
 * The newest dot pops in; a long day shows its latest bars.
 */
function Tune({ count }: { count: number }) {
  const from = Math.max(0, count - TUNE_SHOWN);
  const dots: number[] = [];
  for (let i = from; i < count; i++) dots.push(i);
  return (
    <span className="cel-tune" aria-hidden="true">
      {dots.map((i) => (
        <i key={i} className={i === count - 1 ? 'is-new' : undefined} style={{ '--cel-note': comboStep(i) } as CSSProperties} />
      ))}
    </span>
  );
}

const isRare = (rarity: Rarity) => rarity !== 'common' && rarity !== 'uncommon';

/**
 * A variable reward opening: a wrapped box that holds its breath (a rising trill, a quickening wobble), then
 * opens with the rarity's colour. Under reduced motion the item is simply there. `children` is what was inside.
 */
function Reveal({ rarity, reduced, sound, children }: { rarity: Rarity; reduced: boolean; sound: 'drop' | 'gift'; children: ReactNode }) {
  const [open, setOpen] = useState(reduced);
  const ref = useRef<HTMLDivElement>(null);
  const opened = useRef(false);

  useEffect(() => {
    const reveal = () => {
      if (opened.current) return;
      opened.current = true;
      const pitch = semi(keyShift(currentKey()));
      if (sound === 'gift') playSfx('gift', { pitch });
      else playSfx(isRare(rarity) ? 'rareDrop' : 'drop', { pitch });
      haptic(isRare(rarity) ? 'big' : 'success');
      const r = ref.current?.getBoundingClientRect();
      if (r && r.width > 0) {
        const x = r.left + r.width / 2;
        const y = r.top + r.height / 2;
        if (reduced) sparkleAt(x, y, 6);
        else {
          glowAt(x, y, { radius: 90, alpha: isRare(rarity) ? 0.55 : 0.4 });
          confettiAt(x, y, isRare(rarity) ? 46 : 22, { power: 620, treasure: 0.35 });
        }
      }
      setOpen(true);
    };
    if (reduced) {
      reveal();
      return;
    }
    playSting('suspense');
    const id = setTimeout(reveal, 940);
    return () => clearTimeout(id);
  }, [reduced, rarity, sound]);

  return (
    <div ref={ref} className={`cel-drop cel-drop--${rarity}${open ? ' is-open' : ' is-closed'}`} style={{ '--cel-rarity': `var(--rarity-${rarity})` } as CSSProperties}>
      {open ? (
        <>
          <div className="cel-drop__glow" aria-hidden="true" />
          {children}
        </>
      ) : (
        <div className="cel-giftbox" aria-hidden="true">
          <GiftBoxIcon color="var(--c-pink)" />
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Task                                                                */
/* ------------------------------------------------------------------ */

interface Line {
  key: string;
  label: string;
  coins: number;
  stars: number;
  xp: number;
}

function taskLines(card: TaskCard): Line[] {
  const recs = card.records;
  const last = recs[recs.length - 1];
  const lines: Line[] = [];
  if (recs.length > 1) {
    const earlier = recs.slice(0, -1).reduce((a, r) => ({ coins: a.coins + r.reward.coins, stars: a.stars + r.reward.stars, xp: a.xp + r.reward.xp }), { coins: 0, stars: 0, xp: 0 });
    lines.push({ key: 'earlier', label: recs.length === 2 ? 'Earlier quest' : `${recs.length - 1} earlier quests`, ...earlier });
  }
  lines.push({ key: 'base', label: SIZE_LABEL[last.size], ...last.reward.base });
  last.reward.bonuses.forEach((b, i) => lines.push({ key: `b${i}-${b.kind}`, label: b.label, coins: b.coins, stars: b.stars, xp: b.xp }));
  return lines;
}

function latestDrop(records: CompletionRecord[]): { itemId: string; rarity: Rarity } | null {
  for (let i = records.length - 1; i >= 0; i--) {
    const d = records[i].reward.drop;
    if (d) return d;
  }
  return null;
}

function momentOf(moments: readonly Moment[], kind: Moment['kind']): Moment | undefined {
  return moments.find((m) => m.kind === kind);
}

function TaskView({ card, reduced }: { card: TaskCard; reduced: boolean }) {
  const lines = useMemo(() => taskLines(card), [card]);
  const last = card.records[card.records.length - 1];
  const [shown, setShown] = useState(reduced ? lines.length : 0);
  const drop = latestDrop(card.records);

  // fast-forward on merge
  useEffect(() => {
    if (card.merges > 0) setShown(lines.length);
  }, [card.merges, lines.length]);

  useEffect(() => {
    if (shown >= lines.length) return;
    const id = setTimeout(
      () => {
        const line = lines[shown];
        // the first line is the reward itself, which the impact already sounded
        if (shown > 0) playSfx(line.stars > 0 ? 'star' : 'pop', { pitch: semi(keyShift(currentKey()) + shown * 2), volume: 0.5 });
        setShown((s) => Math.min(lines.length, s + 1));
      },
      shown === 0 ? 180 : LINE_MS
    );
    return () => clearTimeout(id);
  }, [shown, lines]);

  const allShown = shown >= lines.length;

  const totals = useMemo(() => {
    if (allShown) return taskTotals(card);
    return lines.slice(0, shown).reduce((a, l) => ({ coins: a.coins + l.coins, stars: a.stars + l.stars, xp: a.xp + l.xp }), { coins: 0, stars: 0, xp: 0 });
  }, [allShown, card, lines, shown]);

  const finalTotals = useMemo(() => taskTotals(card), [card]);
  const n = card.records.length;
  const combo = last.reward.tasksToday;
  const streak = last.reward.streakDays;
  const item = drop ? getItem(drop.itemId) : undefined;
  // the first-of-the-day bonus line already says it when there is one
  const first = last.reward.bonuses.some((b) => b.kind === 'firstOfDay') ? undefined : momentOf(card.moments, 'firstToday');
  const milestone = momentOf(card.moments, 'streak');
  const clear = momentOf(card.moments, 'dayClear');
  // A reward with no bonuses needs no breakdown: the totals say it all, and the card stays small.
  const breakdown = lines.length > 1;

  return (
    <Shell kind={card.kind}>
      <div className="cel-head">
        <span className="cel-check" aria-hidden="true">
          <CheckIcon />
        </span>
        <div className="cel-head__text">
          <div className="cel-kicker">{card.kind === 'bigTask' ? 'Big quest complete!' : n > 1 ? `${n} quests complete!` : 'Quest complete!'}</div>
          <h2 className="cel-title" key={`t${card.merges}`}>
            {last.taskTitle}
          </h2>
        </div>
      </div>
      {(combo >= 2 || streak >= 2 || first) && (
        <div className="cel-badges">
          {first && (
            <span className="cel-badge cel-badge--first">
              <SunIcon /> {first.label}
            </span>
          )}
          {combo >= 2 && (
            <span className="cel-badge cel-badge--combo" key={`c${combo}`}>
              <Tune count={combo} />
              Combo ×{combo}
              {last.reward.comboMultiplier > 1 && <small> ({last.reward.comboMultiplier.toFixed(1)}x)</small>}
            </span>
          )}
          {streak >= 2 && (
            <span className={`cel-badge cel-badge--streak${milestone ? ' is-milestone' : ''}`}>
              <FlameIcon /> {milestone ? milestone.label : `${streak}-day streak`}
            </span>
          )}
        </div>
      )}
      {breakdown && (
        <ul className="cel-lines" aria-hidden="true">
          {/* every line has its place from the first frame, so the totals (where pieces may land) hold still */}
          {lines.map((l, i) => (
            <li key={l.key} className={i < shown ? 'cel-line is-in' : 'cel-line'}>
              <span className="cel-line__label">{l.label}</span>
              <Chips coins={l.coins} stars={l.stars} xp={l.xp} />
            </li>
          ))}
        </ul>
      )}
      <Totals {...totals} final={finalTotals} />
      {drop && allShown && (
        <Reveal rarity={drop.rarity} reduced={reduced} sound="drop" key={drop.itemId}>
          <div className="cel-drop__icon">
            <ItemIcon itemId={drop.itemId} size={56} />
          </div>
          <div className="cel-drop__text">
            <span className="cel-drop__rarity">{RARITY_LABEL[drop.rarity]} find!</span>
            {item && <span className="cel-drop__name">{item.name}</span>}
          </div>
        </Reveal>
      )}
      {clear && (
        <div className="cel-clear">
          <strong>{clear.label}</strong>
          <span>Your list is clear. The island is all yours.</span>
        </div>
      )}
      <p className="cel-sr">
        {n > 1 ? `${n} quests complete` : 'Quest complete'}: {last.taskTitle}.{rewardText(taskTotals(card)) ? ` You earned ${rewardText(taskTotals(card))}.` : ''}
        {first ? ` ${first.label}` : ''}
        {combo >= 2 ? ` Combo ${combo}.` : ''}
        {streak >= 2 ? ` ${streak}-day streak.` : ''}
        {drop && item ? ` ${RARITY_LABEL[drop.rarity]} find: ${item.name}.` : ''}
        {clear ? ` ${clear.label}` : ''}
      </p>
    </Shell>
  );
}

/* ------------------------------------------------------------------ */
/* Other cards                                                         */
/* ------------------------------------------------------------------ */

function RewardBlock({ reward }: { reward: RewardBundle }) {
  return (
    <>
      <Totals coins={reward.coins} stars={reward.stars} xp={reward.xp} />
      {reward.items.length > 0 && (
        <div className="cel-items">
          {reward.items.slice(0, 4).map((id, i) => (
            <span className="cel-item" key={`${id}-${i}`}>
              <ItemIcon itemId={id} size={44} />
              <span className="cel-item__name">{getItem(id)?.name ?? ''}</span>
            </span>
          ))}
        </div>
      )}
    </>
  );
}

function GoalView({ card }: { card: GoalCard }) {
  const lm = card.landmarkId ? getLandmark(card.landmarkId) : undefined;
  return (
    <Shell kind="goal" tone="var(--c-lemon)">
      <div className="cel-banner">Goal achieved!</div>
      {lm && (
        <div className="cel-hero" data-testid="celebration-hero">
          <LandmarkArt landmarkId={lm.id} size={112} />
        </div>
      )}
      <h2 className="cel-title">{card.goalTitle}</h2>
      {lm && (
        <p className="cel-sub">
          A new landmark rises: <strong>{lm.name}</strong>
        </p>
      )}
      {card.reward && <RewardBlock reward={card.reward} />}
      <p className="cel-sr">
        Goal achieved: {card.goalTitle}.{lm ? ` Landmark built: ${lm.name}.` : ''}
        {card.reward ? ` You earned ${rewardText(card.reward)}.` : ''}
      </p>
    </Shell>
  );
}

function LevelView({ card }: { card: LevelCard }) {
  return (
    <Shell kind="levelUp" tone="var(--c-lilac)">
      <div className="cel-kicker">Level up!</div>
      <div className="cel-level" aria-hidden="true">
        <span>{card.level}</span>
      </div>
      <h2 className="cel-title">You reached level {card.level}</h2>
      <RewardBlock reward={card.reward} />
      <p className="cel-sr">
        Level up! You reached level {card.level}. {rewardText(card.reward)}
      </p>
    </Shell>
  );
}

function unlockTitle(card: UnlockCard): { kicker: string; title: string; sub: string } {
  const n = card.node;
  switch (n.kind) {
    case 'island': {
      let name: string;
      try {
        name = getIsland(n.targetId as Parameters<typeof getIsland>[0]).name;
      } catch {
        name = n.label;
      }
      return { kicker: 'New island charted!', title: name, sub: 'Visit it from the dock.' };
    }
    case 'villager': {
      const v = getVillager(n.targetId);
      return { kicker: 'A new neighbor!', title: v ? `${v.name} moved in` : n.label, sub: v ? `Say hi on ${safeIslandName(v.islandId)}.` : 'Come say hello!' };
    }
    case 'landmark':
      return { kicker: 'New landmark design!', title: getLandmark(n.targetId)?.name ?? n.label, sub: 'Pick it for your next big goal.' };
    case 'shopTier':
      return { kicker: 'New goods in the shop!', title: n.label, sub: 'Fresh items are on the shelves.' };
    case 'feature':
      if (n.id.startsWith('home:')) return { kicker: 'Home upgrade!', title: n.label, sub: 'More room to decorate. Everything stays where you put it.' };
      return { kicker: 'Something new!', title: n.label, sub: 'Find it in the menu.' };
  }
}

function safeIslandName(id: string): string {
  try {
    return getIsland(id as Parameters<typeof getIsland>[0]).name;
  } catch {
    return 'your island';
  }
}

/** The picture on an unlock card: what was just unlocked, drawn large. */
function UnlockHero({ card }: { card: UnlockCard }) {
  const n = card.node;
  switch (n.kind) {
    case 'island':
      return <IslandArt islandId={n.targetId} size={140} />;
    case 'landmark':
      return <LandmarkArt landmarkId={n.targetId} size={112} />;
    case 'shopTier':
      return <ShopArt size={104} />;
    case 'feature': {
      if (n.id.startsWith('home:')) return <HomeArt stage={3} />;
      const toolItem = TOOL_ITEM_IDS[n.targetId as ToolKind];
      return toolItem ? <ItemIcon itemId={toolItem} size={84} /> : null;
    }
    default:
      return null;
  }
}

function UnlockView({ card }: { card: UnlockCard }) {
  const t = unlockTitle(card);
  return (
    <Shell kind="unlock" tone="var(--c-mint)">
      <div className="cel-kicker">{t.kicker}</div>
      {card.node.kind === 'villager' ? (
        <div className="cel-portrait">
          <VillagerPortrait villagerId={card.node.targetId} size={88} />
        </div>
      ) : (
        <div className="cel-hero" data-testid="celebration-hero">
          <UnlockHero card={card} />
        </div>
      )}
      <h2 className="cel-title">{t.title}</h2>
      <p className="cel-sub">{t.sub}</p>
      <p className="cel-sr">
        {t.kicker} {t.title}. {t.sub}
      </p>
    </Shell>
  );
}

function QuestView({ card }: { card: QuestCard }) {
  const v = getVillager(card.quest.villagerId);
  return (
    <Shell kind="questClaim" tone="var(--c-peach)">
      <div className="cel-kicker">Bonus quest complete!</div>
      <div className="cel-portrait">
        <VillagerPortrait villagerId={card.quest.villagerId} size={72} />
      </div>
      <h2 className="cel-title">{card.quest.title}</h2>
      {v && <p className="cel-sub">{v.name} is thrilled!</p>}
      <RewardBlock reward={card.quest.reward} />
      <p className="cel-sr">
        Bonus quest complete: {card.quest.title}. {rewardText(card.quest.reward)}
      </p>
    </Shell>
  );
}

/** A Star Blossom claimed for its coin bundle: the opened blossom, and the coins counting up. */
function BlossomCoinsView({ card }: { card: GiftCard }) {
  const coins = card.coins ?? 0;
  return (
    <Shell kind="gift" tone="var(--c-lemon)">
      <div className="cel-kicker">A Star Blossom opened!</div>
      <div className="cel-hero" data-testid="celebration-hero">
        <BlossomCoinsArt size={112} />
      </div>
      <h2 className="cel-title">A bundle of coins</h2>
      <Totals coins={coins} stars={0} xp={0} />
      <p className="cel-sub">{card.blossomIndex ? `Star Blossom ${card.blossomIndex} burst into coins.` : card.message}</p>
      <p className="cel-sr">
        A Star Blossom opened: a bundle of {coins} coins. {card.message}
      </p>
    </Shell>
  );
}

function GiftView({ card, reduced }: { card: GiftCard; reduced: boolean }) {
  const v = card.fromVillagerId ? getVillager(card.fromVillagerId) : undefined;
  if (card.itemId === null) return <BlossomCoinsView card={card} />;
  const item = getItem(card.itemId);
  const kicker = v ? `A gift from ${v.name}` : card.message.startsWith('Star Blossom') ? 'A Star Blossom opened' : 'A surprise gift';
  return (
    <Shell kind="gift" tone="var(--c-pink)">
      <div className="cel-kicker">{kicker}!</div>
      <Reveal rarity={item?.rarity ?? 'common'} reduced={reduced} sound="gift">
        <div className="cel-drop__icon">
          <ItemIcon itemId={card.itemId} size={64} />
        </div>
        <div className="cel-drop__text">{item && <h2 className="cel-title cel-drop__name">{item.name}</h2>}</div>
      </Reveal>
      {card.message && <p className="cel-sub cel-quote">“{card.message}”</p>}
      <p className="cel-sr">
        {kicker}
        {item ? `: ${item.name}.` : '.'} {card.message}
      </p>
    </Shell>
  );
}

const HOME_COPY = [
  { kicker: '', title: '', sub: '' },
  { kicker: 'Your home is growing!', title: 'The foundation is laid', sub: 'Built by your finished tasks. Next up: the timber frame.' },
  { kicker: 'Your home is growing!', title: 'The timber frame is up', sub: 'It already looks like a house. A few more tasks and you can move in!' },
  { kicker: 'Welcome home!', title: 'Your cottage is finished', sub: 'Step inside on Sprout Cove and decorate it just the way you like.' }
] as const;

/** A little picture of the home at this stage (foundation, frame or finished cottage). */
function HomeArt({ stage }: { stage: HomeCard['stage'] }) {
  return (
    <svg className="cel-home" width="132" height="104" viewBox="0 0 132 104" aria-hidden="true">
      <ellipse cx="66" cy="92" rx="58" ry="9" fill="#bfe3a8" />
      <rect x="24" y="78" width="84" height="12" rx="4" fill="#cfc6b6" />
      {stage === 1 && (
        <>
          <rect x="30" y="72" width="72" height="7" rx="2" fill="#e3bf8f" />
          <rect x="40" y="62" width="34" height="5" rx="2" fill="#c89b6d" />
          <rect x="44" y="56" width="28" height="5" rx="2" fill="#e3bf8f" />
        </>
      )}
      {stage === 2 && (
        <g stroke="#c89b6d" strokeWidth="5" strokeLinecap="round" fill="none">
          <path d="M32 78V46M100 78V46M66 78V46M54 78V58M78 78V58" />
          <path d="M28 46h76M54 58h24" stroke="#9b7250" />
          <path d="M28 46l38-28 38 28M47 32v14M85 32v14" />
        </g>
      )}
      {stage === 3 && (
        <>
          <rect x="32" y="44" width="68" height="36" rx="3" fill="#fff1d6" stroke="#e9d3ac" strokeWidth="2" />
          <rect x="84" y="16" width="10" height="20" rx="2" fill="#d99484" />
          <path d="M22 48l44-32 44 32z" fill="#f2a093" stroke="#d9806f" strokeWidth="2" strokeLinejoin="round" />
          <rect x="58" y="56" width="16" height="24" rx="3" fill="#7cc4b8" />
          <circle cx="70" cy="69" r="1.8" fill="#ffd166" />
          <rect x="39" y="54" width="13" height="13" rx="2" fill="#ffe6a6" stroke="#fffaf0" strokeWidth="2" />
          <rect x="80" y="54" width="13" height="13" rx="2" fill="#ffe6a6" stroke="#fffaf0" strokeWidth="2" />
          <circle cx="30" cy="80" r="7" fill="#79c47a" />
          <circle cx="102" cy="80" r="7" fill="#79c47a" />
        </>
      )}
    </svg>
  );
}

function HomeView({ card }: { card: HomeCard }) {
  const t = HOME_COPY[card.stage] ?? HOME_COPY[1];
  return (
    <Shell kind="home" tone="var(--c-peach)">
      <div className="cel-kicker">{t.kicker}</div>
      <HomeArt stage={card.stage} />
      <h2 className="cel-title">{t.title}</h2>
      <p className="cel-sub">{t.sub}</p>
      <p className="cel-sr">
        {t.kicker} {t.title}. {t.sub}
      </p>
    </Shell>
  );
}

function CardView({ card, reduced }: { card: Card; reduced: boolean }) {
  switch (card.kind) {
    case 'task':
    case 'bigTask':
      return <TaskView card={card} reduced={reduced} />;
    case 'goal':
      return <GoalView card={card} />;
    case 'levelUp':
      return <LevelView card={card} />;
    case 'unlock':
      return <UnlockView card={card} />;
    case 'questClaim':
      return <QuestView card={card} />;
    case 'gift':
      return <GiftView card={card} reduced={reduced} />;
    case 'home':
      return <HomeView card={card} />;
  }
}

/* ------------------------------------------------------------------ */
/* Overlay                                                             */
/* ------------------------------------------------------------------ */

function isEditable(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement)) return false;
  return t.isContentEditable || t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT';
}

/** Phones held upright: the card docks to the top so the avatar (and the cheering villager) stay in view below. */
const DOCK_QUERY = '(max-width: 600px) and (min-height: 600px) and (orientation: portrait)';

interface Placement {
  /** Phones: the card is docked to the top. */
  docked: boolean;
  /** Where it starts (viewport px). 0 = wherever the stylesheet puts it. */
  top: number;
}

/** Bottom edge of the toasts the card has to stay under, or 0. If the whole stack is too tall, only Undo counts. */
function toastFloor(share: number): number {
  const limit = window.innerHeight * share;
  const stack = document.querySelector('.ui-toasts');
  const r = stack && stack.childElementCount > 0 ? stack.getBoundingClientRect() : null;
  if (!r || r.height === 0) return 0;
  if (r.bottom < limit) return r.bottom;
  const undo = stack?.querySelector('[data-testid="toast-undo"]')?.closest('.ui-toast')?.getBoundingClientRect();
  return undo && undo.height > 0 && undo.bottom < limit ? undo.bottom : 0;
}

/**
 * Where the card starts. On phones it is docked just under the toast stack when one is showing (so the Undo toast
 * stays visible above the card), otherwise just under the HUD's wallet (so the player sees the reward land in it).
 * On wider screens a task card keeps clear of the toasts in the same way. The offset only ever grows while cards
 * are up, so a toast timing out never makes the card jump.
 */
function useCardPlacement(active: boolean, modal: boolean): Placement {
  const [docked, setDocked] = useState(false);
  const [top, setTop] = useState(0);
  // Opening or closing a sheet moves the toast stack without changing its size.
  const sheet = useUI((s) => s.panel !== null || s.quickAddOpen);
  const again = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (!active || typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      setDocked(false);
      setTop(0);
      return;
    }
    const mq = window.matchMedia(DOCK_QUERY);
    let best = 0;
    const measure = () => {
      if (mq.matches) {
        const wallet = document.querySelector('[data-testid="hud-coins"]')?.getBoundingClientRect();
        if (wallet && wallet.height > 0 && wallet.bottom < window.innerHeight * 0.2) best = Math.max(best, Math.round(wallet.bottom + 10));
      }
      // Only toasts sitting in the upper part of the screen push the card down.
      const floor = mq.matches ? toastFloor(0.36) : modal ? 0 : toastFloor(0.5);
      if (floor > 0) best = Math.max(best, Math.round(floor + 8));
      setDocked(mq.matches);
      setTop(best);
    };
    measure();
    again.current = measure;
    // Layout is read only when something that decides the place has changed: the window, the wallet, the toasts
    // (one coming or going, or finishing its slide in).
    const stack = document.querySelector('.ui-toasts');
    const sizes = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    for (const el of [document.documentElement, stack, document.querySelector('[data-testid="hud-coins"]')]) if (el) sizes?.observe(el);
    const list = stack && typeof MutationObserver === 'function' ? new MutationObserver(measure) : null;
    if (stack) list?.observe(stack, { childList: true });
    stack?.addEventListener('animationend', measure);
    mq.addEventListener?.('change', measure);
    return () => {
      again.current = null;
      sizes?.disconnect();
      list?.disconnect();
      stack?.removeEventListener('animationend', measure);
      mq.removeEventListener?.('change', measure);
    };
  }, [active, modal]);
  useEffect(() => again.current?.(), [sheet]);
  return { docked, top };
}

/** Controls a big card must never keep the player from: adding a task and checking one off (CONTRACTS §7). */
const ESSENTIAL =
  '[data-testid="fab-add"], [data-testid="btn-questlog"], [data-testid="task-check"], [data-testid="next-up-check"], [data-testid="panel-add-task"], [data-testid="panel-questlog"], [data-testid="decorate-add-task"], [data-testid="decorate-quests"], button[aria-label="Add a task"], [data-testid="quickadd-submit"], [data-testid="quickadd-input"]';

/**
 * What a tap on a big card should also press: a toast button anywhere under the finger (Undo, mostly), or the
 * add / quest-log / check-off control that is directly under it. Anything else under the card is left alone, so
 * "tap anywhere to continue" cannot open a panel or walk the avatar by accident.
 */
function controlUnder(e: ReactMouseEvent): HTMLElement | null {
  if (e.detail === 0 || typeof document.elementsFromPoint !== 'function') return null;
  let top: HTMLElement | null = null;
  for (const el of document.elementsFromPoint(e.clientX, e.clientY)) {
    if (!(el instanceof HTMLElement) || el.closest('.cel-root')) continue;
    if (!top) top = el;
    if (!el.closest('.ui-toasts')) continue;
    const btn = el.closest('button');
    if (btn && !btn.disabled) return btn;
  }
  const ctl = top?.closest<HTMLElement>(ESSENTIAL) ?? null;
  return ctl && !(ctl as HTMLButtonElement).disabled ? ctl : null;
}

function CloseIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

export function CelebrationOverlay() {
  const current = useCelebration((s) => s.current);
  const reduced = useSettings((s) => s.settings.reducedMotion);
  const active = current !== null;
  const modal = active && current.kind !== 'task' && current.kind !== 'bigTask';
  const { docked, top } = useCardPlacement(active, modal);

  const dismissRef = useRef<HTMLButtonElement>(null);

  // Big cards, for keyboard and screen-reader users: move focus onto the overlay while it is up, keep Tab inside
  // it, and give focus back to whatever had it once the queue is done. Task cards leave focus alone, so the next
  // checkbox is still under the player's fingers.
  useEffect(() => {
    if (!modal) return;
    const prev = document.activeElement as HTMLElement | null;
    // Someone is typing their next task: leave the field (and the phone's keyboard) alone.
    if (isEditable(prev)) return;
    dismissRef.current?.focus({ preventScroll: true });
    return () => {
      if (prev && prev.isConnected && prev !== document.body) {
        prev.focus({ preventScroll: true });
        return;
      }
      // The opener left the DOM (e.g. a checked-off row animated away): land in the topmost open dialog instead.
      const dialogs = document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"]');
      const top = dialogs[dialogs.length - 1];
      top?.querySelector<HTMLElement>('button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])')?.focus({ preventScroll: true });
    };
  }, [modal]);

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Tab') {
        if (!modal || isEditable(e.target)) return;
        e.preventDefault();
        e.stopPropagation();
        dismissRef.current?.focus({ preventScroll: true });
        return;
      }
      // Escape always puts a card away. Enter and Space only belong to a big card: under a task card they
      // still press whatever has focus (the next checkbox, usually).
      const isDismissKey = e.key === 'Escape' || (modal && (e.key === 'Enter' || e.key === ' ') && !isEditable(e.target));
      if (!isDismissKey) return;
      e.preventDefault();
      e.stopPropagation();
      dismissCelebration();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [active, modal]);

  if (!current) return null;
  // Layers: backdrop (z 80) < effects canvas (z 85, juice/fx/stage.ts) < card (z 86). Confetti bursts out from
  // behind the card and falls around it, never across the title or the reward numbers.
  return (
    <>
      {modal && <div className={`cel-backdrop ${reduced ? 'cel-backdrop--reduced' : ''}`} aria-hidden="true" />}
      <div
        className={`cel-root ${reduced ? 'cel-root--reduced' : ''}`}
        data-testid="celebration"
        data-kind={current.kind}
        data-modal={modal ? 'true' : 'false'}
        data-docked={docked ? 'true' : undefined}
        style={docked || top > 0 ? ({ '--cel-dock-top': `${top}px` } as CSSProperties) : undefined}
      >
        {modal && (
          <button
            ref={dismissRef}
            type="button"
            className="cel-dismiss"
            data-testid="celebration-dismiss"
            aria-label="Continue"
            onMouseDown={(e) => {
              // a tap that continues does not take the keyboard away from a field someone is typing in
              if (isEditable(document.activeElement)) e.preventDefault();
            }}
            onClick={(e) => {
              const under = controlUnder(e);
              dismissCelebration();
              if (isEditable(under)) under?.focus();
              else under?.click();
            }}
          />
        )}
        <div className="cel-stage" role="status" aria-live="polite" key={current.key}>
          <CardView card={current} reduced={reduced} />
          {modal ? (
            <div className="cel-hint" aria-hidden="true">
              Tap to continue
            </div>
          ) : (
            <button type="button" className="cel-dismiss cel-dismiss--chip" data-testid="celebration-dismiss" aria-label="Continue" onClick={() => dismissCelebration()}>
              <CloseIcon />
            </button>
          )}
        </div>
      </div>
    </>
  );
}
