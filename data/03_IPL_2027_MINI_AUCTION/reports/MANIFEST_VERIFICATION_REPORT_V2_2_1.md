# IPL 2027 V2.2.1 — SHA-256 Manifest Verification Report

## 1. Purpose & Isolation Guarantees

- **Isolated Validator Update:** [validate_verified_v2_2.py](file:///c:/Users/laksh/IPL-PKL/PKL1/IPL_2027_VERIFIED_DATASET_V2_2_1/scripts/validate_verified_v2_2.py) inside `IPL_2027_VERIFIED_DATASET_V2_2_1/`.
- **Preserved Unchanged:** `IPL_2027_VERIFIED_DATASET_V2_2/`, `IPL_2027_VERIFIED_DATASET_V2_1/`, `IPL_2027_VERIFIED_DATASET_V2/`, `IPL_2027_DATASET.zip`, `SHA256_MANIFEST.json`, all player statistics, and all player identity classifications (`282` players, `244 VERIFIED_ONLY`, `2 VERIFIED_AND_HIGH`, `12 HIGH_ONLY`, `24 NONE`).

---

## 2. Root Cause Fixed in V2.2.1

In V2.2 `validate_verified_v2_2.py`, Suite 6 checked `p_chk = root / k` and silently incremented `sha_checked` only when `p_chk.is_file()` was true:
1. It checked `root / "IPL_2027_DATASET.zip"` instead of directly hashing the supplied `--zip` path.
2. It did not resolve `manifest["files"]` against the supplied `--zip` (neither exact path nor documented path mapping `data/ipl-2027/<name> -> deliverables/<name>`).
3. It did not emit per-file statuses (`VERIFIED`, `MISSING`, `HASH_MISMATCH`, `AMBIGUOUS`), so missing files were silently omitted from `sha_checked` rather than explicitly flagged.

---

## 3. V2.2.1 Verification Rules Implemented

1. **Direct `--zip` Hash Check:** Computes `sha256_file(zip_path)` directly on the supplied `--zip` and compares against `manifest["IPL_2027_DATASET.zip"]`.
2. **Three-Stage Resolution for the 12 `manifest["files"]` Entries:**
   - **Stage 1 (Extracted Project Root):** Checks `root / rel_path` when available and verifies SHA-256.
   - **Stage 2 (Exact Archive Path):** Checks exact `rel_path` inside `--zip` and verifies SHA-256.
   - **Stage 3 (Documented Path Mapping):** Maps `data/ipl-2027/<basename>` -> `deliverables/<basename>` inside `--zip` and marks `VERIFIED` **only** when both basename and expected SHA-256 match (never on filename alone).
3. **Explicit Per-File Statuses:** Every one of the **13** manifest entries is reported as one of `VERIFIED`, `MISSING`, `HASH_MISMATCH`, or `AMBIGUOUS`.
4. **Strict `13`-Entry Expectation:** Never reduces the expected count from `13`; if any entry is `MISSING`, the manifest suite reports `PARTIAL` (never `PASS`), and if any entry is `HASH_MISMATCH` or `AMBIGUOUS`, it reports `FAIL`.

---

## 4. Verification Results Across Environments

### Mode A: Full Extracted Project Root (`--mode all`)
- **Result:** **59 / 59 PASS** (`0 PARTIAL`, `0 FAIL`, `0 UNVERIFIED`) — [statistical_validation_report.csv](file:///c:/Users/laksh/IPL-PKL/PKL1/IPL_2027_VERIFIED_DATASET_V2_2_1/statistical_validation_report.csv)
- **Manifest Verification (`13 / 13 VERIFIED`):**
  - `IPL_2027_DATASET.zip`: `VERIFIED` via `supplied_zip_direct` (`9a484208...21`).
  - All `12 / 12` `manifest["files"]` entries: `VERIFIED` via `extracted_project_root` (`0` mismatches, `0` missing, `0` ambiguous) — [manifest_verification_report.csv](file:///c:/Users/laksh/IPL-PKL/PKL1/IPL_2027_VERIFIED_DATASET_V2_2_1/manifest_verification_report.csv).
- **All Other Checks:** `41 / 41` internal checks `PASS`, `149 / 149` MLC/Vitality Blast YAML checks `PASS`, `A078` Wiaan Mulder SA20 check `PASS`, `A170` Pranav Ragavendra TNPL check `PASS`.

### Mode B: ZIP-Only Mode (`--mode raw --zip-only-manifest`)
- **Result:** `SOURCE_ARCHIVE_INTEGRITY_VALIDATION`: **14 PASS, 4 PARTIAL, 0 FAIL, 0 UNVERIFIED** (exit code `1`, explicitly non-`PASS`) — [statistical_validation_zip_only_report.csv](file:///c:/Users/laksh/IPL-PKL/PKL1/IPL_2027_VERIFIED_DATASET_V2_2_1/statistical_validation_zip_only_report.csv)
- **Manifest Verification (`10 / 13 VERIFIED`, `3 MISSING` -> `PARTIAL`):** See [manifest_verification_zip_only_report.csv](file:///c:/Users/laksh/IPL-PKL/PKL1/IPL_2027_VERIFIED_DATASET_V2_2_1/manifest_verification_zip_only_report.csv).

| # | Manifest Entry | Expected SHA-256 (Prefix) | Full-Root Status | ZIP-Only Status | ZIP-Only Resolution |
|---:|---|---|---|---|---|
| 1 | `IPL_2027_DATASET.zip` | `9a484208e649...` | `VERIFIED` | `VERIFIED` | `supplied_zip_direct` |
| 2 | `data/ipl-2027/DATA_COLLECTION_SUMMARY.md` | `090dabde3a48...` | `VERIFIED` | `VERIFIED` | `zip://deliverables/DATA_COLLECTION_SUMMARY.md` |
| 3 | `data/ipl-2027/ipl_2027_batting_2026.csv` | `cd87353e0fbc...` | `VERIFIED` | `VERIFIED` | `zip://deliverables/ipl_2027_batting_2026.csv` |
| 4 | `data/ipl-2027/ipl_2027_bowling_2026.csv` | `f6fa04197250...` | `VERIFIED` | `VERIFIED` | `zip://deliverables/ipl_2027_bowling_2026.csv` |
| 5 | `data/ipl-2027/ipl_2027_fielding_2026.csv` | `13896d271936...` | `VERIFIED` | `VERIFIED` | `zip://deliverables/ipl_2027_fielding_2026.csv` |
| 6 | `data/ipl-2027/ipl_2027_league_history.csv` | `c3c509716721...` | `VERIFIED` | `VERIFIED` | `zip://deliverables/ipl_2027_league_history.csv` |
| 7 | `data/ipl-2027/ipl_2027_player_master_dataset.csv` | `0079b010fd3a...` | `VERIFIED` | `VERIFIED` | `zip://deliverables/ipl_2027_player_master_dataset.csv` |
| 8 | `data/ipl-2027/ipl_2027_player_source_mapping.csv` | `f34f68720fdb...` | `VERIFIED` | `VERIFIED` | `zip://deliverables/ipl_2027_player_source_mapping.csv` |
| 9 | `data/ipl-2027/stats_2026_for_app.json` | `b8869b2171a2...` | `VERIFIED` | `VERIFIED` | `zip://deliverables/stats_2026_for_app.json` |
| 10 | `data/ipl-2027/VALIDATION_REPORT.md` | `955565e07741...` | `VERIFIED` | `VERIFIED` | `zip://deliverables/VALIDATION_REPORT.md` |
| 11 | `data/ipl-2027/tournament_dates_2026.json` | `a68e89becde5...` | `VERIFIED` | **`MISSING`** | Not archived in `IPL_2027_DATASET.zip` (exists only in extracted project root) |
| 12 | `src/shared/ipl-2027-stats-registry.json` | `e47f48054dbd...` | `VERIFIED` | **`MISSING`** | Not archived in `IPL_2027_DATASET.zip` (exists only in extracted project root) |
| 13 | `src/shared/ipl-2027-mini-players.json` | `050dcba0508b...` | `VERIFIED` | **`MISSING`** | Not archived in `IPL_2027_DATASET.zip` (exists only in extracted project root) |

> **Note:** In addition to `deliverables/`, `IPL_2027_DATASET.zip` contains older snapshot folders (`deliverables_backup_*`, `rebuild_workspace/`, `workspace_audit/`) whose identically named files carry different historical SHA-256 hashes. Requiring both the documented `data/ipl-2027/ -> deliverables/` mapping and an exact SHA-256 match prevents false-positive or ambiguous resolution.
