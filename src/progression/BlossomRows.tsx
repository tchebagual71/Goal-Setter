/** Star Tree rows for the Star Blossom track: claimed blossoms, the reward choice and the next blossom. */
import { useState, type Ref } from 'react';
import type { ItemDef, OutfitSlot } from '../core/types';
import { Button, CoinIcon, StarIcon } from '../core/ui/kit';
import { blossomCost, blossomProgressText, BLOSSOM_STEP, rewardKey, type BlossomPick, type BlossomReward, type BlossomStatus } from './blossoms';
import { itemById } from './content-source';
import { ItemIcon } from './ItemIcon';
import { useProgress } from './store';

const SLOT_LABEL: Record<OutfitSlot, string> = { hat: 'Hat', top: 'Top', bottom: 'Bottom', shoes: 'Shoes', accessory: 'Accessory' };

/** What a reward is, in a word. */
function rewardKind(item: ItemDef): string {
  if (item.outfit) return SLOT_LABEL[item.outfit.slot];
  switch (item.category) {
    case 'outdoor':
      return 'Garden';
    case 'plant':
      return 'Plant';
    case 'lighting':
      return 'Lighting';
    case 'decor':
    case 'wall':
      return 'Decor';
    default:
      return 'Furniture';
  }
}

function rewardName(r: BlossomReward): string {
  return r.kind === 'coins' ? `${r.coins} coins` : (itemById(r.itemId)?.name ?? 'A keepsake');
}

/** A five-petal blossom with a star heart; `bud` is the not-yet-open version. */
export function BlossomGlyph({ size = 40, bud = false }: { size?: number; bud?: boolean }) {
  const petal = bud ? '#e3d6c2' : '#f7a8c4';
  const petalAlt = bud ? '#d8ccb8' : '#c3b1e1';
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      {[0, 72, 144, 216, 288].map((a, i) => (
        <ellipse key={a} cx="20" cy="10.5" rx="6.2" ry="8.5" fill={i % 2 ? petalAlt : petal} transform={`rotate(${a} 20 20)`} />
      ))}
      <circle cx="20" cy="20" r="7" fill={bud ? '#f6ecd8' : '#fff6d6'} />
      <path d="M20 13.6l1.9 4 4.4.5-3.3 3 .9 4.3-3.9-2.2-3.9 2.2.9-4.3-3.3-3 4.4-.5z" fill={bud ? '#cdbfa8' : '#ffcf3f'} stroke={bud ? '#b9a68a' : '#e8a91c'} strokeWidth="0.8" strokeLinejoin="round" />
    </svg>
  );
}

function RewardIcon({ reward, size }: { reward: BlossomReward; size: number }) {
  if (reward.kind === 'coins') {
    return (
      <span className="pg-blossom__coins" style={{ width: size, height: size }} aria-hidden="true">
        <CoinIcon size={Math.round(size * 0.62)} />
      </span>
    );
  }
  return <ItemIcon itemId={reward.itemId} size={size} />;
}

/** A blossom the player already claimed, with what they chose. */
export function ClaimedBlossomRow({ pick, base }: { pick: BlossomPick; base: number }) {
  const cost = blossomCost(pick.index, base);
  return (
    <li className="pg-node pg-node--claimed" data-testid={`startree-blossom-claimed-${pick.index}`}>
      <div className="pg-node__card">
        <div className="pg-node__glyph pg-node__glyph--reward">
          <RewardIcon reward={pick.reward} size={48} />
        </div>
        <div className="pg-node__body">
          <div className="pg-node__kind">Star Blossom {pick.index}</div>
          <p className="pg-node__label">{rewardName(pick.reward)}</p>
        </div>
        <div className="pg-node__state">
          <span className="pg-node__cost" aria-label={`${cost} stars`}>
            <StarIcon size={14} /> {cost}
          </span>
          <span className="pg-node__done" aria-label="Claimed">
            ✓ Claimed
          </span>
        </div>
      </div>
    </li>
  );
}

/** The blossom waiting to be claimed: pick one of the offered rewards, then confirm. */
export function BlossomChoice({ index, options, status, ref }: { index: number; options: BlossomReward[]; status: BlossomStatus; ref?: Ref<HTMLLIElement> }) {
  const claim = useProgress((s) => s.claimBlossom);
  const [picked, setPicked] = useState<string | null>(null);
  // A lone option (only the coin bundle is left) needs no choosing.
  const selectedKey = options.length === 1 ? rewardKey(options[0]) : options.some((o) => rewardKey(o) === picked) ? picked : null;
  const selected = options.find((o) => rewardKey(o) === selectedKey) ?? null;
  const selectedItem = selected?.kind === 'item' ? itemById(selected.itemId) : undefined;
  const more = status.claimable - 1;
  const cost = blossomCost(index, status.base);
  const detail = !selected
    ? 'Tap a reward to take a closer look. Whatever you pick is yours for good.'
    : selected.kind === 'coins'
      ? options.length > 1
        ? 'A hearty bundle of coins to spend at the shop, if you would rather.'
        : 'A hearty bundle of coins for the shop. You have collected every Star Blossom keepsake there is right now!'
      : (selectedItem?.description ?? '');

  return (
    <li className="pg-node pg-node--available pg-blossom" ref={ref} data-testid={`startree-blossom-${index}`}>
      <div className="pg-node__card pg-blossom__card">
        <div className="pg-blossom__head">
          <div className="pg-node__glyph">
            <BlossomGlyph />
          </div>
          <div className="pg-node__body">
            <div className="pg-node__kind">Star Blossom {index}</div>
            <p className="pg-node__label">{options.length > 1 ? 'Pick one reward' : 'Your reward'}</p>
            {more > 0 && (
              <p className="pg-node__blurb">
                {more} more blossom{more === 1 ? '' : 's'} waiting after this one.
              </p>
            )}
          </div>
          <div className="pg-node__state">
            <span className="pg-node__cost" aria-label={`${cost} stars`}>
              <StarIcon size={14} /> {cost}
            </span>
          </div>
        </div>
        <div className="pg-blossom__options" role="group" aria-label={`Rewards for Star Blossom ${index}`} data-count={options.length}>
          {options.map((o) => {
            const key = rewardKey(o);
            const item = o.kind === 'item' ? itemById(o.itemId) : undefined;
            const on = key === selectedKey;
            return (
              <button
                key={key}
                type="button"
                className={`pg-blossom__opt${on ? ' pg-blossom__opt--on' : ''}`}
                aria-pressed={on}
                data-testid={`blossom-option-${key}`}
                onClick={() => setPicked(key)}
              >
                <RewardIcon reward={o} size={56} />
                <span className="pg-blossom__text">
                  <span className="pg-blossom__name">{rewardName(o)}</span>
                  <span className="pg-blossom__meta">
                    <span className="pg-blossom__kind">{item ? rewardKind(item) : 'Coin bundle'}</span>
                    {item && <span className={`pg-rarity pg-rarity--${item.rarity}`}>{item.rarity}</span>}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
        <p className="pg-blossom__detail" aria-live="polite">
          {detail}
        </p>
        <Button
          variant="lemon"
          sfx={null}
          className="pg-blossom__claim"
          disabled={!selected}
          data-testid={`blossom-claim-${index}`}
          onClick={() => {
            if (selectedKey) claim(index, selectedKey);
          }}
        >
          {selected ? `Claim ${rewardName(selected)}` : 'Choose a reward'}
        </Button>
      </div>
    </li>
  );
}

/** The next blossom still to be earned, with progress toward it. Before the track starts it explains the track. */
export function NextBlossomRow({ status }: { status: BlossomStatus }) {
  const pct = Math.round(status.progress * 100);
  return (
    <li className="pg-node pg-node--locked pg-blossom-next" data-testid="startree-blossom-next" data-to-go={status.toGo}>
      <div className="pg-node__card">
        <div className="pg-node__glyph">
          <BlossomGlyph bud />
        </div>
        <div className="pg-node__body">
          <div className="pg-node__kind">Star Blossom {status.nextIndex}</div>
          <p className="pg-node__label">A reward you choose</p>
          {status.started ? (
            <>
              <div className="pg-bar pg-blossom-next__bar" role="progressbar" aria-label="Progress to your next Star Blossom" aria-valuemin={0} aria-valuemax={BLOSSOM_STEP} aria-valuenow={Math.round(status.progress * BLOSSOM_STEP)}>
                <div className="pg-bar__fill pg-blossom-next__fill" style={{ width: `${pct}%` }} />
              </div>
              <p className="pg-node__blurb">
                {blossomProgressText(status)}. A new one opens every {BLOSSOM_STEP}★.
              </p>
            </>
          ) : (
            <p className="pg-node__blurb">
              Past {status.base}★ the tree keeps growing: every {BLOSSOM_STEP}★ opens a Star Blossom with a keepsake you choose.
            </p>
          )}
        </div>
        <div className="pg-node__state">
          <span className="pg-node__cost" aria-label={`${status.nextCost} stars`}>
            <StarIcon size={14} /> {status.nextCost}
          </span>
          <span>{status.toGo} to go</span>
        </div>
      </div>
    </li>
  );
}
