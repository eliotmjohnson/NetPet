import { clamp } from "./needs.js";
import { icon } from "./icons.js";
import { Room3D, THREE, roundedBox, SPOTS, BOWLS, FLOOR, pctToX, xToPct } from "./room3d.js";

/** Landmarks the brain walks to, as % across the room (left → right). */
export const PLACES = { bed: 13, window: 42, food: 66, water: 78, door: 93 };
const OUTSIDE = 110; // any target at or past this % means "out the door"

const UNIT = 0.11; // world units per % of speed
const BASE_SCALE = 1.3; // a grown-up pet's size in the room
const MUZZLE = new THREE.Color(0xfff0e4);
const MUZZLE_GRAY = new THREE.Color(0xbdb8b6);
const BALL_R = 0.16; // the ball's radius, and its height when resting on the floor
const HAND_Y = 0.9; // how high a picked-up ball floats over the floor
const FLICK = 4; // world units per second: a release faster than this throws, slower just drops
const GRAVITY = 18;
const SIM_DT = 1 / 120;
/** Where the ball may go: the floor, kept off the walls and the open edges. */
const BALL_BOUNDS = { minX: pctToX(4), maxX: pctToX(96), minZ: -2.6, maxZ: 3.4 };

/** One fixed step of a thrown ball: gravity, bounces off the floor and the room's edges, rolling friction. */
function stepBall(b, dt) {
  b.vy -= GRAVITY * dt;
  b.p.x += b.vx * dt;
  b.p.y += b.vy * dt;
  b.p.z += b.vz * dt;
  b.t += dt;
  if (b.p.y <= BALL_R) {
    b.p.y = BALL_R;
    b.vy = b.vy < -1.2 ? -b.vy * 0.5 : 0;
    if (b.vy === 0) {
      const k = Math.exp(-1.8 * dt);
      b.vx *= k;
      b.vz *= k;
    }
  }
  const { minX, maxX, minZ, maxZ } = BALL_BOUNDS;
  if (b.p.x < minX || b.p.x > maxX) {
    b.p.x = clamp(b.p.x, minX, maxX);
    b.vx *= -0.6;
  }
  if (b.p.z < minZ || b.p.z > maxZ) {
    b.p.z = clamp(b.p.z, minZ, maxZ);
    b.vz *= -0.6;
  }
  if ((b.p.y === BALL_R && b.vy === 0 && Math.hypot(b.vx, b.vz) < 0.15) || b.t > 8) {
    b.p.y = BALL_R;
    b.done = true;
  }
}
const reduceMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const lerpAngle = (a, b, t) => {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
};
const darken = (hex, k = 0.22) => {
  const c = new THREE.Color(hex);
  return c.lerp(new THREE.Color(0x9a6a58), k);
};
/** Stable pseudo-random 0–1 from a mess id, so a mess keeps its spot across reloads. */
const hash01 = (n) => {
  const s = Math.sin(n * 12.9898) * 43758.5453;
  return s - Math.floor(s);
};
export const messZ = (id) => 0.5 + hash01(id) * 2.6;

function webglAvailable() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

/** Owns everything drawn: the 3D room, the pet, the ball, messes, speech and particles. */
export class PetView {
  constructor(doc) {
    this.doc = doc;
    this.stage = doc.getElementById("stage");
    this.el = doc.getElementById("pet");
    this.bubble = doc.getElementById("bubble");
    this.particles = doc.getElementById("particles");
    this.ballEl = doc.getElementById("ball");
    this.messWrap = doc.getElementById("messes");
    this.pos = new THREE.Vector3(0, 0, 0.6);
    this.path = [];
    this.speed = 18;
    this.yaw = 0.7;
    this.faceTarget = null;
    this.pose = "idle";
    this.poseT = 0;
    this.t = 0;
    this.eyeState = null;
    this.blinkUntil = 0;
    this.wagFast = false;
    this.tone = "good";
    this.holding = false;
    this.ball = new THREE.Vector3(1.2, 0.16, 1.6);
    this.flight = null;
    this.sim = null; // a ball thrown with a flick, moved by stepBall
    this.grabbed = false; // the owner is holding the ball
    this.drag = [];
    this.messes = new Map();
    this.lookX = 0;
    this.lookY = 0;
    this.lift = 0;
    this.looks = { size: 1, ears: 1, eyes: 1, gray: 0 };

    this.room = null;
    if (webglAvailable()) {
      try {
        this.room = new Room3D(doc.getElementById("room3d"));
      } catch {
        this.room = null;
      }
    }
    if (!this.room) this.stage.classList.add("no-3d");
    if (this.room) {
      this.buildPet();
      this.buildBall();
      this.buildFoam();
    }
    this.scheduleBlink();
  }

  /* ---------- model ---------- */

  buildPet() {
    const root = new THREE.Group();
    root.scale.setScalar(BASE_SCALE * this.looks.size);
    this.root = root;
    // Pivot at the back hips so sitting tips the front up.
    const rig = new THREE.Group();
    rig.position.set(0, 0.22, -0.3);
    root.add(rig);
    this.rig = rig;
    const inner = new THREE.Group();
    inner.position.set(0, -0.22, 0.3);
    rig.add(inner);
    this.inner = inner;

    this.furMat = new THREE.MeshStandardMaterial({ color: 0xffc8a8, roughness: 0.85 });
    this.darkMat = new THREE.MeshStandardMaterial({ color: darken(0xffc8a8), roughness: 0.85 });
    const body = roundedBox(0.98, 0.86, 0.9, 0.24, 0xffc8a8);
    body.material = this.furMat;
    body.position.y = 0.65;
    inner.add(body);
    this.body = body;

    const spot = new THREE.Mesh(new THREE.CircleGeometry(0.17, 24), this.darkMat);
    spot.position.set(0.495, 0.82, -0.12);
    spot.rotation.y = Math.PI / 2;
    inner.add(spot);

    // Face on the front (+z).
    const face = new THREE.Group();
    face.position.set(0, 0, 0.455);
    inner.add(face);
    const ink = new THREE.MeshStandardMaterial({ color: 0x3b2f3a, roughness: 0.35 });
    const shine = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.eyes = new THREE.Group();
    this.eyes.position.set(0, 0.76, 0.01);
    face.add(this.eyes);
    for (const sx of [-1, 1]) {
      const eye = new THREE.Group();
      eye.position.x = sx * 0.2;
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.078, 18, 14), ink);
      ball.scale.set(1, 1.15, 0.45);
      const hi = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), shine);
      hi.position.set(0.025, 0.035, 0.035);
      eye.add(ball, hi);
      this.eyes.add(eye);
    }
    const cheekMat = new THREE.MeshStandardMaterial({ color: 0xff9fb7, roughness: 0.9, transparent: true, opacity: 0.85 });
    for (const sx of [-1, 1]) {
      const c = new THREE.Mesh(new THREE.CircleGeometry(0.075, 20), cheekMat);
      c.position.set(sx * 0.34, 0.6, 0.006);
      face.add(c);
    }
    const snout = roundedBox(0.36, 0.22, 0.12, 0.08, 0xfff0e4);
    snout.position.set(0, 0.57, 0.04);
    face.add(snout);
    this.snout = snout;
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 10), ink);
    nose.scale.set(1.3, 0.85, 0.8);
    nose.position.set(0, 0.64, 0.11);
    face.add(nose);
    const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.012, 6, 16, Math.PI), ink);
    mouth.rotation.z = Math.PI;
    mouth.position.set(0, 0.54, 0.105);
    face.add(mouth);
    this.mouth = mouth;

    // Ears hang from the top corners.
    this.ears = [];
    for (const sx of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(sx * 0.42, 1.02, 0.08);
      const ear = roundedBox(0.28, 0.44, 0.1, 0.1, 0xffffff);
      ear.material = this.darkMat;
      ear.position.set(sx * 0.08, -0.2, 0);
      pivot.add(ear);
      pivot.userData.side = sx;
      inner.add(pivot);
      this.ears.push(pivot);
    }

    // Tail on the back.
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.82, -0.44);
    const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.26, 4, 10), this.darkMat);
    tail.position.y = 0.17;
    tail.castShadow = true;
    tailPivot.add(tail);
    tailPivot.rotation.x = -0.7;
    inner.add(tailPivot);
    this.tail = tailPivot;

    // Legs hang from the hips: front pair at +z.
    this.legs = [];
    for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
      const pivot = new THREE.Group();
      pivot.position.set(sx * 0.28, 0.3, sz * 0.26);
      const leg = roundedBox(0.2, 0.3, 0.2, 0.08, 0xffffff);
      leg.material = this.furMat;
      leg.position.y = -0.15;
      pivot.add(leg);
      pivot.userData = { sx, front: sz > 0 };
      inner.add(pivot);
      this.legs.push(pivot);
    }

    root.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = false;
      }
    });
    this.room.scene.add(root);
    this.applyLooks();
  }

  buildBall() {
    const tex = document.createElement("canvas");
    tex.width = 64;
    tex.height = 32;
    const g = tex.getContext("2d");
    g.fillStyle = "#ffd23f";
    g.fillRect(0, 0, 64, 32);
    g.strokeStyle = "#fff8d0";
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(0, 10);
    g.bezierCurveTo(20, 26, 44, 26, 64, 10);
    g.stroke();
    const map = new THREE.CanvasTexture(tex);
    map.colorSpace = THREE.SRGBColorSpace;
    this.ballMesh = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 16), new THREE.MeshStandardMaterial({ map, roughness: 0.55 }));
    this.ballMesh.castShadow = true;
    this.room.scene.add(this.ballMesh);
  }

  buildFoam() {
    this.foam = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, transparent: true, opacity: 0.85 });
    for (let i = 0; i < 14; i++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.1 + Math.random() * 0.12, 10, 8), mat);
      const a = (i / 14) * Math.PI * 2;
      b.position.set(Math.cos(a) * 0.55, 0.15 + Math.random() * 0.9, Math.sin(a) * 0.5);
      b.userData.phase = Math.random() * 6;
      this.foam.add(b);
    }
    this.foam.visible = false;
    this.room.scene.add(this.foam);
  }

  /* ---------- position and movement (in % across the room, like the brain) ---------- */

  get x() {
    return xToPct(this.pos.x);
  }

  get ballX() {
    return xToPct(this.ball.x);
  }

  get ballZ() {
    return this.ball.z;
  }

  get z() {
    return this.pos.z;
  }

  /** True while the ball is in the air or rolling. */
  get ballMoving() {
    return !!(this.sim || this.flight);
  }

  /** Where the ball is going to end up, as { pct, z }: its resting spot while in the air. */
  ballRest() {
    const p = this.sim ? this.sim.rest : this.flight ? this.flight.to : this.ball;
    return { pct: xToPct(p.x), z: p.z };
  }

  spotFor(pct, z) {
    if (pct >= OUTSIDE) return { ...SPOTS.outside };
    if (z != null) return { x: pctToX(clamp(pct, 4, 96)), z: clamp(z, -2.9, 3.5) };
    for (const [name, p] of Object.entries(PLACES)) if (Math.abs(p - pct) < 0.01) return { ...SPOTS[name], name };
    return { x: pctToX(clamp(pct, 4, 96)), z: -1.8 + Math.random() * 5 };
  }

  /** Walk to a spot: % across the room and, optionally, depth (world z). */
  moveTo(pct, speed = 18, z) {
    const target = this.spotFor(pct, z);
    const outside = (p) => p.z < FLOOR.minZ;
    const door = SPOTS.door;
    this.path = [];
    if (outside(target) && !outside(this.pos)) this.path.push({ ...door }, target);
    else if (!outside(target) && outside(this.pos)) this.path.push({ ...door }, target);
    else this.path.push(target);
    this.speed = speed;
    this.faceTarget = target.look || null;
  }

  /** Stop walking and stop looking at anything in particular (a new behavior is starting). */
  stop() {
    this.path = [];
    this.faceTarget = null;
  }

  arrived() {
    return this.path.length === 0;
  }

  place(pct) {
    const s = this.spotFor(pct);
    this.pos.set(s.x, 0, s.z);
    this.path = [];
    this.faceTarget = s.look || null;
  }

  /** Whether the pet is standing at a named landmark (bed, window, food, water, door). */
  isAt(name) {
    const s = SPOTS[name];
    return this.path.length === 0 && Math.hypot(this.pos.x - s.x, this.pos.z - s.z) < 0.3;
  }

  faceToward(pct, z) {
    if (pct == null) {
      this.faceTarget = null;
      return;
    }
    this.faceTarget = { x: pctToX(pct), z: z ?? this.pos.z + 2 };
  }

  /* ---------- looks ---------- */

  setPose(p) {
    if (p === this.pose) return;
    this.pose = p;
    this.poseT = 0;
    this.el.dataset.pose = p;
  }

  setEyes(state) {
    this.eyeState = state;
  }

  setTone(tone) {
    this.tone = tone;
  }

  setWagFast(on) {
    this.wagFast = on;
  }

  setColor(hex) {
    if (hex === this.color) return;
    this.color = hex;
    document.documentElement.style.setProperty("--pet", hex);
    if (!this.room) return;
    this.furMat.color.set(hex);
    this.darkMat.color.copy(darken(hex));
  }

  /** Size and proportions for the pet's age (NP-GROW-02): see looks() in growth.js. */
  setLooks(looks) {
    // Growth is gradual; a thousandth is finer than anyone can see, and saves resizing every second.
    const r = (v) => Math.round(v * 1000) / 1000;
    looks = { size: r(looks.size), ears: r(looks.ears), eyes: r(looks.eyes), gray: r(looks.gray) };
    const l = this.looks;
    if (l.size === looks.size && l.ears === looks.ears && l.eyes === looks.eyes && l.gray === looks.gray) return;
    this.looks = { ...looks };
    this.applyLooks();
  }

  applyLooks() {
    const l = this.looks;
    if (!this.room) return; // the flat stand-in is sized in placeOverlays
    this.root.scale.setScalar(BASE_SCALE * l.size);
    for (const ear of this.ears) ear.scale.setScalar(l.ears);
    this.eyes.scale.setScalar(l.eyes);
    this.snout.material.color.copy(MUZZLE).lerp(MUZZLE_GRAY, l.gray);
  }

  setBowls(food, water) {
    this.room?.setBowls(food, water);
  }

  setRoom(opts) {
    this.room?.setRoom(opts);
  }

  say(text, ms = 2600) {
    this.bubble.textContent = text;
    this.bubble.classList.add("show");
    clearTimeout(this.bubbleTimer);
    this.bubbleTimer = setTimeout(() => this.bubble.classList.remove("show"), ms);
  }

  /** Floating icons (icons.js) over the pet. */
  burst(name, count = 1, spread = 24) {
    this.burstWorld(this.pos.x, 0.3 + this.looks.size + this.lift, this.pos.z, name, count, spread);
  }

  /** Floating icons over a landmark (% across the room), e.g. a bowl. */
  burstAt(pct, name, count = 1, spread = 16) {
    const bowl = pct === PLACES.food ? BOWLS.food : pct === PLACES.water ? BOWLS.water : null;
    const s = bowl || this.spotFor(pct, 1);
    this.burstWorld(s.x, 0.35, s.z, name, count, spread);
  }

  burstAtMess(mess) {
    this.burstWorld(pctToX(mess.x), 0.25, messZ(mess.id), "sparkle", 2, 16);
  }

  burstWorld(x, y, z, name, count, spread) {
    const p = this.screen(x, y, z);
    for (let i = 0; i < count; i++) {
      const el = document.createElement("span");
      el.className = "particle";
      el.innerHTML = icon(name);
      el.style.left = `${p.x + (Math.random() - 0.5) * spread}px`;
      el.style.top = `${p.y + (Math.random() - 0.5) * 10}px`;
      el.style.setProperty("--dx", `${(Math.random() - 0.5) * spread * 2}px`);
      el.style.animationDelay = `${i * 110}ms`;
      el.addEventListener("animationend", () => el.remove());
      this.particles.append(el);
    }
  }

  /** Eyes follow the pointer a little. Uses the pet's last on-screen spot, so it never forces a layout. */
  lookAt(clientX, clientY) {
    const r = this.stageRect;
    const p = this.petScreen;
    if (!r || !p) return;
    this.lookX = clamp((clientX - (r.left + p.x)) / 220, -1, 1);
    this.lookY = clamp((clientY - (r.top + p.y)) / 220, -1, 1);
  }

  scheduleBlink() {
    setTimeout(
      () => {
        if (!this.eyeState) this.blinkUntil = performance.now() + 140;
        this.scheduleBlink();
      },
      2200 + Math.random() * 4200,
    );
  }

  /* ---------- ball ---------- */

  setBall(pct, z = this.ball.z) {
    this.ball.set(pctToX(clamp(pct, 4, 96)), 0.16, clamp(z, -2.6, 3.4));
    this.flight = null;
    this.sim = null;
  }

  /** The owner picks the ball up. Not while the pet has it in its mouth. */
  grabBall() {
    if (this.holding) return false;
    this.flight = null;
    this.sim = null;
    this.grabbed = true;
    this.drag = [];
    this.ballEl.classList.remove("flying");
    this.ballEl.classList.add("grabbed");
    return true;
  }

  /** Move the held ball under the pointer, a little above the floor. `ms` is the event's time (performance.now clock). */
  dragBall(clientX, clientY, ms = performance.now()) {
    if (!this.grabbed) return;
    const p = this.handAt(clientX, clientY);
    this.ball.set(clamp(p.x, BALL_BOUNDS.minX, BALL_BOUNDS.maxX), HAND_Y, clamp(p.z, BALL_BOUNDS.minZ, BALL_BOUNDS.maxZ));
    const t = ms / 1000;
    // The flick is measured from the pointer itself, not the ball kept inside the room,
    // so flicking toward a nearby wall still throws (it bounces off the wall).
    this.drag.push({ t, x: p.x, z: p.z });
    while (this.drag.length > 4 && t - this.drag[0].t > 0.3) this.drag.shift();
  }

  /**
   * Let go of the ball. A quick flick throws it in the direction and at the speed of the flick;
   * a slow release, a release after holding still, or canThrow false just drops it where it is.
   * `ms` is when it was let go (the event's time). Returns { thrown, pct, z } with where it will stop.
   */
  releaseBall(canThrow = true, ms = performance.now()) {
    if (!this.grabbed) return null;
    this.grabbed = false;
    this.ballEl.classList.remove("grabbed");
    // Held still for a moment before letting go: a drop, not a throw. Otherwise the speed is that of the
    // moves just before the release. "A moment" is 0.1 s, or up to 0.3 s if the device's move updates
    // come more slowly (a busy phone: two of its slowest recent updates), so a slow frame doesn't turn
    // a flick into a drop. All on the events' own clock.
    const d = this.drag;
    const last = d[d.length - 1];
    const gaps = d.slice(-4).map((m, i, a) => (i ? m.t - a[i - 1].t : 0)).slice(1);
    const moment = clamp(2 * Math.max(0, ...gaps), 0.1, 0.3);
    const moving = canThrow && last && ms / 1000 - last.t <= moment;
    const recent = moving ? d.filter((m) => last.t - m.t <= moment) : [];
    let vx = 0;
    let vz = 0;
    if (recent.length >= 2) {
      const a = recent[0];
      const dt = Math.max(0.016, last.t - a.t);
      vx = (last.x - a.x) / dt;
      vz = (last.z - a.z) / dt;
    }
    this.drag = [];
    let speed = Math.hypot(vx, vz);
    const thrown = speed > FLICK;
    if (!thrown) vx = vz = speed = 0;
    else if (speed > 16) {
      vx *= 16 / speed;
      vz *= 16 / speed;
      speed = 16;
    }
    const start = () => ({ p: this.ball.clone(), vx, vz, vy: thrown ? Math.min(7, 1.5 + speed * 0.35) : 0, t: 0, done: false });
    const probe = start();
    while (!probe.done) stepBall(probe, SIM_DT);
    const rest = probe.p;
    if (reduceMotion()) {
      // Straight and quick, no bounces (NP-A11Y-05).
      this.flight = { from: this.ball.clone(), to: rest, t: 0, dur: thrown ? 0.35 : 0.2 };
    } else {
      this.sim = { ...start(), rest, acc: 0 };
    }
    this.ballEl.classList.add("flying");
    return { thrown, pct: xToPct(rest.x), z: rest.z };
  }

  /** The point at the held ball's height under a screen position. */
  handAt(clientX, clientY) {
    if (this.room) return this.room.planeAt(clientX, clientY, HAND_Y) || this.ball;
    const r = this.stage.getBoundingClientRect();
    const x = pctToX(((clientX - r.left) / r.width) * 100);
    const z = ((clientY - r.top + HAND_Y * 40) / r.height - 0.55) / 0.06;
    return { x, z };
  }

  /** Throw from a spot (% across, depth) to a spot on the far side. */
  throwBall(fromPct, toPct, fromZ = 2.6, toZ = -1.6 + Math.random() * 4.4) {
    this.hold(false);
    const from = new THREE.Vector3(pctToX(fromPct), 1.2, clamp(fromZ, -2.6, 3.6));
    const to = new THREE.Vector3(pctToX(toPct), 0.16, clamp(toZ, -2.6, 3.4));
    this.flight = { from, to, t: 0, dur: reduceMotion() ? 0.35 : 0.9 };
    this.ball.copy(from);
    this.ballEl.classList.add("flying");
  }

  hold(on) {
    if (this.holding === on) return;
    if (on && this.grabbed) return; // the owner has it
    this.holding = on;
    if (on && (this.flight || this.sim)) {
      this.flight = null;
      this.sim = null;
      this.ballEl.classList.remove("flying");
    }
    this.ballEl.classList.toggle("held", on);
    if (!on) {
      const fx = Math.sin(this.yaw);
      const fz = Math.cos(this.yaw);
      this.ball.set(
        clamp(this.pos.x + fx * 0.75, FLOOR.minX + 0.4, FLOOR.maxX - 0.4),
        0.16,
        clamp(this.pos.z + fz * 0.75, -2.6, 3.4),
      );
    }
  }

  /* ---------- messes ---------- */

  setMesses(list, onClean) {
    const ids = new Set(list.map((m) => m.id));
    for (const [id, m] of this.messes) {
      if (ids.has(id)) continue;
      m.btn.remove();
      if (m.mesh) {
        this.room.scene.remove(m.mesh);
        m.mesh.traverse((o) => o.geometry?.dispose());
        m.mesh.children[0].material.dispose();
      }
      this.messes.delete(id);
    }
    for (const mess of list) {
      if (this.messes.has(mess.id)) continue;
      const btn = document.createElement("button");
      btn.className = "mess";
      btn.setAttribute("aria-label", "Clean up this mess");
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        onClean(mess.id);
      });
      this.messWrap.append(btn);
      let mesh = null;
      if (this.room) {
        mesh = new THREE.Group();
        const mat = new THREE.MeshStandardMaterial({ color: 0x8a5a3c, roughness: 0.6 });
        [[0.2, 0.07, 0.06], [0.14, 0.06, 0.17], [0.08, 0.05, 0.26]].forEach(([r, tube, y]) => {
          const t = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 8, 20), mat);
          t.rotation.x = Math.PI / 2;
          t.position.y = y;
          t.castShadow = true;
          mesh.add(t);
        });
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.12, 10), mat);
        tip.position.y = 0.33;
        mesh.add(tip);
        mesh.position.set(pctToX(mess.x), 0, messZ(mess.id));
        mesh.scale.setScalar(0.01);
        this.room.scene.add(mesh);
      }
      this.messes.set(mess.id, { mess, btn, mesh, born: this.t });
    }
  }

  /* ---------- picking and projection ---------- */

  /** Floor spot under the pointer as { pct, z }, or null. */
  floorAt(clientX, clientY) {
    if (!this.room) {
      const r = this.stage.getBoundingClientRect();
      if (clientX < r.left || clientX > r.right || clientY < r.top || clientY > r.bottom) return null;
      return { pct: clamp(((clientX - r.left) / r.width) * 100, 6, 92), z: 1 };
    }
    const hit = this.room.floorAt(clientX, clientY);
    if (!hit) return null;
    return { pct: clamp(xToPct(hit.x), 6, 92), z: clamp(hit.z, -2.6, 3.5) };
  }

  screen(x, y, z) {
    if (this.room) return this.room.toScreen(x, y, z);
    const r = this.stageRect || this.stage.getBoundingClientRect();
    return { x: (xToPct(x) / 100) * r.width, y: r.height * (0.55 + z * 0.06) - y * 40 };
  }

  pxPerUnit() {
    if (!this.room) return 40;
    const cam = this.room.camera;
    return this.room.w / (cam.right - cam.left);
  }

  /* ---------- per frame ---------- */

  update(dt) {
    // Read layout once, before this frame writes any styles.
    this.stageRect = this.stage.getBoundingClientRect();
    this.t += dt;
    this.poseT += dt;
    const calm = reduceMotion();

    // Walk along the path.
    const moving = this.path.length > 0;
    if (moving) {
      const next = this.path[0];
      const dx = next.x - this.pos.x;
      const dz = next.z - this.pos.z;
      const dist = Math.hypot(dx, dz);
      const step = this.speed * UNIT * dt;
      if (dist <= step) {
        this.pos.x = next.x;
        this.pos.z = next.z;
        this.path.shift();
      } else {
        this.pos.x += (dx / dist) * step;
        this.pos.z += (dz / dist) * step;
      }
      if (dist > 0.01) this.yaw = lerpAngle(this.yaw, Math.atan2(dx, dz), Math.min(1, dt * 12));
    } else {
      // Face what it's looking at, or turn toward you (the camera).
      let want = 0.72;
      if (this.faceTarget) want = Math.atan2(this.faceTarget.x - this.pos.x, this.faceTarget.z - this.pos.z);
      if (this.pose === "sulk") want = 0.72 + Math.PI;
      this.yaw = lerpAngle(this.yaw, want, Math.min(1, dt * 5));
    }
    this.el.classList.toggle("moving", moving);
    this.el.classList.toggle("running", moving && this.speed > 30);

    this.updateBall(dt, calm);
    if (this.room) {
      this.animate(dt, moving, calm);
      this.updateMesses(dt);
      this.foam.visible = this.pose === "bath";
      if (this.foam.visible) {
        this.foam.position.set(this.pos.x, 0, this.pos.z);
        this.foam.children.forEach((b) => {
          b.position.y = 0.15 + ((this.t * 0.4 + b.userData.phase) % 1.2);
        });
      }
      this.room.resize(this.stageRect);
      this.room.render();
    }
    this.placeOverlays();
  }

  animate(dt, moving, calm) {
    const { root, rig, inner, legs, ears, tail, eyes, pose } = this;
    const t = this.t;
    const pt = this.poseT;
    let pitch = 0;
    let roll = 0;
    let spinYaw = 0;
    let lift = 0;
    let squash = 1;
    let stretch = 1;
    const leg = [0, 0, 0, 0]; // x rotation per leg: FL, FR, BL, BR
    let legScale = 1;
    let earDroop = this.tone === "bad" ? 0.45 : this.tone === "great" ? -0.15 : 0;
    let tailUp = -0.7;

    if (!calm) squash = 1 + Math.sin(t * 2.4) * 0.02;

    switch (pose) {
      case "sit":
        pitch = -0.42;
        leg[2] = leg[3] = -1.1;
        leg[0] = leg[1] = 0.42;
        lift = -0.04;
        break;
      case "beg":
        pitch = -0.95;
        leg[2] = leg[3] = -0.9;
        leg[0] = leg[1] = -1.2 + Math.sin(t * 9) * 0.25;
        lift = calm ? 0 : Math.abs(Math.sin(t * 4)) * 0.04;
        break;
      case "eat":
        pitch = 0.36 + (calm ? 0 : Math.sin(t * 10) * 0.05);
        lift = -0.04;
        break;
      case "sniff":
        pitch = 0.26 + (calm ? 0 : Math.sin(t * 14) * 0.05);
        spinYaw = calm ? 0 : Math.sin(t * 1.6) * 0.35;
        break;
      case "sleep":
        lift = -0.19;
        legScale = 0.2;
        squash = 0.88 + (calm ? 0 : Math.sin(t * 1.3) * 0.025);
        earDroop = 0.5;
        tailUp = 0.6;
        break;
      case "jump":
        lift = Math.abs(Math.sin(pt * 7)) * (calm ? 0.12 : 0.45);
        leg[0] = leg[1] = -0.5;
        leg[2] = leg[3] = 0.5;
        break;
      case "spin":
        spinYaw = pt * 9;
        break;
      case "chase":
        spinYaw = pt * 7;
        lift = calm ? 0 : Math.abs(Math.sin(pt * 14)) * 0.08;
        break;
      case "roll":
        roll = pt * 5;
        lift = 0.2;
        break;
      case "dead":
        roll = Math.min(1, pt * 3) * Math.PI * 0.95;
        lift = Math.min(1, pt * 3) * 0.64;
        leg[0] = leg[1] = leg[2] = leg[3] = Math.sin(t * 3) * 0.08;
        break;
      case "wiggle":
        roll = calm ? 0 : Math.sin(t * 18) * 0.16;
        break;
      case "shake":
        if (calm) break;
        spinYaw = Math.sin(t * 38) * 0.25;
        roll = Math.sin(t * 38) * 0.1;
        earDroop = Math.sin(t * 38) * 0.6;
        break;
      case "stretch":
        pitch = 0.3;
        leg[0] = leg[1] = -0.75;
        stretch = 1.1;
        break;
      case "bark":
        pitch = -0.15;
        lift = pt < 0.6 ? Math.abs(Math.sin(pt * 10)) * 0.08 : 0;
        break;
      case "paw":
        pitch = -0.42;
        leg[2] = leg[3] = -1.1;
        leg[0] = 0.42;
        leg[1] = -1.5;
        break;
      case "highfive":
        pitch = -0.7;
        leg[2] = leg[3] = -1;
        leg[0] = 0.2;
        leg[1] = -2.6;
        break;
      case "sulk":
        pitch = 0.16;
        lift = -0.08;
        earDroop = 0.6;
        tailUp = 0.5;
        break;
      case "bath":
        roll = calm ? 0 : Math.sin(t * 30) * 0.04;
        earDroop = 0.5;
        tailUp = 0.4;
        break;
      default:
        break;
    }

    // Walking legs and bob.
    if (moving) {
      const run = this.speed > 30;
      const f = run ? 16 : 10;
      const a = run ? 0.75 : 0.5;
      const s = Math.sin(t * f) * a;
      leg[0] = s;
      leg[3] = s;
      leg[1] = -s;
      leg[2] = -s;
      lift = calm ? 0 : Math.abs(Math.sin(t * f)) * (run ? 0.1 : 0.05);
      pitch = run ? 0.08 : 0;
      roll = 0;
      spinYaw = 0;
      legScale = 1;
      squash = 1;
    }

    // Up onto the bed when sleeping there.
    const onBed =
      !moving && (pose === "sleep" || pose === "stretch") && Math.hypot(this.pos.x - SPOTS.bed.x, this.pos.z - SPOTS.bed.z) < 0.9;
    this.lift += ((onBed ? 0.43 : 0) - this.lift) * Math.min(1, dt * 8);

    root.position.set(this.pos.x, this.lift, this.pos.z);
    // Once through the door, the pet is out of the room (and the cut-away would show it).
    root.visible = this.pos.z > FLOOR.minZ - 0.45;
    root.rotation.y = this.yaw + spinYaw;
    rig.rotation.set(pitch, 0, roll);
    rig.position.y = 0.22 + lift;
    inner.scale.set(1, squash, stretch);
    legs.forEach((l, i) => {
      l.rotation.x = leg[i];
      l.scale.y = legScale;
    });
    ears.forEach((e) => {
      const sx = e.userData.side;
      const flop = calm ? 0 : Math.sin(t * (moving ? 10 : 2) + sx) * (moving ? 0.18 : 0.04);
      e.rotation.z = sx * (0.35 + earDroop * 0.6) + flop;
      e.rotation.x = earDroop * 0.3;
    });
    const wagSpeed = this.wagFast ? 26 : this.tone === "bad" ? 3 : 9;
    tail.rotation.set(tailUp, 0, calm ? 0 : Math.sin(t * wagSpeed) * (this.wagFast ? 0.7 : 0.35));

    // Eyes: state, blink, and following the pointer.
    const blink = performance.now() < this.blinkUntil;
    const e = blink ? "closed" : this.eyeState;
    const [sx, sy, oy] =
      e === "closed" ? [1.1, 0.12, -0.01] : e === "half" ? [1, 0.5, -0.02] : e === "happy" ? [1.1, 0.32, 0.02] : e === "wide" ? [1.25, 1.25, 0.01] : [1, 1, 0];
    eyes.children.forEach((eye) => {
      eye.scale.x += (sx - eye.scale.x) * Math.min(1, dt * 20);
      eye.scale.y += (sy - eye.scale.y) * Math.min(1, dt * 20);
    });
    const follow = e === "closed" ? 0 : 1;
    eyes.position.set(this.lookX * 0.045 * follow, 0.76 + oy - this.lookY * 0.03 * follow, 0.01);
    this.mouth.scale.y = pose === "bark" && pt < 0.6 ? 2.2 : e === "happy" ? 1.5 : 1;
  }

  updateBall(dt, calm) {
    const b = this.ball;
    if (this.holding) {
      const fx = Math.sin(this.yaw);
      const fz = Math.cos(this.yaw);
      b.set(this.pos.x + fx * 0.55, 0.52 + this.lift, this.pos.z + fz * 0.55);
    } else if (this.grabbed) {
      // Bob gently in the owner's hand; dragBall sets where.
      b.y = HAND_Y + (calm ? 0 : Math.sin(this.t * 5) * 0.04);
    } else if (this.sim) {
      const sim = this.sim;
      sim.acc += dt;
      while (sim.acc >= SIM_DT && !sim.done) {
        stepBall(sim, SIM_DT);
        sim.acc -= SIM_DT;
      }
      b.copy(sim.p);
      if (this.ballMesh) {
        this.ballMesh.rotation.x += sim.vz * dt * 4;
        this.ballMesh.rotation.z -= sim.vx * dt * 4;
      }
      if (sim.done) {
        b.copy(sim.rest);
        this.sim = null;
        this.ballEl.classList.remove("flying");
      }
    } else if (this.flight) {
      const f = this.flight;
      f.t += dt;
      const u = Math.min(1, f.t / f.dur);
      const ease = 1 - (1 - u) ** 2;
      b.x = f.from.x + (f.to.x - f.from.x) * ease;
      b.z = f.from.z + (f.to.z - f.from.z) * ease;
      // A high arc, then two small bounces.
      const hop = calm ? 0 : u < 0.6 ? Math.sin((u / 0.6) * Math.PI) * 2.2 : u < 0.85 ? Math.sin(((u - 0.6) / 0.25) * Math.PI) * 0.5 : Math.sin(((u - 0.85) / 0.15) * Math.PI) * 0.15;
      const base = f.from.y + (0.16 - f.from.y) * Math.min(1, u / 0.6);
      b.y = base + hop;
      if (u >= 1) {
        this.flight = null;
        b.y = 0.16;
        this.ballEl.classList.remove("flying");
      }
    }
    if (!this.ballMesh) return;
    this.ballMesh.position.copy(b);
    if (this.flight) this.ballMesh.rotation.x += dt * 14;
  }

  updateMesses(dt) {
    for (const m of this.messes.values()) {
      if (!m.mesh) continue;
      const age = this.t - m.born;
      const s = age > 0.4 ? 1 : 0.2 + (age / 0.4) * 0.95;
      m.mesh.scale.setScalar(Math.min(1, s));
    }
  }

  /** Keep the invisible, clickable overlays (pet, ball, messes) over their 3D objects. */
  placeOverlays() {
    const ppu = this.pxPerUnit();
    const p = this.screen(this.pos.x, 0.7 * this.looks.size + this.lift, this.pos.z);
    this.petScreen = { x: p.x, y: p.y };
    const size = Math.max(56, ppu * 1.25 * this.looks.size);
    const s = this.el.style;
    s.left = `${p.x}px`;
    s.top = `${p.y}px`;
    s.width = s.height = `${size}px`;
    const w = this.room ? this.room.w : this.stage.clientWidth;
    const frac = p.x / w;
    this.bubble.classList.toggle("edge-left", frac < 0.2);
    this.bubble.classList.toggle("edge-right", frac > 0.8);
    this.el.classList.toggle("outside", this.pos.z < FLOOR.minZ);

    const bp = this.screen(this.ball.x, this.ball.y, this.ball.z);
    this.ballEl.style.left = `${bp.x}px`;
    this.ballEl.style.top = `${bp.y}px`;

    for (const m of this.messes.values()) {
      const mp = this.screen(pctToX(m.mess.x), 0.15, messZ(m.mess.id));
      m.btn.style.left = `${mp.x}px`;
      m.btn.style.top = `${mp.y}px`;
    }
  }
}
