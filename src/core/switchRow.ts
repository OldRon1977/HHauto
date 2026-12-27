// switchRow.ts -- the HTML of a switch with its label and hint, as the settings
// menu and the script's popups show it.
//
// Used by: Helper/menu/MenuWidgets.ts, features/pachinko/orbPopup.ts,
//   features/team/stuffTeam.ts

export interface SwitchRowOptions {
    /** The id of the row itself. */
    rowId?: string;
    isKobanSwitch?: boolean;
    isStylingSwitch?: boolean;
    /** The id of the switch that takes this one out of play, see hhMenuSwitch. */
    disabledBy?: string;
}

/** `id` is the id of the checkbox. */
export function switchRow(id: string, label: string, tooltip: string, options: SwitchRowOptions = {}): string {
    const { rowId, isKobanSwitch, isStylingSwitch, disabledBy } = options;
    return `<div ${rowId ? 'id="'+rowId+'"' : '' } class="labelAndButton"${disabledBy ? ` data-disabled-by="${disabledBy}"` : ''}>`
        +`<span class="HHMenuItemName">${label}</span>`
        +`<div class="tooltipHH">`
            +`<span class="tooltipHHtext">${tooltip}</span>`
            +`<label class="switch"><input id="${id}" type="checkbox"><span class="slider round ${isKobanSwitch ? 'kobans' : ''} ${isStylingSwitch ? 'styling' : ''}"></span></label>`
        +`</div>`
    +`</div>`;
}
