# IPL 2027 Auction Dataset — Validation Report

Generated: 10 December 2026

## Scope and completion

- Official 2027 auction player coverage: **282/282 (100.00%)**.
- Verified statistical coverage: **230/282 (81.56%)**, defined as a unique auction player with at least one confidently accepted source record divided by all 282 official auction players.
- Field status from captured sources: COMPLETE 205, PARTIAL 25, NO_2026_DATA 52. These labels do not claim worldwide competition completeness.
- Accepted competition labels: **30**.
- Captured player-competition source records: **5729**; accepted mappings: **408**; unresolved candidate matches: **382**.
- The dataset also includes records from 34 supplied 2026 Hundred matches, with accepted mappings for seven auction players. The dataset is not worldwide-complete. No fabricated statistics were added.

## Validation results

All automated structural, traceability, arithmetic, null-handling, parse, and offline V7 pagination fixture checks passed. See `REBUILD_CHECKS.md` for each result. The supplied independent IPL subset cross-check passed 42/42 rows and derived-rate validation found 0 mismatches. A separate auction-list vs accepted Cricsheet IPL match-count audit has one discrepancy: Allah Mohammad Ghazanfar is listed with 11 matches in the supplied 2026 exports, while no IPL 2026 Cricsheet row was accepted for him; this remains unresolved.

## Collection limitations

The supplied and newly downloaded Cricsheet ZIPs pass CRC integrity checks. The local source collection covers men's T20/T20I, franchise T20 leagues, The Hundred, and state T20 leaderboards. Accepted league history covers 30 competition labels. V7 live collection ran through installed Edge and saved source status and pagination audit; 451/472 tables have verified terminal pagination, with 21 80-row CricketWorld pages explicitly unverified. Four configured state leagues had no source URL and two source candidates returned no tables. The five requested archives downloaded and were date-scanned; MLC and T20 Blast have no 2026 matches in their files. Test/ODI and Indian multi-day/one-day domestic datasets are not complete in the supplied workspace.

All mapping rows have an official source URL or download index URL. State retrieval timestamps are included where raw V6 files recorded them; retrieval timestamps for the five newly downloaded Cricsheet archives are included in the mapping and download manifest. Original retrieval dates for pre-existing Cricsheet archives were not preserved and remain blank. The per-player manual fill template and unresolved review report remain available. In single-competition Hundred bowling rows, overs use five-ball sets. Consolidated bowling totals across five-ball and six-ball competitions use six-ball-equivalent overs and economies, labeled `six-ball equivalent across formats`.

## Schema notes

The existing app JSON structure and top-level fields were preserved with additive `batting.ducks`, `bowling.balls`, and bowling-unit fields. Master CSV gained official profile columns (first/surname, state association, DOB, age, batting hand, bowling style, caps and auction set/list order). Source mapping gained `auction_official_name`, `season`, `source_url`, `retrieval_date_utc`, `verification_status`, and `source_record_id`.
