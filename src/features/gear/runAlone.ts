// runAlone.ts -- the gear tools run one at a time: they share the popup, the
// inventory requests and the upgrade page.

let isRunning = false;

/** Runs the task, or does nothing while another one is running. */
export async function runAlone(task: () => Promise<void>): Promise<void> {
    if (isRunning) return;
    isRunning = true;
    try {
        await task();
    } finally {
        isRunning = false;
    }
}
