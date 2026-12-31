// ScriptPopup.ts -- how a feature shows the script's popup. The popup is
// outside the layers a feature may import, so the caller hands it in.

export interface ScriptPopup {
    /** cssClass marks the popup's frame, title and html fill it. */
    open: (cssClass: string, title: string, html: string) => void;
    close: () => void;
    /** Whether the popup is on screen, whoever has opened it. */
    isOpen: () => boolean;
}
