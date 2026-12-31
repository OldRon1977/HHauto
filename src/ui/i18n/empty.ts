/** One text of one language. */
export interface ToolTipEntry {
    version: string;
    elementText?: string;
    tooltip?: string;
    /** getTextForUI reads a field by its name. */
    [field: string]: string | undefined;
}
export const HHAuto_ToolTips: Record<string, Record<string, ToolTipEntry>> = {en:{}, fr:{}, es:{}, de:{}, it:{}};
