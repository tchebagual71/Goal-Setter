/** Settings: audio, comfort, graphics, and save management. */
import { useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import {
  badgeSupported,
  installState,
  isIOS,
  isStandalone,
  notificationPermission,
  onInstallChange,
  promptInstall,
  requestNotificationPermission,
  type NotifyPermission
} from '../core/platform';
import { downloadSave, importSaveJson, listBackups, resetGame, restoreBackup, type BackupInfo } from '../core/save';
import { useSettings } from '../core/settings';
import { now } from '../core/time';
import type { Settings } from '../core/types';
import { Button, Panel } from '../core/ui/kit';
import { StorageNotice } from '../core/ui/StorageNotice';
import { useUI } from '../core/ui-store';
import { CelebrationIntensityControl } from '../juice';
import { noteExported, useComfort } from './comfort';
import { Icon } from './icons';
import { checkMorning, syncBadge } from './reminders';
import { useUIPrefs } from './store';

type VolumeKey = 'masterVolume' | 'musicVolume' | 'sfxVolume' | 'voiceVolume';
const VOLUMES: { key: VolumeKey; label: string }[] = [
  { key: 'masterVolume', label: 'Master volume' },
  { key: 'musicVolume', label: 'Music' },
  { key: 'sfxVolume', label: 'Sound effects' },
  { key: 'voiceVolume', label: 'Villager voices' }
];

function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="st-row">
      <span className="st-row__label" id={`st-${label}`}>
        {label}
      </span>
      <div className="st-seg" role="radiogroup" aria-labelledby={`st-${label}`}>
        {options.map((o) => (
          <button key={o.id} type="button" role="radio" aria-checked={value === o.id} className="st-seg__btn" onClick={() => onChange(o.id)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="st-section">
      <h3 className="st-section__title">{title}</h3>
      {children}
    </section>
  );
}

function Switch({ label, on, onToggle, testId, describedBy, disabled }: { label: string; on: boolean; onToggle: () => void; testId?: string; describedBy?: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      aria-describedby={describedBy}
      data-testid={testId}
      disabled={disabled}
      className={`te-switch${on ? ' is-on' : ''}`}
      onClick={onToggle}
    >
      <span className="te-switch__track" aria-hidden="true">
        <span className="te-switch__thumb" />
      </span>
      {on ? 'On' : 'Off'}
    </button>
  );
}

/** What the notification toggle can honestly promise on this device right now. */
export function reminderNote(perm: NotifyPermission, ios: boolean, standalone: boolean): string {
  if (perm === 'unsupported') {
    return ios && !standalone
      ? 'On iPhone and iPad, reminders become available once Tidy Isles is on your Home Screen (see “Install” below).'
      : 'This browser cannot show notifications. The welcome card still catches you up whenever you open the game.';
  }
  if (perm === 'denied') return 'Notifications are switched off for Tidy Isles in your browser or phone settings. You can allow them there whenever you like.';
  return '';
}

/** Opt-in reminders. The browser permission is asked for only by this toggle, never on its own. */
function Reminders() {
  const wanted = useComfort((s) => s.notifications);
  const [perm, setPerm] = useState<NotifyPermission>(() => notificationPermission());
  const [asking, setAsking] = useState(false);
  const toast = useUI((s) => s.toast);
  const on = wanted && perm === 'granted';
  const note = reminderNote(perm, isIOS(), isStandalone());

  const toggle = async () => {
    if (on) {
      useComfort.getState().setComfort({ notifications: false });
      return;
    }
    setAsking(true);
    const result = perm === 'granted' ? perm : await requestNotificationPermission();
    setAsking(false);
    setPerm(result);
    if (result !== 'granted') return;
    useComfort.getState().setComfort({ notifications: true });
    syncBadge();
    toast({ text: 'Reminders are on. They can reach you while Tidy Isles is open or resting in the background.', tone: 'success', ttlMs: 6000 });
    checkMorning();
  };

  return (
    <Section title="Reminders">
      <div className="st-row">
        <span className="st-row__label">Gentle notifications</span>
        <Switch label="Gentle notifications" on={on} onToggle={() => void toggle()} testId="settings-notifications" describedBy="st-remind-note" disabled={asking || perm === 'unsupported'} />
      </div>
      <p className="st-note" id="st-remind-note" data-testid="settings-notifications-note">
        When a quest has a time, a soft nudge at that time, and one good-morning note if things are waiting. Your browser will ask for permission
        when you switch this on. <strong>The honest limit:</strong> Tidy Isles has no server, so reminders only arrive while the game is open or
        still resting in the background. Once it is fully closed, nothing can be sent.
      </p>
      {note && (
        <p className="st-note st-note--soft" data-testid="settings-notifications-status">
          {note}
        </p>
      )}
      {badgeSupported() && <p className="st-note st-note--soft">The app icon also shows how many quests are on Today, and clears when they are done.</p>}
    </Section>
  );
}

/** Install help: a button where the browser offers a prompt, steps on iPhone / iPad, nothing once installed. */
function InstallHelp() {
  const state = useSyncExternalStore(onInstallChange, installState, () => 'manual' as const);
  const toast = useUI((s) => s.toast);
  if (state === 'installed') return null;
  return (
    <Section title="Install">
      {state === 'prompt' && (
        <>
          <p className="st-note">Put Tidy Isles on your home screen: it opens like an app, full screen, and works offline.</p>
          <div className="st-actions">
            <Button
              data-testid="settings-install"
              onClick={() =>
                void promptInstall().then((r) => {
                  if (r === 'accepted') toast({ text: 'Installed! Look for Tidy Isles with your other apps.', tone: 'success' });
                })
              }
            >
              <Icon name="download" size={18} /> Install app
            </Button>
          </div>
        </>
      )}
      {state === 'ios' && (
        <div data-testid="settings-install-ios">
          <p className="st-note">Put Tidy Isles on your Home Screen: it opens full screen and works offline.</p>
          <ol className="st-steps">
            <li>
              Tap <strong>Share</strong> <Icon name="upload" size={16} /> in Safari's toolbar.
            </li>
            <li>
              Choose <strong>Add to Home Screen</strong>.
            </li>
            <li>
              Tap <strong>Add</strong>.
            </li>
          </ol>
        </div>
      )}
      {state === 'manual' && (
        <p className="st-note" data-testid="settings-install-manual">
          To install Tidy Isles, look for <strong>Install</strong> or <strong>Add to Home Screen</strong> in your browser's menu. It then opens
          like an app and works offline.
        </p>
      )}
    </Section>
  );
}

/** "Last exported 3 days ago" for the save section. */
export function lastExportText(lastExportAt: number | null, nowMs: number): string {
  if (!lastExportAt) return 'No backup exported from this device yet.';
  const days = Math.floor(Math.max(0, nowMs - lastExportAt) / 86_400_000);
  return days === 0 ? 'Backup exported today.' : days === 1 ? 'Backup exported yesterday.' : `Backup exported ${days} days ago.`;
}

export function SettingsPanel() {
  const settings = useSettings((s) => s.settings);
  const update = useSettings((s) => s.update);
  const toast = useUI((s) => s.toast);
  const fileRef = useRef<HTMLInputElement>(null);
  const [resetStage, setResetStage] = useState<0 | 1 | 2>(0);
  const [busy, setBusy] = useState(false);

  const leftHanded = useComfort((s) => s.leftHanded);
  const lastExportAt = useComfort((s) => s.lastExportAt);

  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => update({ [k]: v } as Partial<Settings>);

  const onImport = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const text = await file.text();
      await importSaveJson(text);
      toast({ text: 'Save imported. Welcome back!', tone: 'success' });
      useUI.getState().closeAll();
    } catch (err) {
      toast({ text: err instanceof Error ? err.message : 'That file could not be imported.', tone: 'warn', ttlMs: 5000 });
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  // Restoring replaces the current island, so it is always a two-step action that names the backup's date.
  const [restoreTarget, setRestoreTarget] = useState<BackupInfo | null>(null);

  const onRestoreAsk = async () => {
    setBusy(true);
    const backups = await listBackups().catch(() => [] as BackupInfo[]);
    setBusy(false);
    if (backups.length === 0) {
      toast({ text: 'No backup yet. One is made each day you play, and before any import or reset.', tone: 'info' });
      return;
    }
    setRestoreTarget(backups[0]!);
  };

  const onRestore = async () => {
    if (!restoreTarget) return;
    setBusy(true);
    const ok = await restoreBackup(restoreTarget.id).catch(() => false);
    setBusy(false);
    setRestoreTarget(null);
    if (ok) {
      toast({ text: 'Backup restored. Your previous island was kept as a backup too.', tone: 'success', ttlMs: 5000 });
      useUI.getState().closeAll();
    } else toast({ text: 'That backup could not be restored. Nothing was changed.', tone: 'warn' });
  };

  const onReset = async () => {
    setBusy(true);
    await resetGame();
    setBusy(false);
    setResetStage(0);
    useUI.getState().closeAll();
  };

  const replayTutorial = () => {
    useUIPrefs.getState().setPrefs({ onboardingStep: 0, onboardingTaskIds: [] });
    update({ onboarded: false });
    useUI.getState().closeAll();
  };

  return (
    <Panel
      title={
        <span className="ql-title">
          <Icon name="gear" size={24} /> Settings
        </span>
      }
      testId="settings-panel"
      className="st-panel"
    >
      <Section title="Sound">
        {VOLUMES.map((v) => (
          <div className="st-row st-row--range" key={v.key}>
            <label className="st-row__label" htmlFor={`st-${v.key}`}>
              {v.label}
            </label>
            <input
              id={`st-${v.key}`}
              type="range"
              min={0}
              max={100}
              step={5}
              className="st-range"
              value={Math.round(settings[v.key] * 100)}
              aria-valuetext={`${Math.round(settings[v.key] * 100)} percent`}
              onChange={(e) => set(v.key, Number(e.target.value) / 100)}
            />
            <span className="st-row__value" aria-hidden="true">
              {Math.round(settings[v.key] * 100)}
            </span>
          </div>
        ))}
      </Section>

      {/* Brings its own heading (a fieldset legend, set in the section-title style). */}
      <section className="st-section">
        <CelebrationIntensityControl />
      </section>

      <Section title="Controls">
        <div className="st-row">
          <span className="st-row__label">Vibration</span>
          <Switch label="Vibration" on={settings.haptics} onToggle={() => set('haptics', !settings.haptics)} testId="settings-haptics" />
        </div>
        <div className="st-row">
          <span className="st-row__label">Left-handed layout</span>
          <Switch
            label="Left-handed layout"
            on={leftHanded}
            onToggle={() => useComfort.getState().setComfort({ leftHanded: !leftHanded })}
            testId="settings-left-handed"
            describedBy="st-hand-note"
          />
        </div>
        <p className="st-note st-note--soft" id="st-hand-note">
          Left-handed moves the joystick and zoom to the right and the action, quests and + buttons to the left.
        </p>
      </Section>

      <Reminders />

      <Section title="Comfort">
        <Segmented
          label="Motion"
          value={settings.motionPreference}
          options={[
            { id: 'auto', label: 'Auto' },
            { id: 'full', label: 'Full' },
            { id: 'reduced', label: 'Reduced' }
          ]}
          onChange={(v) => set('motionPreference', v)}
        />
        <Segmented
          label="Text speed"
          value={settings.textSpeed}
          options={[
            { id: 'slow', label: 'Slow' },
            { id: 'normal', label: 'Normal' },
            { id: 'fast', label: 'Fast' },
            { id: 'instant', label: 'Instant' }
          ]}
          onChange={(v) => set('textSpeed', v)}
        />
        <Segmented
          label="Seasons follow"
          value={settings.hemisphere}
          options={[
            { id: 'north', label: 'North' },
            { id: 'south', label: 'South' }
          ]}
          onChange={(v) => set('hemisphere', v)}
        />
        <Segmented
          label="Graphics"
          value={settings.quality}
          options={[
            { id: 'auto', label: 'Auto' },
            { id: 'low', label: 'Battery saver' },
            { id: 'high', label: 'Sharp' }
          ]}
          onChange={(v) => set('quality', v)}
        />
      </Section>

      <Section title="Your save">
        <StorageNotice />
        <p className="st-note">Everything stays on this device. Export a copy to move it or keep it safe.</p>
        <div className="st-actions">
          <Button
            variant="secondary"
            data-testid="settings-export"
            onClick={() => {
              downloadSave();
              noteExported(now());
            }}
          >
            <Icon name="download" size={18} /> Export save
          </Button>
          <label className={`ti-btn ti-btn--secondary st-file${busy ? ' is-busy' : ''}`}>
            <Icon name="upload" size={18} /> Import save
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="st-file__input"
              data-testid="settings-import-input"
              disabled={busy}
              onChange={(e) => void onImport(e.target.files?.[0])}
            />
          </label>
          <Button variant="secondary" onClick={() => void onRestoreAsk()} disabled={busy} data-testid="settings-restore">
            <Icon name="undo" size={18} /> Restore backup
          </Button>
        </div>
        <p className="st-note st-note--soft" data-testid="settings-last-export">
          {lastExportText(lastExportAt, now())}
        </p>
        {restoreTarget && (
          <div className="st-confirm" role="alertdialog" aria-label="Restore backup">
            <p>
              Go back to the backup from <strong>{new Date(restoreTarget.savedAt).toLocaleString()}</strong>? Your island as it is now will be
              kept as a backup, so you can switch back.
            </p>
            <div className="st-actions">
              <Button onClick={() => void onRestore()} disabled={busy} data-testid="settings-restore-confirm">
                Restore it
              </Button>
              <Button variant="secondary" onClick={() => setRestoreTarget(null)}>
                Keep playing
              </Button>
            </div>
          </div>
        )}
      </Section>

      <InstallHelp />

      <Section title="Start over">
        <div className="st-actions">
          <Button variant="secondary" data-testid="settings-replay" onClick={replayTutorial}>
            <Icon name="sparkle" size={18} /> Replay the tutorial
          </Button>
          {resetStage === 0 && (
            <Button variant="danger" data-testid="settings-reset" onClick={() => setResetStage(1)}>
              <Icon name="trash" size={18} /> Reset game
            </Button>
          )}
        </div>
        {resetStage > 0 && (
          <div className="st-confirm" role="alertdialog" aria-label="Confirm reset">
            <p>
              {resetStage === 1
                ? 'This clears your tasks, island and progress on this device. A backup is kept so you can restore it.'
                : 'Last check: start completely fresh?'}
            </p>
            <div className="st-actions">
              <Button variant="secondary" onClick={() => setResetStage(0)}>
                Keep my island
              </Button>
              {resetStage === 1 ? (
                <Button variant="danger" data-testid="settings-reset" onClick={() => setResetStage(2)}>
                  Yes, reset
                </Button>
              ) : (
                <Button variant="danger" data-testid="settings-reset" disabled={busy} onClick={() => void onReset()}>
                  Start fresh
                </Button>
              )}
            </div>
          </div>
        )}
      </Section>

      <Section title="About">
        <p className="st-note">
          <strong>Tidy Isles</strong> turns your real to-do list into a cozy island adventure. Every model, melody and character is made from
          code, right here in your browser. No accounts, no servers, no guilt: just you, your tasks, and a little island that grows with them.
        </p>
      </Section>
    </Panel>
  );
}
