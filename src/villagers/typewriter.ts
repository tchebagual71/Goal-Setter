/**
 * Typewriter effect that writes straight into a DOM node (no React state per character)
 * and plays babble for letters, throttled.
 */
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { Settings, VillagerDef } from '../core/types';
import { playBabble } from '../juice';

export const CHARS_PER_SECOND: Record<Settings['textSpeed'], number> = { slow: 22, normal: 42, fast: 80, instant: Infinity };

const PAUSE_CHARS = new Set(['.', '!', '?', ',', ';', ':', '…']);

/** Babble only on letters/digits (skip spaces & punctuation). */
export function isBabbleChar(ch: string): boolean {
  return /[\p{L}\p{N}]/u.test(ch);
}

export interface TypewriterOptions {
  text: string;
  speed: Settings['textSpeed'];
  voice?: VillagerDef['voice'];
  /** Volume scaling isn't exposed by juice; set false to stay silent (e.g. far-away bubbles). */
  babble?: boolean;
  onDone?: () => void;
}

/**
 * Returns [ref to attach to the text element, done flag, finish() to complete instantly].
 * Restarts whenever `text` changes.
 */
export function useTypewriter<T extends HTMLElement>({ text, speed, voice, babble = true, onDone }: TypewriterOptions): [RefObject<T | null>, boolean, () => void] {
  const ref = useRef<T | null>(null);
  const [done, setDone] = useState(false);
  const state = useRef({ shown: 0, timer: 0 as ReturnType<typeof setTimeout> | 0, lastBabble: 0 });
  const doneRef = useRef(false);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  const finish = useCallback(() => {
    const st = state.current;
    if (st.timer) clearTimeout(st.timer);
    st.timer = 0;
    st.shown = text.length;
    if (ref.current) ref.current.textContent = text;
    if (!doneRef.current) {
      doneRef.current = true;
      setDone(true);
      onDoneRef.current?.();
    }
  }, [text]);

  useEffect(() => {
    const st = state.current;
    st.shown = 0;
    doneRef.current = false;
    setDone(false);
    if (ref.current) ref.current.textContent = '';
    const cps = CHARS_PER_SECOND[speed];
    if (!Number.isFinite(cps) || text.length === 0) {
      finish();
      return;
    }
    const chars = Array.from(text);
    const step = () => {
      const i = st.shown;
      if (i >= chars.length) {
        finish();
        return;
      }
      const ch = chars[i];
      st.shown = i + 1;
      if (ref.current) ref.current.textContent = chars.slice(0, st.shown).join('');
      const nowMs = performance.now();
      const gap = 70 / (voice?.speed ?? 1);
      if (babble && voice && isBabbleChar(ch) && nowMs - st.lastBabble > gap) {
        st.lastBabble = nowMs;
        playBabble(ch, voice);
      }
      const delay = (1000 / cps) * (PAUSE_CHARS.has(ch) ? 5 : 1);
      st.timer = setTimeout(step, delay);
    };
    st.timer = setTimeout(step, 60);
    return () => {
      if (st.timer) clearTimeout(st.timer);
      st.timer = 0;
    };
  }, [text, speed, voice, babble, finish]);

  return [ref, done, finish];
}
