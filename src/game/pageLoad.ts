// pageLoad.ts
//
// What the start of the script asks about the page it was loaded into, before
// it knows that this is a page of the game. Nothing here may need the game's
// globals, and nothing but isLoginMissing needs jQuery.
//
// Used by: app/boot.ts, ui/surveyPopup.ts (readHostName), ui/debugLogFile.ts
// (readPageOrigin)

/**
 * True in the frame around the game. The game is always served under a real
 * path (/home.html, /quest/..., /side-quests.html), never under a bare "/".
 */
export function isWrapperFrame(): boolean {
    return location.pathname === "/";
}

/** The path of the page, for the log. */
export function readPagePath(): string {
    return location.pathname;
}

export function readHostName(): string {
    return location.hostname;
}

/** Scheme, host and port of the page. */
export function readPageOrigin(): string {
    return location.origin;
}

/** True on the server's error page, which has this one word for a body. */
export function isForbiddenPage(): boolean {
    return document.body?.innerText === "Forbidden";
}

/** True on a page that offers the login: nobody is logged in. */
export function isLoginMissing(): boolean {
    return $("a[rel='phoenix_member_login']").length > 0;
}
