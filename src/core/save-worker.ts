/**
 * The save worker: runs save-writer.ts off the main thread. OWNER: src/core. Started by save.ts; never imported.
 *
 * Why: IndexedDB copies the whole value on the thread that calls `put`. With years of history that copy takes
 * longer than a frame, in the middle of a celebration. Here it happens off the main thread, and the main thread
 * only sends what changed.
 */
import { createSaveWriter, type WriteReply, type WriteRequest } from './save-writer';

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<WriteRequest>) => void) | null;
  postMessage: (reply: WriteReply) => void;
};
const write = createSaveWriter();

// One at a time, in the order they were sent.
let queue: Promise<void> = Promise.resolve();
scope.onmessage = (e) => {
  const req = e.data;
  queue = queue.then(async () => scope.postMessage(await write(req)));
};
