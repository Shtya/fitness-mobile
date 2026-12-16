"""Renders the opening screen's barbell, one picture per part, so the app can load the plates itself.

    python scripts/render-barbell.py [width] [--preview file.png]

Needs numpy and Pillow. Writes assets/barbell/*.webp and assets/barbell/parts.json.
Colored plates are two pictures: a white mask the app tints with the brand color, and the light and
shadow that go over it. Parts are listed back to front; the bar runs along x and is seen from the right.
"""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont

W = int(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1].isdigit() else 1140
H = W * 3 // 5
AA = 2
OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'barbell')
f32 = np.float32

# ── Camera ───────────────────────────────────────────────────────────────────
YAW, PITCH, DIST = np.radians(33), np.radians(9), 21.0
cam = DIST * np.array([np.sin(YAW) * np.cos(PITCH), np.sin(PITCH), np.cos(YAW) * np.cos(PITCH)])
target = np.array([0.62, -0.12, 0.0])
fwd = (target - cam) / np.linalg.norm(target - cam)
right = np.cross(fwd, [0, 1, 0]); right /= np.linalg.norm(right)
up = np.cross(right, fwd)
SPAN = 12.1 / DIST  # width of the view at the bar


def project(p):
    v = np.asarray(p, float) - cam
    z = v @ fwd
    return 0.5 + (v @ right) / z / SPAN, 0.5 - (v @ up) / z / SPAN * W / H


# ── Shapes: distance to a solid turned around x, from (x, r) ──────────────────
def rbox(x, r, x0, x1, r0, r1, k):
    cx, hx, cr, hr = (x0 + x1) / 2, (x1 - x0) / 2 - k, (r0 + r1) / 2, (r1 - r0) / 2 - k
    a, b = np.abs(x - cx) - hx, np.abs(r - cr) - hr
    return np.hypot(np.maximum(a, 0), np.maximum(b, 0)) + np.minimum(np.maximum(a, b), 0) - k


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def plate(x, r, c, t, R, dish0, dish1, hub):
    """Center, thickness, radius; a dish between two radii on both faces; a steel hub."""
    d = rbox(x, r, c - t / 2, c + t / 2, 0.275, R, min(0.1, t * 0.28))
    s = np.abs(x - c)
    cut = rbox(s, r, t / 2 - 0.085, t / 2 + 1, dish0, dish1, 0.035)
    d = smax(d, -cut, 0.05)
    return smin(d, rbox(s, r, -1, t / 2 + 0.035, 0.275, hub, 0.03), 0.015)


X1, X2, X3 = 3.98, 4.50, 4.90
PL = {1: dict(t=0.56, R=2.28, dish0=0.78, dish1=1.86, hub=0.60), 2: dict(t=0.44, R=1.86, dish0=0.70, dish1=1.50, hub=0.52), 3: dict(t=0.30, R=1.36, dish0=0.56, dish1=1.12, hub=0.42)}
CX = {1: X1, 2: X2, 3: X3}


def shaft(x, r):
    return rbox(x, r, -3.5, 3.5, -1, 0.15, 0.02)


def collar(x, r):
    s = np.abs(x)
    d = rbox(s, r, 3.36, 3.70, -1, 0.37, 0.05)
    return smin(d, rbox(s, r, 3.24, 3.40, -1, 0.25, 0.04), 0.04)


def sleeve(x, r):
    s = np.abs(x)
    d = rbox(s, r, 3.6, 5.72, -1, 0.255, 0.04)
    d = smax(d, -rbox(s, r, 5.54, 5.58, 0.225, 1, 0.01), 0.01)
    return smax(d, -rbox(s, r, 5.69, 6.2, -1, 0.15, 0.01), 0.02)


def clip(x, r):
    s = np.abs(x)
    d = rbox(s, r, 5.08, 5.36, 0.25, 0.46, 0.05)
    return smax(d, -rbox(s, r, 5.19, 5.25, 0.41, 1, 0.015), 0.015)


def on(side, fn):
    return lambda x, r: np.where(x * side > 0, fn(x, r), 9.0)


def plate_of(side, i):
    return lambda x, r: plate(x * side, r, CX[i], **PL[i])


def everything(x, r):
    d = np.minimum(shaft(x, r), np.minimum(collar(x, r), np.minimum(sleeve(x, r), clip(x, r))))
    for i in PL:
        d = np.minimum(d, plate(np.abs(x), r, CX[i], **PL[i]))
    return d


# ── Light: a dark studio with soft boxes ──────────────────────────────────────
BOXES = [  # direction, half width, half height, color
    ((-0.25, 0.95, 0.30), 0.95, 0.30, (4.6, 4.8, 5.2)),
    ((0.95, 0.28, 0.55), 0.22, 0.75, (3.1, 3.2, 3.5)),
    ((-0.95, 0.15, 0.15), 0.16, 0.9, (2.2, 2.7, 3.8)),
    ((0.35, 0.10, 0.95), 0.55, 0.16, (0.9, 0.95, 1.05)),
    ((0.2, -0.75, 0.6), 0.9, 0.10, (0.35, 0.42, 0.6)),
]
norm = lambda v: v / np.maximum(np.sqrt((v * v).sum(-1, keepdims=True)), 1e-6)


def env(d, rough):
    y = d[..., 1:2]
    c = np.array([0.055, 0.062, 0.08], f32) + np.maximum(y, 0) * np.array([0.16, 0.18, 0.23], f32)
    s = 0.03 + rough * 0.55
    for direction, w, h, color in BOXES:
        n = norm(np.array(direction, f32))
        u = norm(np.cross([0, 1, 0.001], n)); v = np.cross(n, u)
        f = np.maximum(d @ n, 1e-3)
        a, b = np.abs(d @ u) / f, np.abs(d @ v) / f
        k = 1 / (1 + np.exp(np.clip((a - w) / s * 4, -30, 30))) / (1 + np.exp(np.clip((b - h) / s * 4, -30, 30))) * (d @ n > 0)
        c = c + k[..., None] * np.array(color, f32) * (w * h / ((w + s) * (h + s)))
    return c


KEY = norm(np.array([0.35, 1.0, 0.62], f32)); RIM = norm(np.array([-0.9, 0.35, 0.25], f32)); SIDE = norm(np.array([1.0, 0.25, 0.55], f32))


def noise(a, b):
    v = np.sin(a * 12.9898 + b * 78.233) * 43758.5453
    return v - np.floor(v)


def lettering(text, r_mid, size, repeat=2):
    """A square picture of text bent around the hub; 1 unit of r is 200 px."""
    img = Image.new('L', (1000, 1000)); font = ImageFont.truetype('C:/Windows/Fonts/ariblk.ttf', int(size * 200))
    chars, half = list(text), [font.getlength(c) / 2 for c in text]
    total = sum(half) * 2 * 1.06
    for k in range(repeat):
        pos = -total / 2
        for ch, h in zip(chars, half):
            pos += h * 1.06
            angle = pos / (r_mid * 200) + k * 2 * np.pi / repeat
            pos += h * 1.06
            tile = Image.new('L', (240, 240)); ImageDraw.Draw(tile).text((120, 120), ch, font=font, fill=255, anchor='mm')
            tile = tile.rotate(-np.degrees(angle), resample=Image.BICUBIC)
            x, y = 500 + np.sin(angle) * r_mid * 200, 500 - np.cos(angle) * r_mid * 200
            img.paste(255, (int(x - 120), int(y - 120)), tile)
    return np.asarray(img, f32) / 255


TEXT = {1: lettering('25 KG', 1.36, 0.50), 2: lettering('20 KG', 1.66, 0.22), 3: lettering('10 KG', 0.85, 0.30)}


def part(name, sdf, kind, i=None):
    w, h = W * AA, H * AA
    px, py = np.meshgrid((np.arange(w, dtype=f32) + 0.5) / w - 0.5, 0.5 - (np.arange(h, dtype=f32) + 0.5) / h)
    d = norm((fwd + px[..., None] * SPAN * right + py[..., None] * SPAN * H / W * up).astype(f32)).reshape(-1, 3)
    o = cam.astype(f32); t = np.full(len(d), DIST - 8, f32); live = np.arange(len(d))
    for _ in range(110):
        p = o + d[live] * t[live, None]
        dist = sdf(p[:, 0], np.hypot(p[:, 1], p[:, 2])).astype(f32)
        t[live] += dist * 0.9
        live = live[(dist > 0.0012) & (t[live] < DIST + 9)]
        if not len(live):
            break
    p = o + d * t[:, None]
    hit = np.flatnonzero((np.abs(sdf(p[:, 0], np.hypot(p[:, 1], p[:, 2]))) < 0.006) & (t < DIST + 9))
    p, v = p[hit], -d[hit]
    x, r, th = p[:, 0], np.hypot(p[:, 1], p[:, 2]), np.arctan2(p[:, 2], p[:, 1])
    e = 0.004
    nx = sdf(x + e, r) - sdf(x - e, r); nr = sdf(x, r + e) - sdf(x, r - e)
    face = np.abs(nx) / np.maximum(np.hypot(nx, nr), 1e-6)
    rad = np.stack([np.zeros_like(r), np.cos(th), np.sin(th)], -1); tan = np.stack([np.zeros_like(r), -np.sin(th), np.cos(th)], -1)

    # Surfaces: diffuse color, how much it mirrors, roughness, and what the app tints.
    n = len(p)
    albedo, metal, rough, paint = np.full((n, 3), 0.03, f32), np.zeros(n, f32), np.full(n, 0.3, f32), np.zeros(n, f32)
    bend = np.zeros((n, 3), f32)
    if kind in ('chrome', 'steel'):
        metal[:] = 0.92 if kind == 'chrome' else 0.75; rough[:] = 0.05 if kind == 'chrome' else 0.16
        if name == 'shaft':  # diamond knurl, with smooth bands
            a = np.abs(x); k = ((a > 0.75) & (a < 2.85)).astype(f32) * (np.abs(a - 1.75) > 0.04)
            g1, g2 = np.sin(th * 13 + x * 46), np.sin(th * 13 - x * 46)
            bend += (k * 0.34)[:, None] * ((g1 + g2)[:, None] * tan + (g1 - g2)[:, None] * np.array([1, 0, 0], f32))
            rough += k * 0.12; metal -= k * 0.25
        elif name.startswith('sleeve'):
            bend[:, 0] += 0.05 * np.sin(x * 130)
    else:
        c, q = CX[i], PL[i]; s = np.abs(np.abs(x) - c)
        hub = r < q['hub'] + 0.005
        u = np.clip(500 + p[:, 2] * -200 * np.sign(x) * np.where(np.sign(nx) == np.sign(x), 1, -1), 0, 999)
        z = np.clip(500 - p[:, 1] * 200, 0, 999)
        ink = TEXT[i][z.astype(int), u.astype(int)] * (face > 0.8) * (s > q['t'] / 2 - 0.2)
        grain = (noise(np.floor(th * 260), np.floor(r * 170 + x * 170)) - 0.5)
        if kind == 'color':
            paint[:] = 1; rough[:] = 0.30
        elif kind == 'rubber':
            albedo[:] = (0.030, 0.032, 0.037); rough[:] = 0.34
            paint[(np.abs(r - 1.555) < 0.022) & (face > 0.8)] = 1
        else:  # a machined steel plate: rings around the hub
            albedo[:] = (0.05, 0.052, 0.058); metal[:] = 0.62; rough[:] = 0.20
            bend += (0.05 * np.sin(r * 150) * (face > 0.8))[:, None] * rad
        if kind != 'steelplate':
            bend += (grain * 0.10)[:, None] * tan
        dark = 0.06 if kind == 'steelplate' else 0.86
        albedo = albedo * (1 - ink[:, None]) + dark * ink[:, None]; paint *= 1 - ink; metal *= 1 - ink
        metal[hub] = 0.85; rough[hub] = 0.12; paint[hub] = 0; albedo[hub] = 0.05
        bend[hub] = ((0.05 * np.sin(r * 190))[:, None] * rad)[hub]
    nrm = norm(nx[:, None] * np.array([1, 0, 0], f32) + nr[:, None] * rad + bend * 2 * e).astype(f32)

    # Shade from what stands around it, and the key light's soft shadow.
    ao = np.ones(n, f32); lit = np.ones(n, f32)
    for step in (0.06, 0.14, 0.28, 0.5):
        q = p + nrm * step; ao -= np.clip(step - everything(q[:, 0], np.hypot(q[:, 1], q[:, 2])), 0, 1) * 0.34 / step ** 0.5 * 0.6
    ao = np.clip(ao, 0.12, 1); tt = np.full(n, 0.07, f32)
    for _ in range(18):
        q = p + nrm * 0.02 + KEY * tt[:, None]; dd = everything(q[:, 0], np.hypot(q[:, 1], q[:, 2]))
        lit = np.minimum(lit, np.clip(dd * 7 / tt + 0.1, 0, 1)); tt += np.clip(dd, 0.05, 0.4)
    dot = lambda a, b: np.clip((a * b).sum(-1), 0, 1)
    diff = (1.15 * dot(nrm, KEY) * lit + 0.30 * dot(nrm, RIM) + 0.62 * dot(nrm, SIDE) + 0.16 + 0.12 * nrm[:, 1]) * ao
    nv = dot(nrm, v); fres = (1 - nv) ** 5
    spec = np.zeros((n, 3), f32)
    for lo, hi in ((0, 0.1), (0.1, 0.25), (0.25, 1)):
        k = np.flatnonzero((rough >= lo) & (rough < hi))
        if len(k):
            m = v[k]; R = norm(2 * (nrm[k] * m).sum(-1, keepdims=True) * nrm[k] - m)
            spec[k] = env(R, (lo + hi) / 2 if hi < 1 else 0.42)
    spec *= (metal * 0.62 + (1 - metal) * (0.035 + 0.5 * fres * (1 - rough)))[:, None] * (0.35 + 0.65 * ao)[:, None]

    tone = lambda c: np.clip(1 - np.exp(-c * 1.25), 0, 1) ** (1 / 2.2)
    plain = tone(albedo * diff[:, None] + spec)
    shade = np.clip(tone(np.clip(diff, 0, 4) * 0.95), 0, 1); gloss = tone(spec * 0.9) * 0.75
    rgb = np.zeros((w * h, 3), f32); alpha = np.zeros(w * h, f32); mask = np.zeros(w * h, f32)
    over = np.clip(1 - shade, 0, 1) + gloss.max(-1) * 0.6
    over = np.clip(np.maximum(over, gloss.max(-1)), 0, 1)
    rgb[hit] = plain * (1 - paint[:, None]) + gloss * paint[:, None]
    alpha[hit] = (1 - paint) + paint * over
    mask[hit] = paint
    down = lambda a: a.reshape(H, AA, W, AA, -1).mean((1, 3))
    rgb, alpha, mask = down(rgb), down(alpha)[..., 0], down(mask)[..., 0]
    body = np.dstack([np.clip(rgb / np.maximum(alpha, 1e-4)[..., None], 0, 1), alpha])
    return body, mask if mask.max() > 0 else None


def floor():
    """Where the plates stand: soft black under each stack, darkest at the point of contact."""
    w, h = W // 3, H // 3
    px, py = np.meshgrid((np.arange(w) + 0.5) / w - 0.5, 0.5 - (np.arange(h) + 0.5) / h)
    d = fwd + px[..., None] * SPAN * right + py[..., None] * SPAN * H / W * up
    t = (-PL[1]['R'] - cam[1]) / np.minimum(d[..., 1], -1e-4)
    x, z = cam[0] + d[..., 0] * t, cam[2] + d[..., 2] * t
    a = np.zeros((h, w))
    for side in (-1, 1):
        s = x * side - 4.3
        a = np.maximum(a, 0.50 * np.exp(-(s / 1.15) ** 2 - (z / 1.5) ** 2))
        a = np.maximum(a, 0.85 * np.exp(-((s + 0.3) / 0.42) ** 4 - (z / 0.42) ** 2))
    a = np.maximum(a, 0.22 * np.exp(-(x / 5.4) ** 6 - (z / 0.5) ** 2))
    return np.dstack([np.zeros((h, w, 3)), a * (d[..., 1] < 0)])


PARTS = []
for side in (-1, 1):
    tag = 'L' if side < 0 else 'R'
    row = [(f'collar{tag}', on(side, collar), 'chrome', None)]
    row += [(f'plate{i}{tag}', plate_of(side, i), {1: 'color', 2: 'rubber', 3: 'steelplate'}[i], i) for i in (1, 2, 3)] + [(f'clip{tag}', on(side, clip), 'steel', None)]
    PARTS.append((f'sleeve{tag}', on(side, sleeve), 'chrome', None)) if side < 0 else None
    if side < 0:
        PARTS += row[::-1]
        PARTS.append(('shaft', shaft, 'chrome', None))
    else:
        PARTS += [row[0], ('sleeveR', on(1, sleeve), 'chrome', None)] + row[1:]


def main():
    preview = Image.new('RGBA', (W, H), (24, 62, 160, 255)) if '--preview' in sys.argv else None
    if not preview:
        os.makedirs(OUT, exist_ok=True)
    sheet = {}

    def save(name, rgba):
        image = Image.fromarray((np.clip(rgba, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA')
        x0, y0, x1, y1 = image.getchannel('A').point(lambda v: 255 if v > 2 else 0).getbbox()
        image.crop((x0, y0, x1, y1)).save(os.path.join(OUT, name + '.webp'), quality=88, alpha_quality=92, method=6)
        sheet[name] = [round(x0 / W, 5), round(y0 / W, 5), round((x1 - x0) / W, 5), round((y1 - y0) / W, 5)]

    shadow = floor()
    if preview:
        preview.alpha_composite(Image.fromarray((shadow * 255).astype(np.uint8), 'RGBA').resize((W, H), Image.BICUBIC))
    else:
        Image.fromarray((shadow * 255).astype(np.uint8), 'RGBA').save(os.path.join(OUT, 'floor.webp'), quality=80, method=6)
    for name, sdf, kind, i in PARTS:
        body, mask = part(name, sdf, kind, i)
        if preview:
            if mask is not None:
                tint = np.dstack([np.full((H, W, 3), (0.231, 0.51, 0.965)), mask]); preview.alpha_composite(Image.fromarray((tint * 255).astype(np.uint8), 'RGBA'))
            preview.alpha_composite(Image.fromarray((body * 255).astype(np.uint8), 'RGBA'))
            continue
        save(name, body)
        if mask is not None:
            save(name + 'Tint', np.dstack([np.ones((H, W, 3)), mask]))
        if name == 'sleeveR':  # what shows in front of each plate once it is on
            for i in (1, 2, 3):
                cut = CX[i] + PL[i]['t'] / 2
                front, _ = part('sleeveR', lambda x, r, c=cut: np.maximum(sleeve(x, r), c - x), 'chrome')
                save(f'sleeveR{i}', front)
        print(name, flush=True)
    if preview:
        preview.save(sys.argv[sys.argv.index('--preview') + 1])
        return
    a, b = project([-4.4, 0, 0]), project([-7.4, 0, 0]); c, d = project([4.4, 0, 0]), project([7.4, 0, 0]); k = H / W
    sheet['_axis'] = {'L': [round(b[0] - a[0], 4), round((b[1] - a[1]) * k, 4)], 'R': [round(d[0] - c[0], 4), round((d[1] - c[1]) * k, 4)]}
    sheet['_hub'] = {'L': [round(project([-X1, 0, 0])[0], 4), round(project([-X1, 0, 0])[1] * k, 4)], 'R': [round(project([X3, 0, 0])[0], 4), round(project([X3, 0, 0])[1] * k, 4)]}
    sheet['_ratio'] = k
    json.dump(sheet, open(os.path.join(OUT, 'parts.json'), 'w'), indent=1)


main()
