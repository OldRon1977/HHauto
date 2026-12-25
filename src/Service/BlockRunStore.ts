// BlockRunStore.ts -- reload-safe persistence of the active BlockRun.
//
// The BlockRun lives in sessionStorage (TK.activeBlockRun): it survives a page
// reload in the same tab and is deliberately lost on tab close or crash, so a
// fresh start begins cleanly. This is where the continuity of a running block
// lives.
import { getStoredValue, setStoredValue, deleteStoredValue } from "../core/storage/storage";
import { HHStoredVarPrefixKey } from "../config/HHStoredVars";
import { TK } from "../config/StorageKeys";
import { BlockRun } from "../core/scheduler/BlockTypes";

// Key computed at call-time, never at module top level: inside an import
// cycle the prefix may not be initialised yet when this module loads.
function key(): string { return HHStoredVarPrefixKey + TK.activeBlockRun; }

/** Narrow an unknown parsed value to a structurally valid BlockRun. */
function isBlockRun(v: unknown): v is BlockRun {
  if (typeof v !== "object" || v === null) return false;
  const o = v as Record<string, unknown>;
  return typeof o.blockId === "string"
    && typeof o.stepIdx === "number"
    && typeof o.startedAt === "number"
    && typeof o.stepStartedAt === "number"
    && typeof o.dispatched === "boolean"
    && typeof o.data === "object" && o.data !== null;
}

/** Persist the active BlockRun (write-through to sessionStorage). */
export function saveBlockRun(run: BlockRun): void {
  setStoredValue(key(), JSON.stringify(run));
}

/**
 * Restore the active BlockRun after a (planned or unplanned) reload. Returns
 * null when nothing is stored or the stored value is corrupt -- the caller
 * then starts fresh rather than resuming an invalid run.
 */
export function loadBlockRun(): BlockRun | null {
  const raw = getStoredValue(key());
  if (raw === undefined || raw === null || raw === "") return null;
  let parsed: unknown;
  try {
    parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
  } catch {
    return null;
  }
  return isBlockRun(parsed) ? parsed : null;
}

/** Drop the active BlockRun (run finished, aborted, or master-off). */
export function clearBlockRun(): void {
  deleteStoredValue(key());
}
