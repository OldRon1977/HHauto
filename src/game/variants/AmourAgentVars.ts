// Game-variant configuration for Amour Agent.
// Provides domain-to-environment mapping, troll names, and quest data
// specific to the Amour Agent game variant.

import { GameVariables } from "../gameVariableTypes";

export class AmourAgent {
    static trollIdMapping = {};
    static getEnv() {
        return {
            "www.amouragent.com": { name: "AA_prod", id: "hh_amour"}
        }
    }
    static getTrolls(_languageCode: string) {
        return ['Latest',
            'Frank',
            'Adriana',
            'Tara',
            'Joseph Maloney'];
    }

    static updateFeatures(envVariables: Partial<GameVariables>) {
        envVariables.isEnabledPantheon = false;// to remove when Pantheon arrives in AmourAgent
        envVariables.isEnabledSpreadsheets = false;
    }
}