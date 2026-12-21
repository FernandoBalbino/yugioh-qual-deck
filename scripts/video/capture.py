"""Captures real screenshots of the Qual Deck site for the tutorial video (assets/tutorial.mp4).
Usage: python3 -m http.server 8080 (in the repo), then python3 scripts/video/capture.py [site url]

Viewport 405x720 CSS px at 3x = 1215x2160 JPEGs (headroom for a gentle zoom; the
video is 1080x1920). Every moment that moves on the page (scrolls, the loading
dialog) is captured frame by frame at 30 fps; still moments are a single shot.
Writes cap/*.jpg and cap/meta.json (positions in CSS px, viewport-relative).
"""
import json, math, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
from playwright.sync_api import sync_playwright

SITE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8080/'
OUT = os.path.join(HERE, '.cap')
DECK = 'blue-eyes'
FPS = 30
W, H, DPR = 405, 720, 3
os.makedirs(OUT, exist_ok=True)
meta = {}

def ease(t):  # easeInOutCubic
    return 4 * t * t * t if t < .5 else 1 - (-2 * t + 2) ** 3 / 2

def shot(page, name):
    page.screenshot(path=f'{OUT}/{name}.jpg', type='jpeg', quality=92)

def settle(page):
    try: page.wait_for_load_state('networkidle', timeout=8000)
    except Exception: pass
    page.evaluate("document.fonts.ready")
    # images on screen only (lazy ones below the fold load when scrolled to), with a time limit
    page.evaluate("""() => Promise.race([
      Promise.all([...document.images].filter(i => { const r = i.getBoundingClientRect(); return !i.complete && r.bottom > 0 && r.top < innerHeight; })
        .map(i => new Promise(r => { i.onload = i.onerror = r; }))),
      new Promise(r => setTimeout(r, 8000))])""")
    page.wait_for_timeout(300)

def preload_scroll(page):
    total = page.evaluate('document.documentElement.scrollHeight')
    for y in range(0, total, 300):
        page.evaluate(f'window.scrollTo(0, {y})'); page.wait_for_timeout(60)
    settle(page)
    page.evaluate('window.scrollTo(0, 0)'); page.wait_for_timeout(200)

def scroll_frames(page, prefix, y0, y1, seconds):
    n = round(seconds * FPS)
    for i in range(n + 1):
        y = y0 + (y1 - y0) * ease(i / n)
        page.evaluate(f'window.scrollTo(0, {y:.2f})')
        shot(page, f'{prefix}_{i:03d}')
    return n + 1

def box(page, selector):
    b = page.locator(selector).first.bounding_box()
    return {'x': b['x'], 'y': b['y'], 'w': b['width'], 'h': b['height']}

with sync_playwright() as p:
    browser = p.chromium.launch(args=['--hide-scrollbars'])
    ctx = browser.new_context(viewport={'width': W, 'height': H}, device_scale_factor=DPR, is_mobile=True, has_touch=True)
    # calm, deterministic page: no CSS animations, rows always rendered
    ctx.add_init_script("""
      addEventListener('DOMContentLoaded', () => {
        const s = document.createElement('style');
        s.textContent = '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}'
          + '.tier-row{content-visibility:visible!important}';
        document.head.appendChild(s);
      });
    """)
    page = ctx.new_page()

    # 1. home
    page.goto(SITE + '#/')
    page.wait_for_selector('#heroStage.live', timeout=30000)
    settle(page)
    page.wait_for_timeout(1500)
    shot(page, 'home')
    meta['tierPill'] = box(page, '#intro .pill-link')

    # 2. tier list
    page.goto(SITE + '#/tier-list')
    page.wait_for_selector('#tierRows .tier-decks a')
    preload_scroll(page)
    shot(page, 'tiers_top')
    tile = page.locator(f'#tierRows a[href="#/deck/{DECK}"]').first
    doc_y = page.evaluate(f'''() => {{ const r = document.querySelector('#tierRows a[href="#/deck/{DECK}"]').getBoundingClientRect(); return r.top + scrollY; }}''')
    max_scroll = page.evaluate('document.documentElement.scrollHeight - innerHeight')
    target = min(max_scroll, max(0, doc_y - H * 0.42))
    meta['tierScroll'] = {'to': target, 'frames': scroll_frames(page, 'tiers_scroll', 0, target, 1.9)}
    meta['deckTile'] = box(page, f'#tierRows a[href="#/deck/{DECK}"] img')

    # 3. deck page
    page.goto(SITE + f'#/deck/{DECK}')
    page.wait_for_selector('#printDeck', timeout=30000)
    try:
        page.wait_for_selector('#fanStage.live', timeout=20000)
    except Exception:
        pass
    preload_scroll(page)
    page.wait_for_timeout(1200)
    shot(page, 'deck_top')
    btn_y = page.evaluate("() => { const r = document.getElementById('printDeck').getBoundingClientRect(); return r.top + scrollY; }")
    target = min(page.evaluate('document.documentElement.scrollHeight - innerHeight'), max(0, btn_y - H * 0.45))
    meta['deckScroll'] = {'to': target, 'frames': scroll_frames(page, 'deck_scroll', 0, target, 2.6)}
    meta['printBtn'] = box(page, '#printDeck')

    # 4. loading dialog, driven by hand (same markup as the real one)
    list_ = page.evaluate(f"fetch('lists/{DECK}.json').then(r => r.json())")
    rows = [r for r in list_['main'] + list_['extra'] if len(r) > 3]
    unique = len({r[3] for r in rows}); copies = sum(r[2] for r in rows)
    pages = math.ceil(copies / 9)
    meta['deck'] = {'unique': unique, 'copies': copies, 'pages': pages}
    page.evaluate("""() => {
      const d = document.getElementById('printing');
      d.className = 'printing';
      document.getElementById('pTitle').textContent = 'Baixando deck…';
      document.getElementById('pLabel').textContent = 'Buscando as cartas no YGO Proxies…';
      document.getElementById('pNote').textContent = 'A primeira vez que uma carta é gerada leva alguns segundos; depois ela sai na hora.';
      document.getElementById('pActions').innerHTML = '<button type="button" class="cta ghost">Cancelar</button>';
      d.style.setProperty('--p', 0);
      d.showModal();
      document.activeElement?.blur();
    }""")
    page.wait_for_timeout(600)
    settle(page)
    n = round(5.2 * FPS)
    for i in range(n):
        t = i / FPS
        # same motion as the CSS: one turn every 1.8 s with the site's ease
        k = (t % 1.8) / 1.8
        turn = 1 - (1 - k) ** 3
        if t < 0.7:
            label, prog = 'Buscando as cartas no YGO Proxies…', 0
        else:
            f = min(1, (t - 0.7) / 4.3)
            done = max(1, round(unique * (1 - (1 - f) ** 1.6)))
            label, prog = f'Carta {done} de {unique}', done / unique
        page.evaluate(f"""() => {{
          document.querySelector('.p-card').style.transform = 'perspective(700px) rotateY({turn * 360:.2f}deg)';
          document.getElementById('pLabel').textContent = {json.dumps(label)};
          document.getElementById('printing').style.setProperty('--p', {prog:.4f});
        }}""")
        shot(page, f'load_{i:03d}')
    meta['loadFrames'] = n
    page.evaluate(f"""() => {{
      const d = document.getElementById('printing');
      d.classList.add('done');
      document.querySelector('.p-card').style.transform = '';
      document.getElementById('pTitle').textContent = 'PDF pronto!';
      document.getElementById('pLabel').textContent = '{copies} cartas em {pages} folhas A4';
      document.getElementById('pNote').innerHTML = 'O download começou sozinho. Se não apareceu, toque em Baixar PDF. Na impressora, use tamanho real (100%), sem “ajustar à página”.';
      document.getElementById('pActions').innerHTML = '<a class="cta" href="#">Baixar PDF</a><button type="button" class="cta ghost">Fechar</button>';
    }}""")
    page.wait_for_timeout(300)
    shot(page, 'done')
    page.evaluate("document.getElementById('printing').close()")
    page.wait_for_timeout(200)
    shot(page, 'deck_end')  # page under the dialog, for the fade-in

    json.dump(meta, open(f'{OUT}/meta.json', 'w'), indent=1)
    print(json.dumps(meta, indent=1))
    browser.close()
