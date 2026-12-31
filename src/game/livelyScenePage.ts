// livelyScenePage.ts -- the elements and the data of the Lively Scene tab of
// the event page (event.html). The rewards sit on puzzle pieces.

import { KKPuzzlePieces } from "./types/KKPuzzlePieces";
import { getHHVars } from "./gameVars";
import { queryStringGetParam } from "./UrlHelper";

/** The pieces of the open event; null, and a log line, when the page has none. */
export function readPuzzlePieces(): KKPuzzlePieces[] {
    return getHHVars('current_event.event_data.puzzle_pieces') as KKPuzzlePieces[];
}

/** The reward type of a piece, as the collect list names it. */
export function readPieceRewardType(piece: KKPuzzlePieces): string {
    return piece?.reward?.shards ? 'girl_shards' : piece?.reward?.rewards[0].type;
}

/** The "tab" argument of the address, "" without one. */
export function readTabInAddress(): string {
    return queryStringGetParam(window.location.search, 'tab') || '';
}

/** Whether no piece is left to unlock or to claim. */
export function isEveryPieceTaken(): boolean {
    return $(".puzzle_piece.locked:visible,.puzzle_piece.claimable").length === 0;
}

export function hasUnclaimedRewards(): boolean {
    return $(".puzzle_piece.claimable:visible").length > 0;
}

export function findClaimablePiece(idPiece: number): JQuery<HTMLElement> {
    return $(`#puzzle_template #puzzle_piece_${idPiece}.claimable`);
}

export function findPieceElement(idPiece: number): HTMLElement {
    return document.getElementById(`puzzle_piece_${idPiece}`)!;
}

/** The chest drawn on a piece. */
export function findPieceImage(piece: JQuery<HTMLElement>): JQuery<HTMLElement> {
    return $('image', piece);
}

/** The collect button of the side panel, for the piece that was clicked. */
export function findClaimButton(): JQuery<HTMLElement> {
    return $('.lse_side_panel button.purple_button_L.claimable');
}

/** Where the "Collect all" button goes. */
export function findContent(): JQuery<HTMLElement> {
    return $('#lse_content');
}
