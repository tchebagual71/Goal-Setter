/** UI public API. OWNER: ui agent. See docs/CONTRACTS.md §4.6. */
import './ui.css';
import { useEffect } from 'react';
import { useUI } from '../core/ui-store';
import { DecorateToolbar } from '../progression';
import { ActionButton, FabAdd, Joystick, QuestLogButton, Toasts, ZoomButton } from './Controls';
import { Hud, useIslandLight } from './Hud';
import { runLaunchIntent } from './launch';
import { MenuSheet, PanelHost } from './Menu';
import { Onboarding } from './Onboarding';
import { QuickAddSheet } from './QuickAdd';
import { WelcomeBack } from './WelcomeBack';

export { initUI } from './init';
export { PanelHost } from './Menu';
export { useUIPrefs } from './store';
export { bumpHudCounter, hudCounterEl, hudCounterPoint, taskCheckEl, type HudCounter } from './hudFx';

/** All DOM overlay UI. Pointer events pass through to the 3D canvas except on controls. */
export function UIRoot() {
  const decorating = useUI((s) => s.decorating);
  const panelOpen = useUI((s) => s.panel !== null);
  useIslandLight();
  // App-icon shortcuts and shared text (?add=1, ?quests=1, share target): handled once, after the first render.
  useEffect(() => {
    runLaunchIntent();
  }, []);
  return (
    <div className="ui-root">
      {!decorating && <Hud />}
      <Toasts />
      {decorating ? (
        <section className="ui-decorate" aria-label="Decorating">
          <DecorateToolbar />
        </section>
      ) : (
        <>
          {!panelOpen && <Joystick />}
          <ZoomButton />
          <div className="ctl-dock">
            <ActionButton />
            <div className="ctl-dock__row">
              <QuestLogButton />
              <FabAdd />
            </div>
          </div>
        </>
      )}
      {!decorating && <WelcomeBack />}
      <MenuSheet />
      <PanelHost />
      <QuickAddSheet />
      <Onboarding />
    </div>
  );
}
