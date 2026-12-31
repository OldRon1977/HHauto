// loveRaidsPage.ts -- the raid page (love-raids.html): the list the game
// declares there and the cards that show it.
import { readDeclaredArray } from "./inlineScript";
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
        const list = readDeclaredArray(script.textContent || '', 'love_raids');
        if (list) return list as KKLoveRaid[];
    }
    return [];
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
