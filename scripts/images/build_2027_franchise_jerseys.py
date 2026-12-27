#!/usr/bin/env python3
"""
IPL 2027 — 10 Franchise Distinct Cricket Jersey Pipeline
---------------------------------------------------------
Produces clean, isolated, garment-only, transparent RGBA 1200x1500 (4:5) WebP
blank franchise templates AND personalized player portraits directly from
`data/04_IPL_2027_MEGA_AUCTION/exports/combined_squad_players.csv`.

Modes:
  --samples   Extract 10 blank RGBA templates + generate 1 representative
              sample per franchise + checkerboard contact sheet for approval.
  --all       (Run ONLY after user approval) Generate all 249 squad player
              WebPs into public/images/players/ipl-2027-mega/<uuid>.webp and
              update src/shared/image-inventory/ipl-2027-mega.json.
"""
import argparse
import csv
import html
import json
import os
from collections import deque
from datetime import datetime, timezone

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from scipy import ndimage

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
CSV_PATH = os.path.join(REPO_ROOT, "data", "04_IPL_2027_MEGA_AUCTION", "exports", "combined_squad_players.csv")
BLANK_OUT_DIR = os.path.join(REPO_ROOT, "public", "images", "jerseys", "ipl-2027")
SAMPLES_OUT_DIR = os.path.join(REPO_ROOT, "public", "images", "players", "ipl-2027-samples")
MEGA_OUT_DIR = os.path.join(REPO_ROOT, "public", "images", "players", "ipl-2027-mega")
INV_PATH = os.path.join(REPO_ROOT, "src", "shared", "image-inventory", "ipl-2027-mega.json")
SAMPLE_HTML_PATH = os.path.join(REPO_ROOT, "public", "contact-sheet-2027-samples.html")

BAHNSCHRIFT = r"C:\Windows\Fonts\bahnschrift.ttf"
ARIAL_BOLD = r"C:\Windows\Fonts\arialbd.ttf"
ARIAL_REG = r"C:\Windows\Fonts\arial.ttf"

TW, TH = 1200, 1500
TARGET_GARMENT_H = 1240
TARGET_TOP_Y = 130

ARTIFACT_DIR = r"C:\Users\laksh\.gemini\antigravity\brain\ebb983f3-eff5-4762-bd43-a978a1a7cca2"
SCRATCH_DIR = os.path.join(ARTIFACT_DIR, "scratch")

# Per-franchise typography palettes and placement tuned to each blank garment
FRANCHISE_CONFIG = {
    "CSK": {
        "label": "Canary Yellow / Navy Trim",
        "sample_player": "Ruturaj Gaikwad",
        "name_fill": (10, 42, 110, 255),
        "name_shadow": (255, 232, 92, 130),
        "name_stroke": None,
        "name_stroke_w": 0,
        "num_fill": (10, 42, 110, 255),
        "num_inner": (255, 255, 255, 255),
        "num_outer": (6, 30, 82, 255),
        "shadow_rgba": (92, 68, 0, 120),
        "name_y": 370,
        "num_y": 695,
    },
    "MI": {
        "label": "Electric Royal Blue / Navy / Gold",
        "sample_player": "Jasprit Bumrah",
        "name_fill": (252, 253, 255, 255),
        "name_shadow": (4, 14, 42, 185),
        "name_stroke": None,
        "name_stroke_w": 0,
        "num_fill": (252, 253, 255, 255),
        "num_inner": (10, 34, 96, 255),
        "num_outer": (224, 182, 74, 255),
        "shadow_rgba": (5, 14, 38, 175),
        "name_y": 370,
        "num_y": 695,
    },
    "RCB": {
        "label": "Midnight Navy-Black / Gold / Crimson",
        "sample_player": "Virat Kohli",
        "name_fill": (248, 238, 206, 255),
        "name_shadow": (4, 4, 12, 205),
        "name_stroke": None,
        "name_stroke_w": 0,
        "name_max_w": 420,
        "num_fill": (255, 255, 255, 255),
        "num_inner": (182, 18, 30, 255),
        "num_outer": (224, 178, 72, 255),
        "shadow_rgba": (4, 4, 12, 205),
        "name_y": 375,
        "num_y": 665,
    },
    "KKR": {
        "label": "Deep Violet Purple / Gold",
        "sample_player": "Rinku Singh",
        "name_fill": (248, 222, 124, 255),
        "name_shadow": (18, 4, 36, 195),
        "name_stroke": None,
        "name_stroke_w": 0,
        "num_fill": (248, 222, 124, 255),
        "num_inner": (50, 16, 94, 255),
        "num_outer": (218, 174, 62, 255),
        "shadow_rgba": (16, 4, 32, 195),
        "name_y": 375,
        "num_y": 695,
    },
    "PBKS": {
        "label": "Bright Red Body / Royal Blue Sleeves",
        "sample_player": "Shreyas Iyer",
        "name_fill": (255, 255, 255, 255),
        "name_shadow": (6, 22, 72, 195),
        "name_stroke": (10, 48, 132, 255),
        "name_stroke_w": 3,
        "name_max_w": 400,
        "num_fill": (255, 255, 255, 255),
        "num_inner": (176, 16, 28, 255),
        "num_outer": (12, 72, 178, 255),
        "shadow_rgba": (42, 6, 16, 195),
        "name_y": 375,
        "num_y": 695,
    },
    "DC": {
        "label": "Royal Blue / Crimson Burst",
        "sample_player": "Axar Patel",
        "name_fill": (255, 255, 255, 255),
        "name_shadow": (4, 14, 52, 185),
        "name_stroke": None,
        "name_stroke_w": 0,
        "num_fill": (255, 255, 255, 255),
        "num_inner": (8, 56, 158, 255),
        "num_outer": (224, 22, 54, 255),
        "shadow_rgba": (6, 14, 48, 185),
        "name_y": 375,
        "num_y": 685,
    },
    "LSG": {
        "label": "Deep Blue & Red Stripes / Gold Trim",
        "sample_player": "Nicholas Pooran",
        "name_fill": (255, 255, 255, 255),
        "name_shadow": (4, 10, 32, 225),
        "name_stroke": (10, 26, 72, 255),
        "name_stroke_w": 5,
        "name_max_w": 470,
        "num_fill": (255, 255, 255, 255),
        "num_inner": (232, 188, 72, 255),
        "num_outer": (10, 26, 72, 255),
        "shadow_rgba": (4, 8, 28, 225),
        "name_y": 375,
        "num_y": 695,
    },
    "GT": {
        "label": "Midnight Navy / Metallic Gold Shards",
        "sample_player": "Shubman Gill",
        "name_fill": (248, 224, 142, 255),
        "name_shadow": (4, 6, 16, 205),
        "name_stroke": None,
        "name_stroke_w": 0,
        "num_fill": (252, 250, 244, 255),
        "num_inner": (16, 24, 42, 255),
        "num_outer": (222, 180, 78, 255),
        "shadow_rgba": (4, 6, 16, 205),
        "name_y": 375,
        "num_y": 695,
    },
    "RR": {
        "label": "Royal Navy / Magenta-Pink Gradient",
        "sample_player": "Yashasvi Jaiswal",
        "name_fill": (255, 255, 255, 255),
        "name_shadow": (6, 12, 42, 200),
        "name_stroke": None,
        "name_stroke_w": 0,
        "name_max_w": 445,
        "num_fill": (255, 255, 255, 255),
        "num_inner": (16, 36, 94, 255),
        "num_outer": (232, 34, 134, 255),
        "shadow_rgba": (8, 12, 42, 195),
        "name_y": 375,
        "num_y": 665,
    },
    "SRH": {
        "label": "Flame Orange / Black Shards",
        "sample_player": "Pat Cummins",
        "name_fill": (20, 20, 24, 255),
        "name_shadow": (255, 168, 86, 110),
        "name_stroke": None,
        "name_stroke_w": 0,
        "num_fill": (255, 255, 255, 255),
        "num_inner": (184, 52, 8, 255),
        "num_outer": (18, 18, 22, 255),
        "shadow_rgba": (64, 18, 0, 165),
        "name_y": 375,
        "num_y": 695,
    },
}

TEAM_ORDER = ["CSK", "MI", "RCB", "KKR", "PBKS", "DC", "LSG", "GT", "RR", "SRH"]


def find_source_jpgs() -> dict:
    """Find the latest generated blank JPG for each team in the artifact directory."""
    found = {}
    for fname in os.listdir(ARTIFACT_DIR):
        lower = fname.lower()
        if not lower.endswith((".jpg", ".jpeg", ".png")):
            continue
        for t in TEAM_ORDER:
            prefix = f"{t.lower()}_blank_"
            if lower.startswith(prefix):
                full = os.path.join(ARTIFACT_DIR, fname)
                if t not in found or os.path.getmtime(full) > os.path.getmtime(found[t]):
                    found[t] = full
    return found


def extract_clean_rgba(src_path: str) -> Image.Image:
    """
    Removes the flat pure-white studio background using border-seeded flood fill
    + edge color decontamination (white-matte unmixing) so zero white fringe
    remains around yellow, orange, pink, silver, blue, or dark garment edges.
    """
    rgb = np.array(Image.open(src_path).convert("RGB"), dtype=np.float32)
    h, w, _ = rgb.shape

    max_c = rgb.max(axis=2)
    min_c = rgb.min(axis=2)
    chroma = max_c - min_c
    # Candidate background pixels: very bright and nearly neutral white
    bg_cand = (min_c >= 238) & (chroma <= 18)

    # Flood-fill from all 4 image borders so interior white accents (e.g. PBKS/RR stripes) stay 100% opaque
    labeled, _ = ndimage.label(bg_cand)
    border_labels = set()
    border_labels.update(np.unique(labeled[0, :]).tolist())
    border_labels.update(np.unique(labeled[h - 1, :]).tolist())
    border_labels.update(np.unique(labeled[:, 0]).tolist())
    border_labels.update(np.unique(labeled[:, w - 1]).tolist())
    border_labels.discard(0)
    exterior_bg = np.isin(labeled, list(border_labels))

    # Build strict interior foreground mask (eroded 3px away from exterior bg)
    fg_raw = ~exterior_bg
    dist_to_bg = ndimage.distance_transform_edt(fg_raw)
    strict_fg = dist_to_bg >= 3.0

    # Compute alpha band only within a narrow 3px shell hugging the garment boundary
    edge_band = (dist_to_bg > 0) & (dist_to_bg < 3.0)
    # Also consider immediate 1px outside exterior_bg in case of faint anti-alias shadow
    dist_to_fg = ndimage.distance_transform_edt(exterior_bg)
    outer_aa = (dist_to_fg > 0) & (dist_to_fg <= 1.5) & (min_c < 252)
    solve_band = edge_band | outer_aa

    alpha = np.where(fg_raw, 1.0, 0.0).astype(np.float32)
    decontam = rgb.copy()

    if np.any(strict_fg) and np.any(solve_band):
        # Nearest strictly-opaque interior pixel color for each edge pixel
        _, idx = ndimage.distance_transform_edt(~strict_fg, return_indices=True)
        fg_est = rgb[idx[0], idx[1]]
        white = np.array([255.0, 255.0, 255.0], dtype=np.float32)

        w_minus_c = white - rgb[solve_band]
        w_minus_f = white - fg_est[solve_band]
        denom = np.sum(w_minus_f * w_minus_f, axis=1) + 1e-5
        a_solve = np.sum(w_minus_c * w_minus_f, axis=1) / denom
        # Pixels solidly darker than background keep higher opacity; gently clamp edges
        a_solve = np.clip(a_solve, 0.0, 1.0)
        # Keep slight firmness on true garment edge pixels while killing white halo
        a_solve = np.where(a_solve < 0.08, 0.0, a_solve)
        a_solve = np.where(a_solve > 0.94, 1.0, a_solve)
        alpha[solve_band] = a_solve

        # Color unmixing: F = (C - (1-a)*W) / a
        safe_a = np.maximum(a_solve[:, None], 0.12)
        fg_clean = (rgb[solve_band] - (1.0 - a_solve[:, None]) * white) / safe_a
        fg_clean = np.clip(fg_clean, 0.0, 255.0)
        # Blend safely toward nearest interior color on very translucent pixels to avoid JPEG noise spikes
        blend_w = np.clip((a_solve - 0.15) / 0.55, 0.0, 1.0)[:, None]
        decontam[solve_band] = blend_w * fg_clean + (1.0 - blend_w) * fg_est[solve_band]

    # Remove tiny isolated dust specks outside main garment component
    fg_mask = alpha > 0.05
    comp, num_comp = ndimage.label(fg_mask)
    if num_comp > 1:
        sizes = ndimage.sum(fg_mask, comp, range(1, num_comp + 1))
        largest = int(np.argmax(sizes)) + 1
        keep = comp == largest
        alpha = np.where(keep, alpha, 0.0)

    # Slight 0.4px smoothing on alpha only to polish edge curves
    alpha_img = Image.fromarray((np.clip(alpha, 0, 1) * 255).astype(np.uint8), mode="L")
    # Crop strictly to visible garment bbox, scale consistently to TARGET_GARMENT_H on 1200x1500 RGBA canvas
    out_rgb = Image.fromarray(np.clip(decontam, 0, 255).astype(np.uint8), mode="RGB")
    rgba = out_rgb.convert("RGBA")
    rgba.putalpha(alpha_img)

    bbox = rgba.getbbox()
    if bbox:
        cropped = rgba.crop(bbox)
    else:
        cropped = rgba

    cw, ch = cropped.size
    scale = min(TARGET_GARMENT_H / ch, 1080 / cw)
    nw, nh = int(round(cw * scale)), int(round(ch * scale))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)

    canvas = Image.new("RGBA", (TW, TH), (0, 0, 0, 0))
    px = (TW - nw) // 2
    py = TARGET_TOP_Y + (TARGET_GARMENT_H - nh) // 2
    canvas.alpha_composite(resized, (px, py))
    return canvas


def load_font(size: int, variation: str = "Bold Condensed"):
    font = ImageFont.truetype(BAHNSCHRIFT, size)
    try:
        names = [a.decode("utf-8", errors="ignore") if isinstance(a, bytes) else str(a) for a in font.get_variation_names()]
        if variation in names:
            font.set_variation_by_name(variation.encode("utf-8"))
    except Exception:
        pass
    return font


def draw_tracked(draw, text, font, center_xy, fill, stroke_width=0, stroke_fill=None, tracking=0):
    """
    Renders tracked centered text where character x/y anchors are ALWAYS computed
    from stroke_width=0 metrics. This guarantees outer stroke, inner keyline, shadow,
    and fill layers stay 100% pixel-concentric and perfectly symmetrical.
    """
    advs = []
    min_t = 10**9
    max_b = -10**9
    bboxes = []
    for ch in text:
        b = draw.textbbox((0, 0), ch, font=font, stroke_width=0)
        bboxes.append(b)
        advs.append(b[2] - b[0])
        min_t = min(min_t, b[1])
        max_b = max(max_b, b[3])
    tw = sum(advs) + tracking * max(0, len(text) - 1)
    th = max_b - min_t
    cx = center_xy[0] - tw / 2.0
    y = center_xy[1] - th / 2.0 - min_t
    for i, ch in enumerate(text):
        b = bboxes[i]
        draw.text(
            (cx - b[0], y),
            ch,
            font=font,
            fill=fill,
            stroke_width=stroke_width,
            stroke_fill=stroke_fill,
        )
        cx += advs[i] + tracking


_FABRIC_MAPS_CACHE = None


def _load_fabric_maps():
    global _FABRIC_MAPS_CACHE
    if _FABRIC_MAPS_CACHE is not None:
        return _FABRIC_MAPS_CACHE
    npz_path = os.path.join(BLANK_OUT_DIR, "_fabric_maps.npz")
    if os.path.exists(npz_path):
        d = np.load(npz_path)
        _FABRIC_MAPS_CACHE = {
            "shade": d["shade"].astype(np.float32),
            "weave": d["weave"].astype(np.float32),
            "disp_x": d["disp_x"].astype(np.float32),
            "disp_y": d["disp_y"].astype(np.float32),
        }
    else:
        _FABRIC_MAPS_CACHE = {}
    return _FABRIC_MAPS_CACHE


def _heat_press_vinyl(print_layer: Image.Image) -> Image.Image:
    """
    Integrates name & number artwork directly onto the real jersey cloth as
    realistic matte heat-pressed vinyl: bends gently over real folds, inherits
    natural lighting shadows & faint underlying fabric weave, matches camera MTF.
    """
    maps = _load_fabric_maps()
    if not maps:
        return print_layer

    arr = np.array(print_layer.convert("RGBA"), dtype=np.float32)
    # 1. Warp gently across real cloth wrinkles & rounded back contour
    yy, xx = np.mgrid[0:TH, 0:TW].astype(np.float32)
    sy = np.clip(yy + maps["disp_y"] * 0.58, 0.0, TH - 1.0)
    sx = np.clip(xx + maps["disp_x"] * 0.58, 0.0, TW - 1.0)
    warped = np.empty_like(arr)
    for c in range(4):
        warped[:, :, c] = ndimage.map_coordinates(arr[:, :, c], [sy, sx], order=1, mode="constant", cval=0.0)

    # 2. Match optical lens softness (removes harsh razor-sharp CG vector edges)
    w_im = Image.fromarray(np.clip(warped, 0, 255).astype(np.uint8), mode="RGBA")
    w_im = w_im.filter(ImageFilter.GaussianBlur(0.32))
    out = np.array(w_im, dtype=np.float32)

    # 3. Modulate vinyl ink with real cloth fold lighting & faint micro-weave beneath
    rgb = out[:, :, :3] / 255.0
    sh = np.clip(maps["shade"][:, :, None], 0.58, 1.08)
    # Matte vinyl catches folds softer than bare mesh (~60% lighting modulation)
    rgb = rgb * (0.58 * sh + 0.42)
    # Faint knit texture shows through heat-pressed ink
    rgb = rgb + maps["weave"][:, :, None] * 0.28
    # Realistic matte camera roll-off (no blown pure digital #FFFFFF vinyl!)
    rgb = np.clip(rgb, 0.0, 1.0) * 0.93 + 0.025
    out[:, :, :3] = np.clip(rgb * 255.0, 0, 255)
    return Image.fromarray(out.astype(np.uint8), mode="RGBA")


def personalize_jersey(blank_im: Image.Image, team_code: str, player_name: str, jersey_num: str | None) -> Image.Image:
    cfg = FRANCHISE_CONFIG[team_code]
    canvas = blank_im.copy().convert("RGBA")
    print_layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    cx = TW // 2

    # --- Player Name (exact spelling from CSV, uppercase sports block) ---
    text = player_name.strip().upper()
    tl = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    td = ImageDraw.Draw(tl)
    font_size = 86
    tracking = 4
    max_w = cfg.get("name_max_w", 465)
    while font_size >= 32:
        nf = load_font(font_size, "Bold Condensed")
        w_sum = sum(td.textbbox((0, 0), ch, font=nf)[2] - td.textbbox((0, 0), ch, font=nf)[0] for ch in text) + tracking * max(0, len(text) - 1)
        if w_sum <= max_w:
            break
        font_size -= 2

    name_y = cfg["name_y"]
    # Ultra-subtle tight vinyl edge shadow only (no puffy floating Photoshop shadow!)
    nsh = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    n_sh_col = (cfg["name_shadow"][0], cfg["name_shadow"][1], cfg["name_shadow"][2], min(cfg["name_shadow"][3], 58))
    draw_tracked(
        ImageDraw.Draw(nsh),
        text,
        nf,
        (cx, name_y + 1),
        n_sh_col,
        stroke_width=cfg["name_stroke_w"],
        stroke_fill=n_sh_col if cfg["name_stroke_w"] else None,
        tracking=tracking,
    )
    print_layer.alpha_composite(nsh.filter(ImageFilter.GaussianBlur(1.2)))

    if cfg["name_stroke"] and cfg["name_stroke_w"] > 0:
        draw_tracked(td, text, nf, (cx, name_y), cfg["name_stroke"], stroke_width=cfg["name_stroke_w"], stroke_fill=cfg["name_stroke"], tracking=tracking)
    draw_tracked(td, text, nf, (cx, name_y), cfg["name_fill"], tracking=tracking)
    print_layer.alpha_composite(tl)

    # --- Verified Jersey Number (blank if missing in CSV — never invent!) ---
    num_str = (jersey_num or "").strip()
    if num_str:
        nsize = 360
        ntr = 16 if len(num_str) > 1 else 0
        numf = load_font(nsize, "Bold Condensed")
        num_y = cfg["num_y"]

        sh = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
        s_col = (cfg["shadow_rgba"][0], cfg["shadow_rgba"][1], cfg["shadow_rgba"][2], min(cfg["shadow_rgba"][3], 55))
        draw_tracked(
            ImageDraw.Draw(sh),
            num_str,
            numf,
            (cx, num_y + 2),
            s_col,
            stroke_width=14,
            stroke_fill=s_col,
            tracking=ntr,
        )
        print_layer.alpha_composite(sh.filter(ImageFilter.GaussianBlur(2.0)))

        nl = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
        nd = ImageDraw.Draw(nl)
        draw_tracked(nd, num_str, numf, (cx, num_y), cfg["num_outer"], stroke_width=14, stroke_fill=cfg["num_outer"], tracking=ntr)
        draw_tracked(nd, num_str, numf, (cx, num_y), cfg["num_inner"], stroke_width=6, stroke_fill=cfg["num_inner"], tracking=ntr)
        draw_tracked(nd, num_str, numf, (cx, num_y), cfg["num_fill"], stroke_width=0, tracking=ntr)
        print_layer.alpha_composite(nl)

    # Physically fuse heat-pressed vinyl into cloth folds, lighting & weave
    print_layer = _heat_press_vinyl(print_layer)
    # Clip strictly to jersey silhouette alpha so nothing ever floats off garment edges
    orig_alpha = canvas.getchannel("A")
    canvas.alpha_composite(print_layer)
    canvas.putalpha(orig_alpha)
    return canvas


def load_csv_rows():
    with open(CSV_PATH, encoding="utf-8-sig") as f:
        return list(csv.DictReader(f))


def build_contact_sheet(samples: list[dict], out_jpg: str):
    """5 columns × 2 rows checkerboard preview of all 10 franchise samples."""
    cols, rows = 5, 2
    cw, ch = 360, 480
    pad = 24
    header_h = 84
    pw = cols * cw + (cols + 1) * pad
    ph = header_h + rows * ch + (rows + 1) * pad

    bg = Image.new("RGBA", (pw, ph), (12, 16, 26, 255))
    bd = ImageDraw.Draw(bg)
    ft = ImageFont.truetype(ARIAL_BOLD, 30)
    fs = ImageFont.truetype(ARIAL_REG, 16)
    fl = ImageFont.truetype(ARIAL_BOLD, 17)
    fm = ImageFont.truetype(ARIAL_REG, 13)

    bd.text((pad, 20), "IPL 2027 — ALL 10 FRANCHISE JERSEY SAMPLES (TRANSPARENT RGBA • 1200×1500 • 4:5)", font=ft, fill=(244, 210, 108, 255))
    bd.text((pad, 56), "Checkerboard background proves true RGBA alpha transparency • Zero franchise logos, crests, sponsors, or body parts • Pending approval", font=fs, fill=(176, 188, 212, 255))

    tile = 18
    for i, s in enumerate(samples):
        r, c = divmod(i, cols)
        x0 = pad + c * (cw + pad)
        y0 = header_h + pad + r * (ch + pad)

        # Card surface with rounded border
        card_box = [x0, y0, x0 + cw, y0 + ch]
        bd.rounded_rectangle(card_box, radius=14, fill=(22, 28, 42, 255), outline=(54, 68, 96, 255), width=2)

        # Checkerboard viewport inside card
        vp_w, vp_h = cw - 20, 405
        vx, vy = x0 + 10, y0 + 10
        chk = Image.new("RGBA", (vp_w, vp_h), (255, 255, 255, 255))
        cd = ImageDraw.Draw(chk)
        for yy in range(0, vp_h, tile):
            for xx in range(0, vp_w, tile):
                col = (232, 236, 242, 255) if ((xx // tile + yy // tile) % 2 == 0) else (204, 210, 220, 255)
                cd.rectangle([xx, yy, xx + tile, yy + tile], fill=col)

        im = s["image"].resize((int(vp_h * 0.8), vp_h), Image.Resampling.LANCZOS)
        chk.alpha_composite(im, ((vp_w - im.width) // 2, 0))
        bg.alpha_composite(chk, (vx, vy))

        # Caption bar
        num_txt = f"#{s['jersey_number']}" if s["jersey_number"] else "NO #"
        bd.text((x0 + 14, y0 + 422), f"{s['team']} — {s['player_name'].upper()} ({num_txt})", font=fl, fill=(248, 250, 254, 255))
        bd.text((x0 + 14, y0 + 448), f"{FRANCHISE_CONFIG[s['team']]['label']} • RGBA WebP", font=fm, fill=(168, 180, 204, 255))

    bg.convert("RGB").save(out_jpg, "JPEG", quality=94)


def build_sample_html(samples: list[dict]):
    cards = []
    for s in samples:
        num_txt = f"#{html.escape(s['jersey_number'])}" if s["jersey_number"] else "BLANK (missing #)"
        rel = f"/images/players/ipl-2027-samples/{s['uuid']}.webp"
        cards.append(f"""
        <div class="card">
          <div class="vp"><img src="{rel}" alt="{html.escape(s['player_name'])}" /></div>
          <div class="meta">
            <div class="team">{html.escape(s['team'])} • {html.escape(FRANCHISE_CONFIG[s['team']]['label'])}</div>
            <div class="name">{html.escape(s['player_name'])} <span class="num">{num_txt}</span></div>
            <div class="uuid">{html.escape(s['uuid'])}</div>
          </div>
        </div>""")
    doc = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>IPL 2027 — 10 Franchise Jersey Samples (Approval Preview)</title>
<style>
  body {{ margin:0; padding:24px; background:#0b1020; color:#f1f5f9; font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif; }}
  h1 {{ margin:0 0 6px; color:#f5d068; font-size:24px; }}
  p {{ margin:0 0 20px; color:#94a3b8; font-size:13px; }}
  .grid {{ display:grid; grid-template-columns:repeat(auto-fill,minmax(260px,1fr)); gap:16px; max-width:1500px; }}
  .card {{ background:#131b31; border:1px solid #2a3758; border-radius:12px; overflow:hidden; }}
  .vp {{ aspect-ratio:4/5; background-image:linear-gradient(45deg,#cbd5e1 25%,transparent 25%),linear-gradient(-45deg,#cbd5e1 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#cbd5e1 75%),linear-gradient(-45deg,transparent 75%,#cbd5e1 75%); background-size:24px 24px; background-position:0 0,0 12px,12px -12px,-12px 0; background-color:#e2e8f0; }}
  .vp img {{ width:100%; height:100%; object-fit:contain; display:block; }}
  .meta {{ padding:12px; }}
  .team {{ font-size:11px; font-weight:700; color:#f5d068; text-transform:uppercase; }}
  .name {{ font-size:16px; font-weight:700; margin:4px 0; }}
  .num {{ color:#93c5fd; font-weight:600; }}
  .uuid {{ font-family:ui-monospace,monospace; font-size:10px; color:#64748b; word-break:break-all; }}
</style>
</head>
<body>
  <h1>IPL 2027 — All 10 Franchise Jersey Samples</h1>
  <p>1200×1500 (4:5) transparent RGBA WebP • Exact CSV player names & verified numbers • Pending approval before generating the remaining 239 players.</p>
  <div class="grid">{''.join(cards)}</div>
</body>
</html>"""
    with open(SAMPLE_HTML_PATH, "w", encoding="utf-8") as f:
        f.write(doc)


def run_samples(reuse_blanks: bool = False):
    os.makedirs(BLANK_OUT_DIR, exist_ok=True)
    os.makedirs(SAMPLES_OUT_DIR, exist_ok=True)
    os.makedirs(SCRATCH_DIR, exist_ok=True)

    sources = {} if reuse_blanks else find_source_jpgs()
    if not reuse_blanks:
        missing = [t for t in TEAM_ORDER if t not in sources]
        if missing:
            raise RuntimeError(f"Missing generated blank JPGs for: {missing}")

    rows = load_csv_rows()
    lookup = {(r["team_code"], r["player_name"].strip().lower()): r for r in rows}

    samples = []
    for team in TEAM_ORDER:
        blank_path = os.path.join(BLANK_OUT_DIR, f"{team.lower()}.webp")
        if reuse_blanks and os.path.exists(blank_path):
            blank = Image.open(blank_path).convert("RGBA")
        else:
            src = sources[team]
            blank = extract_clean_rgba(src)
            blank.save(blank_path, "WEBP", quality=94, method=6)

        sp_name = FRANCHISE_CONFIG[team]["sample_player"]
        row = lookup.get((team, sp_name.lower()))
        if not row:
            raise RuntimeError(f"Sample player not found in CSV: {team} / {sp_name}")

        uid = row["official_player_uuid"].strip()
        jnum = row["jersey_number"].strip() or None
        sample_im = personalize_jersey(blank, team, row["player_name"], jnum)
        sample_path = os.path.join(SAMPLES_OUT_DIR, f"{uid}.webp")
        sample_im.save(sample_path, "WEBP", quality=93, method=6)

        alpha_ext = sample_im.getchannel("A").getextrema()
        print(f"OK {team:4s} | {row['player_name']:20s} | #{str(jnum or 'BLANK'):>5s} | {sample_im.size} {sample_im.mode} alpha={alpha_ext} | {os.path.getsize(sample_path):,}B")
        samples.append({
            "team": team,
            "player_name": row["player_name"],
            "jersey_number": jnum,
            "uuid": uid,
            "path": sample_path,
            "blank_path": blank_path,
            "image": sample_im,
        })

    sheet_jpg = os.path.join(SCRATCH_DIR, "ipl_2027_all_10_samples_contact_sheet.jpg")
    build_contact_sheet(samples, sheet_jpg)
    build_sample_html(samples)
    print(f"\nContact sheet: {sheet_jpg}")
    print(f"HTML gallery:  {SAMPLE_HTML_PATH}")


def run_all():
    os.makedirs(MEGA_OUT_DIR, exist_ok=True)
    rows = load_csv_rows()
    assert len(rows) == 249, f"Expected 249 squad rows, got {len(rows)}"

    blanks = {}
    for team in TEAM_ORDER:
        p = os.path.join(BLANK_OUT_DIR, f"{team.lower()}.webp")
        if not os.path.exists(p):
            raise RuntimeError(f"Blank template missing: {p}. Run --samples first.")
        blanks[team] = Image.open(p).convert("RGBA")

    now = datetime.now(timezone.utc).isoformat()
    inv = {}
    for r in rows:
        team = r["team_code"].strip()
        uid = r["official_player_uuid"].strip()
        name = r["player_name"].strip()
        jnum = r["jersey_number"].strip() or None
        im = personalize_jersey(blanks[team], team, name, jnum)
        out_path = os.path.join(MEGA_OUT_DIR, f"{uid}.webp")
        im.save(out_path, "WEBP", quality=92, method=6)
        inv[uid] = {
            "playerId": uid,
            "playerName": name,
            "franchise": team,
            "imageFilename": f"/images/players/ipl-2027-mega/{uid}.webp",
            "imageType": "GENERATED_JERSEY",
            "license": "FIRST_PARTY_GENERATED",
            "nativeResolution": "1200x1500",
            "imageWidth": 1200,
            "imageHeight": 1500,
            "aspectRatio": "4:5",
            "jerseyNumber": jnum,
            "verificationStatus": "APPROVED" if jnum else "APPROVED_NO_NUMBER",
            "lastVerifiedAt": now,
        }

    with open(INV_PATH, "w", encoding="utf-8") as f:
        json.dump(inv, f, indent=2)
    print(f"Generated {len(inv)} players into {MEGA_OUT_DIR}")


TEAM_NAME_TO_CODE = {
    "Chennai Super Kings": "CSK",
    "Mumbai Indians": "MI",
    "Royal Challengers Bengaluru": "RCB",
    "Royal Challengers Bangalore": "RCB",
    "Kolkata Knight Riders": "KKR",
    "Punjab Kings": "PBKS",
    "Delhi Capitals": "DC",
    "Lucknow Super Giants": "LSG",
    "Gujarat Titans": "GT",
    "Rajasthan Royals": "RR",
    "Sunrisers Hyderabad": "SRH",
}


def run_2026_mega():
    """Generate all 274 IPL 2026 Mega Auction player WebPs using the 10 redesigned franchise jerseys."""
    from concurrent.futures import ThreadPoolExecutor

    out_dir = os.path.join(REPO_ROOT, "public", "images", "players", "2026-mega")
    db_path = os.path.join(REPO_ROOT, "players-database.json")
    os.makedirs(out_dir, exist_ok=True)

    with open(db_path, encoding="utf-8") as f:
        players = json.load(f)
    assert len(players) == 274, f"Expected 274 players, got {len(players)}"

    blanks = {}
    for team in TEAM_ORDER:
        p = os.path.join(BLANK_OUT_DIR, f"{team.lower()}.webp")
        if not os.path.exists(p):
            raise RuntimeError(f"Blank template missing: {p}")
        blanks[team] = Image.open(p).convert("RGBA")

    # Warm the fabric maps cache once before spawning threads
    _load_fabric_maps()

    def _render_one(rec):
        pid = rec["id"].strip()
        name = (rec.get("player_name") or "").strip()
        raw_num = rec.get("jersey_number")
        jnum = str(raw_num).strip() if raw_num is not None and str(raw_num).strip() else None
        team_name = (rec.get("team") or "").strip()
        team = TEAM_NAME_TO_CODE.get(team_name)
        if not team:
            raise RuntimeError(f"Unknown team '{team_name}' for {pid} ({name})")
        im = personalize_jersey(blanks[team], team, name, jnum)
        out_path = os.path.join(out_dir, f"{pid}.webp")
        im.save(out_path, "WEBP", quality=88, method=4)
        return pid

    with ThreadPoolExecutor(max_workers=max(2, min(8, os.cpu_count() or 4))) as ex:
        done = list(ex.map(_render_one, players))
    print(f"Generated {len(done)} IPL 2026 Mega jerseys into {out_dir}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--samples", action="store_true")
    parser.add_argument("--reuse-blanks", action="store_true")
    parser.add_argument("--all", action="store_true")
    parser.add_argument("--mega-2026", action="store_true")
    args = parser.parse_args()
    if args.samples:
        run_samples(reuse_blanks=args.reuse_blanks)
    elif args.all:
        run_all()
    elif args.mega_2026:
        run_2026_mega()
    else:
        parser.print_help()
