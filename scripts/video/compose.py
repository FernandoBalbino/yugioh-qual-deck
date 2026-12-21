"""Builds the tutorial video from the captures in cap/.

1080x1920, 30 fps. Camera zoom, a drawn mouse arrow, click ripples, screen
transitions and step captions are composited here; page motion (scrolls,
loading dialog) comes from the real frames. One mp4 per scene, then joined.
Needs: pip install playwright opencv-python-headless pycairo pillow numpy, and ffmpeg.
Usage: python3 compose.py [scene ...]   (scenes: A B C D; default all + join)
       python3 compose.py --still 3.2 9.0   (writes stills at those seconds)
"""
import json, math, os, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__))
from functools import lru_cache
import cairo
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

CAP = os.path.join(HERE, '.cap')
OUTD = os.path.join(HERE, '.out')
os.makedirs(OUTD, exist_ok=True)
FPS = 30
OW, OH = 1080, 1920
VW, VH = 405, 720           # page viewport in CSS px
SRC = 3                     # capture scale (1215x2160)
K = OW / VW                 # output px per CSS px at zoom 1
BG = (239, 236, 236)        # #ececef in BGR
META = json.load(open(f'{CAP}/meta.json'))
FONT = os.path.join(HERE, 'Manrope.ttf')  # https://raw.githubusercontent.com/google/fonts/main/ofl/manrope/Manrope%5Bwght%5D.ttf


def clamp(x, a=0.0, b=1.0):
    return max(a, min(b, x))


def ease(t):
    t = clamp(t)
    return 4 * t * t * t if t < .5 else 1 - (-2 * t + 2) ** 3 / 2


def ease_out(t):
    t = clamp(t)
    return 1 - (1 - t) ** 3


@lru_cache(maxsize=12)
def img(name):
    im = cv2.imread(f'{CAP}/{name}.jpg', cv2.IMREAD_COLOR)
    assert im is not None, name
    return im


def center(b):
    return (b['x'] + b['w'] / 2, b['y'] + b['h'] / 2)


PILL = center(META['tierPill'])
TILE = center(META['deckTile'])
BTN = center(META['printBtn'])
N_TIER = META['tierScroll']['frames']
N_DECK = META['deckScroll']['frames']
N_LOAD = META['loadFrames']

# ---------------------------------------------------------------- timeline
SCENES = {'A': (0.0, 5.6), 'B': (5.6, 10.5), 'C': (10.5, 16.0), 'D': (16.0, 24.8)}
TOTAL = 24.8


def lerp(a, b, t):
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)


def curve(p0, p1, ctrl, t):
    """Quadratic bezier: the arrow moves on a soft arc, like a hand."""
    t = ease(t)
    a = lerp(p0, ctrl, t); b = lerp(ctrl, p1, t)
    return lerp(a, b, t)


def page_at(t):
    """(image, zoom, zoom center) of the page under the overlays."""
    if t < 5.6:
        z = 1.0
        if 0.3 <= t < 2.9:
            z = 1 + 0.14 * ease((t - 0.3) / 2.3)
        elif 2.9 <= t < 4.4:
            z = 1 + 0.14 * (1 - ease((t - 2.9) / 1.5))
        return ('home', z, (202, 400))
    if t < 10.5:
        u = t - 5.6
        if u < 1.2:
            return ('tiers_top', 1, None)
        i = min(N_TIER - 1, int(round((u - 1.2) * FPS)))
        return (f'tiers_scroll_{i:03d}', 1, None)
    if t < 16.0:
        u = t - 10.5
        if u < 1.3:
            return ('deck_top', 1, None)
        i = min(N_DECK - 1, int(round((u - 1.3) * FPS)))
        return (f'deck_scroll_{i:03d}', 1, None)
    u = t - 16.0
    if u < 0.35:
        return (f'deck_scroll_{N_DECK - 1:03d}', 1, None)
    if u < 5.52:
        i = min(N_LOAD - 1, int(round((u - 0.35) * FPS)))
        return (f'load_{i:03d}', 1, None)
    return ('done', 1, None)


def transition_at(t):
    """(previous page name, progress 0..1, rise) while a screen change happens."""
    for start, prev, dur, rise in ((5.6, 'home', .4, True), (10.5, f'tiers_scroll_{N_TIER - 1:03d}', .4, True),
                                   (16.0, f'deck_scroll_{N_DECK - 1:03d}', .35, False), (21.52, f'load_{N_LOAD - 1:03d}', .33, False)):
        if start <= t < start + dur:
            return prev, (t - start) / dur, rise
    return None


def cursor_at(t):
    """(x, y) in page CSS px, alpha, press 0..1."""
    mid = (215, 455)
    if t < 5.6:
        a = clamp((t - 1.0) / 0.3)
        if t < 3.0:
            wob = (6 * math.sin(t * 1.7), 4 * math.sin(t * 2.3))
            p = (mid[0] + wob[0] * clamp(t - 1), mid[1] + wob[1] * clamp(t - 1))
        else:
            start = (mid[0] + 6 * math.sin(3.0 * 1.7), mid[1] + 4 * math.sin(3.0 * 2.3))
            p = curve(start, PILL, (340, 330), (t - 3.0) / 1.5)
        return p, a, press(t, 4.65)
    if t < 10.5:
        u = t - 5.6
        p1, p2 = (285, 470), (292, 530)
        if u < 0.7:
            p = PILL
        elif u < 1.6:
            p = curve(PILL, p1, (380, 260), (u - 0.7) / 0.9)
        elif u < 3.2:
            p = lerp(p1, p2, ease((u - 1.6) / 1.5))
        else:
            p = curve(p2, TILE, (170, 520), (u - 3.2) / 0.9)
        return p, 1, press(u, 4.3)
    if t < 16.0:
        u = t - 10.5
        p1, p2 = (300, 500), (306, 540)
        if u < 0.6:
            p = TILE
        elif u < 1.5:
            p = curve(TILE, p1, (150, 560), (u - 0.6) / 0.9)
        elif u < 4.0:
            p = lerp(p1, p2, ease((u - 1.5) / 2.4))
        else:
            p = curve(p2, BTN, (330, 420), (u - 4.0) / 0.9)
        return p, 1, press(u, 5.05)
    u = t - 16.0
    return BTN, 1 - clamp((u - 0.25) / 0.3), 0


def press(u, at):
    d = u - at
    if 0 <= d < 0.32:
        return math.sin(math.pi * d / 0.32)
    return 0


RIPPLES = [  # time, page point, color (BGR), light?
    (4.65, PILL, (17, 14, 14)),
    (5.6 + 4.3, TILE, (17, 14, 14)),
    (10.5 + 5.05, BTN, (255, 255, 255)),
]

CAPTIONS = [  # start, end, badge, text
    (0.45, 3.0, '', 'Quer só baixar um deck?'),
    (3.0, 5.75, '1', 'Toque em Tier list'),
    (5.85, 10.6, '2', 'Escolha um deck'),
    (10.75, 16.2, '3', 'Toque em Imprimir deck'),
    (16.35, 21.6, '', 'Espere o PDF ficar pronto'),
    (21.7, 24.4, '✓', 'O PDF baixa sozinho!'),
]

# ---------------------------------------------------------------- drawing
@lru_cache(maxsize=4)
def cursor_sprite(scale=1.0):
    """Classic arrow pointer, white with a dark outline and a soft shadow (BGRA)."""
    s = 3.35 * scale
    pts = [(0, 0), (0, 17.2), (4.1, 13.3), (7.1, 20.1), (9.9, 18.9), (7.0, 12.2), (12.5, 12.2)]
    pad = 26
    w, h = int(13 * s + pad * 2), int(21 * s + pad * 2)
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, w, h)
    cr = cairo.Context(surf)

    def path(dx, dy):
        cr.new_path()
        for i, (x, y) in enumerate(pts):
            (cr.move_to if i == 0 else cr.line_to)(pad + dx + x * s, pad + dy + y * s)
        cr.close_path()
    path(3, 5); cr.set_source_rgba(0, 0, 0, .35); cr.fill()
    arr = np.ndarray((h, w, 4), np.uint8, surf.get_data()).copy()
    shadow = cv2.GaussianBlur(arr[:, :, 3], (0, 0), 4)
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, w, h)
    cr = cairo.Context(surf)
    cr.set_line_join(cairo.LINE_JOIN_ROUND)
    path(0, 0); cr.set_source_rgb(1, 1, 1); cr.fill_preserve()
    cr.set_source_rgb(.06, .06, .07); cr.set_line_width(2.6 * scale); cr.stroke()
    top = np.ndarray((h, w, 4), np.uint8, surf.get_data()).copy()
    out = np.zeros_like(top)
    a_top = top[:, :, 3:4].astype(np.float32) / 255
    a_sh = (shadow.astype(np.float32) / 255 * .55)[:, :, None]
    a = a_top + a_sh * (1 - a_top)
    rgb = top[:, :, :3].astype(np.float32)  # premultiplied BGR from cairo
    out[:, :, :3] = np.clip(rgb, 0, 255).astype(np.uint8)
    out[:, :, 3] = np.clip(a[:, :, 0] * 255, 0, 255).astype(np.uint8)
    return out, pad


def paste(frame, sprite, x, y, alpha=1.0, premult=True):
    """Alpha-composites a BGRA sprite at (x, y) (top-left)."""
    h, w = sprite.shape[:2]
    x0, y0 = max(0, x), max(0, y)
    x1, y1 = min(frame.shape[1], x + w), min(frame.shape[0], y + h)
    if x1 <= x0 or y1 <= y0:
        return
    sp = sprite[y0 - y:y1 - y, x0 - x:x1 - x].astype(np.float32)
    a = sp[:, :, 3:4] / 255 * alpha
    roi = frame[y0:y1, x0:x1].astype(np.float32)
    col = sp[:, :, :3] * alpha if premult else sp[:, :, :3] * a
    frame[y0:y1, x0:x1] = np.clip(col + roi * (1 - a), 0, 255).astype(np.uint8)


@lru_cache(maxsize=8)
def caption_sprite(badge, text):
    """Dark pill with a gold step badge (BGRA, premultiplied)."""
    font = ImageFont.truetype(FONT, 46); font.set_variation_by_name('ExtraBold')
    bfont = ImageFont.truetype(FONT, 40); bfont.set_variation_by_name('ExtraBold')
    tw = font.getbbox(text)[2]
    badge_d = 70 if badge else 0
    padx, h = 40, 112
    w = padx * 2 + tw + (badge_d + 22 if badge else 0)
    sh = 30
    im = Image.new('RGBA', (w + sh * 2, h + sh * 2), (0, 0, 0, 0))
    shadow = Image.new('L', im.size, 0)
    ImageDraw.Draw(shadow).rounded_rectangle((sh, sh + 10, sh + w, sh + h + 10), radius=h // 2, fill=110)
    shadow = np.array(shadow)
    shadow = cv2.GaussianBlur(shadow, (0, 0), 14)
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((sh, sh, sh + w, sh + h), radius=h // 2, fill=(14, 14, 17, 238))
    x = sh + padx
    if badge:
        cy = sh + h // 2
        d.ellipse((x, cy - badge_d // 2, x + badge_d, cy + badge_d // 2), fill=(201, 166, 91, 255))
        if badge == '✓':  # the font has no check mark: draw it
            bx = x + badge_d / 2
            d.line([(bx - 15, cy + 1), (bx - 4, cy + 12), (bx + 16, cy - 11)], fill=(14, 14, 17, 255), width=8, joint='curve')
        else:
            d.text((x + badge_d / 2, cy + 1), badge, font=bfont, fill=(14, 14, 17, 255), anchor='mm')
        x += badge_d + 22
    d.text((x, sh + h // 2 + 2), text, font=font, fill=(255, 255, 255, 255), anchor='lm')
    arr = np.array(im).astype(np.float32)
    a = arr[:, :, 3:4] / 255
    sa = (shadow.astype(np.float32) / 255)[:, :, None] * .5
    out_a = a + sa * (1 - a)
    out = np.zeros(arr.shape, np.float32)
    out[:, :, :3] = arr[:, :, [2, 1, 0]] * a  # premultiplied BGR
    out[:, :, 3:4] = out_a * 255
    return out.astype(np.uint8)


def camera(z, c):
    """Affine page CSS px -> output px, plus the source->output warp matrix."""
    if z <= 1.0001 or c is None:
        return 0.0, 0.0, K
    cw, ch = VW / z, VH / z
    x0 = clamp(c[0] - cw / 2, 0, VW - cw)
    y0 = clamp(c[1] - ch / 2, 0, VH - ch)
    return x0, y0, K * z


@lru_cache(maxsize=4)
def base_resized(name):
    return cv2.resize(img(name), (OW, OH), interpolation=cv2.INTER_AREA)


def render_page(name, z, c):
    x0, y0, s = camera(z, c)
    if s == K:
        return base_resized(name).copy(), (x0, y0, s)
    m = s / SRC  # source px -> output px
    M = np.float32([[m, 0, -x0 * s], [0, m, -y0 * s]])
    return cv2.warpAffine(img(name), M, (OW, OH), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE), (x0, y0, s)


def to_out(p, cam):
    x0, y0, s = cam
    return ((p[0] - x0) * s, (p[1] - y0) * s)


def frame_at(t):
    name, z, c = page_at(t)
    frame, cam = render_page(name, z, c)

    tr = transition_at(t)
    if tr:
        prev, k, rise = tr
        k = ease_out(k)
        old = base_resized(prev)
        if rise:  # the site's "rise": the new screen comes up 16 px while fading in
            shift = int(round(16 * K * (1 - k)))
            new = np.empty_like(frame); new[:] = BG
            new[shift:] = frame[:OH - shift]
            frame = cv2.addWeighted(new, k, old, 1 - k, 0)
        else:
            frame = cv2.addWeighted(frame, k, old, 1 - k, 0)

    # fade in from the page background at the start, out at the end (the video loops)
    edge = min(clamp(t / 0.5), clamp((TOTAL - t) / 0.55))
    if edge < 1:
        bg = np.empty_like(frame); bg[:] = BG
        frame = cv2.addWeighted(frame, edge, bg, 1 - edge, 0)

    # click ripples
    for at, p, color in RIPPLES:
        d = t - at
        if 0 <= d < 0.55:
            k = d / 0.55
            x, y = to_out(p, cam)
            r = int(18 + 92 * ease_out(k))
            over = frame.copy()
            cv2.circle(over, (int(x), int(y)), r, color, -1, cv2.LINE_AA)
            frame = cv2.addWeighted(over, .28 * (1 - k), frame, 1 - .28 * (1 - k), 0)
            cv2.circle(frame, (int(x), int(y)), r, color, 3, cv2.LINE_AA) if k < .15 else None

    # caption
    for i, (a, b, badge, text) in enumerate(CAPTIONS):
        if a <= t < b + 0.2:
            fin = ease_out((t - a) / 0.3)
            fout = 1 - clamp((t - b) / 0.2)
            al = fin * fout * edge
            if al <= 0:
                continue
            sp = caption_sprite(badge, text)
            y = int(1640 - sp.shape[0] / 2 + 18 * (1 - fin))
            paste(frame, sp, int(OW / 2 - sp.shape[1] / 2), y, al)

    # cursor
    p, alpha, pr = cursor_at(t)
    alpha *= edge
    if alpha > 0.01:
        sp, pad = cursor_sprite(round(1 - 0.16 * pr, 2))
        x, y = to_out(p, cam)
        paste(frame, sp, int(round(x - pad)), int(round(y - pad)), alpha)
    return frame


def encode(frames_iter, path):
    tmp = path + '.part.mp4'
    cmd = ['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', f'{OW}x{OH}', '-r', str(FPS), '-i', '-',
           '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '25', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-g', '60', tmp]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for f in frames_iter:
        proc.stdin.write(f.tobytes())
    proc.stdin.close()
    if proc.wait() != 0:
        raise SystemExit('ffmpeg failed for ' + path)
    os.replace(tmp, path)


def scene_frames(key):
    a, b = SCENES[key]
    for i in range(round(a * FPS), round(b * FPS)):
        yield frame_at(i / FPS)


if __name__ == '__main__':
    args = sys.argv[1:]
    if args and args[0] == '--still':
        for s in args[1:]:
            cv2.imwrite(f'{OUTD}/still_{s}.jpg', frame_at(float(s)), [cv2.IMWRITE_JPEG_QUALITY, 90])
        raise SystemExit
    keys = args or list(SCENES)
    for k in keys:
        encode(scene_frames(k), f'{OUTD}/scene_{k}.mp4')
        print('scene', k, 'ok', flush=True)
    if not args:
        with open(f'{OUTD}/list.txt', 'w') as fh:
            fh.writelines(f"file 'scene_{k}.mp4'\n" for k in SCENES)
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', f'{OUTD}/list.txt', '-c', 'copy',
                        '-movflags', '+faststart', f'{OUTD}/tutorial.part.mp4'], check=True)
        os.replace(f'{OUTD}/tutorial.part.mp4', f'{OUTD}/tutorial.mp4')
        print('joined', flush=True)
