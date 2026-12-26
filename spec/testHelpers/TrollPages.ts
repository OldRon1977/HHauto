// The game's answers to "can this troll be fought", which the script fetches
// from the troll's pre-battle page and stores per troll.
import { HHStoredVarPrefixKey } from "../../src/config/StorageKeys";

export const TROLL_ANSWERS_KEY = HHStoredVarPrefixKey + "Temp_sideTrollsOpen";
export const MAIN_WORLD_KEY = HHStoredVarPrefixKey + "Temp_MainWorld";

const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Stores what the pages said earlier. */
export function rememberTrollAnswers(answers: Record<number, boolean>, at = Date.now()): void {
    sessionStorage.setItem(TROLL_ANSWERS_KEY, JSON.stringify(Object.fromEntries(
        Object.entries(answers).map(([trollId, open]) => [trollId, { open, at }]))));
}

export interface TrollPages {
    fetchMock: jest.Mock;
    /** The addresses the script asked for, in order. */
    askedFor(): string[];
    /** Every question from now on gets this page, or no answer at all. */
    answerWith(html: string | Error): void;
    /** Waits until the script has read the answer. */
    settled(): Promise<unknown>;
    /** Ends open questions: the script asks one at a time, across specs too. */
    close(): Promise<void>;
}

/** Without answerWith() a question stays open. */
export function openTrollPages(): TrollPages {
    const openQuestions: ((reason: Error) => void)[] = [];
    const fetchMock = jest.fn((_address: string) => new Promise((_resolve, reject) => { openQuestions.push(reject); }));
    (globalThis as { fetch?: unknown }).fetch = fetchMock;
    return {
        fetchMock,
        askedFor: () => fetchMock.mock.calls.map(([address]) => address),
        answerWith: (html) => {
            fetchMock.mockImplementation(async () => {
                if (html instanceof Error) throw html;
                return { ok: true, text: async () => html };
            });
        },
        settled,
        close: async () => {
            openQuestions.forEach((reject) => reject(new Error("closed")));
            await settled();
            delete (globalThis as { fetch?: unknown }).fetch;
        },
    };
}
