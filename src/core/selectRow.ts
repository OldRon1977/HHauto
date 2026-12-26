// selectRow.ts -- the HTML of a dropdown with its label and hint, as the
// settings menu and the labyrinth team editor show it.
//
// Used by: Helper/menu/MenuWidgets.ts, features/labyrinth/teamEditor.ts

export interface SelectRowOptions {
    /** The style attribute of the select. */
    style?: string;
    /** The `<option>` elements as HTML. */
    options?: string;
}

/** `id` is the id of the select. */
export function selectRow(id: string, label: string, tooltip: string, { style = '', options = '' }: SelectRowOptions = {}): string {
    return `<div class="labelAndButton">`
        +`<span class="HHMenuItemName">${label}</span>`
        +`<div class="tooltipHH">`
            + `<span class="tooltipHHtext">${tooltip}</span>`
            + `<select id="${id}" style="${style}" >${options}</select>`
        +`</div>`
    +`</div>`;
}
