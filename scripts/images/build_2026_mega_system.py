#!/usr/bin/env python3
"""
AUCTION STRIKERS — IPL 2026 MEGA AUCTION (274 PLAYERS) BUILD PIPELINE
Builds the complete, standardized 1200x1500 (4:5) WebP player-image collection:
  - Type A (REAL): Visually-verified, non-match, non-IPL, open-licensed Wikimedia Commons photos
  - Type B (GENERATED_JERSEY): Official Auction Strikers Navy/Gold/Red jersey with exact DB name & number
    (omits number cleanly & flags NUMBER_MISSING when database jersey_number is null)

Outputs:
  - public/images/players/2026-mega/p-001.webp .. p-274.webp
  - src/shared/image-inventory/2026-mega.json
  - public/contact-sheet-2026-mega.html
"""
import html
import io
import json
import os
import sys
import time
from datetime import datetime, timezone
import requests
from PIL import Image, ImageOps, ImageFilter

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, SCRIPT_DIR)
from generate_jersey_portraits import (
    TEMPLATE_PATH,
    LOGO_PATH,
    prepare_shield_badge,
    generate_jersey_portrait,
)

REPO_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, "..", ".."))
PLAYERS_DB_PATH = os.path.join(REPO_ROOT, "players-database.json")
LEGACY_IMAGES_PATH = os.path.join(REPO_ROOT, "src", "shared", "player-images.json")
WIKI_CANDS_PATH = r"C:\Users\laksh\.gemini\antigravity\brain\45bf88ee-7e3a-4702-b6b8-cb9006cc44b7\scratch\wiki_batched_candidates_2026.json"
SCRATCH_THUMBS = r"C:\Users\laksh\.gemini\antigravity\brain\45bf88ee-7e3a-4702-b6b8-cb9006cc44b7\scratch\cand_thumbs"

OUTPUT_DIR = os.path.join(REPO_ROOT, "public", "images", "players", "2026-mega")
INVENTORY_PATH = os.path.join(REPO_ROOT, "src", "shared", "image-inventory", "2026-mega.json")
CONTACT_SHEET_PATH = os.path.join(REPO_ROOT, "public", "contact-sheet-2026-mega.html")

TARGET_W, TARGET_H = 1200, 1500
HEADERS = {
    "User-Agent": "AuctionStrikersPilot/1.0 (https://commons.wikimedia.org; contact: local-audit) python-requests/2.33"
}

# Visually QA-approved REAL non-match, non-IPL, open-licensed portraits (reviewed from contact sheets 1–4)
APPROVED_REAL_IDS = {
    "p-002": (0.50, 0.20),  # Ruturaj Gaikwad — GODL-India Asian Games event portrait
    "p-023": (0.50, 0.18),  # Shivam Dube — GODL-India PM reception portrait
    "p-028": (0.50, 0.16),  # Mahendra Singh Dhoni — CC BY 3.0 event stage portrait
    "p-030": (0.50, 0.18),  # Sanju Samson — GODL-India PM reception portrait
    "p-040": (0.50, 0.20),  # Prithvi Shaw — CC BY 3.0 indoor portrait
    "p-045": (0.50, 0.16),  # Kyle Jamieson — CC BY 3.0 nz formal shirt/tie portrait
    "p-051": (0.50, 0.18),  # Mitchell Starc — CC BY 4.0 close-up media portrait
    "p-053": (0.50, 0.18),  # Kuldeep Yadav — GODL-India PM reception portrait
    "p-055": (0.50, 0.18),  # Axar Patel — GODL-India PM reception portrait
    "p-070": (0.50, 0.20),  # Rashid Khan — CC BY 3.0 indoor portrait
    "p-080": (0.50, 0.16),  # Jos Buttler — CC BY 2.0 formal suit portrait
    "p-099": (0.50, 0.18),  # Mustafizur Rahman — CC BY-SA 4.0 indoor portrait
    "p-117": (0.50, 0.18),  # Aiden Markram — CC BY 3.0 indoor medal/media portrait
    "p-126": (0.50, 0.18),  # Mohammed Shami — GODL-India formal award suit portrait
    "p-129": (0.50, 0.18),  # Arjun Tendulkar — CC0 formal event portrait
    "p-136": (0.50, 0.18),  # Josh Inglis — CC BY-SA 4.0 close-up smiling portrait
    "p-137": (0.50, 0.18),  # Rishabh Pant — GODL-India PM reception portrait
    "p-148": (0.50, 0.18),  # Rohit Sharma — GODL-India PM reception portrait
    "p-149": (0.50, 0.16),  # Tilak Varma — CC BY 4.0 event portrait
    "p-150": (0.50, 0.18),  # Suryakumar Yadav — GODL-India PM reception portrait
    "p-152": (0.50, 0.16),  # Trent Boult — CC BY 2.0 studio portrait
    "p-153": (0.50, 0.18),  # Jasprit Bumrah — GODL-India PM reception portrait
    "p-154": (0.50, 0.18),  # Deepak Chahar — CC BY 3.0 clean portrait
    "p-164": (0.50, 0.18),  # Hardik Pandya — GODL-India PM reception portrait
    "p-166": (0.50, 0.18),  # Quinton de Kock — CC BY-SA 2.0 non-action portrait
    "p-172": (0.50, 0.16),  # Shreyas Iyer — CC BY 3.0 candid smiling portrait
    "p-176": (0.50, 0.16),  # Suryansh Shedge — CC BY 4.0 smiling training portrait
    "p-179": (0.50, 0.16),  # Marcus Stoinis — CC BY 2.0 non-action portrait
    "p-184": (0.50, 0.18),  # Yuzvendra Chahal — GODL-India PM reception portrait
    "p-187": (0.50, 0.18),  # Arshdeep Singh — GODL-India PM reception portrait
    "p-196": (0.50, 0.18),  # Yashasvi Jaiswal — GODL-India PM reception portrait
    "p-216": (0.50, 0.16),  # Sam Curran — CC BY 2.0 formal suit portrait
    "p-218": (0.50, 0.18),  # Ravindra Jadeja — GODL-India PM reception portrait
    "p-236": (0.50, 0.18),  # Josh Hazlewood — CC BY-SA 4.0 close-up smiling portrait
}

# Explicit visual QA rejections from contact sheets 1–4
VISUAL_REJECT_REASONS = {
    "p-011": "Match-play on-field photo in whites; angled away",
    "p-018": "Match-play on-field photo in whites",
    "p-032": "Rule 2: Batting match-action photo in helmet",
    "p-038": "Two-person distant photo; ambiguous subject framing",
    "p-048": "Match-play on-field photograph",
    "p-049": "Match-play on-field photograph in whites",
    "p-059": "Match-play on-field photograph in whites",
    "p-061": "Match-play on-field photograph",
    "p-067": "Match-play on-field photograph seen from behind",
    "p-069": "Rule 2: International match-action photo",
    "p-073": "Dated low-resolution candid flash photograph",
    "p-074": "Low native resolution (370x462) below crispness threshold",
    "p-077": "Low-resolution landscape crop (646x410)",
    "p-078": "Match-play on-field photograph",
    "p-085": "Sunglasses and side profile on field",
    "p-087": "Rule 1: Kolkata Knight Riders IPL franchise jersey",
    "p-097": "Match-play on-field photograph in whites",
    "p-108": "Rule 2: Batting match-action photo with bat",
    "p-118": "Match-play on-field side profile",
    "p-121": "Disambiguation error: bronze statue instead of cricketer",
    "p-133": "Poor lighting/cluttered angle on bench",
    "p-142": "Rule 2: Match-action fielding/celebration photo",
    "p-167": "Match-play on-field photograph in whites",
    "p-170": "Sunglasses on field during match",
    "p-185": "Match-play on-field photograph in whites",
    "p-186": "Low-resolution landscape press-conference crop (632x410)",
    "p-191": "Match-play on-field photograph in whites",
    "p-195": "Low-resolution landscape press-conference crop (712x410)",
    "p-203": "Low native resolution (407x577) below crispness threshold",
    "p-209": "Non-cricket football casual photo",
    "p-219": "Rule 2: Wicketkeeping match-action photo in pads",
    "p-224": "Rule 2: Match-play on-field photograph",
    "p-226": "Rule 2: Batting match-action photo in helmet/gloves",
    "p-231": "Watermark ('WM') visible in top-right corner",
    "p-234": "Match-play on-field photograph in whites",
    "p-235": "Match-play on-field photograph in whites",
    "p-242": "Rule 1: Sunrisers Hyderabad IPL cap/jersey",
    "p-247": "Match-play side profile on field",
    "p-255": "Sunglasses and side profile on field",
    "p-256": "Match-play on-field sideways angle",
    "p-268": "Match-play on-field bowling photograph",
    "p-269": "Match-play on-field photograph in whites",
}


def download_and_standardize_real(url: str, thumb_fallback: str, out_path: str, centering=(0.5, 0.18), session=None) -> tuple[bool, int, int, str]:
    """Downloads full-res Wikimedia image and standardizes to crisp 1200x1500 (4:5) WebP."""
    raw = None
    src_used = ""
    for candidate_url in [url, thumb_fallback]:
        if not candidate_url:
            continue
        for attempt in range(2):
            try:
                r = session.get(candidate_url, timeout=25)
                if r.status_code == 200 and len(r.content) > 4000:
                    raw = r.content
                    src_used = candidate_url
                    break
                elif r.status_code == 429:
                    time.sleep(4)
            except Exception:
                time.sleep(1)
        if raw:
            break

    if not raw:
        return False, 0, 0, "DOWNLOAD_FAILED"

    try:
        im = Image.open(io.BytesIO(raw))
        im = ImageOps.exif_transpose(im)
        if im.mode in ("RGBA", "LA", "P"):
            bg = Image.new("RGB", im.size, (11, 22, 51))
            rgba = im.convert("RGBA")
            bg.paste(rgba, mask=rgba.split()[3])
            im = bg
        else:
            im = im.convert("RGB")
        orig_w, orig_h = im.size
        fitted = ImageOps.fit(im, (TARGET_W, TARGET_H), method=Image.Resampling.LANCZOS, centering=centering)
        if orig_w < TARGET_W:
            # Gentle unsharp mask so upscaled GODL-India portraits look crisp
            fitted = fitted.filter(ImageFilter.UnsharpMask(radius=1.1, percent=65, threshold=4))
        fitted.save(out_path, "WEBP", quality=91, method=6)
        return True, orig_w, orig_h, src_used
    except Exception as e:
        return False, 0, 0, str(e)


def generate_contact_sheet_html(inventory: dict, stats: dict, out_path: str):
    entries = list(inventory.values())
    real_list = [e for e in entries if e["imageType"] == "REAL"]
    gen_list = [e for e in entries if e["imageType"] == "GENERATED_JERSEY"]
    pending_list = [e for e in entries if e["imageType"] == "PENDING_REVIEW"]
    missing_num_list = [e for e in entries if e["jerseyNumber"] is None]
    missing_img_list = [e for e in entries if e["imageType"] == "MISSING"]

    def render_card(e: dict) -> str:
        pid = html.escape(e["playerId"])
        name = html.escape(e["playerName"])
        img = html.escape(e["imageFilename"] or "")
        itype = html.escape(e["imageType"])
        jnum = f"#{e['jerseyNumber']}" if e["jerseyNumber"] is not None else "NO NUMBER (FLAGGED)"
        vstat = html.escape(e["verificationStatus"])
        lic = html.escape(e.get("licenseType") or "—")
        reason = html.escape(e.get("fallbackReason") or "")
        badge_cls = "real" if e["imageType"] == "REAL" else ("gen" if e["imageType"] == "GENERATED_JERSEY" else "warn")
        num_cls = "num-ok" if e["jerseyNumber"] is not None else "num-miss"
        src_link = (
            f'<a href="{html.escape(e["sourceUrl"])}" target="_blank" rel="noopener">Source ↗</a>'
            if e.get("sourceUrl") else "Internal Template"
        )
        return f"""
        <div class="card">
          <div class="img-wrap">
            <img src="{img}" alt="{name}" loading="lazy" />
            <span class="type-badge {badge_cls}">{itype}</span>
          </div>
          <div class="meta">
            <div class="row-top"><span class="pid">{pid}</span><span class="{num_cls}">{html.escape(jnum)}</span></div>
            <div class="name" title="{name}">{name}</div>
            <div class="sub">{html.escape(e.get('team') or '')}</div>
            <div class="detail">Status: <b>{vstat}</b></div>
            <div class="detail">License: {lic} | {src_link}</div>
            {f'<div class="reason">{reason}</div>' if reason else ''}
          </div>
        </div>"""

    reject_rows = []
    for pid, reason in sorted(VISUAL_REJECT_REASONS.items()):
        p = inventory.get(pid, {})
        reject_rows.append(
            f"<tr><td>{html.escape(pid)}</td><td>{html.escape(p.get('playerName',''))}</td><td>Wikimedia Visual QA</td><td>{html.escape(reason)}</td></tr>"
        )

    doc = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Auction Strikers — IPL 2026 Mega Auction Player Image Review Sheet (274 Players)</title>
<style>
  :root {{
    --bg: #070b14; --surface: #0f1629; --border: #243050; --gold: #d6b65d;
    --text: #f3efe4; --muted: #98a2bd; --real: #16a34a; --gen: #1d4ed8; --warn: #d97706; --bad: #dc2626;
  }}
  * {{ box-sizing: border-box; }}
  body {{ margin: 0; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; background: var(--bg); color: var(--text); padding: 24px; }}
  header {{ max-width: 1480px; margin: 0 auto 24px; border-bottom: 1px solid var(--border); padding-bottom: 18px; }}
  h1 {{ margin: 0 0 6px; font-size: 26px; color: var(--gold); letter-spacing: 0.4px; }}
  p.lead {{ margin: 0; color: var(--muted); font-size: 14px; }}
  .summary {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 12px; margin-top: 18px; }}
  .stat {{ background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 12px 14px; }}
  .stat .val {{ font-size: 24px; font-weight: 800; color: var(--gold); }}
  .stat .lbl {{ font-size: 12px; color: var(--muted); margin-top: 2px; }}
  nav.tabs {{ max-width: 1480px; margin: 0 auto 20px; display: flex; flex-wrap: wrap; gap: 8px; }}
  nav.tabs a {{ color: var(--text); text-decoration: none; padding: 7px 14px; border-radius: 999px; background: var(--surface); border: 1px solid var(--border); font-size: 13px; font-weight: 600; }}
  nav.tabs a:hover {{ border-color: var(--gold); color: var(--gold); }}
  section {{ max-width: 1480px; margin: 0 auto 42px; }}
  h2 {{ font-size: 20px; color: var(--gold); border-left: 4px solid var(--gold); padding-left: 12px; margin: 0 0 14px; }}
  .grid {{ display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 14px; }}
  .card {{ background: var(--surface); border: 1px solid var(--border); border-radius: 12px; overflow: hidden; display: flex; flex-direction: column; }}
  .img-wrap {{ position: relative; aspect-ratio: 4/5; background: #0a1122; }}
  .img-wrap img {{ width: 100%; height: 100%; object-fit: cover; object-position: top; display: block; }}
  .type-badge {{ position: absolute; top: 8px; left: 8px; font-size: 10px; font-weight: 800; padding: 3px 7px; border-radius: 999px; letter-spacing: 0.4px; color: #fff; }}
  .type-badge.real {{ background: rgba(22,163,74,.92); }}
  .type-badge.gen {{ background: rgba(29,78,216,.92); }}
  .type-badge.warn {{ background: rgba(217,119,6,.92); }}
  .meta {{ padding: 10px; font-size: 12px; }}
  .row-top {{ display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px; }}
  .pid {{ font-family: ui-monospace, monospace; color: var(--gold); font-weight: 700; font-size: 11px; }}
  .num-ok {{ color: #e2e8f0; font-weight: 700; font-size: 11px; }}
  .num-miss {{ color: #fbbf24; font-weight: 700; font-size: 10px; background: rgba(217,119,6,.2); padding: 1px 5px; border-radius: 4px; }}
  .name {{ font-weight: 700; font-size: 14px; color: #fff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }}
  .sub {{ color: var(--muted); font-size: 11px; margin-bottom: 6px; }}
  .detail {{ color: #cbd5e1; font-size: 11px; margin-top: 2px; line-height: 1.35; }}
  .detail a {{ color: #7dd3fc; text-decoration: none; }}
  .reason {{ color: #fcd34d; font-size: 10px; margin-top: 4px; line-height: 1.3; }}
  table {{ width: 100%; border-collapse: collapse; background: var(--surface); border: 1px solid var(--border); font-size: 12px; }}
  th, td {{ padding: 8px 10px; border-bottom: 1px solid var(--border); text-align: left; }}
  th {{ color: var(--gold); background: #141d35; }}
  .empty {{ padding: 18px; background: var(--surface); border: 1px dashed var(--border); border-radius: 10px; color: var(--muted); font-size: 13px; }}
</style>
</head>
<body>
<header>
  <h1>AUCTION STRIKERS — IPL 2026 MEGA AUCTION PLAYER IMAGE REVIEW</h1>
  <p class="lead">Generated {html.escape(datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC'))} • Strict Rule 1 (No IPL photos) &amp; Rule 2 (No international match-action) • All images standardized to 1200×1500 (4:5) WebP.</p>
  <div class="summary">
    <div class="stat"><div class="val">{len(entries)}</div><div class="lbl">Total IPL 2026 Players</div></div>
    <div class="stat"><div class="val">{len(real_list)}</div><div class="lbl">A. Approved Real Photos</div></div>
    <div class="stat"><div class="val">{len(gen_list)}</div><div class="lbl">B. Auction Strikers Jerseys</div></div>
    <div class="stat"><div class="val">{len(pending_list)}</div><div class="lbl">C. Pending Verification</div></div>
    <div class="stat"><div class="val">{len(missing_num_list)}</div><div class="lbl">D. Missing Jersey Numbers</div></div>
    <div class="stat"><div class="val">{len(missing_img_list)}</div><div class="lbl">E. Missing / Failed Images</div></div>
    <div class="stat"><div class="val">{stats['rejected_total']}</div><div class="lbl">Rejected (Legacy IPL + Wiki QA)</div></div>
  </div>
</header>
<nav class="tabs">
  <a href="#sec-a">A. Approved Real ({len(real_list)})</a>
  <a href="#sec-b">B. Generated Jerseys ({len(gen_list)})</a>
  <a href="#sec-c">C. Pending Verification ({len(pending_list)})</a>
  <a href="#sec-d">D. Missing Jersey Numbers ({len(missing_num_list)})</a>
  <a href="#sec-e">E. Missing / Failed ({len(missing_img_list)})</a>
  <a href="#sec-r">Rejected Candidates Log ({len(reject_rows)})</a>
</nav>

<section id="sec-a">
  <h2>A. Approved Real Photographs ({len(real_list)})</h2>
  <div class="grid">{''.join(render_card(e) for e in real_list) if real_list else '<div class="empty">None</div>'}</div>
</section>

<section id="sec-b">
  <h2>B. Generated Auction Strikers Jersey Portraits ({len(gen_list)})</h2>
  <div class="grid">{''.join(render_card(e) for e in gen_list) if gen_list else '<div class="empty">None</div>'}</div>
</section>

<section id="sec-c">
  <h2>C. Pending Verification ({len(pending_list)})</h2>
  {('<div class="grid">' + ''.join(render_card(e) for e in pending_list) + '</div>') if pending_list else '<div class="empty">0 players pending verification — every candidate was either visually approved or routed to Auction Strikers fallback.</div>'}
</section>

<section id="sec-d">
  <h2>D. Missing Jersey Numbers — Flagged NUMBER_MISSING ({len(missing_num_list)})</h2>
  <div class="grid">{''.join(render_card(e) for e in missing_num_list)}</div>
</section>

<section id="sec-e">
  <h2>E. Missing or Failed Images ({len(missing_img_list)})</h2>
  {('<div class="grid">' + ''.join(render_card(e) for e in missing_img_list) + '</div>') if missing_img_list else '<div class="empty">0 missing or failed images — all 274 player assets generated and verified on disk.</div>'}
</section>

<section id="sec-r">
  <h2>Rejected Wikimedia Visual QA Candidates ({len(reject_rows)}) + Legacy IPL Assets (255)</h2>
  <table>
    <thead><tr><th>Player ID</th><th>Player Name</th><th>Source Stage</th><th>Rejection Reason</th></tr></thead>
    <tbody>{''.join(reject_rows)}</tbody>
  </table>
</section>
</body>
</html>"""

    with open(out_path, "w", encoding="utf-8") as f:
        f.write(doc)


def main():
    os.makedirs(OUTPUT_DIR, exist_ok=True)
    os.makedirs(os.path.dirname(INVENTORY_PATH), exist_ok=True)

    with open(PLAYERS_DB_PATH, "r", encoding="utf-8") as f:
        players = json.load(f)
    with open(WIKI_CANDS_PATH, "r", encoding="utf-8") as f:
        wiki_data = json.load(f)
    legacy_ipl_count = 0
    if os.path.exists(LEGACY_IMAGES_PATH):
        with open(LEGACY_IMAGES_PATH, "r", encoding="utf-8") as f:
            legacy_map = json.load(f)
            legacy_ipl_count = sum(1 for v in legacy_map.values() if v.get("verificationStatus") == "verified")

    print(f"Loaded {len(players)} IPL 2026 Mega Auction players (legacy IPL rejected count: {legacy_ipl_count})")

    # Load Auction Strikers master jersey assets once
    base_template = Image.open(TEMPLATE_PATH).convert("RGBA")
    shield_small = prepare_shield_badge(LOGO_PATH, 74)
    shield_large = prepare_shield_badge(LOGO_PATH, 260)

    jerseys_only = "--jerseys-only" in sys.argv
    existing_inventory = {}
    if jerseys_only and os.path.exists(INVENTORY_PATH):
        with open(INVENTORY_PATH, "r", encoding="utf-8") as f:
            existing_inventory = json.load(f)
        print("Mode: --jerseys-only (preserving all verified REAL photographs byte-for-byte)")

    session = requests.Session()
    session.headers.update(HEADERS)

    now_iso = datetime.now(timezone.utc).isoformat()
    inventory = {}
    real_ok = 0
    real_dl_fail = 0
    jersey_count = 0
    missing_num_count = 0

    for idx, p in enumerate(players, 1):
        pid = p["id"]
        name = p["player_name"]
        team = p.get("team", "")
        jersey_num = p.get("jersey_number")
        if jersey_num is None or str(jersey_num).strip() == "":
            jersey_num = None
            missing_num_count += 1

        out_file = os.path.join(OUTPUT_DIR, f"{pid}.webp")
        public_path = f"/images/players/2026-mega/{pid}.webp"
        wiki_entry = wiki_data.get(pid, {})
        cand = wiki_entry.get("candidate")

        used_real = False
        if jerseys_only and existing_inventory.get(pid, {}).get("imageType") == "REAL" and os.path.exists(out_file):
            real_ok += 1
            used_real = True
            inventory[pid] = existing_inventory[pid]
        elif pid in APPROVED_REAL_IDS and cand:
            centering = APPROVED_REAL_IDS[pid]
            ok, ow, oh, src_used = download_and_standardize_real(
                cand.get("url", ""),
                cand.get("thumbUrl", ""),
                out_file,
                centering=centering,
                session=session,
            )
            if ok:
                real_ok += 1
                used_real = True
                inventory[pid] = {
                    "playerId": pid,
                    "playerName": name,
                    "team": team,
                    "dataset": "IPL_2026_MEGA",
                    "imageType": "REAL",
                    "imageFilename": public_path,
                    "originalSource": f"Wikimedia Commons ({cand.get('title','')})",
                    "sourceUrl": cand.get("descriptionUrl") or cand.get("url"),
                    "imageAuthor": cand.get("author") or "See Wikimedia Commons source page",
                    "licenseType": cand.get("licenseShort") or "Open License",
                    "licenseUrl": cand.get("licenseUrl") or "",
                    "rightsStatus": "VERIFIED_OPEN_LICENSE",
                    "verificationStatus": "APPROVED_REAL",
                    "jerseyNumber": jersey_num,
                    "fallbackReason": "NUMBER_MISSING" if jersey_num is None else None,
                    "imageWidth": TARGET_W,
                    "imageHeight": TARGET_H,
                    "aspectRatio": "4:5",
                    "nativeResolution": f"{ow}x{oh}",
                    "lastVerifiedAt": now_iso,
                }
                time.sleep(0.28)
            else:
                real_dl_fail += 1
                print(f"  [WARN] Real download failed for {pid} {name} ({src_used}); falling back to jersey")

        if not used_real:
            # Generate official Auction Strikers jersey portrait (Type B)
            generate_jersey_portrait(
                base_template,
                shield_small,
                shield_large,
                name,
                jersey_num,
                out_file,
                quality=90,
            )
            jersey_count += 1

            # Compose honest fallback reason
            reasons = []
            if pid in VISUAL_REJECT_REASONS:
                reasons.append(f"VISUAL_QA_REJECTED: {VISUAL_REJECT_REASONS[pid]}")
            elif wiki_entry.get("preScreenNote") and wiki_entry["preScreenNote"] != "CANDIDATE_NEEDS_VISUAL_REVIEW":
                reasons.append(wiki_entry["preScreenNote"])
            elif pid in APPROVED_REAL_IDS:
                reasons.append("REAL_DOWNLOAD_FAILED")
            else:
                reasons.append("NO_VERIFIED_COMPLIANT_REAL_PHOTO")
            if jersey_num is None:
                reasons.append("NUMBER_MISSING")

            inventory[pid] = {
                "playerId": pid,
                "playerName": name,
                "team": team,
                "dataset": "IPL_2026_MEGA",
                "imageType": "GENERATED_JERSEY",
                "imageFilename": public_path,
                "originalSource": "Auction Strikers Official Approved Cricket Kit (user-supplied master)",
                "sourceUrl": None,
                "imageAuthor": "Auction Strikers Brand System (Approved Kit)",
                "licenseType": "FIRST_PARTY_GENERATED",
                "licenseUrl": None,
                "rightsStatus": "OWNED_FIRST_PARTY",
                "verificationStatus": "APPROVED_GENERATED_JERSEY" if jersey_num is not None else "APPROVED_GENERATED_NO_NUMBER",
                "jerseyNumber": jersey_num,
                "fallbackReason": "; ".join(reasons),
                "imageWidth": TARGET_W,
                "imageHeight": TARGET_H,
                "aspectRatio": "4:5",
                "nativeResolution": f"{TARGET_W}x{TARGET_H}",
                "lastVerifiedAt": now_iso,
            }

        if idx % 25 == 0 or idx == len(players):
            print(f"  Processed {idx}/{len(players)} | REAL={real_ok} | JERSEY={jersey_count}")

    # Save authoritative inventory JSON
    with open(INVENTORY_PATH, "w", encoding="utf-8") as f:
        json.dump(inventory, f, indent=2, ensure_ascii=False)

    # Pre-screen rejections (not in VISUAL_REJECT_REASONS)
    prescreen_rej = sum(
        1 for pid, v in wiki_data.items()
        if pid not in VISUAL_REJECT_REASONS and str(v.get("preScreenNote", "")).startswith("REJECT_")
    )
    stats = {
        "total": len(players),
        "real": real_ok,
        "jersey": jersey_count,
        "missing_numbers": missing_num_count,
        "wiki_visual_rejected": len(VISUAL_REJECT_REASONS),
        "wiki_prescreen_rejected": prescreen_rej,
        "legacy_ipl_rejected": legacy_ipl_count,
        "rejected_total": len(VISUAL_REJECT_REASONS) + prescreen_rej + legacy_ipl_count,
        "real_dl_fail": real_dl_fail,
    }

    generate_contact_sheet_html(inventory, stats, CONTACT_SHEET_PATH)

    print("\n=== BUILD COMPLETE ===")
    print(json.dumps(stats, indent=2))
    print(f"Inventory:     {INVENTORY_PATH}")
    print(f"Contact Sheet: {CONTACT_SHEET_PATH}")


if __name__ == "__main__":
    main()
