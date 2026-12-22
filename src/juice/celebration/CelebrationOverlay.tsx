/**
 * Celebration overlay (DOM, z 80). Shows the current card of the celebration queue; tap anywhere,
 * Enter, Space or Escape dismisses. Effects (sound, confetti, haptics) are fired by the controller.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import { CoinIcon, StarIcon } from '../../core/ui/kit';
import { useSettings } from '../../core/settings';
import type { CompletionRecord, Rarity, RewardBundle, TaskSize, ToolKind } from '../../core/types';
import { getIsland, getItem, getLandmark, getVillager, TOOL_ITEM_IDS } from '../../content';
import { ItemIcon } from '../../progression';
import { VillagerPortrait } from '../../villagers';
import { playSfx } from '../audio/sfx';
import { semi } from '../audio/synth';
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
          <CountUp value={coins} tick="coin" prefix="+" />
        </span>
      )}
      {end.stars > 0 && (
        <span className="cel-total cel-total--star">
          <StarIcon size={26} />
          <CountUp value={stars} tick="star" prefix="+" />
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

function TaskView({ card, reduced }: { card: TaskCard; reduced: boolean }) {
  const lines = useMemo(() => taskLines(card), [card]);
  const last = card.records[card.records.length - 1];
  const [shown, setShown] = useState(reduced ? lines.length : 0);
  const drop = latestDrop(card.records);
  const [dropStage, setDropStage] = useState<'hidden' | 'box' | 'open'>('hidden');

  // fast-forward on merge
  useEffect(() => {
    if (card.merges > 0) setShown(lines.length);
  }, [card.merges, lines.length]);

  useEffect(() => {
    if (shown >= lines.length) return;
    const id = setTimeout(
      () => {
        const line = lines[shown];
        playSfx(line.stars > 0 ? 'star' : 'pop', { pitch: semi(shown * 1.5), volume: 0.6 });
        setShown((s) => Math.min(lines.length, s + 1));
      },
      shown === 0 ? 320 : LINE_MS
    );
    return () => clearTimeout(id);
  }, [shown, lines]);

  const allShown = shown >= lines.length;
  useEffect(() => {
    if (!drop || !allShown || dropStage === 'open') return;
    if (reduced) {
      setDropStage('open');
      playSfx(drop.rarity === 'common' || drop.rarity === 'uncommon' ? 'drop' : 'rareDrop');
      return;
    }
    const id = setTimeout(
      () => {
        if (dropStage === 'hidden') {
          setDropStage('box');
          playSfx('pop');
        } else {
          setDropStage('open');
          playSfx(drop.rarity === 'common' || drop.rarity === 'uncommon' ? 'drop' : 'rareDrop');
        }
      },
      dropStage === 'hidden' ? 250 : 850
    );
    return () => clearTimeout(id);
  }, [drop, allShown, dropStage, reduced]);

  const totals = useMemo(() => {
    if (allShown) return taskTotals(card);
    return lines.slice(0, shown).reduce((a, l) => ({ coins: a.coins + l.coins, stars: a.stars + l.stars, xp: a.xp + l.xp }), { coins: 0, stars: 0, xp: 0 });
  }, [allShown, card, lines, shown]);

  const finalTotals = useMemo(() => taskTotals(card), [card]);
  const n = card.records.length;
  const combo = last.reward.tasksToday;
  const streak = last.reward.streakDays;
  const item = drop ? getItem(drop.itemId) : undefined;

  return (
    <Shell kind={card.kind}>
      <div className="cel-kicker">{card.kind === 'bigTask' ? 'Big quest complete!' : n > 1 ? `${n} quests complete!` : 'Quest complete!'}</div>
      <h2 className="cel-title" key={`t${card.merges}`}>
        {last.taskTitle}
      </h2>
      {(combo >= 2 || streak >= 2) && (
        <div className="cel-badges">
          {combo >= 2 && (
            <span className="cel-badge cel-badge--combo" key={`c${combo}`}>
              Combo ×{combo}
              {last.reward.comboMultiplier > 1 && <small> ({last.reward.comboMultiplier.toFixed(1)}x)</small>}
            </span>
          )}
          {streak >= 2 && (
            <span className="cel-badge cel-badge--streak">
              <FlameIcon /> {streak}-day streak
            </span>
          )}
        </div>
      )}
      <ul className="cel-lines" aria-hidden="true">
        {lines.slice(0, shown).map((l) => (
          <li key={l.key} className="cel-line">
            <span className="cel-line__label">{l.label}</span>
            <Chips coins={l.coins} stars={l.stars} xp={l.xp} />
          </li>
        ))}
      </ul>
      <Totals {...totals} final={finalTotals} />
      {drop && dropStage !== 'hidden' && (
        <div className={`cel-drop cel-drop--${drop.rarity} ${dropStage === 'open' ? 'is-open' : ''}`} style={{ '--cel-rarity': `var(--rarity-${drop.rarity})` } as CSSProperties}>
          {dropStage === 'box' ? (
            <div className="cel-giftbox">
              <GiftBoxIcon color="var(--c-pink)" />
            </div>
          ) : (
            <>
              <div className="cel-drop__glow" aria-hidden="true" />
              <div className="cel-drop__icon">
                <ItemIcon itemId={drop.itemId} size={64} />
              </div>
              <div className="cel-drop__text">
                <span className="cel-drop__rarity">{RARITY_LABEL[drop.rarity]} find!</span>
                {item && <span className="cel-drop__name">{item.name}</span>}
              </div>
            </>
          )}
        </div>
      )}
      <p className="cel-sr">
        {n > 1 ? `${n} quests complete` : 'Quest complete'}: {last.taskTitle}.{rewardText(taskTotals(card)) ? ` You earned ${rewardText(taskTotals(card))}.` : ''}
        {combo >= 2 ? ` Combo ${combo}.` : ''}
        {streak >= 2 ? ` ${streak}-day streak.` : ''}
        {drop && item ? ` ${RARITY_LABEL[drop.rarity]} find: ${item.name}.` : ''}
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
      let name = n.label;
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

function GiftView({ card }: { card: GiftCard }) {
  const v = card.fromVillagerId ? getVillager(card.fromVillagerId) : undefined;
  if (card.itemId === null) return <BlossomCoinsView card={card} />;
  const item = getItem(card.itemId);
  const kicker = v ? `A gift from ${v.name}` : card.message.startsWith('Star Blossom') ? 'A Star Blossom opened' : 'A surprise gift';
  return (
    <Shell kind="gift" tone="var(--c-pink)">
      <div className="cel-kicker">{kicker}!</div>
      <div className="cel-gift">
        <ItemIcon itemId={card.itemId} size={72} />
      </div>
      {item && <h2 className="cel-title">{item.name}</h2>}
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
      return <GiftView card={card} />;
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

/**
 * Where the docked card starts: just under the toast stack when one is showing (so the Undo toast stays visible
 * above the card), otherwise near the top of the screen. Null when the card is not docked (wide or short screens).
 * The offset only ever grows while cards are up, so a toast timing out never makes the card jump.
 */
function useDockTop(active: boolean): number | null {
  const [top, setTop] = useState<number | null>(null);
  useEffect(() => {
    if (!active || typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      setTop(null);
      return;
    }
    const mq = window.matchMedia(DOCK_QUERY);
    let best = 0;
    const measure = () => {
      if (!mq.matches) {
        setTop(null);
        return;
      }
      const stack = document.querySelector('.ui-toasts');
      const r = stack && stack.childElementCount > 0 ? stack.getBoundingClientRect() : null;
      // Only a stack sitting in the top part of the screen pushes the card down.
      if (r && r.height > 0 && r.bottom < window.innerHeight * 0.36) best = Math.max(best, Math.round(r.bottom + 8));
      setTop(best);
    };
    measure();
    const id = window.setInterval(measure, 200);
    mq.addEventListener?.('change', measure);
    return () => {
      window.clearInterval(id);
      mq.removeEventListener?.('change', measure);
    };
  }, [active]);
  return top;
}

/**
 * A tap that lands on a toast button lying under the overlay (Undo, mostly) dismisses the card and presses that
 * button too, so undoing never takes a second, well-timed tap.
 */
function toastButtonAt(e: ReactMouseEvent): HTMLElement | null {
  if (e.detail === 0 || typeof document.elementsFromPoint !== 'function') return null;
  for (const el of document.elementsFromPoint(e.clientX, e.clientY)) {
    if (!(el instanceof HTMLElement) || !el.closest('.ui-toasts')) continue;
    const btn = el.closest('button');
    if (btn && !btn.disabled) return btn;
  }
  return null;
}

export function CelebrationOverlay() {
  const current = useCelebration((s) => s.current);
  const reduced = useSettings((s) => s.settings.reducedMotion);
  const active = current !== null;
  const dockTop = useDockTop(active);

  const dismissRef = useRef<HTMLButtonElement>(null);

  // Keyboard/screen-reader users: move focus onto the overlay while it's up, keep Tab inside it, and give
  // focus back to whatever had it (e.g. the task checkbox) once the queue is done.
  useEffect(() => {
    if (!active) return;
    const prev = document.activeElement as HTMLElement | null;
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
  }, [active]);

  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Tab') {
        e.preventDefault();
        e.stopPropagation();
        dismissRef.current?.focus({ preventScroll: true });
        return;
      }
      const isDismissKey = e.key === 'Escape' || ((e.key === 'Enter' || e.key === ' ') && !isEditable(e.target));
      if (!isDismissKey) return;
      e.preventDefault();
      e.stopPropagation();
      dismissCelebration();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [active]);

  if (!current) return null;
  // Layers: backdrop (z 80) < confetti canvas (z 85, juice/fx) < card (z 86). Confetti bursts out from behind the
  // card and falls around it, never across the title or the reward numbers.
  return (
    <>
      <div className={`cel-backdrop ${reduced ? 'cel-backdrop--reduced' : ''}`} aria-hidden="true" />
      <div
        className={`cel-root ${reduced ? 'cel-root--reduced' : ''}`}
        data-testid="celebration"
        data-kind={current.kind}
        data-docked={dockTop !== null ? 'true' : undefined}
        style={dockTop !== null ? ({ '--cel-dock-top': `${dockTop}px` } as CSSProperties) : undefined}
      >
        <button
          ref={dismissRef}
          type="button"
          className="cel-dismiss"
          data-testid="celebration-dismiss"
          aria-label="Continue"
          onClick={(e) => {
            const under = toastButtonAt(e);
            dismissCelebration();
            under?.click();
          }}
        />
        <div className="cel-stage" role="status" aria-live="polite" key={current.key}>
          <CardView card={current} reduced={reduced} />
          <div className="cel-hint" aria-hidden="true">
            Tap to continue
          </div>
        </div>
      </div>
    </>
  );
}
