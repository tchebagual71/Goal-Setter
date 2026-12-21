/** Friendship shown as five hearts (each can be half full) plus the progress toward the next milestone. */
import { env } from './env';
import { bondProgress, bondText, heartsLabel, type BondProgress } from './logic/friendship';

export function bondOf(friendship: number): BondProgress {
  return bondProgress(friendship, env.tiers());
}

/** Spoken summary: "Friendship 4 of 10 hearts. Friends. 2 hearts to Close friends." */
export function bondSummary(p: BondProgress): string {
  const parts = [`Friendship ${heartsLabel(p.heartsExact).replace(/ hearts?$/, '')} of 10 hearts.`];
  if (p.tierName) parts.push(`${p.tierName}.`);
  if (p.next) parts.push(`${bondText(p)}.`);
  return parts.join(' ');
}

const HEART = 'M6 10.5 L1.6 6.2 A2.6 2.6 0 0 1 6 2.8 A2.6 2.6 0 0 1 10.4 6.2 Z';

export function Hearts({ friendship, size = 12, stroke = '#4a3f35' }: { friendship: number; size?: number; stroke?: string }) {
  const halves = Math.round(Math.max(0, Math.min(100, friendship)) / 5);
  return (
    <span className="vl-hearts" aria-hidden="true">
      {Array.from({ length: 5 }, (_, i) => {
        const full = halves >= (i + 1) * 4;
        const half = !full && halves >= i * 4 + 2;
        return (
          <svg key={i} width={size} height={size} viewBox="0 0 12 12">
            {/* A half heart is the left half filled: the nested viewport clips the same shape. */}
            {half && (
              <svg x={0} y={0} width={6} height={12} viewBox="0 0 6 12">
                <path d={HEART} fill="#e8456f" />
              </svg>
            )}
            <path d={HEART} fill={full ? '#e8456f' : 'none'} stroke={stroke} strokeOpacity={0.55} strokeWidth={0.9} strokeLinejoin="round" />
          </svg>
        );
      })}
    </span>
  );
}

/** "Friends · 2 hearts to Close friends" with a thin bar; the one place the next milestone is spelled out. */
export function BondLine({ friendship, testId, birthday = false }: { friendship: number; testId?: string; birthday?: boolean }) {
  const p = bondOf(friendship);
  const label = p.next ? bondText(p) : 'Every milestone reached';
  return (
    <span className="vl-bond" data-testid={testId} data-tier={p.tier} data-hearts={p.heartsExact}>
      <span className="vl-bond__text">
        {birthday && (
          <span className="vl-bond__birthday" data-testid="dialogue-birthday">
            Birthday!
          </span>
        )}
        {/* On a birthday the chip takes the tier's place so the line still fits a phone. */}
        {p.tierName && !birthday && <strong className="vl-bond__tier">{p.tierName}</strong>}
        {p.tierName && !birthday && <span aria-hidden="true"> · </span>}
        <span className="vl-bond__next">{label}</span>
      </span>
      <span
        className="vl-bond__bar"
        role="progressbar"
        aria-label={p.next ? `Progress to ${p.next.name}` : 'Friendship milestones'}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(p.fraction * 100)}
      >
        <span style={{ width: `${Math.round(p.fraction * 100)}%` }} />
      </span>
    </span>
  );
}
