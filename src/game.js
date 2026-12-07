import * as THREE from "../vendor/three.module.js";
import { LEVELS, ENEMY_STATS } from "./data.js";
import {
  buildEnvironment,
  createPlayerShip,
  createEnemyMesh,
  createBossMesh,
  createPickupMesh,
  createPlayerLaser,
  createEnemyBolt,
  createMissileMesh,
  makeGlowSprite,
} from "./factories.js";
import { AudioManager } from "./audio.js";

const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
const damp = (current, target, speed, dt) => current + (target - current) * (1 - Math.exp(-speed * dt));

const STORAGE_KEY = "starwing-last-light-v1";
const UP = new THREE.Vector3(0, 1, 0);

function freshStats() {
  return {
    shotsFired: 0,
    shotsHit: 0,
    kills: 0,
    missilesFired: 0,
    powerups: 0,
    maxCombo: 0,
    time: 0,
    score: 0,
  };
}

function segmentSphereHit(a, b, center, radius) {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const abz = b.z - a.z;
  const acx = center.x - a.x;
  const acy = center.y - a.y;
  const acz = center.z - a.z;
  const ab2 = abx * abx + aby * aby + abz * abz;
  let t = ab2 > 0 ? (acx * abx + acy * aby + acz * abz) / ab2 : 0;
  t = clamp(t, 0, 1);
  const dx = a.x + abx * t - center.x;
  const dy = a.y + aby * t - center.y;
  const dz = a.z + abz * t - center.z;
  return dx * dx + dy * dy + dz * dz <= radius * radius;
}

function clearGroup(group) {
  const children = [...group.children];
  for (const child of children) {
    group.remove(child);
    disposeObject(child);
  }
}

function disposeObject(object) {
  object.traverse((obj) => {
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) mat.dispose();
    }
  });
}

class Game {
  constructor() {
    this.canvas = $("scene");
    this.ui = {
      screens: [...document.querySelectorAll(".screen")],
      menu: $("screen-menu"),
      missions: $("screen-missions"),
      briefing: $("screen-briefing"),
      pause: $("screen-pause"),
      results: $("screen-results"),
      gameover: $("screen-gameover"),
      controls: $("screen-controls"),
      loading: $("screen-loading"),
      hud: $("hud"),
      hudCode: $("hud-code"),
      hudName: $("hud-name"),
      progressFill: $("hud-progress-fill"),
      progressText: $("hud-progress-text"),
      hudScore: $("hud-score"),
      hudCombo: $("hud-combo"),
      shieldFill: $("shield-fill"),
      shieldValue: $("shield-value"),
      lives: $("lives"),
      missileFill: $("missile-fill"),
      missileLabel: $("missile-label"),
      overdrive: $("overdrive-indicator"),
      speedFill: $("speed-fill"),
      speedValue: $("speed-value"),
      bossBar: $("boss-bar"),
      bossFill: $("boss-fill"),
      bossName: $("boss-name"),
      bossSub: $("boss-sub"),
      reticle: $("reticle"),
      lockBox: $("lock-box"),
      lockLabel: $("lock-label"),
      toast: $("toast"),
      toastTitle: $("toast-title"),
      toastSub: $("toast-sub"),
      warning: $("warning"),
      warningTitle: $("warning-title"),
      warningSub: $("warning-sub"),
      banner: $("mission-banner"),
      bannerCode: $("banner-code"),
      bannerName: $("banner-name"),
      bannerSub: $("banner-sub"),
      damage: $("damage-overlay"),
      hitmarker: $("hitmarker"),
      floaters: $("floaters"),
      muteBtn: $("mute-btn"),
      menuHighscore: $("menu-highscore"),
      missionGrid: $("mission-grid"),
      briefCode: $("brief-code"),
      briefName: $("brief-name"),
      briefSector: $("brief-sector"),
      briefTagline: $("brief-tagline"),
      briefText: $("brief-text"),
      briefThreat: $("brief-threat"),
      briefBoss: $("brief-boss"),
      briefRoute: $("brief-route"),
      resKicker: $("res-kicker"),
      resTitle: $("res-title"),
      resSub: $("res-sub"),
      resRank: $("res-rank"),
      resScore: $("res-score"),
      resKills: $("res-kills"),
      resAcc: $("res-acc"),
      resTime: $("res-time"),
      resBonus: $("res-bonus"),
      resNext: $("btn-next"),
      goScore: $("go-score"),
      goLevel: $("go-level"),
    };

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.1, 2600);
    this.camera.position.set(0, 6, 20);

    this.environmentGroup = new THREE.Group();
    this.enemyGroup = new THREE.Group();
    this.projectileGroup = new THREE.Group();
    this.pickupGroup = new THREE.Group();
    this.effectGroup = new THREE.Group();
    this.scene.add(this.environmentGroup, this.enemyGroup, this.projectileGroup, this.pickupGroup, this.effectGroup);

    this.playerShip = createPlayerShip();
    this.scene.add(this.playerShip);

    this.audio = new AudioManager();
    this.clock = new THREE.Clock();
    this.elapsed = 0;
    this.state = "loading";
    this.levelIndex = 0;
    this.level = LEVELS[0];
    this.currentBriefingIndex = 0;
    this.controlsReturn = "menu";
    this.resultsFinal = false;

    this.enemies = [];
    this.playerBolts = [];
    this.enemyBolts = [];
    this.missiles = [];
    this.pickups = [];
    this.effects = [];
    this.rings = [];
    this.boss = null;
    this.env = null;
    this.lockTarget = null;
    this.lastLockId = null;

    this.mouse = { x: 0, y: 0 };
    this.keys = new Set();
    this.keyFire = false;
    this.pointerFire = false;
    this.lastLeftTap = -1000;
    this.lastRightTap = -1000;
    this.muted = false;
    this.lastLives = -1;
    this.engineAudioTimer = 0;

    this.progress = this.loadProgress();
    this.muted = !!this.progress.muted;
    this.audio.setMuted(this.muted);
    this.updateMuteButton();

    this.bindUI();
    this.bindInput();
    this.resize();

    this.prepareLevel(0);
    this.state = "menu";
    this.updateMenuStats();
    this.showScreen("menu");
    this.startLoop();
  }

  loadProgress() {
    const fallback = { completed: Array(LEVELS.length).fill(false), highScore: 0, muted: false };
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (!saved || typeof saved !== "object") return fallback;
      return {
        completed: Array.from({ length: LEVELS.length }, (_, i) => !!(saved.completed && saved.completed[i])),
        highScore: Number(saved.highScore) || 0,
        muted: !!saved.muted,
      };
    } catch {
      return fallback;
    }
  }

  saveProgress() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.progress));
    } catch {
      // Storage can be unavailable in private browsing.
    }
  }

  updateMenuStats() {
    this.ui.menuHighscore.textContent = String(this.progress.highScore || 0).padStart(7, "0");
    const next = this.progress.completed.findIndex((done) => !done);
    const target = LEVELS[next === -1 ? 0 : next];
    const campaignTag = document.querySelector("#btn-campaign small");
    if (campaignTag && target) campaignTag.textContent = `MISSION ${target.code}`;
  }

  updateMuteButton() {
    this.ui.muteBtn.textContent = this.muted ? "AUDIO OFF" : "AUDIO ON";
    this.ui.muteBtn.classList.toggle("muted", this.muted);
    this.ui.muteBtn.setAttribute("aria-label", this.muted ? "Unmute audio" : "Mute audio");
  }

  updateAccent(level) {
    document.documentElement.style.setProperty("--accent", level.colors.accent);
    document.documentElement.style.setProperty("--accent-2", level.colors.accent2);
  }

  bindUI() {
    $("btn-campaign").addEventListener("click", () => {
      this.audio.init();
      const next = this.progress.completed.findIndex((done) => !done);
      this.showBriefing(next === -1 ? 0 : next);
    });
    $("btn-select").addEventListener("click", () => this.showMissionSelect());
    $("btn-controls").addEventListener("click", () => this.showControls("menu"));
    $("btn-missions-back").addEventListener("click", () => this.returnToTitle());
    $("btn-launch").addEventListener("click", () => {
      this.audio.init();
      this.startMission(this.currentBriefingIndex);
    });
    $("btn-brief-back").addEventListener("click", () => this.showMissionSelect());
    $("btn-resume").addEventListener("click", () => this.resume());
    $("btn-restart").addEventListener("click", () => this.startMission(this.levelIndex));
    $("btn-pause-controls").addEventListener("click", () => this.showControls("pause"));
    $("btn-abort").addEventListener("click", () => this.returnToTitle());
    $("btn-controls-back").addEventListener("click", () => this.backFromControls());
    $("btn-next").addEventListener("click", () => {
      if (this.resultsFinal) this.returnToTitle();
      else this.showBriefing(this.levelIndex + 1);
    });
    $("btn-results-replay").addEventListener("click", () => this.startMission(this.levelIndex));
    $("btn-results-menu").addEventListener("click", () => this.showMissionSelect());
    $("btn-go-retry").addEventListener("click", () => this.startMission(this.levelIndex));
    $("btn-go-menu").addEventListener("click", () => this.returnToTitle());
    this.ui.muteBtn.addEventListener("click", () => this.toggleMute());

    this.ui.missionGrid.addEventListener("click", (e) => {
      const card = e.target.closest("[data-level]");
      if (!card) return;
      const index = Number(card.dataset.level);
      if (Number.isFinite(index)) this.showBriefing(index);
    });
  }

  bindInput() {
    window.addEventListener("pointermove", (e) => {
      this.mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
      this.mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
    });

    window.addEventListener("pointerdown", (e) => {
      this.audio.init();
      if (e.target && typeof e.target.closest === "function" && e.target.closest("button")) return;
      if (this.state !== "playing") return;
      if (e.button === 0) this.pointerFire = true;
      if (e.button === 2) {
        e.preventDefault();
        this.fireMissile();
      }
    });

    window.addEventListener("pointerup", (e) => {
      if (e.button === 0) this.pointerFire = false;
    });

    window.addEventListener("contextmenu", (e) => e.preventDefault());

    window.addEventListener("keydown", (e) => {
      this.audio.init();
      if (this.state === "playing" && ["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) {
        e.preventDefault();
      }
      if (e.repeat) return;

      if (e.code === "Escape" || e.code === "KeyP") {
        if (!this.ui.controls.classList.contains("hidden")) {
          this.backFromControls();
          return;
        }
        if (this.state === "playing") this.pause();
        else if (this.state === "paused") this.resume();
        else if (this.state === "controls") this.backFromControls();
        else if (this.state === "briefing") this.showMissionSelect();
        else if (this.state === "missions" || this.state === "menu") this.returnToTitle();
        else if (this.state === "gameover") this.returnToTitle();
        return;
      }

      if (e.code === "KeyM") {
        this.toggleMute();
        return;
      }

      if (this.state !== "playing") return;
      this.keys.add(e.code);

      if (e.code === "Space") this.keyFire = true;
      if (e.code === "KeyF") this.fireMissile();

      const now = performance.now();
      if (e.code === "KeyA" || e.code === "ArrowLeft") {
        if (now - this.lastLeftTap < 290) this.triggerBarrelRoll();
        this.lastLeftTap = now;
      }
      if (e.code === "KeyD" || e.code === "ArrowRight") {
        if (now - this.lastRightTap < 290) this.triggerBarrelRoll();
        this.lastRightTap = now;
      }
    });

    window.addEventListener("keyup", (e) => {
      this.keys.delete(e.code);
      if (e.code === "Space") this.keyFire = false;
    });

    window.addEventListener("blur", () => {
      this.keys.clear();
      this.keyFire = false;
      this.pointerFire = false;
      if (this.state === "playing") this.pause();
    });

    document.addEventListener("visibilitychange", () => {
      if (document.hidden && this.state === "playing") this.pause();
    });

    window.addEventListener("resize", () => this.resize());
  }

  resize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  toggleMute() {
    this.muted = !this.muted;
    this.progress.muted = this.muted;
    this.audio.setMuted(this.muted);
    this.updateMuteButton();
    this.saveProgress();
  }

  showScreen(name) {
    const map = {
      menu: this.ui.menu,
      missions: this.ui.missions,
      briefing: this.ui.briefing,
      pause: this.ui.pause,
      results: this.ui.results,
      gameover: this.ui.gameover,
      controls: this.ui.controls,
    };
    for (const screen of this.ui.screens) {
      if (screen !== this.ui.loading) screen.classList.add("hidden");
    }
    if (map[name]) map[name].classList.remove("hidden");
    if (name !== "controls") this.controlsReturn = name;
  }

  hideScreens() {
    for (const screen of this.ui.screens) screen.classList.add("hidden");
  }

  setHudVisible(visible) {
    this.ui.hud.classList.toggle("hidden", !visible);
  }

  showMissionSelect() {
    this.state = "missions";
    this.audio.stopEngine();
    this.setHudVisible(false);
    document.body.classList.remove("playing");
    this.buildMissionCards();
    this.showScreen("missions");
  }

  showBriefing(index) {
    this.currentBriefingIndex = clamp(index, 0, LEVELS.length - 1);
    this.prepareLevel(this.currentBriefingIndex);
    this.state = "briefing";
    const level = this.level;
    this.audio.stopEngine();
    this.setHudVisible(false);
    document.body.classList.remove("playing");
    this.ui.briefCode.textContent = `MISSION ${level.code}`;
    this.ui.briefName.textContent = level.name;
    this.ui.briefSector.textContent = level.sector;
    this.ui.briefTagline.textContent = level.tagline;
    this.ui.briefText.textContent = level.brief;
    this.ui.briefThreat.textContent = level.threat;
    this.ui.briefBoss.textContent = `${level.boss.name} // ${level.boss.subtitle}`;
    this.ui.briefRoute.textContent = `${level.code} / ${String(LEVELS.length).padStart(2, "0")}`;
    this.showScreen("briefing");
  }

  startMission(index) {
    this.prepareLevel(index);
    this.state = "playing";
    this.phase = "approach";
    this.stats = freshStats();
    this.score = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.missionTime = 0;
    this.introTimer = 2.6;
    this.spawnTimer = 1.4;
    this.gameOverTimer = 0;
    this.player.invuln = 3;
    this.player.lastDamage = 99;
    this.mouse.x = 0;
    this.mouse.y = 0;
    this.keyFire = false;
    this.pointerFire = false;
    this.lastLockId = null;
    this.lockTarget = null;
    this.ui.bossBar.classList.add("hidden");
    this.ui.bannerCode.textContent = `MISSION ${this.level.code}`;
    this.ui.bannerName.textContent = this.level.name;
    this.ui.bannerSub.textContent = this.level.sector;
    this.bannerTime = 3.2;
    this.toastTime = 0;
    this.warningTime = 0;
    this.hideScreens();
    this.setHudVisible(true);
    document.body.classList.add("playing");
    this.audio.init();
    this.audio.setMuted(this.muted);
    this.audio.startEngine();
    this.updateAccent(this.level);
    this.lastLives = -1;
  }

  prepareLevel(index) {
    this.clearWorld();
    this.levelIndex = clamp(index, 0, LEVELS.length - 1);
    this.level = LEVELS[this.levelIndex];
    this.updateAccent(this.level);
    this.scene.background = new THREE.Color(this.level.colors.sky);
    this.scene.fog = new THREE.Fog(
      this.level.colors.fog,
      this.level.colors.fogNear,
      this.level.colors.fogFar,
    );
    this.env = buildEnvironment(this.level);
    this.environmentGroup.add(this.env.group);

    this.player = {
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      speed: 0,
      shield: 100,
      maxShield: 100,
      lives: 3,
      dead: false,
      respawnTimer: 0,
      invuln: 3,
      lastDamage: 99,
      rollTime: 0,
      rollDuration: 0.72,
      rollCooldown: 0,
      rapidTimer: 0,
      missileCooldown: 0,
      fireTimer: 0,
    };
    this.playerShip.position.set(0, 0, 0);
    this.playerShip.rotation.set(0, 0, 0);
    this.playerShip.visible = true;
    this.playerShip.userData.shield.material.opacity = 0;
    this.playerShip.userData.flames.forEach((f) => f.scale.setScalar(1.8));
    this.camera.position.set(0, 6, 20);
    this.camera.lookAt(0, 1, -50);
    this.phase = "approach";
    this.missionProgress = 0;
    this.score = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.stats = freshStats();
    this.boss = null;
    this.lockTarget = null;
    this.spawnTimer = 0;
    this.introTimer = 0;
    this.gameOverTimer = 0;
    this.damageFlash = 0;
    this.cameraShake = 0;
    this.bannerTime = 0;
    this.toastTime = 0;
    this.warningTime = 0;
    this.ui.bossBar.classList.add("hidden");
    this.ui.damage.style.opacity = "0";
    this.ui.warning.classList.remove("active");
    this.ui.banner.classList.remove("active");
    this.ui.toast.classList.remove("active");
    this.ui.floaters.innerHTML = "";
  }

  clearWorld() {
    for (const group of [
      this.environmentGroup,
      this.enemyGroup,
      this.projectileGroup,
      this.pickupGroup,
      this.effectGroup,
    ]) {
      clearGroup(group);
    }
    this.enemies.length = 0;
    this.playerBolts.length = 0;
    this.enemyBolts.length = 0;
    this.missiles.length = 0;
    this.pickups.length = 0;
    this.effects.length = 0;
    this.rings.length = 0;
    this.boss = null;
    this.env = null;
    this.lockTarget = null;
  }

  buildMissionCards() {
    this.ui.missionGrid.innerHTML = LEVELS.map((level, index) => {
      const done = this.progress.completed[index];
      const sector = level.sector.split("//")[1]?.trim() || level.sector;
      return `
        <button class="mission-card ${done ? "complete" : ""}" data-level="${index}" style="--mission-accent:${level.colors.accent}">
          <span class="mission-card-glow"></span>
          <span class="mission-card-top">
            <span class="mission-code">${level.code}</span>
            <span class="mission-threat">${level.threat}</span>
          </span>
          <span class="mission-planet" aria-hidden="true"></span>
          <span class="mission-name">${level.name}</span>
          <span class="mission-tagline">${level.tagline}</span>
          <span class="mission-card-foot">
            <span>${sector}</span>
            <span class="mission-status">${done ? "CLEARED" : "READY"}</span>
          </span>
        </button>`;
    }).join("");
  }

  pause() {
    if (this.state !== "playing") return;
    this.state = "paused";
    this.keyFire = false;
    this.pointerFire = false;
    this.audio.stopEngine();
    document.body.classList.remove("playing");
    this.showScreen("pause");
  }

  resume() {
    if (this.state !== "paused") return;
    this.state = "playing";
    this.hideScreens();
    document.body.classList.add("playing");
    this.audio.startEngine();
  }

  showControls(from) {
    this.controlsReturn = from;
    this.showScreen("controls");
    this.state = from === "pause" ? "paused" : this.state;
  }

  backFromControls() {
    if (this.controlsReturn === "pause") {
      this.state = "paused";
      this.showScreen("pause");
    } else {
      this.state = "menu";
      this.showScreen("menu");
    }
  }

  returnToTitle() {
    this.audio.stopEngine();
    this.prepareLevel(0);
    this.state = "menu";
    this.setHudVisible(false);
    document.body.classList.remove("playing");
    this.updateMenuStats();
    this.showScreen("menu");
  }

  startLoop() {
    window.STARWING = this;
    let firstFrame = true;
    const loop = () => {
      requestAnimationFrame(loop);
      const dt = Math.min(this.clock.getDelta(), 0.05);
      this.elapsed += dt;
      this.update(dt);
      this.renderer.render(this.scene, this.camera);
      if (firstFrame) {
        firstFrame = false;
        this.ui.loading.classList.add("hidden");
      }
    };
    requestAnimationFrame(loop);
  }

  update(dt) {
    if (this.state !== "paused") this.updateTimers(dt);

    if (this.state === "playing") this.updateGameplay(dt);
    else if (this.state === "menu" || this.state === "briefing" || this.state === "missions") this.updatePreview(dt);
    else if (this.state === "levelComplete" || this.state === "gameover") this.updateOutro(dt);

    if (this.state !== "paused") {
      this.updateEnvironment(dt);
      this.updateEffects(dt);
    }
    if (this.state === "playing") this.updateCamera(dt);
    this.updateHud(dt);
    this.updateReticle();
  }

  updateTimers(dt) {
    this.bannerTime = Math.max(0, (this.bannerTime || 0) - dt);
    this.toastTime = Math.max(0, (this.toastTime || 0) - dt);
    this.warningTime = Math.max(0, (this.warningTime || 0) - dt);
    this.damageFlash = Math.max(0, (this.damageFlash || 0) - dt * 2.1);
    this.cameraShake *= Math.exp(-dt * 3.7);
    if (this.ui.damage) this.ui.damage.style.opacity = String(Math.min(0.72, this.damageFlash * 0.7));
  }

  updatePreview(dt) {
    if (!this.player) return;
    this.playerShip.visible = true;
    const t = this.elapsed;
    this.playerShip.position.set(0, Math.sin(t * 0.9) * 0.28, 0);
    this.playerShip.rotation.set(Math.sin(t * 0.7) * 0.03, Math.sin(t * 0.33) * 0.08, Math.sin(t * 0.62) * 0.15);
    this.playerShip.userData.shield.material.opacity = 0;
    const flamePulse = 1.8 + Math.sin(t * 9) * 0.2;
    this.playerShip.userData.flames.forEach((f, i) => f.scale.setScalar(flamePulse + i * 0.12));
    const a = t * 0.15;
    this.camera.position.set(Math.sin(a) * 22, 6.8 + Math.sin(a * 0.7) * 1.4, 17 + Math.cos(a) * 6);
    this.camera.lookAt(0, 1.2, -42);
    this.camera.fov = damp(this.camera.fov, 66, 2, dt);
    this.camera.updateProjectionMatrix();
  }

  updateOutro(dt) {
    if (!this.player) return;
    const p = this.player;
    const a = this.elapsed * 0.11;
    this.camera.position.set(p.x + Math.sin(a) * 26, p.y + 9.5, p.z + 19 + Math.cos(a) * 8);
    this.camera.lookAt(p.x, p.y + 1, p.z - 45);
    this.camera.fov = damp(this.camera.fov, 66, 2, dt);
    this.camera.updateProjectionMatrix();
    if (!p.dead) {
      this.playerShip.position.set(p.x, p.y + Math.sin(this.elapsed * 1.6) * 0.12, p.z);
      this.playerShip.rotation.z = Math.sin(this.elapsed * 0.8) * 0.08;
      this.playerShip.rotation.x = Math.sin(this.elapsed * 0.55) * 0.04;
    }
  }

  updateCamera(dt) {
    const p = this.player;
    if (!p) return;
    const shake = this.cameraShake || 0;
    const target = new THREE.Vector3(
      p.x * 0.55 + rand(-1, 1) * shake,
      p.y * 0.55 + 5.4 + rand(-1, 1) * shake,
      p.z + 18.5 + rand(-1, 1) * shake * 0.5,
    );
    this.camera.position.lerp(target, 1 - Math.exp(-dt * 6.5));
    const look = new THREE.Vector3(p.x * 0.46, p.y * 0.46 + 1, p.z - 62);
    this.camera.lookAt(look);
    this.camera.rotation.z += -clamp(p.vx * 0.00055, -0.075, 0.075);
    const speedRatio = clamp(p.speed / (this.level.baseSpeed * 1.25), 0, 1.5);
    const targetFov = 68 + speedRatio * 6;
    this.camera.fov = damp(this.camera.fov, targetFov, 3.2, dt);
    this.camera.updateProjectionMatrix();
  }

  updateEnvironment(dt) {
    if (!this.env || !this.player) return;
    this.env.backdrop.position.z = this.player.z;
    if (this.env.stars) {
      this.env.stars.position.z = this.player.z;
      this.env.stars.rotation.z += dt * 0.0015;
    }
    if (this.env.weather) this.env.weather.update(this.player, dt);
  }

  updateGameplay(dt) {
    this.missionTime += dt;
    this.stats.time = this.missionTime;
    this.introTimer = Math.max(0, this.introTimer - dt);
    this.updatePlayerStatus(dt);
    this.updatePlayerMovement(dt);

    if (this.phase === "approach" && this.missionProgress >= this.level.bossAt) {
      this.startBoss();
    }
    if (this.phase === "bossIntro") this.updateBossEntrance(dt);
    else if (this.phase === "boss") this.updateBoss(dt);
    else if (this.phase === "bossDeath") this.updateBossDeath(dt);

    if (!this.player.dead && this.state === "playing") {
      if ((this.keyFire || this.pointerFire) && this.player.fireTimer <= 0 && this.introTimer < 2.15) {
        this.firePrimary();
      }
    }

    this.updateEnemies(dt);
    this.updatePlayerBolts(dt);
    this.updateEnemyBolts(dt);
    this.updateMissiles(dt);
    this.updatePickups(dt);
    if (this.phase === "approach") this.updateSpawner(dt);
    this.updateLockTarget();
    this.updateEngineAudio(dt);

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }
  }

  updatePlayerStatus(dt) {
    const p = this.player;
    p.invuln = Math.max(0, p.invuln - dt);
    p.rollCooldown = Math.max(0, p.rollCooldown - dt);
    p.rapidTimer = Math.max(0, p.rapidTimer - dt);
    p.missileCooldown = Math.max(0, p.missileCooldown - dt);
    p.fireTimer = Math.max(0, p.fireTimer - dt);
    p.lastDamage += dt;
    if (p.rollTime > 0) p.rollTime = Math.max(0, p.rollTime - dt);
    if (!p.dead && p.lastDamage > 4.8 && p.shield < p.maxShield) {
      p.shield = Math.min(p.maxShield, p.shield + 9 * dt);
    }

    if (p.dead) {
      if (p.lives > 0) {
        p.respawnTimer -= dt;
        if (p.respawnTimer <= 0 && this.state === "playing") this.respawnPlayer();
      } else {
        this.gameOverTimer -= dt;
        if (this.gameOverTimer <= 0 && this.state === "playing") this.gameOver();
      }
    }
  }

  updatePlayerMovement(dt) {
    const p = this.player;
    if (p.dead) {
      this.playerShip.visible = false;
      p.speed = damp(p.speed, 0, 5, dt);
      return;
    }
    this.playerShip.visible = true;

    const kx =
      (this.keys.has("KeyD") || this.keys.has("ArrowRight") ? 1 : 0) -
      (this.keys.has("KeyA") || this.keys.has("ArrowLeft") ? 1 : 0);
    const ky =
      (this.keys.has("KeyW") || this.keys.has("ArrowUp") ? 1 : 0) -
      (this.keys.has("KeyS") || this.keys.has("ArrowDown") ? 1 : 0);
    const targetX = clamp(this.mouse.x * 46 + kx * 27, -55, 55);
    const targetY = clamp(this.mouse.y * 25 + ky * 19, -25, 25);
    const prevX = p.x;
    const prevY = p.y;
    p.x = damp(p.x, targetX, 7.2, dt);
    p.y = damp(p.y, targetY, 7.2, dt);
    p.vx = (p.x - prevX) / Math.max(dt, 0.001);
    p.vy = (p.y - prevY) / Math.max(dt, 0.001);

    let targetSpeed = 0;
    if (this.phase === "approach") {
      targetSpeed = this.level.baseSpeed;
      if (this.keys.has("ShiftLeft") || this.keys.has("ShiftRight")) targetSpeed *= 1.5;
      if (this.keys.has("ControlLeft") || this.keys.has("ControlRight")) targetSpeed *= 0.55;
    }
    p.speed = damp(p.speed, targetSpeed, 2.8, dt);
    p.z -= p.speed * dt;
    if (this.phase === "approach") {
      this.missionProgress = clamp(-p.z / this.level.length, 0, 1);
    }

    const bob = Math.sin(this.elapsed * 3.2) * 0.12;
    this.playerShip.position.set(p.x, p.y + bob, p.z);
    const roll = p.rollTime > 0 ? (1 - p.rollTime / p.rollDuration) * Math.PI * 2 : 0;
    this.playerShip.rotation.z = clamp(-p.vx * 0.016, -0.62, 0.62) + roll;
    this.playerShip.rotation.x = clamp(p.vy * 0.012, -0.34, 0.34);
    this.playerShip.rotation.y = clamp(-p.vx * 0.0025, -0.14, 0.14);

    const flameBoost = clamp(p.speed / (this.level.baseSpeed * 1.2), 0, 1.6);
    this.playerShip.userData.flames.forEach((f, i) => {
      f.scale.setScalar(1.55 + flameBoost * 1.45 + Math.sin(this.elapsed * 17 + i * 2) * 0.18);
      f.material.opacity = 0.55 + flameBoost * 0.35;
    });
    const shieldMat = this.playerShip.userData.shield.material;
    shieldMat.opacity = p.invuln > 0 ? 0.055 + Math.sin(this.elapsed * 12) * 0.018 : p.rollTime > 0 ? 0.17 : 0;
  }

  updateEngineAudio(dt) {
    this.engineAudioTimer -= dt;
    if (this.engineAudioTimer > 0) return;
    this.engineAudioTimer = 0.09;
    this.audio.setEngineSpeed(clamp(this.player.speed / (this.level.baseSpeed * 1.35), 0, 1.25));
  }

  getAimPoint() {
    const ndc = new THREE.Vector3(this.mouse.x, this.mouse.y, 0.5);
    ndc.unproject(this.camera);
    const dir = ndc.sub(this.camera.position).normalize();
    return this.camera.position.clone().addScaledVector(dir, 260);
  }

  firePrimary() {
    const p = this.player;
    const rapid = p.rapidTimer > 0;
    const interval = rapid ? 0.075 : 0.135;
    const target = this.getAimPoint();
    const offsets = this.playerShip.userData.gunOffsets;
    for (const offset of offsets) {
      const origin = this.playerShip.localToWorld(offset.clone());
      const dir = target.clone().sub(origin).normalize();
      const mesh = createPlayerLaser();
      mesh.position.copy(origin);
      mesh.lookAt(origin.clone().add(dir));
      this.projectileGroup.add(mesh);
      this.playerBolts.push({
        mesh,
        dir,
        speed: 560,
        life: 1.5,
        radius: 0.55,
        damage: rapid ? 8 : 9,
        prev: origin.clone(),
      });
      this.stats.shotsFired++;
      this.spawnMuzzle(origin, rapid ? 0xffd35c : 0x79f4ff, rapid ? 1.3 : 1.0);
    }
    p.fireTimer = interval;
    this.audio.shoot();
  }

  fireMissile() {
    if (this.state !== "playing" || this.player.dead || this.player.missileCooldown > 0 || this.introTimer > 2.3) return;
    const target = this.lockTarget || this.findNearestTarget();
    if (!target) {
      this.showToast("NO LOCK", "CENTER THE RETICLE ON A TARGET", 0.8);
      this.audio.tone({ freq: 180, endFreq: 120, dur: 0.1, type: "square", gain: 0.02 });
      return;
    }
    this.player.missileCooldown = 3.2;
    const mesh = createMissileMesh();
    mesh.position.set(this.player.x, this.player.y - 0.25, this.player.z - 3);
    mesh.lookAt(target.group.position);
    this.projectileGroup.add(mesh);
    this.missiles.push({
      mesh,
      target,
      dir: target.group.position.clone().sub(mesh.position).normalize(),
      speed: 235,
      life: 5,
      damage: 180,
      trailTimer: 0,
      prev: mesh.position.clone(),
    });
    this.stats.missilesFired++;
    this.audio.missile();
    this.showToast("MISSILE AWAY", target.label || "TARGET", 0.75);
  }

  triggerBarrelRoll() {
    const p = this.player;
    if (this.state !== "playing" || p.dead || p.rollCooldown > 0 || p.rollTime > 0) return;
    p.rollTime = p.rollDuration;
    p.rollCooldown = 1.35;
    this.audio.roll();
    this.spawnShockwave(new THREE.Vector3(p.x, p.y, p.z), 0x6ff5ff, 13);
  }

  findNearestTarget() {
    let best = null;
    let bestDist = 520;
    for (const enemy of this.enemies) {
      if (enemy.dead) continue;
      const d = enemy.group.position.distanceTo(new THREE.Vector3(this.player.x, this.player.y, this.player.z));
      if (enemy.group.position.z < this.player.z - 15 && d < bestDist) {
        best = enemy;
        bestDist = d;
      }
    }
    if (this.boss && this.phase === "boss") {
      const d = this.boss.group.position.distanceTo(new THREE.Vector3(this.player.x, this.player.y, this.player.z));
      if (d < bestDist) best = this.boss;
    }
    return best;
  }

  updateLockTarget() {
    if (this.state !== "playing" || this.player.dead) {
      this.lockTarget = null;
      return;
    }
    let best = null;
    let bestScore = Infinity;
    const candidates = [...this.enemies];
    if (this.boss && this.phase === "boss") candidates.push(this.boss);
    for (const target of candidates) {
      if (!target || target.dead || !target.group) continue;
      const world = target.group.position;
      if (world.z > this.player.z - 20) continue;
      const projected = world.clone().project(this.camera);
      if (projected.z < -1 || projected.z > 1) continue;
      const dx = projected.x - this.mouse.x;
      const dy = projected.y - this.mouse.y;
      const screenDist = Math.hypot(dx, dy);
      if (screenDist > 0.62) continue;
      const worldDist = world.distanceTo(new THREE.Vector3(this.player.x, this.player.y, this.player.z));
      if (worldDist > 560) continue;
      const score = screenDist * 2 + worldDist / 900;
      if (score < bestScore) {
        best = target;
        bestScore = score;
      }
    }
    this.lockTarget = best;
    if (best && best.group.uuid !== this.lastLockId) {
      this.audio.lock();
      this.lastLockId = best.group.uuid;
    }
    if (!best) this.lastLockId = null;
  }

  updateSpawner(dt) {
    if (this.phase !== "approach" || this.player.dead || this.introTimer > 1.9) return;
    this.spawnTimer -= dt;
    if (this.spawnTimer > 0) return;
    if (this.enemies.length < 22) this.spawnWave();
    const base = (1.55 - this.missionProgress * 0.7) / (0.92 + this.level.difficulty * 0.23);
    this.spawnTimer = base * rand(0.72, 1.3);
  }

  spawnWave() {
    const weights = this.level.enemyWeights;
    const type = this.pickWeighted(weights);
    const side = Math.random() < 0.5 ? -1 : 1;
    if (type === "turret") {
      const count = Math.random() < 0.3 ? 2 : 1;
      for (let i = 0; i < count; i++) {
        const pos = new THREE.Vector3(
          side * (34 + rand(0, 14)),
          rand(-16, 20),
          this.player.z - (330 + rand(0, 80) + i * 45),
        );
        this.spawnEnemy("turret", pos, { relativeZ: 330 + rand(0, 80) + i * 45 });
      }
      return;
    }
    if (type === "mine") {
      const count = 2 + Math.floor(rand(0, 2));
      for (let i = 0; i < count; i++) {
        const pos = new THREE.Vector3(
          side * (18 + rand(0, 22)) + rand(-5, 5),
          rand(-18, 18),
          this.player.z - (440 + rand(0, 120) + i * 30),
        );
        this.spawnEnemy("mine", pos);
      }
      return;
    }
    if (type === "asteroid") {
      const count = Math.random() < 0.35 ? 2 : 1;
      for (let i = 0; i < count; i++) {
        const pos = new THREE.Vector3(
          side * (28 + rand(0, 40)),
          rand(-24, 24),
          this.player.z - (610 + rand(0, 140) + i * 60),
        );
        this.spawnEnemy("asteroid", pos);
      }
      return;
    }

    const count = type === "elite" ? (Math.random() < 0.35 ? 2 : 1) : Math.random() < 0.62 ? 3 : 1;
    const baseX = side * (20 + rand(0, 35));
    const baseY = rand(-18, 18);
    const baseZ = this.player.z - (500 + rand(0, 170));
    for (let i = 0; i < count; i++) {
      const pos = new THREE.Vector3(
        clamp(baseX + (i - (count - 1) / 2) * 12, -54, 54),
        clamp(baseY + (i % 2 === 0 ? -5 : 6), -24, 24),
        baseZ - i * 24,
      );
      this.spawnEnemy(type, pos);
    }
  }

  pickWeighted(weights) {
    let total = 0;
    for (const value of Object.values(weights)) total += value;
    let roll = Math.random() * total;
    for (const [key, value] of Object.entries(weights)) {
      roll -= value;
      if (roll <= 0) return key;
    }
    return Object.keys(weights)[0];
  }

  spawnEnemy(type, position, opts = {}) {
    const stats = ENEMY_STATS[type];
    if (!stats) return null;
    const group = createEnemyMesh(type, this.level);
    group.position.copy(position);
    if (type !== "mine" && type !== "asteroid") {
      group.lookAt(this.player.x, this.player.y, this.player.z);
    }
    this.enemyGroup.add(group);
    const hp = stats.hp * (0.9 + this.level.difficulty * 0.2) * (opts.hpScale || 1);
    const enemy = {
      type,
      group,
      stats,
      hp,
      maxHp: hp,
      radius: stats.radius,
      age: 0,
      phase: rand(0, Math.PI * 2),
      baseX: position.x,
      baseY: position.y,
      relativeZ: opts.relativeZ || null,
      fireTimer: stats.fireRate * rand(0.5, 1.2),
      dead: false,
      core: group.userData.core || null,
      label: stats.label,
      isBoss: false,
      summoned: !!opts.summoned,
    };
    this.enemies.push(enemy);
    return enemy;
  }

  respawnPlayer() {
    if (this.state !== "playing") return;
    const p = this.player;
    p.dead = false;
    p.respawnTimer = 0;
    p.shield = p.maxShield;
    p.invuln = 3;
    p.lastDamage = 99;
    p.speed = 0;
    p.x = 0;
    p.y = 0;
    p.vx = 0;
    p.vy = 0;
    this.playerShip.visible = true;
    this.playerShip.position.set(p.x, p.y, p.z);
    for (let i = this.enemyBolts.length - 1; i >= 0; i--) this.removeEnemyBolt(i);
    this.audio.powerup();
    this.showToast("ARWING ONLINE", "SHIELD RESTORED // STAY SHARP", 1.4);
  }

  updateEnemies(dt) {
    const playerPos = new THREE.Vector3(this.player.x, this.player.y, this.player.z);
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const enemy = this.enemies[i];
      if (!enemy || enemy.dead) continue;
      enemy.age += dt;
      enemy.hitFlash = Math.max(0, (enemy.hitFlash || 0) - dt * 5);

      if (enemy.type === "turret") {
        const rel = enemy.relativeZ || 330;
        enemy.group.position.z = this.player.z - rel;
        enemy.group.position.x = enemy.baseX + Math.sin(enemy.age * 0.7 + enemy.phase) * 6;
        enemy.group.position.y = enemy.baseY + Math.cos(enemy.age * 0.9 + enemy.phase) * 2.5;
        enemy.group.lookAt(playerPos);
      } else if (enemy.type === "mine") {
        enemy.group.position.z += (enemy.stats.speed + this.player.speed * 0.36) * dt;
        enemy.group.position.x += (this.player.x - enemy.group.position.x) * dt * 0.26;
        enemy.group.position.y += (this.player.y - enemy.group.position.y) * dt * 0.2;
        enemy.group.rotation.x += dt * 0.8;
        enemy.group.rotation.y += dt * 0.55;
      } else if (enemy.type === "asteroid") {
        enemy.group.rotation.x += dt * 0.24;
        enemy.group.rotation.y += dt * 0.17;
      } else {
        enemy.group.position.z += (enemy.stats.speed + this.player.speed * 0.22) * dt;
        enemy.group.position.x =
          enemy.baseX + Math.sin(enemy.age * enemy.stats.wobble + enemy.phase) * enemy.stats.wobbleAmp;
        enemy.group.position.y =
          enemy.baseY + Math.cos(enemy.age * enemy.stats.wobble * 0.8 + enemy.phase) * 4.5;
        enemy.group.lookAt(playerPos);
      }

      if (enemy.core && enemy.type !== "asteroid") {
        const pulse = 1 + Math.sin(enemy.age * 6 + enemy.phase) * 0.1 + enemy.hitFlash * 0.8;
        enemy.core.scale.setScalar(pulse);
        if (enemy.core.material && enemy.core.material.emissiveIntensity !== undefined) {
          enemy.core.material.emissiveIntensity = 1.7 + enemy.hitFlash * 8;
        }
      }

      if (enemy.fireTimer > 0) enemy.fireTimer -= dt;
      const dist = enemy.group.position.distanceTo(playerPos);
      if (
        enemy.fireTimer <= 0 &&
        enemy.stats.fireRate < 50 &&
        !this.player.dead &&
        dist < 540 &&
        enemy.group.position.z < this.player.z - 20
      ) {
        this.enemyFire(enemy);
        enemy.fireTimer =
          (enemy.stats.fireRate * rand(0.72, 1.28)) / (0.9 + this.level.difficulty * 0.14);
      }

      if (!this.player.dead && this.player.invuln <= 0 && dist < enemy.radius + 2.7) {
        this.takeDamage(enemy.type === "mine" || enemy.type === "asteroid" ? enemy.stats.damage : 24);
        this.destroyEnemy(enemy, { score: false, drop: false });
        continue;
      }

      if (
        enemy.group.position.z > this.player.z + 90 ||
        enemy.age > 28 ||
        (enemy.type === "turret" && enemy.age > 15)
      ) {
        enemy.dead = true;
        this.enemyGroup.remove(enemy.group);
        disposeObject(enemy.group);
        this.enemies.splice(i, 1);
      }
    }
  }

  enemyFire(enemy) {
    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(enemy.group.quaternion);
    const origin = enemy.group.position.clone().addScaledVector(forward, enemy.type === "turret" ? 3.2 : 2.1);
    const count = enemy.type === "turret" ? 3 : enemy.type === "elite" ? 2 : 1;
    for (let i = 0; i < count; i++) {
      const target = new THREE.Vector3(
        this.player.x + rand(-1.8, 1.8),
        this.player.y + rand(-1.2, 1.2),
        this.player.z,
      );
      const dir = target.sub(origin).normalize();
      dir.x += rand(-0.035, 0.035);
      dir.y += rand(-0.03, 0.03);
      dir.normalize();
      this.fireEnemyBolt(
        origin,
        dir,
        112 + this.levelIndex * 7 + (enemy.type === "elite" ? 28 : 0),
        enemy.stats.damage,
        this.level.colors.accent,
        0.72,
      );
    }
    this.spawnMuzzle(origin, this.level.colors.accent, 1.1);
    if (Math.random() < 0.7) this.audio.enemyShoot();
  }

  fireEnemyBolt(origin, dir, speed, damage, color, radius = 0.8) {
    const mesh = createEnemyBolt(color);
    mesh.position.copy(origin);
    this.projectileGroup.add(mesh);
    this.enemyBolts.push({
      mesh,
      dir: dir.clone().normalize(),
      speed,
      damage,
      radius,
      life: 6,
      prev: origin.clone(),
    });
  }

  updatePlayerBolts(dt) {
    const playerPos = new THREE.Vector3(this.player.x, this.player.y, this.player.z);
    for (let i = this.playerBolts.length - 1; i >= 0; i--) {
      const bolt = this.playerBolts[i];
      bolt.prev.copy(bolt.mesh.position);
      bolt.mesh.position.addScaledVector(bolt.dir, bolt.speed * dt);
      bolt.life -= dt;
      let hit = null;
      for (const enemy of this.enemies) {
        if (enemy.dead) continue;
        if (segmentSphereHit(bolt.prev, bolt.mesh.position, enemy.group.position, enemy.radius + 0.55)) {
          hit = enemy;
          break;
        }
      }
      if (!hit && this.boss && this.phase === "boss" && !this.boss.dead) {
        if (segmentSphereHit(bolt.prev, bolt.mesh.position, this.boss.group.position, this.boss.radius)) {
          this.stats.shotsHit++;
          this.damageBoss(bolt.damage);
          this.spawnHitSpark(bolt.mesh.position, this.level.boss.color);
          this.pulseHitmarker();
          this.removePlayerBolt(i);
          continue;
        }
      }
      if (hit) {
        this.stats.shotsHit++;
        this.spawnHitSpark(bolt.mesh.position, this.level.colors.accent);
        this.damageEnemy(hit, bolt.damage);
        this.pulseHitmarker();
        this.removePlayerBolt(i);
        continue;
      }
      if (bolt.life <= 0 || bolt.mesh.position.distanceTo(playerPos) > 850) {
        this.removePlayerBolt(i);
      }
    }
  }

  removePlayerBolt(index) {
    const bolt = this.playerBolts[index];
    if (!bolt) return;
    this.projectileGroup.remove(bolt.mesh);
    disposeObject(bolt.mesh);
    this.playerBolts.splice(index, 1);
  }

  updateEnemyBolts(dt) {
    const p = this.player;
    const playerPos = new THREE.Vector3(p.x, p.y, p.z);
    for (let i = this.enemyBolts.length - 1; i >= 0; i--) {
      const bolt = this.enemyBolts[i];
      if (!bolt) continue;
      bolt.prev.copy(bolt.mesh.position);
      bolt.mesh.position.addScaledVector(bolt.dir, bolt.speed * dt);
      bolt.life -= dt;
      bolt.mesh.rotation.y += dt * 4;
      const dist = bolt.mesh.position.distanceTo(playerPos);

      if (p.rollTime > 0 && dist < 24) {
        this.spawnHitSpark(bolt.mesh.position, 0x8df8ff);
        this.removeEnemyBolt(i);
        continue;
      }
      if (!p.dead && p.invuln <= 0 && dist < 3.2 + bolt.radius) {
        this.takeDamage(bolt.damage);
        this.spawnHitSpark(bolt.mesh.position, 0xff8060);
        this.removeEnemyBolt(i);
        continue;
      }
      if (bolt.life <= 0 || bolt.mesh.position.z > p.z + 60 || bolt.mesh.position.distanceTo(playerPos) > 1200) {
        this.removeEnemyBolt(i);
      }
    }
  }

  removeEnemyBolt(index) {
    const bolt = this.enemyBolts[index];
    if (!bolt) return;
    this.projectileGroup.remove(bolt.mesh);
    disposeObject(bolt.mesh);
    this.enemyBolts.splice(index, 1);
  }

  updateMissiles(dt) {
    const p = this.player;
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const missile = this.missiles[i];
      missile.life -= dt;
      let target = missile.target;
      if (!target || target.dead) {
        missile.target = this.findNearestTarget();
        target = missile.target;
      }
      if (target) {
        const desired = target.group.position.clone().sub(missile.mesh.position).normalize();
        missile.dir.lerp(desired, clamp(dt * 4.5, 0, 1)).normalize();
      }
      missile.mesh.position.addScaledVector(missile.dir, missile.speed * dt);
      missile.mesh.lookAt(missile.mesh.position.clone().add(missile.dir));
      missile.trailTimer -= dt;
      if (missile.trailTimer <= 0) {
        missile.trailTimer = 0.055;
        this.spawnTrail(missile.mesh.position, 0xffb15c, 1.3);
      }
      if (target && missile.mesh.position.distanceTo(target.group.position) < target.radius + 5.5) {
        this.explodeMissile(i);
        continue;
      }
      if (missile.life <= 0 || missile.mesh.position.z > p.z + 50) {
        this.explodeMissile(i);
      }
    }
  }

  explodeMissile(index) {
    const missile = this.missiles[index];
    if (!missile) return;
    const pos = missile.mesh.position.clone();
    const target = missile.target;
    this.spawnExplosion(pos, 0xffb15c, 1.15);
    this.audio.explosion(0.75);
    this.cameraShake = Math.max(this.cameraShake, 0.55);
    if (target && !target.dead) {
      if (target.isBoss) this.damageBoss(missile.damage);
      else this.damageEnemy(target, missile.damage);
    }
    for (const enemy of [...this.enemies]) {
      if (enemy === target || enemy.dead) continue;
      if (enemy.group.position.distanceTo(pos) < 26) this.damageEnemy(enemy, 85);
    }
    if (this.boss && this.phase === "boss" && this.boss.group.position.distanceTo(pos) < this.boss.radius + 26) {
      this.damageBoss(85);
    }
    this.projectileGroup.remove(missile.mesh);
    disposeObject(missile.mesh);
    this.missiles.splice(index, 1);
  }

  updatePickups(dt) {
    const p = this.player;
    const playerPos = new THREE.Vector3(p.x, p.y, p.z);
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pickup = this.pickups[i];
      pickup.age += dt;
      pickup.group.position.z += (p.speed * 0.58 + 12) * dt;
      pickup.group.position.x += (p.x - pickup.group.position.x) * dt * 0.35;
      pickup.group.position.y += (p.y - pickup.group.position.y) * dt * 0.28;
      pickup.group.position.y += Math.sin(pickup.age * 3) * dt * 1.4;
      pickup.group.rotation.y += dt * 1.7;
      pickup.group.userData.inner.rotation.x += dt * 2.1;
      pickup.group.userData.ring.rotation.z += dt * 1.1;
      const dist = pickup.group.position.distanceTo(playerPos);
      if (dist < 6) {
        this.collectPickup(pickup.kind);
        this.pickupGroup.remove(pickup.group);
        disposeObject(pickup.group);
        this.pickups.splice(i, 1);
        continue;
      }
      if (pickup.age > pickup.life || pickup.group.position.z > p.z + 60) {
        this.pickupGroup.remove(pickup.group);
        disposeObject(pickup.group);
        this.pickups.splice(i, 1);
      }
    }
  }

  spawnPickup(kind, position) {
    const group = createPickupMesh(kind);
    group.position.copy(position);
    this.pickupGroup.add(group);
    this.pickups.push({ group, kind, age: 0, life: 13 });
  }

  maybeDrop(enemy) {
    if (Math.random() > enemy.stats.drop) return;
    let kind;
    if (this.player.shield < 55 && Math.random() < 0.58) kind = "shield";
    else {
      const roll = Math.random();
      kind = roll < 0.46 ? "shield" : roll < 0.76 ? "overdrive" : "missile";
    }
    this.spawnPickup(kind, enemy.group.position.clone());
  }

  collectPickup(kind) {
    this.stats.powerups++;
    if (kind === "shield") {
      this.player.shield = Math.min(this.player.maxShield, this.player.shield + 40);
      this.showToast("SHIELD +40", "HULL INTEGRITY RESTORED", 1.1);
    } else if (kind === "overdrive") {
      this.player.rapidTimer = 8;
      this.showToast("OVERDRIVE", "TWIN CANNONS SUPERCHARGED // 8 SEC", 1.2);
    } else {
      this.player.missileCooldown = 0;
      this.showToast("MISSILE READY", "RIGHT CLICK OR F TO LOCK AND FIRE", 1.2);
    }
    this.audio.powerup();
  }

  damageEnemy(enemy, amount) {
    if (!enemy || enemy.dead) return;
    enemy.hp -= amount;
    enemy.hitFlash = 0.13;
    if (enemy.hp <= 0) this.destroyEnemy(enemy);
  }

  destroyEnemy(enemy, opts = {}) {
    if (!enemy || enemy.dead) return;
    enemy.dead = true;
    const pos = enemy.group.position.clone();
    const size = enemy.type === "asteroid" ? 1.4 : enemy.type === "elite" ? 1.1 : 0.7;
    this.spawnExplosion(pos, enemy.type === "asteroid" ? 0xffa76a : this.level.colors.accent, size);
    this.audio.explosion(size);
    this.cameraShake = Math.max(this.cameraShake, size * 0.35);
    if (opts.drop !== false) this.maybeDrop(enemy);
    if (opts.score !== false) {
      this.stats.kills++;
      const points = Math.round(enemy.stats.score * (enemy.summoned ? 0.5 : 1));
      this.addScore(points, pos);
    }
    this.enemyGroup.remove(enemy.group);
    disposeObject(enemy.group);
    const index = this.enemies.indexOf(enemy);
    if (index >= 0) this.enemies.splice(index, 1);
  }

  addScore(points, position) {
    if (this.comboTimer > 0) this.combo++;
    else this.combo = 1;
    this.comboTimer = 2.8;
    const multiplier = Math.min(5, 1 + Math.floor((this.combo - 1) / 3));
    this.stats.maxCombo = Math.max(this.stats.maxCombo, multiplier);
    const total = points * multiplier;
    this.score += total;
    this.stats.score = this.score;
    if (position) this.spawnFloater(position, `+${total}`, multiplier);
  }

  takeDamage(amount) {
    const p = this.player;
    if (this.state !== "playing" || p.dead || p.invuln > 0 || p.rollTime > 0) return;
    p.shield -= amount;
    p.lastDamage = 0;
    this.damageFlash = 1;
    this.cameraShake = Math.max(this.cameraShake, 0.75 + amount * 0.025);
    this.audio.hit();
    if (p.shield <= 0) this.destroyPlayer();
  }

  destroyPlayer() {
    const p = this.player;
    if (p.dead) return;
    p.dead = true;
    p.shield = 0;
    p.lives = Math.max(0, p.lives - 1);
    p.speed = 0;
    p.vx = 0;
    p.vy = 0;
    p.rollTime = 0;
    this.playerShip.visible = false;
    const pos = new THREE.Vector3(p.x, p.y, p.z);
    this.spawnExplosion(pos, 0xffc46b, 2.3);
    this.audio.explosion(2.2);
    this.cameraShake = 2.6;
    this.damageFlash = 1;
    for (let i = this.enemyBolts.length - 1; i >= 0; i--) this.removeEnemyBolt(i);
    if (p.lives > 0) {
      p.respawnTimer = 2.2;
      this.showToast("ARWING DOWN", `${p.lives} ${p.lives === 1 ? "LIFE" : "LIVES"} REMAINING`, 1.8);
    } else {
      this.gameOverTimer = 2.2;
      this.showToast("ARWING LOST", "NO LIVES REMAINING", 2);
    }
  }

  startBoss() {
    if (this.phase !== "approach" || this.boss) return;
    this.phase = "bossIntro";
    const cfg = this.level.boss;
    for (const enemy of [...this.enemies]) {
      this.spawnExplosion(enemy.group.position, this.level.colors.accent, 0.7);
      this.enemyGroup.remove(enemy.group);
      enemy.dead = true;
    }
    this.enemies.length = 0;
    for (let i = this.enemyBolts.length - 1; i >= 0; i--) this.removeEnemyBolt(i);

    const group = createBossMesh(this.level);
    const fromPos = new THREE.Vector3(0, 12, this.player.z - 640);
    const toPos = new THREE.Vector3(0, 4, this.player.z - 265);
    group.position.copy(fromPos);
    group.scale.setScalar(0.55);
    group.lookAt(this.player.x, this.player.y, this.player.z);
    this.enemyGroup.add(group);
    this.boss = {
      group,
      hp: cfg.hp,
      maxHp: cfg.hp,
      radius: cfg.radius,
      cfg,
      age: 0,
      introTimer: 2.9,
      introDuration: 2.9,
      fromPos,
      toPos,
      active: false,
      attackTimer: 1.8,
      flash: 0,
      deathTimer: 0,
      explosionTimer: 0,
      enraged: false,
      isBoss: true,
      dead: false,
      label: cfg.name,
      lastAttack: "",
    };
    this.warningTime = 3.1;
    this.ui.warningTitle.textContent = "WARNING";
    this.ui.warningSub.textContent = `${cfg.name} // ${cfg.subtitle}`;
    this.ui.warning.classList.add("active");
    this.audio.alarm();
    this.cameraShake = Math.max(this.cameraShake, 0.8);
    this.player.invuln = Math.max(this.player.invuln, 1.8);
    this.showToast("CAPITAL SIGNATURE", `${cfg.name} IS INBOUND`, 1.6);
  }

  updateBossEntrance(dt) {
    const boss = this.boss;
    if (!boss) return;
    boss.age += dt;
    boss.introTimer -= dt;
    const t = clamp(1 - boss.introTimer / boss.introDuration, 0, 1);
    const ease = 1 - Math.pow(1 - t, 3);
    boss.group.position.lerpVectors(boss.fromPos, boss.toPos, ease);
    boss.group.position.x += Math.sin(boss.age * 2.2) * 2.5 * ease;
    boss.group.position.y += Math.cos(boss.age * 1.7) * 2.5 * ease;
    boss.group.scale.setScalar(0.55 + ease * 0.45);
    boss.group.lookAt(this.player.x, this.player.y, this.player.z);
    boss.group.rotation.z = Math.sin(boss.age * 0.8) * 0.12;
    this.animateBoss(dt);
    if (boss.introTimer <= 0) {
      this.phase = "boss";
      boss.active = true;
      boss.attackTimer = 1.3;
      this.ui.bossBar.classList.remove("hidden");
      this.showToast("TARGET ACQUIRED", `${boss.cfg.name} // CORE EXPOSED`, 1.5);
    }
  }

  animateBoss(dt) {
    const boss = this.boss;
    if (!boss) return;
    const userData = boss.group.userData;
    const speed = boss.enraged ? 1.8 : 1;
    if (userData.rings) {
      userData.rings.forEach((ring, i) => {
        ring.rotation.z += dt * (0.45 + i * 0.22) * speed;
        ring.rotation.x += dt * 0.11 * speed;
      });
    }
    if (userData.orbiters) {
      const axis = new THREE.Vector3(0, 0, 1);
      userData.orbiters.forEach((orbiter, i) => {
        orbiter.position.applyAxisAngle(axis, dt * (0.28 + i * 0.012) * speed);
        orbiter.rotation.x += dt * 0.5;
        orbiter.rotation.y += dt * 0.35;
      });
    }
    if (userData.core) {
      const pulse = 1 + Math.sin(boss.age * 5.5) * 0.06 + boss.flash * 0.7;
      userData.core.scale.setScalar(pulse);
      if (userData.core.material && userData.core.material.emissiveIntensity !== undefined) {
        userData.core.material.emissiveIntensity = 2.3 + Math.sin(boss.age * 5.5) * 0.3 + boss.flash * 9;
      }
    }
  }

  updateBoss(dt) {
    const boss = this.boss;
    if (!boss || boss.dead) return;
    const p = this.player;
    boss.age += dt;
    boss.flash = Math.max(0, boss.flash - dt * 5);
    boss.group.position.x = Math.sin(boss.age * 0.5) * 36;
    boss.group.position.y = 4 + Math.sin(boss.age * 0.78 + 1) * 14;
    boss.group.position.z = boss.toPos.z + Math.sin(boss.age * 0.34) * 7;
    boss.group.lookAt(p.x, p.y, p.z);
    boss.group.rotation.z = Math.sin(boss.age * 0.45) * 0.12;
    this.animateBoss(dt);

    if (!boss.enraged && boss.hp < boss.maxHp * 0.45) {
      boss.enraged = true;
      boss.attackTimer = Math.min(boss.attackTimer, 0.8);
      this.warningTime = 1.8;
      this.ui.warningTitle.textContent = "CORE CRITICAL";
      this.ui.warningSub.textContent = `${boss.cfg.name} // OVERDRIVE`;
      this.ui.warning.classList.add("active");
      this.audio.alarm();
    }

    if (!p.dead) {
      boss.attackTimer -= dt;
      if (boss.attackTimer <= 0) {
        const attacks = boss.cfg.attacks;
        let attack = attacks[Math.floor(Math.random() * attacks.length)];
        if (attacks.length > 1 && attack === boss.lastAttack) {
          attack = attacks[(attacks.indexOf(attack) + 1) % attacks.length];
        }
        boss.lastAttack = attack;
        this.bossAttack(attack);
        boss.attackTimer = boss.cfg.interval * (boss.enraged ? 0.62 : 1) * rand(0.82, 1.16);
      }
      const dist = boss.group.position.distanceTo(new THREE.Vector3(p.x, p.y, p.z));
      if (dist < boss.radius + 5 && p.invuln <= 0) this.takeDamage(30);
    }
  }

  bossAttack(type) {
    const boss = this.boss;
    if (!boss) return;
    const origin = boss.group.position
      .clone()
      .add(new THREE.Vector3(0, 0, 9).applyQuaternion(boss.group.quaternion));
    const target = new THREE.Vector3(this.player.x, this.player.y, this.player.z);
    const baseDir = target.clone().sub(origin).normalize();
    const right = new THREE.Vector3().crossVectors(UP, baseDir).normalize();
    const up = new THREE.Vector3().crossVectors(baseDir, right).normalize();
    const color = boss.cfg.color;
    const speed = 112 + this.levelIndex * 7;

    if (type === "spread") {
      const count = boss.enraged ? 9 : 7;
      for (let i = 0; i < count; i++) {
        const offset = (i - (count - 1) / 2) * 0.16;
        const dir = baseDir
          .clone()
          .addScaledVector(right, offset)
          .addScaledVector(up, Math.sin(i * 1.7) * 0.045)
          .normalize();
        this.fireEnemyBolt(origin, dir, speed, 13, color, 1.15);
      }
    } else if (type === "aimed") {
      const count = boss.enraged ? 4 : 3;
      for (let i = 0; i < count; i++) {
        const dir = baseDir
          .clone()
          .addScaledVector(right, (i - (count - 1) / 2) * 0.035)
          .addScaledVector(up, rand(-0.02, 0.02))
          .normalize();
        this.fireEnemyBolt(origin, dir, speed + 42, 14, color, 0.85);
      }
    } else if (type === "radial") {
      const count = boss.enraged ? 18 : 14;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        const dir = baseDir
          .clone()
          .addScaledVector(right, Math.cos(a) * 0.62)
          .addScaledVector(up, Math.sin(a) * 0.62)
          .normalize();
        this.fireEnemyBolt(origin, dir, speed + 12, 12, color, 1.05);
      }
    } else if (type === "summon") {
      const count = boss.enraged ? 3 : 2;
      for (let i = 0; i < count; i++) {
        const pos = boss.group.position.clone().add(new THREE.Vector3((i - (count - 1) / 2) * 22, rand(-8, 8), 26));
        const minion = this.spawnEnemy(Math.random() < 0.55 ? "fighter" : "scout", pos, {
          summoned: true,
          hpScale: 0.82,
        });
        if (minion) minion.group.lookAt(this.player.x, this.player.y, this.player.z);
      }
      this.showToast("DRONE DEPLOYMENT", "TARGET LAUNCHED INTERCEPTORS", 1);
    } else if (type === "barrage") {
      const count = 5;
      for (let i = 0; i < count; i++) {
        const dir = baseDir
          .clone()
          .addScaledVector(right, (i - (count - 1) / 2) * 0.055)
          .addScaledVector(up, Math.sin(i * 2.1) * 0.055)
          .normalize();
        this.fireEnemyBolt(origin, dir, speed + i * 14, 13, color, 0.95);
      }
    }
    this.spawnMuzzle(origin, color, 3.2);
    this.audio.enemyShoot();
    this.cameraShake = Math.max(this.cameraShake, 0.22);
  }

  damageBoss(amount) {
    const boss = this.boss;
    if (!boss || boss.dead || this.phase !== "boss") return;
    boss.hp -= amount;
    boss.flash = 1;
    if (boss.hp <= 0) this.startBossDeath();
  }

  startBossDeath() {
    const boss = this.boss;
    if (!boss || boss.dead) return;
    boss.hp = 0;
    boss.dead = true;
    boss.active = false;
    this.phase = "bossDeath";
    boss.deathTimer = 4.4;
    boss.explosionTimer = 0;
    this.stats.kills++;
    this.addScore(boss.cfg.score, boss.group.position.clone());
    this.ui.bossFill.style.width = "0%";
    this.warningTime = 2.5;
    this.ui.warningTitle.textContent = "CORE BREACH";
    this.ui.warningSub.textContent = `${boss.cfg.name} IS BREAKING APART`;
    this.ui.warning.classList.add("active");
    this.audio.explosion(2.4);
    this.audio.alarm();
    this.cameraShake = 2.2;
    this.player.invuln = Math.max(this.player.invuln, 4.6);
    for (let i = this.enemyBolts.length - 1; i >= 0; i--) this.removeEnemyBolt(i);
    for (const enemy of [...this.enemies]) this.destroyEnemy(enemy, { score: false, drop: false });
  }

  updateBossDeath(dt) {
    const boss = this.boss;
    if (!boss) return;
    boss.age += dt;
    boss.deathTimer -= dt;
    boss.group.rotation.z += dt * 0.5;
    boss.group.rotation.x += dt * 0.17;
    boss.group.position.y -= dt * 2.4;
    boss.group.position.z -= dt * 2.8;
    boss.explosionTimer -= dt;
    if (boss.explosionTimer <= 0) {
      boss.explosionTimer = rand(0.09, 0.18);
      const offset = new THREE.Vector3(rand(-24, 24), rand(-16, 16), rand(-10, 18));
      this.spawnExplosion(boss.group.position.clone().add(offset), Math.random() < 0.5 ? boss.cfg.color : 0xffd27a, rand(0.5, 1.3));
      this.audio.explosion(0.65);
      this.cameraShake = Math.max(this.cameraShake, 0.55);
    }
    this.animateBoss(dt);
    if (boss.deathTimer <= 0) {
      boss.group.visible = false;
      this.completeLevel();
    }
  }

  completeLevel() {
    if (this.state !== "playing") return;
    this.state = "levelComplete";
    const accuracy = this.stats.shotsFired > 0 ? this.stats.shotsHit / this.stats.shotsFired : 0;
    const bonus = 1200 + this.levelIndex * 600 + this.player.lives * 400 + Math.round(accuracy * 1200);
    this.score += bonus;
    this.stats.score = this.score;
    let rank = "C";
    if (accuracy >= 0.55) rank = "S";
    else if (accuracy >= 0.4) rank = "A";
    else if (accuracy >= 0.26) rank = "B";
    if (this.player.lives === 0) rank = "C";
    this.resultsFinal = this.levelIndex === LEVELS.length - 1;
    this.progress.completed[this.levelIndex] = true;
    this.progress.highScore = Math.max(this.progress.highScore, this.score);
    this.saveProgress();
    this.audio.stopEngine();
    this.audio.levelClear();
    document.body.classList.remove("playing");
    this.setHudVisible(false);
    this.ui.bossBar.classList.add("hidden");
    this.fillResults(rank, accuracy, bonus);
    this.showScreen("results");
  }

  fillResults(rank, accuracy, bonus) {
    const level = this.level;
    const final = this.resultsFinal;
    this.ui.resKicker.textContent = final ? "CAMPAIGN COMPLETE" : `SECTOR ${level.code} CLEARED`;
    this.ui.resTitle.textContent = final ? "VICTORY" : "SECTOR CLEARED";
    this.ui.resSub.textContent = final
      ? "The Venom Gate is silent. The Outer Rim has a future."
      : `${level.name} is clear. The fleet can move.`;
    this.ui.resRank.textContent = rank;
    this.ui.resRank.dataset.rank = rank;
    this.ui.resScore.textContent = String(this.score).padStart(7, "0");
    this.ui.resKills.textContent = String(this.stats.kills);
    this.ui.resAcc.textContent = `${Math.round(accuracy * 100)}%`;
    const minutes = Math.floor(this.stats.time / 60);
    const seconds = Math.floor(this.stats.time % 60);
    this.ui.resTime.textContent = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
    this.ui.resBonus.textContent = `+${bonus}`;
    this.ui.resNext.textContent = final ? "RETURN TO TITLE" : "NEXT SECTOR";
    this.ui.resNext.classList.toggle("final", final);
  }

  gameOver() {
    if (this.state === "gameover") return;
    this.state = "gameover";
    this.progress.highScore = Math.max(this.progress.highScore, this.score);
    this.saveProgress();
    this.audio.stopEngine();
    this.audio.gameOver();
    document.body.classList.remove("playing");
    this.setHudVisible(false);
    this.ui.bossBar.classList.add("hidden");
    this.ui.goScore.textContent = String(this.score).padStart(7, "0");
    this.ui.goLevel.textContent = `${this.level.code} // ${this.level.name}`;
    this.showScreen("gameover");
  }

  spawnExplosion(position, color, size = 1) {
    const flash = makeGlowSprite(0xffffff, Math.max(4, size * 9), 0.95);
    flash.position.copy(position);
    this.effectGroup.add(flash);
    this.effects.push({
      sprite: flash,
      life: 0.16,
      maxLife: 0.16,
      baseOpacity: 0.95,
      vel: new THREE.Vector3(),
      growth: size * 10,
      drag: 0.9,
    });

    const count = Math.min(34, Math.round(10 + size * 13));
    for (let i = 0; i < count; i++) {
      const c = i % 4 === 0 ? 0xffffff : i % 3 === 0 ? 0xffd27a : color;
      const sprite = makeGlowSprite(c, rand(1.1, 3.4) * size, 0.9);
      sprite.position.copy(position);
      sprite.position.x += rand(-1.5, 1.5) * size;
      sprite.position.y += rand(-1.5, 1.5) * size;
      sprite.position.z += rand(-1.5, 1.5) * size;
      this.effectGroup.add(sprite);
      const life = rand(0.38, 0.95) * (0.8 + size * 0.2);
      const speed = rand(8, 48) * (0.6 + size * 0.4);
      const theta = rand(0, Math.PI * 2);
      const phi = Math.acos(rand(-1, 1));
      this.effects.push({
        sprite,
        life,
        maxLife: life,
        baseOpacity: 0.9,
        vel: new THREE.Vector3(
          Math.sin(phi) * Math.cos(theta) * speed,
          Math.cos(phi) * speed,
          Math.sin(phi) * Math.sin(theta) * speed,
        ),
        growth: rand(2, 7) * size,
        drag: 0.94,
      });
    }
  }

  spawnHitSpark(position, color) {
    for (let i = 0; i < 6; i++) {
      const sprite = makeGlowSprite(i % 2 === 0 ? 0xffffff : color, rand(0.8, 1.8), 0.9);
      sprite.position.copy(position);
      this.effectGroup.add(sprite);
      const life = rand(0.12, 0.32);
      this.effects.push({
        sprite,
        life,
        maxLife: life,
        baseOpacity: 0.9,
        vel: new THREE.Vector3(rand(-24, 24), rand(-24, 24), rand(-24, 24)),
        growth: 2.5,
        drag: 0.9,
      });
    }
  }

  spawnMuzzle(position, color, size = 1) {
    const sprite = makeGlowSprite(color, size * 2.6, 0.95);
    sprite.position.copy(position);
    this.effectGroup.add(sprite);
    this.effects.push({
      sprite,
      life: 0.08,
      maxLife: 0.08,
      baseOpacity: 0.95,
      vel: new THREE.Vector3(),
      growth: size * 7,
      drag: 0.9,
    });
  }

  spawnShockwave(position, color, maxScale = 12) {
    const mesh = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.055, 6, 40),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    mesh.position.copy(position);
    this.effectGroup.add(mesh);
    this.rings.push({ mesh, life: 0.55, maxLife: 0.55, maxScale });
  }

  spawnTrail(position, color, size = 1) {
    const sprite = makeGlowSprite(color, size, 0.55);
    sprite.position.copy(position);
    this.effectGroup.add(sprite);
    this.effects.push({
      sprite,
      life: 0.32,
      maxLife: 0.32,
      baseOpacity: 0.55,
      vel: new THREE.Vector3(0, 0, 8),
      growth: 1.4,
      drag: 0.9,
    });
  }

  updateEffects(dt) {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const effect = this.effects[i];
      effect.life -= dt;
      if (effect.life <= 0) {
        this.effectGroup.remove(effect.sprite);
        disposeObject(effect.sprite);
        this.effects.splice(i, 1);
        continue;
      }
      effect.sprite.position.addScaledVector(effect.vel, dt);
      effect.vel.multiplyScalar(Math.pow(effect.drag, dt * 60));
      effect.sprite.scale.x += effect.growth * dt;
      effect.sprite.scale.y += effect.growth * dt;
      effect.sprite.material.opacity = effect.baseOpacity * (effect.life / effect.maxLife);
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const ring = this.rings[i];
      ring.life -= dt;
      if (ring.life <= 0) {
        this.effectGroup.remove(ring.mesh);
        disposeObject(ring.mesh);
        this.rings.splice(i, 1);
        continue;
      }
      const t = 1 - ring.life / ring.maxLife;
      ring.mesh.scale.setScalar(1 + t * ring.maxScale);
      ring.mesh.material.opacity = 0.9 * (1 - t);
    }
  }

  pulseHitmarker() {
    const el = this.ui.hitmarker;
    if (!el) return;
    el.classList.remove("pulse");
    void el.offsetWidth;
    el.classList.add("pulse");
  }

  spawnFloater(worldPos, text, multiplier = 1) {
    if (!this.ui.floaters) return;
    const projected = worldPos.clone().project(this.camera);
    if (projected.z < -1 || projected.z > 1) return;
    const x = (projected.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-projected.y * 0.5 + 0.5) * window.innerHeight;
    const div = document.createElement("div");
    div.className = "score-float";
    div.textContent = text;
    if (multiplier > 1) {
      const tag = document.createElement("span");
      tag.textContent = `x${multiplier}`;
      div.appendChild(tag);
    }
    div.style.left = `${x}px`;
    div.style.top = `${y}px`;
    this.ui.floaters.appendChild(div);
    setTimeout(() => div.remove(), 950);
  }

  showToast(title, sub, duration = 1.2) {
    this.ui.toastTitle.textContent = title;
    this.ui.toastSub.textContent = sub || "";
    this.toastTime = duration;
  }

  updateHud() {
    if (!this.player) return;
    const p = this.player;
    const level = this.level;
    const hudVisible = !this.ui.hud.classList.contains("hidden");

    this.ui.banner.classList.toggle("active", this.bannerTime > 0);
    this.ui.toast.classList.toggle("active", this.toastTime > 0);
    this.ui.warning.classList.toggle("active", this.warningTime > 0);
    if (!hudVisible) return;

    this.ui.hudCode.textContent = level.code;
    this.ui.hudName.textContent = level.name;
    const progress = this.phase === "approach" ? Math.min(1, this.missionProgress / level.bossAt) : 1;
    const pct = Math.round(progress * 100);
    this.ui.progressFill.style.width = `${pct}%`;
    this.ui.progressText.textContent = `${String(pct).padStart(2, "0")}%`;
    this.ui.hudScore.textContent = String(this.score).padStart(7, "0");

    const multiplier = Math.min(5, 1 + Math.floor(Math.max(0, this.combo - 1) / 3));
    this.ui.hudCombo.textContent = `x${multiplier}`;
    this.ui.hudCombo.classList.toggle("active", this.combo > 1);
    this.ui.hudCombo.classList.toggle("hot", multiplier >= 4);

    const shieldPct = clamp((p.shield / p.maxShield) * 100, 0, 100);
    this.ui.shieldFill.style.width = `${shieldPct}%`;
    this.ui.shieldValue.textContent = String(Math.max(0, Math.ceil(p.shield))).padStart(3, "0");
    this.ui.hud.classList.toggle("low-shield", p.shield < 30 && !p.dead);

    if (this.lastLives !== p.lives) {
      this.lastLives = p.lives;
      this.ui.lives.innerHTML = Array.from({ length: Math.max(0, p.lives) }, () => '<span class="life-icon"></span>').join("");
    }

    const missilePct = p.missileCooldown > 0 ? (1 - p.missileCooldown / 3.2) * 100 : 100;
    this.ui.missileFill.style.width = `${clamp(missilePct, 0, 100)}%`;
    this.ui.missileLabel.textContent = p.missileCooldown > 0 ? `${p.missileCooldown.toFixed(1)}s` : "READY";
    this.ui.overdrive.classList.toggle("active", p.rapidTimer > 0);
    if (p.rapidTimer > 0) this.ui.overdrive.textContent = `OVERDRIVE ${Math.ceil(p.rapidTimer)}`;

    const speedPct = clamp((p.speed / (level.baseSpeed * 1.55)) * 100, 0, 100);
    this.ui.speedFill.style.width = `${speedPct}%`;
    this.ui.speedValue.textContent = String(Math.round(p.speed * 3.6)).padStart(3, "0");

    const showBoss = this.boss && (this.phase === "boss" || this.phase === "bossDeath");
    this.ui.bossBar.classList.toggle("hidden", !showBoss);
    if (showBoss) {
      const bossPct = clamp((this.boss.hp / this.boss.maxHp) * 100, 0, 100);
      this.ui.bossFill.style.width = `${bossPct}%`;
      this.ui.bossName.textContent = this.boss.cfg.name;
      this.ui.bossSub.textContent = this.boss.enraged ? `${this.boss.cfg.subtitle} // ENRAGED` : this.boss.cfg.subtitle;
    }
  }

  updateReticle() {
    if (!this.ui.reticle) return;
    const x = (this.mouse.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-this.mouse.y * 0.5 + 0.5) * window.innerHeight;
    this.ui.reticle.style.left = `${x}px`;
    this.ui.reticle.style.top = `${y}px`;
    this.ui.hitmarker.style.left = `${x}px`;
    this.ui.hitmarker.style.top = `${y}px`;
    const target = this.lockTarget;
    this.ui.reticle.classList.toggle("locked", !!target && this.state === "playing");
    if (target && this.state === "playing" && target.group) {
      const projected = target.group.position.clone().project(this.camera);
      if (projected.z > -1 && projected.z < 1) {
        const lx = (projected.x * 0.5 + 0.5) * window.innerWidth;
        const ly = (-projected.y * 0.5 + 0.5) * window.innerHeight;
        this.ui.lockBox.style.display = "block";
        this.ui.lockBox.style.left = `${lx}px`;
        this.ui.lockBox.style.top = `${ly}px`;
        this.ui.lockLabel.textContent = `${target.label || "TARGET"} // LOCK`;
      } else {
        this.ui.lockBox.style.display = "none";
      }
    } else {
      this.ui.lockBox.style.display = "none";
    }
  }
}

function boot() {
  if (window.__starwingBootTimer) {
    clearTimeout(window.__starwingBootTimer);
    window.__starwingBootTimer = null;
  }
  try {
    const game = new Game();
    // Optional dev shortcut: index.html?autostart=1 launches mission 1 directly.
    const autostart = new URLSearchParams(window.location.search).get("autostart");
    if (autostart) {
      const index = clamp((parseInt(autostart, 10) || 1) - 1, 0, LEVELS.length - 1);
      game.startMission(index);
    }
  } catch (error) {
    console.error(error);
    const loading = document.getElementById("screen-loading");
    if (loading) {
      loading.classList.remove("hidden");
      loading.innerHTML = `<div class="boot-error"><span>NAVIGATION FAILURE</span><p>${String(error.message || error)}</p></div>`;
    }
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot);
} else {
  boot();
}
