# Storage keys reference

How the script stores its values, and what the code does not say about single
keys. There is no list of all keys here: `spec/app/stateRegistry.spec.ts` holds
a table of every entry (storage, default, validation, menu binding), and
`docs/map.md` lists the values of each feature. `npm run check:docs` fails when
this file names a key that `src/` does not know.

## Files

- `src/core/state/stateRegistry.ts` -- the registry object `stateRegistry` and the prefix `STATE_KEY_PREFIX`
- `src/core/state/defineState.ts` -- declares a value: registers it and returns a typed handle (`read`, `readText` for the stored text without the default, `write`, `clear`)
- `src/app/stateSetup.ts` -- loads the files in `core/` and `mechanics/` that declare values, configures the storage layer, and declares five keys no other file owns
- `src/features/<name>/state.ts` -- declares the values of one feature
- `src/core/storage/storage.ts` -- reads, writes and deletes one value; every handle and every access by key goes through it
- `src/core/storage/storageSize.ts` -- how full the two web storages are
- `src/core/timers/timers.ts` -- the cooldown timers; declares `Temp_Timers` itself and is the only one that reads and writes it
- `src/core/state/storedValues.ts` -- all values at once: export, the player's own defaults, deletion
- `src/ui/settingsFile.ts` -- saves and loads the settings file
- `src/ui/collectChoicePopup.ts` -- the popup for the collect lists

Where a key is declared, read or written, a `grep` for its text answers.

## The prefix

Every key in the browser starts with `STATE_KEY_PREFIX` (`HHAuto_`):
`Setting_master` is stored as `HHAuto_Setting_master`. A declaration names the
key without the prefix, a handle carries it in `key`.

## The storage type

| Value | Meaning |
|---|---|
| `"localStorage"` | persistent, survives a browser restart |
| `"sessionStorage"` | the current tab only |
| `"Storage()"` | chosen at runtime by `Setting_settPerTab`: when it is on -> sessionStorage, otherwise localStorage |

## HHType

| HHType | Meaning |
|---|---|
| `Setting` | a choice of the player: exported, survives "delete temp vars" |
| `Temp` | runtime state |

The `kind` of the declaration decides, not the prefix of the key:
`Temp_menuOrder` and `Temp_pipelineOrder` carry `HHType: "Setting"` despite
their names, because they are choices of the player. `exportSettings` filters by
`HHType`.

## The core functions (`core/storage/storage.ts`)

- `getStoredValue(key)` -- read a value. Returns `undefined` when the key is not registered.
- `setStoredValue(key, value)` -- write a value. On a storage-full error: one cleanup retry. Unregistered keys are discarded without an error.
- `deleteStoredValue(key)` -- delete a value.
- `getStoredJSON<T>(key, default, reviver?)` -- parse JSON with a fallback to the default on a parse **error**. Careful: the type parameter is erased at runtime. `JSON.parse` also succeeds on `"null"`, `"5"` or `"{}"`, so a `<string[]>` read returns exactly those values instead of the default. The default only applies when the key is missing or the JSON is broken.
- `getStoredArray<T>(key)` -- read array-typed settings. Checks `Array.isArray()` and returns `[]` otherwise.
- `getStorage()` -- the current default storage, depending on `Setting_settPerTab`.
- `getStorageItem(type)` -- the resolver for `"localStorage"` / `"sessionStorage"` / `"Storage()"`.
- `configureStorage({ spendingSwitchKey, dropWhenFullKeys })` -- called once in `app/stateSetup.ts`: the switch that allows spending (`Setting_spendKobans0`), and the values deleted when a write is refused (`Temp_LeagueOpponentList`).

A value declared with `isSpending` reads as `"false"` while
`Setting_spendKobans0` is off, whatever is stored.

## Registration is mandatory

A value has to be declared with `defineState`, and the file that declares it has
to be loaded. A missing registration is silently ignored at runtime -- reading
returns `undefined`, writing is dropped. The `state.ts` of a feature is loaded
through its manifest; a file in `core/` or `mechanics/` that declares a value
goes into the imports of `app/stateSetup.ts`.

A new, changed or removed value changes one line in the table of
`spec/app/stateRegistry.spec.ts`, and nothing else may.

## Array and list fields

For the `;`-separated text lists the syntax is defined **once** and read by the
input field and the runtime together: `BUY_LIST_PATTERN` in
`features/market/buyList.ts` does that for the booster shopping list. With two
copies the field refuses values the parser knows (#1844).

`input[pattern]` is coloured red generically in `ui/menu/fieldChecks.ts`, but
saving does **not** check validity. Whoever wants a red field to actually
prevent something has to do that in the module itself -- the booster shopping
list is the only field that does, because kobans are spent there.

## The value `"null"` (#1846)

`exportAllValues` and `exportSettings` hand out a key that was never written as
`null`, so that a debug log can tell "never set" from "not exported". Written
straight into web storage, such a null turns into the string `"null"`, and
`setDefaults` does not repair that where a setting has no `isValid`.

The importer (`loadSettings`) and `deleteTempValues` therefore skip null values,
and lists are read with a type that checks the shape (`defineState`) or through
`getStoredArray`, not with `getStoredJSON<T[]>(key, [])`.

## Migration

`src/app/settingsMigration.ts` turns old texts of today's settings into the
current ones on every page load, before `setDefaults` would reset them. It also
declares the retired settings `Setting_maxBooster` and `Setting_autoLabyHard`,
without a default, so that their stored text can be read and deleted.

`src/app/scriptUpdate.ts` deletes the Temp values once when another script
version ran last.

`migrateKeyPrefix()` in `src/core/storage/keyPrefix.ts` moves every registered
key from the prefix `HHAuto_` to another one. It returns at once while
`STATE_KEY_PREFIX` is `HHAuto_`. It does not handle renamed keys.

## Single keys

| Key | What to know |
|---|---|
| `Temp_Debug` | No code writes it; it is set by hand in the console, into **sessionStorage**. A value in localStorage is not read. |
| `Temp_Logging` | A name in the export only. The log lives in the ring below; the key itself is read once at the start and deleted. |
| `Temp_heroMaxLevel` | `<hero id>:<level>`, the highest level seen for that hero. `HeroHelper.getLevel` never falls below it, because the game delivers a stale `Hero.infos.level` on some page loads. A value for another hero id is not used, since the key is shared by every account in the browser. |
| `Temp_freshStart`, `Temp_teamInfoCollapsed`, `Temp_raidGirls`, `Temp_TrollInvalid` | No code reads or writes them by name. They are registered so that the export, the defaults and "delete temp vars" cover them. |

Before a key is removed as dead: commented-out code does not count as access,
the declarations hold callbacks with real writes, and the menu, the export, the
defaults and the deletions walk the whole registry, so they touch every entry.

## The log ring buffer

The debug log is a ring of text blocks. Its keys are **deliberately not**
registered: they are not state of the script but the logger's own storage, and
the registry path (`setStoredValue`) clears exactly this log on a quota error --
a loop `core/log/logStore.ts` avoids by writing to `sessionStorage` directly.

| Key | Storage | Content |
|---|---|---|
| `Temp_LogIdx` | `sessionStorage` | `{cur, used[]}` -- the current block and the age order |
| `Temp_Log<n>`, n from 0 to 63 | `sessionStorage` | up to 128 KB of log text each, `<ms base36>\t<caller>\t<text>` per line |

The ring occupies 8 MB nominally and shrinks by itself: when the browser
refuses a write, the oldest block drops out and the write is retried. The debug
export rebuilds the form of one object from it (`{"<date>.<ms>:<caller>": text}`),
which log readers expect.

`clearLog()` (from the quota emergency path `cleanLogsInStorage`) empties the whole ring.
