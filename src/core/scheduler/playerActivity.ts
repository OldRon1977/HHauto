// playerActivity.ts -- tells when the player's hand is on the page.
//
// Only the hand: an event a script dispatched (isTrusted false) does not
// count, a mousemove counts only when the pointer moved -- browsers send
// mousemove without movement when the page changes under a resting pointer --
// and the wheel stands for scrolling, because a scroll event fires for every
// element the page scrolls by itself.
//
// Listeners of their own, in the capture phase: mousePause.ts owns
// document.onmousemove, and a button that stops its event does not keep it from
// the document this way.

/** A mousemove counts only when the pointer really moved this far. */
const POINTER_MOVE_MIN_PX = 3;

function describeEvent(event: Event): string {
    const target = event.target as Element | null;
    const name = target?.nodeType === 1 ? target.tagName.toLowerCase() + (target.id ? '#' + target.id : '') : 'document';
    return `${event.type} on ${name}`;
}

/** Calls back with a description of every input, for as long as the page is open. */
export function onPlayerActivity(callback: (description: string) => void): void {
    let lastX: number | null = null;
    let lastY = 0;
    document.addEventListener('mousemove', (event) => {
        if (!event.isTrusted) return;
        const movedPx = lastX === null ? Infinity : Math.max(Math.abs(event.screenX - lastX), Math.abs(event.screenY - lastY));
        if (movedPx < POINTER_MOVE_MIN_PX) return;
        lastX = event.screenX;
        lastY = event.screenY;
        callback(`${describeEvent(event)}, moved ${movedPx === Infinity ? 'in' : movedPx + ' px'}`);
    }, { capture: true, passive: true });
    for (const type of ['mousedown', 'keydown', 'wheel', 'touchstart']) {
        document.addEventListener(type, (event) => {
            if (event.isTrusted) callback(describeEvent(event));
        }, { capture: true, passive: true });
    }
}
