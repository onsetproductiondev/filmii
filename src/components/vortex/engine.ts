// WebGL engine for the Vortex: curved cards on a spiral into a point of light.
// Same rig, easing, cylinder bend, glint and fly-out maths as the reference design.
import * as THREE from "three";
import { BG_FRAG, BG_VERT, CARD_FRAG, CARD_VERT } from "./shaders";

const CW = 2.5; // card width (world units)
const CH = CW / 1.6;
const SEG = 40; // horizontal segments, so the card can curve
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const sstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const easeOutQuart = (t: number) => 1 - Math.pow(1 - t, 4);
/** 0 → 1: speeds up softly, keeps one steady pace, lands softly. */
const roll = (t: number) => {
  const a = INTRO_RAMP_IN;
  const b = INTRO_RAMP_OUT;
  const v = 1 / (1 - (a + b) / 2);
  if (t < a) return (v * t * t) / (2 * a);
  if (t > 1 - b) return 1 - (v * (1 - t) * (1 - t)) / (2 * b);
  return v * (t - a / 2);
};
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const hex = (h: string) => {
  const n = parseInt(h.slice(1), 16);
  return new THREE.Vector3(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};
const DARK = hex("#0B0A0A"); // site --background
const LIGHT = hex("#EFECE6"); // Onset off-white

type U<T> = { value: T };
interface CardUniforms {
  [k: string]: THREE.IUniform;
  map: U<THREE.Texture>;
  uBack: U<THREE.Vector3>;
  uFog: U<THREE.Vector3>;
  uCore: U<THREE.Vector3>;
  uLit: U<THREE.Vector3>;
  uSize: U<THREE.Vector2>;
  uFogAmt: U<number>;
  uAlpha: U<number>;
  uHover: U<number>;
  uGlint: U<number>;
  uLoaded: U<number>;
}
interface BgUniforms {
  [k: string]: THREE.IUniform;
  uRes: U<THREE.Vector2>;
  uCore: U<THREE.Vector2>;
  uBg: U<THREE.Vector3>;
  uAccent: U<THREE.Vector3>;
  uDark: U<number>;
  uTime: U<number>;
  uSpin: U<number>;
  uTravel: U<number>;
  uDim: U<number>;
}

class Card {
  k = -1;
  hover = 0;
  glint = 2;
  alpha = 0;
  ov = 0;
  from = 0;
  to = 0;
  t = 1;
  roll = 1;
  base: Float32Array;
  tex: THREE.CanvasTexture;
  u: CardUniforms;
  mat: THREE.ShaderMaterial;
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

  constructor(canvas: HTMLCanvasElement, color: string, aniso: number) {
    const geo = new THREE.PlaneGeometry(CW, CH, SEG, 1);
    const pos = geo.attributes["position"]!.array;
    this.base = new Float32Array((pos.length / 3) * 2);
    for (let i = 0; i < pos.length / 3; i++) {
      this.base[i * 2] = pos[i * 3] ?? 0;
      this.base[i * 2 + 1] = pos[i * 3 + 1] ?? 0;
    }
    this.tex = new THREE.CanvasTexture(canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = aniso;
    this.tex.minFilter = THREE.LinearMipmapLinearFilter;
    this.u = {
      map: { value: this.tex },
      uBack: { value: hex(color) },
      uFog: { value: DARK.clone() },
      uCore: { value: new THREE.Vector3() },
      uLit: { value: new THREE.Vector3(1, 1, 1) },
      uSize: { value: new THREE.Vector2(CW, CH) },
      uFogAmt: { value: 0 },
      uAlpha: { value: 1 },
      uHover: { value: 0 },
      uGlint: { value: 2 },
      uLoaded: { value: 0 },
    };
    this.mat = new THREE.ShaderMaterial({
      vertexShader: CARD_VERT,
      fragmentShader: CARD_FRAG,
      transparent: true,
      side: THREE.DoubleSide,
      uniforms: this.u,
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.frustumCulled = false;
  }

  /** Wrap the flat card around a cylinder of curvature k (the "curve" distortion). */
  bend(k: number) {
    if (Math.abs(k - this.k) < 1e-4) return;
    this.k = k;
    const g = this.mesh.geometry;
    const p = g.attributes["position"]!.array as Float32Array;
    const n = g.attributes["normal"]!.array as Float32Array;
    for (let i = 0; i < this.base.length / 2; i++) {
      const x = this.base[i * 2] ?? 0;
      const y = this.base[i * 2 + 1] ?? 0;
      if (k < 1e-4) {
        p[i * 3] = x;
        p[i * 3 + 2] = 0;
        n[i * 3] = 0;
        n[i * 3 + 2] = 1;
      } else {
        const a = x * k;
        p[i * 3] = Math.sin(a) / k;
        p[i * 3 + 2] = (1 - Math.cos(a)) / k;
        n[i * 3] = -Math.sin(a);
        n[i * 3 + 2] = Math.cos(a);
      }
      p[i * 3 + 1] = y;
      n[i * 3 + 1] = 0;
    }
    g.attributes["position"]!.needsUpdate = true;
    g.attributes["normal"]!.needsUpdate = true;
    g.computeBoundingSphere();
  }
}

interface Rig {
  axis: THREE.Vector2;
  r: number;
  step: number;
  dz: number;
  z0: number;
  tilt: number;
  theta0: number;
  fov: number;
}

/* The opening: once every card is painted, the scene fades in on the LAST card and the ring rolls
 * slowly through all of them to the first one. Scrolling, a click or a key takes over at any moment. */
const INTRO_SECONDS_PER_CARD = 0.7; // higher = slower
const INTRO_RAMP_IN = 0.12; // part of the opening spent speeding up
const INTRO_RAMP_OUT = 0.3; // part spent slowing down onto the first card
/* Top speed of the ring in cards per second, whatever the mouse wheel or trackpad does. */
const MAX_SPEED = 2.2;
const SWAY = 0.06; // how far the ring rocks from side to side (radians)

export interface VortexOptions {
  canvases: HTMLCanvasElement[];
  colors: string[];
  dark: boolean;
  reduced: boolean;
  /** Where the slow fly-in begins: 0 = from the start, 1 = skip it, in between = carry on from there. */
  intro: number;
  onFrame?: (disp: number) => void;
}

export class VortexEngine {
  host: HTMLElement;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(52, 1, 0.05, 120);
  cards: Card[] = [];
  ray = new THREE.Raycaster();
  raf = 0;
  last = 0;
  running = false;
  visible = true;
  w = 1;
  h = 1;
  rig: Rig = { axis: new THREE.Vector2(), r: 3, step: 1, dz: 2, z0: -5, tilt: 0.8, theta0: 2.2, fov: 52 };
  target = 0;
  disp = 0;
  /** where the scroll has brought the camera (disp = this plus what is left of the opening) */
  pos = 0;
  /** 0 → 1 through the intro, only moves after start() */
  intro = 1;
  started = false;
  sway = 0;
  slow = 0; // seconds of low frame rate in a row
  warp = 0;
  spin = 0;
  travel = 0;
  time = 0;
  accent = new THREE.Vector3(1, 1, 1);
  accentTo = new THREE.Vector3(1, 1, 1);
  pointer = new THREE.Vector2();
  look = new THREE.Vector2();
  hovered = -1;
  openIdx: number | null = null;
  openAny = 0;
  slot: HTMLElement | null = null;
  /** HTML layer glued to the open card (play button, film). */
  overlay: HTMLElement | null = null;
  overlayW = 0;
  tilt = new THREE.Vector2();
  mvp = new THREE.Matrix4();
  m4 = new THREE.Matrix4();
  v1 = new THREE.Vector3();
  v2 = new THREE.Vector3();
  vx = new THREE.Vector3();
  vy = new THREE.Vector3();
  vn = new THREE.Vector3();
  q1 = new THREE.Quaternion();
  q2 = new THREE.Quaternion();
  q3 = new THREE.Quaternion();
  e1 = new THREE.Euler();
  core = new THREE.Vector3();
  renderer: THREE.WebGLRenderer;
  dark: boolean;
  reduced: boolean;
  onFrame: ((d: number) => void) | undefined;
  colors: THREE.Vector3[];
  bg: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  bgU: BgUniforms;
  ro: ResizeObserver;
  io: IntersectionObserver;

  constructor(host: HTMLElement, o: VortexOptions) {
    this.host = host;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.domElement.setAttribute("aria-hidden", "true");
    host.appendChild(this.renderer.domElement);
    this.dark = o.dark;
    this.reduced = o.reduced;
    this.onFrame = o.onFrame;
    this.intro = o.reduced ? 1 : o.intro;
    this.renderer.domElement.style.opacity = "0";
    this.renderer.domElement.style.transition = `opacity ${this.intro > 0 ? 0.3 : 1.2}s ease-out`;
    this.colors = o.colors.map(hex);

    const tri = new THREE.BufferGeometry();
    tri.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.bgU = {
      uRes: { value: new THREE.Vector2(1, 1) },
      uCore: { value: new THREE.Vector2() },
      uBg: { value: DARK.clone() },
      uAccent: { value: this.accent },
      uDark: { value: 1 },
      uTime: { value: 0 },
      uSpin: { value: 0 },
      uTravel: { value: 0 },
      uDim: { value: 0 },
    };
    this.bg = new THREE.Mesh(
      tri,
      new THREE.ShaderMaterial({ vertexShader: BG_VERT, fragmentShader: BG_FRAG, depthTest: false, depthWrite: false, uniforms: this.bgU }),
    );
    this.bg.frustumCulled = false;
    this.bg.renderOrder = -10;
    this.scene.add(this.bg);

    const aniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    o.canvases.forEach((cv, i) => {
      const c = new Card(cv, o.colors[i] ?? "#222222", aniso);
      this.cards.push(c);
      this.scene.add(c.mesh);
    });
    this.setTheme(this.dark);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.io = new IntersectionObserver(([e]) => {
      this.visible = e?.isIntersecting ?? true;
      this.sync();
    });
    this.io.observe(host);
    document.addEventListener("visibilitychange", this.sync);
    this.resize();
    this.sync();
  }

  sync = () => {
    const on = this.visible && document.visibilityState === "visible";
    if (on && !this.running) {
      this.running = true;
      this.last = performance.now();
      this.raf = requestAnimationFrame(this.frame);
    } else if (!on && this.running) {
      this.running = false;
      cancelAnimationFrame(this.raf);
    }
  };

  frame = (now: number) => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.frame);
    const real = (now - this.last) / 1000;
    // A slow computer gets a longer move, never a jump
    const dt = Math.min(0.05, real);
    this.last = now;
    this.keepSmooth(real);
    this.time += dt;
    const n = this.cards.length;
    const p = this.rig;
    const red = this.reduced;
    const prev = this.pos;
    if (!this.started) this.pos = this.target; // nobody sees it yet: be there already
    else {
      const move = (this.target - this.pos) * (1 - Math.exp(-dt * (red ? 40 : 6)));
      const most = red ? Infinity : MAX_SPEED * dt;
      this.pos += clamp(move, -most, most);
    }
    const speed = dt > 0 ? (this.pos - prev) / dt : 0;
    if (this.started && this.intro < 1) this.intro = Math.min(1, this.intro + dt / (INTRO_SECONDS_PER_CARD * Math.max(1, n - 1)));
    this.disp = this.pos + (n - 1) * (1 - roll(this.intro));
    const warpTo = red ? 0 : clamp(Math.abs(speed) * 0.32, 0, 1.3);
    this.warp += (warpTo - this.warp) * (1 - Math.exp(-dt * 5));
    if (!red) this.spin += dt * 0.03 * (1 - this.openAny * 0.7);
    // The ring rocks gently instead of turning, so the front card never drifts over the text
    this.sway = red ? 0 : Math.sin(this.time * 0.35) * SWAY;
    this.travel = this.disp * 0.5 + (red ? 0 : this.time * 0.04);
    this.onFrame?.(this.disp);
    const openTo = this.openIdx === null ? 0 : 1;
    this.openAny += (openTo - this.openAny) * (1 - Math.exp(-dt * 5));
    const lk = red ? 0 : 1;
    this.look.x += (this.pointer.x * lk - this.look.x) * (1 - Math.exp(-dt * 3));
    this.look.y += (this.pointer.y * lk - this.look.y) * (1 - Math.exp(-dt * 3));
    // the open card leans towards the mouse, softly, so a film playing on it doesn't jitter
    this.tilt.x += (this.pointer.x * lk - this.tilt.x) * (1 - Math.exp(-dt * 8));
    this.tilt.y += (this.pointer.y * lk - this.tilt.y) * (1 - Math.exp(-dt * 8));
    this.camera.rotation.set(this.look.y * 0.035, -this.look.x * 0.05, 0);
    this.camera.updateMatrixWorld();

    const cur = this.openIdx ?? ((Math.round(this.disp) % n) + n) % n;
    const ac = this.colors[cur];
    if (ac) this.accentTo.copy(ac);
    this.accent.lerp(this.accentTo, 1 - Math.exp(-dt * 3));
    this.core.set(p.axis.x, p.axis.y, p.z0 - p.dz * (n - 2));
    const pr = this.renderer.getPixelRatio();
    this.v1.copy(this.core).project(this.camera);
    this.bgU.uCore.value.set(((this.v1.x + 1) / 2) * this.w * pr, ((this.v1.y + 1) / 2) * this.h * pr);
    this.bgU.uTime.value = this.time;
    this.bgU.uSpin.value = this.spin * 2 + this.disp * 0.15;
    this.bgU.uTravel.value = this.travel;
    this.bgU.uDim.value = this.openAny;

    // where the open card lands: the .vx-slot box, projected into the scene
    let sx = 0;
    let sy = 0;
    let sd = 4;
    let sw = 0; // its width in px
    if (this.slot && (this.openIdx !== null || this.openAny > 0.01)) {
      const hr = this.host.getBoundingClientRect();
      const r = this.slot.getBoundingClientRect();
      const px = Math.max(40, Math.min(r.width, r.height * 1.6));
      const tf = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
      sw = px;
      sd = (CW * this.h) / (2 * px * tf);
      const ppu = this.h / (2 * sd * tf);
      sx = (r.left - hr.left + r.width / 2 - this.w / 2) / ppu;
      sy = -(r.top - hr.top + r.height / 2 - this.h / 2) / ppu;
    }

    for (let j = 0; j < n; j++) {
      const c = this.cards[j]!;
      const u = c.u;
      let X = (((j - this.disp) % n) + n) % n;
      if (X > n - 2.5) X -= n;
      const th = p.theta0 + X * p.step * (1 - this.warp * 0.06) + this.sway;
      const z = p.z0 - X * p.dz * (1 + this.warp * 0.2);
      const co = Math.cos(th);
      const si = Math.sin(th);
      c.hover += ((this.hovered === j && this.openIdx === null ? 1 : 0) - c.hover) * (1 - Math.exp(-dt * 9));
      if (c.glint < 1.6) c.glint += dt * 2.2;
      this.vn.set(-co, -si, p.tilt * (1 + c.hover * 0.35)).normalize();
      this.vy.set(0, 1, 0).addScaledVector(this.vn, -this.vn.y).normalize();
      this.vx.crossVectors(this.vy, this.vn);
      this.m4.makeBasis(this.vx, this.vy, this.vn);
      this.q1.setFromRotationMatrix(this.m4);
      this.v1.set(p.axis.x + p.r * co, p.axis.y + p.r * si, z);
      this.v1.x -= co * 0.32 * c.hover;
      this.v1.y -= si * 0.32 * c.hover;
      this.v1.z += 0.3 * c.hover;
      if (c.t < 1) {
        c.t = Math.min(1, c.t + dt / (red ? 0.32 : c.to > c.from ? 0.95 : 0.85));
        const e = c.to > c.from ? easeInOutCubic(c.t) : easeOutQuart(c.t);
        c.ov = c.from + (c.to - c.from) * e;
      }
      let ov = c.ov;
      let fade = 1;
      if (red && c.t < 1) {
        ov = c.t < 0.5 ? c.from : c.to;
        fade = Math.abs(1 - 2 * c.t);
      }
      if (ov > 1e-4) {
        this.v2.set(sx, sy, -sd).applyMatrix4(this.camera.matrixWorld);
        this.e1.set(this.tilt.y * 0.1, -this.tilt.x * 0.14, 0);
        this.q2.setFromEuler(this.e1).premultiply(this.camera.quaternion);
        this.v1.lerp(this.v2, ov);
        const arc = Math.sin(Math.PI * ov) * (red ? 0 : 1);
        this.v2.set(0, 0, 1).applyQuaternion(this.camera.quaternion).multiplyScalar(arc * 0.7);
        this.v1.add(this.v2);
        this.q1.slerp(this.q2, ov);
        this.q3.setFromAxisAngle(this.v2.set(0, 0, 1), arc * 0.22 * c.roll);
        this.q1.multiply(this.q3);
      }
      c.mesh.position.copy(this.v1);
      c.mesh.quaternion.copy(this.q1);
      c.mesh.scale.setScalar(1 + c.hover * 0.035);
      const k = 0.42 * (1 + this.warp * 0.9) * (1 - c.hover * 0.25);
      c.bend(k * (1 - sstep(0.12, 0.85, ov)));
      const far = sstep(1.5, n - 3, X);
      const vis = sstep(-0.95, -0.25, X) * (1 - far * 0.9) * (1 - sstep(n - 4.5, n - 2.7, X));
      const dim = 1 - this.openAny * (1 - ov) * 0.6;
      c.alpha = (vis + (1 - vis) * ov) * fade * dim;
      u.uAlpha.value = c.alpha;
      const fogOpen = this.openAny * (1 - ov) * 0.6;
      u.uFogAmt.value = Math.min(1, far * 0.35 * (1 - ov) + fogOpen);
      u.uHover.value = c.hover;
      u.uGlint.value = c.glint;
      u.uCore.value.copy(this.core);
      c.mesh.visible = c.alpha > 0.002;
      c.mesh.renderOrder = ov > 0.001 ? 5 : 0;
      c.mat.depthTest = ov < 0.02;
    }
    this.renderer.render(this.scene, this.camera);
    const openCard = this.openIdx === null ? undefined : this.cards[this.openIdx];
    if (this.overlay && openCard && sw) this.glue(this.overlay, openCard.mesh, Math.round(sw));
  };

  /**
   * Puts an HTML element exactly on a card, in the same perspective, with a CSS matrix3d.
   * The element's own pixels are mapped: element -> card -> camera -> screen.
   */
  glue(el: HTMLElement, mesh: THREE.Mesh, w: number) {
    if (w !== this.overlayW || !el.style.width) {
      this.overlayW = w;
      el.style.width = `${w}px`;
      el.style.height = `${w / 1.6}px`;
    }
    mesh.updateMatrixWorld();
    const e = this.mvp
      .multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse)
      .multiply(mesh.matrixWorld).elements;
    const k = CW / w; // world units per CSS pixel
    // clip-space x, y, w for: one px right, one px down, the top-left corner
    const at = (r: number) => {
      const x = (e[r] ?? 0) * k;
      const y = -(e[4 + r] ?? 0) * k;
      return [x, y, (e[r] ?? 0) * (-CW / 2) + (e[4 + r] ?? 0) * (CH / 2) + (e[12 + r] ?? 0)] as const;
    };
    const cx = at(0);
    const cy = at(1);
    const cw = at(3);
    const n = cw[2] || 1;
    const col = (i: 0 | 1 | 2) =>
      `${(((cx[i] + cw[i]) / 2) * this.w) / n},${(((cw[i] - cy[i]) / 2) * this.h) / n},0,${cw[i] / n}`;
    el.style.transform = `matrix3d(${col(0)},${col(1)},0,0,1,0,${col(2)})`;
  }

  /** Everything is painted: show the scene and begin the fly-in. */
  start() {
    if (this.started) return;
    this.started = true;
    this.renderer.domElement.style.opacity = "1";
  }

  /** The visitor takes over during the opening: stay exactly where the ring is now. Returns that spot, or null if it was over. */
  skipIntro(): number | null {
    if (!this.started || this.intro >= 1) return null;
    this.intro = 1;
    this.pos = this.disp;
    this.target = this.disp;
    return this.disp;
  }

  /** Under ~38 fps for a second: draw fewer pixels, so weak computers stay smooth. */
  keepSmooth(real: number) {
    if (!this.started || real > 0.4) return; // a tab switch or one long hiccup says nothing
    this.slow = real > 0.026 ? this.slow + real : Math.max(0, this.slow - real * 2);
    const pr = this.renderer.getPixelRatio();
    if (this.slow < 1 || pr <= 0.8) return;
    this.slow = 0;
    this.renderer.setPixelRatio(Math.max(0.8, pr * 0.75));
    this.resize();
  }

  get count() {
    return this.cards.length;
  }
  setTarget(t: number) {
    this.target = t;
  }
  setPointer(x: number, y: number) {
    this.pointer.set(x, y);
  }
  setHover(i: number) {
    if (i === this.hovered) return;
    this.hovered = i;
    const c = this.cards[i];
    if (i >= 0 && c && !this.reduced) c.glint = -0.4;
  }
  setSlot(el: HTMLElement | null) {
    this.slot = el;
  }
  setOverlay(el: HTMLElement | null) {
    this.overlay = el;
    this.overlayW = 0;
  }
  setReduced(r: boolean) {
    this.reduced = r;
  }
  setTheme(dark: boolean) {
    this.dark = dark;
    const bg = dark ? DARK : LIGHT;
    this.bgU.uBg.value.copy(bg);
    this.bgU.uDark.value = dark ? 1 : 0;
    this.renderer.setClearColor(new THREE.Color(bg.x, bg.y, bg.z), 1);
    for (const c of this.cards) {
      c.u.uFog.value.copy(bg);
      if (dark) c.u.uLit.value.set(1, 0.96, 0.95);
      else c.u.uLit.value.set(1, 1, 1);
    }
  }
  refresh(i: number) {
    const c = this.cards[i];
    if (!c) return;
    c.tex.needsUpdate = true;
    c.u.uLoaded.value = 1;
  }
  open(i: number | null) {
    const prev = this.openIdx;
    this.openIdx = i;
    const go = (c: Card | undefined, to: number) => {
      if (!c) return;
      c.from = c.ov;
      c.to = to;
      c.t = 0;
      c.roll = Math.random() > 0.5 ? 1 : -1;
    };
    if (prev !== null && prev !== i) go(this.cards[prev], 0);
    if (i !== null && prev !== i) go(this.cards[i], 1);
  }
  pick(cx: number, cy: number) {
    const r = this.host.getBoundingClientRect();
    const v = new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(v, this.camera);
    const meshes = this.cards.filter((c) => c.alpha > 0.35).map((c) => c.mesh);
    const hit = this.ray.intersectObjects(meshes, false)[0];
    return hit ? this.cards.findIndex((c) => c.mesh === hit.object) : -1;
  }
  resize() {
    const w = Math.max(1, this.host.clientWidth);
    const h = Math.max(1, this.host.clientHeight);
    this.w = w;
    this.h = h;
    this.renderer.setSize(w, h, false);
    const a = w / h;
    this.rig =
      a < 0.85
        ? { axis: new THREE.Vector2(0.25, -1), r: 2.45, step: 0.82, dz: 1.4, z0: -6.4, tilt: 0.9, theta0: 1.78, fov: 64 }
        : { axis: new THREE.Vector2(1, -0.8), r: 3.3, step: 0.8, dz: 1.35, z0: -5.4, tilt: 0.7, theta0: 2.58, fov: 50 };
    this.camera.fov = this.rig.fov;
    this.camera.aspect = a;
    this.camera.updateProjectionMatrix();
    this.bgU.uRes.value.copy(this.renderer.getDrawingBufferSize(new THREE.Vector2()));
  }
  dispose() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.io.disconnect();
    document.removeEventListener("visibilitychange", this.sync);
    for (const c of this.cards) {
      c.mesh.geometry.dispose();
      c.mat.dispose();
      c.tex.dispose();
    }
    this.bg.geometry.dispose();
    this.bg.material.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}