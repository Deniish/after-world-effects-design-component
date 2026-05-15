"use client";
 
import { useEffect, useRef, forwardRef, useImperativeHandle } from "react";
import * as THREE from "three";
 
const DEFAULT_MOUTH_UV = { x: 0.543, y: 0.503 };
 
// ─── Shaders ──────────────────────────────────────────────────────────────────
 
const vertexShader = `
varying vec2 vUv;
uniform float uTime;
uniform float uEnableWaves;
uniform vec2  uCursorUV;
uniform float uEngagement;
uniform float uBulgeRadius;
uniform float uBulgeStrength;
uniform float uHoleRadius;
uniform vec2  uMouthUV;
uniform float uMouthOpen;
uniform float uMouthRadius;
uniform float uMouthSpread;
uniform float uMouthDepth;
 
void main() {
    vUv = uv;
    float time = uTime * 5.;
    vec3 pos   = position;
 
    float waveAmt = uEnableWaves * (1.0 - uMouthOpen);
    pos.x += sin(time + position.y) * 0.5  * waveAmt;
    pos.y += cos(time + position.z) * 0.15 * waveAmt;
    pos.z += sin(time + position.x)         * waveAmt;
 
    float hoverAmt  = max(0.0, 1.0 - uMouthOpen * 2.0);
    vec2  uvDiff    = uv - uCursorUV;
    float uvDist    = length(uvDiff);
    float outerFall = max(0.0, 1.0 - uvDist / uBulgeRadius);
    float innerRise = smoothstep(0.0, uHoleRadius, uvDist);
    float push      = outerFall * outerFall * innerRise * uBulgeStrength * uEngagement * hoverAmt;
    vec2  pushDir   = uvDist > 0.0005 ? normalize(uvDiff) : vec2(0.0, 1.0);
    pos.x += pushDir.x * push;
    pos.y += pushDir.y * push;
 
    vec2  mDiff   = uv - uMouthUV;
    float mDist   = length(mDiff);
    float mFall   = max(0.0, 1.0 - mDist / uMouthRadius);
    float mSmooth = mFall * mFall * (3.0 - 2.0 * mFall);
    vec2  mDir    = mDist > 0.001 ? normalize(mDiff) : vec2(0.0, 1.0);
    pos.x += mDir.x * mSmooth * uMouthOpen * uMouthSpread;
    pos.y += mDir.y * mSmooth * uMouthOpen * uMouthSpread;
    pos.z -= mSmooth * uMouthOpen * uMouthDepth;
 
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
`;
 
const fragmentShader = `
varying vec2 vUv;
uniform float uTime;
uniform sampler2D uTexture;
uniform float uBgThreshold;
uniform float uScrollProgress;
uniform vec2  uMouthUV;
 
void main() {
    vec2 pos  = vUv;
    vec4 orig = texture2D(uTexture, pos);
    float luma = dot(orig.rgb, vec3(0.299, 0.587, 0.114));
    if (luma > uBgThreshold || orig.a < 0.1) { gl_FragColor = vec4(0.0); return; }
 
    float t = uTime;
    float r = texture2D(uTexture, pos + cos(t*2.-t+pos.x) * .01).r;
    float g = texture2D(uTexture, pos + tan(t*.5 +pos.x-t) * .01).g;
    float b = texture2D(uTexture, pos - cos(t*2.+t +pos.y) * .01).b;
    float alpha = orig.a * smoothstep(uBgThreshold, uBgThreshold - 0.15, luma);
 
    float distFromMouth = length(pos - uMouthUV);
 
    float coreRadius = 0.04 + uScrollProgress * 0.20;
    float coreMask   = 1.0 - smoothstep(coreRadius * 0.35, coreRadius, distFromMouth);
    float coreDark   = coreMask * uScrollProgress * uScrollProgress * 0.98;
 
    float haloRadius = 0.12 + uScrollProgress * 0.44;
    float haloMask   = (1.0 - smoothstep(haloRadius * 0.5, haloRadius, distFromMouth))
                       * smoothstep(0.0, coreRadius, distFromMouth);
    float haloDark   = haloMask * uScrollProgress * 0.68;
 
    float totalDark  = clamp(coreDark + haloDark * (1.0 - coreDark), 0.0, 1.0);
 
    r     *= (1.0 - totalDark);
    g     *= (1.0 - totalDark);
    b     *= (1.0 - totalDark);
    alpha *= (1.0 - totalDark * 0.75);
 
    gl_FragColor = vec4(r, g, b, alpha);
}
`;
 
Math.map = (n, s1, s2, t1, t2) => ((n - s1) / (s2 - s1)) * (t2 - t1) + t1;
 
function getResponsiveFontSize(w) {
  if (w < 400) return 4;
  if (w < 768) return 5;
  if (w < 1280) return 6;
  return 5;
}
 
function getResponsivePlaneHeight(w) {
  if (w < 400) return 15;
  if (w < 768) return 18;
  if (w < 1280) return 23;
  return 26;
}
 
// ─── ASCII renderer ───────────────────────────────────────────────────────────
class AsciiFilter {
  constructor(renderer, container, { fontSize, fontFamily, charset, invert } = {}) {
    this.renderer   = renderer;
    this.container  = container;
 
    this.domElement = document.createElement("div");
    this.domElement.style.cssText =
      "position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none;overflow:hidden;";
 
    this.pre = document.createElement("pre");
    this.domElement.appendChild(this.pre);
 
    this.canvas  = document.createElement("canvas");
    this.context = this.canvas.getContext("2d", { willReadFrequently: true });
 
    ["webkitImageSmoothingEnabled","mozImageSmoothingEnabled","msImageSmoothingEnabled","imageSmoothingEnabled"]
      .forEach((k) => { try { this.context[k] = false; } catch (_) {} });
 
    this.invert     = invert     ?? true;
    this.fontSize   = fontSize   ?? 5;
    this.fontFamily = fontFamily ?? "'IBM Plex Mono', monospace";
    this.charset    = charset    ?? " .'`^\",:;Il!i~+_-?][}{1)(|/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$";
 
    this._hueDeg   = 0;
    this._mouseRel = { x: 0, y: 0 };
 
    this._onContainerMouse = (e) => {
      const ev = e.touches ? e.touches[0] : e;
      const b  = this.container.getBoundingClientRect();
      this._mouseRel = { x: ev.clientX - b.left, y: ev.clientY - b.top };
    };
 
    this.container.addEventListener("mousemove", this._onContainerMouse, { passive: true });
    this.container.addEventListener("touchmove", this._onContainerMouse, { passive: true });
  }
 
  setSize(width, height, fontSize) {
    this.width  = width;
    this.height = height;
    if (fontSize !== undefined) this.fontSize = fontSize;
    this.renderer.setSize(width, height);
    this._reset();
    this._center = { x: width / 2, y: height / 2 };
  }
 
  _reset() {
    this.context.font = `${this.fontSize}px ${this.fontFamily}`;
    const cw  = this.context.measureText("A").width;
    this.cols = Math.max(1, Math.floor(this.width  / (this.fontSize * (cw / this.fontSize))));
    this.rows = Math.max(1, Math.floor(this.height / this.fontSize));
    this.canvas.width  = this.cols;
    this.canvas.height = this.rows;
 
    Object.assign(this.pre.style, {
      fontFamily:  this.fontFamily,
      fontSize:    `${this.fontSize}px`,
      margin:      "0",
      padding:     "0",
      lineHeight:  "1em",
      position:    "absolute",
      left:        "0",
      top:         "0",
      zIndex:      "9",
      mixBlendMode:"difference",
      whiteSpace:  "pre",
    });
  }
 
  render(scene, camera) {
    this.renderer.render(scene, camera);
    const { width: w, height: h } = this.canvas;
    this.context.clearRect(0, 0, w, h);
    if (w && h) this.context.drawImage(this.renderer.domElement, 0, 0, w, h);
    this._asciify(w, h);
    this._updateHue();
  }
 
  _updateHue() {
    const dx  = this._mouseRel.x - (this._center?.x ?? 0);
    const dy  = this._mouseRel.y - (this._center?.y ?? 0);
    const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
    this._hueDeg += (deg - this._hueDeg) * 0.075;
    this.domElement.style.filter = `hue-rotate(${this._hueDeg.toFixed(1)}deg)`;
  }
 
  _asciify(w, h) {
    if (!w || !h) return;
    const data  = this.context.getImageData(0, 0, w, h).data;
    const csLen = this.charset.length - 1;
    const rows  = [];
 
    for (let y = 0; y < h; y++) {
      let row = "";
      for (let x = 0; x < w; x++) {
        const i    = (x + y * w) * 4;
        if (data[i + 3] < 10) { row += " "; continue; }
        const gray = (0.3 * data[i] + 0.6 * data[i + 1] + 0.1 * data[i + 2]) / 255;
        let idx    = Math.floor((1 - gray) * csLen);
        if (this.invert) idx = csLen - idx;
        row += this.charset[Math.max(0, Math.min(idx, csLen))];
      }
      rows.push(row);
    }
 
    this.pre.textContent = rows.join("\n");
  }
 
  dispose() {
    this.container.removeEventListener("mousemove", this._onContainerMouse);
    this.container.removeEventListener("touchmove", this._onContainerMouse);
    this.pre.textContent = "";
  }
}
 
// ─── Three.js engine ──────────────────────────────────────────────────────────
class CanvAsciiImage {
  constructor(
    { imageSrc, planeBaseHeight, enableWaves, bgThreshold, mouthUV, onEnter },
    container, width, height
  ) {
    this.imageSrc        = imageSrc;
    this.planeBaseHeight = planeBaseHeight;
    this.enableWaves     = enableWaves;
    this.bgThreshold     = bgThreshold;
    this.mouthUV         = mouthUV ?? DEFAULT_MOUTH_UV;
    this._onEnter        = onEnter ?? null;
 
    this.container = container;
    this.width     = width;
    this.height    = height;
 
    this.mouse     = { x: width / 2, y: height / 2 };
    this.prevMouse = { x: width / 2, y: height / 2 };
    this.mouseSpeed  = 0;
    this.engagement  = 0;
 
    this.lerpCursorX = width / 2;
    this.lerpCursorY = height / 2;
 
    this.targetScroll   = 0;
    this.scrollProgress = 0;
 
    this._mouthUV   = new THREE.Vector2(this.mouthUV.x, this.mouthUV.y);
    this._raycaster = new THREE.Raycaster();
    this._ndcCursor = new THREE.Vector2();
    this._hitUV     = new THREE.Vector2(0.5, 0.5);
 
    // ── Zoom-burst animation state ─────────────────────────────────────────
    // Phases: "idle" → "animating" → "done"
    // Driven by mesh.scale in _frame — no DOM circles, no camera hacks.
    //
    // Feel: slight scale-IN (compress, inhale) → explosive scale-OUT that
    //       blows the mesh far past every edge of the viewport.
    this._swallowPhase      = "idle";
    this._swallowStartTime  = 0;
    this._swallowStartScale = 1;   // mesh.scale.x captured at trigger moment
    this._swallowFrozenZ    = 30;  // camera Z frozen during burst
    this._swallowVeil       = null;

    // Duration constants (seconds)
    this._COMPRESS_DUR = 0.11;   // squeeze in (zoom-in feel)
    this._BURST_DUR    = 0.48;   // explosion outward to fill page
    this._VEIL_START   = 0.18;   // seconds into burst when darkening starts
    this._ENTER_DELAY  = 0.70;   // total elapsed before onEnter fires
 
    this._paused    = false;
    this._destroyed = false;
    this._raf       = null;
 
    this._onMove = (e) => {
      const ev = e.touches ? e.touches[0] : e;
      const b  = this.container.getBoundingClientRect();
      this.mouse = { x: ev.clientX - b.left, y: ev.clientY - b.top };
    };
 
    this._onWheel = (e) => {
      e.preventDefault();
      this.targetScroll = Math.max(0, Math.min(1, this.targetScroll + e.deltaY / 1600));
    };
 
    this._touchY0      = null;
    this._onTouchStart = (e) => { this._touchY0 = e.touches[0].clientY; };
    this._onTouchMove  = (e) => {
      if (this._touchY0 === null) return;
      const dy = this._touchY0 - e.touches[0].clientY;
      this.targetScroll = Math.max(0, Math.min(1, this.targetScroll + dy * 0.0025));
      this._touchY0 = e.touches[0].clientY;
    };
  }
 
  // ── Public: reset when user returns from other world ──────────────────────
  resetScroll() {
    this.targetScroll      = 0;
    this.scrollProgress    = 0;
    this._swallowPhase     = "idle";
    this._swallowStartTime = 0;

    // Restore mesh to normal responsive scale
    if (this.mesh && this.planeW) {
      const s = getResponsivePlaneHeight(this.width) / this.planeBaseHeight;
      this.mesh.scale.setScalar(s);
      if (this._pickMesh) this._pickMesh.scale.setScalar(s);
    }

    if (this._swallowVeil) {
      this._swallowVeil.style.transition = "none";
      this._swallowVeil.style.opacity    = "0";
    }
  }
 
  async init() {
    await this._buildMesh();
    this._buildRenderer();
    this._buildVeil();
    this._startSpeedPoll();
    this._hookVisibility();
    this._hookIntersection();
  }
 
  // ── Single DOM layer: solid-black veil that fades in at end of plunge ─────
  _buildVeil() {
    this._swallowVeil = document.createElement("div");
    Object.assign(this._swallowVeil.style, {
      position:      "absolute",
      inset:         "0",
      background:    "#000",
      opacity:       "0",
      pointerEvents: "none",
      zIndex:        "35",
      willChange:    "opacity",
      transition:    "none",
    });
    this.container.appendChild(this._swallowVeil);
  }
 
  async _buildMesh() {
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.crossOrigin = "anonymous";
      i.onload  = () => res(i);
      i.onerror = rej;
      i.src     = this.imageSrc;
    });
 
    const aspect = img.naturalWidth / img.naturalHeight;
    const pH     = this.planeBaseHeight;
    const pW     = pH * aspect * 1.18;
    this.planeW  = pW;
    this.planeH  = pH;
 
    this.texture = new THREE.Texture(img);
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.needsUpdate = true;
 
    this.geometry = new THREE.PlaneGeometry(pW, pH, 80, 80);
    this.material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite:  false,
      side:        THREE.DoubleSide,
      uniforms: {
        uTime:          { value: 0 },
        uTexture:       { value: this.texture },
        uEnableWaves:   { value: this.enableWaves ? 1.0 : 0.0 },
        uBgThreshold:   { value: this.bgThreshold },
        uCursorUV:      { value: new THREE.Vector2(0.5, 0.5) },
        uEngagement:    { value: 0.0 },
        uBulgeRadius:   { value: 0.38 },
        uBulgeStrength: { value: 2.0 },
        uHoleRadius:    { value: 0.04 },
        uMouthUV:       { value: this._mouthUV.clone() },
        uMouthOpen:     { value: 0.0 },
        uScrollProgress:{ value: 0.0 },
        uMouthRadius:   { value: 0.22 },
        uMouthSpread:   { value: 1.2 },
        uMouthDepth:    { value: 3.5 },
      },
    });
 
    this.mesh = new THREE.Mesh(this.geometry, this.material);
 
    const pickGeo = new THREE.PlaneGeometry(pW, pH, 1, 1);
    const pickMat = new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide });
    this._pickMesh = new THREE.Mesh(pickGeo, pickMat);
 
    this.camera = new THREE.PerspectiveCamera(45, this.width / this.height, 0.1, 1000);
    this.camera.position.z = 30;
    this._camLookAt = new THREE.Vector3(0, 0, 0);
 
    this.scene = new THREE.Scene();
    this.scene.add(this.mesh);
    this.scene.add(this._pickMesh);
  }
 
  _buildRenderer() {
    this.renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: "low-power" });
    this.renderer.setPixelRatio(1);
    this.renderer.setClearColor(0x000000, 0);
 
    this.filter = new AsciiFilter(this.renderer, this.container, {
      fontFamily: "'IBM Plex Mono', monospace",
      fontSize:   getResponsiveFontSize(this.width),
      invert:     true,
    });
 
    this.container.appendChild(this.filter.domElement);
    this.setSize(this.width, this.height);
 
    this.container.addEventListener("mousemove",  this._onMove,       { passive: true });
    this.container.addEventListener("touchmove",  this._onMove,       { passive: true });
    this.container.addEventListener("wheel",      this._onWheel,      { passive: false });
    this.container.addEventListener("touchstart", this._onTouchStart, { passive: true });
    this.container.addEventListener("touchmove",  this._onTouchMove,  { passive: true });
  }
 
  _hookVisibility() {
    this._onVis = () => (document.hidden ? this._pause() : this._resume());
    document.addEventListener("visibilitychange", this._onVis);
  }
 
  _hookIntersection() {
    this._iObs = new IntersectionObserver(
      ([e]) => (e.isIntersecting ? this._resume() : this._pause()),
      { threshold: 0.01 }
    );
    this._iObs.observe(this.container);
  }
 
  _pause() {
    if (this._paused) return;
    this._paused = true;
    cancelAnimationFrame(this._raf);
    this._raf = null;
  }
 
  _resume() {
    if (!this._paused || this._destroyed) return;
    this._paused = false;
    this.load();
  }
 
  _startSpeedPoll() {
    this._speedInterval = setInterval(() => {
      if (this._paused) return;
      const dx = this.prevMouse.x - this.mouse.x;
      const dy = this.prevMouse.y - this.mouse.y;
      const d  = Math.sqrt(dx * dx + dy * dy);
      this.mouseSpeed += (d - this.mouseSpeed) * 0.5;
      if (this.mouseSpeed < 0.001) this.mouseSpeed = 0;
      this.prevMouse = { ...this.mouse };
    }, 20);
  }
 
  setSize(w, h) {
    this.width  = w;
    this.height = h;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.filter.setSize(w, h, getResponsiveFontSize(w));
 
    if (this.mesh && this.planeW) {
      const scale = getResponsivePlaneHeight(w) / this.planeBaseHeight;
      this.mesh.scale.set(scale, scale, scale);
      this._pickMesh.scale.set(scale, scale, scale);
    }
  }
 
  load() {
    if (this._paused || this._destroyed) return;
    const tick = () => {
      if (this._paused || this._destroyed) return;
      this._raf = requestAnimationFrame(tick);
      this._frame();
    };
    tick();
  }
 
  // ── Trigger: snapshot current state, start the clock ─────────────────────
  _triggerSwallow() {
    if (this._swallowPhase !== "idle") return;
    this._swallowStartScale = this.mesh.scale.x;   // current uniform scale
    this._swallowFrozenZ    = this.camera.position.z;
    this._swallowStartTime  = Date.now();
    this._swallowPhase      = "animating";

    if (this._swallowVeil) {
      this._swallowVeil.style.transition = "none";
      this._swallowVeil.style.opacity    = "0";
    }
  }

  // ── Drive burst animation via mesh.scale every frame ─────────────────────
  //
  // Timeline (seconds from _swallowStartTime):
  //   0 → COMPRESS_DUR      mesh scale shrinks slightly  (zoom-IN feel, inhale)
  //   COMPRESS_DUR → +BURST  mesh scale EXPLODES outward  (zoom-OUT, covers page)
  //   VEIL_START into burst  veil opacity 0 → 1 in sync  (darkens with the burst)
  //   ENTER_DELAY            onEnter() fires
  //
  // A burst multiplier of 9 guarantees the mesh overflows every viewport edge
  // regardless of the camera Z frozen during the animation.
  _tickSwallow() {
    if (this._swallowPhase !== "animating") return false;

    const elapsed  = (Date.now() - this._swallowStartTime) * 0.001;
    const COMPRESS = this._COMPRESS_DUR;
    const BURST    = this._BURST_DUR;

    const base    = this._swallowStartScale;
    const squeezed = base * 0.84;            // how far to compress (zoom-in)
    const exploded = base * 9.0;             // how big to blow out (covers whole page + beyond)

    let newScale;
    let veilOpacity = 0;

    if (elapsed < COMPRESS) {
      // ── Phase 1: squeeze inward (ease-out quad — fast start, settles) ──────
      const t     = elapsed / COMPRESS;
      const eased = 1 - (1 - t) * (1 - t);
      newScale = THREE.MathUtils.lerp(base, squeezed, eased);

    } else {
      // ── Phase 2: explosive outward expansion (quartic ease-in) ────────────
      // quartic = t⁴  →  nearly nothing for 60% of duration, then ROCKETS
      const t     = Math.min((elapsed - COMPRESS) / BURST, 1);
      const eased = t * t * t * t;
      newScale = THREE.MathUtils.lerp(squeezed, exploded, eased);

      // Darken in sync — starts at VEIL_START into the burst phase
      const veilT = Math.max(
        0,
        (elapsed - COMPRESS - this._VEIL_START) / (BURST - this._VEIL_START)
      );
      veilOpacity = Math.min(veilT * veilT, 1);

      if (this._swallowVeil) {
        this._swallowVeil.style.transition = "none";
        this._swallowVeil.style.opacity    = veilOpacity.toFixed(4);
      }
    }

    // Apply scale to both meshes (uniform — preserves aspect ratio)
    this.mesh.scale.setScalar(newScale);
    if (this._pickMesh) this._pickMesh.scale.setScalar(newScale);

    // Freeze camera Z so it doesn't fight the scale animation
    this.camera.position.z = this._swallowFrozenZ;

    // ── Fire onEnter once fully dark ────────────────────────────────────────
    if (elapsed >= this._ENTER_DELAY && this._swallowPhase === "animating") {
      this._swallowPhase = "done";
      if (this._onEnter) this._onEnter();
    }

    return true; // signals _frame to skip normal camera-Z lerp
  }

  _frame() {
    const time = Date.now() * 0.001;
    this.material.uniforms.uTime.value = Math.sin(time);
 
    // Smooth raw scroll progress
    this.scrollProgress += (this.targetScroll - this.scrollProgress) * 0.065;
    if (Math.abs(this.targetScroll - this.scrollProgress) < 0.0001) this.scrollProgress = this.targetScroll;
    const sp = this.scrollProgress;
 
    // Smoothstep easing: gentle start, dramatic finish
    const spE = sp * sp * (3.0 - 2.0 * sp);
 
    // ── Trigger zoom-burst once scroll is truly maxed out ──────────────────
    if (sp > 0.93 && this._swallowPhase === "idle") {
      this._triggerSwallow();
    }
 
    // ── Tilt fades out as zoom takes over ─────────────────────────────────
    const tiltFade = Math.max(0, 1 - sp * 3.5);
    const rotX = Math.map(this.mouse.y, 0, this.height, 0.4, -0.4) * tiltFade;
    const rotY = Math.map(this.mouse.x, 0, this.width,  -0.4, 0.4) * tiltFade;
    this.mesh.rotation.x += (rotX - this.mesh.rotation.x) * 0.05;
    this.mesh.rotation.y += (rotY - this.mesh.rotation.y) * 0.05;
    this._pickMesh.rotation.copy(this.mesh.rotation);
 
    // ── Hover engagement ──────────────────────────────────────────────────
    const tEngage = Math.min(this.mouseSpeed / 5, 1) * (1 - sp);
    this.engagement += (tEngage - this.engagement) * 0.06;
    if (this.engagement < 0.001) this.engagement = 0;
 
    // ── Cursor UV raycasting ──────────────────────────────────────────────
    this.lerpCursorX += (this.mouse.x - this.lerpCursorX) * 0.15;
    this.lerpCursorY += (this.mouse.y - this.lerpCursorY) * 0.15;
    this._ndcCursor.set(
      (this.lerpCursorX / this.width)  * 2 - 1,
      (this.lerpCursorY / this.height) * -2 + 1
    );
    this._raycaster.setFromCamera(this._ndcCursor, this.camera);
    const hits = this._raycaster.intersectObject(this._pickMesh);
    if (hits.length && hits[0].uv) this._hitUV.copy(hits[0].uv);
 
    // ── Camera position: frozen entirely during burst, lerped otherwise ──────
    const meshScale   = getResponsivePlaneHeight(this.width) / this.planeBaseHeight;
    const mouthWorldX = (this._mouthUV.x - 0.5) * this.planeW * meshScale;
    const mouthWorldY = (this._mouthUV.y - 0.5) * this.planeH * meshScale;

    const targetZ = THREE.MathUtils.lerp(30, 0.2, spE);
    const targetX = mouthWorldX * spE;
    const targetY = mouthWorldY * spE;

    // Drive burst animation; returns true while active (camera frozen inside)
    const swallowing = this._tickSwallow();
    if (!swallowing) {
      this.camera.position.x += (targetX - this.camera.position.x) * 0.055;
      this.camera.position.y += (targetY - this.camera.position.y) * 0.055;
      this.camera.position.z += (targetZ - this.camera.position.z) * 0.055;
    }

    this._camLookAt.set(mouthWorldX * spE, mouthWorldY * spE, 0);
    this.camera.lookAt(this._camLookAt);
 
    // ── Subtle rightward drift ─────────────────────────────────────────────
    const rightDrift = spE * 1.2;
    this.mesh.position.x     += (rightDrift - this.mesh.position.x)     * 0.055;
    this._pickMesh.position.x = this.mesh.position.x;
 
    // ── Mouth uniforms ─────────────────────────────────────────────────────
    this.material.uniforms.uMouthRadius.value =
      THREE.MathUtils.lerp(0.22, 1.6, spE);
 
    this.material.uniforms.uMouthSpread.value =
      THREE.MathUtils.lerp(1.2, 16.0, spE);
 
    this.material.uniforms.uMouthDepth.value =
      THREE.MathUtils.lerp(3.5, 32.0, spE);
 
    this.material.uniforms.uCursorUV.value.copy(this._hitUV);
    this.material.uniforms.uEngagement.value     = this.engagement;
    this.material.uniforms.uMouthUV.value.copy(this._mouthUV);
    this.material.uniforms.uMouthOpen.value       = spE;
    this.material.uniforms.uScrollProgress.value  = spE;
 
    this.filter.render(this.scene, this.camera);
  }
 
  dispose() {
    this._destroyed = true;
    this._paused    = true;
 
    cancelAnimationFrame(this._raf);
    clearInterval(this._speedInterval);
 
    document.removeEventListener("visibilitychange", this._onVis);
    this._iObs?.disconnect();
 
    this.container.removeEventListener("mousemove",  this._onMove);
    this.container.removeEventListener("touchmove",  this._onMove);
    this.container.removeEventListener("wheel",      this._onWheel);
    this.container.removeEventListener("touchstart", this._onTouchStart);
    this.container.removeEventListener("touchmove",  this._onTouchMove);
 
    this.filter?.dispose();
    this.filter?.domElement.parentNode?.removeChild(this.filter.domElement);
 
    this._swallowVeil?.parentNode?.removeChild(this._swallowVeil);
 
    this.scene?.traverse((o) => {
      o.geometry?.dispose();
      if (o.material) {
        (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
      }
    });
 
    this.texture?.dispose();
    this.renderer?.dispose();
    this.renderer?.forceContextLoss();
 
    this.renderer   = null;
    this.scene      = null;
    this.camera     = null;
    this._raycaster = null;
    this._pickMesh  = null;
  }
}
 
// ─── React component ──────────────────────────────────────────────────────────
const ASCIIImage = forwardRef(function ASCIIImage(
  {
    imageSrc,
    asciiFontSize   = 5,
    planeBaseHeight = 20,
    enableWaves     = true,
    bgThreshold     = 1.0,
    mouthUV         = DEFAULT_MOUTH_UV,
    onEnter,
  },
  ref
) {
  const containerRef = useRef(null);
  const instanceRef  = useRef(null);
 
  useImperativeHandle(ref, () => ({
    resetScroll: () => instanceRef.current?.resetScroll(),
  }));
 
  useEffect(() => {
    if (!imageSrc || !containerRef.current) return;
    let cancelled = false;
 
    (async () => {
      instanceRef.current?.dispose();
      instanceRef.current = null;
 
      const el   = containerRef.current;
      const rect = el.getBoundingClientRect();
      const w    = rect.width  || window.innerWidth;
      const h    = rect.height || window.innerHeight;
 
      const inst = new CanvAsciiImage(
        { imageSrc, planeBaseHeight, enableWaves, bgThreshold, mouthUV, onEnter },
        el, w, h
      );
 
      await inst.init();
      if (cancelled) { inst.dispose(); return; }
 
      instanceRef.current = inst;
      inst.load();
    })().catch(console.error);
 
    return () => {
      cancelled = true;
      instanceRef.current?.dispose();
      instanceRef.current = null;
    };
  }, [imageSrc, asciiFontSize, planeBaseHeight, enableWaves, bgThreshold, mouthUV, onEnter]);
 
  useEffect(() => {
    if (!containerRef.current) return;
    const ro = new ResizeObserver(([e]) => {
      const { width: w, height: h } = e.contentRect;
      if (w > 0 && h > 0) instanceRef.current?.setSize(w, h);
    });
    ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, []);
 
  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&display=swap');
        *, *::before, *::after { box-sizing: border-box; }
        .ascii-page { position:fixed; inset:0; background:#000; display:flex; align-items:center; justify-content:center; overflow:hidden; }
        .ascii-canvas-wrap { position:absolute; inset:0; contain:strict; overflow:hidden; }
        .ascii-canvas-wrap canvas { position:absolute; inset:0; width:100%; height:100%; image-rendering:pixelated; opacity:0; pointer-events:none; }
        .ascii-canvas-wrap pre { margin:0; padding:0; user-select:none; line-height:1em; position:absolute; left:0; top:0; background-image:radial-gradient(circle,#ff6188 0%,#fc9867 50%,#ffd866 100%); background-attachment:fixed; -webkit-text-fill-color:transparent; -webkit-background-clip:text; background-clip:text; z-index:9; mix-blend-mode:difference; white-space:pre; }
        .ascii-scroll-hint { position:absolute; bottom:32px; left:50%; transform:translateX(-50%); z-index:20; display:flex; flex-direction:column; align-items:center; gap:6px; font-family:'IBM Plex Mono',monospace; font-size:10px; color:#555; letter-spacing:.12em; text-transform:uppercase; pointer-events:none; animation:ascii-hint-in 0.6s ease 1.2s both; }
        .ascii-scroll-hint .arrow { width:14px; height:14px; border-right:1px solid #444; border-bottom:1px solid #444; transform:rotate(45deg); animation:ascii-hint-bob 1.4s ease-in-out infinite; }
        @keyframes ascii-hint-in  { from{opacity:0;transform:translateX(-50%) translateY(6px)} to{opacity:1;transform:translateX(-50%) translateY(0)} }
        @keyframes ascii-hint-bob { 0%,100%{transform:rotate(45deg) translateY(0)} 50%{transform:rotate(45deg) translateY(3px)} }
      `}</style>
 
      <div className="ascii-page">
        <div ref={containerRef} className="ascii-canvas-wrap" />
        <div className="ascii-scroll-hint">
          scroll to enter
          <div className="arrow" />
        </div>
      </div>
    </>
  );
});
 
export default ASCIIImage;