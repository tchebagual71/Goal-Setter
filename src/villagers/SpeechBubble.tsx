/** Reaction speech bubble content (rendered inside drei <Html> above a villager). */
import type { Ref } from 'react';
import type { VillagerDef } from '../core/types';
import { useSettings } from '../core/settings';
import { labelInk } from './contrast';
import { useTypewriter } from './typewriter';

export function SpeechBubble({ def, text, boxRef }: { def: VillagerDef; text: string; boxRef?: Ref<HTMLDivElement> }) {
  const speed = useSettings((s) => s.settings.textSpeed);
  const [ref] = useTypewriter<HTMLSpanElement>({ text, speed, voice: def.voice });
  const ink = labelInk(def.colors.accent);
  return (
    <div ref={boxRef} className="vl-bubble" data-testid="villager-bubble" style={{ borderColor: def.colors.accent }}>
      <span className={`vl-bubble__name ${ink.dark ? 'vl-bubble__name--ink' : ''}`} style={{ background: def.colors.accent, color: ink.color }}>
        {def.name}
      </span>
      <span className="vl-bubble__body">
        {/* The full line, invisible, gives the bubble its final size so it does not grow while typing. */}
        <span className="vl-bubble__ghost" aria-hidden="true">
          {text}
        </span>
        <span ref={ref} className="vl-bubble__text" />
      </span>
      <span className="vl-bubble__tail" style={{ borderTopColor: def.colors.accent }} />
    </div>
  );
}
