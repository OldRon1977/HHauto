// messagePopup.ts -- the popup in which the game shows a message.

/**
 * Closes the message popup so that it does not block the script. Unless
 * forced, only while the tab has the focus.
 */
export function closeMessagePopup(isForced: boolean): void {
    const popup = $('#popup_message[style*="display: block"]');
    if ((isForced || document.hasFocus()) && popup.length > 0) {
        $("close", popup).trigger("click");
    }
}
