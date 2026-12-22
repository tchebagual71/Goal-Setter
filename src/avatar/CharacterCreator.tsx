/**
 * Character creator (DOM) used by onboarding: live preview, name and every look option, then Done. OWNER: avatar.
 */
import { useCallback, useState } from 'react';
import { Button } from '../core/ui/kit';
import { useSettings } from '../core/settings';
import { isFaceTab, LookEditor, NameField, type LookTab } from './LookControls';
import { PreviewStage } from './PreviewStage';
import './avatar.css';

export function CharacterCreator({ onDone }: { onDone: () => void }) {
  const [valid, setValid] = useState(true);
  const [tab, setTab] = useState<LookTab>('body');
  const [face, setFace] = useState(false);
  const onValid = useCallback((v: boolean) => setValid(v), []);
  return (
    <section className="wd-creator" aria-label="Create your islander">
      <div className="wd-creator__stage">
        <PreviewStage face={face} onFace={setFace} />
      </div>
      <div className="wd-creator__controls">
        <NameField onValidChange={onValid} />
        <LookEditor
          tab={tab}
          onTab={(t) => {
            setTab(t);
            setFace(isFaceTab(t));
          }}
        />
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
