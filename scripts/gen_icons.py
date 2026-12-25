#!/usr/bin/env python3
"""CRT 차트랩 PWA 아이콘 생성기.

옵시디언(#07090B) 바탕 위에 CRT 3캔들(C1 기준봉 · C2 스윕 꼬리 · C3 확장)을
네온 라임(#C8FF3E) / 민트(#2CE09B)로 그린다.

사용:
    python3 scripts/gen_icons.py
출력: icons/icon-512.png, icon-192.png, icon-maskable-512.png, apple-touch-icon.png
"""
from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "icons"

BG_TOP = (12, 16, 21, 255)
BG_BOTTOM = (5, 7, 9, 255)
HAIRLINE = (30, 37, 48, 255)
C1_BODY = (58, 71, 87, 255)
C1_WICK = (91, 107, 126, 255)
MINT = (44, 224, 155, 255)
LIME = (200, 255, 62, 255)


def _rounded_mask(size: int, radius: int) -> Image.Image:
    mask = Image.new("L", (size, size), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, size - 1, size - 1), radius=radius, fill=255)
    return mask


def _background(size: int) -> Image.Image:
    bg = Image.new("RGBA", (size, size))
    top = Image.new("RGBA", (size, size), BG_TOP)
    bottom = Image.new("RGBA", (size, size), BG_BOTTOM)
    grad = Image.composite(bottom, top, Image.linear_gradient("L").resize((size, size)))
    bg.alpha_composite(grad)
    # soft radial lime glow behind the third candle
    glow = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse((size * 0.50, size * 0.06, size * 1.05, size * 0.62), fill=(200, 255, 62, 26))
    glow = glow.filter(ImageFilter.GaussianBlur(size * 0.09))
    bg.alpha_composite(glow)
    return bg


def _draw_scene(size: int, scale: float = 1.0) -> Image.Image:
    """512 기준 좌표로 그린 장면을 size 픽셀(×scale 배율)로 반환한다."""
    k = size / 512.0 * scale
    off = (size - 512.0 * k) / 2.0

    def P(x: float, y: float) -> tuple[float, float]:
        return (off + x * k, off + y * k)

    def R(x0: float, y0: float, x1: float, y1: float) -> tuple[float, float, float, float]:
        return (off + x0 * k, off + y0 * k, off + x1 * k, off + y1 * k)

    layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)

    # faint desk grid
    for gy in range(96, 512, 64):
        d.line([P(40, gy), P(472, gy)], fill=(30, 37, 48, 120), width=max(1, int(1.5 * k)))
    # C1 low sweep reference line
    for sx in range(70, 450, 28):
        d.line([P(sx, 348), P(min(sx + 15, 450), 348)], fill=(200, 255, 62, 110), width=max(1, int(2.5 * k)))

    # glow layer for mint + lime candles
    glow = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)

    def candle(draw, cx, body_top, body_bot, wick_top, wick_bot, body_w, body_h, body_col, wick_col, radius, wick_w=8):
        draw.rounded_rectangle(R(cx - wick_w / 2, wick_top, cx + wick_w / 2, wick_bot), radius=int(wick_w / 2),
                               fill=wick_col)
        draw.rounded_rectangle(R(cx - body_w / 2, body_top, cx + body_w / 2, body_bot), radius=int(radius),
                               fill=body_col)

    # C1 — basis candle (muted slate)
    candle(d, 156, 236, 312, 198, 348, 54, 76, C1_BODY, C1_WICK, 10, wick_w=7)
    # C3 glow first (behind)
    candle(gd, 356, 118, 248, 78, 272, 56, 130, LIME, LIME, 12)
    candle(gd, 256, 252, 300, 214, 392, 50, 48, MINT, MINT, 11)
    glow = glow.filter(ImageFilter.GaussianBlur(20 * k))
    layer.alpha_composite(glow)

    # crisp C2 — sweep candle (mint, long lower wick below C1 low)
    candle(d, 256, 252, 300, 214, 392, 50, 48, MINT, MINT, 11, wick_w=8)
    # crisp C3 — expansion candle (neon lime)
    candle(d, 356, 118, 248, 78, 272, 56, 130, LIME, LIME, 12, wick_w=9)

    return layer


def build_icon(size: int, maskable: bool = False, rounded: bool = True) -> Image.Image:
    ss = 4  # supersampling
    big = size * ss
    bg = _background(big)
    scene = _draw_scene(big, 0.80 if maskable else 1.0)
    bg.alpha_composite(scene)

    if rounded and not maskable:
        # hairline border
        border = Image.new("RGBA", (big, big), (0, 0, 0, 0))
        bd = ImageDraw.Draw(border)
        r = int(big * 112 / 512)
        bd.rounded_rectangle((3, 3, big - 4, big - 4), radius=r, outline=HAIRLINE, width=int(big * 3 / 512))
        bg.alpha_composite(border)
        bg.putalpha(_rounded_mask(big, r))
    img = bg.resize((size, size), Image.LANCZOS)
    return img


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    icon512 = build_icon(512)
    icon512.save(OUT / "icon-512.png", optimize=True)
    icon192 = icon512.resize((192, 192), Image.LANCZOS)
    icon192.save(OUT / "icon-192.png", optimize=True)
    maskable = build_icon(512, maskable=True)
    maskable.save(OUT / "icon-maskable-512.png", optimize=True)
    apple = build_icon(180, maskable=True, rounded=False)
    apple.save(OUT / "apple-touch-icon.png", optimize=True)
    print("icons written to", OUT)


if __name__ == "__main__":
    main()
