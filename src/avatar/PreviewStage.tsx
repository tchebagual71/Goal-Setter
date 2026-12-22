/** The preview with its buttons: face close-up, undo and surprise me. OWNER: avatar. */
import type { ReactNode } from 'react';
import { IconButton } from '../core/ui/kit';
import type { EquippedOutfit, ItemId } from '../core/types';
import { AvatarPreview } from './AvatarPreview';
import { useAvatar } from './store';

const Glyph = ({ children }: { children: ReactNode }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);

export function PreviewStage({ face, onFace, wardrobe, equipped, turn }: {
  face: boolean;
  onFace: (v: boolean) => void;
  /** Owned pieces "Surprise me" may pick clothes from; omit to change only the look. */
  wardrobe?: readonly ItemId[];
  /** Show these clothes instead of what is worn (trying something on). */
  equipped?: EquippedOutfit;
  turn?: number;
}) {
  const canUndo = useAvatar((s) => s.history.length > 0);
  return (
    <AvatarPreview face={face} onFaceChange={onFace} equipped={equipped} turn={turn}>
      <div className="wd-tools">
        <IconButton label={face ? 'Show whole body' : 'Zoom to face'} aria-pressed={face} data-testid="avatar-zoom" onClick={() => onFace(!face)}>
          <Glyph>
            <circle cx="10.5" cy="10.5" r="6.5" />
            <path d={face ? 'M15.5 15.5L20 20M7.8 10.5h5.4' : 'M15.5 15.5L20 20M7.8 10.5h5.4M10.5 7.8v5.4'} />
          </Glyph>
        </IconButton>
        <IconButton label="Surprise me" data-testid="avatar-random" sfx="toggle" onClick={() => useAvatar.getState().randomize(wardrobe)}>
          <Glyph>
            <rect x="4" y="4" width="16" height="16" rx="4.5" />
            <path d="M8.6 8.6h.01M15.4 8.6h.01M12 12h.01M8.6 15.4h.01M15.4 15.4h.01" strokeWidth="2.8" />
          </Glyph>
        </IconButton>
        <IconButton label="Undo last change" data-testid="avatar-undo" disabled={!canUndo} onClick={() => useAvatar.getState().undo()}>
          <Glyph>
            <path d="M8.5 5L4.5 9l4 4M5 9h9a5.5 5.5 0 010 11h-3" />
          </Glyph>
        </IconButton>
      </div>
    </AvatarPreview>
  );
}
