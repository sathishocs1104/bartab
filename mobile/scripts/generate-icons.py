"""Generate Unwind mobile launcher icons, adaptive icons, splash icon, and favicon matching the PWA mark."""
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parents[1] / 'assets'
OUT.mkdir(parents=True, exist_ok=True)


def make_gradient(size=1024):
    im = Image.new('RGB', (size, size))
    px = im.load()
    denom = float((size - 1) * 2)
    for y in range(size):
        for x in range(size):
            t = (x + y) / denom
            px[x, y] = (
                int(109 * (1 - t) + 14 * t),
                int(40 * (1 - t) + 165 * t),
                int(217 * (1 - t) + 190 * t),
            )
    return im


def draw_mark(draw, scale=1.0, offset=0.0, mono=False):
    def p(x, y):
        return (offset + x * scale, offset + y * scale)

    white = '#FFFFFF'
    fill_drink = '#FFFFFF' if mono else '#D4FA56'
    fill_pick = '#FFFFFF' if mono else '#17304F'
    fill_olive = '#FFFFFF' if mono else '#15803D'

    # Cocktail glass bowl
    draw.polygon([p(290, 322), p(734, 322), p(512, 567)], fill=white)
    if not mono:
        # Inner citrus/lime drink
        draw.polygon([p(338, 345), p(686, 345), p(512, 535)], fill=fill_drink)
    # Stem & base
    draw.line([p(512, 560), p(512, 730)], fill=white, width=max(1, round(25 * scale)))
    x0, y0 = p(406, 721)
    x1, y1 = p(618, 746)
    draw.rounded_rectangle((x0, y0, x1, y1), radius=max(1, round(12 * scale)), fill=white)
    if not mono:
        # Garnish pick & olive
        draw.line([p(585, 424), p(686, 266)], fill=fill_pick, width=max(1, round(12 * scale)))
        ox0, oy0 = p(568, 386)
        ox1, oy1 = p(612, 430)
        draw.ellipse((ox0, oy0, ox1, oy1), fill=fill_olive)


def rounded_mask(size, radius):
    mask = Image.new('L', (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, size - 1, size - 1), radius=radius, fill=255)
    return mask


# Render at 2048x2048 and downsample with LANCZOS for crisp anti-aliased edges
SS = 2048
grad_ss = make_gradient(SS)
grad_ss.resize((1024, 1024), getattr(Image, 'Resampling', Image).LANCZOS).save(OUT / 'adaptive-icon-bg.png')

# 1. Main full-bleed app icon (1024x1024) - exact PWA geometry at 2x
icon_ss = grad_ss.copy()
draw_mark(ImageDraw.Draw(icon_ss), scale=2.0, offset=0.0, mono=False)
icon_1024 = icon_ss.resize((1024, 1024), getattr(Image, 'Resampling', Image).LANCZOS)
icon_1024.save(OUT / 'icon.png')

# 2. Android adaptive foreground icon (1024x1024 RGBA) centered cleanly inside 66% safe zone
fg_ss = Image.new('RGBA', (SS, SS), (0, 0, 0, 0))
# Safe scale 0.90 around center (offset keeps center at 1024)
fg_scale = 2.0 * 0.90
fg_offset = SS * (1 - 0.90) / 2.0
draw_mark(ImageDraw.Draw(fg_ss), scale=fg_scale, offset=fg_offset, mono=False)
fg_ss.resize((1024, 1024), getattr(Image, 'Resampling', Image).LANCZOS).save(OUT / 'adaptive-icon.png')

# 3. Android monochrome themed icon (1024x1024 RGBA)
mono_ss = Image.new('RGBA', (SS, SS), (0, 0, 0, 0))
draw_mark(ImageDraw.Draw(mono_ss), scale=fg_scale, offset=fg_offset, mono=True)
mono_ss.resize((1024, 1024), getattr(Image, 'Resampling', Image).LANCZOS).save(OUT / 'monochrome-icon.png')

# 4. Splash screen mark (1024x1024 RGBA rounded Unwind tile)
splash_ss = icon_ss.convert('RGBA')
splash_ss.putalpha(rounded_mask(SS, radius=int(SS * 0.22)))
splash_ss.resize((1024, 1024), getattr(Image, 'Resampling', Image).LANCZOS).save(OUT / 'splash-icon.png')

# 5. Favicon (48x48 RGBA rounded)
splash_ss.resize((48, 48), getattr(Image, 'Resampling', Image).LANCZOS).save(OUT / 'favicon.png')

print('Generated mobile icons and splash in', OUT)
