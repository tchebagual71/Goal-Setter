/** Reaction speech bubble content (rendered inside drei <Html> above a villager). */
import type { VillagerDef } from '../core/types';
import { useSettings } from '../core/settings';
import { useTypewriter } from './typewriter';

export function SpeechBubble({ def, text }: { def: VillagerDef; text: string }) {
  const speed = useSettings((s) => s.settings.textSpeed);
  const [ref] = useTypewriter<HTMLSpanElement>({ text, speed, voice: def.voice });
  return (
    <div className="vl-bubble" style={{ borderColor: def.colors.accent }}>
      <span className="vl-bubble__name" style={{ background: def.colors.accent }}>
        {def.name}
      </span>
      <span ref={ref} className="vl-bubble__text" />
      <span className="vl-bubble__tail" style={{ borderTopColor: def.colors.accent }} />
    </div>
  );
}
