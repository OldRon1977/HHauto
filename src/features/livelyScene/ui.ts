// ui.ts -- what the script adds to the Lively Scene tab.

import type { GetText } from "../../core/feature/defineFeature";
import { logHHAuto } from "../../core/log/log";
import { findById } from "../../game/elementById";
import {
    findClaimablePiece, findContent, findPieceElement, findPieceImage, hasUnclaimedRewards,
    readPieceRewardType, readPuzzlePieces,
} from "../../game/livelyScenePage";
import { getRewardIconPath } from "../../game/rewardSlot";

const COLLECT_ALL_ID = 'LivelySceneCollectAll';

function createIcon(piece: JQuery<HTMLElement>, iconPath: string): SVGElement {
    const chest = findPieceImage(piece);
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'image');
    const attributes = {
        height: 18,
        width: 18,
        visibility: 'visible',
        href: iconPath,
        x: Number(chest.attr('x')) + 45,
        y: chest.attr('y'),
    };
    for (const [name, value] of Object.entries(attributes)) {
        icon.setAttribute(name, String(value));
    }
    return icon;
}

/** Puts the icon of its reward on every unclaimed piece. A failure must not keep the sweep from going on. */
export function showRewardIcons(): void {
    try {
        addRewardIcons();
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        logHHAuto(`ERROR in display LivelyScene rewards: ${message}`);
    }
}

function addRewardIcons(): void {
    for (const piece of readPuzzlePieces()) {
        if (piece.reward_unlocked && !piece.reward_claimed) {
            const rewardType = readPieceRewardType(piece);

            const element = findClaimablePiece(piece.id_piece);
            const iconPath = getRewardIconPath(rewardType);

            if (element.length > 0 && iconPath) {
                findPieceElement(piece.id_piece).appendChild(createIcon(element, iconPath));

                logHHAuto(`Add icon for ${rewardType} to #puzzle_piece_${piece.id_piece}`);
            }
        }
    }
}

export function showCollectAllButton(getText: GetText, getTooltip: GetText, onClick: () => void): void {
    if (!hasUnclaimedRewards() || findById(COLLECT_ALL_ID).length > 0) return;
    const button = $(`<button class="purple_button_L" style="padding:0px 5px" id="${COLLECT_ALL_ID}">${getText("collectAllButton")}</button>`);
    const divTooltip = $(`<div class="tooltipHH" style="position: absolute;top: 0px;right: 45px;font-size: small; z-index:5"><span class="tooltipHHtext">${getTooltip("collectAllButton")}</span></div>`);
    divTooltip.append(button);
    findContent().append(divTooltip);
    button.one('click', () => {
        onClick();
    });
}
