import * as THREE from "../vendor/three.module.js";
import { PICKUPS } from "./data.js";

let glowTexture = null;
const windowTextures = [];

export function getGlowTexture() {
  if (glowTexture) return glowTexture;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.18, "rgba(255,255,255,.95)");
  g.addColorStop(0.5, "rgba(255,255,255,.34)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  glowTexture = new THREE.CanvasTexture(c);
  glowTexture.colorSpace = THREE.SRGBColorSpace;
  return glowTexture;
}

export function makeGlowSprite(color, scale = 2, opacity = 0.8, additive = true) {
  const mat = new THREE.SpriteMaterial({
    map: getGlowTexture(),
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(scale, scale, 1);
  return sprite;
}

function std(color, extra = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.55,
    metalness: 0.28,
    flatShading: true,
    ...extra,
  });
}

function basic(color, extra = {}) {
  return new THREE.MeshBasicMaterial({ color, ...extra });
}

function glowMat(color, intensity = 1) {
  return new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: intensity,
    roughness: 0.25,
    metalness: 0.1,
    flatShading: true,
  });
}

export function createPlayerShip() {
  const ship = new THREE.Group();
  const white = std(0xe8f0f4, { metalness: 0.5, roughness: 0.3 });
  const gray = std(0x9fb1bd, { metalness: 0.6, roughness: 0.36 });
  const dark = std(0x223140, { metalness: 0.7, roughness: 0.3 });
  const blue = std(0x1b6f93, { metalness: 0.45, roughness: 0.3 });
  const glass = new THREE.MeshStandardMaterial({
    color: 0x45d8ff,
    emissive: 0x0d7d9c,
    emissiveIntensity: 0.8,
    metalness: 0.4,
    roughness: 0.08,
    transparent: true,
    opacity: 0.82,
  });
  const flameMat = new THREE.MeshBasicMaterial({ color: 0x91f7ff, transparent: true, opacity: 0.9 });

  // Main fuselage, nose toward -Z.
  const nose = new THREE.Mesh(new THREE.ConeGeometry(1.18, 5.8, 5), white);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -2.2;
  ship.add(nose);

  const rear = new THREE.Mesh(new THREE.BoxGeometry(2.15, 1.15, 4.1), gray);
  rear.position.z = 1.9;
  ship.add(rear);

  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.45, 3.4), blue);
  spine.position.set(0, 0.62, 0.55);
  ship.add(spine);

  // Swept wings.
  const wingGeo = new THREE.BufferGeometry();
  wingGeo.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(
      [
        0.45, 0, -1.1, -5.25, 0.08, 2.15, -0.95, 0, 2.78,
      ],
      3,
    ),
  );
  wingGeo.computeVertexNormals();
  const wingMat = std(0xdfeaf0, { metalness: 0.42, roughness: 0.32, side: THREE.DoubleSide });
  const leftWing = new THREE.Mesh(wingGeo, wingMat);
  ship.add(leftWing);
  const rightWing = leftWing.clone();
  rightWing.scale.x = -1;
  ship.add(rightWing);

  // Blue wing flash.
  const stripeGeo = new THREE.BufferGeometry();
  stripeGeo.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(
      [0.6, 0.035, -0.9, -4.7, 0.12, 2.05, -1.4, 0.035, 2.5],
      3,
    ),
  );
  stripeGeo.computeVertexNormals();
  const stripeMat = std(0x1c91bc, { side: THREE.DoubleSide, emissive: 0x0d5873, emissiveIntensity: 0.5 });
  const leftStripe = new THREE.Mesh(stripeGeo, stripeMat);
  ship.add(leftStripe);
  const rightStripe = leftStripe.clone();
  rightStripe.scale.x = -1;
  ship.add(rightStripe);

  // Cockpit.
  const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.82, 14, 9), glass);
  cockpit.scale.set(0.78, 0.7, 1.75);
  cockpit.position.set(0, 0.73, -0.85);
  ship.add(cockpit);

  const frame = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.07, 5, 16, Math.PI), gray);
  frame.rotation.x = Math.PI / 2;
  frame.position.set(0, 0.88, -1.0);
  ship.add(frame);

  // Wing-tip cannons.
  const cannonGeo = new THREE.CylinderGeometry(0.13, 0.18, 3.2, 6);
  cannonGeo.rotateX(Math.PI / 2);
  for (const side of [-1, 1]) {
    const cannon = new THREE.Mesh(cannonGeo, dark);
    cannon.position.set(side * 4.55, 0.12, 0.95);
    ship.add(cannon);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.19, 6, 4), glowMat(0x79f4ff, 2.2));
    tip.position.set(side * 4.55, 0.12, -0.7);
    ship.add(tip);
  }

  // Engine pods and exhaust.
  const podGeo = new THREE.CylinderGeometry(0.46, 0.56, 2.25, 8);
  podGeo.rotateX(Math.PI / 2);
  const flames = [];
  for (const side of [-1, 1]) {
    const pod = new THREE.Mesh(podGeo, dark);
    pod.position.set(side * 1.28, 0.08, 2.7);
    ship.add(pod);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.1, 6, 12), gray);
    ring.position.set(side * 1.28, 0.08, 3.83);
    ship.add(ring);
    const exhaust = new THREE.Mesh(new THREE.CircleGeometry(0.34, 12), flameMat);
    exhaust.position.set(side * 1.28, 0.08, 3.85);
    ship.add(exhaust);
    const flame = makeGlowSprite(0x69eaff, 2.4, 0.9);
    flame.position.set(side * 1.28, 0.08, 4.25);
    ship.add(flame);
    flames.push(flame);
  }

  // Navigation lights.
  const navRed = makeGlowSprite(0xff4d6d, 0.8, 0.9);
  navRed.position.set(-5.05, 0.15, 2.0);
  ship.add(navRed);
  const navGreen = makeGlowSprite(0x6dffb0, 0.8, 0.9);
  navGreen.position.set(5.05, 0.15, 2.0);
  ship.add(navGreen);

  // Shield bubble, normally invisible.
  const shield = new THREE.Mesh(
    new THREE.SphereGeometry(5.9, 18, 12),
    new THREE.MeshBasicMaterial({
      color: 0x62e9ff,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      wireframe: true,
    }),
  );
  ship.add(shield);

  ship.userData = {
    flames,
    shield,
    cockpit,
    engineGlow: 0x69eaff,
    gunOffsets: [new THREE.Vector3(-4.55, 0.12, -0.9), new THREE.Vector3(4.55, 0.12, -0.9)],
  };
  ship.scale.setScalar(0.86);
  return ship;
}

function enemyAccent(level) {
  if (level.theme === "ice") return 0x6fe6ff;
  if (level.theme === "venom") return 0xa3ff62;
  if (level.theme === "magma") return 0xff5a1f;
  return 0xff6b3d;
}

export function createEnemyMesh(type, level) {
  const group = new THREE.Group();
  const accent = enemyAccent(level);
  const dark = std(0x1a2230, { metalness: 0.72, roughness: 0.32 });
  const hull = std(type === "elite" ? 0x3a2432 : 0x2c3748, { metalness: 0.58, roughness: 0.4 });
  const accentMat = glowMat(accent, 1.7);
  let core = null;

  const addWings = (span, sweep, material) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(
        [0.2, 0, -0.9, -span, 0, sweep, -0.4, 0, sweep + 1.2],
        3,
      ),
    );
    geo.computeVertexNormals();
    const left = new THREE.Mesh(geo, material);
    group.add(left);
    const right = left.clone();
    right.scale.x = -1;
    group.add(right);
  };

  if (type === "scout") {
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.7, 3.6, 4), hull);
    nose.rotation.x = Math.PI / 2;
    nose.position.z = 0.6;
    group.add(nose);
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.65, 2.1), dark);
    body.position.z = -0.8;
    group.add(body);
    addWings(2.8, 1.7, hull);
    core = new THREE.Mesh(new THREE.SphereGeometry(0.36, 8, 6), accentMat);
    core.position.set(0, 0.34, 0.2);
    group.add(core);
    const flame = makeGlowSprite(accent, 1.8, 0.8);
    flame.position.z = -2.1;
    group.add(flame);
  } else if (type === "fighter") {
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.95, 4.7, 5), hull);
    nose.rotation.x = Math.PI / 2;
    nose.position.z = 0.8;
    group.add(nose);
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.8, 2.5), dark);
    body.position.z = -1.05;
    group.add(body);
    addWings(4.1, 2.2, hull);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.8, 1.7), hull);
    fin.position.set(0, 0.75, -1.25);
    group.add(fin);
    core = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), accentMat);
    core.position.set(0, 0.44, 0.1);
    group.add(core);
    for (const side of [-1, 1]) {
      const flame = makeGlowSprite(accent, 2.1, 0.85);
      flame.position.set(side * 0.7, 0, -2.4);
      group.add(flame);
    }
  } else if (type === "elite") {
    const nose = new THREE.Mesh(new THREE.ConeGeometry(1.05, 5.2, 4), hull);
    nose.rotation.x = Math.PI / 2;
    nose.position.z = 0.9;
    group.add(nose);
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.95, 3.0), dark);
    body.position.z = -1.2;
    group.add(body);
    addWings(5.2, 2.6, hull);
    for (const side of [-1, 1]) {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.5, 2.1), hull);
      pod.position.set(side * 2.1, 0.2, -0.8);
      group.add(pod);
      const flame = makeGlowSprite(accent, 2.5, 0.9);
      flame.position.set(side * 2.1, 0.2, -2.5);
      group.add(flame);
    }
    core = new THREE.Mesh(new THREE.SphereGeometry(0.68, 10, 7), accentMat);
    core.position.set(0, 0.55, 0.05);
    group.add(core);
  } else if (type === "turret") {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.1, 0.42, 7, 20), hull);
    group.add(ring);
    const inner = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.18, 5, 16), dark);
    inner.position.z = 0.28;
    group.add(inner);
    const housing = new THREE.Mesh(new THREE.SphereGeometry(1.6, 10, 8), dark);
    group.add(housing);
    const barrelGeo = new THREE.CylinderGeometry(0.32, 0.5, 3.2, 8);
    barrelGeo.rotateX(Math.PI / 2);
    const barrel = new THREE.Mesh(barrelGeo, hull);
    barrel.position.z = 1.8;
    group.add(barrel);
    core = new THREE.Mesh(new THREE.SphereGeometry(0.78, 10, 7), accentMat);
    core.position.z = 0.95;
    group.add(core);
    for (const side of [-1, 1]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.4, 1.8), hull);
      fin.position.set(side * 2.9, 0, 0);
      group.add(fin);
    }
    const glow = makeGlowSprite(accent, 7, 0.28);
    glow.position.z = 0.6;
    group.add(glow);
  } else if (type === "mine") {
    const body = new THREE.Mesh(new THREE.IcosahedronGeometry(2.2, 0), dark);
    group.add(body);
    const spikeGeo = new THREE.ConeGeometry(0.32, 1.9, 4);
    const dirs = [
      [1, 0, 0],
      [-1, 0, 0],
      [0, 1, 0],
      [0, -1, 0],
      [0, 0, 1],
      [0, 0, -1],
    ];
    for (const [x, y, z] of dirs) {
      const spike = new THREE.Mesh(spikeGeo, hull);
      if (x) spike.rotation.z = -x * Math.PI / 2;
      if (z) spike.rotation.x = z * Math.PI / 2;
      spike.position.set(x * 2.7, y * 2.7, z * 2.7);
      group.add(spike);
    }
    core = new THREE.Mesh(new THREE.SphereGeometry(0.72, 8, 6), accentMat);
    group.add(core);
    const glow = makeGlowSprite(accent, 6.5, 0.32);
    group.add(glow);
  } else if (type === "asteroid") {
    const rock = new THREE.Mesh(
      new THREE.DodecahedronGeometry(6.8, 0),
      std(level.theme === "ice" ? 0x9bc6d3 : level.theme === "magma" ? 0x3c2420 : 0x5b4a42, {
        roughness: 0.95,
        metalness: 0.05,
      }),
    );
    group.add(rock);
    for (let i = 0; i < 4; i++) {
      const crater = new THREE.Mesh(new THREE.SphereGeometry(0.8 + Math.random() * 1.1, 6, 4), dark);
      crater.position.set((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8);
      crater.scale.y = 0.35;
      group.add(crater);
    }
    core = rock;
  }

  if (core) group.userData.core = core;
  group.userData.type = type;
  return group;
}

export function createBossMesh(level) {
  const cfg = level.boss;
  const group = new THREE.Group();
  const dark = std(cfg.rock, { metalness: 0.55, roughness: 0.45 });
  const mid = std(0x364152, { metalness: 0.65, roughness: 0.38 });
  const trim = std(0x151b25, { metalness: 0.8, roughness: 0.25 });
  const coreMat = glowMat(cfg.color, 2.4);
  const rings = [];
  const orbiters = [];

  let core;
  if (level.id === 0) {
    const hull = new THREE.Mesh(new THREE.BoxGeometry(19, 6, 12), dark);
    group.add(hull);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(5.8, 9, 6), mid);
    nose.rotation.x = Math.PI / 2;
    nose.position.z = 8.5;
    group.add(nose);
    const wingGeo = new THREE.BufferGeometry();
    wingGeo.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(
        [3, 0, -4, 33, 0, 4, 7, 0, 7],
        3,
      ),
    );
    wingGeo.computeVertexNormals();
    const wingMat = std(0x293648, { metalness: 0.62, side: THREE.DoubleSide });
    const left = new THREE.Mesh(wingGeo, wingMat);
    group.add(left);
    const right = left.clone();
    right.scale.x = -1;
    group.add(right);
    for (const side of [-1, 1]) {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(7.5, 4.2, 17), mid);
      pod.position.set(side * 22, 0, -1);
      group.add(pod);
      const podGlow = makeGlowSprite(cfg.glow, 10, 0.7);
      podGlow.position.set(side * 22, 0, -9.5);
      group.add(podGlow);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.55, 13), coreMat);
      stripe.position.set(side * 19, 2.2, 0);
      group.add(stripe);
    }
    core = new THREE.Mesh(new THREE.SphereGeometry(3.6, 14, 10), coreMat);
    core.position.z = 5.2;
    group.add(core);
    const glow = makeGlowSprite(cfg.glow, 20, 0.55);
    glow.position.z = 5.4;
    group.add(glow);
  } else if (level.id === 1) {
    const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(11, 1), dark);
    group.add(rock);
    for (let i = 0; i < 9; i++) {
      const chunk = new THREE.Mesh(
        new THREE.DodecahedronGeometry(2.6 + Math.random() * 3.4, 0),
        std(i % 3 === 0 ? 0x5e3b2c : 0x342826, { roughness: 0.95 }),
      );
      const a = (i / 9) * Math.PI * 2;
      chunk.position.set(Math.cos(a) * (17 + Math.random() * 5), Math.sin(a) * (13 + Math.random() * 4), (Math.random() - 0.5) * 8);
      chunk.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      group.add(chunk);
      orbiters.push(chunk);
    }
    core = new THREE.Mesh(new THREE.SphereGeometry(4.6, 14, 10), coreMat);
    core.position.z = 8;
    group.add(core);
    const glow = makeGlowSprite(cfg.glow, 26, 0.62);
    glow.position.z = 8.2;
    group.add(glow);
  } else if (level.id === 2) {
    const body = new THREE.Mesh(new THREE.OctahedronGeometry(9, 0), dark);
    group.add(body);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 2; i++) {
        const wing = new THREE.Mesh(new THREE.ConeGeometry(2.8, 21 - i * 5, 5), mid);
        wing.rotation.z = -side * Math.PI / 2;
        wing.position.set(side * (12 + i * 4), i * 2 - 1, -i * 2);
        group.add(wing);
      }
    }
    const ringA = new THREE.Mesh(new THREE.TorusGeometry(15, 0.32, 6, 48), coreMat);
    ringA.rotation.x = Math.PI / 2.6;
    group.add(ringA);
    rings.push(ringA);
    const ringB = new THREE.Mesh(new THREE.TorusGeometry(12, 0.18, 5, 40), mid);
    ringB.rotation.y = Math.PI / 2.5;
    group.add(ringB);
    rings.push(ringB);
    core = new THREE.Mesh(new THREE.SphereGeometry(4.2, 14, 10), coreMat);
    core.position.z = 7;
    group.add(core);
    const glow = makeGlowSprite(cfg.glow, 24, 0.68);
    glow.position.z = 7.2;
    group.add(glow);
  } else if (level.id === 3) {
    const hull = new THREE.Mesh(new THREE.BoxGeometry(24, 10, 13), dark);
    group.add(hull);
    const front = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 8.5, 6, 8), mid);
    front.rotation.x = Math.PI / 2;
    front.position.z = 8;
    group.add(front);
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(16 + i * 2.8, 0.75 - i * 0.12, 6, 40), i === 0 ? coreMat : trim);
      ring.rotation.x = Math.PI / 2;
      ring.rotation.z = i * 0.5;
      group.add(ring);
      rings.push(ring);
    }
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(1.2, 9 - i * 2, 5), mid);
        spike.rotation.z = -side * Math.PI / 2;
        spike.position.set(side * (12 + i * 2.2), -2 + i * 2.5, -3 + i * 1.5);
        group.add(spike);
      }
      const pod = new THREE.Mesh(new THREE.BoxGeometry(5, 5, 14), mid);
      pod.position.set(side * 16, 0, -2);
      group.add(pod);
    }
    core = new THREE.Mesh(new THREE.SphereGeometry(4.4, 14, 10), coreMat);
    core.position.z = 8.4;
    group.add(core);
    const glow = makeGlowSprite(cfg.glow, 26, 0.66);
    glow.position.z = 8.6;
    group.add(glow);
  } else {
    const hub = new THREE.Mesh(new THREE.IcosahedronGeometry(8, 0), dark);
    group.add(hub);
    for (let i = 0; i < 6; i++) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(28, 2.2, 3.2), mid);
      arm.rotation.z = (i / 6) * Math.PI * 2;
      arm.position.z = -1;
      group.add(arm);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(1.4, 6, 4), dark);
      const a = (i / 6) * Math.PI * 2;
      tip.position.set(Math.cos(a) * 17, Math.sin(a) * 17, -1);
      tip.rotation.z = a - Math.PI / 2;
      group.add(tip);
    }
    for (let i = 0; i < 2; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(18 + i * 4, 0.45, 6, 56), i === 0 ? coreMat : trim);
      ring.rotation.x = Math.PI / 2 + i * 0.7;
      ring.rotation.z = i * 0.6;
      group.add(ring);
      rings.push(ring);
    }
    core = new THREE.Mesh(new THREE.SphereGeometry(5.2, 16, 12), coreMat);
    core.position.z = 8;
    group.add(core);
    const glow = makeGlowSprite(cfg.glow, 30, 0.72);
    glow.position.z = 8.2;
    group.add(glow);
  }

  group.userData = { core, rings, orbiters };
  return group;
}

export function createPickupMesh(type) {
  const cfg = PICKUPS[type] || PICKUPS.shield;
  const group = new THREE.Group();
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1.55, 0.09, 5, 18),
    basic(cfg.color, { transparent: true, opacity: 0.85 }),
  );
  ring.rotation.x = Math.PI / 2;
  group.add(ring);
  const inner = new THREE.Mesh(new THREE.OctahedronGeometry(0.78, 0), glowMat(cfg.color, 2.2));
  group.add(inner);
  const glow = makeGlowSprite(cfg.color, 5, 0.55);
  group.add(glow);
  group.userData.inner = inner;
  group.userData.ring = ring;
  group.userData.kind = type;
  return group;
}

export function createPlayerLaser() {
  const group = new THREE.Group();
  const geo = new THREE.CylinderGeometry(0.085, 0.085, 4.4, 5);
  geo.rotateX(Math.PI / 2);
  const beam = new THREE.Mesh(geo, basic(0x9bfbff, { transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending }));
  group.add(beam);
  const glow = makeGlowSprite(0x67e8ff, 2.5, 0.65);
  group.add(glow);
  return group;
}

export function createEnemyBolt(color) {
  const group = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.48, 7, 5),
    basic(color, { transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending }),
  );
  group.add(core);
  const glow = makeGlowSprite(color, 3.1, 0.7);
  group.add(glow);
  return group;
}

export function createMissileMesh() {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 2.1, 7), std(0xd8e2e8, { metalness: 0.6 }));
  body.rotation.x = Math.PI / 2;
  group.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.3, 1.0, 7), std(0xff6b4a, { emissive: 0x5a1208, emissiveIntensity: 0.6 }));
  nose.rotation.x = Math.PI / 2;
  nose.position.z = 1.55;
  group.add(nose);
  const flame = makeGlowSprite(0xffb04d, 1.9, 0.85);
  flame.position.z = -1.35;
  group.add(flame);
  return group;
}

function makeWindowTextures() {
  if (windowTextures.length) return windowTextures;
  for (let v = 0; v < 3; v++) {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 128;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#0d1b2c";
    ctx.fillRect(0, 0, 64, 128);
    for (let y = 6; y < 122; y += 9) {
      for (let x = 5; x < 60; x += 10) {
        if (Math.random() > 0.42) {
          const lit = Math.random();
          ctx.fillStyle = lit > 0.72 ? "#ffd98a" : lit > 0.3 ? "#79d9ff" : "#2a5d88";
          ctx.fillRect(x, y, 4, 3);
        }
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 4);
    windowTextures.push(tex);
  }
  return windowTextures;
}

function addStars(root, count = 900, color = 0xdff4ff, size = 1.5) {
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const r = 450 + Math.random() * 950;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    positions[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
    positions[i * 3 + 1] = Math.cos(phi) * r * 0.7;
    positions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r - 300;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color,
    size,
    map: getGlowTexture(),
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const points = new THREE.Points(geo, mat);
  root.add(points);
  return points;
}

class Weather {
  constructor(root, type, color, count = 240) {
    this.type = type;
    this.count = count;
    const pos = new Float32Array(count * 3);
    this.vel = [];
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 320;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 150;
      pos[i * 3 + 2] = -Math.random() * 560 + 80;
      if (type === "snow") {
        this.vel.push([(Math.random() - 0.5) * 7, -7 - Math.random() * 8, (Math.random() - 0.5) * 4]);
      } else if (type === "ember") {
        this.vel.push([(Math.random() - 0.5) * 4, 3 + Math.random() * 7, (Math.random() - 0.5) * 4]);
      } else {
        this.vel.push([(Math.random() - 0.5) * 3, (Math.random() - 0.5) * 2, 2 + Math.random() * 4]);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color,
      size: type === "snow" ? 1.5 : type === "ember" ? 1.2 : 0.8,
      map: getGlowTexture(),
      transparent: true,
      opacity: type === "snow" ? 0.65 : 0.72,
      depthWrite: false,
      blending: type === "snow" ? THREE.NormalBlending : THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    this.points = new THREE.Points(geo, mat);
    root.add(this.points);
    this.attr = geo.getAttribute("position");
  }

  update(player, dt) {
    this.points.position.set(0, 0, player.z - 240);
    const arr = this.attr.array;
    for (let i = 0; i < this.count; i++) {
      const v = this.vel[i];
      arr[i * 3] += v[0] * dt;
      arr[i * 3 + 1] += v[1] * dt;
      arr[i * 3 + 2] += v[2] * dt;
      if (arr[i * 3] > 160) arr[i * 3] = -160;
      if (arr[i * 3] < -160) arr[i * 3] = 160;
      if (this.type === "ember") {
        if (arr[i * 3 + 1] > 85) arr[i * 3 + 1] = -85;
      } else if (this.type === "snow") {
        if (arr[i * 3 + 1] < -85) arr[i * 3 + 1] = 85;
      } else {
        if (arr[i * 3 + 1] > 80) arr[i * 3 + 1] = -80;
        if (arr[i * 3 + 1] < -80) arr[i * 3 + 1] = 80;
      }
      if (arr[i * 3 + 2] > 100) arr[i * 3 + 2] = -520;
      if (arr[i * 3 + 2] < -520) arr[i * 3 + 2] = 100;
    }
    this.attr.needsUpdate = true;
  }
}

function makeClouds(root, count, color = 0xffffff, opacity = 0.16, yBase = 10) {
  for (let i = 0; i < count; i++) {
    const s = makeGlowSprite(color, 70 + Math.random() * 150, opacity, false);
    s.position.set((Math.random() - 0.5) * 440, yBase + (Math.random() - 0.5) * 130, -Math.random() * 3500 + 100);
    root.add(s);
  }
}

function buildCity(root, level) {
  const len = level.length;
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(1800, len + 1800),
    std(0x17314d, { roughness: 1, metalness: 0.05 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -108, -len / 2);
  root.add(ground);

  const unit = new THREE.BoxGeometry(1, 1, 1);
  const winTex = makeWindowTextures();
  const mats = winTex.map((tex) =>
    new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: 0x6fbfff,
      emissiveIntensity: 0.55,
      color: 0x3a4d67,
      roughness: 0.85,
      metalness: 0.1,
    }),
  );
  const beacons = [];
  for (let z = 120; z > -len - 900; z -= 34 + Math.random() * 48) {
    const side = Math.random() < 0.5 ? -1 : 1;
    const count = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < count; i++) {
      const w = 10 + Math.random() * 22;
      const h = 28 + Math.random() * 120;
      const d = 10 + Math.random() * 22;
      const x = side * (48 + Math.random() * 160);
      const b = new THREE.Mesh(unit, mats[Math.floor(Math.random() * mats.length)]);
      b.position.set(x, -108 + h / 2, z + (Math.random() - 0.5) * 32);
      b.scale.set(w, h, d);
      b.rotation.y = Math.random() * 0.3;
      root.add(b);
      if (Math.random() < 0.32) {
        const beacon = makeGlowSprite(Math.random() < 0.5 ? 0xff4d6d : 0x66f0ff, 4, 0.75);
        beacon.position.set(x, -108 + h + 2, b.position.z);
        root.add(beacon);
        beacons.push(beacon);
      }
    }
  }
  makeClouds(root, 34, 0xffffff, 0.18, 20);
  const sun = makeGlowSprite(0xfff2bd, 260, 0.5, false);
  sun.position.set(-380, 190, -1500);
  root.add(sun);
  root.userData.beacons = beacons;
}

function buildAsteroid(root, level) {
  const len = level.length;
  const rockMat = std(0x574238, { roughness: 0.95, metalness: 0.03 });
  const darkRock = std(0x2e2524, { roughness: 1 });
  const bigGeo = new THREE.DodecahedronGeometry(1, 0);
  for (let i = 0; i < 105; i++) {
    const rock = new THREE.Mesh(bigGeo, Math.random() < 0.3 ? darkRock : rockMat);
    const s = 2 + Math.random() * 16;
    rock.position.set((Math.random() - 0.5) * 360, (Math.random() - 0.5) * 190, -Math.random() * (len + 500));
    if (Math.abs(rock.position.x) < 26 && Math.random() < 0.65) rock.position.x += Math.sign(rock.position.x || 1) * 45;
    rock.scale.set(s, s * (0.65 + Math.random() * 0.6), s);
    rock.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    root.add(rock);
  }
  makeClouds(root, 20, 0xff8a52, 0.12, -20);
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(190, 245, 64),
    new THREE.MeshBasicMaterial({ color: 0xffa25a, transparent: true, opacity: 0.18, side: THREE.DoubleSide }),
  );
  ring.position.set(250, 20, -1400);
  ring.rotation.x = 1.2;
  root.add(ring);
}

function buildIce(root, level) {
  const len = level.length;
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(1600, len + 1600),
    std(0x9bc4d0, { roughness: 0.7, metalness: 0.12 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -94, -len / 2);
  root.add(ground);

  const shardMat = new THREE.MeshStandardMaterial({
    color: 0x8fd7e6,
    emissive: 0x1c7186,
    emissiveIntensity: 0.45,
    roughness: 0.35,
    metalness: 0.18,
    flatShading: true,
    transparent: true,
    opacity: 0.92,
  });
  const shardGeo = new THREE.ConeGeometry(1, 1, 5);
  for (let i = 0; i < 130; i++) {
    const s = 5 + Math.random() * 30;
    const h = 20 + Math.random() * 100;
    const shard = new THREE.Mesh(shardGeo, shardMat);
    shard.position.set((Math.random() < 0.5 ? -1 : 1) * (32 + Math.random() * 170), -94 + h / 2, -Math.random() * (len + 400));
    shard.scale.set(s, h, s);
    shard.rotation.z = (Math.random() - 0.5) * 0.4;
    shard.rotation.y = Math.random() * 3;
    root.add(shard);
  }
  for (let i = 0; i < 55; i++) {
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), shardMat);
    const s = 2 + Math.random() * 6;
    crystal.scale.set(s, s * 2.4, s);
    crystal.position.set((Math.random() - 0.5) * 260, -40 + Math.random() * 80, -Math.random() * (len + 300));
    crystal.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    root.add(crystal);
  }
  makeClouds(root, 30, 0xffffff, 0.2, 10);
  const aurora = makeGlowSprite(0x72f6ff, 300, 0.14, false);
  aurora.position.set(0, 100, -1300);
  root.add(aurora);
}

function buildMagma(root, level) {
  const len = level.length;
  const lava = new THREE.Mesh(
    new THREE.PlaneGeometry(1800, len + 1800),
    new THREE.MeshStandardMaterial({
      color: 0x2b0c09,
      emissive: 0xff4a12,
      emissiveIntensity: 0.55,
      roughness: 0.6,
      metalness: 0.2,
    }),
  );
  lava.rotation.x = -Math.PI / 2;
  lava.position.set(0, -105, -len / 2);
  root.add(lava);

  const rockMat = std(0x2c1815, { roughness: 0.98 });
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  for (let i = 0; i < 110; i++) {
    const s = 4 + Math.random() * 22;
    const rock = new THREE.Mesh(rockGeo, rockMat);
    rock.position.set((Math.random() < 0.5 ? -1 : 1) * (35 + Math.random() * 180), -80 + Math.random() * 150, -Math.random() * (len + 500));
    rock.scale.set(s, s * (0.7 + Math.random()), s);
    rock.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    root.add(rock);
    if (Math.random() < 0.4) {
      const glow = makeGlowSprite(0xff5a1f, 8 + Math.random() * 16, 0.35);
      glow.position.copy(rock.position);
      glow.position.y += s * 0.2;
      root.add(glow);
    }
  }
  for (let i = 0; i < 16; i++) {
    const volcano = new THREE.Mesh(new THREE.ConeGeometry(20 + Math.random() * 20, 70 + Math.random() * 100, 6), rockMat);
    volcano.position.set((Math.random() < 0.5 ? -1 : 1) * (120 + Math.random() * 140), -80, -Math.random() * (len + 400));
    root.add(volcano);
    const glow = makeGlowSprite(0xff6a1a, 26, 0.3);
    glow.position.copy(volcano.position);
    glow.position.y += volcano.geometry.parameters.height * 0.46;
    root.add(glow);
  }
  makeClouds(root, 18, 0xff5a1f, 0.12, 30);
}

function buildVenom(root, level) {
  const len = level.length;
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const towerMat = std(0x171522, { metalness: 0.8, roughness: 0.3 });
  const stripMat = new THREE.MeshStandardMaterial({
    color: 0x91ff54,
    emissive: 0x64ff2c,
    emissiveIntensity: 2.2,
    roughness: 0.25,
  });
  for (let z = 180; z > -len - 800; z -= 70 + Math.random() * 60) {
    const side = Math.random() < 0.5 ? -1 : 1;
    const h = 40 + Math.random() * 160;
    const tower = new THREE.Mesh(unit, towerMat);
    tower.position.set(side * (65 + Math.random() * 150), -80 + h / 2, z);
    tower.scale.set(16 + Math.random() * 20, h, 16 + Math.random() * 20);
    root.add(tower);
    const strip = new THREE.Mesh(unit, stripMat);
    strip.position.set(tower.position.x, tower.position.y + h * 0.12, tower.position.z + tower.scale.z / 2 + 0.3);
    strip.scale.set(0.5, h * 0.55, 0.3);
    root.add(strip);
    const beacon = makeGlowSprite(0x9aff52, 7, 0.55);
    beacon.position.set(tower.position.x, -80 + h + 3, z);
    root.add(beacon);
  }
  for (let z = -650; z > -len - 300; z -= 640) {
    const gate = new THREE.Mesh(
      new THREE.TorusGeometry(42, 1.2, 7, 48),
      new THREE.MeshStandardMaterial({
        color: 0x1c2b1a,
        emissive: 0x68ff36,
        emissiveIntensity: 0.9,
        roughness: 0.35,
        metalness: 0.65,
      }),
    );
    gate.position.set(0, 0, z);
    root.add(gate);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const light = makeGlowSprite(0x9aff52, 5, 0.6);
      light.position.set(Math.cos(a) * 42, Math.sin(a) * 42, z);
      root.add(light);
    }
  }
  makeClouds(root, 20, 0x9b6bff, 0.12, 20);
  const nebula = makeGlowSprite(0x6a2cff, 420, 0.18, false);
  nebula.position.set(-150, 90, -1400);
  root.add(nebula);
  const nebula2 = makeGlowSprite(0x36ff9a, 280, 0.12, false);
  nebula2.position.set(220, -30, -1100);
  root.add(nebula2);
}

function buildBackdrop(level) {
  const group = new THREE.Group();
  const theme = level.theme;
  if (theme === "city") {
    const sun = makeGlowSprite(0xfff2bd, 420, 0.4, false);
    sun.position.set(-420, 240, -1500);
    group.add(sun);
  } else if (theme === "asteroid") {
    const planet = new THREE.Mesh(
      new THREE.SphereGeometry(210, 24, 18),
      std(0x6b3826, { emissive: 0x2a0d05, emissiveIntensity: 0.5, roughness: 0.95 }),
    );
    planet.position.set(260, -40, -1450);
    group.add(planet);
    const halo = makeGlowSprite(0xff8a42, 520, 0.18, false);
    halo.position.copy(planet.position);
    group.add(halo);
  } else if (theme === "ice") {
    const planet = new THREE.Mesh(
      new THREE.SphereGeometry(260, 24, 18),
      std(0xb9e5ef, { emissive: 0x3d94aa, emissiveIntensity: 0.35, roughness: 0.8 }),
    );
    planet.position.set(-220, -90, -1400);
    group.add(planet);
    const halo = makeGlowSprite(0x9df6ff, 620, 0.16, false);
    halo.position.copy(planet.position);
    group.add(halo);
  } else if (theme === "magma") {
    const planet = new THREE.Mesh(
      new THREE.SphereGeometry(230, 24, 18),
      std(0x3b0d08, { emissive: 0xff3b0b, emissiveIntensity: 0.35, roughness: 0.9 }),
    );
    planet.position.set(210, -70, -1400);
    group.add(planet);
    const halo = makeGlowSprite(0xff4a12, 600, 0.22, false);
    halo.position.copy(planet.position);
    group.add(halo);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(290, 380, 64),
      new THREE.MeshBasicMaterial({ color: 0xff8a3d, transparent: true, opacity: 0.15, side: THREE.DoubleSide }),
    );
    ring.position.copy(planet.position);
    ring.rotation.x = 1.15;
    group.add(ring);
  } else {
    const planet = new THREE.Mesh(
      new THREE.SphereGeometry(250, 24, 18),
      std(0x120b20, { emissive: 0x32135c, emissiveIntensity: 0.45, roughness: 0.95 }),
    );
    planet.position.set(0, -110, -1450);
    group.add(planet);
    const halo = makeGlowSprite(0x72ff5c, 580, 0.14, false);
    halo.position.copy(planet.position);
    group.add(halo);
  }
  return group;
}

export function buildEnvironment(level) {
  const group = new THREE.Group();
  const theme = level.theme;
  const hemi = new THREE.HemisphereLight(level.colors.ambient, 0x101820, theme === "city" || theme === "ice" ? 1.5 : 0.9);
  group.add(hemi);
  const dir = new THREE.DirectionalLight(level.colors.sun, theme === "city" || theme === "ice" ? 2.2 : 1.5);
  dir.position.set(-80, 140, 60);
  group.add(dir);
  const fill = new THREE.DirectionalLight(level.colors.accent, 0.55);
  fill.position.set(100, -40, -180);
  group.add(fill);

  if (theme === "city") buildCity(group, level);
  else if (theme === "asteroid") buildAsteroid(group, level);
  else if (theme === "ice") buildIce(group, level);
  else if (theme === "magma") buildMagma(group, level);
  else buildVenom(group, level);

  let stars = null;
  if (theme === "asteroid" || theme === "venom") {
    stars = addStars(group, theme === "venom" ? 1200 : 900, theme === "venom" ? 0xc7b3ff : 0xffe1c4, 1.6);
  } else if (theme === "magma") {
    stars = addStars(group, 500, 0xffb08a, 1.2);
  }

  let weather = null;
  if (theme === "ice") weather = new Weather(group, "snow", 0xffffff, 320);
  else if (theme === "magma") weather = new Weather(group, "ember", 0xff7a2f, 260);
  else if (theme === "asteroid") weather = new Weather(group, "dust", 0xffcda0, 180);
  else if (theme === "venom") weather = new Weather(group, "dust", 0x9dff76, 160);

  const backdrop = buildBackdrop(level);
  group.add(backdrop);

  return { group, backdrop, weather, stars };
}
