// RewardHelper.ts -- hands over to mechanics/rewardPopup.ts, so that the specs
// that spy on RewardHelper see the call.
//
// Used by: Pachinko, PlaceOfPower, LabyrinthAuto, RelicManager
import { closeGirlRewardPopupIfAny, closeRewardPopupIfAny } from "../mechanics/rewardPopup";

export class RewardHelper {
    static closeRewardPopupIfAny(logging=true, popupId='') {
        return closeRewardPopupIfAny(logging, popupId);
    }

    static closeGirlRewardPopupIfAny(logging=true, popupId='') {
        return closeGirlRewardPopupIfAny(logging, popupId);
    }
}
