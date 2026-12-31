// girlExport.ts -- the button that saves the girls of the page as a CSV file.

import { nowMs } from "../../core/clock";
import type { GetText } from "../../core/feature/GetText";
import { logHHAuto } from "../../core/log/log";
import { findById } from "../../game/elementById";
import { type ExportableGirl, findGirlFilter, isWaifuPage, readExportableGirls } from "../../game/girlLists";

const COLUMNS: [header: string, read: (girl: ExportableGirl) => unknown][] = [
    ["Name", (girl) => girl.name],
    ["Rarity", (girl) => girl.rarity],
    ["Class", (girl) => girl.class],
    ["Figure", (girl) => girl.figure],
    ["Level", (girl) => girl.level],
    ["Stars", (girl) => girl.graded],
    ["Of", (girl) => girl.nb_grades],
    ["Left", (girl) => Number(girl.nb_grades) - Number(girl.graded)],
    ["Hardcore", (girl) => girl.caracs.carac1],
    ["Charm", (girl) => girl.caracs.carac2],
    ["Know-how", (girl) => girl.caracs.carac3],
    ["Total", (girl) => Number(girl.caracs.carac1) + Number(girl.caracs.carac2) + Number(girl.caracs.carac3)],
    ["Position", (girl) => girl.position_img],
    ["Eyes", (girl) => girl.eye_color1], // TODO update with user friendly color
    ["Hair", (girl) => girl.hair_color1], // TODO update with user friendly color
    ["Zodiac", (girl) => girl.zodiac.substring(3)],
    ["Own", () => true],
    ["Element", (girl) => girl.element],
];

/** Quotes a text that would otherwise break its column or its line (RFC 4180). */
function quoteField(text: string): string {
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** A girl with missing data ends the export: the text up to that field is kept. */
function buildCsv(): string {
    let csv = COLUMNS.map(([header]) => header).join(",") + "\r\n";
    const girls = readExportableGirls();
    if (girls === null) {
        logHHAuto("Girls Map was undefined...! Error, cannot export girls.");
        return csv;
    }
    try {
        for (const key in girls) {
            const girl = girls[key];
            COLUMNS.forEach(([, read], index) => {
                csv += quoteField(String(read(girl))) + (index < COLUMNS.length - 1 ? "," : "\r\n");
            });
        }
    } catch (exp) {
        logHHAuto("Catched error : Girls Map had undefined property...! Error, cannot export girls : " + exp);
    }
    return csv;
}

function saveGirlsAsCsv(): void {
    const csv = buildCsv();
    const link = document.createElement('a');
    link.download = 'HH_GirlData_' + nowMs() + '.csv';
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/plain' }));
    link.click();
}

let isMenuCommandAdded = false;

/** On every tick: the button behind the filter of the girls, the menu command also without the filter. */
export function addExportButton(getText: GetText, getTooltip: GetText): void {
    const menuID = "ExportGirlsData";
    if (!isMenuCommandAdded) {
        isMenuCommandAdded = true;
        GM_registerMenuCommand(getText(menuID), saveGirlsAsCsv);
    }
    if (findById(menuID).length > 0) return;

    const styles = isWaifuPage()
        ? 'position: absolute;top: 10px;width:24px;z-index:10'
        : 'position: absolute;left: 870px;top: 80px;width:24px;z-index:10';
    findGirlFilter().after(`<div style="${styles}" class="tooltipHH" id="${menuID}"><span class="tooltipHHtext">${getTooltip("ExportGirlsData")}</span><label style="font-size:small" class="myButton" id="ExportGirlsDataButton">${getText("ExportGirlsData")}</label></div>`);
    findById("ExportGirlsDataButton").on("click", saveGirlsAsCsv);
}
