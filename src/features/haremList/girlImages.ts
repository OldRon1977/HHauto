// girlImages.ts -- shows the images of a girl the player does not own in place
// of her silhouette.

import { callItOnce } from "../../core/callItOnce";
import { logHHAuto } from "../../core/log/log";
import {
    findOpenedGirlAvatar, findOpenedGirlMiddle, hasMissingGirlImages, isOpenedGirlOwned, readKnownGirl,
    readOpenedGirlId,
} from "../../game/haremPage";

/** The game draws the panel anew for every girl, the styles stay. */
const addStylesOnce = callItOnce(() => {
    GM_addStyle('.hhava {height: 14.6rem;}');
    GM_addStyle('#harem_right > div[girl] .middle_part {flex: 0 0 282px;}');
});

export function showMissingGirlImages(): void {
    if (hasMissingGirlImages()) return;
    try {
        const openedGirl = readOpenedGirlId() || '';
        const girlOwned = isOpenedGirlOwned();
        const girl = readKnownGirl(Number(openedGirl));
        console.log('Girl : ' + girl?.name);

        const images = girl?.images?.ava ?? [];
        // Without an image the silhouette is all there is to show.
        if (!girlOwned && images.length > 0) {
            addStylesOnce();
            findOpenedGirlAvatar().hide();

            for (const image of images) {
                const avatar = $(`<img src="${image}" class="avatar hhava" />`);
                findOpenedGirlMiddle().append(avatar);
            }
        }
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        logHHAuto(`ERROR in display DP rewards: ${message}`);
    }
}
