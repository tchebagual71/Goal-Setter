/**
 * Star Tree: every star-threshold unlock on one path, with Claim buttons for available nodes, followed by
 * the endless Star Blossom track (a reward of the player's choice every 25★ past the last node).
 */
import { Fragment, useEffect, useRef, type ReactNode } from 'react';
import type { ToolKind, UnlockKind, UnlockNode } from '../core/types';
import { Button, Panel, StarIcon } from '../core/ui/kit';
import { VillagerPortrait } from '../villagers';
import { BlossomChoice, ClaimedBlossomRow, NextBlossomRow } from './BlossomRows';
import { blossomProgressText } from './blossoms';
import { allItems, itemById, landmarkById, progressionContent, villagerById } from './content-source';
import { isHomeNodeId } from './home';
import { ModelIcon, ToolSvg } from './ItemIcon';
import { isShopItem } from './shop-logic';
import { blossomStatus, currentBlossomOffer, getUnlockTree, useProgress } from './store';
import { SHOP_TIER_COSTS } from './unlocks';
import './progression.css';

const KIND_LABEL: Record<UnlockKind, string> = {
  island: 'New island',
  villager: 'New neighbor',
  landmark: 'Landmark blueprint',
  feature: 'New tool',
  shopTier: 'Shop upgrade'
};

function IslandGlyph({ color }: { color: string }) {
  return (
    <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
      <ellipse cx="20" cy="29" rx="17" ry="6" fill="#7ccfe0" />
      <ellipse cx="20" cy="26" rx="13" ry="5" fill="#f7e2b0" />
      <path d="M8 26c2-9 8-13 12-13s10 4 12 13z" fill={color} />
      <path d="M22 14v-7M22 7c3-2 6-1 8 1-3 0-5 0-8 2M22 7c-3-2-6-1-8 1 3 0 5 0 8 2" stroke="#4f9e5a" strokeWidth="2" fill="none" strokeLinecap="round" />
    </svg>
  );
}

function ShopGlyph() {
  return (
    <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
      <rect x="7" y="17" width="26" height="17" rx="3" fill="#fffaf0" stroke="#b9a68a" strokeWidth="1.5" />
      <path d="M5 17l4-9h22l4 9z" fill="#f7a8c4" />
      <path d="M11 17l2-9M18 17l1-9M22 17l-1-9M29 17l-2-9" stroke="#fff" strokeWidth="2" />
      <rect x="16" y="23" width="8" height="11" rx="2" fill="#8fd3c7" />
    </svg>
  );
}

function HomeGlyph() {
  return (
    <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
      <rect x="9" y="18" width="22" height="16" rx="3" fill="#fbeed3" stroke="#b9a68a" strokeWidth="1.5" />
      <path d="M5 20L20 7l15 13z" fill="#f29a8a" stroke="#c9705f" strokeWidth="1.5" strokeLinejoin="round" />
      <rect x="17" y="24" width="6" height="10" rx="2" fill="#a77b52" />
      <rect x="25" y="23" width="4" height="4" rx="1" fill="#ffe6a6" />
      <path d="M33 9v6M30 12h6" stroke="#f2b632" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

function NodeGlyph({ node }: { node: UnlockNode }) {
  const c = progressionContent();
  switch (node.kind) {
    case 'island': {
      const island = c.pack.islands.find((i) => i.id === node.targetId);
      return <IslandGlyph color={island?.palette.grass ?? '#9bd77a'} />;
    }
    case 'villager':
      return <VillagerPortrait villagerId={node.targetId} size={46} />;
    case 'landmark': {
      const lm = landmarkById(node.targetId);
      return lm ? <ModelIcon spec={lm.model} size={48} /> : <StarIcon size={28} />;
    }
    case 'feature': {
      if (isHomeNodeId(node.id)) return <HomeGlyph />;
      const kind = node.targetId as ToolKind;
      const item = itemById(c.toolItemIds[kind]);
      return <ToolSvg kind={kind} color={item?.iconColor ?? '#f2b632'} size={40} />;
    }
    default:
      return <ShopGlyph />;
  }
}

function nodeBlurb(node: UnlockNode): ReactNode {
  const c = progressionContent();
  switch (node.kind) {
    case 'island':
      return c.pack.islands.find((i) => i.id === node.targetId)?.blurb ?? null;
    case 'villager': {
      const v = villagerById(node.targetId);
      if (!v) return null;
      const island = c.pack.islands.find((i) => i.id === v.islandId);
      return `A ${v.personality} ${v.species} who will settle on ${island?.name ?? 'the isles'}.`;
    }
    case 'landmark':
      return landmarkById(node.targetId)?.description ?? null;
    case 'feature':
      if (isHomeNodeId(node.id)) return 'More floor to decorate inside your home. Everything you placed stays right where it is.';
      return 'Becomes available to buy at the shop. Use it on daily spots to fill your catalog.';
    case 'shopTier': {
      const idx = Number(node.targetId);
      const lo = SHOP_TIER_COSTS[idx] ?? 0;
      const hi = SHOP_TIER_COSTS[idx + 1] ?? Infinity;
      const n = allItems().filter((i) => isShopItem(i) && i.unlockStars >= lo && i.unlockStars < hi).length;
      return n > 0 ? `${n} new item${n === 1 ? '' : 's'} on the shelves.` : 'Fresh items on the shelves.';
    }
    default:
      return null;
  }
}

function NodeRow({ node, stars, claimed }: { node: UnlockNode; stars: number; claimed: boolean }) {
  const claim = useProgress((s) => s.claimUnlock);
  const available = !claimed && stars >= node.starCost;
  const state = claimed ? 'claimed' : available ? 'available' : 'locked';
  return (
    <li className={`pg-node pg-node--${state}`}>
      <div className="pg-node__card">
        <div className="pg-node__glyph">
          <NodeGlyph node={node} />
        </div>
        <div className="pg-node__body">
          <div className="pg-node__kind">{isHomeNodeId(node.id) ? 'Home upgrade' : KIND_LABEL[node.kind]}</div>
          <p className="pg-node__label">{node.label}</p>
          <p className="pg-node__blurb">{nodeBlurb(node)}</p>
        </div>
        <div className="pg-node__state">
          <span className="pg-node__cost" aria-label={`${node.starCost} stars`}>
            <StarIcon size={14} /> {node.starCost}
          </span>
          {claimed && (
            <span className="pg-node__done" aria-label="Claimed">
              ✓ Claimed
            </span>
          )}
          {available && (
            <Button small variant="lemon" sfx={null} data-testid={`startree-claim-${node.id}`} aria-label={`Claim ${node.label}`} onClick={() => claim(node.id)}>
              Claim
            </Button>
          )}
          {state === 'locked' && <span>{node.starCost - stars} to go</span>}
        </div>
      </div>
    </li>
  );
}

export function StarTreePanel() {
  const stars = useProgress((s) => s.stars);
  const claimedList = useProgress((s) => s.claimedUnlocks);
  const picks = useProgress((s) => s.blossoms.picks);
  useProgress((s) => s.blossoms.starsBest);
  const nodes = getUnlockTree();
  const claimed = new Set(claimedList);
  const hereRef = useRef<HTMLLIElement>(null);
  const choiceRef = useRef<HTMLLIElement>(null);
  const blossoms = blossomStatus();
  const offer = currentBlossomOffer();
  const available = nodes.filter((n) => !claimed.has(n.id) && n.starCost <= stars).length + blossoms.claimable;
  const hereIndex = nodes.findIndex((n) => n.starCost > stars);
  const here = (
    <li className="pg-here" ref={hereRef}>
      You are here · {stars} ★
    </li>
  );

  useEffect(() => {
    // Open on what matters most: a blossom waiting to be claimed, else where the player stands.
    (choiceRef.current ?? hereRef.current)?.scrollIntoView?.({ block: 'center' });
  }, []);

  return (
    <Panel title="Star Tree" testId="startree-panel">
      <p className="pg-tree-intro">
        Stars come from finishing your real tasks and are never spent. {available > 0 ? `${available} unlock${available === 1 ? '' : 's'} ready to claim!` : 'Keep going to reach the next one.'}
      </p>
      <div className="pg-tree-head">
        <span className="pg-wallet" aria-label={`${stars} lifetime stars`}>
          <StarIcon /> {stars}
        </span>
        {blossoms.started ? (
          <strong className="pg-tree-head__next" data-testid="startree-blossom-progress">
            {blossomProgressText(blossoms)}
          </strong>
        ) : (
          hereIndex !== -1 && <span className="pg-tree-head__next">{nodes[hereIndex].starCost - stars}★ to your next unlock</span>
        )}
      </div>
      <ol className="pg-tree" aria-label="Unlocks by star cost">
        {nodes.map((n, i) => (
          <Fragment key={n.id}>
            {i === hereIndex && here}
            <NodeRow node={n} stars={stars} claimed={claimed.has(n.id)} />
          </Fragment>
        ))}
        {picks.map((p) => (
          <ClaimedBlossomRow key={p.index} pick={p} base={blossoms.base} />
        ))}
        {offer && <BlossomChoice key={offer.index} index={offer.index} options={offer.options} status={blossoms} ref={choiceRef} />}
        {hereIndex === -1 && here}
        <NextBlossomRow status={blossoms} />
      </ol>
    </Panel>
  );
}
