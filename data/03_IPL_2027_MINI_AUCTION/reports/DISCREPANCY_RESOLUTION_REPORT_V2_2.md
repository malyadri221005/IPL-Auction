# IPL 2027 V2.2 — Discrepancy Resolution Report

All findings below were derived from a read-only copy of `IPL_2027_VERIFIED_DATASET_V2_1` and cross-checked against raw Cricsheet archives (`IPL_2027_DATASET.zip`) and V7 cleaned state-league tables (`state_league_stats_v7_cleaned/bowling_player_stats_deduplicated.csv`). V2.1, original datasets, player mappings, and production files remain untouched.

---

## 1. Root Cause: Partial Sums via `sum_opt()` / `sum_if_any()`

In V2 and V2.1, `aggregate_overall()` (and `validate_verified_v2_1.py`'s `sum_opt()`) ignored `None` values and summed only the non-`None` competitions:

```python
def sum_opt(vals):
    clean = [v for v in vals if v is not None]
    return sum(clean) if clean else None
```

When a player participated in both a complete Cricsheet competition (e.g. Syed Mushtaq Ali Trophy or IPL 2026, where every field is `>= 0`) and a state-league leaderboard where a field was unavailable (`NULL`), `sum_opt()` converted the unknown state-league contribution into `0` and reported a partial sum (often `0`) as if it were complete.

### Case Study: `A004 Karun Nair`
- **Syed Mushtaq Ali Trophy (`2026/27`, Cricsheet):** `hundreds = 0`, `ducks = 0` (`6` innings, `194` runs)
- **IPL 2026 (`2026`, Cricsheet):** `hundreds = 0`, `ducks = 0` (`2` innings, `18` runs)
- **Maharaja Trophy KSCA T20 2026 (`2026`, State League):** `hundreds = NULL`, `ducks = NULL` (`10` innings, `337` runs, `HS = 65`)
- **V2.1 Overall (`sum_opt`):** `bat_hundreds = 0`, `bat_ducks = 0` (silently ignored Maharaja Trophy `NULL`s)
- **V2.2 Corrected Overall (`null_safe_sum`):** `bat_hundreds = NULL`, `bat_ducks = NULL` (no independent source evidence for Maharaja Trophy `hundreds`/`ducks`; even with `HS = 65`, `hundreds` is not inferred without explicit source confirmation)

---

## 2. How Non-Participation, Unavailable Source Fields, and Genuine Zeros Are Distinguished

V2.2 enforces an explicit 3-way classification across all 499 competition records and 282 players:

1. **Non-Participation in a Discipline (`0` established by reliable participation evidence):**
   - **Cricsheet (`source_type == "cricsheet"`):** Complete ball-by-ball scorecards establish when a player played (`matches >= 1`) without batting (`batting.innings = NULL`) or without bowling (`bowling.innings = NULL`). Such competitions are excluded from active batting/bowling aggregation and never force `NULL` on other competitions where the player did bat or bowl.
   - **State-League `innings == 0` (`A066`, `A115`, `A121`, `A167`, `A170`, `A177`, `A208`, `A209`, `A255`, `A257`):** State-league `Most Runs` tables explicitly report `matches >= 1, innings = 0, runs = 0`. Zero batting innings mathematically guarantees `0` for `fifties`, `hundreds`, and `ducks` (in addition to V2.1's `notOuts = 0, dismissals = 0, balls = 0, fours = 0, sixes = 0`). Consequently:
     - `A115 M Nidheesh` (SMAT `3` inns: `0/0/0` + Kerala Cricket League `0` inns) and `A167 KM Asif` (SMAT `1` inn: `0/0/0` + Kerala Cricket League `0` inns) retain genuine overall `bat_fifties = 0`, `bat_hundreds = 0`, `bat_ducks = 0`.
     - The 8 bowlers whose only batting entry has `innings = 0` (`A066`, `A121`, `A170`, `A177`, `A208`, `A209`, `A255`, `A257`) are normalized from `NULL -> 0` for `bat_fifties`, `bat_hundreds`, and `bat_ducks` (`24` player-field pairs), matching their existing `bat_innings = 0, bat_runs = 0, bat_fours = 0, bat_sixes = 0`.
2. **Unavailable Source Field (`NULL` in an active competition -> propagates `NULL`):**
   - Whenever a player actively batted (`innings > 0` or `runs` reported) or actively bowled (`wickets`, `balls`, `runsConceded`, or `innings` reported) and any competition omits a count/summary field (`NULL`), the overall field is set to `NULL` (`278` player-field pairs across `overall_2026_season`).
3. **Genuine Zero (`0` across all active competitions -> preserves `0`):**
   - When every active competition supplies an integer (including `0`) or establishes `0` via `innings == 0` non-participation, the exact sum `0` is preserved.

---

## 3. Summary of V2.2 Aggregate Corrections (`aggregate_null_completeness_audit.csv`)

Across `89` unique affected players, `304` `(auction_id, field)` pairs changed in `overall_2026_season` (documented across `631` competition-level rows in [aggregate_null_completeness_audit.csv](file:///c:/Users/laksh/IPL-PKL/PKL1/IPL_2027_VERIFIED_DATASET_V2_2/aggregate_null_completeness_audit.csv)):

| Field | `-> NULL` (Incomplete Source) | `NULL -> 0` (`innings=0` Non-Participation) | Source Fix | Preserved `0 -> 0` (`A115`/`A167`) | Key Root Cause |
|---|---:|---:|---:|---:|---|
| `bat_ducks` | 72 | 8 | 0 | 2 | State-league leaderboards omit ducks |
| `bat_hundreds` | 61 | 8 | 0 | 2 | State-league `Most Centuries` omits players with 0 hundreds or partial tables |
| `bat_fifties` | 33 | 8 | 0 | 2 | State-league `Most Fifties` omits players without top-50 counts |
| `bat_highScore` | 3 | 0 | 0 | 0 | `A009`, `A033`, `A093` lacked `highScore` in RPL / TG20 |
| `bowl_fourW` | 45 | 0 | 0 | 0 | State leagues omit `4W` haul tables or unlisted 0-haul bowlers |
| `bowl_fiveW` | 44 | 0 | 0 | 0 | State leagues omit `5W` haul tables or unlisted 0-haul bowlers |
| `bowl_maidens` | 6 | 0 | 0 | 0 | `A037`, `A059`, `A061`, `A102`, `A108`, `A113` (and other active state-league rows) lacked maidens |
| `bowl_best` | 5 | 0 | 0 | 0 | `A037`, `A061`, `A102`, `A108`, `A113` lacked `best_bowling` in TNPL / Jharkhand / SEP / UPL |
| `bowl_innings` | 3 | 0 | 0 | 0 | `A037` (TNPL), `A102` (Sher-E-Punjab), `A108` (Uttarakhand PL) had `innings=NULL` with active bowling |
| `bowl_balls` | 2 | 0 | 1 | 0 | `A061` & `A113` -> `NULL` (Jharkhand T20 missing); `A170` `0 -> 24` |
| `bowl_overs` | 2 | 0 | 1 | 0 | `A061` & `A113` -> `NULL` (Jharkhand T20 missing); `A170` `0.0 -> 4.0` |
| `bowl_runsConceded` | 2 | 0 | 0 | 0 | `A061` & `A113` -> `NULL` (Jharkhand T20 missing `runs_conceded`) |
| **Total** | **278** | **24** | **2** | **6** | **304 changed + 6 audited genuine-zero pairs** |

### Calendar Scope (`overall_2026_calendar`) Synchronization
V2.1's `apply_v2_1_corrections.py` skipped `overall_2026_calendar` for `A061`/`A113` bowling rates and the 8 `innings=0` `bat_notOuts`/`bat_balls` normalizations. V2.2 recomputes `overall_2026_calendar` consistently alongside `overall_2026_season` (verified zero Dec 2025 Cricsheet matches for all state-league players).

---

## 4. Demonstrated Source-Extraction Fix: `A170 Pranav Ragavendra` (TNPL 2026)

- **V2.1 Defect:** `verified_bowling_stats.csv` and `verified_player_registry.json` recorded `overs = "0.0"`, `balls = 0`, `runs_conceded = 39`, `wickets = 1`, `economy = NULL`, `strike_rate = 0.0` (an impossible rate computed from a zero-ball denominator because `build_verified_v2.py` read `overs = "0.0"` from `10_bowling_best_bowling_average.csv`).
- **Raw Source Proof (`IPL_2027_DATASET.zip`):** In `rebuild_workspace/state_league_stats_v7_cleaned/bowling_player_stats_deduplicated.csv`, `15_bowling_most_runs_conceded.csv` records `overs = "4.0"`, `runs_conceded = "39.0"`, `wickets = "1"`, and `13_bowling_best_economy.csv` records `economy = "9.75"` (`39 / 4.0 = 9.75`).
- **V2.2 Correction:** Updated `A170` TNPL 2026 bowling in [verified_bowling_stats.csv](file:///c:/Users/laksh/IPL-PKL/PKL1/IPL_2027_VERIFIED_DATASET_V2_2/verified_bowling_stats.csv), [verified_player_registry.json](file:///c:/Users/laksh/IPL-PKL/PKL1/IPL_2027_VERIFIED_DATASET_V2_2/verified_player_registry.json), and [verified_player_master.csv](file:///c:/Users/laksh/IPL-PKL/PKL1/IPL_2027_VERIFIED_DATASET_V2_2/verified_player_master.csv) to `overs = "4.0"`, `balls = 24`, `economy = 9.75`, `strikeRate = 24.0` (flagged `overs_restored_from_most_runs_conceded_table`).

---

## 5. Validator Hardening (`validate_verified_v2_2.py`)

1. **Eliminated Truthiness-Based Parsing:** Replaced all `int(r[col]) if r[col] else None` / `float(...)` patterns with `parse_int` / `parse_float` using `str(val).strip() != ""` across all 465 batting rows (`31` zero-value rows), 375 bowling rows (`313` zero-value rows), 354 fielding rows (`81` zero-catch rows), and 282 master rows.
2. **Strengthened Aggregate Reconciliation:** Checks every count field, rate field, `bat_highScore`, `bowl_best`, `bat_matches`, `bowl_matches`, `bowl_overs` / `balls_per_over` (including The Hundred's 5-ball sets and mixed 5+6 normalization), `overall_2026_calendar` consistency, and 100% CSV-vs-JSON parity across competition tables and `verified_player_master.csv`.
3. **Added Suite 7 (`AGGREGATE_NULL_COMPLETENESS_VALIDATION`):** Actively detects unknown-to-zero, partial-sum-as-complete, zero-to-NULL, missing/zero-denominator rates, and incomplete-input derived rates on both live V2.2 data and synthetic negative controls (also verified to flag `337` failures when executed against V2.1).
4. **Separated Internal vs Raw-Source Checks:** Supports `--mode internal`, `--mode raw`, and `--mode all`, marking raw-source checks `UNVERIFIED` (never `PASS`) when `IPL_2027_DATASET.zip` or `SHA256_MANIFEST.json` is unavailable.
