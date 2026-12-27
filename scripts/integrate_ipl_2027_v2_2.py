#!/usr/bin/env python3
"""
Deterministic generator for src/shared/ipl-2027-stats-registry-v2-2.json
directly from IPL_2027_VERIFIED_DATASET_V2_2/ without modifying V2.2 or V1 files.
"""

from __future__ import annotations

import csv
import json
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
V2_2_DIR = ROOT / "IPL_2027_VERIFIED_DATASET_V2_2"
MINI_PLAYERS_PATH = ROOT / "src" / "shared" / "ipl-2027-mini-players.json"
OUT_PATH = ROOT / "src" / "shared" / "ipl-2027-stats-registry-v2-2.json"

COMPETITION_TYPE_MAP: dict[str, str] = {
    "T20 Internationals": "T20 International",
    "IPL 2026": "Franchise T20",
    "Big Bash League": "Franchise T20",
    "SA20": "Franchise T20",
    "Pakistan Super League": "Franchise T20",
    "Caribbean Premier League": "Franchise T20",
    "Major League Cricket": "Franchise T20",
    "Bangladesh Premier League": "Franchise T20",
    "Lanka Premier League": "Franchise T20",
    "ILT20 (2025/26)": "Franchise T20",
    "ILT20 (2026/27)": "Franchise T20",
    "The Hundred": "100-Ball Franchise",
    "Vitality Blast": "Domestic T20",
    "Super Smash": "Domestic T20",
    "Syed Mushtaq Ali Trophy": "Domestic T20",
}


def has_batting_data(d: dict[str, Any] | None) -> bool:
    if not d:
        return False
    return any(v is not None for v in d.values())


def has_bowling_data(d: dict[str, Any] | None) -> bool:
    if not d:
        return False
    return any(k not in ("ballsPerOver", "oversBasis") and v is not None for k, v in d.items())


def has_fielding_data(d: dict[str, Any] | None) -> bool:
    if not d:
        return False
    return any(v is not None for v in d.values())


def map_batting(matches: int | None, raw: dict[str, Any] | None) -> dict[str, Any] | None:
    if not has_batting_data(raw):
        return None
    assert raw is not None
    return {
        "matches": matches,
        "innings": raw.get("innings"),
        "not_outs": raw.get("notOuts"),
        "runs": raw.get("runs"),
        "balls": raw.get("balls"),
        "high_score": raw.get("highScore"),
        "average": raw.get("average"),
        "strike_rate": raw.get("strikeRate"),
        "fifties": raw.get("fifties"),
        "hundreds": raw.get("hundreds"),
        "fours": raw.get("fours"),
        "sixes": raw.get("sixes"),
        "ducks": raw.get("ducks"),
    }


def map_bowling(matches: int | None, raw: dict[str, Any] | None) -> dict[str, Any] | None:
    if not has_bowling_data(raw):
        return None
    assert raw is not None
    bpo = raw.get("ballsPerOver")
    overs_basis = raw.get("oversBasis")
    if overs_basis is None:
        overs_basis = "hundred_5_ball_sets" if bpo == 5 else ("standard_6_ball_overs" if bpo == 6 else None)
    return {
        "matches": matches,
        "innings": raw.get("innings"),
        "overs": raw.get("overs"),
        "balls": raw.get("balls"),
        "balls_per_over": bpo,
        "overs_basis": overs_basis,
        "maidens": raw.get("maidens"),
        "runs_conceded": raw.get("runsConceded"),
        "wickets": raw.get("wickets"),
        "average": raw.get("average"),
        "economy": raw.get("economy"),
        "strike_rate": raw.get("strikeRate"),
        "best": raw.get("best"),
        "four_w": raw.get("fourW"),
        "five_w": raw.get("fiveW"),
    }


def map_fielding(raw: dict[str, Any] | None, note: str | None = None) -> dict[str, Any] | None:
    if not has_fielding_data(raw):
        return None
    assert raw is not None
    res: dict[str, Any] = {
        "catches": raw.get("catches"),
        "stumpings": raw.get("stumpings"),
        "run_outs": raw.get("runOuts"),
    }
    if note:
        res["note"] = note
    return res


def infer_date_precision(source_type: str, last_date: str | None) -> str:
    if not last_date:
        return "unavailable"
    return "exact_match_date" if source_type == "cricsheet" else "tournament_window_end"


def main() -> None:
    v22_reg = json.loads((V2_2_DIR / "verified_player_registry.json").read_text(encoding="utf-8"))
    mini_players = json.loads(MINI_PLAYERS_PATH.read_text(encoding="utf-8"))
    mini_by_num = {p["auctionListNumber"]: p for p in mini_players}

    master_by_aid: dict[str, dict[str, str]] = {}
    with (V2_2_DIR / "verified_player_master.csv").open("r", encoding="utf-8-sig", newline="") as f:
        for row in csv.DictReader(f):
            master_by_aid[row["auction_id"]] = row

    sm_by_key: dict[tuple[str, str, str], dict[str, str]] = {}
    with (V2_2_DIR / "verified_source_mapping.csv").open("r", encoding="utf-8-sig", newline="") as f:
        for row in csv.DictReader(f):
            sm_by_key[(row["auction_id"], row["competition"], row["season"])] = row

    out_players: dict[str, Any] = {}
    stats_counter = {
        "total_players": 0,
        "with_overall_2026_stats": 0,
        "complete": 0,
        "partial": 0,
        "no_2026_data": 0,
        "verified_only": 0,
        "verified_and_high": 0,
        "high_only": 0,
        "none": 0,
        "strict_verified_players": 0,
        "combined_verified_or_high_players": 0,
        "with_last_tournament": 0,
        "competition_records": 0,
        "batting_records": 0,
        "bowling_records": 0,
        "fielding_records": 0,
    }

    for aid in sorted(v22_reg["players"].keys()):
        p = v22_reg["players"][aid]
        num = int(aid[1:])
        mini = mini_by_num[num]
        assert mini["fullName"].strip().lower() == p["name"].strip().lower(), (
            f"Name mismatch for {aid}: {mini['fullName']} != {p['name']}"
        )
        master_row = master_by_aid[aid]
        cls = p["classification"]
        vc = cls["verification_confidence"]
        is_strict = bool(cls["is_strict_verified"])
        data_status = p["data_status"]

        partial_reasons = [
            r.strip()
            for r in (master_row.get("status_reasons") or "").replace("|", ";").split(";")
            if r.strip()
        ]

        # Build by_competition records
        by_comp: list[dict[str, Any]] = []
        for comp in p["competitions"]:
            sm = sm_by_key.get((aid, comp["competition"], comp["season"]), {})
            conf = comp["confidence"]
            source_type = comp["source_type"]
            matches = comp.get("matches")
            bat = map_batting(matches, comp.get("batting"))
            bowl = map_bowling(matches, comp.get("bowling"))
            field_note = (
                "Cricsheet verified match fielding"
                if source_type == "cricsheet"
                else "State league source fielding"
            )
            field = map_fielding(comp.get("fielding"), note=field_note)
            if bat is not None:
                stats_counter["batting_records"] += 1
            if bowl is not None:
                stats_counter["bowling_records"] += 1
            if field is not None:
                stats_counter["fielding_records"] += 1
            stats_counter["competition_records"] += 1

            by_comp.append(
                {
                    "competition": comp["competition"],
                    "competition_type": COMPETITION_TYPE_MAP.get(comp["competition"], "State / Domestic T20"),
                    "season": comp["season"],
                    "team": comp["team"],
                    "source_type": source_type,
                    "match_confidence": conf,
                    "verification_status": (
                        "VERIFIED_MATCH" if conf == "VERIFIED" else "HIGH_CONFIDENCE_MATCH"
                    ),
                    "source_url": sm.get("source_url") or "",
                    "source_ref": sm.get("source_ref") or None,
                    "source_player_id": comp.get("source_player_id") or sm.get("source_player_id") or None,
                    "first_match_date": comp.get("first_date"),
                    "last_match_date": comp.get("last_date"),
                    "date_precision": infer_date_precision(source_type, comp.get("last_date")),
                    "batting": bat,
                    "bowling": bowl,
                    "fielding": field,
                }
            )

        # Build overall_2026
        ov_raw = p.get("overall_2026_season")
        overall_2026: dict[str, Any] | None = None
        if by_comp and ov_raw:
            ov_bat = {
                "matches": ov_raw.get("bat_matches"),
                "innings": ov_raw.get("bat_innings"),
                "not_outs": ov_raw.get("bat_notOuts"),
                "runs": ov_raw.get("bat_runs"),
                "balls": ov_raw.get("bat_balls"),
                "high_score": ov_raw.get("bat_highScore"),
                "average": ov_raw.get("bat_average"),
                "strike_rate": ov_raw.get("bat_strikeRate"),
                "fifties": ov_raw.get("bat_fifties"),
                "hundreds": ov_raw.get("bat_hundreds"),
                "fours": ov_raw.get("bat_fours"),
                "sixes": ov_raw.get("bat_sixes"),
                "ducks": ov_raw.get("bat_ducks"),
            }
            if not has_batting_data(ov_bat):
                ov_bat = None

            ov_bowl = {
                "matches": ov_raw.get("bowl_matches"),
                "innings": ov_raw.get("bowl_innings"),
                "overs": ov_raw.get("bowl_overs"),
                "balls": ov_raw.get("bowl_balls"),
                "balls_per_over": ov_raw.get("bowl_ballsPerOver"),
                "overs_basis": ov_raw.get("bowl_oversBasis"),
                "maidens": ov_raw.get("bowl_maidens"),
                "runs_conceded": ov_raw.get("bowl_runsConceded"),
                "wickets": ov_raw.get("bowl_wickets"),
                "average": ov_raw.get("bowl_average"),
                "economy": ov_raw.get("bowl_economy"),
                "strike_rate": ov_raw.get("bowl_strikeRate"),
                "best": ov_raw.get("bowl_best"),
                "four_w": ov_raw.get("bowl_fourW"),
                "five_w": ov_raw.get("bowl_fiveW"),
            }
            if not has_bowling_data(ov_bowl):
                ov_bowl = None

            ov_field = {
                "catches": ov_raw.get("field_catches"),
                "stumpings": ov_raw.get("field_stumpings"),
                "run_outs": ov_raw.get("field_runOuts"),
                "note": (
                    "NULL-safe aggregate across captured competitions"
                    if master_row.get("fielding_completeness") != "COMPLETE"
                    else "All recorded competitions"
                ),
            }
            if not has_fielding_data(
                {k: ov_field[k] for k in ("catches", "stumpings", "run_outs")}
            ):
                ov_field = None

            overall_2026 = {
                "batting": ov_bat,
                "bowling": ov_bowl,
                "fielding": ov_field,
            }

        # Build last_tournament
        lt_raw = p.get("last_tournament")
        last_tournament: dict[str, Any] | None = None
        if lt_raw and by_comp:
            matched_comp = next(
                (
                    c
                    for c in by_comp
                    if c["competition"] == lt_raw.get("name")
                    and c["season"] == lt_raw.get("season")
                    and c["team"] == lt_raw.get("team")
                ),
                None,
            )
            if matched_comp is None:
                matched_comp = next(
                    (c for c in by_comp if c["competition"] == lt_raw.get("name")),
                    by_comp[0],
                )
            last_tournament = {
                "tournament_name": matched_comp["competition"],
                "competition_type": matched_comp["competition_type"],
                "season": matched_comp["season"],
                "team": matched_comp["team"],
                "last_match_date": matched_comp["last_match_date"],
                "first_match_date": matched_comp["first_match_date"],
                "date_precision": matched_comp["date_precision"],
                "source_type": matched_comp["source_type"],
                "match_confidence": matched_comp["match_confidence"],
                "verification_status": matched_comp["verification_status"],
                "source_url": matched_comp["source_url"],
                "source_ref": matched_comp["source_ref"],
                "batting": matched_comp["batting"],
                "bowling": matched_comp["bowling"],
                "fielding": matched_comp["fielding"],
            }

        coverage_note = (
            "V2.2 NULL-safe verified statistics: incomplete competition counts preserve NULL instead of fabricating zero."
            if by_comp
            else "No verified or high-confidence 2026 competition records found in available sources."
        )

        stats_counter["total_players"] += 1
        if overall_2026 is not None:
            stats_counter["with_overall_2026_stats"] += 1
        if data_status == "COMPLETE":
            stats_counter["complete"] += 1
        elif data_status == "PARTIAL":
            stats_counter["partial"] += 1
        else:
            stats_counter["no_2026_data"] += 1

        if vc == "VERIFIED_ONLY":
            stats_counter["verified_only"] += 1
        elif vc == "VERIFIED_AND_HIGH":
            stats_counter["verified_and_high"] += 1
        elif vc == "HIGH_ONLY":
            stats_counter["high_only"] += 1
        else:
            stats_counter["none"] += 1

        if is_strict:
            stats_counter["strict_verified_players"] += 1
        if vc != "NONE":
            stats_counter["combined_verified_or_high_players"] += 1
        if last_tournament is not None:
            stats_counter["with_last_tournament"] += 1

        mini_id = mini["id"]
        out_players[mini_id] = {
            "mini_id": mini_id,
            "auction_id": aid,
            "name": p["name"],
            "country": p["country"],
            "role": p["role"],
            "state_association": p.get("state_association"),
            "data_status": data_status,
            "verification_confidence": vc,
            "is_strict_verified": is_strict,
            "strict_verified_competitions": cls["strict_verified_competitions"],
            "high_confidence_competitions": cls["high_confidence_competitions"],
            "partial_reasons": partial_reasons,
            "coverage_note": coverage_note,
            "source_count": len(by_comp),
            "competitions": [c["competition"] for c in by_comp],
            "overall_2026": overall_2026,
            "last_tournament": last_tournament,
            "by_competition": by_comp,
        }

    output = {
        "metadata": {
            "dataset_version": "IPL_2027_VERIFIED_DATASET_V2_2",
            "schema_version": v22_reg["schema_version"],
            "generated_utc": v22_reg["generated_utc"],
            "source_zip": "IPL_2027_DATASET.zip",
            "source_zip_sha256": "9a484208e64908bb1ba2511427c2d736d7b4d23a20dfb5fcf0584ff2cf9acc21",
            "strict_verified_coverage_pct": v22_reg["strict_verified_coverage_pct"],
            "combined_verified_or_high_coverage_pct": v22_reg["combined_verified_or_high_coverage_pct"],
            "coverage_summary": stats_counter,
        },
        "players": out_players,
    }

    OUT_PATH.write_text(json.dumps(output, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print("Generated:", OUT_PATH)
    print("Summary:", json.dumps(stats_counter, indent=2))


if __name__ == "__main__":
    main()
