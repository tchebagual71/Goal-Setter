/**
 * Error boundaries. OWNER: lead (src/core).
 * A crash in the 3D world or in one panel must never take the to-do list (or the save) down with it.
 */
import { Component, useState, type ErrorInfo, type ReactNode } from 'react';
import { downloadSave, downloadStoredSave, isLoaded } from './save';

interface Props {
  children: ReactNode;
  /** What to render after a crash. */
  fallback: ReactNode | ((reset: () => void) => ReactNode);
  onError?: (error: Error) => void;
}

interface State {
  failed: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  override state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[tidy-isles] recovered from a crash', error, info.componentStack);
    this.props.onError?.(error);
  }

  private reset = () => this.setState({ failed: false });

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    const { fallback } = this.props;
    return typeof fallback === 'function' ? fallback(this.reset) : fallback;
  }
}

/** Calm backdrop shown when the 3D world cannot run (no WebGL, lost context). The quest log keeps working. */
export function WorldUnavailable() {
  return (
    <div className="ti-world-off" role="note">
      <p>The island view can’t be drawn on this device right now. Your quests, goals and rewards all still work.</p>
    </div>
  );
}

/** Full-screen recovery card: the player can always get their data out, even when the save would not load. */
export function CrashScreen({ title, message, onRetry }: { title: string; message: string; onRetry?: () => void }) {
  const [noCopy, setNoCopy] = useState(false);
  const exportData = () => {
    if (isLoaded()) downloadSave();
    else void downloadStoredSave().then((ok) => setNoCopy(!ok));
  };
  return (
    <div className="ti-crash" role="alert">
      <div className="ti-crash__card">
        <h1>{title}</h1>
        <p>{message}</p>
        <div className="ti-crash__actions">
          <button type="button" className="ti-btn" onClick={() => (onRetry ? onRetry() : window.location.reload())}>
            Try again
          </button>
          <button type="button" className="ti-btn ti-btn--secondary" onClick={exportData}>
            Export my data
          </button>
        </div>
        {noCopy && <p role="status">Your data can’t be read from this device right now, so there is nothing to export yet. Please try again in a moment.</p>}
      </div>
    </div>
  );
}
