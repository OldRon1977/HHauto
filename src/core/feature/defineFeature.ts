// defineFeature.ts
//
// The manifest of a feature: what features/<id>/feature.ts offers to the rest
// of the script. Whatever is above the features (start, loop, menu) uses a
// feature through its manifest only, never through read.ts, decide.ts or act.ts.
//
// A field gets in here with the first feature that needs it, and with the
// place that reads it. A field nobody reads would look like a working hook.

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
}

/** Checks the manifest and returns it with its own type, so that a hook it has is not optional for the caller. */
export function defineFeature<T extends FeatureDeclaration>(feature: T): T {
    return feature;
}
