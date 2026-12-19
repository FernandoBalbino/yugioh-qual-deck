// Cartas 3D com Three.js: leque da abertura, revelação "compre 3 cartas" e leque do deck.
import * as THREE from 'three';

export const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const cardUrl = (id, w = 420) => `https://s3.duellinksmeta.com/cards/${id}_w${w}.webp`;
export const artUrl = id => `art/${id}.webp`;

const W = 1, H = 1.458, R = 0.045, DEPTH = 0.014;
const ease = t => 1 - Math.pow(1 - t, 3);
const easeIO = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const seg = (t, a, d) => Math.min(1, Math.max(0, (t - a) / d));
const lerp = (a, b, k) => a + (b - a) * k;

function shape() {
  const s = new THREE.Shape(), x = -W / 2, y = -H / 2;
  s.moveTo(x + R, y); s.lineTo(x + W - R, y); s.quadraticCurveTo(x + W, y, x + W, y + R);
  s.lineTo(x + W, y + H - R); s.quadraticCurveTo(x + W, y + H, x + W - R, y + H);
  s.lineTo(x + R, y + H); s.quadraticCurveTo(x, y + H, x, y + H - R);
  s.lineTo(x, y + R); s.quadraticCurveTo(x, y, x + R, y);
  return s;
}
const FACE = (() => {
  const g = new THREE.ShapeGeometry(shape(), 6), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / W + 0.5, p.getY(i) / H + 0.5);
  return g;
})();
const EDGE = new THREE.ExtrudeGeometry(shape(), { depth: DEPTH, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, -DEPTH / 2);

const loader = new THREE.TextureLoader().setCrossOrigin('anonymous');
const cache = new Map();
function tex(url) {
  if (!cache.has(url)) {
    let done; const ready = new Promise(r => (done = r));
    const t = loader.load(url, () => done(), undefined, () => done());
    t.userData.ready = ready;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    t.userData.shared = true;
    cache.set(url, t);
  }
  return cache.get(url);
}

function roundRect(x, X, Y, w, h, r) {
  x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r);
  x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath();
}

// verso próprio do site (não imita o verso oficial)
let BACK;
function backTex() {
  if (BACK) return BACK;
  const c = document.createElement('canvas'); c.width = 420; c.height = 612;
  const x = c.getContext('2d');
  x.fillStyle = '#121216'; x.fillRect(0, 0, 420, 612);
  const g = x.createRadialGradient(210, 300, 20, 210, 300, 320);
  g.addColorStop(0, '#34323d'); g.addColorStop(1, '#121216');
  x.fillStyle = g; roundRect(x, 18, 18, 384, 576, 16); x.fill();
  x.strokeStyle = '#c9a65b'; x.lineWidth = 5; roundRect(x, 18, 18, 384, 576, 16); x.stroke();
  x.lineWidth = 1.5; roundRect(x, 32, 32, 356, 548, 10); x.stroke();
  for (let i = 0; i < 8; i++) {
    x.globalAlpha = 0.12 + (i % 2) * 0.1;
    x.beginPath(); x.ellipse(210, 306, 34 + i * 20, 52 + i * 31, 0, 0, Math.PI * 2); x.stroke();
  }
  x.globalAlpha = 1;
  x.fillStyle = '#e8d29b'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = '800 64px Manrope, system-ui, sans-serif'; x.fillText('QD', 210, 296);
  x.font = '700 17px Manrope, system-ui, sans-serif'; x.fillText('QUAL DECK?', 210, 350);
  BACK = new THREE.CanvasTexture(c); BACK.colorSpace = THREE.SRGBColorSpace; BACK.anisotropy = 4; BACK.userData.shared = true;
  return BACK;
}

let SHINE;
function shineTex() {
  if (SHINE) return SHINE;
  const c = document.createElement('canvas'); c.width = 256; c.height = 4;
  const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 256, 0);
  g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.42, 'rgba(255,255,255,0)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.55)'); g.addColorStop(0.58, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 256, 4);
  SHINE = new THREE.CanvasTexture(c); SHINE.userData.shared = true;
  return SHINE;
}

const EDGE_MAT = new THREE.MeshBasicMaterial({ color: 0xece7dc });
export function makeCard(front, back = backTex()) {
  const g = new THREE.Group();
  const f = new THREE.Mesh(FACE, new THREE.MeshBasicMaterial({ map: front }));
  f.position.z = DEPTH / 2 + 0.0005;
  const b = new THREE.Mesh(FACE, new THREE.MeshBasicMaterial({ map: back }));
  b.rotation.y = Math.PI; b.position.z = -DEPTH / 2 - 0.0005;
  const st = shineTex().clone(); st.wrapS = THREE.ClampToEdgeWrapping; st.repeat.set(0.6, 1); st.rotation = -0.5; st.center.set(0.5, 0.5);
  const s = new THREE.Mesh(FACE, new THREE.MeshBasicMaterial({ map: st, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.position.z = DEPTH / 2 + 0.001;
  g.add(new THREE.Mesh(EDGE, EDGE_MAT), f, b, s);
  g.userData.shine = st;
  g.userData.front = f;
  return g;
}
// só começa a animar quando as frentes carregaram, para nenhuma carta aparecer preta
function whenLoaded(s, cards) {
  s.held = true;
  const all = Promise.all(cards.map(c => c.userData.front.material.map.userData.ready));
  return Promise.race([all, new Promise(r => setTimeout(r, 2500))]).then(() => { s.held = false; s.loop(); return !s.dead; });
}
// brilho de foil: a faixa de luz corre conforme a carta gira
function glint(card, k) { card.userData.shine.offset.x = 0.9 - ((k % 2) + 2) % 2; }

class Stage {
  constructor(canvas, { fov = 30 } = {}) {
    this.canvas = canvas;
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.r.setPixelRatio(Math.min(devicePixelRatio, innerWidth < 700 ? 2 : 1.5));
    this.r.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(fov, 1, 0.1, 100);
    this.cam.position.z = 7;
    this.fit = { w: 4, h: 3 };
    this.tickers = [];
    this.t = 0;
    this.visible = true;
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(canvas);
    this.io = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; this.loop(); }); this.io.observe(canvas);
    this.onVis = () => this.loop(); document.addEventListener('visibilitychange', this.onVis);
    this.resize();
  }
  resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.r.setSize(w, h, false);
    this.cam.aspect = w / h;
    const tan = Math.tan(THREE.MathUtils.degToRad(this.cam.fov / 2));
    this.cam.position.z = Math.max(this.fit.h / 2 / tan, this.fit.w / 2 / (tan * this.cam.aspect));
    this.cam.updateProjectionMatrix();
    this.render();
  }
  loop() {
    const want = this.visible && !document.hidden && !this.dead && !this.held;
    if (want && !this.running) {
      this.running = true;
      let last = performance.now();
      const f = now => {
        if (!this.running) return;
        this.raf = requestAnimationFrame(f);
        const dt = Math.min((now - last) / 1000, 0.05); last = now;
        this.t += dt;
        for (const fn of this.tickers) fn(dt, this.t);
        this.render();
      };
      this.raf = requestAnimationFrame(f);
    } else if (!want && this.running) { this.running = false; cancelAnimationFrame(this.raf); }
  }
  render() { this.r.render(this.scene, this.cam); }
  dispose() {
    this.dead = true; this.running = false; cancelAnimationFrame(this.raf);
    this.ro.disconnect(); this.io.disconnect(); document.removeEventListener('visibilitychange', this.onVis);
    this.scene.traverse(o => {
      if (!o.material || o.material === EDGE_MAT) return;
      if (o.material.map && !o.material.map.userData.shared) o.material.map.dispose();
      o.material.dispose();
    });
    this.r.dispose(); this.r.forceContextLoss();
  }
}

// ponteiro/inclinação → leve rotação do grupo
function parallax(stage, group, amt = 0.18) {
  const target = { x: 0, y: 0 };
  const move = e => {
    const r = stage.canvas.getBoundingClientRect();
    target.y = ((e.clientX - r.left) / r.width - 0.5) * amt * 2;
    target.x = ((e.clientY - r.top) / r.height - 0.5) * amt;
  };
  addEventListener('pointermove', move, { passive: true });
  stage.tickers.push(() => {
    group.rotation.y += (target.y - group.rotation.y) * 0.06;
    group.rotation.x += (target.x - group.rotation.x) * 0.06;
  });
  return () => removeEventListener('pointermove', move);
}

// Abertura: leque de cartas reais distribuídas da pilha, flutuando; uma gira de vez em quando
export function hero(canvas, ids) {
  const s = new Stage(canvas, { fov: 28 });
  const n = ids.length, narrow = innerWidth < 900, spread = narrow ? 0.44 : 0.5;
  s.fit = { w: spread * (narrow ? Math.min(n, 5) - 1 : n - 1) + 1.25, h: H + 0.75 };
  s.resize();
  const group = new THREE.Group(); s.scene.add(group);
  const cards = ids.map((id, i) => {
    const c = makeCard(tex(cardUrl(id)));
    c.userData.a = i - (n - 1) / 2;
    c.userData.spin = 0;
    group.add(c);
    return c;
  });
  const off = parallax(s, group);
  const ready = whenLoaded(s, cards);
  let next = 3.2, who = 0;
  s.tickers.push((dt, t) => {
    for (const c of cards) {
      const a = c.userData.a, k = REDUCED ? 1 : ease(seg(t, 0.15 + Math.abs(a) * 0.09, 0.9));
      const bob = REDUCED ? 0 : Math.sin(t * 1.2 + a * 0.8) * 0.05;
      c.position.set(lerp(0, a * spread, k), lerp(-2.6, -Math.abs(a) * 0.1 + bob, k), -Math.abs(a) * 0.06 + a * 0.004);
      let ry = -a * 0.1 + (1 - k) * Math.PI;
      if (c.userData.spin > 0) { c.userData.spin = Math.max(0, c.userData.spin - dt / 1.3); ry += easeIO(1 - c.userData.spin) * Math.PI * 2; }
      c.rotation.set(0, ry, -a * 0.085);
      glint(c, ry / Math.PI + t * 0.05);
    }
    if (!REDUCED && t > next) { cards[who % n].userData.spin = 1; who += 2; next = t + 3.4; }
  });
  return { ready, dispose() { off(); s.dispose(); } };
}

// Face de deck desenhada em canvas: arte + nome + tier + afinidade
const TIER = { S: '#ff7f7f', A: '#ffbf7f', B: '#ffdf7f', C: '#f3f381', D: '#bfff7f' };
export function deckFace(d, pct) {
  const c = document.createElement('canvas'); c.width = 420; c.height = 612;
  const x = c.getContext('2d');
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const draw = img => {
    x.fillStyle = '#f7f6f2'; x.fillRect(0, 0, 420, 612);
    x.save(); roundRect(x, 22, 22, 376, 376, 14); x.clip();
    x.fillStyle = '#d9d7d0'; x.fillRect(22, 22, 376, 376);
    if (img) { const sc = Math.max(376 / img.width, 376 / img.height); x.drawImage(img, 210 - img.width * sc / 2, 210 - img.height * sc / 2, img.width * sc, img.height * sc); }
    x.restore();
    x.fillStyle = '#0d0d0f'; x.textBaseline = 'top'; x.textAlign = 'left';
    x.font = '800 36px Manrope, system-ui, sans-serif';
    const words = d.n.split(' '), lines = [];
    let line = '';
    for (const w of words) { const tryL = line ? line + ' ' + w : w; if (x.measureText(tryL).width > 370 && line) { lines.push(line); line = w; } else line = tryL; }
    lines.push(line);
    lines.slice(0, 2).forEach((l, i) => x.fillText(l, 26, 418 + i * 42));
    x.fillStyle = TIER[d.t]; roundRect(x, 26, 540, d.t === 'S' ? 150 : 104, 46, 23); x.fill();
    x.fillStyle = '#1a1a17'; x.font = '800 24px Manrope, system-ui, sans-serif'; x.textBaseline = 'middle';
    x.fillText(d.t === 'S' ? 'S · proibido' : 'Tier ' + d.t, 44, 564);
    if (pct != null) { x.textAlign = 'right'; x.font = '800 46px Manrope, system-ui, sans-serif'; x.fillText(pct + '%', 394, 562); }
    t.needsUpdate = true;
  };
  draw();
  const img = new Image(); img.crossOrigin = 'anonymous'; img.onload = () => draw(img); img.src = artUrl(d.cover);
  return t;
}

// Revelação: a pilha sobe, embaralha, compra 3 cartas e vira uma por uma
export function reveal(canvas, decks, { onDone, onPick } = {}) {
  const s = new Stage(canvas, { fov: 30 });
  const n = decks.length;
  const narrow = canvas.clientWidth / canvas.clientHeight < 0.8;
  s.fit = narrow ? { w: 2.55, h: 4.3 } : { w: 4.4, h: H * 1.2 + 1.6 };
  s.resize();
  const slots = decks.map((_, i) => narrow
    ? [{ x: 0, y: 1.0, rz: 0, sc: 1.2 }, { x: n === 2 ? 0 : -0.6, y: -0.95, rz: 0.05, sc: 1 }, { x: 0.6, y: -0.95, rz: -0.05, sc: 1 }][i]
    : [{ x: 0, y: 0.12, rz: 0, sc: 1.15 }, { x: -1.3, y: -0.05, rz: 0.06, sc: 1 }, { x: 1.3, y: -0.05, rz: -0.06, sc: 1 }][i]);
  const pile = Array.from({ length: 10 }, (_, i) => {
    const c = makeCard(backTex());
    c.userData.jx = (Math.random() - 0.5) * 0.04; c.userData.jr = (Math.random() - 0.5) * 0.05;
    c.position.z = -i * 0.02;
    s.scene.add(c); return c;
  });
  const drawn = decks.map((d, i) => { const c = makeCard(deckFace(d.d, d.pct)); c.userData.i = i; s.scene.add(c); return c; });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.7, 64), new THREE.MeshBasicMaterial({ color: 0xe8c674, transparent: true, opacity: 0, depthWrite: false }));
  ring.position.z = -0.2; s.scene.add(ring);
  const PILE_Y = narrow ? -1.55 : -1.3;
  let done = false;
  s.tickers.push((dt, t) => {
    const rise = ease(seg(t, 0, 0.55)), sink = easeIO(seg(t, 2.0, 0.6));
    pile.forEach((c, i) => {
      const sh = seg(t, 0.55, 0.6), side = i % 2 ? 1 : -1;
      const riffle = Math.sin(sh * Math.PI) * (i < 5 ? 0.55 : 0) * side;
      c.position.set(c.userData.jx + riffle, lerp(-5, PILE_Y, rise) - sink * 4, -i * 0.02 + Math.sin(sh * Math.PI) * 0.15);
      c.visible = sink < 1; // a pilha some depois de descer
      c.rotation.set(-0.25 * (1 - sink), Math.PI, c.userData.jr + riffle * 0.15);
    });
    drawn.forEach((c, i) => {
      const fly = easeIO(seg(t, 1.15 + i * 0.16, 0.7)), flip = easeIO(seg(t, 2.05 + i * 0.32, 0.6)), sl = slots[i];
      const pop = Math.sin(seg(t, 2.05 + i * 0.32, 0.6) * Math.PI) * 0.12;
      const bob = REDUCED ? 0 : Math.sin(t * 1.3 + i) * 0.04 * seg(t, 3.4, 1);
      c.position.set(lerp(0, sl.x, fly), lerp(PILE_Y, sl.y, fly) + bob, lerp(0.05, 0.4, fly) + pop);
      c.rotation.set(lerp(-0.25, 0, fly), Math.PI * (1 - flip) + (fly < 1 ? (1 - fly) * Math.PI * 2 : 0), lerp(0, sl.rz, fly) + (1 - fly) * 0.6);
      c.scale.setScalar(lerp(1, sl.sc, fly) + pop * 0.6);
      glint(c, c.rotation.y / Math.PI + t * 0.08);
      c.visible = t > 1.1 + i * 0.16;
    });
    const rk = seg(t, 2.1 + (n - 1) * 0.32, 0.9);
    ring.scale.setScalar(1 + rk * 3.2); ring.material.opacity = rk > 0 && rk < 1 ? (1 - rk) * 0.7 : 0;
    ring.position.set(slots[0].x, slots[0].y, -0.2);
    if (!done && t > 2.3 + n * 0.32) { done = true; onDone?.(); }
  });
  // toque numa carta revelada abre o deck
  const ray = new THREE.Raycaster(), v = new THREE.Vector2();
  const tap = e => {
    if (!done) return;
    const r = canvas.getBoundingClientRect();
    v.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(v, s.cam);
    const hit = ray.intersectObjects(drawn, true)[0];
    if (hit) { let o = hit.object; while (o.parent && o.userData.i === undefined) o = o.parent; onPick?.(o.userData.i); }
  };
  canvas.addEventListener('click', tap);
  s.loop();
  return { dispose() { canvas.removeEventListener('click', tap); s.dispose(); }, skip() { s.t = Math.max(s.t, 2.3 + n * 0.32); } };
}

// Leque das cartas-chave do deck: arraste para girar
export function fan(canvas, ids) {
  const s = new Stage(canvas, { fov: 30 });
  const n = ids.length;
  s.fit = { w: 3.4, h: H + 0.8 };
  s.resize();
  const group = new THREE.Group(); s.scene.add(group);
  const cards = ids.map((id, i) => { const c = makeCard(tex(cardUrl(id))); c.userData.a = i - (n - 1) / 2; group.add(c); return c; });
  const ready = whenLoaded(s, cards);
  let rot = 0, vel = REDUCED ? 0 : 0.25, drag = null;
  canvas.addEventListener('pointerdown', e => { drag = e.clientX; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => { if (drag === null) return; const dx = (e.clientX - drag) / canvas.clientWidth; drag = e.clientX; rot += dx * 3; vel = dx * 120; });
  const up = () => { drag = null; };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  s.tickers.push((dt, t) => {
    if (drag === null) { rot += vel * dt; vel *= Math.pow(0.12, dt); if (!REDUCED && Math.abs(vel) < 0.12) vel = 0.12 * Math.sign(vel || 1); }
    const k = REDUCED ? 1 : ease(seg(t, 0, 0.9));
    // cartas em planos paralelos (leque de mão); quem gira em 3D é o grupo, assim nenhuma atravessa a outra
    group.rotation.y = Math.sin(rot) * 0.5;
    cards.forEach(c => {
      const a = c.userData.a, ang = a * 0.2 + Math.sin(rot) * 0.12;
      c.position.set(Math.sin(ang) * 2 * k, (Math.cos(ang) * 2 - 2) * k + 0.15 + (REDUCED ? 0 : Math.sin(t * 1.1 + a) * 0.03), a * 0.03);
      c.rotation.set(0, (1 - k) * Math.PI, -ang);
      glint(c, group.rotation.y / Math.PI + a * 0.1 + t * 0.05);
    });
  });
  return { ready, dispose: () => s.dispose() };
}
