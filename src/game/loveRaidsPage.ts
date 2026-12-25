// loveRaidsPage.ts -- the raid page (love-raids.html): the list the game
// declares there and the cards that show it.
import { readLoveRaids } from "./pageData";
import type { KKLoveRaid } from "./types/KKLoveRaid";

/**
 * The raid list of the current page. /map.html declares it as a `var`, a
 * window property. /love-raids.html declares `const love_raids = [...]`, which
 * is no window property, and window.love_raids there is the empty module object
 * of the game's love_raids.js. A userscript with @grant only reaches window
 * properties, so on that page the list is read from the inline script.
 */
export function readPageRaids(): KKLoveRaid[] {
    const fromWindow = readLoveRaids();
    if (Array.isArray(fromWindow)) return fromWindow as KKLoveRaid[];
    for (const script of Array.from(document.querySelectorAll('script:not([src])'))) {
        const text = script.textContent || '';
        const declaration = /\b(?:const|let|var)\s+love_raids\s*=\s*\[/.exec(text);
        if (!declaration) continue;
        const list = readArrayLiteral(text, declaration.index + declaration[0].length - 1);
        if (list) return list as KKLoveRaid[];
    }
    return [];
}

/** JSON array starting at `start` (a `[`), found by bracket depth outside strings. */
function readArrayLiteral(text: string, start: number): unknown[] | null {
    let depth = 0;
    let inString = false;
    for (let i = start; i < text.length; i++) {
        const c = text[i];
        if (inString) {
            if (c === '\\') i++;
            else if (c === '"') inString = false;
        } else if (c === '"') {
            inString = true;
        } else if (c === '[' || c === '{') {
            depth++;
        } else if (c === ']' || c === '}') {
            depth--;
            if (depth === 0) {
                try {
                    const parsed: unknown = JSON.parse(text.slice(start, i + 1));
                    return Array.isArray(parsed) ? parsed : null;
                } catch {
                    return null;
                }
            }
        }
    }
    return null;
}

/**
 * The shards owned of the skin a raid offers, undefined when it offers none.
 * The cards stand in the order of the whole raid list. Throws without a card.
 */
export function readSkinShards(raidIndex: number): number | undefined {
    const card = $('.raid-card')[raidIndex];
    if (!card.classList.contains('multiple-girl')) return undefined;
    // The first count is that of the girl.
    return parseInt($(card.getElementsByClassName('shards')[1]).attr('skins-shard')!, 10);
}

/** Gives the list the room the page keeps free for an ad. */
export function removeAdHeight(): void {
    $('.love-raids-container').removeClass('height-for-ad');
}
