// defineFeature.ts
//
// The manifest of a feature: what features/<id>/feature.ts offers to the rest
// of the script. Whatever is above the features (start, loop, menu) uses a
// feature through its manifest only, never through read.ts, decide.ts or act.ts.
//
// A field gets in here with the first feature that needs it, and with the
// place that reads it. A field nobody reads would look like a working hook.
import type { AutoLoopContext } from "../scheduler/AutoLoopContext";
import type { ModuleHandlerDescriptor } from "../scheduler/ModuleHandlerDescriptor";
import type { GetText } from "./GetText";
import type { ScriptPopup } from "./ScriptPopup";
import type { WorkPauseControl } from "./WorkPauseControl";

export type { GetText };

/** A block of the pipeline with a single step. */
export interface FeatureBlock extends ModuleHandlerDescriptor {
    /** The block id. Stored in the player's block order: renaming it loses the position. */
    id: string;
    /** Cool-down between two runs, in ms. */
    minIntervalMs: number;
}

/** A row of the status panel that shows when a timer runs out. */
export interface TimerRow {
    /** The id of the label in the language files. */
    labelId: string;
    timer: string;
    isShown: () => boolean;
}

export interface FeatureDeclaration {
    /** The name of the folder under features/. */
    id: string;
    /** One sentence: what the feature does for the player. */
    summary: string;
    /**
     * Input patterns of the settings menu that depend on the account, by the id
     * of the input. Read once per page load, before the menu is built; an input
     * that is not named keeps the pattern its setting declares.
     */
    readInputPatterns?: () => Record<string, string>;
    /** Runs once per page load, as soon as the hero is loaded and before the menu is built. */
    onStart?: () => void;
    /** Runs once per page load at the end of the start, unless the script is switched off or rests. */
    onActiveStart?: () => void;
    /** Its place in the default order is in app/pipeline.ts. */
    block?: FeatureBlock;
    /** Instead of block, for a feature with several; each has its own place like block. */
    blocks?: Record<string, FeatureBlock>;
    /**
     * Instead of block, for a block that needs something of another feature or
     * of a module; the caller hands it over. Each feature has its own parameter.
     */
    createBlock?: (fromOtherFeature: never) => FeatureBlock;
    /**
     * Runs on every tick on the feature's own page while the player has hiding
     * switched on. The setting belongs to no feature, so the caller reads it.
     */
    hideClaimedRewards?: () => void;
    /** Like hideClaimedRewards, while the reward recap is switched on. */
    showOpenRewards?: (getText: GetText, getTooltip: GetText) => void;
    /** Whether onTick has to run. Asked on every tick on which the script may act. */
    isTickDue?: () => boolean;
    /**
     * Runs before the blocks, which get their turn only when it does not return
     * true. The result is the busy state of the tick (AutoLoopContext).
     */
    onTick?: () => boolean | undefined;
    /** While isActive, the feature gets the ticks in place of the blocks. */
    takeover?: {
        isActive: () => boolean;
        tick: (context: AutoLoopContext, getText: GetText) => Promise<void>;
        /** A paranoia rest is about to begin and will leave the page. */
        suspendForRest: () => void;
    };
    /** Adds the button on the feature's page that the player starts it with. */
    showStartButton?: (getText: GetText, getTooltip: GetText, popup: ScriptPopup) => void;
    /**
     * Runs on every tick on the market page while the player has the market
     * tools switched on; the caller reads the setting.
     */
    showSellTools?: (getText: GetText, getTooltip: GetText) => void;
    /** Like showSellTools, for the menu of the gear tools; goes on with their upgrade run, too. */
    showGearMenu?: (getText: GetText, getTooltip: GetText, popup: ScriptPopup, workPause: WorkPauseControl) => void;
    /**
     * Runs on every tick on the pages app/pageHandlers.ts names for
     * it, also while the script is switched off.
     */
    onPage?: (getText: GetText, getTooltip: GetText) => void;
    /** Runs on every tick on the home page. */
    onHomePage?: () => void;
    timerRow?: TimerRow;
    /** Whether the feature needs to know which boosters are equipped. */
    isBoosterStatusNeeded?: () => boolean;
    /** Adds the tools of the feature's team editor, once per page load. */
    showTeamEditorTools?: (getText: GetText, getTooltip: GetText) => void;
    /** Marks the opponent the script would choose; may run repeatedly. */
    showChosenOpponent?: () => void;
    /**
     * One step towards the next fight, for another feature that needs one: the
     * quest. False when there is nothing to fight.
     */
    takeFightStep?: () => Promise<boolean>;
    /** Whether a fight would start if there was energy for it. The block that visits the event pages waits then. */
    isWaitingForEnergy?: () => boolean;
    /** Runs on the feature's battle page after a fight and leads back to where the next fight starts. */
    leaveBattlePage?: () => void;
    /** Further rows of the status panel as HTML, "" for none. */
    renderStatusRows?: (getText: GetText) => string;
    /** Runs before a paranoia rest begins. */
    beforeRest?: () => void;
    /** Runs on every tick on the feature's page; adds the button that undoes what the script has changed there. */
    showRestoreButton?: (getText: GetText, getTooltip: GetText) => void;
    /** Runs once per page load, on the pages the styles are for. */
    addStyles?: () => void;
    /** Marks the feature puts on elements that are not on its own page; may run repeatedly. */
    addMarks?: (getTooltip: GetText) => void;
    /**
     * For a feature that is an event: how the script recognises, visits and
     * reads it. An EventKind of mechanics/eventKinds.ts, which core must not
     * know. app/eventKinds.ts lists the features with one.
     */
    event?: object;
    /** Adds the shortcuts to the Club Champion on the feature's page. */
    showClubChampionButtons?: (getText: GetText) => void;
    /** Adds the "Collect all" button on the feature's page, whatever the display settings say. */
    showCollectAllButton?: (getText: GetText, getTooltip: GetText) => void;
    /**
     * Runs once per page load on the feature's own page; goes on with a sweep
     * that the reload after a claim has interrupted.
     */
    resumeCollecting?: () => Promise<void>;
}

/** Checks the manifest and returns it with its own type, so that a hook it has is not optional for the caller. */
export function defineFeature<T extends FeatureDeclaration>(feature: T): T {
    return feature;
}
