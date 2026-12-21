/** Internal shapes used to author dialogue compactly. OWNER: content agent. */
import type { DialogueContext } from '../../core/types';

/** Lines keyed by context. */
export type LineTable = Partial<Record<DialogueContext, string[]>>;
