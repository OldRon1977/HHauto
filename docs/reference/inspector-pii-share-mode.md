# Inspector share mode

What an anonymised dump of `bonus-scripts/HHAuto_debug_inspector.user.js`
contains, what is missing on purpose, and how to tell that a dump went through
the pipeline. For whoever triages an issue with a dump attached.

The inspector is kept, not developed (see its file header). Share mode is what
`scripts/catalogue/` cannot replace: a player can produce the dump without any
tooling.

## When it runs

- The button `DUMP FOR SHARING` forces share mode for that one dump.
- `PII_MODE = "share"` at the top of the script sends `DUMP THIS PAGE` and
  `AUTO TOUR` through the pipeline as well. The default is `"off"`.

Without share mode the dump is complete: hero name, `chat_token`, all HHAuto
settings, names of opponents. It must not be attached to an issue.

## What it does not remove

**Names of other players survive outside `teams.opponents_list` and the
champion participants.** Read these places before a dump is published or
turned into test data:

| Place | What stays |
|---|---|
| other keys of `teams`, e.g. `leaguesPlayersData`, `season_opponents`, `penta_opponents` | the opponents as the game delivers them, names included; only the five id fields are hashed |
| `ajax_observed[*].response.json` | the whole response, names included; only the five id fields are hashed |
| `ajax_observed[*].response.text` | the raw text of a response that is not JSON, or the first 100 KB of a longer one, ids included |
| `ajax_observed[*].url` | the address with its parameters |

The five id fields are `id_girl`, `id_girl_ref`, `id_member`, `id_fighter` and
`id_team`. An id under any other name stays as it is.

The hero's own name is replaced everywhere, but only if a page of the dump
carries `hero_infos.infos.name`; otherwise the script does not know what to
look for.

## Pipeline

`applyShareModePipeline()` runs these steps on every page. The step numbers are
the ones in the script's comments.

| Order | Step | Effect |
|---|---|---|
| 1 | 3, ids and pseudonyms | hashes ids, replaces names, shuffles girls and champion participants |
| 2 | 5, rounding | timestamps to the hour, `mega_event_time_remaining` down to the minute, `timestamp_ms` and `duration_ms` to null |
| 3 | 0, top-level whitelist | drops everything that is not listed below |
| 4 | 2, settings whitelist | keeps the keys in `SHARE_SETTINGS_WHITELIST` |
| 5 | 1, plain text | searches all strings for the hero's name, tokens and personal image paths |

Afterwards `meta.pii` is written. Steps 3 and 5 come first because they need
fields that the whitelist drops.

The salt is drawn per dump with `crypto.getRandomValues` and not stored. Two
dumps of the same player therefore share neither hashes nor the order of the
girls.

## Kept

| Field | Notes |
|---|---|
| `tour_meta` | |
| `meta` | timestamp rounded to the hour |
| `game_context.body_page` | only this key |
| `hero_infos.infos` | only `level`, `class`, `caracs` and `questing.id_world` |
| `girls_full` | all girls with all their fields; name and ids replaced |
| `battle` | only `daily_goals_list`, `contests_timer`, `event_data`, `current_event`, `mega_event_active`, `mega_event_time_remaining`, `labyrinth_data`, `penta_drill_data`, `synergies`, `love_raids`, `championData`, `league_rewards`, `current_tier_number` |
| `teams.opponents_list[*]` | only `level`, `power`, `place`, `country`, `can_fight`, `current_season_mojo`, `boosters`, `nickname`, `id_member`, `id_fighter`, `player`; `player` is cut down the same way and loses `club` |
| other keys of `teams` | unchanged except for the id fields, see above |
| `ajax_observed` | of the request only `action` and `class_`, no body; the response as described above |
| `local_storage` | only the 92 whitelisted `HHAuto_Setting_*` and `HHAuto_Temp_*` keys |

## Dropped

- Whole blocks, among them `hero`, `hh_namespace`, `shared_namespace`,
  `dom_data_attributes`, `globals_overview`, `girl_sources`,
  `market_equipment` and `live_blessings_api`.
- In `hero_infos`: the club, the name, the experience, the quest step and
  everything else that is not under "Kept".
- `avatar` of the champion participants.
- Every property whose name matches `/(token|secret|csrf|cookie)/i`.
- In any string: the hero's name and tokens in JWT form become `[redacted]`,
  image paths with a 32-digit hash become `/[redacted]`.

## Pseudonyms

| Source | Pseudonym |
|---|---|
| girl in `girls_full` | `Girl0001`, `Girl0002`, ... |
| girl in `battle.event_data` or `battle.current_event` | `EventGirl0001`, ... |
| opponent with a member id | `Opponent_<hash>` |
| opponent without one (a bot) | `Opponent_anon0001`, ... |
| champion participant | `Participant_<hash>` or `Participant_anon0001`, ... |

Numbers are given after the shuffle, so they say nothing about the order in
the game. Opponents and participants share one counter for `anon`.

The hash is FNV-1a, 64 bit, over `salt + ":" + value`, cut to 12 hex digits.
It is not a cryptographic hash; the protection is that nobody knows the salt.
The same id has the same hash everywhere within one dump.

## Audit block `meta.pii`

`meta.pii.mode === "share"` says that the dump went through the pipeline. It
does not say that nothing personal is left, and neither does
`warning_for_user`.

| Field | Content |
|---|---|
| `mode` | `"share"` |
| `pipeline_version` | `2` |
| `inspector_version` | the script's `VERSION` |
| `pages_processed` | number of pages |
| `layers_applied` | the names of the five steps, not in the order they ran |
| `layer_counts` | `top_level_keys_dropped`, `plain_text_replacements`, `token_keys_dropped`, `storage_keys_kept`, `storage_keys_dropped`, `ids_hashed`, `girls_pseudonymised`, `timestamps_rounded` |
| `warning_for_user` | the fixed sentence "Dump went through anonymisation. Suitable for public bug reports." |
| `salt_present` | `true`; the salt itself is not in the dump |

There is no script that verifies a dump.
