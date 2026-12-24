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
const near = (v, to, dt, sec) => v < to ? Math.min(to, v + dt / sec) : Math.max(to, v - dt / sec);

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
function tex(url, alt) {
  if (!cache.has(url)) {
    let done; const ready = new Promise(r => (done = r));
    const fail = () => { cache.delete(url); done(false); };
    // sem a imagem pronta, usa a versão em inglês da mesma carta: nunca um quadro vazio
    const t = loader.load(url, () => done(true), undefined, () => alt ? loader.load(alt, a => { t.userData.alt = true; t.image = a.image; t.needsUpdate = true; done(true); }, undefined, fail) : fail());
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

// verso oficial das cartas (TCG), servido pelo próprio site
const backTex = () => tex('assets/back.webp');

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
function hold(s, waits) {
  s.held = true;
  return Promise.race([Promise.all(waits), new Promise(r => setTimeout(r, 2500))]).then(() => { s.held = false; s.loop(); return !s.dead; });
}
const whenLoaded = (s, cards) => hold(s, [backTex().userData.ready, ...cards.map(c => c.userData.front.material.map.userData.ready)]);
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
    // um canvas com o contexto perdido não volta a desenhar (o Chrome mostra o ícone de imagem quebrada):
    // troca por um novo, que a próxima cena vai usar
    this.canvas.replaceWith(this.canvas.cloneNode(false));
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
export function hero(canvas, ids, ptUrl = () => null) {
  const s = new Stage(canvas, { fov: 28 });
  const n = ids.length, narrow = innerWidth < 900, spread = narrow ? 0.44 : 0.5;
  s.fit = { w: spread * (narrow ? Math.min(n, 5) - 1 : n - 1) + 1.25, h: H + 0.75 };
  s.resize();
  const group = new THREE.Group(); s.scene.add(group);
  const cards = ids.map((id, i) => {
    const c = makeCard(ptUrl(id) ? tex(ptUrl(id), cardUrl(id)) : tex(cardUrl(id)));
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
const TIER = { S: '#ff7f7f', A: '#ffbf7f', B: '#ffdf7f', C: '#f3f381', D: '#bfff7f', E: '#d6e4f2' };
const TIER_TXT = { S: 'S · proibido', E: 'Casual' };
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
    x.fillStyle = TIER[d.t]; roundRect(x, 26, 540, d.t === 'S' ? 150 : 104, 46, 23); x.fill(); // "Casual" cabe na largura de "Tier A"
    x.fillStyle = '#1a1a17'; x.font = '800 24px Manrope, system-ui, sans-serif'; x.textBaseline = 'middle';
    x.fillText(TIER_TXT[d.t] || 'Tier ' + d.t, 44, 564);
    if (pct != null) { x.textAlign = 'right'; x.font = '800 46px Manrope, system-ui, sans-serif'; x.fillText(pct + '%', 394, 562); }
    t.needsUpdate = true;
  };
  draw();
  t.userData.ready = new Promise(r => {
    const img = new Image();
    img.onload = () => { draw(img); r(); }; img.onerror = r; img.src = artUrl(d.cover);
  });
  return t;
}

// Revelação: a pilha sobe, embaralha, compra 3 cartas e vira uma por uma
export function reveal(canvas, decks, { onDone, onPick } = {}) {
  const s = new Stage(canvas, { fov: 30 });
  const n = decks.length;
  const narrow = canvas.clientWidth / canvas.clientHeight < 0.8;
  s.fit = narrow ? { w: 2.55, h: 4.3 * canvas.clientHeight / (canvas.clientHeight - 150) } : /* 150 px: título e botão */ { w: 4.4, h: H * 1.2 + 1.6 };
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
      // sai bem acima da pilha e gira só meia volta, para não atravessar as cartas de baixo
      c.position.set(lerp(0, sl.x, fly), lerp(PILE_Y, sl.y, fly) + bob, lerp(0.8, 0.4, fly) + pop);
      c.rotation.set(lerp(-0.25, 0, fly), Math.PI * (1 - flip) + (fly < 1 ? (1 - fly) * Math.PI : 0), lerp(0, sl.rz, fly) + (1 - fly) * 0.6);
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
  hold(s, [backTex().userData.ready, ...drawn.map(c => c.userData.front.material.map.userData.ready)]);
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

// ---------- campo final do deck ----------
// Só cartas reais: `src(p)` dá a imagem da carta e `holo(p)` a arte em HD do chefe, que sobe do campo como holograma.
const COL = 1.1, ROW = 1.6, HOLO = 1.9;
const zonePos = z => z[0] === 'm' ? [(+z[1] - 2) * COL, 0] : z[0] === 's' ? [(+z[1] - 2) * COL, -ROW] : z[0] === 'e' ? [z[1] === '0' ? -COL : COL, ROW] : null;

// monstro recortado do fundo da arte + mapa de profundidade: a malha ganha volume e a luz acompanha o relevo.
// `cut` = 0 quando só existe a arte inteira: aí as bordas somem, como antes.
const GRID = 56;
function holoMat(map, depth) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { map: { value: map }, depth: { value: depth }, cut: { value: 0 }, k: { value: 0 }, t: { value: 0 }, tint: { value: new THREE.Color(0x7fd8ff) } },
    vertexShader: `uniform sampler2D depth; uniform float cut, k; varying vec2 v; varying float z;
      void main(){ v = uv; z = texture2D(depth, uv).r; vec3 p = position; p.z += cut * (z - 0.45) * 0.62 * k; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    // a base se dissolve no campo, linhas finas correm para cima e a borda do recorte acende: leitura de holograma sem cobrir a arte
    fragmentShader: `uniform sampler2D map, depth; uniform float cut, k, t; uniform vec3 tint; varying vec2 v; varying float z;
      void main(){
        vec4 a = texture2D(map, v); vec3 c = a.rgb;
        vec2 q = abs(v - 0.5) * 2.0;
        float soft = (1.0 - smoothstep(0.78, 1.0, q.x)) * (1.0 - smoothstep(0.8, 1.0, v.y * 2.0 - 1.0)) * smoothstep(0.0, 0.2, v.y);
        float crisp = a.a * (1.0 - smoothstep(0.93, 1.0, q.x)) * (1.0 - smoothstep(0.95, 1.0, v.y)) * smoothstep(0.0, 0.1, v.y);
        float edge = mix(soft, crisp, cut);
        // relevo tirado da profundidade: a luz gira devagar em volta do monstro
        vec2 e = vec2(0.012, 0.0);
        vec3 n = normalize(vec3(texture2D(depth, v - e.xy).r - texture2D(depth, v + e.xy).r, texture2D(depth, v - e.yx).r - texture2D(depth, v + e.yx).r, 0.16));
        float lit = dot(n, normalize(vec3(sin(t * 0.7) * 0.9, 0.55, 0.75)));
        c *= mix(1.0, 0.72 + 0.46 * lit, cut);
        float rim = cut * smoothstep(0.98, 0.35, a.a) * step(0.02, a.a);
        float scan = 0.975 + 0.025 * sin((v.y * 110.0 - t * 4.0));
        float sweep = smoothstep(0.06, 0.0, abs(v.y - (k * 1.3 - 0.1)));
        float show = smoothstep(v.y - 0.08, v.y + 0.02, k * 1.12);
        vec3 col = mix(c, tint * dot(c, vec3(0.3, 0.6, 0.1)), 0.06 + 0.5 * (1.0 - k)) * scan + tint * (sweep * (1.0 - k) * 0.9 + mix(smoothstep(0.7, 1.0, q.x) * 0.25, rim * 0.7, cut));
        gl_FragColor = vec4(col, edge * show * 0.98);
        #include <colorspace_fragment>
      }`,
  });
}
const depths = new Map();
function depthTex(url) { // cinza de 180 px: claro é o que está mais perto
  if (!depths.has(url)) { const t = loader.load(url, undefined, undefined, () => depths.delete(url)); t.userData.shared = true; depths.set(url, t); }
  return depths.get(url);
}
// `url` é a arte inteira (h/); o recorte (r/) e a profundidade (d/) têm o mesmo código
function makeHolo(url, size) {
  const map = tex(url.replace('/h/', '/r/'), url), m = new THREE.Mesh(new THREE.PlaneGeometry(size, size, GRID, GRID), holoMat(map, depthTex(url.replace('/h/', '/d/'))));
  m.visible = false; m.renderOrder = 4; m.userData.ready = map.userData.ready;
  map.userData.ready.then(ok => { m.userData.off = ok === false; m.material.uniforms.cut.value = map.userData.alt ? 0 : 1; }); // sem nenhuma arte em HD, fica só a carta
  return m;
}

export function field(canvas, campo, { src, alt, holo, onStep, onPick, quick } = {}) {
  const s = new Stage(canvas, { fov: 32 });
  // só as colunas usadas aparecem: no celular a carta fica bem maior do que com o tabuleiro inteiro
  const spots = campo.map(c => zonePos(c.z)), f = campo.findIndex(c => c.z === 'f');
  if (f >= 0) spots[f] = [Math.min(...spots.filter(Boolean).map(p => p[0])) - COL * 1.04, 0];
  const narrow = canvas.clientWidth < 600, TILT = narrow ? 0.68 : 0.8, NEAR = narrow ? 1.55 : 1.3; // no celular o campo fica mais de cima e a câmera chega mais perto
  // o holograma é mais largo que a carta: entra na conta para não cortar na borda
  const half = c => c.b ? HOLO / 2 : W / 2, left = Math.min(...campo.map((c, i) => spots[i][0] - half(c))), right = Math.max(...campo.map((c, i) => spots[i][0] + half(c)));
  const cx = (left + right) / 2, rows = campo.map((c, i) => spots[i][1]), top = Math.max(...rows), low = Math.min(...rows);
  const flat = Math.cos(TILT), bosses = campo.some(c => c.b);
  const upper = top * flat + (bosses ? HOLO * 0.98 : H / 2 * flat), deep = H / 2 - low, lower = -deep * flat * (1 + deep * Math.sin(TILT) / 9) - 0.1;
  // a fila da frente está mais perto da câmera e aparece maior: compensa a perspectiva (câmera a ~9 unidades)
  const reach = campo.map((c, i) => (Math.abs(spots[i][0] - cx) + half(c)) * (1 + Math.max(0, (H / 2 - spots[i][1]) * Math.sin(TILT)) / 9));
  s.fit = { w: Math.max(...reach) * 2 + 0.1, h: (upper - lower) * 1.08 };
  s.resize();
  const spin = new THREE.Group(), mat = new THREE.Group();
  spin.position.y = -(upper + lower) / 2; mat.rotation.x = -TILT; mat.position.x = -cx; spin.add(mat); s.scene.add(spin);

  const ZONE = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.09, depthWrite: false });
  const items = campo.map((c, i) => {
    const front = tex(src(c.p), alt?.(c.p)), card = makeCard(front), slot = new THREE.Mesh(FACE, ZONE);
    slot.position.set(...spots[i], -0.02); slot.scale.setScalar(1.05); mat.add(slot);
    card.userData.i = i; card.visible = false; mat.add(card);
    const it = { c, card, front, x: spots[i][0], y: spots[i][1], k: 0, h: 0, down: 0 };
    if (c.b && holo) {
      const m = makeHolo(holo(c.p), HOLO);
      m.renderOrder = 5 - Math.round(it.y); m.userData.i = i;
      const stand = new THREE.Group(); stand.position.set(it.x, it.y, 0.05); stand.rotation.x = TILT; // de pé, de frente para quem joga
      m.position.y = HOLO / 2; stand.add(m); mat.add(stand); it.holo = m;
      m.userData.ready.then(ok => { if (ok === false) { stand.visible = false; it.holo = null; } }); // sem a arte em HD, fica só a carta
    }
    return it;
  });
  let step = REDUCED ? items.length - 1 : -1, auto = !REDUCED, wait = 0.35, rot = 0, aim = 0, drag = null, moved = 0;
  const go = i => { step = Math.max(0, Math.min(items.length - 1, i)); onStep?.(step); };
  if (REDUCED) { items.forEach(it => { it.k = 1; it.h = 1; it.down = it.c.s ? 1 : 0; }); onStep?.(step); }
  let zoom = 1, px = 0, py = spin.position.y; const restY = py;

  s.tickers.push((dt, t) => {
    if (auto && (wait -= dt) <= 0) { if (step < items.length - 1) { go(step + 1); wait = quick ? 0.14 : items[step].c.b ? 1.5 : 0.75; } else auto = false; }
    // a câmera acompanha a carta da vez e abre no fim, para mostrar a mesa inteira
    const now = items[step], wide = REDUCED || quick || !now || step === items.length - 1, tz = wide ? 1 : NEAR, ease3 = Math.min(1, dt * 3.2);
    zoom += (tz - zoom) * ease3;
    px += ((wide ? 0 : -(now.x - cx) * tz) - px) * ease3;
    py += ((wide ? restY : -(now.y * flat + (now.c.b ? HOLO * 0.42 : 0.1)) * tz) - py) * ease3;
    spin.position.set(px, py, 0); spin.scale.setScalar(zoom);
    rot += (aim - rot) * Math.min(1, dt * 7);
    spin.rotation.y = rot + (REDUCED || drag !== null ? 0 : Math.sin(t * 0.45) * 0.045);
    items.forEach((it, i) => {
      const on = i <= step;
      it.k = REDUCED ? +on : near(it.k, +on, dt, 0.55);
      it.h = REDUCED ? +on : near(it.h, on && it.k === 1 ? 1 : 0, dt, on ? 0.9 : 0.25);
      it.down = REDUCED ? +(on && !!it.c.s) : near(it.down, on && it.c.s && (step > i || !auto) && it.k === 1 ? 1 : 0, dt, 0.5); // baixada: mostra a frente ao entrar e depois vira
      const e = ease(it.k), land = Math.sin(Math.min(1, it.k) * Math.PI), turn = easeIO(it.down), { card } = it;
      card.visible = it.k > 0;
      card.position.set(it.x, lerp(it.y - 3.2, it.y, e), 0.02 + land * 0.75 + Math.sin(turn * Math.PI) * 0.55);
      card.rotation.set((1 - e) * 0.9, turn * Math.PI, it.c.d ? e * Math.PI / 2 : 0);
      const sc = (it.c.d ? 0.82 : 1) * (1 + (i === step && it.k === 1 && !REDUCED ? 0.025 * (1 + Math.sin(t * 3)) : 0));
      card.scale.setScalar(sc);
      glint(card, rot * 1.2 + it.x * 0.12 + t * 0.06);
      if (it.holo) {
        const u = it.holo.material.uniforms; u.k.value = ease(it.h); u.t.value = REDUCED ? 0 : t;
        it.holo.visible = it.h > 0; it.holo.rotation.y = -spin.rotation.y * 0.6;
        it.holo.position.y = HOLO / 2 + (REDUCED ? 0 : Math.sin(t * 1.3 + it.x) * 0.025);
      }
    });
  });

  // arrastar gira o campo; toque abre a carta
  const ray = new THREE.Raycaster(), v = new THREE.Vector2();
  canvas.addEventListener('pointerdown', e => { drag = e.clientX; moved = 0; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    if (drag === null) return;
    const dx = e.clientX - drag; drag = e.clientX; moved += Math.abs(dx);
    aim = Math.max(-0.75, Math.min(0.75, aim + dx / canvas.clientWidth * 2.2));
  });
  canvas.addEventListener('pointerup', e => {
    if (drag !== null && moved < 6) {
      const r = canvas.getBoundingClientRect();
      v.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(v, s.cam);
      const hit = ray.intersectObjects(items.filter(it => it.k > 0).flatMap(it => it.holo ? [it.card, it.holo] : [it.card]), true)[0];
      if (hit) { let o = hit.object; while (o.parent && o.userData.i === undefined) o = o.parent; onPick?.(o.userData.i); }
    }
    drag = null;
  });
  canvas.addEventListener('pointercancel', () => { drag = null; });
  const ready = hold(s, [backTex().userData.ready, ...items.map(it => it.front.userData.ready), ...items.filter(it => it.holo).map(it => it.holo.userData.ready)]);
  return { ready, go(i) { auto = false; go(i); }, get step() { return step; }, dispose: () => s.dispose() };
}

// ---------- cenas do quiz detalhado ----------
// toque numa carta: `objs()` devolve o que pode ser tocado e userData.i diz qual é
function onTap(s, objs, cb) {
  const ray = new THREE.Raycaster(), v = new THREE.Vector2();
  s.canvas.addEventListener('click', e => {
    const r = s.canvas.getBoundingClientRect();
    v.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(v, s.cam);
    let o = ray.intersectObjects(objs(), true)[0]?.object;
    while (o && o.userData.i === undefined) o = o.parent;
    if (o) cb?.(o.userData.i);
  });
}
function setHolo(m, h, t) { m.visible = h > 0 && !m.userData.off; m.material.uniforms.k.value = ease(h); m.material.uniforms.t.value = REDUCED ? 0 : t; }
const LIE = 1.12, DROP = 0.8; // a carta deita no campo e o monstro fica de pé em cima dela
const RING = new THREE.TorusGeometry(0.8, 0.018, 8, 72);
const glowMat = color => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
let GLOW;
function glowTex() {
  if (GLOW) return GLOW;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  GLOW = new THREE.CanvasTexture(c); GLOW.userData.shared = true;
  return GLOW;
}
function makeFlash(color) { const m = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4), glowMat(color)); m.material.map = glowTex(); m.renderOrder = 6; return m; }
// onda no chão quando a carta cai
function shock(ring, u) { ring.rotation.x = -LIE; ring.position.set(0, -DROP, 0); ring.scale.setScalar(0.4 + u * 2); ring.material.opacity = u > 0 && u < 1 ? (1 - u) * 0.9 : 0; }

// três cartas: a escolhida vem para a frente, deita e o monstro sai dela
export function trio(canvas, cards, { onPick } = {}) {
  const s = new Stage(canvas, { fov: 30 }), SIZE = 1.85;
  s.fit = { w: 3.35, h: 2.7 }; s.resize();
  const items = cards.map((c, i) => {
    const g = new THREE.Group(), card = makeCard(tex(c.src, c.alt)), holo = makeHolo(c.holo, SIZE);
    g.userData.i = i; holo.position.set(0, SIZE / 2 - DROP, 0.12); g.add(card, holo); s.scene.add(g);
    return { g, card, holo, x: (i - 1) * 1.08, z: 0, k: 0, h: 0 };
  });
  let sel = -1;
  s.tickers.push((dt, t) => items.forEach((it, i) => {
    const on = i === sel, side = sel >= 0 && !on, off = sel < 0 ? i - 1 : (i - sel + 4) % 3 - 1, q = REDUCED ? 1 : Math.min(1, dt * 7);
    const enter = REDUCED ? 1 : ease(seg(t, i * 0.12, 0.7));
    it.x += (off * (side ? 1.42 : 1.08) - it.x) * q; it.z += ((side ? -1.1 : 0) - it.z) * q;
    it.k = REDUCED ? +on : near(it.k, +on, dt, 0.4); it.h = REDUCED ? +on : near(it.h, +(on && it.k === 1), dt, on ? 0.8 : 0.2);
    const e = easeIO(it.k);
    it.g.position.set(it.x, lerp(-2.6, side ? 0.1 : 0, enter) + (REDUCED ? 0 : Math.sin(t * 1.2 + i * 1.7) * 0.03), it.z);
    it.card.position.y = -e * DROP; it.card.scale.setScalar(1 + e * 0.15);
    it.card.rotation.set(-e * LIE, -it.x * 0.1 + (1 - enter) * Math.PI, 0);
    glint(it.card, it.x * 0.2 + t * 0.12);
    setHolo(it.holo, it.h, t); it.holo.rotation.y = REDUCED ? 0 : Math.sin(t * 0.7) * 0.12;
  }));
  onTap(s, () => items.map(it => it.g), onPick);
  return { ready: whenLoaded(s, items.map(it => it.card)), select(i) { sel = i; }, dispose: () => s.dispose() };
}

// mãos iniciais: um leque de 5 cartas por vez; trocar de mão devolve uma e compra a outra
export function hands(canvas, sets, { onPick } = {}) {
  const s = new Stage(canvas, { fov: 30 });
  s.fit = { w: 3.15, h: 2.2 }; s.resize();
  const groups = sets.map((cs, g) => {
    const group = new THREE.Group(); s.scene.add(group);
    const cards = cs.map((c, j) => { const k = makeCard(tex(c.src, c.alt)); k.userData.i = [g, j]; group.add(k); return k; });
    return { group, cards, k: 0 };
  });
  let sel = 0;
  s.tickers.push((dt, t) => groups.forEach((g, gi) => {
    g.k = REDUCED ? +(gi === sel) : near(g.k, +(gi === sel), dt, gi === sel ? 0.95 : 0.3);
    g.group.visible = g.k > 0;
    g.cards.forEach((c, j) => {
      const a = j - (g.cards.length - 1) / 2, e = ease(seg(g.k, j * 0.09, 0.6)), ang = a * 0.19;
      c.position.set(Math.sin(ang) * 2.15 * e, lerp(-2.9, (Math.cos(ang) - 1) * 2.15 + 0.12 + (REDUCED ? 0 : Math.sin(t * 1.1 + a) * 0.025), e), j * 0.035);
      c.rotation.set(0, (1 - e) * Math.PI, -ang * e);
      glint(c, a * 0.12 + t * 0.1);
    });
  }));
  onTap(s, () => groups[sel].cards, onPick);
  return { ready: whenLoaded(s, groups[0].cards), select(i) { sel = i; }, dispose: () => s.dispose() };
}

// invocações: as matérias fazem o movimento de cada tipo e o resultado aparece, em laço
const SUMMON_COLOR = { Fusion: 0xb07cff, Synchro: 0x7df0a8, Xyz: 0xffd24a, Link: 0x3aa0ff, Ritual: 0x5a8bff, Pendulum: 0x35d6c0, Flip: 0xff9a4a, Spirit: 0xff7a7a, Union: 0xb8c4d6, Toon: 0xff8fd0 };
const spread = (i, n) => (i - (n - 1) / 2) * 1.2;
// matéria i de n; `u` vai de 0 a 1 durante a invocação
const MATERIAL = {
  Fusion(m, i, n, u) { const w = Math.PI * (1 - 2 * i / n) + u * 7, r = 0.62 * (1 - u); m.position.set(Math.cos(w) * r, Math.sin(w) * r * 0.7, i * 0.06); m.rotation.set(0, u * 5, u * 3); m.scale.setScalar(1 - u * 0.85); },
  Synchro(m, i, n, u) { m.position.set(lerp(spread(i, n), 0, Math.min(1, u * 1.6)), 0, -u * 3); m.rotation.set(0, u * 4, 0); m.scale.setScalar(1 - u * 0.6); },
  Xyz(m, i, n, u) { m.position.set(lerp(spread(i, n), (i ? 1 : -1) * 0.13, u), -u * 0.05, -0.06 - i * 0.04); m.rotation.set(0, 0, (i ? -1 : 1) * 0.1 * u); m.scale.setScalar(1); },
  Link(m, i, n, u) { const w = Math.PI / 2 + i * Math.PI * 2 / n; m.position.set(lerp(spread(i, n) * 0.86, Math.cos(w) * 1.05, Math.min(1, u * 1.5)), Math.sin(w) * 0.9 * Math.min(1, u * 1.5), 0); m.rotation.set(0, u * 3, 0); m.scale.setScalar(0.82 * (1 - seg(u, 0.55, 0.45) * 0.95)); },
  Ritual(m, i, n, u) { m.position.set(spread(i, n), -u * 1.1, 0); m.rotation.set(-u * LIE, 0, 0); m.scale.setScalar(1 - u * 0.8); },
  Pendulum(m, i, n, u) { m.position.set((i ? 1 : -1) * lerp(0.6, 1.36, u), 0.25 * u, -0.5 * u); m.rotation.set(0, (i ? -1 : 1) * 0.35 * u, 0); m.scale.setScalar(lerp(1, 0.72, u)); },
  Union(m, i, n, u) { m.position.set(lerp(spread(i, n), (i ? 1 : -1) * 0.2, u), 0, -0.06 - i * 0.04); m.rotation.set(0, Math.sin(u * Math.PI) * (i ? -1 : 1), 0); m.scale.setScalar(1); },
  Toon(m, i, n, u) { m.position.set(0, -u * DROP, 0); m.rotation.set(-u * LIE, 0, 0); m.scale.setScalar(1 + u * 0.15); },
  Tribute(m, i, n, u) { m.position.set(0, -u * 2.2, -u); m.rotation.set(-u, 0, u * 0.9); m.scale.setScalar(1 - u * 0.4); },
};
const STAYS = { Xyz: 1, Union: 1, Pendulum: 1, Toon: 1 }; // as matérias continuam em campo
export function summon(canvas, defs) {
  const s = new Stage(canvas, { fov: 32 }), SIZE = 1.95, LOOP = 6;
  s.fit = { w: 3.35, h: 2.8 }; s.resize();
  const acts = defs.map(d => {
    const g = new THREE.Group(), pad = new THREE.Group(), color = SUMMON_COLOR[d.k] || 0xe8c674;
    const mats = d.mat.map(c => makeCard(tex(c.src, c.alt))), res = makeCard(tex(d.res.src, d.res.alt)), holo = makeHolo(d.res.holo, SIZE), flash = makeFlash(color);
    const rings = [0, 1, 2].map(() => new THREE.Mesh(RING, glowMat(color)));
    pad.add(res); if (mats.length) (d.k === 'Xyz' || d.k === 'Union' ? pad : g).add(...mats);
    holo.position.set(0, SIZE / 2 - DROP, 0.12); g.add(pad, holo, flash, ...rings); g.visible = false; s.scene.add(g);
    return { k: d.k, g, pad, mats, res, holo, flash, rings, t: 0 };
  });
  let sel = 0;
  s.tickers.push((dt, T) => acts.forEach((a, ai) => {
    a.g.visible = ai === sel;
    if (ai !== sel) { a.t = 0; return; }
    a.t = REDUCED ? 4 : (a.t + dt) % LOOP;
    const { k, t, mats, res, holo, rings } = a, n = mats.length, enter = ease(seg(t, 0, 0.6)), u = easeIO(seg(t, 0.9, 1.1)), r = ease(seg(t, n ? 1.9 : 0.2, 0.7)), out = seg(t, LOOP - 0.45, 0.45);
    const lay = easeIO(seg(t, 2.8, 0.5)), toon = k === 'Toon';
    mats.forEach((m, i) => {
      (MATERIAL[k] || MATERIAL.Tribute)(m, i, n, u);
      m.position.y += (1 - enter) * -2.6; m.visible = STAYS[k] ? true : u < 1;
      glint(m, i * 0.3 + t * 0.2);
    });
    res.visible = r > 0; res.rotation.set(0, (1 - r) * Math.PI, 0); res.position.set(0, 0, 0.03); res.scale.setScalar(lerp(0.2, 1.12, r));
    if (k === 'Normal' || k === 'Tribute' || k === 'Main') { res.position.y = (1 - r) * 2.6; res.scale.setScalar(1.12); res.rotation.y = 0; }
    if (k === 'Pendulum') { res.position.y = (1 - r) * 2.6; res.scale.setScalar(1.05); res.rotation.y = 0; }
    if (k === 'Flip') { const f = easeIO(seg(t, 1.3, 0.7)); res.visible = true; res.position.y = (1 - enter) * -2.6; res.rotation.set(0, (1 - f) * Math.PI, (1 - f) * Math.PI / 2); res.scale.setScalar(1.05); }
    if (toon) { const b = seg(t, 2.1, 1.3); res.position.y = lerp(-DROP, 0.28, ease(Math.min(1, b * 1.8))) + Math.abs(Math.sin(b * Math.PI * 3)) * (1 - b) * 0.28; res.scale.set(0.9 * r, (0.9 + Math.sin(b * Math.PI * 6) * (1 - b) * 0.14) * r, 1); res.rotation.y = 0; }
    a.pad.rotation.x = toon ? 0 : -lay * LIE; a.pad.position.y = toon ? 0 : -lay * DROP;
    setHolo(holo, toon ? 0 : Math.min(seg(t, 3.2, 0.9), 1 - out), T);
    a.flash.material.opacity = REDUCED || !n ? 0 : Math.sin(seg(t, 1.75, 0.6) * Math.PI) * 0.75;
    rings.forEach((g, j) => {
      g.rotation.set(0, 0, 0); g.position.set(0, 0, 0); g.material.opacity = 0;
      const glow = Math.sin(u * Math.PI);
      if (REDUCED) return;
      if (k === 'Fusion') { g.rotation.set(t * 3 + j, t * 2 + j * 2, 0); g.scale.setScalar(1.25 - u * 0.9); g.material.opacity = glow * 0.8; }
      else if (k === 'Synchro') { g.position.z = 0.6 - j * 0.75; g.scale.setScalar(0.95); g.material.opacity = Math.sin(seg(t, 0.8 + j * 0.12, 1.3) * Math.PI) * 0.95; }
      else if (k === 'Xyz') { g.rotation.set(1.15, 0, t * 2); g.scale.setScalar((0.3 + j * 0.45) * (0.4 + u)); g.material.opacity = glow; }
      else if (k === 'Link' && !j) { g.scale.setScalar(1.28); g.material.opacity = Math.min(1, u * 2) * (1 - out) * (1 - lay); }
      else if (k === 'Ritual') { g.rotation.x = -1.3; g.position.y = -0.95 + j * 0.32 * u; g.scale.setScalar(1.2 - j * 0.18); g.material.opacity = Math.sin(seg(t, 0.4, 2) * Math.PI) * (0.95 - j * 0.25); }
      else if (k === 'Pendulum' && !j) { g.position.set(Math.sin(t * 3.4) * 0.62, 0.55 - Math.cos(t * 3.4) * 0.35, -0.2); g.scale.setScalar(0.16); g.material.opacity = Math.min(1, u * 2) * (1 - lay); }
      else if (!j) shock(g, seg(t, k === 'Flip' ? 1.75 : n ? 2.45 : 0.75, 0.7));
    });
    a.g.position.y = k === 'Spirit' ? -ease(out) * 3 : 0; // o Espírito volta para a mão
    a.g.scale.setScalar(k === 'Spirit' ? 1 : 1 - easeIO(out) * 0.98);
  }));
  const wait = acts.flatMap(a => [...a.mats, a.res]);
  return { ready: whenLoaded(s, wait), select(i) { sel = i; acts[i].t = 0; }, dispose: () => s.dispose() };
}

// chefe do oponente: cai no campo, e reage à resposta escolhida
export function rival(canvas, c) {
  const s = new Stage(canvas, { fov: 32 }), SIZE = 2.1;
  s.fit = { w: 3, h: 2.85 }; s.resize();
  const root = new THREE.Group(), card = makeCard(tex(c.src, c.alt)), holo = makeHolo(c.holo, SIZE), ring = new THREE.Mesh(RING, glowMat(0xff6a5a)), flash = makeFlash(0xff7a4a), front = card.userData.front.material;
  holo.position.set(0, SIZE / 2 - DROP - 0.1, 0.12); root.add(card, holo); s.scene.add(root, ring, flash);
  // estilhaços: um só desenho para todos os pedaços
  const N = 26, bits = new THREE.InstancedMesh(new THREE.CircleGeometry(0.09, 3), new THREE.MeshBasicMaterial({ color: 0xffc58f, side: THREE.DoubleSide }), N), o = new THREE.Object3D();
  const dir = Array.from({ length: N }, () => [Math.random() * 2 - 1, Math.random() * 1.8 - 0.5, Math.random() * 1.5, Math.random() * 6]);
  bits.visible = false; bits.frustumCulled = false; s.scene.add(bits);
  let act = null, at = 0;
  s.tickers.push((dt, t) => {
    const e = REDUCED ? 1 : ease(seg(t, 0.1, 0.55)), h = REDUCED ? 1 : seg(t, 0.75, 0.9), v = act ? seg(t - at, 0, 1) : 0, u = easeIO(v);
    root.position.set(0, (1 - e) * 3, 0); root.rotation.set(0, 0, 0); root.scale.setScalar(1);
    card.position.set(0, -DROP - 0.1, 0); card.rotation.set(-LIE, 0, 0); card.scale.setScalar(1.2);
    holo.scale.setScalar(1); holo.rotation.y = REDUCED ? 0 : Math.sin(t * 0.8) * 0.1;
    let k = h; flash.material.opacity = 0; shock(ring, REDUCED ? 0 : seg(t, 0.55, 0.7));
    if (act === 'negar') { k = h * (1 - u); front.color.setScalar(1 - u * 0.65); }
    else if (act === 'destruir') { k = h * (1 - Math.min(1, v * 4)); card.scale.setScalar(1.2 * (1 - ease(Math.min(1, v * 2)))); flash.material.opacity = Math.sin(Math.min(1, v * 2.5) * Math.PI) * 0.9; bits.visible = v > 0.05 && v < 1; }
    else if (act === 'banir') { root.rotation.z = u * 9; root.scale.setScalar(1 - u); flash.material.color.set(0x9a6bff); flash.material.opacity = Math.sin(v * Math.PI) * 0.8; }
    else if (act === 'devolver') { root.position.y = u * 3.4; root.rotation.y = u * 6; root.scale.setScalar(1 - u * 0.4); }
    else if (act === 'roubar') { root.rotation.y = u * Math.PI * 2; root.position.set(0, Math.sin(u * Math.PI) * 0.5 - u * 0.25, u * 1.1); }
    else if (act === 'virar') { k = h * (1 - Math.min(1, v * 2.5)); card.position.z = Math.sin(u * Math.PI) * 0.6; card.rotation.set(-LIE, 0, 0); card.rotateZ(u * Math.PI / 2); card.rotateY(u * Math.PI); }
    else if (act === 'enfraquecer') { holo.scale.setScalar(1 - u * 0.6); holo.position.y = (SIZE / 2) * (1 - u * 0.6) - DROP - 0.1; }
    else if (act === 'posicao') { card.rotateZ(u * Math.PI / 2); holo.scale.y = 1 - u * 0.35; }
    else if (act === 'bloquear') { root.position.z = Math.sin(Math.min(1, v * 1.6) * Math.PI) * 0.9; ring.material.color.set(0x5ab4ff); ring.rotation.x = 0; ring.position.set(0, 0.1, 1.2); ring.scale.setScalar(1.05); ring.material.opacity = Math.sin(v * Math.PI); }
    setHolo(holo, k, t);
    if (bits.visible) { dir.forEach(([x, y, z, a], i) => { const g = ease(v); o.position.set(x * 2.2 * g, y * 1.6 * g - v * v * 1.4 - 0.4, z * g); o.rotation.set(a + v * 8, a * 2 + v * 6, a); o.scale.setScalar(1.6 * (1 - v)); o.updateMatrix(); bits.setMatrixAt(i, o.matrix); }); bits.instanceMatrix.needsUpdate = true; }
    glint(card, t * 0.12);
  });
  return { ready: whenLoaded(s, [card]), react(k) { act = k; at = s.t; return new Promise(r => setTimeout(r, REDUCED ? 0 : 1050)); }, dispose: () => s.dispose() };
}

// ---------- sinal do botão "Outras opções" ----------
// As invocações que não estão na tela saltam de trás do botão, viram e voltam, como uma compra do deck.
// Aqui 1 unidade é 1 pixel; uma pílula invisível no lugar do botão esconde o que está atrás dele. `rise` é a altura livre acima do botão.
export function signal(canvas, btn, kinds, rise) {
  const s = new Stage(canvas, { fov: 34 }), box = canvas.getBoundingClientRect(), b = btn.getBoundingClientRect(), r = b.height / 2, W2 = b.width / 2;
  s.cam.near = 1; s.cam.far = 5000; s.fit = { w: box.width, h: box.height }; s.resize();
  const root = new THREE.Group(), pill = new THREE.Shape(); root.position.set(b.left + W2 - box.left - box.width / 2, box.height / 2 - (b.top + r - box.top), 0); s.scene.add(root);
  pill.absarc(W2 - r, 0, r, -Math.PI / 2, Math.PI / 2); pill.absarc(r - W2, 0, r, Math.PI / 2, Math.PI * 1.5);
  const hide = new THREE.Mesh(new THREE.ShapeGeometry(pill, 20), new THREE.MeshBasicMaterial({ colorWrite: false })); hide.renderOrder = -1; root.add(hide);
  const items = kinds.map(c => {
    const card = makeCard(tex(c.src, c.alt)), glow = new THREE.Mesh(new THREE.PlaneGeometry(170, 170), glowMat(SUMMON_COLOR[c.k] || 0xe8c674));
    glow.material.map = glowTex(); glow.renderOrder = 3; root.add(card, glow); return { card, glow };
  });
  const GAP = 0.58, AIR = 1.75, loop = Math.max(items.length * GAP, AIR);
  s.tickers.push((dt, t) => items.forEach(({ card, glow }, i) => {
    const u = (((t - i * GAP) % loop) + loop) % loop / AIR, k = Math.min(1, u), up = Math.sin(k * Math.PI), dir = i % 2 ? 1 : -1;
    card.visible = glow.visible = u < 1 && t >= i * GAP;
    card.position.set((i % 3 - 1) * b.width * 0.27 + dir * k * 16, up * (r + rise), -42); card.scale.setScalar(50 * (0.7 + 0.3 * Math.min(1, up * 2.4)));
    card.rotation.set(0, Math.PI * (1 - easeIO(seg(k, 0.06, 0.34))) + Math.PI * easeIO(seg(k, 0.7, 0.26)), dir * -0.16 * up); glint(card, k * 1.4 + i);
    glow.position.set(card.position.x, card.position.y, -72); glow.material.opacity = up * 0.85;
  }));
  return { ready: whenLoaded(s, items.map(it => it.card)), dispose: () => s.dispose() };
}
