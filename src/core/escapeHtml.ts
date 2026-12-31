// escapeHtml.ts -- a text that goes into HTML the script builds.

/** The text as it has to stand in HTML to be shown unchanged. */
export function escapeHtml(text: string): string {
    return String(text).replace(/[&<>"]/g, (character) =>
        ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[character] as string));
}
