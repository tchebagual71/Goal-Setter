/** UI public API. OWNER: ui agent. See docs/CONTRACTS.md §4.6. */
import './ui.css';
import { useUI } from '../core/ui-store';
import { DecorateToolbar } from '../progression';
import { ActionButton, FabAdd, Joystick, QuestLogButton, Toasts, ZoomButton } from './Controls';
import { Hud } from './Hud';
import { MenuSheet, PanelHost } from './Menu';
import { Onboarding } from './Onboarding';
import { QuickAddSheet } from './QuickAdd';

export { initUI } from './init';
export { PanelHost } from './Menu';
export { useUIPrefs } from './store';

/** All DOM overlay UI. Pointer events pass through to the 3D canvas except on controls. */
export function UIRoot() {
  const decorating = useUI((s) => s.decorating);
  const panelOpen = useUI((s) => s.panel !== null);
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
      <MenuSheet />
      <PanelHost />
      <QuickAddSheet />
      <Onboarding />
    </div>
  );
}
