"""สร้างไอคอน PWA (รันครั้งเดียว): python3 scripts/make-icons.py"""
from PIL import Image, ImageDraw

BRAND = (24, 92, 71)
ACCENT = (217, 119, 6)
WHITE = (255, 255, 255)

def draw(size, pad_ratio, rounded):
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if rounded:
        d.rounded_rectangle([0, 0, size - 1, size - 1], radius=int(size * 0.22), fill=BRAND)
    else:
        d.rectangle([0, 0, size, size], fill=BRAND)
    pad = int(size * pad_ratio)
    inner = size - 2 * pad
    bars = [0.45, 0.7, 0.55, 0.9]
    gap = inner * 0.08
    bw = (inner - gap * (len(bars) - 1)) / len(bars)
    base = pad + inner
    for i, h in enumerate(bars):
        x0 = pad + i * (bw + gap)
        color = ACCENT if i == len(bars) - 1 else WHITE
        d.rounded_rectangle([x0, base - inner * h, x0 + bw, base], radius=int(bw * 0.2), fill=color)
    return img

draw(192, 0.22, True).save("public/pwa-192.png")
draw(512, 0.22, True).save("public/pwa-512.png")
draw(512, 0.30, False).save("public/pwa-maskable-512.png")
draw(180, 0.24, False).save("public/apple-touch-icon.png")
