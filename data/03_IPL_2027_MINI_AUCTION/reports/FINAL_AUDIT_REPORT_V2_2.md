# IPL 2027 Verified Dataset V2.2 — Final Audit & Validation Report

## 1. Executive Summary & Preserved Identity Classifications

- **Total Unique Auction Players:** **282** (`A001`–`A282`, 0 duplicate IDs; V2/V2.1 accepted player mappings preserved unchanged).
- **Identity Confidence Tier Breakdown (`PLAYER_IDENTITY_VALIDATION`):**
  - `VERIFIED_ONLY`: **244**
  - `VERIFIED_AND_HIGH`: **2** (`A027`, `A237`)
  - `HIGH_ONLY`: **12** (`A055`, `A072`, `A079`, `A101`, `A148`, `A166`, `A173`, `A195`, `A223`, `A230`, `A240`, `A254` — `is_strict_verified = FALSE`)
  - `NONE`: **24**
- **Strict `VERIFIED` Coverage:** **246 / 282 = `87.23%`** (`244 VERIFIED_ONLY + 2 VERIFIED_AND_HIGH`)
- **Combined `VERIFIED + HIGH` Coverage:** **258 / 282 = `91.49%`** (`244 + 2 + 12`)
- **No New Mappings / No Promotions:** Zero `HIGH_ONLY` players promoted; zero automated mapping additions.
- **Competition & Source Row Counts:**
  - Active Competitions: **34** (**14** Cricsheet JSON/YAML archives + **20** V7 cleaned Indian state T20 leagues)
  - Player-Competition Records: **499** (`478 VERIFIED`, `21 HIGH`)
  - Batting Stat Rows: **465** | Bowling Stat Rows: **375** | Fielding Stat Rows: **354**
  - 382 Review Candidates Reconciled: **382 / 382** | Previously Missing 52 Players Audited: **52 / 52**

---

## 2. Seven-Suite Validation Results (`validate_verified_v2_2.py`)

Internal checks (`--mode internal`: **41 / 41 PASS**) and raw-source checks (`--mode raw`: **5 / 5 PASS**) were executed both separately and together (`--mode all`: **46 / 46 PASS**, `0 FAIL`, `0 UNVERIFIED` in [statistical_validation_report.csv](file:///c:/Users/laksh/IPL-PKL/PKL1/IPL_2027_VERIFIED_DATASET_V2_2/statistical_validation_report.csv)). When `IPL_2027_DATASET.zip` or `SHA256_MANIFEST.json` is unavailable, Suite 6 explicitly emits `UNVERIFIED` rather than `PASS`.

1. **Suite 1 — `STRUCTURAL_VALIDATION` (Internal, `7 / 7 PASS`):** 282 master rows, 282 unique auction IDs, 282 JSON entries, 465 batting rows, 375 bowling rows, 354 fielding rows, 0 duplicate `(auction_id, competition, season)` slots.
2. **Suite 2 — `STATISTICAL_FORMULA_VALIDATION` (Internal, `3 / 3 PASS`):** Strict `strip() != ""` numeric parsing across all **465** batting rows (`31` zero-value rows), all **375** bowling rows (`313` zero-value rows, 5-ball sets for `The Hundred`), and all **354** fielding rows (`81` zero-catch rows).
3. **Suite 3 — `FULL_AGGREGATE_RECONCILIATION` (Internal, `8 / 8 PASS`):** Strict NULL-safe reconciliation across all 9 batting count fields + `bat_highScore`, all 7 bowling count fields + `bowl_overs`/`ballsPerOver`/`oversBasis` + `bowl_best`, all 3 Cricsheet-tracked fielding count fields, match counts (`bat_matches`, `bowl_matches`), all 5 derived rates, `overall_2026_calendar` consistency, competition CSV-vs-JSON parity, and master CSV-vs-JSON parity across all 282 players.
4. **Suite 4 — `PLAYER_IDENTITY_VALIDATION` (Internal, `10 / 10 PASS`):** Enforces exact `244 / 2 / 12 / 24` split, `87.23%` strict coverage, `91.49%` combined coverage, `0` `HIGH_ONLY` mislabeled strict, `382/382` candidate reconciliation, `52/52` audit, and `499` source mappings.
5. **Suite 5 — `COMPETITION_SOURCE_COVERAGE_VALIDATION` (Internal, `5 / 5 PASS`):** Verifies 14 Cricsheet + 20 state-league active sources, `MLC` (`11`), `Vitality Blast` (`17`), and `The Hundred` (`14`).
6. **Suite 6 — `SOURCE_ARCHIVE_INTEGRITY_VALIDATION` (Raw Source, `5 / 5 PASS`):** Verified `IPL_2027_DATASET.zip`, `13 / 13` SHA-256 hashes in `SHA256_MANIFEST.json`, `149 / 149` MLC + Vitality Blast 2026 YAML run margins, `A078` Wiaan Mulder SA20 (`10` matches, `137` runs, `9` wickets), and `A170` Pranav Ragavendra V7_cleaned TNPL bowling (`4.0` overs, `9.75` economy).
7. **Suite 7 — `AGGREGATE_NULL_COMPLETENESS_VALIDATION` (Internal, `8 / 8 PASS`):** Zero violations across all 5 completeness detectors (`unknown_converted_to_zero`, `partial_sum_reported_complete`, `zero_converted_to_null`, `missing_or_zero_denominator_in_rate`, `derived_rate_with_incomplete_inputs`), explicit `A004 Karun Nair` (`bat_hundreds=NULL, bat_ducks=NULL`) and `A115`/`A167` (`innings=0` genuine zero preservation) checks, plus `5 / 5` synthetic negative-control detector self-tests passing (and verified to detect `337` failures when run against V2.1).

---

## 3. Summary of V2.2 Corrections & Remaining Limitations

- **Corrections Applied:**
  - `304` `(player, field)` aggregate corrections across `89` unique players (`278` partial/misleading fields propagated to `NULL`, `24` `innings=0` non-participation fields normalized `NULL -> 0`, `2` `A170` bowling count/overs fixes) plus `6` audited `innings=0` genuine-zero preservations (`A115`, `A167`), and `overall_2026_calendar` parity alignment. See [DISCREPANCY_RESOLUTION_REPORT.md](file:///c:/Users/laksh/IPL-PKL/PKL1/IPL_2027_VERIFIED_DATASET_V2_2/DISCREPANCY_RESOLUTION_REPORT.md) and [aggregate_null_completeness_audit.csv](file:///c:/Users/laksh/IPL-PKL/PKL1/IPL_2027_VERIFIED_DATASET_V2_2/aggregate_null_completeness_audit.csv).
- **Remaining Known Limitations:**
  1. **Uncollected State Leagues:** `Maharashtra Premier League`, `Saurashtra Pro T20`, `Bihar Cricket League`, and `Baroda T20 Challenge` remain absent from raw source tables.
  2. **State-League Leaderboard Gaps:** State-league tables lack ball-by-ball and fielding data, and omit secondary milestones (`hundreds`, `ducks`, `fifties`, `fourW`, `fiveW`, `notOuts`, `maidens`, `highScore`, `best`) for players outside top leaderboards — now strictly preserved as `NULL` in overall aggregates when missing in any active competition.
  3. **Fielding Scope:** `field_catches`, `field_stumpings`, and `field_runOuts` aggregate Cricsheet-tracked competitions only (as flagged by `fielding_completeness = COMPLETE_CRICSHEET` vs `NOT_CAPTURED_BY_STATE_SOURCE`); for the 82 players who also played state leagues, state-league fielding remains uncaptured.
  4. **Wiaan Mulder SA20 11th Fixture & Identity Tiers:** Mulder's SA20 scorecard screenshot lists `11` matches vs `10` Cricsheet JSON match files (`137` runs / `9` wickets exact match); `12 HIGH_ONLY` and `2 VERIFIED_AND_HIGH` partial-tier matches await official DOB linkage for strict-only certification.
