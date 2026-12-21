/**
 * Character creator (DOM) used by onboarding: live preview + name and look pickers + Done. OWNER: avatar.
 */
import { useCallback, useState } from 'react';
import { Button } from '../core/ui/kit';
import { useSettings } from '../core/settings';
import { AvatarPreview } from './AvatarPreview';
import { LookPickers, NameField } from './LookControls';
import './avatar.css';

export function CharacterCreator({ onDone }: { onDone: () => void }) {
  const [valid, setValid] = useState(true);
  const onValid = useCallback((v: boolean) => setValid(v), []);
  return (
    <section className="wd-creator" aria-label="Create your islander">
      <div className="wd-creator__stage">
        <AvatarPreview size={190} />
      </div>
      <div className="wd-creator__controls">
        <NameField onValidChange={onValid} />
        <LookPickers />
      </div>
      <div className="wd-creator__foot">
        <Button
          data-testid="creator-done"
          sfx="chime"
          disabled={!valid}
          onClick={() => {
            useSettings.getState().update({ playerNameSet: true });
            onDone();
          }}
        >
          Looks great!
        </Button>
      </div>
    </section>
  );
}
