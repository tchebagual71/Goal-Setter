/** Settings: audio, comfort, graphics, and save management. */
import { useRef, useState, type ReactNode } from 'react';
import { downloadSave, importSaveJson, listBackups, resetGame, restoreBackup, type BackupInfo } from '../core/save';
import { useSettings } from '../core/settings';
import type { Settings } from '../core/types';
import { Button, Panel } from '../core/ui/kit';
import { useUI } from '../core/ui-store';
import { Icon } from './icons';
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

export function SettingsPanel() {
  const settings = useSettings((s) => s.settings);
  const update = useSettings((s) => s.update);
  const toast = useUI((s) => s.toast);
  const fileRef = useRef<HTMLInputElement>(null);
  const [resetStage, setResetStage] = useState<0 | 1 | 2>(0);
  const [busy, setBusy] = useState(false);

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
    useUIPrefs.getState().setPrefs({ onboardingStep: 0, onboardingTaskId: null });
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
        <div className="st-row">
          <span className="st-row__label">Vibration</span>
          <button type="button" role="switch" aria-checked={settings.haptics} aria-label="Vibration" className={`te-switch${settings.haptics ? ' is-on' : ''}`} onClick={() => set('haptics', !settings.haptics)}>
            <span className="te-switch__track" aria-hidden="true">
              <span className="te-switch__thumb" />
            </span>
            {settings.haptics ? 'On' : 'Off'}
          </button>
        </div>
      </Section>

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
        <p className="st-note">Everything stays on this device. Export a copy to move it or keep it safe.</p>
        <div className="st-actions">
          <Button variant="secondary" data-testid="settings-export" onClick={() => downloadSave()}>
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

      <Section title="Start over">
        <div className="st-actions">
          <Button variant="secondary" onClick={replayTutorial}>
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
