// yieldToPage.ts
//
// One turn of the thread for the page, so a long calculation does not freeze
// the tab. For a fixed pause there is core/sleep.ts.

/**
 * Hand the thread back to the page for one turn. Through a MessageChannel,
 * not setTimeout(0): browsers stretch zero timers (4 ms when nested, up to
 * a second in a tab that is not in front), and measured live the sliced
 * simulation had covered 37 of 96 teams after 88 seconds that way.
 */
export function yieldToPage(): Promise<void> {
    if (typeof MessageChannel === 'undefined') return new Promise(r => setTimeout(r, 0));
    return new Promise(resolve => {
        const channel = new MessageChannel();
        channel.port1.onmessage = () => { channel.port1.close(); resolve(); };
        channel.port2.postMessage(null);
    });
}
