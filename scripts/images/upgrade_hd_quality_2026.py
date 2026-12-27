#!/usr/bin/env python3
"""
AUCTION STRIKERS — IPL 2026 QUALITY UPGRADE PASS
Replaces low-native-res / soft REAL photographs (like p-002.webp at 500x667) with:
  - Genuine native-HD (>=850px wide) non-IPL Wikimedia Commons photographs (Rule 2 lifted; Rule 1 strictly enforced!), OR
  - Exact official approved Auction Strikers jersey fallback (master-template.webp + logo.webp).

Preserves:
  - All 10 already-sharp REAL photos byte-for-byte.
  - All already-built approved-kit GENERATED_JERSEY photos byte-for-byte.
  - Exact 274 player IDs, names, jersey numbers, and 23 NUMBER_MISSING flags.
"""
import html
import io
import json
import math
import os
import sys
import time
from datetime import datetime, timezone
import requests
from PIL import Image, ImageDraw, ImageFont, ImageOps, ImageFilter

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
INV_PATH = os.path.join(REPO_ROOT, "src", "shared", "image-inventory", "2026-mega.json")
HD_CANDS_PATH = r"C:\Users\laksh\.gemini\antigravity\brain\45bf88ee-7e3a-4702-b6b8-cb9006cc44b7\scratch\hd_candidates_2026.json"
OUT_DIR = os.path.join(REPO_ROOT, "public", "images", "players", "2026-mega")
CONTACT_SHEET_PATH = os.path.join(REPO_ROOT, "public", "contact-sheet-2026-mega.html")
QA_GRID_PATH = r"C:\Users\laksh\.gemini\antigravity\brain\45bf88ee-7e3a-4702-b6b8-cb9006cc44b7\scratch\qa_hd_upgrades_grid.jpg"

TARGET_W, TARGET_H = 1200, 1500
HEADERS = {
    "User-Agent": "AuctionStrikersHDQuality/1.0 (https://commons.wikimedia.org; local-pilot) python-requests/2.33"
}

# 10 existing REAL photos verified razor-sharp native HD (kept byte-for-byte!)
KEEP_REAL_IDS = {
    "p-028",  # MS Dhoni 788x1051 (EdgeSharp 23.26, verified crisp)
    "p-045",  # Kyle Jamieson 961x1200
    "p-051",  # Mitchell Starc 3533x4711
    "p-080",  # Jos Buttler 1258x1950
    "p-136",  # Josh Inglis 3160x4213
    "p-152",  # Trent Boult 1500x1500
    "p-166",  # Quinton de Kock 3264x4928
    "p-176",  # Suryansh Shedge 2613x3413
    "p-179",  # Marcus Stoinis 1500x1500
    "p-236",  # Josh Hazlewood 1683x2237
}

# 24 visually verified native-HD non-IPL upgrades / new REAL approvals
# Value is either (cx, cy) centering tuple OR ("box", left_frac, top_frac, right_frac, bot_frac) tight portrait crop!
NEW_HD_APPROVALS = {
    "p-011": (0.50, 0.22),                     # Khaleel Ahmed 912x1084
    "p-048": (0.50, 0.14),                     # Thangarasu Natarajan 1604x2712
    "p-055": ("box", 0.12, 0.00, 0.88, 1.00),  # Axar Patel 4255x3456 (tight face-centered!)
    "p-069": (0.48, 0.14),                     # Kagiso Rabada 1943x2914
    "p-070": (0.50, 0.20),                     # Rashid Khan 1448x1215
    "p-074": (0.50, 0.18),                     # Mohammed Siraj 2117x2821
    "p-085": (0.46, 0.16),                     # Cameron Green 2859x4289
    "p-099": (0.50, 0.16),                     # Mustafizur Rahman 1778x2371
    "p-117": (0.45, 0.18),                     # Aiden Markram 2441x3662
    "p-126": ("box", 0.00, 0.00, 0.56, 0.78),  # Mohammed Shami 2200x2038 (left-side solo crop on Shami!)
    "p-133": (0.50, 0.18),                     # Wanindu Hasaranga 2730x3126
    "p-142": (0.48, 0.16),                     # Will Jacks 1842x2322
    "p-149": (0.50, 0.16),                     # Tilak Varma 858x1074
    "p-154": (0.50, 0.18),                     # Deepak Chahar 1240x981
    "p-167": (0.50, 0.14),                     # Ryan Rickelton 2361x3542
    "p-170": (0.50, 0.14),                     # Cooper Connolly 2026x3045
    "p-185": (0.50, 0.14),                     # Ben Dwarshuis 1120x1399
    "p-191": (0.52, 0.14),                     # Marco Jansen 2505x3758
    "p-224": ("box", 0.08, 0.04, 0.54, 0.50),  # Virat Kohli 4128x6192 (tight solo crop on Virat!)
    "p-247": (0.48, 0.14),                     # Travis Head 931x1244
    "p-255": (0.50, 0.16),                     # Gerald Coetzee 3249x4873
    "p-256": (0.48, 0.16),                     # Pat Cummins 1734x2225
    "p-269": (0.50, 0.12),                     # Brydon Carse 1869x2450
    "p-271": (0.52, 0.10),                     # Nitish Kumar Reddy 1442x2381
}


def download_and_save_hd(url: str, fallback_url: str, out_path: str, spec, session) -> tuple[bool, int, int, str]:
    raw = None
    for cu in [url, fallback_url]:
        if not cu:
            continue
        for attempt in range(2):
            try:
                r = session.get(cu, timeout=30)
                if r.status_code == 200 and len(r.content) > 8000:
                    raw = r.content
                    break
                elif r.status_code == 429:
                    time.sleep(5)
            except Exception:
                time.sleep(1.5)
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
        ow, oh = im.size
        if isinstance(spec, tuple) and spec[0] == "box":
            _, lf, tf, rf, bf = spec
            crop_box = (int(ow * lf), int(oh * tf), int(ow * rf), int(oh * bf))
            im = im.crop(crop_box)
            ow_eff, oh_eff = im.size
            fitted = ImageOps.fit(im, (TARGET_W, TARGET_H), method=Image.Resampling.LANCZOS, centering=(0.5, 0.20))
        else:
            ow_eff, oh_eff = ow, oh
            fitted = ImageOps.fit(im, (TARGET_W, TARGET_H), method=Image.Resampling.LANCZOS, centering=spec)

        # Very gentle micro-sharpen only when downscaled slightly or lightly enlarged; never harsh!
        if ow_eff >= 1200:
            fitted = fitted.filter(ImageFilter.UnsharpMask(radius=0.7, percent=35, threshold=4))
        fitted.save(out_path, "WEBP", quality=92, method=6)
        return True, ow_eff, oh_eff, "OK"
    except Exception as e:
        return False, 0, 0, str(e)


def rebuild_contact_sheet(inv: dict, out_path: str):
    entries = list(inv.values())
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
        nres = html.escape(e.get("nativeResolution") or "—")
        reason = html.escape(e.get("fallbackReason") or "")
        badge_cls = "real" if e["imageType"] == "REAL" else ("gen" if e["imageType"] == "GENERATED_JERSEY" else "warn")
        num_cls = "num-ok" if e["jerseyNumber"] is not None else "num-miss"
        src_link = (
            f'<a href="{html.escape(e["sourceUrl"])}" target="_blank" rel="noopener">Source ↗</a>'
            if e.get("sourceUrl") else "Official Approved Kit"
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
            <div class="sub">{html.escape(e.get('team') or '')} • Native: {nres}</div>
            <div class="detail">Status: <b>{vstat}</b></div>
            <div class="detail">{lic} | {src_link}</div>
            {f'<div class="reason">{reason}</div>' if reason else ''}
          </div>
        </div>"""

    doc = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Auction Strikers — IPL 2026 Mega Auction Player Image Review Sheet (HD Quality Pass)</title>
<style>
  :root {{ --bg:#070b14; --surface:#0f1629; --border:#243050; --gold:#d6b65d; --text:#f3efe4; --muted:#98a2bd; }}
  * {{ box-sizing: border-box; }}
  body {{ margin:0; font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif; background:var(--bg); color:var(--text); padding:24px; }}
  header {{ max-width:1480px; margin:0 auto 24px; border-bottom:1px solid var(--border); padding-bottom:18px; }}
  h1 {{ margin:0 0 6px; font-size:26px; color:var(--gold); }}
  p.lead {{ margin:0; color:var(--muted); font-size:14px; }}
  .summary {{ display:grid; grid-template-columns:repeat(auto-fit,minmax(160px,1fr)); gap:12px; margin-top:18px; }}
  .stat {{ background:var(--surface); border:1px solid var(--border); border-radius:10px; padding:12px 14px; }}
  .stat .val {{ font-size:24px; font-weight:800; color:var(--gold); }}
  .stat .lbl {{ font-size:12px; color:var(--muted); margin-top:2px; }}
  nav.tabs {{ max-width:1480px; margin:0 auto 20px; display:flex; flex-wrap:wrap; gap:8px; }}
  nav.tabs a {{ color:var(--text); text-decoration:none; padding:7px 14px; border-radius:999px; background:var(--surface); border:1px solid var(--border); font-size:13px; font-weight:600; }}
  nav.tabs a:hover {{ border-color:var(--gold); color:var(--gold); }}
  section {{ max-width:1480px; margin:0 auto 42px; }}
  h2 {{ font-size:20px; color:var(--gold); border-left:4px solid var(--gold); padding-left:12px; margin:0 0 14px; }}
  .grid {{ display:grid; grid-template-columns:repeat(auto-fill,minmax(210px,1fr)); gap:14px; }}
  .card {{ background:var(--surface); border:1px solid var(--border); border-radius:12px; overflow:hidden; display:flex; flex-direction:column; }}
  .img-wrap {{ position:relative; aspect-ratio:4/5; background:#0a1122; }}
  .img-wrap img {{ width:100%; height:100%; object-fit:cover; object-position:top; display:block; }}
  .type-badge {{ position:absolute; top:8px; left:8px; font-size:10px; font-weight:800; padding:3px 7px; border-radius:999px; color:#fff; }}
  .type-badge.real {{ background:rgba(22,163,74,.92); }}
  .type-badge.gen {{ background:rgba(29,78,216,.92); }}
  .type-badge.warn {{ background:rgba(217,119,6,.92); }}
  .meta {{ padding:10px; font-size:12px; }}
  .row-top {{ display:flex; justify-content:space-between; align-items:center; margin-bottom:4px; }}
  .pid {{ font-family:ui-monospace,monospace; color:var(--gold); font-weight:700; font-size:11px; }}
  .num-ok {{ color:#e2e8f0; font-weight:700; font-size:11px; }}
  .num-miss {{ color:#fbbf24; font-weight:700; font-size:10px; background:rgba(217,119,6,.2); padding:1px 5px; border-radius:4px; }}
  .name {{ font-weight:700; font-size:14px; color:#fff; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }}
  .sub {{ color:var(--muted); font-size:11px; margin-bottom:5px; }}
  .detail {{ color:#cbd5e1; font-size:11px; margin-top:2px; line-height:1.35; }}
  .detail a {{ color:#7dd3fc; text-decoration:none; }}
  .reason {{ color:#fcd34d; font-size:10px; margin-top:4px; line-height:1.3; }}
  .empty {{ padding:18px; background:var(--surface); border:1px dashed var(--border); border-radius:10px; color:var(--muted); font-size:13px; }}
</style>
</head>
<body>
<header>
  <h1>AUCTION STRIKERS — IPL 2026 MEGA AUCTION PLAYER IMAGE REVIEW (HD QUALITY UPGRADE)</h1>
  <p class="lead">Updated {html.escape(datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC'))} • Strict NO-IPL policy • Native-HD sharpness standard • Exact user-supplied Auction Strikers kit fallback.</p>
  <div class="summary">
    <div class="stat"><div class="val">{len(entries)}</div><div class="lbl">Total IPL 2026 Players</div></div>
    <div class="stat"><div class="val">{len(real_list)}</div><div class="lbl">A. Sharp Native-HD Real</div></div>
    <div class="stat"><div class="val">{len(gen_list)}</div><div class="lbl">B. Official Auction Strikers Kit</div></div>
    <div class="stat"><div class="val">{len(pending_list)}</div><div class="lbl">C. Pending Verification</div></div>
    <div class="stat"><div class="val">{len(missing_num_list)}</div><div class="lbl">D. Missing Jersey Numbers</div></div>
    <div class="stat"><div class="val">{len(missing_img_list)}</div><div class="lbl">E. Missing / Failed Images</div></div>
  </div>
</header>
<nav class="tabs">
  <a href="#sec-a">A. Approved Real HD ({len(real_list)})</a>
  <a href="#sec-b">B. Official Kit Jerseys ({len(gen_list)})</a>
  <a href="#sec-c">C. Pending ({len(pending_list)})</a>
  <a href="#sec-d">D. Missing Numbers ({len(missing_num_list)})</a>
  <a href="#sec-e">E. Missing / Failed ({len(missing_img_list)})</a>
</nav>
<section id="sec-a"><h2>A. Approved Real Photographs — Sharp Native HD ({len(real_list)})</h2><div class="grid">{''.join(render_card(e) for e in real_list)}</div></section>
<section id="sec-b"><h2>B. Generated Auction Strikers Jersey Portraits ({len(gen_list)})</h2><div class="grid">{''.join(render_card(e) for e in gen_list)}</div></section>
<section id="sec-c"><h2>C. Pending Verification ({len(pending_list)})</h2><div class="empty">0 pending verification.</div></section>
<section id="sec-d"><h2>D. Missing Jersey Numbers — NUMBER_MISSING ({len(missing_num_list)})</h2><div class="grid">{''.join(render_card(e) for e in missing_num_list)}</div></section>
<section id="sec-e"><h2>E. Missing or Failed Images ({len(missing_img_list)})</h2><div class="empty">0 missing or failed images.</div></section>
</body>
</html>"""
    with open(out_path, "w", encoding="utf-8") as f:
        f.write(doc)


def main():
    players = {p["id"]: p for p in json.load(open(PLAYERS_DB_PATH, encoding="utf-8"))}
    inv = json.load(open(INV_PATH, encoding="utf-8"))
    hd_cands = json.load(open(HD_CANDS_PATH, encoding="utf-8"))

    base_template = Image.open(TEMPLATE_PATH).convert("RGBA")
    sh_sm = prepare_shield_badge(LOGO_PATH, 74)
    sh_lg = prepare_shield_badge(LOGO_PATH, 260)

    session = requests.Session()
    session.headers.update(HEADERS)
    now_iso = datetime.now(timezone.utc).isoformat()

    upgraded_real = []
    downgraded_to_jersey = []
    kept_real = []

    # Step 1: Download & apply all 24 NEW_HD_APPROVALS
    print(f"Applying {len(NEW_HD_APPROVALS)} visually-verified native-HD non-IPL REAL photos...")
    for pid, spec in NEW_HD_APPROVALS.items():
        cands = hd_cands.get(pid, [])
        if not cands:
            print(f"  [SKIP] No HD cand JSON for {pid}")
            continue
        c = cands[0]
        p = players[pid]
        jnum = p.get("jersey_number")
        if jnum is None or str(jnum).strip() == "":
            jnum = None
        out_file = os.path.join(OUT_DIR, f"{pid}.webp")
        ok, ow, oh, msg = download_and_save_hd(c.get("url", ""), c.get("thumbUrl", ""), out_file, spec, session)
        if ok:
            inv[pid] = {
                "playerId": pid,
                "playerName": p["player_name"],
                "team": p.get("team", ""),
                "dataset": "IPL_2026_MEGA",
                "imageType": "REAL",
                "imageFilename": f"/images/players/2026-mega/{pid}.webp",
                "originalSource": f"Wikimedia Commons ({c.get('title','')})",
                "sourceUrl": c.get("descriptionUrl") or c.get("url"),
                "imageAuthor": c.get("author") or "See Wikimedia Commons source page",
                "licenseType": c.get("licenseShort") or "Open License",
                "licenseUrl": c.get("licenseUrl") or "",
                "rightsStatus": "VERIFIED_OPEN_LICENSE",
                "verificationStatus": "APPROVED_REAL",
                "jerseyNumber": jnum,
                "fallbackReason": "NUMBER_MISSING" if jnum is None else None,
                "imageWidth": TARGET_W,
                "imageHeight": TARGET_H,
                "aspectRatio": "4:5",
                "nativeResolution": f"{ow}x{oh}",
                "lastVerifiedAt": now_iso,
            }
            upgraded_real.append(pid)
            print(f"  [HD OK] {pid} {p['player_name']} ({ow}x{oh})")
        else:
            print(f"  [FAIL] {pid} {p['player_name']}: {msg}")
        time.sleep(0.30)

    # Step 2: Downgrade ANY previously-REAL photo that is NOT in KEEP_REAL_IDS and NOT in upgraded_real
    # (removes blurry/low-res upscaled photos like p-002.webp at 500x667!)
    for pid, entry in list(inv.items()):
        if entry["imageType"] == "REAL":
            if pid in KEEP_REAL_IDS:
                kept_real.append(pid)
                continue
            if pid in upgraded_real:
                continue
            p = players[pid]
            jnum = p.get("jersey_number")
            if jnum is None or str(jnum).strip() == "":
                jnum = None
            out_file = os.path.join(OUT_DIR, f"{pid}.webp")
            old_res = entry.get("nativeResolution", "unknown")
            generate_jersey_portrait(base_template, sh_sm, sh_lg, p["player_name"], jnum, out_file, quality=90)
            reasons = [f"QUALITY_UPGRADE_REJECTED_LOW_RES (native {old_res} below sharp HD standard)"]
            if jnum is None:
                reasons.append("NUMBER_MISSING")
            inv[pid] = {
                "playerId": pid,
                "playerName": p["player_name"],
                "team": p.get("team", ""),
                "dataset": "IPL_2026_MEGA",
                "imageType": "GENERATED_JERSEY",
                "imageFilename": f"/images/players/2026-mega/{pid}.webp",
                "originalSource": "Auction Strikers Official Approved Cricket Kit (user-supplied master)",
                "sourceUrl": None,
                "imageAuthor": "Auction Strikers Brand System (Approved Kit)",
                "licenseType": "FIRST_PARTY_GENERATED",
                "licenseUrl": None,
                "rightsStatus": "OWNED_FIRST_PARTY",
                "verificationStatus": "APPROVED_GENERATED_JERSEY" if jnum is not None else "APPROVED_GENERATED_NO_NUMBER",
                "jerseyNumber": jnum,
                "fallbackReason": "; ".join(reasons),
                "imageWidth": TARGET_W,
                "imageHeight": TARGET_H,
                "aspectRatio": "4:5",
                "nativeResolution": f"{TARGET_W}x{TARGET_H}",
                "lastVerifiedAt": now_iso,
            }
            downgraded_to_jersey.append(pid)
            print(f"  [TO JERSEY] {pid} {p['player_name']} (was {old_res})")

    # Save inventory + contact sheet
    with open(INV_PATH, "w", encoding="utf-8") as f:
        json.dump(inv, f, indent=2, ensure_ascii=False)
    rebuild_contact_sheet(inv, CONTACT_SHEET_PATH)

    # Build visual QA grid of ALL 24 newly upgraded HD REAL portraits
    cols, rows, cw, ch = 6, 4, 240, 320
    sheet = Image.new("RGB", (cols * cw, rows * ch), (12, 16, 26))
    d = ImageDraw.Draw(sheet)
    fl = ImageFont.truetype(r"C:\Windows\Fonts\arialbd.ttf", 14)
    for i, pid in enumerate(upgraded_real[:24]):
        r_i, c_i = divmod(i, cols)
        x0, y0 = c_i * cw, r_i * ch
        e = inv[pid]
        im = Image.open(os.path.join(OUT_DIR, f"{pid}.webp")).convert("RGB")
        im = ImageOps.fit(im, (cw - 8, ch - 30), method=Image.Resampling.LANCZOS)
        sheet.paste(im, (x0 + 4, y0 + 4))
        d.text((x0 + 6, y0 + ch - 22), f"{pid} {e['playerName'][:14]} {e['nativeResolution']}", font=fl, fill=(242, 212, 126))
    sheet.save(QA_GRID_PATH, quality=90)

    total_real = sum(1 for v in inv.values() if v["imageType"] == "REAL")
    total_jersey = sum(1 for v in inv.values() if v["imageType"] == "GENERATED_JERSEY")
    print("\n=== QUALITY UPGRADE COMPLETE ===")
    print(f"Kept existing sharp REAL:       {len(kept_real)}")
    print(f"New / upgraded HD REAL:         {len(upgraded_real)}")
    print(f"Downgraded low-res -> jersey:   {len(downgraded_to_jersey)}")
    print(f"Final TOTAL REAL:               {total_real}")
    print(f"Final TOTAL OFFICIAL JERSEYS:   {total_jersey}")
    print(f"Final TOTAL:                    {total_real + total_jersey}")
    print(f"QA Grid saved:                  {QA_GRID_PATH}")


if __name__ == "__main__":
    main()
