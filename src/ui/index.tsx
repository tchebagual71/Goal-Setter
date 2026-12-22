/** UI public API. OWNER: ui agent. See docs/CONTRACTS.md §4.6. */
import './ui.css';
import { useEffect } from 'react';
import { lazyComponent } from '../core/lazy';
import { useSettings } from '../core/settings';
import { useUI } from '../core/ui-store';
import { DecorateToolbar } from '../progression';
import { ActionButton, FabAdd, Joystick, QuestLogButton, Toasts, ZoomButton } from './Controls';
import { Hud, useIslandLight } from './Hud';
import { runLaunchIntent } from './launch';
import { MenuSheet, PanelHost } from './Menu';
import { QuickAddSheet } from './QuickAdd';
import { useComfort } from './comfort';
import { useToday } from './hooks';
import { welcomeOwed } from './welcome';

export { initUI } from './init';
export { PanelHost } from './Menu';
export { useUIPrefs } from './store';
export { hudCounterEl, taskCheckEl, type HudCounter } from './hudFx';

// Most visits need neither, so they load on their own (fetched when idle, and precached for offline play). Only the
// decision to show them is in the first load. The HUD underneath works all the while.
const OnboardingFlow = lazyComponent(() => import('./Onboarding').then((m) => m.Onboarding));
const WelcomeCard = lazyComponent(() => import('./WelcomeBack').then((m) => m.WelcomeBack));

function Onboarding() {
  return useSettings((s) => s.settings.onboarded) ? null : <OnboardingFlow />;
}

function WelcomeBack() {
  const today = useToday();
  const owed = useComfort((s) => welcomeOwed(s, today));
  const onboarded = useSettings((s) => s.settings.onboarded);
  return owed && onboarded ? <WelcomeCard /> : null;
}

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
