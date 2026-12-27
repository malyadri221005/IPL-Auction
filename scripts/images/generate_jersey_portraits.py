#!/usr/bin/env python3
"""
Official Auction Strikers Jersey Portrait Generator (Type B Fallback).
Uses ONLY the user-supplied official approved Auction Strikers cricket kit back-view
template and exact extracted official gold gavel logo — NEVER regenerates or alters
the jersey design, colors, lightning bolts, red slashes, collar, or logo.

Typography matches the official approved kit reference 1-to-1:
  - Player Name: Crisp WHITE condensed uppercase across the upper back yoke.
  - Jersey Number: Crisp WHITE block digits with CRIMSON RED inner keyline
    and METALLIC GOLD outer outline (matching the official '07' reference).
  - Missing Jersey Number (null): Never invents a number; renders the exact
    official Auction Strikers gold gavel logo centered on the back panel.
"""
import os
from PIL import Image, ImageDraw, ImageFont, ImageFilter

REPO_ROOT = r"c:\Users\laksh\IPL-PKL\PKL1"
TEMPLATE_PATH = os.path.join(REPO_ROOT, "public", "images", "jerseys", "auction-strikers", "master-template.webp")
LOGO_PATH = os.path.join(REPO_ROOT, "public", "images", "jerseys", "auction-strikers", "logo.webp")

BAHNSCHRIFT_PATH = r"C:\Windows\Fonts\bahnschrift.ttf"

WIDTH = 1200
HEIGHT = 1500

WHITE_TEXT = (248, 248, 248, 255)
GOLD_OUTLINE = (218, 178, 86, 255)
RED_KEYLINE = (168, 28, 30, 255)
SHADOW_RGBA = (6, 10, 22, 165)


def load_font(path: str, size: int, variation: str | None = None) -> ImageFont.FreeTypeFont:
    font = ImageFont.truetype(path, size)
    if variation:
        try:
            axes = font.get_variation_names()
            decoded = [a.decode("utf-8", errors="ignore") if isinstance(a, bytes) else str(a) for a in axes]
            if variation in decoded:
                font.set_variation_by_name(variation.encode("utf-8"))
        except Exception:
            pass
    return font


def prepare_shield_badge(logo_path: str, size: int) -> Image.Image:
    """Loads the exact official extracted Auction Strikers gold gavel logo (RGBA)."""
    im = Image.open(logo_path).convert("RGBA")
    bbox = im.getbbox()
    if bbox:
        im = im.crop(bbox)
    im.thumbnail((size, size), Image.Resampling.LANCZOS)
    return im


def draw_tracked_text(draw: ImageDraw.ImageDraw, text: str, font, center_xy, fill, stroke_width=0, stroke_fill=None, tracking=0):
    if tracking == 0:
        b = draw.textbbox((0, 0), text, font=font, stroke_width=stroke_width)
        tw, th = b[2] - b[0], b[3] - b[1]
        x = center_xy[0] - tw / 2 - b[0]
        y = center_xy[1] - th / 2 - b[1]
        draw.text((x, y), text, font=font, fill=fill, stroke_width=stroke_width, stroke_fill=stroke_fill)
        return
    widths = []
    min_t, max_b = 9999, -9999
    for ch in text:
        b = draw.textbbox((0, 0), ch, font=font, stroke_width=stroke_width)
        widths.append(b[2] - b[0])
        min_t = min(min_t, b[1])
        max_b = max(max_b, b[3])
    tw = sum(widths) + tracking * (len(text) - 1)
    th = max_b - min_t
    cx = center_xy[0] - tw / 2
    y = center_xy[1] - th / 2 - min_t
    for i, ch in enumerate(text):
        b = draw.textbbox((0, 0), ch, font=font, stroke_width=stroke_width)
        draw.text((cx - b[0], y), ch, font=font, fill=fill, stroke_width=stroke_width, stroke_fill=stroke_fill)
        cx += widths[i] + tracking


def measure_tracked_width(draw: ImageDraw.ImageDraw, text: str, font, tracking=0) -> int:
    if tracking == 0:
        b = draw.textbbox((0, 0), text, font=font)
        return b[2] - b[0]
    widths = [draw.textbbox((0, 0), ch, font=font)[2] - draw.textbbox((0, 0), ch, font=font)[0] for ch in text]
    return sum(widths) + tracking * max(0, len(text) - 1)


def render_kit_number(canvas: Image.Image, num_str: str, center_xy: tuple[int, int]):
    """Renders official crisp WHITE block number with RED inner keyline & GOLD outer border."""
    # Note: zero-pad single digits to match official '07' style? No — keep EXACT DB number (e.g. '7' stays '7', '31' stays '31')
    # so we never alter the database value.
    size = 335 if len(num_str) <= 2 else 260
    tracking = 12 if len(num_str) > 1 else 0
    font = load_font(BAHNSCHRIFT_PATH, size, "Bold Condensed")

    layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    # 1. Subtle soft drop shadow
    sh = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    sd = ImageDraw.Draw(sh)
    draw_tracked_text(sd, num_str, font, (center_xy[0], center_xy[1] + 5), SHADOW_RGBA, stroke_width=14, stroke_fill=SHADOW_RGBA, tracking=tracking)
    sh = sh.filter(ImageFilter.GaussianBlur(7))
    canvas.alpha_composite(sh)

    # 2. Outer metallic gold outline (matches official '07')
    draw_tracked_text(d, num_str, font, center_xy, GOLD_OUTLINE, stroke_width=14, stroke_fill=GOLD_OUTLINE, tracking=tracking)
    # 3. Inner crimson red keyline (matches official '07')
    draw_tracked_text(d, num_str, font, center_xy, RED_KEYLINE, stroke_width=8, stroke_fill=RED_KEYLINE, tracking=tracking)
    # 4. Crisp pure white block interior (matches official '07')
    draw_tracked_text(d, num_str, font, center_xy, WHITE_TEXT, stroke_width=0, tracking=tracking)
    canvas.alpha_composite(layer)


def format_jersey_name(full_name: str) -> list[str]:
    clean = " ".join(full_name.strip().upper().split())
    if len(clean) <= 15:
        return [clean]
    parts = clean.split(" ")
    if len(parts) == 2:
        return parts
    mid = len(parts) // 2
    line1 = " ".join(parts[:mid])
    line2 = " ".join(parts[mid:])
    if abs(len(" ".join(parts[:mid + 1])) - len(" ".join(parts[mid + 1:]))) < abs(len(line1) - len(line2)):
        line1 = " ".join(parts[:mid + 1])
        line2 = " ".join(parts[mid + 1:])
    return [line1, line2]


def generate_jersey_portrait(
    base_template: Image.Image,
    shield_small: Image.Image,
    shield_large: Image.Image,
    player_name: str,
    jersey_number: int | str | None,
    output_path: str,
    quality: int = 92,
):
    canvas = base_template.convert("RGBA").copy()
    cx = WIDTH // 2  # Exact center of back jersey panel = 600

    # Notice: Official nape gold gavel logo is ALREADY baked verbatim into master-template.webp!
    # Do NOT stamp a second logo over the collar.

    # Player name across upper back yoke (matching official 'PLAYER' position: y ~ 438 on 1200x1500)
    lines = format_jersey_name(player_name)
    max_text_width = 435

    text_layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    td = ImageDraw.Draw(text_layer)

    if len(lines) == 1:
        text = lines[0]
        font_size = 92
        tracking = 4 if len(text) <= 8 else 2
        while font_size >= 40:
            font = load_font(BAHNSCHRIFT_PATH, font_size, "Bold Condensed")
            if measure_tracked_width(td, text, font, tracking) <= max_text_width:
                break
            font_size -= 2
        # Soft fabric shadow
        sh = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
        draw_tracked_text(ImageDraw.Draw(sh), text, font, (cx, 428), SHADOW_RGBA, tracking=tracking)
        canvas.alpha_composite(sh.filter(ImageFilter.GaussianBlur(3)))
        draw_tracked_text(td, text, font, (cx, 424), WHITE_TEXT, tracking=tracking)
    else:
        font_size = 64
        tracking = 2
        while font_size >= 34:
            font = load_font(BAHNSCHRIFT_PATH, font_size, "Bold Condensed")
            if max(measure_tracked_width(td, ln, font, tracking) for ln in lines) <= max_text_width:
                break
            font_size -= 2
        sh = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
        sd = ImageDraw.Draw(sh)
        draw_tracked_text(sd, lines[0], font, (cx, 415), SHADOW_RGBA, tracking=tracking)
        draw_tracked_text(sd, lines[1], font, (cx, 475), SHADOW_RGBA, tracking=tracking)
        canvas.alpha_composite(sh.filter(ImageFilter.GaussianBlur(3)))
        draw_tracked_text(td, lines[0], font, (cx, 411), WHITE_TEXT, tracking=tracking)
        draw_tracked_text(td, lines[1], font, (cx, 471), WHITE_TEXT, tracking=tracking)

    canvas.alpha_composite(text_layer)

    has_num = jersey_number is not None and str(jersey_number).strip() != ""
    if has_num:
        # Exact vertical center of official '07' number on 1200x1500 = y ~ 725
        render_kit_number(canvas, str(jersey_number).strip(), (cx, 725))
    else:
        # Missing jersey number: DO NOT invent a number!
        # Display the exact official extracted gold gavel logo on the center back panel.
        lg = shield_large.copy()
        canvas.alpha_composite(lg, (cx - lg.width // 2, 720 - lg.height // 2))

    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    canvas.convert("RGB").save(output_path, "WEBP", quality=quality, method=6)


def main():
    scratch = r"C:\Users\laksh\.gemini\antigravity\brain\45bf88ee-7e3a-4702-b6b8-cb9006cc44b7\scratch"
    base = Image.open(TEMPLATE_PATH).convert("RGBA")
    sh_sm = prepare_shield_badge(LOGO_PATH, 74)
    sh_lg = prepare_shield_badge(LOGO_PATH, 260)

    samples = [
        ("Ruturaj Gaikwad", 31, os.path.join(scratch, "official_preview_normal.webp")),
        ("Mahendra Singh Dhoni", 7, os.path.join(scratch, "official_preview_long.webp")),
        ("Rehan Ahmed", None, os.path.join(scratch, "official_preview_nonumber.webp")),
    ]
    for name, num, out in samples:
        generate_jersey_portrait(base, sh_sm, sh_lg, name, num, out)
        print("Rendered official preview:", out, os.path.getsize(out), "bytes")


if __name__ == "__main__":
    main()
