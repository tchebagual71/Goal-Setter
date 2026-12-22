/**
 * A gentle guess at a task's category from the words typed so far. It is only ever offered (the matching chip
 * steps forward with a sparkle); nothing is applied until the player taps it.
 */
import type { TaskCategory } from '../core/types';

const WORDS: [TaskCategory, RegExp][] = [
  ['errands', /\b(buy|order|return|pick ?up|drop off|post|mail|groceries|shop(ping)?|pharmacy|bank|renew|collect|parcel|refill)\b/],
  ['health', /\b(gym|run|jog|walk|stretch|yoga|workout|exercise|dentist|doctor|vitamins?|water|swim|cycle|physio|meds?|medicine|sleep)\b/],
  ['work', /\b(email|e-mail|report|meeting|invoice|deadline|client|boss|slides?|presentation|review|deploy|standup|stand-up|spreadsheet|budget|proposal)\b/],
  ['home', /\b(clean|tidy|laundry|dishes|vacuum|hoover|mop|bins?|trash|rubbish|fix|repair|declutter|garden|plants?|bed|fridge|cupboard)\b/],
  ['learning', /\b(read|study|learn|course|practi[cs]e|revise|homework|lesson|pages?|chapter|flashcards?|tutorial)\b/],
  ['social', /\b(call|text|message|reply|birthday|visit|invite|party|catch up|lunch with|dinner with|coffee with|thank)\b/],
  ['creative', /\b(draw|sketch|paint|write|journal|compose|knit|sew|photo|photos|design|craft|bake|record|song|poem|blog)\b/],
  ['self-care', /\b(bath|meditate|meditation|nap|rest|breathe|skincare|massage|relax|unplug|tea|early night|haircut)\b/]
];

/** The category the title most plainly points at, or null when nothing (or more than one thing) stands out. */
export function suggestCategory(title: string): TaskCategory | null {
  const text = title.toLowerCase();
  if (text.trim().length < 3) return null;
  let found: TaskCategory | null = null;
  for (const [category, words] of WORDS) {
    if (!words.test(text)) continue;
    // Two different readings: better to say nothing than to guess.
    if (found) return null;
    found = category;
  }
  return found;
}
