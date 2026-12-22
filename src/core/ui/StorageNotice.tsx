/** Settings → Your save: a gentle note, shown only when this device is genuinely close to running out of room. */
import { useEffect, useState } from 'react';
import { getStorageStatus, type StorageStatus } from '../save';

export function StorageNotice() {
  const [status, setStatus] = useState<StorageStatus | null>(null);
  useEffect(() => {
    let live = true;
    void getStorageStatus().then((s) => {
      if (live) setStatus(s);
    });
    return () => {
      live = false;
    };
  }, []);
  if (!status?.nearFull) return null;
  return (
    <p className="st-note" role="status" data-testid="settings-storage-note">
      This device is almost out of space for Tidy Isles. Everything is saved for now. Freeing up a little storage, and exporting a copy of your
      save, will keep it that way.
    </p>
  );
}
