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

        if (!girlOwned) {
            addStylesOnce();
            findOpenedGirlAvatar().hide();

            for (let index = 0; index < (girl?.images?.ava?.length ?? 0); index++) {
                const avatar = $(`<img src="${girl?.images?.ava[index]}" class="avatar hhava" />`);
                findOpenedGirlMiddle().append(avatar);
            }
        }
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        logHHAuto(`ERROR in display DP rewards: ${message}`);
    }
}
