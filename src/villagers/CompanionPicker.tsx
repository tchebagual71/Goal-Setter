/**
 * "Little friend" section of the Friends tab: who follows the player, and how the others are earned.
 * Every one is earned by real tasks (lifetime tasks, the longest streak ever, goals built) and kept for good.
 */
import { Button } from '../core/ui/kit';
import { COMPANIONS, followingCompanion, isEarned, needText, progressOf, useProgress, type CompanionDef } from '../progression';
import './villagers.css';

/** A small drawing of the sprite in its own colours (the same shapes as the model: dumpling body, crest on top). */
function SpritePicture({ def, dim }: { def: CompanionDef; dim: boolean }) {
  const { body, accent, glow } = def.colors;
  const crest =
    def.id === 'sprig' ? (
      <>
        <path d="M24 13 C16 12 12 6 13 3 C19 3 24 7 24 13Z" fill={accent} />
        <path d="M24 13 C30 12 34 8 34 5 C29 4 25 8 24 13Z" fill={accent} opacity="0.8" />
      </>
    ) : def.id === 'pebble' ? (
      <path d="M11 20 C11 10 37 10 37 20 Z" fill={accent} />
    ) : def.id === 'bloom' ? (
      <>
        {[-40, -20, 0, 20, 40].map((a) => (
          <ellipse key={a} cx="24" cy="8" rx="4" ry="7" fill={accent} transform={`rotate(${a} 24 16)`} />
        ))}
        <circle cx="24" cy="13" r="3.4" fill={glow} />
      </>
    ) : def.id === 'ember' ? (
      <>
        <path d="M24 1 C30 7 31 11 28 15 L20 15 C17 11 19 6 24 1Z" fill={accent} />
        <path d="M24 7 C27 10 27 13 26 15 L22 15 C21 12 22 10 24 7Z" fill="#ffd95e" />
      </>
    ) : def.id === 'cloud' ? (
      <>
        <circle cx="13" cy="26" r="8" fill={body} />
        <circle cx="35" cy="26" r="8" fill={body} />
        <circle cx="29" cy="15" r="7" fill={body} />
      </>
    ) : (
      <>
        <path d="M25 14 L26 6" stroke={accent} strokeWidth="1.6" />
        <path d="M27 0 l1.8 3.6 4 .5 -3 2.8 .8 4 -3.6 -2 -3.6 2 .8 -4 -3 -2.8 4 -.5z" fill={glow} stroke={accent} strokeWidth="0.6" />
      </>
    );
  return (
    <svg className="cp-pic" width="48" height="48" viewBox="0 0 48 48" aria-hidden="true" style={dim ? { opacity: 0.45, filter: 'grayscale(0.7)' } : undefined}>
      {crest}
      <ellipse cx="24" cy="28" rx="14" ry="13" fill={body} />
      <ellipse cx="24" cy="33" rx="9" ry="7" fill="#ffffff" opacity="0.45" />
      <ellipse cx="19" cy="27" rx="2" ry="2.7" fill="#3d2f2a" />
      <ellipse cx="29" cy="27" rx="2" ry="2.7" fill="#3d2f2a" />
      <circle cx="18.4" cy="26" r="0.8" fill="#fff" />
      <circle cx="28.4" cy="26" r="0.8" fill="#fff" />
      <path d="M22 31 q2 1.8 4 0" stroke="#3d2f2a" strokeWidth="1.1" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export function CompanionPicker() {
  const companion = useProgress((s) => s.companion);
  const tasksBest = useProgress((s) => s.home.tasksBest);
  const setCompanion = useProgress((s) => s.setCompanion);
  const progress = progressOf(tasksBest, companion);
  const following = followingCompanion(companion, progress);
  const anyEarned = COMPANIONS.some((c) => isEarned(c, progress));

  return (
    <section className="vq-section" aria-labelledby="cp-title" data-testid="companions">
      <h3 id="cp-title" className="vq-section__title">
        Little friend
      </h3>
      <p className="vq-intro">
        {anyEarned
          ? 'Sprites join you as your finished tasks, best streak and goals add up. Once one has joined, it stays for good.'
          : 'Finish 5 tasks and a little sprite will start following you around the islands.'}
      </p>
      <ul className="cp-list">
        {COMPANIONS.map((def) => {
          const earned = isEarned(def, progress);
          const active = following === def.id;
          return (
            <li key={def.id} className={`cp-row ti-card ${active ? 'cp-row--active' : ''}`} data-testid="companion-row" data-companion={def.id} data-earned={earned} data-active={active}>
              <SpritePicture def={def} dim={!earned} />
              <div className="cp-row__main">
                <span className="cp-row__name">{earned ? def.name : 'Not met yet'}</span>
                <span className="cp-row__text">{earned ? def.blurb : needText(def, progress)}</span>
              </div>
              {earned &&
                (active ? (
                  <Button small variant="secondary" onClick={() => setCompanion(null)} aria-label={`Let ${def.name} rest at home`}>
                    Rest
                  </Button>
                ) : (
                  <Button small variant="primary" onClick={() => setCompanion(def.id)} aria-label={`Ask ${def.name} to follow you`}>
                    Follow me
                  </Button>
                ))}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
