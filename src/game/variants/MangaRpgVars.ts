// Game-variant configuration for Manga RPG.
// Provides domain-to-environment mapping, troll ID remapping, troll names,
// and quest data specific to the Manga RPG game variant.

import { GameVariables } from "../gameVariableTypes";

export class MangaRpg {
    static trollIdMapping = { 3: 3 };
    static getEnv() {
        return {
            "www.mangarpg.com": { name: "MRPG_prod", id: "hh_mangarpg", baseImgPath: "https://mh.hh-content.com" },
            "nutaku.mangarpg.com": { name: "NMRPG_prod", id: "hh_mangarpg", baseImgPath: "https://mh.hh-content.com" }
        }
    }
    static getTrolls(_languageCode: string) {
        return ['Latest',
            'Jeshtar',
            'EMPTY',
            'Troll Hound'];
    }

    static getTrollGirlsId() {
        return [
            [[0], [0], [0]],
            [[0], [0], [0]],
            [['355325809', '417946225', '860641919'], [0], [0]],
        ];
    }

    static updateFeatures(envVariables: Partial<GameVariables>) {
        envVariables.isEnabledPantheon = false;// to remove when Pantheon arrives in Manga RPG
        envVariables.isEnabledBossBangEvent = false;// to remove when event arrives in Manga RPG
        envVariables.isEnabledSultryMysteriesEvent = false;// to remove when event arrives in Manga RPG
        envVariables.isEnabledSpreadsheets = false;
    }
}