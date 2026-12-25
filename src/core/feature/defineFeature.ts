// defineFeature.ts
//
// The manifest of a feature: what features/<id>/feature.ts offers to the rest
// of the script. Whatever is above the features (start, loop, menu) uses a
// feature through its manifest only, never through read.ts, decide.ts or act.ts.
//
// A field gets in here with the first feature that needs it, and with the
// place that reads it. A field nobody reads would look like a working hook.
import type { ModuleHandlerDescriptor } from "../scheduler/ModuleHandlerDescriptor";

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

/** The text of a label in the player's language, by its id in the language files. */
export type GetText = (labelId: string) => string;

export interface FeatureDeclaration {
    /** The name of the folder under features/. */
    id: string;
    /** One sentence: what the feature does for the player. */
    summary: string;
    /**
     * Input patterns of the settings menu that depend on the account, by the id
     * of the input. Read once per page load, before the menu is built; an input
     * that is not named keeps its pattern from config/InputPattern.ts.
     */
    readInputPatterns?: () => Record<string, string>;
    /** Runs once per page load, as soon as the hero is loaded and before the menu is built. */
    onStart?: () => void;
    /** Its place in the default order is in Service/Pipeline.config.ts. */
    block?: FeatureBlock;
    /** Instead of block, for a feature with several; each has its own place like block. */
    blocks?: Record<string, FeatureBlock>;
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
    /**
     * Runs on every tick on the pages Service/AutoLoopPageHandlers.ts names for
     * it, also while the script is switched off.
     */
    onPage?: (getText: GetText) => void;
    timerRow?: TimerRow;
    /** Further rows of the status panel as HTML, "" for none. */
    renderStatusRows?: (getText: GetText) => string;
    /** Runs once per page load, on the pages the styles are for. */
    addStyles?: () => void;
    /** Marks the feature puts on elements that are not on its own page; may run repeatedly. */
    addMarks?: (getTooltip: GetText) => void;
    /**
     * For a feature that is an event: its entry in the list of running events,
     * read from the open event page. The exact types are in
     * mechanics/eventRegistry.ts, which core must not know; defineFeature keeps
     * them for the caller.
     */
    readEventEntry?: (...args: never[]) => object;
    /** For an event with girls on trolls or champions: those to fight for now. Asked right after readEventEntry, with its entry. */
    readEventGirls?: (...args: never[]) => object[];
    /**
     * Runs right after the entry is in the list of events and before the list
     * is stored; starts collecting on the open page. The feature gets the entry
     * if it needs it.
     */
    onEventRead?: (...args: never[]) => void;
    /** For an event: whether a switch makes a visit worth it. */
    isVisitWanted?: () => boolean;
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
