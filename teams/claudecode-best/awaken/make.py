#!/usr/bin/env python3
"""Builds the portrait data of the start screen (a development tool, never run at startup).

  make.py original OUT.json            an alternative original character, a crowned helm (drawn here)
  make.py image SRC CROP EYE OUT.json  a local portrait from your own image
      CROP and EYE are left,top,right,bottom in source pixels (EYE: where the eye glows)
  make.py preview DATA.json OUT.png    enlarged picture of the data, to look at it

The data is the cell grid of the screen: W x H pixels, two pixels per character
(upper and lower half block), a palette, and the pixels of the eye.
Needs Pillow. Writing is the only thing it does."""
import json, random, sys
from PIL import Image, ImageChops, ImageDraw, ImageFilter

W, H, COLORS = 56, 66, 64
ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz+/'


def encode(img, eye_box, out, keep=0.62):
    """img: RGB at the grid size. eye_box: left,top,right,bottom in grid pixels."""
    q = img.quantize(colors=COLORS, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    pal = q.getpalette()[:COLORS * 3]
    px = list(q.tobytes())
    l, t, r, b = eye_box
    lum = lambda i: sum(img.getpixel((i % W, i // W))) / 3
    cells = [y * W + x for y in range(t, b) for x in range(l, r)]
    top = max(lum(i) for i in cells)
    eye = [i for i in cells if lum(i) >= keep * top]
    data = {'w': W, 'h': H, 'pal': ['%02x%02x%02x' % tuple(pal[i * 3:i * 3 + 3]) for i in range(COLORS)],
            'px': ''.join(ALPHABET[v] for v in px), 'eye': eye}
    json.dump(data, open(out, 'w'), separators=(',', ':'))
    print(out, len(json.dumps(data)), 'bytes, eye pixels', len(eye))


def from_image(src, crop, eye, out):
    im = Image.open(src).convert('RGB').crop(crop)
    grid = im.resize((W, H), Image.Resampling.LANCZOS)
    grid = grid.point([round(255 * (v / 255) ** 0.68) for v in range(256)] * 3)   # lift the shadows: a terminal is dimmer than a picture
    sx, sy = W / (crop[2] - crop[0]), H / (crop[3] - crop[1])
    box = (int((eye[0] - crop[0]) * sx), int((eye[1] - crop[1]) * sy), int((eye[2] - crop[0]) * sx) + 1, int((eye[3] - crop[1]) * sy) + 1)
    encode(grid, box, out)


def original(out):
    """A crowned helm in the dark, one violet slit, a rim of light from the upper right. Original art."""
    k = 10
    w, h = W * k, H * k
    rnd = random.Random(11)
    img = Image.new('RGB', (w, h), (5, 3, 12))
    aura = Image.new('RGB', (w, h), (0, 0, 0))
    d = ImageDraw.Draw(aura)
    for _ in range(26):  # smoke-like tendrils on both sides of the figure
        x, y = rnd.choice([rnd.randint(0, 150), rnd.randint(w - 160, w)]), rnd.randint(120, h - 40)
        pts = [(x, y)]
        for _ in range(8):
            x += rnd.randint(-40, 40); y += rnd.randint(-80, 20); pts.append((x, y))
        d.line(pts, fill=(58, 22, 150), width=rnd.randint(4, 11), joint='curve')
    img = ImageChops.add(img, aura.filter(ImageFilter.GaussianBlur(7)))
    fig = Image.new('L', (w, h), 0)
    f = ImageDraw.Draw(fig)
    cx = 270
    f.polygon([(cx - 150, 310), (cx - 172, 235), (cx - 130, 175), (cx, 145), (cx + 130, 175), (cx + 172, 235), (cx + 150, 310),
               (cx + 165, 430), (cx + 105, 525), (cx - 105, 525), (cx - 165, 430)], fill=255)          # helm and cheek guards
    for dx, tall in [(-125, 80), (-62, 115), (0, 160), (62, 115), (125, 80)]:                          # the crown
        f.polygon([(cx + dx - 30, 190), (cx + dx, 170 - tall), (cx + dx + 30, 190)], fill=255)
    f.polygon([(cx - 340, h), (cx - 215, 545), (cx - 100, 500), (cx + 100, 500), (cx + 215, 545), (cx + 340, h)], fill=255)  # shoulders
    shade = Image.linear_gradient('L').rotate(90).resize((w, h))   # dark on the left, lit on the right
    body = Image.merge('RGB', [shade.point(lambda v: 8 + v * 0.20), shade.point(lambda v: 5 + v * 0.11), shade.point(lambda v: 18 + v * 0.36)])
    img = Image.composite(body, img, fig)
    moved = Image.new('L', (w, h), 0); moved.paste(fig, (-15, 14))
    rim = ImageChops.subtract(fig, moved).filter(ImageFilter.GaussianBlur(2.5)).point(lambda v: min(255, v * 1.5))
    back = Image.new('L', (w, h), 0); back.paste(fig, (12, -10))                                        # a faint ambient edge on the other side
    rim = ImageChops.add(rim, ImageChops.subtract(fig, back).filter(ImageFilter.GaussianBlur(2.5)).point(lambda v: v * 0.38))
    inside = Image.new('L', (w, h), 0); ImageDraw.Draw(inside).rectangle([24, 24, w - 25, h - 25], fill=255)   # no rim where the figure meets the frame
    rim = ImageChops.multiply(rim, inside)
    img = ImageChops.add(img, Image.merge('RGB', [rim.point(lambda v: v * .82), rim.point(lambda v: v * .62), rim]))
    glow = Image.new('RGB', (w, h), (0, 0, 0))                                                         # the slit and its glow
    g = ImageDraw.Draw(glow)
    ex, ey = cx, 318
    g.polygon([(ex - 100, ey - 16), (ex + 100, ey - 6), (ex + 96, ey + 12), (ex - 96, ey + 20)], fill=(205, 160, 255))
    img = ImageChops.add(ImageChops.add(img, glow.filter(ImageFilter.GaussianBlur(30)).point(lambda v: min(255, v * 1.8))), glow)
    encode(img.resize((W, H), Image.Resampling.LANCZOS), (int((ex - 105) / k), int((ey - 22) / k), int((ex + 105) / k) + 1, int((ey + 24) / k) + 1), out, 0.86)


def preview(data, out):
    d = json.load(open(data))
    pal = [tuple(int(c[i:i + 2], 16) for i in (0, 2, 4)) for c in d['pal']]
    img = Image.new('RGB', (d['w'], d['h']))
    img.putdata([pal[ALPHABET.index(c)] for c in d['px']])
    big = img.resize((d['w'] * 8, d['h'] * 8), Image.Resampling.NEAREST)
    dr = ImageDraw.Draw(big)
    for i in d['eye']:
        x, y = i % d['w'], i // d['w']; dr.rectangle([x * 8, y * 8, x * 8 + 7, y * 8 + 7], outline=(0, 255, 0))
    big.save(out)


if __name__ == '__main__':
    c, a = sys.argv[1], sys.argv[2:]
    if c == 'original': original(a[0])
    elif c == 'image': from_image(a[0], tuple(map(int, a[1].split(','))), tuple(map(int, a[2].split(','))), a[3])
    elif c == 'preview': preview(a[0], a[1])
    else: sys.exit(__doc__)
