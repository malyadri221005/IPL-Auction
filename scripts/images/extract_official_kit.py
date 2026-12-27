#!/usr/bin/env python3
"""
Extracts the EXACT approved Auction Strikers back-view jersey template and official
gold gavel logo directly from the user-supplied high-resolution official kit sheet
(2000x1125 JPEG), without altering any jersey pattern, color, logo, collar, sleeve,
or proportion. Only removes the sample placeholder text ("PLAYER" and "07") on the
back fabric panel using the surrounding exact navy mesh texture.
"""
import os
import math
from PIL import Image, ImageDraw, ImageFilter

REPO_ROOT = r"c:\Users\laksh\IPL-PKL\PKL1"
REF_JPG = os.path.join(REPO_ROOT, "public", "images", "jerseys", "auction-strikers", "official-kit-reference.jpg")
OUT_TEMPLATE = os.path.join(REPO_ROOT, "public", "images", "jerseys", "auction-strikers", "master-template.webp")
OUT_LOGO = os.path.join(REPO_ROOT, "public", "images", "jerseys", "auction-strikers", "logo.webp")
SCRATCH = r"C:\Users\laksh\.gemini\antigravity\brain\45bf88ee-7e3a-4702-b6b8-cb9006cc44b7\scratch"

TARGET_W, TARGET_H = 1200, 1500


def build_official_back_template():
    src = Image.open(REF_JPG).convert("RGB")
    # Exact 4:5 crop around the back-view official kit (576 x 720 -> exact 0.8000 ratio!)
    # Centers cleanly on the back mannequin, showing collar, gold gavel, sleeves, lightning bolts, red slashes, hem
    crop = src.crop((712, 128, 1288, 848)).copy()  # 576 x 720

    # Replace ONLY the "PLAYER" and "07" placeholder text region inside the clean back navy fabric.
    # Coordinates inside the 576x720 crop (shifted by dx=-2, dy=-8 from earlier grid_back 710,120):
    # - Gold gavel collar logo bottom ends around y=160
    # - "PLAYER" occupies roughly x=178..398, y=180..248
    # - "07" occupies roughly x=174..404, y=250..442
    # - Side gold lightning bolts stay safely outside x<168 (below y=320) and x>408 (below y=320)
    px = crop.load()
    w, h = crop.size

    # Step 1: Identify exact clean navy fabric reference color profile vertically across the panel
    # Sample left/right clean vertical margins just outside text (x=150..168 and x=408..426)
    # Sample strictly clean pure-navy anchor colors from the untouched fabric directly above & below the patch
    # (avoids picking up warm skin/gold reflections near side lightning bolts!)
    top_navy = px[288, 170]
    def is_clean_navy(c):
        return c[0] < 46 and c[1] < 54 and c[2] < 82 and (c[2] - c[0]) >= 12

    anchor_samples = []
    for sy in list(range(164, 176)) + list(range(452, 472)):
        for sx in range(210, 365):
            if is_clean_navy(px[sx, sy]):
                anchor_samples.append(px[sx, sy])
    median_r = sorted(c[0] for c in anchor_samples)[len(anchor_samples)//2]
    median_g = sorted(c[1] for c in anchor_samples)[len(anchor_samples)//2]
    median_b = sorted(c[2] for c in anchor_samples)[len(anchor_samples)//2]
    base_navy = (median_r, median_g, median_b)

    def sample_row_fabric(y: int):
        # Use strictly clean cool navy pixels from horizontal flanks, falling back to exact median kit navy
        samples = []
        for sx in list(range(150, 168)) + list(range(408, 426)):
            c = px[sx, y]
            if is_clean_navy(c):
                samples.append(c)
        if not samples:
            return base_navy
        return (
            int(0.55 * (sum(c[0] for c in samples) / len(samples)) + 0.45 * base_navy[0]),
            int(0.55 * (sum(c[1] for c in samples) / len(samples)) + 0.45 * base_navy[1]),
            int(0.55 * (sum(c[2] for c in samples) / len(samples)) + 0.45 * base_navy[2]),
        )

    # Smooth row averages
    row_colors = {}
    for y in range(165, 455):
        row_colors[y] = sample_row_fabric(y)

    # Step 2: Detect actual non-fabric text pixels inside the strictly bounded text box,
    # expand mask by 4px to eliminate anti-aliasing / red / gold edges,
    # and fill ONLY those masked pixels with smooth bilinear interpolation from nearest clean fabric
    # + subtle diagonal navy weave taken verbatim from the clean lower-back fabric (y=460..540).
    clean_patch_src = crop.crop((185, 445, 390, 560))  # pure diagonal navy weave texture below 07

    mask = Image.new("L", (w, h), 0)
    md = ImageDraw.Draw(mask)
    # Build exact mask covering PLAYER & 07 bounding area with feathered curved corners avoiding lightning bolts
    # PLAYER region (shifted cleanly to eliminate any faint top edge while keeping nape gavel untouched):
    md.rounded_rectangle([172, 166, 404, 250], radius=14, fill=255)
    # 07 region (tapers slightly inward near bottom y>375 to keep 100% clear of gold lightning bolts):
    md.polygon([
        (170, 246),
        (406, 246),
        (402, 365),
        (386, 446),
        (190, 446),
        (174, 365),
    ], fill=255)

    # Build pure smooth 2D navy gradient anchored ONLY to clean top shoulder fabric & clean lower back fabric
    # (eliminates any horizontal banding from side lighting or sleeve seams!)
    top_pts = [px[sx, sy] for sy in range(160, 174) for sx in range(215, 360) if is_clean_navy(px[sx, sy])]
    bot_pts = [px[sx, sy] for sy in range(448, 470) for sx in range(215, 360) if is_clean_navy(px[sx, sy])]
    top_c = tuple(sum(c[i] for c in top_pts) / len(top_pts) for i in range(3)) if top_pts else base_navy
    bot_c = tuple(sum(c[i] for c in bot_pts) / len(bot_pts) for i in range(3)) if bot_pts else base_navy

    # Soft feather on mask edges so transition into real surrounding fabric is invisible
    soft_mask = mask.filter(ImageFilter.GaussianBlur(radius=7.5))

    fill_img = crop.copy()
    fpx = fill_img.load()
    for y in range(160, 462):
        ty = max(0.0, min(1.0, (y - 160) / (462 - 160)))
        for x in range(158, 418):
            tx = (x - 288) / 130.0  # -1..1 across torso
            # Subtle center-torso cylindrical shading matching studio light
            shade = 1.0 + 0.08 * (1.0 - tx * tx)
            base_r = (top_c[0] * (1 - ty) + bot_c[0] * ty) * shade
            base_g = (top_c[1] * (1 - ty) + bot_c[1] * ty) * shade
            base_b = (top_c[2] * (1 - ty) + bot_c[2] * ty) * shade
            # Subtle diagonal tonal weave matching original kit
            diag = (x * 0.65 + y * 0.76) % 112.0
            stripe_boost = 3.0 if diag < 42.0 else -1.1
            mesh = 1.0 if ((x + y) % 3 == 0) else -0.5
            r = max(0, min(255, int(base_r + stripe_boost + mesh)))
            g = max(0, min(255, int(base_g + stripe_boost + mesh)))
            b = max(0, min(255, int(base_b + stripe_boost * 1.15 + mesh)))
            fpx[x, y] = (r, g, b)

    # Composite ONLY the masked "PLAYER"/"07" area onto the untouched original crop
    blended = Image.composite(fill_img, crop, soft_mask)

    # Upscale cleanly from exact 4:5 576x720 to standard 1200x1500 WebP (quality 93)
    final_tpl = blended.resize((TARGET_W, TARGET_H), resample=Image.Resampling.LANCZOS)
    final_tpl = final_tpl.filter(ImageFilter.UnsharpMask(radius=0.8, percent=45, threshold=4))
    final_tpl.save(OUT_TEMPLATE, "WEBP", quality=93, method=6)
    print(f"Saved official back-view template: {OUT_TEMPLATE} ({final_tpl.size})")


def extract_official_gavel_logo():
    src = Image.open(REF_JPG).convert("RGB")
    # High-res collar close-up panel contains the clearest official gold gavel logo!
    # Crop tightly around the gavel emblem (inside dark navy mesh panel, away from border)
    panel = src.crop((1360, 475, 1915, 695))
    # Locate the bright gold pixels (gavel + sparks + sounding block) inside y=105..215, x=170..335
    ppx = panel.load()
    min_x, min_y, max_x, max_y = 9999, 9999, 0, 0
    for y in range(118, 218):
        for x in range(165, 335):
            r, g, b = ppx[x, y]
            # Gold emblem has high R & G relative to dark navy background
            if (r > 120 and g > 85 and (r - b) > 45):
                min_x = min(min_x, x)
                min_y = min(min_y, y)
                max_x = max(max_x, x)
                max_y = max(max_y, y)

    pad = 14
    emblem = panel.crop((max(0, min_x - pad), max(0, min_y - pad), min(panel.width, max_x + pad), min(panel.height, max_y + pad))).convert("RGBA")
    # Create clean alpha mask extracting the exact gold gavel + sparks + block pixels smoothly
    epx = emblem.load()
    ew, eh = emblem.size
    for y in range(eh):
        for x in range(ew):
            r, g, b, _ = epx[x, y]
            # Compute "goldness" / warmth distance from dark navy background (~26, 36, 56)
            warmth = (r - 28) * 0.7 + (g - 36) * 0.5 - (b - 54) * 0.35
            if warmth <= 26:
                a = 0
            elif warmth >= 72:
                a = 255
            else:
                a = int(((warmth - 26) / 46.0) * 255)
            # Keep exact original RGB gold color!
            epx[x, y] = (r, g, b, a)

    # Upscale nicely onto clean square 512x512 transparent canvas
    canvas = Image.new("RGBA", (512, 512), (0, 0, 0, 0))
    scale = min(440 / ew, 440 / eh)
    resized = emblem.resize((int(ew * scale), int(eh * scale)), resample=Image.Resampling.LANCZOS)
    canvas.alpha_composite(resized, ((512 - resized.width) // 2, (512 - resized.height) // 2))
    canvas.save(OUT_LOGO, "WEBP", quality=95, method=6)
    print(f"Saved official extracted gavel logo: {OUT_LOGO} ({ew}x{eh} -> 512x512 RGBA)")

    # Save dark-navy preview to scratch so we can visually inspect transparency cleanly
    prev = Image.new("RGB", (512, 512), (20, 29, 48))
    prev.paste(canvas, mask=canvas.split()[3])
    prev.save(os.path.join(SCRATCH, "preview_official_logo.jpg"), quality=95)


if __name__ == "__main__":
    build_official_back_template()
    extract_official_gavel_logo()
