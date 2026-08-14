"""Generate the extension's icon set (16/48/128px) from a single 512px master render.

This is a one-off, standalone dev utility -- not wired into package.json, not an
npm/project runtime dependency. Requires Pillow (PIL) to be importable in whatever
Python interpreter runs it.

Design: an indigo (#4338CA) circle containing a white rounded video-frame rectangle
with a diagonal indigo "blocked" bar through it -- a "no ads" motif. Deliberately
distinct in both color and glyph shape from YouTube's own red-circle /
white-skip-triangle "Skip Ad" button, to avoid any impersonation-adjacent branding
conflict on the Chrome Web Store listing (see 05-RESEARCH.md Pitfall 2).

Usage:
    python scripts/generate-icon.py

Writes icons/icon128.png, icons/icon48.png, icons/icon16.png, overwriting any
existing files at those paths.
"""

from pathlib import Path

from PIL import Image, ImageDraw

MASTER_SIZE = 512
OUTPUT_SIZES = (128, 48, 16)
ICONS_DIR = Path(__file__).resolve().parent.parent / "icons"

INDIGO = (67, 56, 202, 255)  # #4338CA -- no red-channel dominance
WHITE = (255, 255, 255, 255)

CIRCLE_CENTER = (256, 256)
CIRCLE_RADIUS = 240

FRAME_BOUNDS = (130, 170, 382, 342)
FRAME_CORNER_RADIUS = 24

SLASH_START = (150, 190)
SLASH_END = (362, 322)
SLASH_WIDTH = 36


def render_master() -> Image.Image:
    """Render the 512x512 master icon with a transparent background."""
    img = Image.new("RGBA", (MASTER_SIZE, MASTER_SIZE), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # Indigo circle background.
    cx, cy = CIRCLE_CENTER
    draw.ellipse(
        (cx - CIRCLE_RADIUS, cy - CIRCLE_RADIUS, cx + CIRCLE_RADIUS, cy + CIRCLE_RADIUS),
        fill=INDIGO,
    )

    # White rounded "video/ad frame" rectangle.
    draw.rounded_rectangle(FRAME_BOUNDS, radius=FRAME_CORNER_RADIUS, fill=WHITE)

    # Diagonal indigo "blocked" bar through the frame.
    draw.line([SLASH_START, SLASH_END], fill=INDIGO, width=SLASH_WIDTH)

    return img


def main() -> None:
    ICONS_DIR.mkdir(parents=True, exist_ok=True)
    master = render_master()

    for size in OUTPUT_SIZES:
        resized = master.resize((size, size), Image.Resampling.LANCZOS)
        out_path = ICONS_DIR / f"icon{size}.png"
        resized.save(out_path, format="PNG")
        print(f"wrote {out_path} ({size}x{size})")


if __name__ == "__main__":
    main()
