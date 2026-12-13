import * as THREE from "../vendor/three.module.min.js";

/**
 * The 3D room: an isometric, cut-away diorama in the style of a life-sim game.
 * World units: the floor spans x -5…5 (left→right) and z -4…4 (back→front); y is up.
 * The back wall is at z = -4 and the left wall at x = -5; the camera looks from the front-right.
 */

export const FLOOR = { minX: -5, maxX: 5, minZ: -4, maxZ: 4 };
const WALL_H = 3;
const WALL_T = 0.22;
const SLAB = 0.35;

/** Fixed spots in the room, matching the brain's landmark percentages. */
export const SPOTS = {
  bed: { x: -3.6, z: -2.75, look: { x: 0, z: 2 } },
  window: { x: -0.6, z: -2.9, look: { x: -0.6, z: -4 } },
  food: { x: 1.55, z: -2.55, look: { x: 1.55, z: -4 } },
  water: { x: 2.75, z: -2.55, look: { x: 2.75, z: -4 } },
  door: { x: 4.2, z: -3.0, look: { x: 4.2, z: -4 } },
  outside: { x: 4.2, z: -5.6 },
};
export const BOWLS = { food: { x: 1.55, z: -3.35 }, water: { x: 2.75, z: -3.35 } };

export const pctToX = (p) => FLOOR.minX + (p / 100) * (FLOOR.maxX - FLOOR.minX);
export const xToPct = (x) => ((x - FLOOR.minX) / (FLOOR.maxX - FLOOR.minX)) * 100;

const SKY = {
  dawn: { top: "#ffb7a1", bottom: "#ffe2b8", sun: "#fff2c2", stars: false },
  day: { top: "#8fd0ff", bottom: "#d4efff", sun: "#fff3a6", stars: false },
  dusk: { top: "#8f7ad6", bottom: "#ffae8a", sun: "#ffd08a", stars: false },
  night: { top: "#141a45", bottom: "#33407a", sun: "#f4f1da", stars: true },
};

function canvasTexture(w, h, draw) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function roundedBox(w, h, d, r, color, opts = {}) {
  const shape = new THREE.Shape();
  const x = -w / 2 + r;
  const y = -h / 2 + r;
  const iw = w - 2 * r;
  const ih = h - 2 * r;
  shape.moveTo(x, y - r + r);
  shape.absarc(x + iw, y, r, -Math.PI / 2, 0);
  shape.absarc(x + iw, y + ih, r, 0, Math.PI / 2);
  shape.absarc(x, y + ih, r, Math.PI / 2, Math.PI);
  shape.absarc(x, y, r, Math.PI, Math.PI * 1.5);
  const bevel = Math.min(r, d / 2) * 0.9;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.001, d - 2 * bevel),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.9,
    bevelSegments: 4,
    curveSegments: 8,
  });
  geo.translate(0, 0, -(d - 2 * bevel) / 2);
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...opts });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
export { roundedBox };

export class Room3D {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
    this.camera.position.set(13, 12.5, 15);
    this.camera.lookAt(0, 0.8, 0);
    this.raycaster = new THREE.Raycaster();
    this.floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

    this.buildLights();
    this.buildRoom();
    this.setRoom({ sky: "day", lightsOff: false });
    this.resize();
  }

  buildLights() {
    const s = this.scene;
    this.hemi = new THREE.HemisphereLight(0xfff4ea, 0xb98f7a, 1.15);
    s.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff0dc, 1.9);
    this.sun.position.set(6, 12, 7);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    const sc = this.sun.shadow.camera;
    sc.left = -9;
    sc.right = 9;
    sc.top = 9;
    sc.bottom = -9;
    sc.near = 1;
    sc.far = 40;
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.radius = 4;
    s.add(this.sun);
    // Light coming in through the window.
    this.windowLight = new THREE.PointLight(0xcfe8ff, 6, 9, 1.6);
    this.windowLight.position.set(-0.6, 2.1, -3.3);
    s.add(this.windowLight);
    // A warm lamp by the bed, on at dusk and night.
    this.lamp = new THREE.PointLight(0xffc27a, 0, 7, 1.4);
    this.lamp.position.set(-4.2, 2.0, -1.3);
    this.lamp.castShadow = false;
    s.add(this.lamp);
  }

  buildRoom() {
    const s = this.scene;
    const room = new THREE.Group();
    s.add(room);
    this.room = room;
    const W = FLOOR.maxX - FLOOR.minX;
    const D = FLOOR.maxZ - FLOOR.minZ;

    // Floor: wooden planks on a slab, like a cut-away diorama.
    const planks = canvasTexture(512, 512, (g, w, h) => {
      const rows = 8;
      for (let r = 0; r < rows; r++) {
        const shade = ["#e9c29f", "#e3b994", "#edc8a6", "#e5bd99"][r % 4];
        g.fillStyle = shade;
        g.fillRect(0, (r * h) / rows, w, h / rows);
        g.fillStyle = "rgba(150,95,60,.35)";
        g.fillRect(0, ((r + 1) * h) / rows - 2, w, 2);
        const off = (r % 2) * (w / 3);
        for (let k = 0; k < 3; k++) g.fillRect((off + (k * w) / 1.5) % w, (r * h) / rows, 2, h / rows);
        g.fillStyle = "rgba(255,255,255,.06)";
        for (let k = 0; k < 6; k++) g.fillRect(Math.random() * w, (r * h) / rows + 6 + Math.random() * 30, 60 + Math.random() * 80, 1.5);
      }
    });
    planks.wrapS = planks.wrapT = THREE.RepeatWrapping;
    planks.repeat.set(2, 1.6);
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(W, SLAB, D),
      [
        new THREE.MeshStandardMaterial({ color: 0xc99272, roughness: 0.9 }),
        new THREE.MeshStandardMaterial({ color: 0xc99272, roughness: 0.9 }),
        new THREE.MeshStandardMaterial({ map: planks, roughness: 0.7 }),
        new THREE.MeshStandardMaterial({ color: 0xb27c5f }),
        new THREE.MeshStandardMaterial({ color: 0xd9a585, roughness: 0.9 }),
        new THREE.MeshStandardMaterial({ color: 0xb27c5f }),
      ],
    );
    floor.position.y = -SLAB / 2;
    floor.receiveShadow = true;
    floor.name = "floor";
    room.add(floor);

    // Wallpaper with soft stripes and a wainscot rail.
    const paper = (len) =>
      canvasTexture(1024, 320, (g, w, h) => {
        g.fillStyle = "#fbe0d4";
        g.fillRect(0, 0, w, h);
        const stripes = Math.round(len * 3);
        for (let i = 0; i < stripes; i++) {
          g.fillStyle = i % 2 ? "rgba(255,255,255,.45)" : "rgba(255,190,190,.18)";
          g.fillRect((i * w) / stripes, 0, w / stripes / 2, h * 0.68);
        }
        g.fillStyle = "#f7cfc0";
        g.fillRect(0, h * 0.68, w, h * 0.32);
        g.fillStyle = "#fff6f0";
        g.fillRect(0, h * 0.66, w, h * 0.04);
        g.fillStyle = "#e9b9a6";
        g.fillRect(0, h * 0.95, w, h * 0.05);
      });
    const wallMat = (len) => new THREE.MeshStandardMaterial({ map: paper(len), roughness: 0.95 });
    const capMat = new THREE.MeshStandardMaterial({ color: 0xf3c4b4, roughness: 0.8 });
    const outerMat = new THREE.MeshStandardMaterial({ color: 0xe8b3a1, roughness: 0.9 });

    // Back wall (z = -4) with openings for the window and the door, built from panels.
    const back = new THREE.Group();
    const bz = FLOOR.minZ - WALL_T / 2;
    const win = { x0: -1.55, x1: 0.35, y0: 1.05, y1: 2.45 };
    const door = { x0: 3.55, x1: 4.85, y1: 2.35 };
    const panel = (x0, x1, y0, y1) => {
      const w = x1 - x0;
      const h = y1 - y0;
      if (w <= 0 || h <= 0) return;
      const tex = paper(w);
      tex.repeat.set(w / 10, h / WALL_H);
      tex.offset.set((x0 - FLOOR.minX) / 10, y0 / WALL_H);
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, WALL_T), [
        outerMat, outerMat, capMat, capMat,
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }),
        outerMat,
      ]);
      m.position.set((x0 + x1) / 2, (y0 + y1) / 2, bz);
      m.receiveShadow = true;
      m.castShadow = true;
      back.add(m);
    };
    const bx0 = FLOOR.minX - WALL_T;
    panel(bx0, win.x0, 0, WALL_H);
    panel(win.x0, win.x1, 0, win.y0);
    panel(win.x0, win.x1, win.y1, WALL_H);
    panel(win.x1, door.x0, 0, WALL_H);
    panel(door.x0, door.x1, door.y1, WALL_H);
    panel(door.x1, FLOOR.maxX, 0, WALL_H);
    room.add(back);

    // Left wall (x = -5).
    const left = new THREE.Mesh(new THREE.BoxGeometry(WALL_T, WALL_H, D), [
      wallMat(D), outerMat, capMat, capMat, outerMat, outerMat,
    ]);
    left.position.set(FLOOR.minX - WALL_T / 2, WALL_H / 2, 0);
    left.receiveShadow = true;
    room.add(left);

    // Window: frame, sill, sky pane with sun or moon, curtains.
    const sky = new THREE.Group();
    sky.position.set((win.x0 + win.x1) / 2, (win.y0 + win.y1) / 2, FLOOR.minZ - WALL_T - 0.05);
    this.skyTex = canvasTexture(256, 192, () => {});
    const pane = new THREE.Mesh(
      new THREE.PlaneGeometry(win.x1 - win.x0 + 0.4, win.y1 - win.y0 + 0.4),
      new THREE.MeshBasicMaterial({ map: this.skyTex, toneMapped: false }),
    );
    sky.add(pane);
    room.add(sky);
    const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });
    const frameBar = (w, h, x, y) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.12), white);
      m.position.set(x, y, FLOOR.minZ + 0.02);
      m.castShadow = true;
      room.add(m);
    };
    const wcx = (win.x0 + win.x1) / 2;
    const wcy = (win.y0 + win.y1) / 2;
    frameBar(win.x1 - win.x0 + 0.16, 0.1, wcx, win.y1 + 0.03);
    frameBar(win.x1 - win.x0 + 0.16, 0.1, wcx, win.y0 - 0.03);
    frameBar(0.1, win.y1 - win.y0, win.x0 - 0.03, wcy);
    frameBar(0.1, win.y1 - win.y0, win.x1 + 0.03, wcy);
    frameBar(0.06, win.y1 - win.y0, wcx, wcy);
    frameBar(win.x1 - win.x0, 0.06, wcx, wcy);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(win.x1 - win.x0 + 0.5, 0.08, 0.32), white);
    sill.position.set(wcx, win.y0 - 0.1, FLOOR.minZ + 0.14);
    sill.castShadow = true;
    room.add(sill);
    const curtainMat = new THREE.MeshStandardMaterial({ color: 0xffb3c6, roughness: 0.9 });
    for (const side of [-1, 1]) {
      const c = roundedBox(0.34, 1.75, 0.1, 0.05, 0xffb3c6);
      c.material = curtainMat;
      c.position.set(wcx + side * ((win.x1 - win.x0) / 2 + 0.2), wcy + 0.05, FLOOR.minZ + 0.1);
      room.add(c);
    }
    // A small plant on the sill.
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.09, 0.18, 16), new THREE.MeshStandardMaterial({ color: 0xe48b6a }));
    pot.position.set(wcx + 0.62, win.y0 + 0.03, FLOOR.minZ + 0.15);
    pot.castShadow = true;
    room.add(pot);
    const leaves = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), new THREE.MeshStandardMaterial({ color: 0x7cc68d, roughness: 0.8 }));
    leaves.scale.set(1, 0.8, 1);
    leaves.position.set(wcx + 0.62, win.y0 + 0.24, FLOOR.minZ + 0.15);
    leaves.castShadow = true;
    room.add(leaves);

    // Door with a frame and a knob.
    const doorMesh = roundedBox(door.x1 - door.x0 - 0.12, door.y1 - 0.06, 0.1, 0.05, 0xd9966a);
    doorMesh.position.set((door.x0 + door.x1) / 2, (door.y1 - 0.06) / 2, FLOOR.minZ - 0.05);
    room.add(doorMesh);
    this.door = doorMesh;
    const doorFrameMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });
    for (const [w, h, x, y] of [
      [0.1, door.y1, door.x0, door.y1 / 2],
      [0.1, door.y1, door.x1, door.y1 / 2],
      [door.x1 - door.x0 + 0.1, 0.1, (door.x0 + door.x1) / 2, door.y1],
    ]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.14), doorFrameMat);
      m.position.set(x, y, FLOOR.minZ + 0.02);
      room.add(m);
    }
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), new THREE.MeshStandardMaterial({ color: 0xffd166, metalness: 0.4, roughness: 0.3 }));
    knob.position.set(door.x0 + 0.22, 1.1, FLOOR.minZ + 0.03);
    room.add(knob);

    // Picture frame with a bone, on the left wall.
    const frame = roundedBox(0.08, 0.8, 1.0, 0.04, 0xc59cf0);
    frame.position.set(FLOOR.minX + 0.05, 1.95, 0.6);
    room.add(frame);
    const art = new THREE.Mesh(
      new THREE.PlaneGeometry(0.8, 0.6),
      new THREE.MeshStandardMaterial({
        map: canvasTexture(160, 120, (g, w, h) => {
          g.fillStyle = "#fff8ef";
          g.fillRect(0, 0, w, h);
          // A bone: a bar with two round knobs at each end.
          g.fillStyle = "#f3dcc0";
          g.strokeStyle = "#c9a27e";
          g.lineWidth = 3;
          g.beginPath();
          g.roundRect(46, 52, 68, 16, 6);
          for (const [x, y] of [[44, 50], [44, 70], [116, 50], [116, 70]]) {
            g.moveTo(x + 13, y);
            g.arc(x, y, 13, 0, Math.PI * 2);
          }
          g.fill();
          g.stroke();
          g.beginPath();
          g.roundRect(44, 53, 72, 14, 6);
          g.fill();
        }),
      }),
    );
    art.rotation.y = Math.PI / 2;
    art.position.set(FLOOR.minX + 0.16, 1.95, 0.6);
    room.add(art);

    // Rug.
    const rugTex = canvasTexture(256, 256, (g, w) => {
      const rings = ["#ffc3d3", "#ffe6ee", "#ffd5e0", "#ffe6ee", "#ffd5e0"];
      rings.forEach((c, i) => {
        g.fillStyle = c;
        g.beginPath();
        g.arc(w / 2, w / 2, w / 2 - i * 14, 0, Math.PI * 2);
        g.fill();
      });
    });
    const rug = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshStandardMaterial({ map: rugTex, roughness: 1 }));
    rug.rotation.x = -Math.PI / 2;
    rug.scale.set(2.6, 1.9, 1);
    rug.position.set(0.3, 0.012, 0.7);
    rug.receiveShadow = true;
    room.add(rug);

    // Bed: a cushion with a raised rim and a pillow.
    const bed = new THREE.Group();
    const base = roundedBox(1.9, 0.32, 1.6, 0.14, 0xb9a3f0);
    base.position.y = 0.16;
    bed.add(base);
    const cushion = roundedBox(1.55, 0.18, 1.25, 0.08, 0xe5dcff);
    cushion.position.y = 0.34;
    bed.add(cushion);
    const pillow = roundedBox(0.7, 0.16, 0.4, 0.07, 0xffffff);
    pillow.position.set(-0.3, 0.46, -0.4);
    pillow.rotation.y = 0.2;
    bed.add(pillow);
    bed.position.set(SPOTS.bed.x, 0, SPOTS.bed.z);
    room.add(bed);

    // Lamp by the bed.
    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.08, 20), new THREE.MeshStandardMaterial({ color: 0xffffff }));
    lampBase.position.set(-4.35, 0.04, -1.2);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.7, 8), new THREE.MeshStandardMaterial({ color: 0xffffff }));
    pole.position.set(-4.35, 0.85, -1.2);
    this.shadeMat = new THREE.MeshStandardMaterial({ color: 0xffe3a8, emissive: 0xffb04a, emissiveIntensity: 0, roughness: 0.8 });
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.36, 0.42, 20, 1, true), this.shadeMat);
    shade.material.side = THREE.DoubleSide;
    shade.position.set(-4.35, 1.85, -1.2);
    for (const m of [lampBase, pole, shade]) {
      m.castShadow = true;
      room.add(m);
    }

    // Toy basket in the front-left corner.
    const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.34, 0.42, 20), new THREE.MeshStandardMaterial({ color: 0xe8c27a, roughness: 0.95 }));
    basket.position.set(-4.3, 0.21, 3.3);
    basket.castShadow = true;
    room.add(basket);
    const toy = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.07, 10, 20), new THREE.MeshStandardMaterial({ color: 0x7cc6ff }));
    toy.position.set(-4.25, 0.48, 3.3);
    toy.rotation.x = 1.1;
    room.add(toy);

    // Bowls (contents scaled by how full they are).
    this.bowls = {};
    for (const [kind, pos] of Object.entries(BOWLS)) {
      const g = new THREE.Group();
      const outer = new THREE.Mesh(
        new THREE.CylinderGeometry(0.36, 0.28, 0.2, 28, 1, true),
        new THREE.MeshStandardMaterial({ color: kind === "food" ? 0xff8fab : 0x7cc6ff, roughness: 0.5, side: THREE.DoubleSide }),
      );
      outer.position.y = 0.1;
      outer.castShadow = true;
      const bottom = new THREE.Mesh(new THREE.CircleGeometry(0.28, 28), outer.material);
      bottom.rotation.x = -Math.PI / 2;
      bottom.position.y = 0.01;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.03, 8, 32), outer.material);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.2;
      const fill =
        kind === "food"
          ? new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xa8673f, roughness: 1 }))
          : new THREE.Mesh(new THREE.CircleGeometry(0.31, 28), new THREE.MeshStandardMaterial({ color: 0x9fdcff, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.85 }));
      if (kind === "water") fill.rotation.x = -Math.PI / 2;
      fill.position.y = 0.04;
      g.add(outer, bottom, rim, fill);
      g.position.set(pos.x, 0, pos.z);
      room.add(g);
      this.bowls[kind] = fill;
    }
  }

  /** How full the bowls are, 0–3 portions each. */
  setBowls(food, water) {
    const f = this.bowls.food;
    f.visible = food > 0;
    f.scale.set(1, Math.max(0.05, food / 3) * 0.55, 1);
    const w = this.bowls.water;
    w.visible = water > 0;
    w.position.y = 0.04 + (water / 3) * 0.13;
    w.scale.setScalar(0.82 + (water / 3) * 0.18);
  }

  /** Sky in the window and the lighting for the time of day and the lights switch. */
  setRoom({ sky, lightsOff }) {
    const key = `${sky}:${lightsOff}`;
    if (key === this.roomKey) return;
    this.roomKey = key;
    const look = SKY[sky] || SKY.day;
    const c = this.skyTex.image;
    const g = c.getContext("2d");
    const grad = g.createLinearGradient(0, 0, 0, c.height);
    grad.addColorStop(0, look.top);
    grad.addColorStop(1, look.bottom);
    g.fillStyle = grad;
    g.fillRect(0, 0, c.width, c.height);
    if (look.stars) {
      g.fillStyle = "#fff";
      for (let i = 0; i < 40; i++) g.fillRect((i * 97) % c.width, (i * 53) % (c.height * 0.8), 2, 2);
    }
    g.fillStyle = look.sun;
    g.beginPath();
    g.arc(c.width * 0.68, c.height * 0.32, sky === "night" ? 18 : 24, 0, Math.PI * 2);
    g.fill();
    if (sky === "night") {
      g.fillStyle = look.top;
      g.beginPath();
      g.arc(c.width * 0.68 + 9, c.height * 0.32 - 6, 16, 0, Math.PI * 2);
      g.fill();
    } else {
      g.fillStyle = "rgba(255,255,255,.9)";
      for (const [x, y, r] of [[0.25, 0.62, 16], [0.33, 0.58, 20], [0.42, 0.63, 14]]) {
        g.beginPath();
        g.arc(c.width * x, c.height * y, r, 0, Math.PI * 2);
        g.fill();
      }
    }
    this.skyTex.needsUpdate = true;

    const night = sky === "night";
    const evening = sky === "dusk" || night;
    const dim = lightsOff ? 0.28 : night ? 0.62 : sky === "dusk" ? 0.85 : 1;
    this.hemi.intensity = 1.15 * dim;
    this.hemi.color.set(lightsOff || night ? 0xb9c4ff : 0xfff4ea);
    this.sun.intensity = 1.9 * dim;
    this.sun.color.set(lightsOff ? 0x8d9cff : night ? 0xc9d2ff : sky === "dawn" ? 0xffd9b5 : 0xfff0dc);
    this.windowLight.color.set(night || lightsOff ? 0x9fb0ff : 0xcfe8ff);
    this.windowLight.intensity = lightsOff ? 2.5 : night ? 3 : 6;
    const lampOn = evening && !lightsOff;
    this.lamp.intensity = lampOn ? 9 : 0;
    this.shadeMat.emissiveIntensity = lampOn ? 0.9 : 0;
  }

  /** Match the canvas to the stage's size (pass a rect already measured this frame) and the screen's pixel density. */
  resize(rect = this.canvas.parentElement.getBoundingClientRect()) {
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (w === this.w && h === this.h && dpr === this.dpr) return;
    if (dpr !== this.dpr) this.renderer.setPixelRatio(dpr);
    this.dpr = dpr;
    this.w = w;
    this.h = h;
    this.renderer.setSize(w, h, false);
    this.fitCamera(w / h);
  }

  /** Fit the whole diorama in view, whatever the stage's shape. */
  fitCamera(aspect) {
    const cam = this.camera;
    cam.updateMatrixWorld();
    const inv = cam.matrixWorldInverse;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    const p = new THREE.Vector3();
    for (const x of [FLOOR.minX - WALL_T, FLOOR.maxX])
      for (const z of [FLOOR.minZ - WALL_T, FLOOR.maxZ])
        for (const y of [-SLAB, WALL_H]) {
          p.set(x, y, z).applyMatrix4(inv);
          minX = Math.min(minX, p.x);
          maxX = Math.max(maxX, p.x);
          minY = Math.min(minY, p.y);
          maxY = Math.max(maxY, p.y);
        }
    const pad = 0.15;
    let halfW = (maxX - minX) / 2 + pad;
    let halfH = (maxY - minY) / 2 + pad;
    if (halfW / halfH > aspect) halfH = halfW / aspect;
    else halfW = halfH * aspect;
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    cam.left = cx - halfW;
    cam.right = cx + halfW;
    cam.top = cy + halfH;
    cam.bottom = cy - halfH;
    cam.updateProjectionMatrix();
  }

  /** Screen position (px, relative to the stage) of a world point. */
  toScreen(x, y, z, out = { x: 0, y: 0 }) {
    const v = (this.tmp ??= new THREE.Vector3()).set(x, y, z).project(this.camera);
    out.x = ((v.x + 1) / 2) * this.w;
    out.y = ((1 - v.y) / 2) * this.h;
    return out;
  }

  /** The floor point under a screen position, or null if it misses the floor. */
  floorAt(clientX, clientY) {
    const r = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.floorPlane, hit)) return null;
    if (hit.x < FLOOR.minX || hit.x > FLOOR.maxX || hit.z < FLOOR.minZ || hit.z > FLOOR.maxZ) return null;
    return { x: hit.x, z: hit.z };
  }

  /** The point at height y under a screen position (not limited to the floor), or null. */
  planeAt(clientX, clientY, y) {
    const r = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = new THREE.Vector3();
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y);
    return this.raycaster.ray.intersectPlane(plane, hit) ? { x: hit.x, z: hit.z } : null;
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}

export { THREE };
