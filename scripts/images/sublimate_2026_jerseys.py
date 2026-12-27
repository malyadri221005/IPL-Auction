#!/usr/bin/env python3
"""
IPL 2026 Photorealistic Match-Jersey Sublimation Engine
-------------------------------------------------------
Produces 10 authentic, DSLR-studio-realistic, isolated, transparent RGBA
1200x1500 (4:5) WebP back-view cricket jerseys matching the user's Sportstar
IPL 2026 reference sheet — ZERO logos, crests, sponsors, or synthetic CG look.

Key realism upgrades over flat 2D compositing:
  1. Real 3D cylindrical torso UV mapping (stripes, dividers, and side panels
     curve organically around the chest, waist taper, and ribs).
  2. Cloth-crease normal displacement field derived from the real garment's
     fold gradients (every stripe, piping line, and heat-pressed vinyl print
     bends naturally over real shirt wrinkles and folds).
  3. Authentic matte-polyester physical dyes (calibrated realistic saturation,
     soft DSLR highlight roll-off, subtle photographic micro-grain).
  4. Real optical lens MTF softness matching the studio base photograph so zero
     razor-sharp vector edges scream "digital overlay".
  5. Exports displacement & fabric lighting maps (.npz) so player names & numbers
     are heat-pressed *into* the real fabric instead of floating flat on top.
"""
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
BASE_CSK_PATH = os.path.join(
    REPO_ROOT, "_backups", "jerseys-before-2026-ref-redesign", "blanks", "csk.webp"
)
OUT_DIR = os.path.join(REPO_ROOT, "public", "images", "jerseys", "ipl-2027")
FABRIC_CACHE_PATH = os.path.join(OUT_DIR, "_fabric_maps.npz")

TW, TH = 1200, 1500
SW, SH = TW * 2, TH * 2
CX = 599


# ---------------------------------------------------------------------------
# 1. Extract clean real-world fabric lighting, weave, seam & displacement maps
# ---------------------------------------------------------------------------
def extract_fabric_maps(base_path: str):
    im = Image.open(base_path).convert("RGBA")
    rgb = np.array(im.convert("RGB"), dtype=np.float32) / 255.0
    alpha_u8 = np.array(im.getchannel("A"), dtype=np.uint8)
    fg = alpha_u8 > 16

    lum = 0.2126 * rgb[:, :, 0] + 0.7152 * rgb[:, :, 1] + 0.0722 * rgb[:, :, 2]

    # Identify original blue panels (collar, cuffs, narrow waist flank accents)
    blue_dom = (rgb[:, :, 2] - rgb[:, :, 0]) > 0.10
    is_blue = blue_dom & fg
    is_yellow = (~blue_dom) & fg

    yy, xx = np.mgrid[0:TH, 0:TW]
    inner_zone = (yy >= 132) & (yy <= 172) & (xx >= 485) & (xx <= 712)
    dark_collar = inner_zone & fg & (lum < 0.20)
    inner_collar_mask = ndimage.gaussian_filter(dark_collar.astype(np.float32), sigma=0.8)

    norm_lum = np.ones_like(lum)
    if np.any(is_yellow):
        med_y = float(np.median(lum[is_yellow]))
        norm_lum[is_yellow] = lum[is_yellow] / max(med_y, 0.20)
    if np.any(is_blue):
        med_b = float(np.median(lum[is_blue]))
        ratio_b = lum[is_blue] / max(med_b, 0.12)
        norm_lum[is_blue] = np.clip(0.88 * ratio_b + 0.12, 0.56, 1.14)

    # Smooth hard albedo transition edges between old blue & yellow
    blue_edge = (
        ndimage.binary_dilation(is_blue, iterations=4)
        ^ ndimage.binary_erosion(is_blue, iterations=4)
    ) & fg
    if np.any(blue_edge):
        sm_edge = ndimage.gaussian_filter(norm_lum, sigma=3.5)
        edge_w = ndimage.gaussian_filter(blue_edge.astype(np.float32), sigma=2.0)
        norm_lum = edge_w * sm_edge + (1.0 - edge_w) * norm_lum

    # Clean old CSK blue waist-flank panel & diagonal white pinstripe ghosts
    flank_zone = ((xx < 385) | (xx > 813)) & (yy >= 620) & (yy <= 1225) & fg
    if np.any(flank_zone):
        flank_w = ndimage.gaussian_filter(flank_zone.astype(np.float32), sigma=5.0) * fg.astype(np.float32)
        flank_clean = ndimage.gaussian_filter(np.clip(norm_lum, 0.72, 1.01), sigma=11.0)
        norm_lum = flank_w * flank_clean + (1.0 - flank_w) * norm_lum

    # Remove old subtle amber hem triangles while keeping real double-needle hem stitch
    hem_zone = np.clip((yy - 1070.0) / 80.0, 0.0, 1.0) * fg.astype(np.float32)
    broad_hem = ndimage.gaussian_filter(norm_lum, sigma=18.0)
    micro_hem = norm_lum - ndimage.gaussian_filter(norm_lum, sigma=1.6)
    stitch_keep = np.clip((yy - 1316.0) / 16.0, 0.0, 1.0)
    hem_blend = hem_zone * (1.0 - 0.80 * stitch_keep)
    norm_lum = hem_blend * (broad_hem + micro_hem * 0.88) + (1.0 - hem_blend) * norm_lum

    # Masked blur so pure-white exterior never bleeds halo brightness inward
    fg_f = fg.astype(np.float32)
    w_blur = np.maximum(ndimage.gaussian_filter(fg_f, sigma=1.5), 1e-5)
    base_smooth = np.where(fg, ndimage.gaussian_filter(norm_lum * fg_f, sigma=1.5) / w_blur, 1.0)

    weave = np.where(fg, norm_lum - base_smooth, 0.0)
    if np.any(flank_zone):
        weave = np.where(flank_zone, np.clip(weave, -0.022, 0.022), weave)
    weave = np.clip(weave, -0.068, 0.068)

    shade = np.clip(base_smooth, 0.56, 1.11)

    # Real ribbed-knit vertical groove map for collar & sleeve cuffs
    knit_rib = (np.sin(xx * 2.0 * np.pi / 4.2) * 0.028).astype(np.float32)
    collar_rib_zone = (yy >= 120) & (yy <= 212) & (xx >= 400) & (xx <= 798) & fg
    cuff_rib_zone = (yy >= 585) & (yy <= 718) & ((xx <= 300) | (xx >= 898)) & fg
    rib_mask = ndimage.gaussian_filter((collar_rib_zone | cuff_rib_zone).astype(np.float32), sigma=1.2)
    weave = weave + knit_rib * rib_mask

    # Real 3D garment fold displacement field derived from mid-frequency shading slopes
    fold_field = ndimage.gaussian_filter(shade, sigma=6.5)
    dy_f, dx_f = np.gradient(fold_field)
    # Also add subtle natural torso edge wrap curvature (computed row-by-row from silhouette width)
    torso_xl = np.full(TH, 303.0, dtype=np.float32)
    torso_xr = np.full(TH, 895.0, dtype=np.float32)
    for y in range(625, 1365):
        row = np.where(alpha_u8[y] > 128)[0]
        if len(row):
            # Ignore stray sleeve tips at y < 705
            mid = row[(row >= 260) & (row <= 940)]
            if len(mid) > 100:
                torso_xl[y] = float(mid.min())
                torso_xr[y] = float(mid.max())
    torso_xl = ndimage.gaussian_filter1d(torso_xl, sigma=18.0)
    torso_xr = ndimage.gaussian_filter1d(torso_xr, sigma=18.0)
    half_w = np.maximum((torso_xr - torso_xl) * 0.5, 180.0)[:, None]
    row_cx = ((torso_xl + torso_xr) * 0.5)[:, None]

    # Normalized cylindrical coordinate u in [-1, 1] across the torso
    nx = np.clip((xx - row_cx) / half_w, -1.0, 1.0)
    # Subtle realistic outward cylindrical foreshortening (stripes compress gently near waist edges)
    cyl_dx = (nx - np.arcsin(nx) / (np.pi * 0.5)) * half_w * 0.42
    # Mild bow downward near center of back (real round athletic torso!)
    # Stronger across mid/lower torso, gentler near shoulders
    y_bow_weight = np.clip((yy - 260.0) / 600.0, 0.0, 1.0)
    cyl_dy = -14.0 * (1.0 - nx * nx) * y_bow_weight

    # Combine real cloth fold crease warp + cylindrical torso curvature
    disp_x = np.clip(dx_f * 210.0 + cyl_dx * 0.34, -26.0, 26.0).astype(np.float32)
    disp_y = np.clip(dy_f * 185.0 + cyl_dy * 0.48, -22.0, 22.0).astype(np.float32)
    # Mask displacement softly away from collar/exterior so silhouette edges never pull
    inner_safe = ndimage.distance_transform_edt(fg)
    safe_w = np.clip((inner_safe - 4.0) / 14.0, 0.0, 1.0).astype(np.float32)
    # Also keep collar crisp without large vertical shift
    collar_damp = np.clip((yy - 185.0) / 55.0, 0.15, 1.0).astype(np.float32)
    disp_x = disp_x * safe_w * collar_damp
    disp_y = disp_y * safe_w * collar_damp

    # Save lightweight fold/lighting cache for heat-pressed vinyl typography integration
    np.savez_compressed(
        FABRIC_CACHE_PATH,
        alpha_u8=alpha_u8,
        shade=shade.astype(np.float32),
        weave=weave.astype(np.float32),
        disp_x=disp_x,
        disp_y=disp_y,
    )
    return alpha_u8, shade, weave, inner_collar_mask, disp_x, disp_y


def warp_image_rgba(im_1x: Image.Image, disp_x: np.ndarray, disp_y: np.ndarray, strength: float = 1.0) -> Image.Image:
    """Bilinearly warps an RGBA image over the real jersey folds & torso curvature."""
    arr = np.array(im_1x.convert("RGBA"), dtype=np.float32)
    yy, xx = np.mgrid[0:TH, 0:TW].astype(np.float32)
    sy = np.clip(yy + disp_y * strength, 0.0, TH - 1.0)
    sx = np.clip(xx + disp_x * strength, 0.0, TW - 1.0)
    out = np.empty_like(arr)
    for c in range(4):
        out[:, :, c] = ndimage.map_coordinates(arr[:, :, c], [sy, sx], order=1, mode="nearest")
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), mode="RGBA")


# ---------------------------------------------------------------------------
# 2. Geometric garment region helpers (at 2x supersampling)
# ---------------------------------------------------------------------------
def S(pts):
    return [(int(round(x * 2)), int(round(y * 2))) for x, y in pts]


def curve_quad(p0, p1, p2, n=44):
    pts = []
    for i in range(n + 1):
        t = i / n
        x = (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t ** 2 * p2[0]
        y = (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t ** 2 * p2[1]
        pts.append((x, y))
    return pts


def mirror_pts(pts):
    return [(2 * CX - x, y) for x, y in pts]


def poly_mask(pts, blur=0.8):
    m = Image.new("L", (SW, SH), 0)
    ImageDraw.Draw(m).polygon(S(pts), fill=255)
    if blur > 0:
        m = m.filter(ImageFilter.GaussianBlur(blur))
    return m


def collar_band_mask(top_off=0, bot_off=0):
    top = curve_quad((415, 118 + top_off), (CX, 166 + top_off), (783, 118 + top_off))
    bot = list(reversed(curve_quad((400, 174 + bot_off), (CX, 212 + bot_off), (798, 174 + bot_off))))
    return poly_mask(top + bot, blur=0.9)


def left_cuff_mask(y_shift=0, thickness=42):
    top = curve_quad((76, 594 + y_shift), (178, 646 + y_shift), (294, 666 + y_shift))
    bot = list(reversed(curve_quad((76, 594 + y_shift + thickness), (178, 646 + y_shift + thickness), (294, 666 + y_shift + thickness))))
    return poly_mask(top + bot, blur=0.9)


def right_cuff_mask(y_shift=0, thickness=42):
    top = curve_quad((1122, 594 + y_shift), (1020, 646 + y_shift), (904, 666 + y_shift))
    bot = list(reversed(curve_quad((1122, 594 + y_shift + thickness), (1020, 646 + y_shift + thickness), (904, 666 + y_shift + thickness))))
    return poly_mask(top + bot, blur=0.9)


def raglan_sleeves_mask(blur=1.0):
    left_pts = (
        [(40, 115), (455, 115)]
        + curve_quad((455, 165), (355, 295), (303, 625))
        + [(303, 730), (40, 730)]
    )
    m = Image.new("L", (SW, SH), 0)
    d = ImageDraw.Draw(m)
    d.polygon(S(left_pts), fill=255)
    d.polygon(S(mirror_pts(left_pts)), fill=255)
    if blur > 0:
        m = m.filter(ImageFilter.GaussianBlur(blur))
    return m


def draw_curve(draw, pts, fill, width=6):
    draw.line(S(pts), fill=fill, width=int(round(width * 2)), joint="curve")


def fill_solid(im: Image.Image, color, mask: Image.Image):
    layer = Image.new("RGBA", im.size, color if len(color) == 4 else color + (255,))
    im.paste(layer, (0, 0), mask)


def linear_gradient_rgba(size, color_top, color_bot, y0=0.0, y1=1.0):
    w, h = size
    ys = np.linspace(0.0, 1.0, h, dtype=np.float32)
    t = np.clip((ys - y0) / max(y1 - y0, 1e-4), 0.0, 1.0)[:, None]
    ct = np.array(color_top, dtype=np.float32)
    cb = np.array(color_bot, dtype=np.float32)
    row = (ct[None, :] * (1.0 - t) + cb[None, :] * t).astype(np.uint8)
    arr = np.broadcast_to(row[:, None, :], (h, w, len(color_top))).copy()
    return Image.fromarray(arr, mode="RGBA" if len(color_top) == 4 else "RGB")


def add_subtle_weave_print(im: Image.Image, color_light, color_dark, pitch=40, alpha=0.055):
    """Very restrained dye-sublimated tonal micro-pattern (real shirts stay subtle, not noisy CG)."""
    ov = Image.new("RGBA", (SW, SH), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    cl, cd = color_light[:3], color_dark[:3]
    p = pitch * 2
    for y in range(-p, SH + p, p):
        for x in range(0, SW + p, p * 2):
            pts = [(x, y), (x + p, y - p // 2), (x + p * 2, y)]
            d.line(pts, fill=cl + (int(255 * alpha),), width=8)
            pts2 = [(x, y + p // 2), (x + p, y), (x + p * 2, y + p // 2)]
            d.line(pts2, fill=cd + (int(255 * alpha * 0.7),), width=5)
    im.alpha_composite(ov.filter(ImageFilter.GaussianBlur(1.4)))


def add_subtle_diagonal_dye(im: Image.Image, color_a, color_b, step=38, alpha_a=0.06, alpha_b=0.05):
    ov = Image.new("RGBA", (SW, SH), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    ca, cb = color_a[:3], color_b[:3]
    s = step * 2
    for k in range(-SH, SW + SH, s):
        d.line([(k, 0), (k - int(SH * 0.52), SH)], fill=ca + (int(255 * alpha_a),), width=s // 3)
        d.line([(k + s // 2, 0), (k + s // 2 - int(SH * 0.52), SH)], fill=cb + (int(255 * alpha_b),), width=max(4, s // 7))
    im.alpha_composite(ov.filter(ImageFilter.GaussianBlur(1.5)))


def add_cuff_stripes(im: Image.Image, stripes):
    for y_sh, th, col in stripes:
        fill_solid(im, col, left_cuff_mask(y_sh, th))
        fill_solid(im, col, right_cuff_mask(y_sh, th))


def add_collar_trim(im: Image.Image, bands):
    for to, bo, col in bands:
        fill_solid(im, col, collar_band_mask(to, bo))


def add_matte_trim_separator(im: Image.Image, pts, dark_col, hi_col=None, w=4):
    d = ImageDraw.Draw(im)
    draw_curve(d, pts, dark_col, width=w)
    draw_curve(d, mirror_pts(pts), dark_col, width=w)
    if hi_col:
        pts_off = [(x + 2, y + 2) for x, y in pts]
        draw_curve(d, pts_off, hi_col, width=max(1.5, w * 0.42))
        draw_curve(d, mirror_pts(pts_off), hi_col, width=max(1.5, w * 0.42))


# ---------------------------------------------------------------------------
# 3. Authentic Matte-Polyester Dye Designers (calibrated DSLR colors!)
# ---------------------------------------------------------------------------
def design_csk():
    # Authentic photographed CSK match yellow (warm natural canary dye, not neon RGB!)
    im = linear_gradient_rgba((SW, SH), (236, 198, 32, 255), (224, 182, 22, 255), 0.1, 0.92)
    add_subtle_weave_print(im, (250, 226, 108), (186, 146, 12), pitch=32, alpha=0.055)

    # Very subtle warm amber dye tonal wave on lower flanks (sublimated, soft-edged)
    ov = Image.new("RGBA", (SW, SH), (0, 0, 0, 0))
    od = ImageDraw.Draw(ov)
    for i, off in enumerate(range(0, 180, 32)):
        poly = [(285, 1030 + off), (435 - i * 16, 1275 + off // 2), (470 - i * 16, 1275 + off // 2), (285, 995 + off)]
        od.polygon(S(poly), fill=(196, 144, 10, 44))
        od.polygon(S(mirror_pts(poly)), fill=(196, 144, 10, 44))
    im.alpha_composite(ov.filter(ImageFilter.GaussianBlur(10)))

    # Subtle authentic matte navy-slate shoulder stripes & slim waist flash
    navy = (22, 48, 96, 255)
    teal_navy = (16, 62, 78, 255)
    sh_l = curve_quad((462, 178), (345, 232), (225, 294))
    add_matte_trim_separator(im, sh_l, navy, teal_navy, w=7)

    d = ImageDraw.Draw(im)
    fl_l = [(290, 825), (314, 868), (306, 1095), (284, 1140), (280, 845)]
    d.polygon(S(fl_l), fill=(24, 52, 102, 230))
    d.polygon(S(mirror_pts(fl_l)), fill=(24, 52, 102, 230))

    add_collar_trim(im, [
        (0, 0, (232, 194, 30, 255)),
        (15, -24, navy),
        (26, -20, (236, 198, 34, 255)),
    ])
    add_cuff_stripes(im, [
        (0, 48, (232, 192, 28, 255)),
        (10, 10, navy),
        (25, 6, teal_navy),
    ])
    return im, True


def design_dc():
    # Authentic stadium royal blue + deep matte crimson lower burst (soft organic dye blend!)
    im = linear_gradient_rgba((SW, SH), (22, 74, 168, 255), (18, 56, 138, 255), 0.1, 0.72)
    add_subtle_weave_print(im, (68, 126, 224), (10, 32, 92), pitch=38, alpha=0.055)

    # Rich matte crimson gradient rising from hem
    red_grad = linear_gradient_rgba((SW, SH), (192, 32, 52, 0), (168, 24, 42, 255), 0.56, 0.89)
    im.alpha_composite(red_grad)

    # Softer, organic sublimated claw streaks (slightly blurred like real dye-sublimation!)
    ov = Image.new("RGBA", (SW, SH), (0, 0, 0, 0))
    od = ImageDraw.Draw(ov)
    origin_y = 1415
    for tx, ty, wb, col in [
        (332, 835, 42, (196, 30, 50, 200)),
        (388, 775, 24, (206, 42, 62, 175)),
        (424, 865, 34, (176, 24, 44, 195)),
        (476, 840, 22, (202, 38, 58, 165)),
        (518, 930, 30, (186, 28, 48, 185)),
        (562, 895, 18, (204, 44, 62, 155)),
        (599, 955, 26, (192, 30, 50, 175)),
    ]:
        bx = tx + (CX - tx) * 0.65
        poly = [(bx - wb, origin_y), (tx, ty), (tx + 12, ty + 20), (bx + wb * 0.5, origin_y)]
        od.polygon(S(poly), fill=col)
        if tx != CX:
            od.polygon(S(mirror_pts(poly)), fill=col)
    for tx, ty, wb in [(355, 1185, 14), (455, 1170, 12), (555, 1215, 10)]:
        poly = [(tx - wb, 1385), (tx + 28, ty), (tx + wb + 4, 1385)]
        od.polygon(S(poly), fill=(20, 58, 144, 140))
        od.polygon(S(mirror_pts(poly)), fill=(20, 58, 144, 140))
    im.alpha_composite(ov.filter(ImageFilter.GaussianBlur(4.2)))

    sh_l = curve_quad((462, 178), (345, 232), (225, 294))
    add_matte_trim_separator(im, sh_l, (192, 32, 52, 255), w=5.5)

    add_collar_trim(im, [
        (0, 0, (20, 62, 148, 255)),
        (10, -24, (192, 32, 52, 255)),
        (26, -16, (18, 54, 136, 255)),
    ])
    add_cuff_stripes(im, [
        (0, 48, (188, 30, 48, 255)),
        (12, 10, (18, 56, 142, 255)),
        (24, 4, (228, 230, 234, 225)),
    ])
    return im, True


def design_gt():
    # Real photographed matte dark slate-navy (never dead flat black!) + muted brushed gold side rays
    im = linear_gradient_rgba((SW, SH), (28, 37, 56, 255), (20, 28, 44, 255), 0.1, 0.92)
    add_subtle_diagonal_dye(im, (46, 58, 82), (12, 18, 30), step=32, alpha_a=0.09, alpha_b=0.08)

    # Brushed muted antique gold (matte metallic foil feel, NOT neon yellow polygons)
    ov = Image.new("RGBA", (SW, SH), (0, 0, 0, 0))
    od = ImageDraw.Draw(ov)
    gold_hi = (204, 174, 98, 230)
    gold_mid = (176, 144, 70, 225)
    gold_deep = (128, 100, 44, 210)
    for poly, col in [
        ([(282, 1190), (348, 795), (368, 820), (308, 1215)], gold_mid),
        ([(286, 1130), (378, 855), (390, 882), (312, 1150)], gold_hi),
        ([(290, 1065), (332, 745), (344, 770), (305, 1085)], gold_hi),
        ([(288, 1255), (408, 925), (420, 950), (316, 1280)], gold_deep),
        ([(294, 1300), (440, 1025), (450, 1046), (326, 1312)], gold_mid),
        ([(284, 1325), (388, 1085), (398, 1106), (310, 1335)], gold_hi),
    ]:
        od.polygon(S(poly), fill=col)
        od.polygon(S(mirror_pts(poly)), fill=col)
    # Soft natural foil blend & slight fade toward upper tips
    im.alpha_composite(ov.filter(ImageFilter.GaussianBlur(1.4)))

    sh_l = curve_quad((462, 178), (345, 232), (225, 294))
    add_matte_trim_separator(im, sh_l, gold_mid, w=3.8)

    add_collar_trim(im, [
        (0, 0, (22, 30, 46, 255)),
        (12, -30, gold_mid),
        (19, -22, (22, 30, 46, 255)),
    ])
    add_cuff_stripes(im, [
        (0, 48, (20, 27, 42, 255)),
        (8, 8, gold_hi),
        (22, 4, gold_deep),
    ])
    return im, True


def design_kkr():
    # Authentic matte royal plum-purple + restrained jacquard + brushed antique-gold waist bands
    im = linear_gradient_rgba((SW, SH), (72, 36, 114, 255), (54, 24, 90, 255), 0.1, 0.92)

    ov = Image.new("RGBA", (SW, SH), (0, 0, 0, 0))
    od = ImageDraw.Draw(ov)
    for x in range(180, 1020, 52):
        od.rectangle(S([(x, 120), (x + 24, 1400)]), fill=(96, 52, 146, 28))
    im.alpha_composite(ov.filter(ImageFilter.GaussianBlur(2.0)))
    add_subtle_weave_print(im, (116, 70, 168), (38, 14, 68), pitch=34, alpha=0.055)

    gold_main = (198, 162, 74, 240)
    gold_hi = (218, 188, 108, 220)
    d = ImageDraw.Draw(im)
    band_l = curve_quad((304, 625), (344, 920), (310, 1345))
    band_l_in = list(reversed(curve_quad((334, 648), (376, 925), (346, 1345))))
    d.polygon(S(band_l + band_l_in), fill=gold_main)
    d.polygon(S(mirror_pts(band_l + band_l_in)), fill=gold_main)
    pin_l = curve_quad((348, 672), (388, 928), (360, 1342))
    draw_curve(d, pin_l, gold_hi, width=3)
    draw_curve(d, mirror_pts(pin_l), gold_hi, width=3)

    sh_l = curve_quad((462, 178), (348, 232), (222, 298))
    add_matte_trim_separator(im, sh_l, gold_main, gold_hi, w=5.5)

    add_collar_trim(im, [
        (0, 0, (56, 26, 92, 255)),
        (10, -28, gold_main),
        (19, -20, (56, 26, 92, 255)),
        (28, -16, gold_hi),
    ])
    add_cuff_stripes(im, [
        (0, 48, (56, 26, 92, 255)),
        (8, 10, gold_main),
        (22, 6, (232, 230, 226, 225)),
        (32, 6, gold_main),
    ])
    return im, True


def design_lsg():
    # Authentic Sportstar 2026 LSG — Deep navy & matte scarlet vertical stripes
    # (cylindrically warped over torso & folds!), solid matte red sleeves, navy-red-gold cuffs/collar!
    deep_blue = (22, 46, 98, 255)
    bright_red = (196, 36, 46, 255)
    gold = (196, 162, 74, 220)
    gold_pin = (206, 176, 92, 155)

    im = Image.new("RGBA", (SW, SH), deep_blue)
    d = ImageDraw.Draw(im)

    sw = 66
    for idx in range(-8, 9):
        x0 = CX - sw / 2.0 + idx * sw
        x1 = x0 + sw
        col = deep_blue if (idx % 2 == 0) else bright_red
        d.rectangle(S([(x0, 100), (x1, 1420)]), fill=col)
        # Restraint makes it look real: razor-thin muted gold pinstripe separating stripes
        d.line(S([(x0, 120), (x0, 1400)]), fill=gold_pin, width=3)

    add_subtle_weave_print(im, (232, 232, 236), (14, 24, 52), pitch=32, alpha=0.032)

    # Solid matte scarlet red sleeves cleanly meeting collar-to-shoulder seam
    slv_left = (
        [(40, 120), (470, 120), (466, 178)]
        + curve_quad((466, 178), (345, 232), (242, 286))
        + curve_quad((242, 286), (275, 445), (303, 628))
        + [(303, 730), (40, 730)]
    )
    slv_mask = Image.new("L", (SW, SH), 0)
    sd = ImageDraw.Draw(slv_mask)
    sd.polygon(S(slv_left), fill=255)
    sd.polygon(S(mirror_pts(slv_left)), fill=255)
    slv_mask = slv_mask.filter(ImageFilter.GaussianBlur(1.1))
    slv_layer = Image.new("RGBA", (SW, SH), bright_red)
    add_subtle_diagonal_dye(slv_layer, (226, 72, 78), (156, 20, 28), step=28, alpha_a=0.055, alpha_b=0.055)
    im.paste(slv_layer, (0, 0), slv_mask)

    sh_l = curve_quad((462, 178), (345, 232), (225, 294))
    add_matte_trim_separator(im, sh_l, deep_blue, gold, w=8.5)
    arm_l = curve_quad((242, 286), (275, 445), (303, 628))
    add_matte_trim_separator(im, arm_l, deep_blue, gold_pin, w=6.5)

    d = ImageDraw.Draw(im)
    ins_l = [(86, 560), (200, 616), (294, 636), (294, 668), (82, 598)]
    d.polygon(S(ins_l), fill=deep_blue)
    d.polygon(S(mirror_pts(ins_l)), fill=deep_blue)

    add_collar_trim(im, [
        (0, 0, deep_blue),
        (11, -26, bright_red),
        (22, -20, gold),
        (27, -14, deep_blue),
    ])
    add_cuff_stripes(im, [
        (0, 50, deep_blue),
        (6, 5, gold),
        (18, 12, bright_red),
        (34, 5, gold),
    ])
    return im, True


def design_mi():
    # Authentic stadium cobalt royal blue + subtle woven stripes + muted gold piping
    im = linear_gradient_rgba((SW, SH), (24, 88, 178, 255), (20, 68, 148, 255), 0.1, 0.92)

    ov = Image.new("RGBA", (SW, SH), (0, 0, 0, 0))
    od = ImageDraw.Draw(ov)
    for x in range(200, 1000, 58):
        od.rectangle(S([(x, 150), (x + 24, 1400)]), fill=(62, 132, 218, 28))
    im.alpha_composite(ov.filter(ImageFilter.GaussianBlur(2.0)))
    add_subtle_weave_print(im, (82, 148, 224), (12, 42, 104), pitch=36, alpha=0.05)

    gold = (196, 162, 74, 235)
    navy = (18, 38, 86, 255)
    d = ImageDraw.Draw(im)

    yoke_l = [(452, 145), (218, 260), (242, 304), (470, 194)]
    d.polygon(S(yoke_l), fill=navy)
    d.polygon(S(mirror_pts(yoke_l)), fill=navy)
    sh_l = curve_quad((468, 186), (348, 240), (236, 300))
    add_matte_trim_separator(im, sh_l, gold, w=4)

    fl_l = [(286, 650), (322, 675), (318, 1345), (278, 1345)]
    d.polygon(S(fl_l), fill=navy)
    d.polygon(S(mirror_pts(fl_l)), fill=navy)
    fl_pipe = curve_quad((323, 675), (340, 960), (320, 1345))
    draw_curve(d, fl_pipe, gold, width=3)
    draw_curve(d, mirror_pts(fl_pipe), gold, width=3)

    add_collar_trim(im, [
        (0, 0, navy),
        (6, -32, gold),
        (13, -24, navy),
    ])
    add_cuff_stripes(im, [
        (0, 48, navy),
        (6, 6, gold),
        (17, 9, (230, 232, 236, 230)),
        (30, 5, gold),
    ])
    return im, True


def design_pbks():
    # Authentic matte match-scarlet red torso + stadium royal-blue raglan shoulders & sleeves
    # + clean red-and-blue collar & red cuff borders!
    match_red = (198, 34, 44, 255)
    deep_red = (166, 24, 34, 255)
    royal_blue = (24, 72, 156, 255)
    deep_blue = (16, 48, 114, 255)
    soft_white = (228, 232, 238, 220)

    im = linear_gradient_rgba((SW, SH), match_red, (182, 28, 38, 255), 0.12, 0.92)
    add_subtle_diagonal_dye(im, (226, 72, 80), deep_red, step=34, alpha_a=0.06, alpha_b=0.065)
    add_subtle_weave_print(im, (232, 82, 90), (144, 18, 26), pitch=40, alpha=0.04)

    raglan_mask = raglan_sleeves_mask(blur=1.2)
    blue_layer = linear_gradient_rgba((SW, SH), (28, 82, 174, 255), deep_blue, 0.08, 0.52)
    add_subtle_weave_print(blue_layer, (76, 134, 218), (10, 34, 92), pitch=36, alpha=0.045)
    im.paste(blue_layer, (0, 0), raglan_mask)

    d = ImageDraw.Draw(im)
    gusset_l = [(286, 610), (312, 622), (308, 790), (294, 790)]
    d.polygon(S(gusset_l), fill=deep_blue)
    d.polygon(S(mirror_pts(gusset_l)), fill=deep_blue)

    seam_l = curve_quad((455, 165), (355, 295), (303, 625))
    add_matte_trim_separator(im, seam_l, deep_blue, soft_white, w=5.0)

    add_collar_trim(im, [
        (0, 0, royal_blue),
        (10, -24, match_red),
        (25, -18, deep_blue),
        (33, -12, match_red),
    ])
    add_cuff_stripes(im, [
        (0, 48, match_red),
        (3, 5, soft_white),
        (10, 6, royal_blue),
        (20, 26, match_red),
    ])
    return im, True


def design_rcb():
    # Authentic deep matte charcoal-navy upper + curved antique-gold divider + rich crimson lower
    navy_black = (24, 28, 46, 255)
    near_black = (18, 22, 36, 255)
    crimson_top = (178, 28, 38, 255)
    crimson_bot = (144, 18, 28, 255)
    gold = (198, 160, 70, 240)
    gold_hi = (222, 192, 112, 220)

    im = linear_gradient_rgba((SW, SH), navy_black, near_black, 0.1, 0.65)
    add_subtle_diagonal_dye(im, (42, 48, 72), (10, 14, 24), step=34, alpha_a=0.06, alpha_b=0.06)

    div_y = 900
    lower_mask = Image.new("L", (SW, SH), 0)
    ImageDraw.Draw(lower_mask).rectangle(S([(0, div_y), (1200, 1500)]), fill=255)
    red_lower = linear_gradient_rgba((SW, SH), crimson_top, crimson_bot, div_y / TH, 0.94)
    add_subtle_diagonal_dye(red_lower, (212, 54, 62), (108, 12, 20), step=30, alpha_a=0.05, alpha_b=0.07)
    im.paste(red_lower, (0, 0), lower_mask)

    d = ImageDraw.Draw(im)
    d.rectangle(S([(270, div_y - 5), (930, div_y + 5)]), fill=gold)
    d.rectangle(S([(270, div_y - 1), (930, div_y + 2)]), fill=gold_hi)
    for tx in range(298, 902, 20):
        d.rectangle(S([(tx, div_y + 10), (tx + 8, div_y + 14)]), fill=(188, 150, 62, 150))

    sh_l = curve_quad((462, 178), (345, 232), (225, 294))
    add_matte_trim_separator(im, sh_l, (176, 28, 38, 255), w=4.5)

    add_collar_trim(im, [
        (0, 0, navy_black),
        (9, -26, crimson_top),
        (24, -18, navy_black),
    ])
    add_cuff_stripes(im, [
        (0, 48, near_black),
        (6, 7, gold),
        (16, 14, crimson_top),
        (34, 5, gold),
    ])
    return im, True


def design_rr():
    # Authentic deep royal navy upper fading softly into rich realistic magenta-pink lower
    navy_top = (24, 42, 92, 255)
    navy_mid = (20, 36, 82, 255)
    pink_bright = (204, 44, 124, 255)
    pink_deep = (176, 30, 102, 255)

    im = linear_gradient_rgba((SW, SH), navy_top, navy_mid, 0.08, 0.55)
    add_subtle_weave_print(im, (52, 82, 158), (12, 22, 58), pitch=38, alpha=0.05)

    pink_layer = linear_gradient_rgba((SW, SH), (214, 56, 134, 255), pink_deep, 0.55, 0.94)
    add_subtle_diagonal_dye(pink_layer, (238, 104, 172), (138, 18, 82), step=32, alpha_a=0.055, alpha_b=0.065)

    yy, xx = np.mgrid[0:SH, 0:SW]
    y_1x, x_1x = yy / 2.0, xx / 2.0
    edge_y = 895.0 - 0.13 * (x_1x - CX) + 18.0 * np.sin((x_1x - 300.0) / 88.0)
    m_arr = np.clip((y_1x - (edge_y - 120.0)) / 240.0, 0.0, 1.0)
    pink_mask = Image.fromarray((m_arr * 255).astype(np.uint8), mode="L")
    im.paste(pink_layer, (0, 0), pink_mask)

    ov = Image.new("RGBA", (SW, SH), (0, 0, 0, 0))
    od = ImageDraw.Draw(ov)
    for (sx, sy, ex, ey, w, col) in [
        (300, 965, 565, 765, 24, (206, 48, 126, 92)),
        (345, 1025, 645, 810, 18, (232, 92, 160, 68)),
        (520, 955, 865, 760, 22, (196, 36, 114, 82)),
        (460, 1055, 890, 835, 16, (28, 48, 104, 58)),
    ]:
        od.line(S([(sx, sy), (ex, ey)]), fill=col, width=w * 2)
    im.alpha_composite(ov.filter(ImageFilter.GaussianBlur(18)))

    sh_l = curve_quad((462, 178), (345, 232), (225, 294))
    add_matte_trim_separator(im, sh_l, (206, 48, 126, 255), w=3.8)

    add_collar_trim(im, [
        (0, 0, navy_top),
        (14, -26, pink_bright),
        (23, -18, navy_top),
    ])
    add_cuff_stripes(im, [
        (0, 48, navy_top),
        (8, 10, pink_bright),
        (21, 7, (232, 232, 236, 225)),
        (32, 6, pink_bright),
    ])
    return im, True


def design_srh():
    # Authentic matte burnt flame-orange + sleeker realistic charcoal-black shards
    orange_top = (224, 96, 34, 255)
    orange_bot = (206, 76, 22, 255)
    charcoal = (26, 26, 30, 255)
    dark_ember = (156, 48, 14, 255)

    im = linear_gradient_rgba((SW, SH), orange_top, orange_bot, 0.1, 0.92)
    add_subtle_diagonal_dye(im, (242, 134, 68), dark_ember, step=36, alpha_a=0.055, alpha_b=0.055)

    ov = Image.new("RGBA", (SW, SH), (0, 0, 0, 0))
    od = ImageDraw.Draw(ov)
    for poly in [
        [(288, 780), (376, 892), (342, 902), (428, 1072), (384, 1068), (460, 1345), (408, 1345), (332, 1090), (368, 1086), (288, 918)],
        [(288, 1005), (362, 1148), (330, 1154), (384, 1345), (342, 1345), (288, 1180)],
        [(286, 1218), (330, 1345), (286, 1345)],
        [(486, 1200), (532, 1345), (510, 1345), (470, 1228)],
        [(528, 1245), (564, 1345), (546, 1345), (516, 1264)],
        # Sleeker outer sleeve lightning accents
        [(138, 438), (218, 512), (192, 520), (248, 608), (218, 612), (160, 524), (184, 516), (122, 456)],
        [(108, 528), (170, 598), (144, 602), (188, 662), (162, 662), (102, 586)],
        [(228, 294), (324, 246), (306, 266), (354, 250), (274, 308)],
    ]:
        od.polygon(S(poly), fill=charcoal)
        od.polygon(S(mirror_pts(poly)), fill=charcoal)
    im.alpha_composite(ov.filter(ImageFilter.GaussianBlur(1.1)))

    add_collar_trim(im, [
        (0, 0, charcoal),
        (22, -16, (44, 44, 50, 255)),
        (30, -10, charcoal),
    ])
    add_cuff_stripes(im, [
        (0, 50, charcoal),
        (16, 8, orange_top),
    ])
    return im, True


DESIGNERS = {
    "CSK": design_csk,
    "DC": design_dc,
    "GT": design_gt,
    "KKR": design_kkr,
    "LSG": design_lsg,
    "MI": design_mi,
    "PBKS": design_pbks,
    "RCB": design_rcb,
    "RR": design_rr,
    "SRH": design_srh,
}


# ---------------------------------------------------------------------------
# 4. Physical DSLR polyester lighting + optical softness + micro-grain
# ---------------------------------------------------------------------------
def apply_photographic_fabric(
    artwork_2x: Image.Image,
    alpha_u8,
    shade,
    weave,
    inner_collar_mask,
    disp_x,
    disp_y,
    do_warp: bool = True,
    seed: int = 42,
) -> Image.Image:
    art_1x = artwork_2x.resize((TW, TH), Image.Resampling.LANCZOS).convert("RGBA")

    # Match real camera lens MTF softness (eliminates razor-sharp vector CG edges!)
    art_1x = art_1x.filter(ImageFilter.GaussianBlur(0.55))

    # Warp artwork cleanly around 3D torso cylinder & real cloth wrinkles!
    if do_warp:
        art_1x = warp_image_rgba(art_1x, disp_x, disp_y, strength=1.0)

    arr = np.array(art_1x.convert("RGB"), dtype=np.float32) / 255.0
    lum_art = (0.2126 * arr[:, :, 0] + 0.7152 * arr[:, :, 1] + 0.0722 * arr[:, :, 2])[:, :, None]

    # Realistic matte polyester shading: multiply + soft-rolled specular sheen
    sh = shade[:, :, None]
    lit = arr * np.clip(sh, 0.56, 1.05)
    # Subtle soft polyester specular bounce on raised creases
    spec = np.clip(sh - 1.005, 0.0, 0.14)
    lit = lit + spec * (0.36 + 0.42 * (1.0 - lum_art * 0.45))

    # True breathable micro-mesh weave & ribbed knit collar/cuffs
    lit = lit + weave[:, :, None] * (0.76 + 0.24 * lum_art)

    # Shaded inside front-neck strip visible inside back collar curve
    ic = inner_collar_mask[:, :, None]
    lit = lit * (1.0 - 0.64 * ic) + np.array([0.04, 0.05, 0.08], dtype=np.float32)[None, None, :] * (0.64 * ic)

    # Very subtle DSLR studio film grain (breaks smooth synthetic CG ramps!)
    rng = np.random.default_rng(seed)
    grain = rng.normal(0.0, 0.0065, size=(TH, TW, 1)).astype(np.float32)
    lit = lit + grain

    # Gentle natural camera S-curve toe/shoulder roll-off (eliminates digital clipping)
    lit = np.clip(lit, 0.0, 1.0)
    lit = lit * 0.96 + 0.012  # realistic studio black floor ~3/255, white shoulder < 248/255

    out = Image.fromarray(np.clip(lit * 255.0, 0, 255).astype(np.uint8), mode="RGB").convert("RGBA")
    out.putalpha(Image.fromarray(alpha_u8, mode="L"))
    return out


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    alpha_u8, shade, weave, inner_collar_mask, disp_x, disp_y = extract_fabric_maps(BASE_CSK_PATH)
    print(f"Extracted fabric maps & 3D warp field: shade=[{shade.min():.2f},{shade.max():.2f}], disp_x=[{disp_x.min():.1f},{disp_x.max():.1f}]px")

    for i, (team, fn) in enumerate(DESIGNERS.items()):
        art_2x, do_warp = fn()
        final_im = apply_photographic_fabric(
            art_2x, alpha_u8, shade, weave, inner_collar_mask, disp_x, disp_y,
            do_warp=do_warp, seed=100 + i,
        )
        out_path = os.path.join(OUT_DIR, f"{team.lower()}.webp")
        final_im.save(out_path, "WEBP", quality=94, method=6)
        a_ext = final_im.getchannel("A").getextrema()
        print(f"OK {team:4s} -> {out_path} ({final_im.size}, {final_im.mode}, alpha={a_ext}, {os.path.getsize(out_path):,}B)")


if __name__ == "__main__":
    main()
