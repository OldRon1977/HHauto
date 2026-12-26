// Troll.ts -- whether trolls are fought at all. The fight is features/troll.
//
// Used by: Service/Pipeline.config.ts
//
import { ConfigHelper } from "../game/ConfigHelper";
import { getHHVars } from "../game/gameVars";
import { getStoredValue } from "../core/storage/storage";
import { HHStoredVarPrefixKey } from "../config/HHStoredVars";
import { SK, TK } from "../config/StorageKeys";
import { isAnyLoveRaidEnabled } from "../mechanics/loveRaids";

export class Troll {
    static isEnabled(){
        return ConfigHelper.getHHScriptVars("isEnabledTrollBattle", false) && getHHVars('Hero.infos.questing.id_world') > 0
    }

    static isTrollFightActivated(){
        return Troll.isEnabled() &&
        (
            getStoredValue(HHStoredVarPrefixKey + SK.autoTrollBattle) === "true"
            || getStoredValue(HHStoredVarPrefixKey + TK.autoTrollBattleSaveQuest) === "true"
            || getStoredValue(HHStoredVarPrefixKey + SK.plusEventMythic) === "true"
            || getStoredValue(HHStoredVarPrefixKey + SK.plusEvent) === "true"
            || isAnyLoveRaidEnabled()
        )
    }
}
