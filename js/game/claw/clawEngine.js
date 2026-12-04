/**
 * Claw Machine Mode Core Engine ("🧸 인형뽑기")
 *
 * Controls:
 *   - Head X coordinate steers the overhead crane cart left/right while AIMING
 *   - Spreading both arms wide triggers the claw descent (mouse/touch/Space fallback supported)
 *
 * Physics & Performance Architecture:
 *   - Compact centered cabinet (~52% viewport width) leaving wide Left/Right display margins
 *   - Inelastic (restitution = 0) 2D Plush-Doll Pile Physics with sleep/wake optimization (zero jitter!)
 *   - Offscreen doll sprite pre-baking & cached cabinet gradient for smooth 60 FPS rendering
 *   - Articulated 3-Prong Mechanical Claw with real Segment-vs-Circle prong physics:
 *       opens wide on descent -> stops when meeting a doll -> closes prongs physically to squeeze & trap!
 *   - Coverage Gate (>= 55% contact), 50% Grab Success Probability, 30% Mid-Carry Drop Probability
 */

import { soundManager } from '../../audio/soundManager.js';
import { ALL_THEMED_DOLL_TYPES, CLAW_THEMES } from './clawThemes.js';

export { CLAW_THEMES };

export const ClawState = {
  AIMING: 'AIMING',
  DESCENDING: 'DESCENDING',
  GRABBING: 'GRABBING',
  CARRY_UP: 'CARRY_UP',
  CARRY_MOVE: 'CARRY_MOVE',
  RELEASING: 'RELEASING',
  RETURNING: 'RETURNING'
};

export const GRAB_SUCCESS_PROB = 0.7;
export const MID_MOVE_DROP_PROB = 0.3;
export const MIN_DOLL_COVERAGE = 0.55;
export const CLAW_GRIP_HALF_WIDTH = 58;
export const PLUSH_RESTITUTION = 0.0; // Plush dolls are soft cotton — completely inelastic!
export const SHELF_PET_TARGET_RADIUS = 24; // Uniform normalized size for all caught dolls on both L/R shelves
export const FLYING_CENTER_MATCH_DIST = 22; // Exact claw-center match distance to capture a flying object to collection
export const FLYING_COLLISION_RADIUS = 50; // Off-center collision radius for Lv2+ flying hazard disruption

export const CLAW_DOLL_TYPES = ALL_THEMED_DOLL_TYPES;

export const CLAW_SPECIAL_ITEMS = {
  GOLDEN_CAPSULE: {
    id: 'GOLDEN_CAPSULE',
    name: '황금 피버 캡슐',
    kind: 'CAPSULE',
    specialType: 'FEVER',
    radiusX: 30,
    radiusY: 30,
    points: 250,
    bodyColor: '#facc15',
    accentColor: '#fef08a',
    cheekColor: '#f59e0b'
  },
  BOMB_DOLL: {
    id: 'BOMB_DOLL',
    name: '시한폭탄 인형',
    kind: 'BOMB',
    specialType: 'BOMB',
    radiusX: 30,
    radiusY: 30,
    points: 0,
    bodyColor: '#1e293b',
    accentColor: '#ef4444',
    cheekColor: '#f97316'
  }
};

/**
 * Detects whether both wrists came close together (Clap gesture) to trigger Cabinet Shake.
 */
export function checkArmsClap(landmarks) {
  if (!landmarks || landmarks.length <= 16) return false;
  const lSh = landmarks[11];
  const rSh = landmarks[12];
  const lWr = landmarks[15];
  const rWr = landmarks[16];
  if (!isVisible(lSh) || !isVisible(rSh) || !isVisible(lWr) || !isVisible(rWr)) return false;

  const shoulderWidth = Math.max(0.08, Math.hypot(rSh.x - lSh.x, rSh.y - lSh.y));
  const wristDist = Math.hypot(lWr.x - rWr.x, lWr.y - rWr.y);
  return wristDist <= Math.max(0.08, shoulderWidth * 0.55);
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function isVisible(pt) {
  return pt && (pt.visibility === undefined || pt.visibility > 0.35);
}

/**
 * Closest point on segment AB to point P.
 */
function closestPointOnSegment(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq <= 0.0001) return { x: ax, y: ay, t: 0 };
  const t = clamp(((px - ax) * abx + (py - ay) * aby) / lenSq, 0, 1);
  return { x: ax + abx * t, y: ay + aby * t, t };
}

/**
 * Computes physical overlap ratio between the claw's inner grip span [clawX - halfW, clawX + halfW]
 * and the doll body, weighted by vertical prong depth reach. Returns [0, 1].
 */
export function computeDollCoverage(clawX, clawY, doll, gripHalfWidth = CLAW_GRIP_HALF_WIDTH) {
  if (!doll) return 0;
  const dollLeft = doll.x - doll.radiusX;
  const dollRight = doll.x + doll.radiusX;
  const clawLeft = clawX - gripHalfWidth;
  const clawRight = clawX + gripHalfWidth;

  const overlapWidth = Math.max(0, Math.min(dollRight, clawRight) - Math.max(dollLeft, clawLeft));
  if (overlapWidth <= 0) return 0;

  const horizRatio = overlapWidth / Math.max(1, doll.radiusX * 2);
  const topTouchY = doll.y - doll.radiusY * 1.3;
  const vertRatio = clamp((clawY - topTouchY) / Math.max(1, doll.radiusY * 1.05), 0, 1);

  return horizRatio * vertRatio;
}

/**
 * Detects whether the player has spread both arms wide apart to trigger claw descent.
 */
export function checkArmsSpread(landmarks) {
  if (!landmarks || landmarks.length <= 16) return { spread: false, ratio: 0 };

  const lSh = landmarks[11];
  const rSh = landmarks[12];
  const lWr = landmarks[15];
  const rWr = landmarks[16];

  if (!isVisible(lSh) || !isVisible(rSh) || !isVisible(lWr) || !isVisible(rWr)) {
    return { spread: false, ratio: 0 };
  }

  const shoulderWidth = Math.max(0.08, Math.hypot(rSh.x - lSh.x, rSh.y - lSh.y));
  const wristSpanX = Math.abs(lWr.x - rWr.x);
  const ratio = wristSpanX / shoulderWidth;

  const spread = ratio >= 2.15 && wristSpanX >= 0.26;
  return { spread, ratio };
}

export class ClawEngine {
  constructor(width = 1280, height = 720, ui = null, sound = null, rng = Math.random) {
    this.width = width;
    this.height = height;
    this.ui = ui;
    this.sound = sound || soundManager;
    this.rng = rng;

    this.state = 'IDLE'; // 'IDLE', 'PLAYING', 'GAMEOVER'
    this.clawState = ClawState.AIMING;

    this.score = 0;
    this.lives = 5;
    this.maxLives = 5;
    this.caughtCount = 0;
    this.attemptCount = 0;
    this.level = 1;
    this.elapsedTime = 0;

    // Special arcade mechanics (A-1 ~ A-5)
    this.feverCharges = 0; // A-2: Golden capsule grants 100% grab & 0% drop!
    this.shakeCharges = 2; // A-1: Jump / Clap shakes cabinet to dislodge prizes!
    this.shakeCooldown = 0;
    this.cabinetShakeTimer = 0;
    this.floorTiltAngle = 0; // A-4: Tilting floor activated from Lv2+
    this.achievedSets = new Set(); // A-5: Collection set bonuses

    this.shoulderBaselineY = null;
    this.clapArmed = true;

    this.caughtDolls = [];
    this.collectionPets = []; // Living animated pets roaming & interacting on side shelves
    this.exitEffects = []; // Vanishing glow rings in EXIT box center
    this.flyingHazards = []; // Lv2+ flying disruptor objects
    this.hazardRespawnTimer = 0;
    this.themeOrder = [...CLAW_THEMES];
    this.currentTheme = CLAW_THEMES[0];
    this.dolls = [];
    this.chuteDolls = [];
    this.particles = [];
    this.floatingTexts = [];

    this.claw = {
      x: width * 0.5,
      targetX: width * 0.5,
      y: 120,
      openFactor: 1.0, // 1 = wide open, 0 = closed prongs
      targetCloseOpen: 0.14,
      swingAngle: 0,
      heldDoll: null,
      heldOffsetX: 0,
      heldOffsetY: 56,
      leftProngHit: false,
      rightProngHit: false,
      grabCandidate: null,
      grabSuccess: false,
      dropTriggeredMidway: false,
      willDropMidway: false,
      midDropProgress: 0.4,
      moveStartX: width * 0.5,
      stateTimer: 0
    };

    // Arm spread gesture state
    this.armSpreadRatio = 0;
    this.armSpreadHold = 0;
    this.armDropArmed = true;

    this.pointerX = null;
    this.shakeTimer = 0;

    // Performance caches (offscreen baked doll sprites & gradient cache)
    this._dollSpriteCache = new Map();
    this._cachedGradKey = '';
    this._cachedCabGrad = null;

    this.onScore = () => {};
    this.onLivesChanged = () => {};
    this.onGameOver = () => {};

    this.reset();
  }

  getLayout() {
    const w = this.width;
    const h = this.height;
    const cabWidth = Math.round(clamp(w * 0.52, 420, 680));
    const cabLeft = Math.round((w - cabWidth) * 0.5);
    const cabRight = cabLeft + cabWidth;
    const cabTop = 74;
    const cabBottom = h - 38;
    const railY = cabTop + 48;
    const chuteWidth = clamp(cabWidth * 0.21, 108, 142);
    const chuteCenterX = cabLeft + chuteWidth * 0.5 + 8;
    const dividerX = cabLeft + chuteWidth + 10;
    const dividerTopY = cabBottom - 165;
    const pitLeft = dividerX + 8;
    const pitRight = cabRight - 16;
    const pitFloorY = cabBottom - 26;
    const clawHomeY = railY + 48;

    return {
      cabWidth,
      cabLeft,
      cabRight,
      cabTop,
      cabBottom,
      railY,
      chuteWidth,
      chuteCenterX,
      dividerX,
      dividerTopY,
      pitLeft,
      pitRight,
      pitFloorY,
      clawHomeY,
      leftMarginRight: cabLeft - 14,
      rightMarginLeft: cabRight + 14
    };
  }

  getShelfSlotPosition(index, layout = this.getLayout()) {
    const isLeftSide = index % 2 === 0;
    const sideSlotIdx = Math.floor(index / 2);
    const col = sideSlotIdx % 2;
    const row = Math.floor(sideSlotIdx / 2);

    const shelfWidth = isLeftSide
      ? Math.max(120, layout.leftMarginRight - 16)
      : Math.max(120, this.width - layout.rightMarginLeft - 16);
    const baseLeft = isLeftSide ? 16 : layout.rightMarginLeft;

    const colSpacing = shelfWidth / 2;
    const x = baseLeft + colSpacing * (col + 0.5);
    const rowSpacing = 88;
    const bottomShelfY = layout.cabBottom - 44;
    const y = Math.max(layout.cabTop + 90, bottomShelfY - row * rowSpacing);

    return {
      side: isLeftSide ? 'LEFT' : 'RIGHT',
      row,
      col,
      x,
      y
    };
  }

  /**
   * Returns shelf ledge standing Y coordinates (from bottom row 0 upward).
   */
  getShelfRowYs(layout = this.getLayout()) {
    const ys = [];
    for (let r = 0; r < 5; r++) {
      const ledgeY = layout.cabBottom - 16 - r * 88;
      if (ledgeY < layout.cabTop + 110) break;
      ys.push(ledgeY - 26);
    }
    return ys.length > 0 ? ys : [layout.cabBottom - 42];
  }

  /**
   * Uniform shelf size so Left & Right collection pets have identical visual size regardless of pit doll size.
   */
  getUniformShelfScale(doll) {
    const baseR = Math.max(20, Math.max(doll.radiusX || 30, doll.radiusY || 30));
    return SHELF_PET_TARGET_RADIUS / baseR;
  }

  /**
   * Adds a newly caught doll as an active animated mascot on the side collection shelves.
   */
  _addCollectionPet(doll) {
    const layout = this.getLayout();
    const idx = Math.max(0, this.caughtDolls.length - 1);
    const slot = this.getShelfSlotPosition(idx, layout);
    const rowYs = this.getShelfRowYs(layout);
    const row = clamp(slot.row, 0, rowYs.length - 1);
    const shelfScale = this.getUniformShelfScale(doll);

    const pet = {
      id: `${doll.id}_pet_${idx}`,
      doll,
      shelfScale,
      x: slot.x,
      y: rowYs[row] - 18,
      vx: (this.rng() < 0.5 ? 1 : -1) * (44 + this.rng() * 24),
      vy: -220, // Cute arrival hop
      row,
      targetRow: row,
      grounded: false,
      jumpCooldown: 1.4 + this.rng() * 2.2,
      interactCooldown: 1.5,
      bubbleText: '✨ 짠!',
      bubbleTimer: 1.4,
      danceTimer: 0,
      celebrateTimer: 1.1,
      squash: 0,
      tilt: 0
    };
    this.collectionPets.push(pet);
    return pet;
  }

  /**
   * Triggers celebratory jumps, speech bubbles, and confetti across all collection pets!
   * Called both on successful claw GRAB and upon final WIN delivery in EXIT box.
   */
  celebrateCollection(eventType = 'GRAB', doll = null) {
    const layout = this.getLayout();
    const isWin = eventType === 'WIN';
    const phrases = isWin
      ? ['🎉 환영해!', '🎊 최고야!', '💖 얏호!', '✨ 파티!']
      : ['🙌 잡았다!', '👏 아자!', '✨ 가자!'];

    for (let i = 0; i < this.collectionPets.length; i++) {
      const p = this.collectionPets[i];
      p.vy = isWin ? -(380 + (i % 3) * 45) : -(250 + (i % 2) * 40);
      p.grounded = false;
      p.celebrateTimer = isWin ? 1.5 : 0.9;
      p.danceTimer = isWin ? 1.5 : 0.8;
      p.bubbleText = phrases[i % phrases.length];
      p.bubbleTimer = isWin ? 1.7 : 1.1;
      this._spawnBurst(p.x, p.y - 16, isWin ? '#fde047' : '#4ade80', isWin ? 10 : 6, isWin ? 170 : 120);
    }

    // Celebrate along Left & Right side shelves even when collection starts filling up
    if (isWin) {
      this._spawnBurst(layout.leftMarginRight * 0.5, layout.cabTop + 140, '#f472b6', 14, 190);
      this._spawnBurst((layout.rightMarginLeft + this.width) * 0.5, layout.cabTop + 140, '#38bdf8', 14, 190);
    } else if (doll) {
      this._spawnBurst(this.claw.x, this.claw.y, '#4ade80', 10, 150);
    }
  }

  /**
   * Updates roaming collection pets: walking, jumping between shelf rows,
   * right-edge -> left-edge screen wrap-around, and cute pet-to-pet interactions!
   */
  _updateCollectionPets(dt) {
    if (this.collectionPets.length === 0) return;
    const layout = this.getLayout();
    const rowYs = this.getShelfRowYs(layout);
    const numRows = rowYs.length;

    for (const p of this.collectionPets) {
      if (p.jumpCooldown > 0) p.jumpCooldown = Math.max(0, p.jumpCooldown - dt);
      if (p.interactCooldown > 0) p.interactCooldown = Math.max(0, p.interactCooldown - dt);
      if (p.bubbleTimer > 0) p.bubbleTimer = Math.max(0, p.bubbleTimer - dt);
      if (p.danceTimer > 0) p.danceTimer = Math.max(0, p.danceTimer - dt);
      if (p.celebrateTimer > 0) p.celebrateTimer = Math.max(0, p.celebrateTimer - dt);
      if (p.squash > 0) p.squash = Math.max(0, p.squash - dt * 5);

      // Horizontal walk
      p.x += p.vx * dt;

      // Wrap around screen edges: exit Right -> enter Left (and exit Left -> enter Right)
      if (p.x > this.width + 18) {
        p.x = -16;
      } else if (p.x < -18) {
        p.x = this.width + 16;
      }

      // Periodically jump to a different shelf row!
      if (p.grounded && p.jumpCooldown <= 0 && numRows > 1) {
        let nextRow = p.row;
        if (p.row === 0) nextRow = 1;
        else if (p.row >= numRows - 1) nextRow = p.row - 1;
        else nextRow = this.rng() < 0.5 ? p.row + 1 : p.row - 1;

        p.targetRow = nextRow;
        p.grounded = false;
        p.vy = nextRow > p.row ? -535 : -245;
        p.jumpCooldown = 2.0 + this.rng() * 2.4;
      }

      // Gravity & landing onto target shelf row
      if (!p.grounded) {
        p.vy += 1180 * dt;
        p.y += p.vy * dt;
        const targetY = rowYs[clamp(p.targetRow, 0, numRows - 1)];
        if (p.vy > 0 && p.y >= targetY) {
          p.y = targetY;
          p.row = clamp(p.targetRow, 0, numRows - 1);
          p.vy = 0;
          p.grounded = true;
          p.squash = 1.0;
        }
      } else {
        p.y = rowYs[clamp(p.row, 0, numRows - 1)];
      }

      // Cute walk bob & celebration tilt
      if (p.celebrateTimer > 0 || p.danceTimer > 0) {
        p.tilt = Math.sin(this.elapsedTime * 18) * 0.24;
      } else if (p.grounded) {
        p.tilt = Math.sin(this.elapsedTime * 10 + p.x * 0.05) * 0.09;
      } else {
        p.tilt = clamp(p.vx * 0.002, -0.18, 0.18);
      }
    }

    // Pet-to-Pet Cute Interactions when meeting on the same shelf row!
    const interactMsgs = [
      ['💕', '💕'],
      ['안녕!', '반가워!'],
      ['✨ 짝!', '하이파이브!'],
      ['🎵', '🎶']
    ];
    for (let i = 0; i < this.collectionPets.length; i++) {
      const a = this.collectionPets[i];
      if (a.interactCooldown > 0) continue;
      for (let j = i + 1; j < this.collectionPets.length; j++) {
        const b = this.collectionPets[j];
        if (b.interactCooldown > 0) continue;
        if (Math.abs(a.y - b.y) < 28 && Math.abs(a.x - b.x) < 44) {
          const pair = interactMsgs[Math.floor(this.rng() * interactMsgs.length)];
          a.interactCooldown = 3.2;
          b.interactCooldown = 3.2;
          a.bubbleText = pair[0];
          b.bubbleText = pair[1];
          a.bubbleTimer = 1.3;
          b.bubbleTimer = 1.3;
          a.danceTimer = 0.9;
          b.danceTimer = 0.9;
          if (a.grounded) {
            a.vy = -210;
            a.grounded = false;
          }
          if (b.grounded) {
            b.vy = -210;
            b.grounded = false;
          }
          // Separate gently and turn to greet/pass playfully
          if (a.x <= b.x) {
            a.vx = -Math.abs(a.vx);
            b.vx = Math.abs(b.vx);
          } else {
            a.vx = Math.abs(a.vx);
            b.vx = -Math.abs(b.vx);
          }
          this._spawnBurst((a.x + b.x) * 0.5, Math.min(a.y, b.y) - 18, '#f472b6', 8, 130);
          break;
        }
      }
    }
  }

  resize(width, height) {
    const prevLayout = this.getLayout();
    this.width = width;
    this.height = height;
    this._cachedGradKey = '';
    const nextLayout = this.getLayout();

    const oldSpan = Math.max(1, prevLayout.pitRight - prevLayout.pitLeft);
    const newSpan = Math.max(1, nextLayout.pitRight - nextLayout.pitLeft);

    this.claw.x = clamp(this.claw.x, nextLayout.chuteCenterX, nextLayout.pitRight - 24);
    this.claw.targetX = clamp(this.claw.targetX, nextLayout.chuteCenterX, nextLayout.pitRight - 24);
    if (this.clawState === ClawState.AIMING) {
      this.claw.y = nextLayout.clawHomeY;
    }

    for (const d of this.dolls) {
      const rel = (d.x - prevLayout.pitLeft) / oldSpan;
      d.x = clamp(nextLayout.pitLeft + rel * newSpan, nextLayout.pitLeft + d.radius + 2, nextLayout.pitRight - d.radius - 2);
      d.y = Math.min(d.y, nextLayout.pitFloorY - d.radiusY * 0.85);
    }
    this._wakeAllDolls();
    for (let i = 0; i < 15; i++) this._stepDollPhysics(0.016, 4);
    this._sleepAllDolls();
  }

  reset() {
    this.score = 0;
    this.lives = this.maxLives;
    this.caughtCount = 0;
    this.attemptCount = 0;
    this.level = 1;
    this.elapsedTime = 0;
    this.feverCharges = 0;
    this.shakeCharges = 2;
    this.shakeCooldown = 0;
    this.cabinetShakeTimer = 0;
    this.floorTiltAngle = 0;
    this.achievedSets = new Set();
    this.shoulderBaselineY = null;
    this.clapArmed = true;
    this.caughtDolls = [];
    this.collectionPets = [];
    this.exitEffects = [];
    this.flyingHazards = [];
    this.hazardRespawnTimer = 0;
    this._initThemeOrder();
    this.currentTheme = this.getThemeForLevel(1);
    this._cachedGradKey = '';
    this.chuteDolls = [];
    this.particles = [];
    this.floatingTexts = [];
    this.pointerX = null;
    this.shakeTimer = 0;

    this.armSpreadRatio = 0;
    this.armSpreadHold = 0;
    this.armDropArmed = true;

    const layout = this.getLayout();
    this.clawState = ClawState.AIMING;
    this.claw = {
      x: (layout.pitLeft + layout.pitRight) * 0.5,
      targetX: (layout.pitLeft + layout.pitRight) * 0.5,
      y: layout.clawHomeY,
      openFactor: 1.0,
      targetCloseOpen: 0.14,
      swingAngle: 0,
      heldDoll: null,
      heldOffsetX: 0,
      heldOffsetY: 56,
      leftProngHit: false,
      rightProngHit: false,
      grabCandidate: null,
      grabSuccess: false,
      dropTriggeredMidway: false,
      willDropMidway: false,
      midDropProgress: 0.4,
      moveStartX: layout.pitLeft,
      stateTimer: 0
    };

    this._populatePit(20);

    if (this.ui) {
      this.ui.updateScores(0, 0, false);
      this.ui.updateLives(this.lives, this.maxLives);
    }
  }

  /**
   * Shuffles the 8 stage character concepts so each new connection/session starts with a random concept.
   */
  _initThemeOrder() {
    const order = [...CLAW_THEMES];
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    this.themeOrder = order;
  }

  getThemeForLevel(level = this.level) {
    const order = this.themeOrder && this.themeOrder.length > 0 ? this.themeOrder : CLAW_THEMES;
    const idx = Math.max(0, (level - 1) % order.length);
    return order[idx];
  }

  _sleepAllDolls() {
    for (const d of this.dolls) {
      d.vx = 0;
      d.vy = 0;
      d.angularVel = 0;
      d.stillTimer = 1.0;
      d.sleeping = true;
    }
  }

  _wakeAllDolls() {
    for (const d of this.dolls) {
      d.sleeping = false;
      d.stillTimer = 0;
    }
  }

  _wakeNearbyDolls(cx, cy, range = 130) {
    const rSq = range * range;
    for (const d of this.dolls) {
      const dx = d.x - cx;
      const dy = d.y - cy;
      if (dx * dx + dy * dy <= rSq) {
        d.sleeping = false;
        d.stillTimer = 0;
      }
    }
  }

  _ensureDollPhysicsProps(d) {
    if (d.radius == null) d.radius = ((d.radiusX || 30) + (d.radiusY || 30)) * 0.46;
    if (d.mass == null) d.mass = Math.max(0.4, ((d.radiusX || 30) * (d.radiusY || 30)) / 900);
    if (d.vx == null) d.vx = 0;
    if (d.vy == null) d.vy = 0;
    if (d.angle == null) d.angle = 0;
    if (d.angularVel == null) d.angularVel = 0;
    if (d.stillTimer == null) d.stillTimer = 0;
    if (d.sleeping == null) d.sleeping = false;
  }

  _populatePit(count = 22) {
    this.dolls = [];
    const layout = this.getLayout();
    const usableW = Math.max(160, layout.pitRight - layout.pitLeft - 56);

    const shuffle = (arr) => {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      return arr;
    };
    // Populate plush pile from the active stage's character concept + Golden Capsule + Bomb Doll!
    const themeDolls =
      this.currentTheme && Array.isArray(this.currentTheme.dolls) && this.currentTheme.dolls.length > 0
        ? this.currentTheme.dolls
        : CLAW_DOLL_TYPES;
    const targetDollCount = Math.max(14, count - 2);
    const pool = [];
    while (pool.length < targetDollCount) {
      pool.push(...shuffle([...themeDolls]));
    }
    const items = pool.slice(0, targetDollCount);
    // Place Golden Fever Capsule & Bomb Doll hazard near accessible upper-mid layers
    items.splice(Math.min(items.length, 15), 0, CLAW_SPECIAL_ITEMS.GOLDEN_CAPSULE);
    items.splice(Math.min(items.length, 17), 0, CLAW_SPECIAL_ITEMS.BOMB_DOLL);
    if (this.level >= 2 && items.length < count + 1) {
      items.push(CLAW_SPECIAL_ITEMS.BOMB_DOLL);
    }

    const cols = 7;
    const totalCount = items.length;
    for (let i = 0; i < totalCount; i++) {
      const spec = items[i];
      const col = i % cols;
      const layer = Math.floor(i / cols);
      const stagger = (layer % 2) * (usableW / (cols * 2.2));
      const baseX = layout.pitLeft + 28 + (col / (cols - 1)) * usableW + stagger + (this.rng() - 0.5) * 16;
      const physicsR = (spec.radiusX + spec.radiusY) * 0.46;
      const startY = layout.pitFloorY - physicsR - layer * 54 - this.rng() * 14;

      this.dolls.push({
        id: `${spec.id}_${i}_${Math.floor(this.rng() * 10000)}`,
        ...spec,
        radius: physicsR,
        mass: (spec.radiusX * spec.radiusY) / 900,
        x: clamp(baseX, layout.pitLeft + physicsR + 3, layout.pitRight - physicsR - 3),
        y: startY,
        vx: 0,
        vy: 0,
        angle: (this.rng() - 0.5) * 0.22,
        angularVel: 0,
        stillTimer: 0,
        sleeping: false
      });
    }

    // Settle pile stably using inelastic physics and put all cotton dolls cleanly to sleep!
    for (let s = 0; s < 100; s++) {
      this._stepDollPhysics(0.016, 4);
    }
    this._sleepAllDolls();
  }

  /**
   * Inelastic 2D cotton-plush stacking physics (restitution = 0 + strong damping + sleep threshold).
   * Once settled, dolls sit completely still with zero jitter and zero per-frame physics overhead!
   */
  _stepDollPhysics(dt, solverIterations = 4) {
    if (this.dolls.length === 0) return;

    let anyAwake = false;
    for (const d of this.dolls) {
      this._ensureDollPhysicsProps(d);
      if (!d.sleeping) {
        anyAwake = true;
      }
    }
    if (!anyAwake) return;

    const layout = this.getLayout();
    const gravity = 980;
    const airDamping = Math.max(0, 1 - dt * 2.4);

    const tiltAccelX = Math.sin(this.floorTiltAngle || 0) * gravity * 0.42;
    for (const d of this.dolls) {
      if (d.sleeping) continue;
      d.vx += tiltAccelX * dt;
      d.vy += gravity * dt;
      d.vx *= airDamping;
      d.vy *= airDamping;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.angle += d.angularVel * dt;
      d.angularVel *= Math.max(0, 1 - dt * 8.0);
    }

    const slop = 0.45; // Prevents microscopic jitter loops between stacked inelastic bodies
    const posPercent = 0.45;

    for (let iter = 0; iter < solverIterations; iter++) {
      // 1. Doll-vs-Doll completely inelastic (restitution = 0) contact + high cotton friction
      for (let i = 0; i < this.dolls.length; i++) {
        const a = this.dolls[i];
        for (let j = i + 1; j < this.dolls.length; j++) {
          const b = this.dolls[j];
          if (a.sleeping && b.sleeping) continue;

          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const minDist = a.radius + b.radius;
          const distSq = dx * dx + dy * dy;

          if (distSq < minDist * minDist) {
            const dist = Math.sqrt(distSq) || 0.001;
            const nx = dx / dist;
            const ny = dy / dist;
            const rawOverlap = minDist - dist;

            // Wake sleeping neighbor ONLY on significant impact (> 1.5px overlap or fast speed)
            const relSpeedSq = (b.vx - a.vx) ** 2 + (b.vy - a.vy) ** 2;
            if ((a.sleeping || b.sleeping) && (rawOverlap > 1.8 || relSpeedSq > 900)) {
              a.sleeping = false;
              b.sleeping = false;
              a.stillTimer = 0;
              b.stillTimer = 0;
            }
            if (a.sleeping && b.sleeping) continue;

            const corr = Math.max(0, rawOverlap - slop) * posPercent;
            const invMassA = a.sleeping ? 0 : 1 / a.mass;
            const invMassB = b.sleeping ? 0 : 1 / b.mass;
            const invTotal = invMassA + invMassB;
            if (invTotal > 0 && corr > 0) {
              a.x -= nx * corr * (invMassA / invTotal);
              a.y -= ny * corr * (invMassA / invTotal);
              b.x += nx * corr * (invMassB / invTotal);
              b.y += ny * corr * (invMassB / invTotal);
            }

            const rvx = b.vx - a.vx;
            const rvy = b.vy - a.vy;
            const velAlongNormal = rvx * nx + rvy * ny;
            if (velAlongNormal < 0 && invTotal > 0) {
              // Plush dolls have ZERO bounce (restitution = 0)!
              const jImp = (-(1 + PLUSH_RESTITUTION) * velAlongNormal) / invTotal;
              a.vx -= jImp * invMassA * nx;
              a.vy -= jImp * invMassA * ny;
              b.vx += jImp * invMassB * nx;
              b.vy += jImp * invMassB * ny;

              // Strong cotton surface friction stops rolling/sliding quickly
              const tx = -ny;
              const ty = nx;
              const tangentVel = rvx * tx + rvy * ty;
              const jt = -tangentVel * 0.45 / invTotal;
              a.vx -= jt * invMassA * tx;
              a.vy -= jt * invMassA * ty;
              b.vx += jt * invMassB * tx;
              b.vy += jt * invMassB * ty;
              a.angularVel *= 0.72;
              b.angularVel *= 0.72;
            }
          }
        }
      }

      // 2. Pit Walls & Floor (inelastic, no bounce)
      for (const d of this.dolls) {
        if (d.sleeping) continue;
        const r = d.radius;
        if (d.x - r < layout.pitLeft) {
          d.x = layout.pitLeft + r;
          if (d.vx < 0) d.vx = 0;
        } else if (d.x + r > layout.pitRight) {
          d.x = layout.pitRight - r;
          if (d.vx > 0) d.vx = 0;
        }

        const floorStopY = layout.pitFloorY - d.radiusY * 0.85;
        if (d.y > floorStopY) {
          d.y = floorStopY;
          if (d.vy > 0) d.vy = 0;
          d.vx *= 0.62;
          d.angularVel *= 0.6;
        }
      }
    }

    // 3. Sleep stabilization check (kill tiny jitter speeds cleanly)
    for (const d of this.dolls) {
      if (d.sleeping) continue;
      const speed = Math.hypot(d.vx, d.vy);
      if (speed < 18 && Math.abs(d.angularVel) < 0.35) {
        d.stillTimer += dt;
        if (d.stillTimer >= 0.24) {
          d.vx = 0;
          d.vy = 0;
          d.angularVel = 0;
          d.sleeping = true;
        }
      } else {
        d.stillTimer = 0;
      }
    }
  }

  /**
   * Computes articulated 2-link prong geometry in world coordinates for physics & rendering.
   */
  getClawProngGeometry() {
    const cx = this.claw.x;
    const cy = this.claw.y;
    const swing = this.claw.swingAngle || 0;
    const cosS = Math.cos(swing);
    const sinS = Math.sin(swing);

    const toWorld = (lx, ly) => ({
      x: cx + lx * cosS - ly * sinS,
      y: cy + lx * sinS + ly * cosS
    });

    const spreadRad = 0.12 + this.claw.openFactor * 0.74;
    const inwardRad = 0.52 - this.claw.openFactor * 0.42;

    const sides = [-1, 1];
    const prongs = {};
    for (const side of sides) {
      const shLocal = { x: side * 20, y: 4 };
      const elLocal = {
        x: shLocal.x + side * Math.sin(spreadRad) * 44,
        y: shLocal.y + Math.cos(spreadRad) * 44
      };
      const tipLocal = {
        x: elLocal.x - side * Math.sin(inwardRad) * 44,
        y: elLocal.y + Math.cos(inwardRad) * 44
      };
      prongs[side < 0 ? 'left' : 'right'] = {
        side,
        shoulder: toWorld(shLocal.x, shLocal.y),
        elbow: toWorld(elLocal.x, elLocal.y),
        tip: toWorld(tipLocal.x, tipLocal.y)
      };
    }

    return {
      hub: toWorld(0, 6),
      pocketCenter: toWorld(0, 56),
      left: prongs.left,
      right: prongs.right
    };
  }

  /**
   * Checks descending claw contact against pit dolls:
   * - Grazing outer tips gently nudge dolls aside
   * - Meeting a doll beneath the hub / inside the open claw span stops descent so prongs close!
   */
  _checkDescentContact() {
    const geom = this.getClawProngGeometry();
    let metDoll = null;
    const prongR = 9;

    const prongSegments = [
      [geom.left.shoulder, geom.left.elbow],
      [geom.left.elbow, geom.left.tip],
      [geom.right.shoulder, geom.right.elbow],
      [geom.right.elbow, geom.right.tip]
    ];

    for (const d of this.dolls) {
      this._ensureDollPhysicsProps(d);

      // Check pocket cradle depth right over doll center so prongs wrap around the doll's waist!
      const dxPocket = d.x - geom.pocketCenter.x;
      const dyPocket = d.y - geom.pocketCenter.y;
      const horizontalAlign = Math.abs(dxPocket) <= d.radiusX + 18;
      if (horizontalAlign && dyPocket >= -18 && dyPocket <= 18) {
        if (!metDoll || d.y < metDoll.y) {
          metDoll = d;
        }
      }

      // Check physical segment contact on outer prongs
      for (const [a, b] of prongSegments) {
        const cp = closestPointOnSegment(d.x, d.y, a.x, a.y, b.x, b.y);
        const dx = d.x - cp.x;
        const dy = d.y - cp.y;
        const minDist = d.radius + prongR;
        const distSq = dx * dx + dy * dy;
        if (distSq < minDist * minDist) {
          const dist = Math.sqrt(distSq) || 0.001;
          const nx = dx / dist;
          const ny = dy / dist;
          d.sleeping = false;
          d.stillTimer = 0;

          // If prong tip hits top of a doll when pocket is deep enough to enclose it, stop to grab!
          if (ny > 0.45 && dyPocket <= 24 && Math.abs(d.x - geom.hub.x) <= d.radiusX + CLAW_GRIP_HALF_WIDTH * 0.65) {
            if (!metDoll || d.y < metDoll.y) {
              metDoll = d;
            }
          } else {
            // Outer brush gently shifts doll horizontally
            const pen = minDist - dist;
            d.x += nx * pen * 0.35;
            d.vx += nx * 38;
          }
        }
      }
    }

    return metDoll;
  }

  /**
   * Physical prong-closing simulation during GRABBING:
   * Left & right forearm segments close inward and collide physically with dolls.
   * Dolls hit symmetrically inside the grip span get pulled & centered into the cradle;
   * dolls struck off-center get pushed outward by the closing prong!
   */
  _stepGrabbingProngPhysics(dt) {
    const geom = this.getClawProngGeometry();
    const prongR = 8;
    let bestTrapped = null;
    let bestScore = -1;

    this.claw.leftProngHit = false;
    this.claw.rightProngHit = false;

    for (const d of this.dolls) {
      this._ensureDollPhysicsProps(d);

      const cpL = closestPointOnSegment(d.x, d.y, geom.left.elbow.x, geom.left.elbow.y, geom.left.tip.x, geom.left.tip.y);
      const cpR = closestPointOnSegment(d.x, d.y, geom.right.elbow.x, geom.right.elbow.y, geom.right.tip.x, geom.right.tip.y);

      const distL = Math.hypot(d.x - cpL.x, d.y - cpL.y);
      const distR = Math.hypot(d.x - cpR.x, d.y - cpR.y);
      const touchThresh = d.radius + prongR + 4;

      const hitL = distL <= touchThresh;
      const hitR = distR <= touchThresh;

      if (hitL) {
        this.claw.leftProngHit = true;
        d.sleeping = false;
        d.stillTimer = 0;
        if (cpL.x <= d.x) {
          // Left prong pressing from left side -> nudges doll inward toward pocket center
          const pen = Math.max(0, d.radius + prongR - distL);
          d.x += pen * 0.35;
          d.vx += 24 * dt * 20;
        } else {
          // Left prong outside right side -> pushes doll away
          d.vx -= 90;
        }
      }

      if (hitR) {
        this.claw.rightProngHit = true;
        d.sleeping = false;
        d.stillTimer = 0;
        if (cpR.x >= d.x) {
          // Right prong pressing from right side -> nudges doll inward toward pocket center
          const pen = Math.max(0, d.radius + prongR - distR);
          d.x -= pen * 0.35;
          d.vx -= 24 * dt * 20;
        } else {
          // Right prong outside left side -> pushes doll away
          d.vx += 90;
        }
      }

      // Check physical cradle containment between closed tips
      const cov = computeDollCoverage(this.claw.x, geom.pocketCenter.y, d);
      if (cov >= MIN_DOLL_COVERAGE && (hitL || hitR || Math.abs(d.x - this.claw.x) <= d.radiusX * 0.85)) {
        const trapScore = cov + (hitL && hitR ? 0.5 : 0);
        if (trapScore > bestScore) {
          bestScore = trapScore;
          bestTrapped = d;
        }
      }
    }

    if (bestTrapped) {
      this.claw.grabCandidate = bestTrapped;
      // Target prong stop angle matches the doll's actual physical width!
      this.claw.targetCloseOpen = clamp((bestTrapped.radiusX - 18) / 48, 0.24, 0.62);
    } else {
      this.claw.targetCloseOpen = 0.12;
    }
  }

  start() {
    this.reset();
    this.state = 'PLAYING';
  }

  stop() {
    this.state = 'IDLE';
  }

  setPointerX(screenX) {
    if (screenX == null) return;
    const layout = this.getLayout();
    this.pointerX = clamp(screenX, layout.pitLeft + 18, layout.pitRight - 18);
  }

  triggerDrop() {
    if (this.state !== 'PLAYING' || this.clawState !== ClawState.AIMING) return false;
    this.clawState = ClawState.DESCENDING;
    this.claw.stateTimer = 0;
    this.claw.openFactor = 1.0;
    this.claw.targetCloseOpen = 0.14;
    this.claw.heldDoll = null;
    this.claw.grabCandidate = null;
    this.claw.grabSuccess = false;
    this.claw.willDropMidway = false;
    this.claw.dropTriggeredMidway = false;
    this.attemptCount++;
    this._spawnFloatingText('⬇️ 집게 하강!', this.claw.x, this.claw.y + 62, '#38bdf8', 1.1);
    if (this.sound && typeof this.sound.playClawDrop === 'function') {
      this.sound.playClawDrop();
    }
    return true;
  }

  _extractHeadNormX(poses, fallbackHeadPose, mirror = true) {
    let head = null;
    if (poses && poses.length > 0 && poses[0]) {
      const lm = poses[0];
      if (isVisible(lm[0])) head = lm[0];
      else if (isVisible(lm[11]) && isVisible(lm[12])) {
        head = { x: (lm[11].x + lm[12].x) * 0.5, y: (lm[11].y + lm[12].y) * 0.5 };
      }
    } else if (fallbackHeadPose && typeof fallbackHeadPose.x === 'number') {
      head = fallbackHeadPose;
    }

    if (!head) return null;
    const rawMirrored = mirror ? 1.0 - head.x : head.x;
    return clamp(0.5 + (rawMirrored - 0.5) * 1.85, 0, 1);
  }

  _pickTargetDoll(clawX, clawY) {
    let bestDoll = null;
    let bestScore = 0;

    for (const doll of this.dolls) {
      const cov = computeDollCoverage(clawX, clawY, doll);
      if (cov <= 0) continue;
      const heightBonus = 1 - clamp((doll.y - 250) / 600, 0, 0.35);
      const weighted = cov * heightBonus;
      if (weighted > bestScore) {
        bestScore = weighted;
        bestDoll = doll;
      }
    }

    const bestCoverage = bestDoll ? computeDollCoverage(clawX, clawY, bestDoll) : 0;
    return { doll: bestDoll, coverage: bestCoverage };
  }

  _consumeLifeWithMessage(msg, x, y, color = '#f87171') {
    this.lives = Math.max(0, this.lives - 1);
    this.onLivesChanged(this.lives);
    this.shakeTimer = 0.25;
    if (this.ui) {
      this.ui.updateLives(this.lives, this.maxLives);
    }
    this._spawnFloatingText(msg, x, y, color, 1.15);
    if (this.sound && typeof this.sound.playClawSlip === 'function') {
      this.sound.playClawSlip();
    }
    if (this.lives <= 0) {
      this.state = 'GAMEOVER';
      this.onGameOver();
    }
  }

  _resolveGrabAtBottom() {
    const geom = this.getClawProngGeometry();
    const { doll, coverage } = this._pickTargetDoll(this.claw.x, geom.pocketCenter.y);

    if (!doll || coverage < MIN_DOLL_COVERAGE) {
      if (doll && coverage > 0.06) {
        const pushDir = doll.x >= this.claw.x ? 1 : -1;
        doll.sleeping = false;
        doll.stillTimer = 0;
        doll.vx += pushDir * 110;
        doll.angularVel += pushDir * 2.2;
      }
      const tip =
        doll && coverage > 0.08
          ? `😅 너무 얕게 닿았어요! (${Math.round(coverage * 100)}% < ${Math.round(MIN_DOLL_COVERAGE * 100)}%)`
          : '💨 허공을 집었어요!';
      this._consumeLifeWithMessage(tip, this.claw.x, this.claw.y - 22, '#94a3b8');
      this.claw.grabSuccess = false;
      this.clawState = ClawState.CARRY_UP;
      return;
    }

    // Check special bomb trap contact first or evaluate physical grip probability (70% normal, 100% during Golden Fever!)
    const isBomb = doll.specialType === 'BOMB';
    const isFever = this.feverCharges > 0 && !isBomb;
    const grabProb = isFever ? 1.0 : GRAB_SUCCESS_PROB;

    if (this.rng() < grabProb) {
      const idx = this.dolls.indexOf(doll);
      if (idx !== -1) this.dolls.splice(idx, 1);
      // Wake neighbors underneath so piled upper dolls collapse physically into the vacated space!
      this._wakeNearbyDolls(doll.x, doll.y, 150);

      if (isFever) {
        this.feverCharges = Math.max(0, this.feverCharges - 1);
      }

      this.claw.heldDoll = doll;
      this.claw.heldWithFever = isFever;
      this.claw.heldOffsetX = clamp((doll.x - this.claw.x) * 0.25, -10, 10);
      this.claw.heldOffsetY = Math.max(48, doll.radiusY * 0.9 + 20);
      this.claw.openFactor = clamp((doll.radiusX - 18) / 48, 0.24, 0.62);
      this.claw.grabSuccess = true;
      this._spawnBurst(doll.x, doll.y, doll.bodyColor, 12, 160);
      const grabMsg = isBomb
        ? '💣 으악! 폭탄을 집었다!!'
        : isFever
          ? '⚡ 황금 피버 100% 포획!'
          : '✊ 꽉 잡았다!!';
      this._spawnFloatingText(grabMsg, this.claw.x, this.claw.y - 34, isBomb ? '#ef4444' : isFever ? '#fde047' : '#4ade80', 1.25);
      if (!isBomb) {
        this.celebrateCollection('GRAB', doll);
      }
      if (this.sound && typeof this.sound.playClawGrab === 'function') {
        this.sound.playClawGrab();
      }
    } else {
      this.claw.grabSuccess = false;
      this.claw.heldWithFever = false;
      const slipDir = doll.x >= this.claw.x ? 1 : -1;
      doll.sleeping = false;
      doll.stillTimer = 0;
      doll.vx += slipDir * 65;
      doll.vy += 40;
      this._consumeLifeWithMessage('💦 앗! 집게에서 미끄러졌다!', this.claw.x, this.claw.y - 28, '#fbbf24');
    }

    this.clawState = ClawState.CARRY_UP;
  }

  /**
   * A-1: Jump / Clap Cabinet Shake ("통 흔들기 찬스").
   * Jolts dolls in the pit and dislodges hanging/nearby dolls into the prize chute!
   */
  triggerCabinetShake() {
    if (this.state !== 'PLAYING' || this.shakeCharges <= 0 || this.shakeCooldown > 0) return false;
    this.shakeCharges--;
    this.shakeCooldown = 1.8;
    this.cabinetShakeTimer = 0.65;
    this.shakeTimer = 0.45;
    this._wakeAllDolls();

    const layout = this.getLayout();
    for (const d of this.dolls) {
      d.vx += (this.rng() - 0.5) * 260 - 35;
      d.vy -= 120 + this.rng() * 110;
      d.angularVel += (this.rng() - 0.5) * 4;
    }

    // Dislodge nearby/carried doll right into the prize chute if close!
    if (this.claw.heldDoll && this.claw.heldDoll.specialType !== 'BOMB' && this.claw.x <= layout.dividerX + 120) {
      this._releaseDollToChute();
      this.claw.openFactor = 0.9;
    } else {
      for (let i = this.dolls.length - 1; i >= 0; i--) {
        const d = this.dolls[i];
        if (d.specialType !== 'BOMB' && d.x <= layout.pitLeft + d.radiusX + 42 && d.y <= layout.dividerTopY + 55) {
          this.dolls.splice(i, 1);
          const chuteCenterY = (layout.dividerTopY + (layout.cabBottom - 12)) * 0.5;
          this.chuteDolls.push({
            doll: d,
            x: layout.chuteCenterX,
            y: d.y,
            vx: 0,
            vy: 80,
            angle: 0,
            angularVel: 2,
            targetCenterY: chuteCenterY,
            isVanishing: false,
            vanishTimer: 0,
            vanishDuration: 0.42,
            scale: 1.0,
            alpha: 1.0
          });
          break;
        }
      }
    }

    this._spawnFloatingText('⚡ 통 흔들기! 흔들흔들!', this.width * 0.5, layout.railY + 75, '#38bdf8', 1.3);
    if (this.sound && typeof this.sound.playClawShake === 'function') {
      this.sound.playClawShake();
    }
    return true;
  }

  /**
   * A-3: Bomb Doll Explosion — blasts nearby pile dolls apart & deducts 1 heart.
   */
  _triggerBombExplosion(bx, by) {
    this._wakeAllDolls();
    for (const d of this.dolls) {
      const dx = d.x - bx;
      const dy = d.y - by;
      const dist = Math.max(40, Math.hypot(dx, dy));
      if (dist < 260) {
        const force = (1 - dist / 260) * 420;
        d.vx += (dx / dist) * force;
        d.vy -= Math.abs((dy / dist) * force * 0.5) + 180;
        d.angularVel += (this.rng() - 0.5) * 6;
      }
    }
    this._spawnBurst(bx, by, '#ef4444', 24, 280);
    this._spawnBurst(bx, by, '#facc15', 14, 210);
    this.shakeTimer = 0.55;
    if (this.sound && typeof this.sound.playClawBomb === 'function') {
      this.sound.playClawBomb();
    }
    this._consumeLifeWithMessage('💥 펑! 시한폭탄 폭발! -1❤️', bx, by - 30, '#ef4444');
  }

  /**
   * A-5: Checks Collection Set Bonuses across caught dolls on the Left & Right shelves.
   */
  _checkSetBonuses() {
    const kinds = this.caughtDolls.map((d) => d.kind);
    const counts = {};
    for (const k of kinds) {
      if (k !== 'CAPSULE' && k !== 'BOMB') {
        counts[k] = (counts[k] || 0) + 1;
      }
    }

    // Set 1: Fuggler + Monchhichi + Usahana Iconic Trio -> +500 pts & Full Heart Recovery!
    if (
      !this.achievedSets.has('TRIO_UNIQUE') &&
      counts['FUGGLER'] >= 1 &&
      counts['MONCHHICHI'] >= 1 &&
      counts['USAHANA'] >= 1
    ) {
      this.achievedSets.add('TRIO_UNIQUE');
      this.score += 500;
      this.onScore(this.score);
      this.lives = this.maxLives;
      this.onLivesChanged(this.lives);
      if (this.ui) {
        this.ui.updateScores(this.score, 0, false);
        this.ui.updateLives(this.lives, this.maxLives);
        if (typeof this.ui.showHeal === 'function') this.ui.showHeal();
      }
      this._spawnFloatingText('🌟 개성 3총사 세트 완성! +500 & 풀하트!', this.width * 0.5, 190, '#fde047', 1.35);
      if (this.sound && typeof this.sound.playClawFever === 'function') this.sound.playClawFever();
    }

    // Set 2: Triple identical dolls -> +300 pts & +1 Shake Charge
    const matchedKind = Object.keys(counts).find((k) => counts[k] >= 3);
    if (!this.achievedSets.has('TRIPLE_MATCH') && matchedKind) {
      this.achievedSets.add('TRIPLE_MATCH');
      this.score += 300;
      this.onScore(this.score);
      this.shakeCharges = Math.min(4, this.shakeCharges + 1);
      if (this.ui) this.ui.updateScores(this.score, 0, false);
      this._spawnFloatingText('👑 트리플 세트 완성! +300 & 흔들기+1!', this.width * 0.5, 225, '#38bdf8', 1.3);
      if (this.sound && typeof this.sound.playClawFever === 'function') this.sound.playClawFever();
    }

    // Set 3: 5+ different doll varieties -> +250 pts & +1 Fever Charge
    if (!this.achievedSets.has('VARIETY_5') && Object.keys(counts).length >= 5) {
      this.achievedSets.add('VARIETY_5');
      this.score += 250;
      this.onScore(this.score);
      this.feverCharges += 1;
      if (this.ui) this.ui.updateScores(this.score, 0, false);
      this._spawnFloatingText('🌈 5종 도감 세트! +250 & 피버+1!', this.width * 0.5, 260, '#f472b6', 1.3);
      if (this.sound && typeof this.sound.playClawFever === 'function') this.sound.playClawFever();
    }
  }

  _dropHeldDollIntoPit(isMidwayDrop = false) {
    const doll = this.claw.heldDoll;
    if (!doll) return;
    this.claw.heldDoll = null;
    const layout = this.getLayout();

    doll.x = clamp(
      this.claw.x + this.claw.heldOffsetX,
      layout.pitLeft + doll.radius + 4,
      layout.pitRight - doll.radius - 4
    );
    doll.y = this.claw.y + this.claw.heldOffsetY;
    doll.vx = isMidwayDrop ? -35 : 0;
    doll.vy = 55;
    doll.angularVel = isMidwayDrop ? -1.8 : 0;
    doll.sleeping = false;
    doll.stillTimer = 0;
    this.dolls.push(doll);
  }

  _releaseDollToChute() {
    const doll = this.claw.heldDoll;
    if (!doll) return;
    this.claw.heldDoll = null;
    const layout = this.getLayout();
    const chuteCenterY = (layout.dividerTopY + (layout.cabBottom - 12)) * 0.5;

    this.chuteDolls.push({
      doll,
      x: layout.chuteCenterX,
      y: this.claw.y + this.claw.heldOffsetY,
      vx: 0,
      vy: 90,
      angle: doll.angle || 0,
      angularVel: 2.2,
      targetCenterY: chuteCenterY,
      isVanishing: false,
      vanishTimer: 0,
      vanishDuration: 0.42,
      scale: 1.0,
      alpha: 1.0
    });
  }

  _awardCaughtDoll(doll) {
    if (doll.specialType === 'BOMB') {
      const layout = this.getLayout();
      this._triggerBombExplosion(layout.chuteCenterX, layout.pitFloorY - 80);
      return;
    }

    this.caughtCount++;
    doll.caughtAnim = 1.0;
    this.caughtDolls.push(doll);
    this._addCollectionPet(doll);
    this.score += doll.points;
    this.onScore(this.score);
    if (this.ui) {
      this.ui.updateScores(this.score, 0, false);
    }

    let gainedHeart = false;
    if (this.lives < this.maxLives) {
      this.lives++;
      gainedHeart = true;
      this.onLivesChanged(this.lives);
      if (this.ui) {
        this.ui.updateLives(this.lives, this.maxLives);
        if (typeof this.ui.showHeal === 'function') this.ui.showHeal();
      }
    }

    // A-2: Golden Fever Capsule awards 2 guaranteed 100%-grab / 0%-drop fever drops!
    if (doll.specialType === 'FEVER') {
      this.feverCharges += 2;
      this._spawnFloatingText('✨ 황금 피버 발동! 2회 100% 잡기!', this.width * 0.5, 160, '#fde047', 1.35);
      if (this.sound && typeof this.sound.playClawFever === 'function') {
        this.sound.playClawFever();
      }
    }

    const layout = this.getLayout();
    const chuteCenterY = (layout.dividerTopY + (layout.cabBottom - 12)) * 0.5;
    this._spawnBurst(layout.chuteCenterX, chuteCenterY, doll.bodyColor, 18, 210);
    this.celebrateCollection('WIN', doll);
    const heartSuffix = gainedHeart ? ' +1❤️' : '';
    this._spawnFloatingText(
      `🎉 ${doll.name} 획득! +${doll.points}${heartSuffix}`,
      layout.chuteCenterX + 75,
      layout.pitFloorY - 95,
      '#fde047',
      1.3
    );
    if (this.sound && typeof this.sound.playClawWin === 'function') {
      this.sound.playClawWin();
    }

    // A-4: Level Up every 4 caught dolls (advances stage character concept, backdrop/border, tilting floor & Lv2+ flying hazards!)
    const nextLevel = 1 + Math.floor(this.caughtCount / 4);
    if (nextLevel > this.level) {
      this.level = nextLevel;
      this.currentTheme = this.getThemeForLevel(this.level);
      this._cachedGradKey = '';
      this.shakeCharges = Math.min(4, this.shakeCharges + 1);
      this._populatePit(20);
      this._syncFlyingHazards(true);
      this._spawnFloatingText(
        `🎡 STAGE ${this.level}: ${this.currentTheme.name}!`,
        this.width * 0.5,
        layout.railY + 58,
        this.currentTheme.palette.borderGlow || '#a855f7',
        1.25
      );
      if (this.level === 2) {
        this._spawnFloatingText(
          `⚠️ ${this.currentTheme.hazard.name} 출현! 정중앙 일치 시 포획!`,
          this.width * 0.5,
          layout.railY + 94,
          '#fde047',
          1.12
        );
      }
    }

    // A-5: Collection Set Bonuses
    this._checkSetBonuses();

    if (this.dolls.length <= 10) {
      this._populatePit(20);
      this._spawnFloatingText('🧸 인형 가득 보충!', this.width * 0.5, layout.railY + 95, '#38bdf8', 1.15);
    }
  }

  /**
   * Ensures Level 2+ flying disruptors matching the active stage theme are populated.
   */
  _syncFlyingHazards(forceReset = false) {
    if (this.level < 2) {
      this.flyingHazards = [];
      return;
    }
    if (forceReset) {
      this.flyingHazards = [];
      this.hazardRespawnTimer = 0;
    }
    const desiredCount = Math.min(2, this.level - 1);
    if (this.flyingHazards.length >= desiredCount || this.hazardRespawnTimer > 0) return;

    const layout = this.getLayout();
    const spec =
      this.currentTheme && this.currentTheme.hazard
        ? this.currentTheme.hazard
        : CLAW_THEMES[0].hazard;

    while (this.flyingHazards.length < desiredCount) {
      const idx = this.flyingHazards.length;
      const fromLeft = idx % 2 === 0;
      const startX = fromLeft ? layout.pitLeft + 36 : layout.pitRight - 36;
      const baseY = clamp(layout.railY + 118 + idx * 62, layout.railY + 90, layout.pitFloorY - 140);
      const speed = 128 + idx * 24 + Math.min(48, (this.level - 2) * 12);
      this.flyingHazards.push({
        id: `${spec.id}_${idx}_${Math.floor(this.rng() * 10000)}`,
        ...spec,
        radius: 26,
        x: startX,
        y: baseY,
        baseY,
        vx: fromLeft ? speed : -speed,
        phase: idx * 1.7 + this.rng() * 1.5,
        amp: 24 + this.rng() * 16,
        freq: 2.3 + this.rng() * 1.1,
        hitCooldown: 0,
        disruptMode: idx % 2 === 0 ? 'BUMP' : 'SNATCH'
      });
    }
  }

  _updateFlyingHazards(dt) {
    if (this.level < 2) {
      this.flyingHazards = [];
      return;
    }
    if (this.hazardRespawnTimer > 0) {
      this.hazardRespawnTimer = Math.max(0, this.hazardRespawnTimer - dt);
    }
    this._syncFlyingHazards(false);

    const layout = this.getLayout();
    const minX = layout.pitLeft + 24;
    const maxX = layout.pitRight - 24;
    const minY = layout.railY + 88;
    const maxY = layout.pitFloorY - 125;

    for (const h of this.flyingHazards) {
      if (h.hitCooldown > 0) h.hitCooldown = Math.max(0, h.hitCooldown - dt);
      h.x += h.vx * dt;
      if (h.x <= minX) {
        h.x = minX;
        h.vx = Math.abs(h.vx);
        h.disruptMode = h.disruptMode === 'BUMP' ? 'SNATCH' : 'BUMP';
      } else if (h.x >= maxX) {
        h.x = maxX;
        h.vx = -Math.abs(h.vx);
        h.disruptMode = h.disruptMode === 'BUMP' ? 'SNATCH' : 'BUMP';
      }
      h.phase += h.freq * dt;
      h.y = clamp(h.baseY + Math.sin(h.phase) * h.amp, minY, maxY);
    }
  }

  _captureFlyingHazardAsPrize(h, index) {
    this.flyingHazards.splice(index, 1);
    this.hazardRespawnTimer = 2.6;
    const prize = {
      ...h,
      radius: (h.radiusX + h.radiusY) * 0.46,
      isFlyingCollector: true
    };
    this.claw.heldDoll = prize;
    this.claw.heldWithFever = true; // Precision center-snipe rewards clean carry into collection!
    this.claw.heldOffsetX = 0;
    this.claw.heldOffsetY = 52;
    this.claw.openFactor = 0.28;
    this.claw.grabSuccess = true;
    this.clawState = ClawState.CARRY_UP;
    this._spawnBurst(h.x, h.y, '#4ade80', 16, 190);
    this._spawnFloatingText(`🎯 정중앙 일치! ${h.name} 컬렉션 합류!`, this.claw.x, this.claw.y - 28, '#4ade80', 1.25);
    this.celebrateCollection('GRAB', prize);
    if (this.sound && typeof this.sound.playClawGrab === 'function') {
      this.sound.playClawGrab();
    }
  }

  _handleFlyingHazardInteractions() {
    if (this.level < 2 || this.flyingHazards.length === 0) return;

    const geom = this.getClawProngGeometry();
    const layout = this.getLayout();

    if (this.clawState === ClawState.DESCENDING) {
      for (let i = 0; i < this.flyingHazards.length; i++) {
        const h = this.flyingHazards[i];
        if (h.hitCooldown > 0) continue;

        const dx = h.x - geom.pocketCenter.x;
        const dy = h.y - geom.pocketCenter.y;
        const centerDist = Math.hypot(dx, dy);

        // 1. Exact center match -> Captures flying object cleanly into collection!
        if (centerDist <= FLYING_CENTER_MATCH_DIST) {
          this._captureFlyingHazardAsPrize(h, i);
          return;
        }

        // Wait if flying hazard is directly underneath pocket waiting for claw center to descend onto it
        if (Math.abs(dx) <= FLYING_CENTER_MATCH_DIST && dy > 0 && dy <= 52) {
          continue;
        }

        const hubDist = Math.hypot(h.x - geom.hub.x, h.y - geom.hub.y);
        if (centerDist <= FLYING_COLLISION_RADIUS || hubDist <= 42) {
          if (h.disruptMode === 'SNATCH' && h.y >= geom.hub.y + 8 && centerDist <= 46) {
            // 2. Caught off-center instead of a doll -> deducts 1 heart!
            h.vx = -h.vx;
            h.hitCooldown = 1.1;
            this.claw.grabSuccess = false;
            this.claw.heldDoll = null;
            this.claw.openFactor = 0.24;
            this.clawState = ClawState.CARRY_UP;
            this._spawnBurst(h.x, h.y, '#ef4444', 14, 175);
            this._consumeLifeWithMessage(`💥 ${h.name}에게 걸렸다! -1❤️`, h.x, h.y - 24, '#ef4444');
            return;
          } else {
            // 3. Nudges/moves descending claw horizontally!
            const shoveDir = Math.abs(h.vx) > 5 ? Math.sign(h.vx) : (h.x <= this.claw.x ? 1 : -1);
            this.claw.x = clamp(this.claw.x + shoveDir * 58, layout.pitLeft + 24, layout.pitRight - 24);
            this.claw.targetX = this.claw.x;
            this.claw.swingAngle = clamp(-shoveDir * 0.25, -0.28, 0.28);
            h.vx = -h.vx;
            h.hitCooldown = 0.95;
            this._spawnBurst(h.x, h.y, '#38bdf8', 12, 160);
            this._spawnFloatingText(`💨 쿵! ${h.name} 충돌로 집게 이동!`, this.claw.x, this.claw.y - 26, '#38bdf8', 1.18);
            return;
          }
        }
      }
    } else if (this.clawState === ClawState.GRABBING) {
      for (let i = 0; i < this.flyingHazards.length; i++) {
        const h = this.flyingHazards[i];
        if (h.hitCooldown > 0) continue;

        const centerDist = Math.hypot(h.x - geom.pocketCenter.x, h.y - geom.pocketCenter.y);
        if (centerDist <= FLYING_CENTER_MATCH_DIST) {
          this._captureFlyingHazardAsPrize(h, i);
          return;
        }
        if (centerDist <= FLYING_COLLISION_RADIUS) {
          // Off-center grab intercepted by flying obstacle -> loses heart!
          h.vx = -h.vx;
          h.hitCooldown = 1.1;
          this.claw.heldDoll = null;
          this.claw.grabCandidate = null;
          this.claw.grabSuccess = false;
          this.clawState = ClawState.CARRY_UP;
          this._spawnBurst(h.x, h.y, '#ef4444', 14, 175);
          this._consumeLifeWithMessage(`💥 ${h.name} 대신 잡혔다! -1❤️`, h.x, h.y - 24, '#ef4444');
          return;
        }
      }
    } else if (
      (this.clawState === ClawState.CARRY_UP || this.clawState === ClawState.CARRY_MOVE) &&
      this.claw.heldDoll &&
      !this.claw.heldDoll.isFlyingCollector
    ) {
      const heldX = this.claw.x + this.claw.heldOffsetX;
      const heldY = this.claw.y + this.claw.heldOffsetY;
      for (let i = 0; i < this.flyingHazards.length; i++) {
        const h = this.flyingHazards[i];
        if (h.hitCooldown > 0) continue;

        const distHeld = Math.hypot(h.x - heldX, h.y - heldY);
        const distHub = Math.hypot(h.x - geom.hub.x, h.y - geom.hub.y);
        if (distHeld <= FLYING_COLLISION_RADIUS || distHub <= 40) {
          // 4. Knocks held doll loose while grabbing/carrying!
          this.claw.openFactor = 0.88;
          this._dropHeldDollIntoPit(true);
          h.vx = -h.vx;
          h.hitCooldown = 1.1;
          this.shakeTimer = 0.28;
          this._spawnBurst(heldX, heldY, '#fb7185', 14, 180);
          this._spawnFloatingText(`😱 ${h.name} 방해! 옮기던 인형을 놓쳤다!`, this.claw.x, this.claw.y + 72, '#fb7185', 1.22);
          if (this.sound && typeof this.sound.playClawSlip === 'function') {
            this.sound.playClawSlip();
          }
          if (this.clawState === ClawState.CARRY_MOVE) {
            this.clawState = ClawState.RETURNING;
            this.claw.stateTimer = 0;
          }
          return;
        }
      }
    }
  }

  _spawnBurst(x, y, color, count = 12, speed = 160) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = speed * (0.4 + Math.random() * 0.8);
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 35,
        radius: 3 + Math.random() * 4,
        color,
        life: 0.48 + Math.random() * 0.22,
        maxLife: 0.7
      });
    }
  }

  _spawnFloatingText(text, x, y, color = '#fde047', scale = 1.0) {
    this.floatingTexts.push({
      text,
      x: clamp(x, 140, Math.max(160, this.width - 140)),
      y,
      color,
      scale,
      life: 1.2,
      maxLife: 1.2
    });
  }

  _updateEffects(dt) {
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);

    for (const cd of this.caughtDolls) {
      if (cd.caughtAnim > 0) {
        cd.caughtAnim = Math.max(0, cd.caughtAnim - dt * 2.5);
      }
    }

    this._updateCollectionPets(dt);

    for (let i = this.exitEffects.length - 1; i >= 0; i--) {
      this.exitEffects[i].life -= dt;
      if (this.exitEffects[i].life <= 0) this.exitEffects.splice(i, 1);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 320 * dt;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y -= 36 * dt;
      ft.life -= dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }

    for (let i = this.chuteDolls.length - 1; i >= 0; i--) {
      const cd = this.chuteDolls[i];
      if (!cd.isVanishing) {
        cd.vy += 980 * dt;
        cd.y += cd.vy * dt;
        cd.angle += cd.angularVel * dt;

        if (cd.y >= cd.targetCenterY) {
          cd.y = cd.targetCenterY;
          cd.vy = 0;
          cd.isVanishing = true;
          cd.vanishTimer = cd.vanishDuration;
          this.exitEffects.push({ x: cd.x, y: cd.targetCenterY, life: 0.45, maxLife: 0.45 });
        }
      } else {
        cd.vanishTimer -= dt;
        const frac = clamp(cd.vanishTimer / Math.max(0.01, cd.vanishDuration), 0, 1);
        cd.scale = 0.08 + frac * 0.92;
        cd.alpha = frac;
        cd.angle += 14 * dt;

        if (cd.vanishTimer <= 0) {
          this._awardCaughtDoll(cd.doll);
          this.chuteDolls.splice(i, 1);
        }
      }
    }
  }

  update(dt, currentTime, poses = null, fallbackHeadPose = null, mirror = true) {
    const safeDt = clamp(dt || 0, 0, 0.05);
    this._updateEffects(safeDt);

    if (this.state !== 'PLAYING') return;

    this.elapsedTime += safeDt;
    const layout = this.getLayout();

    if (this.shakeCooldown > 0) this.shakeCooldown = Math.max(0, this.shakeCooldown - safeDt);
    if (this.cabinetShakeTimer > 0) this.cabinetShakeTimer = Math.max(0, this.cabinetShakeTimer - safeDt);

    // A-4: Tilting floor oscillation starting from Level 2+
    if (this.level >= 2) {
      const maxTilt = Math.min(0.16, 0.08 + (this.level - 2) * 0.025);
      const prevTilt = this.floorTiltAngle;
      this.floorTiltAngle = Math.sin(this.elapsedTime * 0.72) * maxTilt;
      if (Math.abs(this.floorTiltAngle) > 0.05 && Math.sign(prevTilt) !== Math.sign(this.floorTiltAngle)) {
        this._wakeAllDolls();
      }
    } else {
      this.floorTiltAngle = 0;
    }

    // Run lightweight sleeping-aware 2D inelastic doll physics
    this._stepDollPhysics(safeDt, 3);

    // Level 2+ Flying Disruptors patrol across pit
    this._updateFlyingHazards(safeDt);

    // Arm spread & Jump/Clap shake detectors
    const lm = poses && poses.length > 0 ? poses[0] : null;
    const armCheck = checkArmsSpread(lm);
    this.armSpreadRatio = armCheck.ratio;
    if (!armCheck.spread) {
      this.armSpreadHold = Math.max(0, this.armSpreadHold - safeDt * 3);
      this.armDropArmed = true;
    }

    // A-1: Clap or Jump triggers Cabinet Shake
    if (lm) {
      const isClapping = checkArmsClap(lm);
      if (isClapping && this.clapArmed) {
        this.clapArmed = false;
        this.triggerCabinetShake();
      } else if (!isClapping) {
        this.clapArmed = true;
      }

      if (isVisible(lm[11]) && isVisible(lm[12])) {
        const shY = (lm[11].y + lm[12].y) * 0.5;
        if (this.shoulderBaselineY === null) {
          this.shoulderBaselineY = shY;
        } else {
          if (this.shoulderBaselineY - shY >= 0.048) {
            this.triggerCabinetShake();
          }
          this.shoulderBaselineY += (shY - this.shoulderBaselineY) * Math.min(1, safeDt * 2.2);
        }
      }
    }

    if (this.clawState === ClawState.AIMING) {
      this.claw.y = layout.clawHomeY;
      this.claw.openFactor = Math.min(1, this.claw.openFactor + safeDt * 4);

      const headNormX = this._extractHeadNormX(poses, fallbackHeadPose, mirror);
      if (headNormX != null) {
        this.claw.targetX = layout.pitLeft + 22 + headNormX * Math.max(40, layout.pitRight - layout.pitLeft - 44);
      } else if (this.pointerX != null) {
        this.claw.targetX = this.pointerX;
      }

      const prevX = this.claw.x;
      this.claw.x += (this.claw.targetX - this.claw.x) * Math.min(1, safeDt * 12);
      const vx = (this.claw.x - prevX) / Math.max(0.001, safeDt);
      // Top crane drives horizontal motion: moving LEFT (vx < 0) trails claw RIGHT (swingAngle < 0)!
      const targetSwing = clamp(vx * 0.0007, -0.26, 0.26);
      this.claw.swingAngle += (targetSwing - this.claw.swingAngle) * Math.min(1, safeDt * 12);

      if (armCheck.spread && this.armDropArmed) {
        this.armSpreadHold += safeDt;
        if (this.armSpreadHold >= 0.14) {
          this.armSpreadHold = 0;
          this.armDropArmed = false;
          this.triggerDrop();
        }
      }
    } else if (this.clawState === ClawState.DESCENDING) {
      // Claw stays wide open while lowering until it physically meets a doll or pit floor!
      this.claw.openFactor = 1.0;
      this.claw.swingAngle *= Math.max(0, 1 - safeDt * 8);
      const descentSpeed = 305;
      this.claw.y += descentSpeed * safeDt;

      this._handleFlyingHazardInteractions();
      if (this.clawState !== ClawState.DESCENDING) return;

      const metDoll = this._checkDescentContact();
      const maxFloorClawY = layout.pitFloorY - 76;

      if (metDoll || this.claw.y >= maxFloorClawY) {
        if (this.claw.y >= maxFloorClawY) this.claw.y = maxFloorClawY;
        this.clawState = ClawState.GRABBING;
        this.claw.stateTimer = 0;
      }
    } else if (this.clawState === ClawState.GRABBING) {
      // Close articulated prongs gradually while running physical segment-doll capture solver!
      this.claw.stateTimer += safeDt;
      this._stepGrabbingProngPhysics(safeDt);

      this._handleFlyingHazardInteractions();
      if (this.clawState !== ClawState.GRABBING) return;

      const closeSpeed = 2.4;
      this.claw.openFactor = Math.max(this.claw.targetCloseOpen, this.claw.openFactor - closeSpeed * safeDt);

      const reachedTargetClose = this.claw.openFactor <= this.claw.targetCloseOpen + 0.015;
      if ((reachedTargetClose && this.claw.stateTimer >= 0.26) || this.claw.stateTimer >= 0.45) {
        this._resolveGrabAtBottom();
      }
    } else if (this.clawState === ClawState.CARRY_UP) {
      const ascendSpeed = 240;
      this.claw.y -= ascendSpeed * safeDt;
      if (this.claw.heldDoll) {
        this.claw.swingAngle = Math.sin(this.elapsedTime * 8) * 0.05;
      }
      this._handleFlyingHazardInteractions();
      if (this.claw.y <= layout.clawHomeY) {
        this.claw.y = layout.clawHomeY;
        if (this.claw.heldDoll) {
          // A-3: If player accidentally picked up the Bomb Doll, it detonates!
          if (this.claw.heldDoll.specialType === 'BOMB') {
            const bx = this.claw.x;
            const by = this.claw.y + this.claw.heldOffsetY;
            this.claw.heldDoll = null;
            this.clawState = ClawState.RETURNING;
            this.claw.stateTimer = 0;
            this._triggerBombExplosion(bx, by);
            return;
          }
          this.clawState = ClawState.CARRY_MOVE;
          this.claw.moveStartX = this.claw.x;
          this.claw.dropTriggeredMidway = false;
          // 0% drop when carried with Golden Fever, otherwise 30% chance to drop!
          this.claw.willDropMidway = this.claw.heldWithFever ? false : this.rng() < MID_MOVE_DROP_PROB;
          this.claw.midDropProgress = 0.15 + this.rng() * 0.45;
        } else {
          this.clawState = ClawState.RETURNING;
          this.claw.stateTimer = 0;
        }
      }
    } else if (this.clawState === ClawState.CARRY_MOVE) {
      const moveSpeed = 220;
      const distTotal = Math.max(1, this.claw.moveStartX - layout.chuteCenterX);
      this.claw.x = Math.max(layout.chuteCenterX, this.claw.x - moveSpeed * safeDt);
      // Moving LEFT toward exit chute: top trolley leads left so suspended claw leans RIGHT (negative swingAngle)!
      this.claw.swingAngle = -0.18 + Math.sin(this.elapsedTime * 15) * (this.claw.willDropMidway ? 0.10 : 0.03);

      this._handleFlyingHazardInteractions();
      if (this.clawState !== ClawState.CARRY_MOVE) return;

      const progress = clamp((this.claw.moveStartX - this.claw.x) / distTotal, 0, 1);

      if (
        this.claw.willDropMidway &&
        !this.claw.dropTriggeredMidway &&
        this.claw.heldDoll &&
        progress >= this.claw.midDropProgress
      ) {
        this.claw.dropTriggeredMidway = true;
        this.claw.openFactor = 0.85;
        this._dropHeldDollIntoPit(true);
        this._consumeLifeWithMessage('😱 으악! 옮기다 놓쳤다!', this.claw.x, this.claw.y + 72, '#fb7185');
      }

      if (this.claw.x <= layout.chuteCenterX + 1) {
        this.claw.x = layout.chuteCenterX;
        if (this.claw.heldDoll) {
          this.clawState = ClawState.RELEASING;
          this.claw.stateTimer = 0;
          this._releaseDollToChute();
        } else {
          this.clawState = ClawState.RETURNING;
          this.claw.stateTimer = 0;
        }
      }
    } else if (this.clawState === ClawState.RELEASING) {
      this.claw.stateTimer += safeDt;
      this.claw.openFactor = Math.min(1.0, this.claw.openFactor + safeDt * 4.5);
      this.claw.swingAngle *= 0.85;
      if (this.claw.stateTimer >= 0.45) {
        this.clawState = ClawState.RETURNING;
        this.claw.stateTimer = 0;
      }
    } else if (this.clawState === ClawState.RETURNING) {
      const homeCenterX = (layout.pitLeft + layout.pitRight) * 0.5;
      const step = 340 * safeDt;
      if (Math.abs(homeCenterX - this.claw.x) <= step) {
        this.claw.x = homeCenterX;
        this.claw.targetX = homeCenterX;
        this.claw.swingAngle = 0;
        this.claw.openFactor = 1.0;
        if (this.state === 'PLAYING') {
          this.clawState = ClawState.AIMING;
        }
      } else {
        const retDir = Math.sign(homeCenterX - this.claw.x);
        this.claw.x += retDir * step;
        // Moving right trails claw left (+swingAngle); moving left trails claw right (-swingAngle)
        this.claw.swingAngle += (retDir * 0.15 - this.claw.swingAngle) * Math.min(1, safeDt * 10);
        this.claw.openFactor = Math.min(1.0, this.claw.openFactor + safeDt * 3);
      }
    }
  }

  /**
   * Returns an offscreen-baked sprite canvas for a doll spec so per-frame drawing uses a single drawImage call.
   * Falls back cleanly to direct vector draw when running in headless Node tests.
   */
  _getDollSprite(doll) {
    if (typeof document === 'undefined') return null;
    const key = doll.id.replace(/_\d+_\d+$/, '');
    if (this._dollSpriteCache.has(key)) {
      return this._dollSpriteCache.get(key);
    }

    const pad = 26;
    const spriteW = Math.ceil(doll.radiusX * 2 + pad * 2);
    const spriteH = Math.ceil(doll.radiusY * 2.5 + pad * 2);
    const canvas = document.createElement('canvas');
    canvas.width = spriteW;
    canvas.height = spriteH;
    const sCtx = canvas.getContext('2d');
    if (!sCtx) return null;

    const anchorX = spriteW * 0.5;
    const anchorY = spriteH * 0.54;
    this._drawDollVectors(sCtx, doll, anchorX, anchorY);

    const entry = { canvas, anchorX, anchorY };
    this._dollSpriteCache.set(key, entry);
    return entry;
  }

  render(ctx) {
    if (!ctx) return;
    const w = this.width;
    const h = this.height;
    const layout = this.getLayout();

    ctx.save();
    if (this.cabinetShakeTimer > 0) {
      const cabJoltX = Math.sin(this.elapsedTime * 52) * 11 * (this.cabinetShakeTimer / 0.65);
      const cabJoltY = Math.cos(this.elapsedTime * 44) * 5 * (this.cabinetShakeTimer / 0.65);
      ctx.translate(cabJoltX, cabJoltY);
    } else if (this.shakeTimer > 0) {
      const mag = (this.shakeTimer / 0.25) * 9;
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }

    // 0. Subtle themed outer screen wash & border frame
    const theme = this.currentTheme || this.getThemeForLevel(this.level) || CLAW_THEMES[0];
    const pal = theme.palette;
    ctx.save();
    ctx.fillStyle = pal.outerWash;
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, 0);
    ctx.fill();
    ctx.strokeStyle = pal.borderColor;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(3, 3, w - 6, h - 6, 12);
    ctx.stroke();
    ctx.restore();

    // 1. Left & Right Margin Trophy Shelves (themed)
    this._renderMarginShelves(ctx, layout, theme);

    // 2. Centered Compact Cabinet Backdrop & Themed Border
    this._renderCabinet(ctx, w, h, layout, theme);

    // 3. Aim Guide Line while AIMING
    if (this.clawState === ClawState.AIMING) {
      const { doll, coverage } = this._pickTargetDoll(this.claw.x, layout.pitFloorY - 40);
      const hasGoodCoverage = doll && coverage >= MIN_DOLL_COVERAGE;
      ctx.save();
      ctx.setLineDash([7, 7]);
      ctx.lineWidth = hasGoodCoverage ? 3 : 2;
      ctx.strokeStyle = hasGoodCoverage ? 'rgba(74, 222, 128, 0.85)' : 'rgba(248, 250, 252, 0.35)';
      ctx.beginPath();
      ctx.moveTo(this.claw.x, this.claw.y + 72);
      ctx.lineTo(this.claw.x, layout.pitFloorY - 10);
      ctx.stroke();

      if (doll && coverage > 0.05) {
        ctx.setLineDash([]);
        ctx.font = '800 13px system-ui, sans-serif';
        ctx.textAlign = 'center';
        const pct = Math.round(coverage * 100);
        const label = hasGoodCoverage ? `✅ 포획 ${pct}% (70% 성공!)` : `⚠️ 접촉 ${pct}% (55% 이상 필요)`;
        ctx.fillStyle = hasGoodCoverage ? '#4ade80' : '#fbbf24';
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
        ctx.lineWidth = 3.5;
        ctx.strokeText(label, this.claw.x, this.claw.y + 98);
        ctx.fillText(label, this.claw.x, this.claw.y + 98);
      }
      ctx.restore();
    }

    // 4. Dolls in Pit (sorted back-to-front by Y, drawn via baked sprite cache for smooth 60fps!)
    const sortedDolls = [...this.dolls].sort((a, b) => a.y - b.y);
    for (const doll of sortedDolls) {
      this._renderDoll(ctx, doll, doll.x, doll.y, doll.angle || 0, 1.0);
    }

    // 4b. Lv2+ Flying Disruptors patrolling in cabinet airspace
    this._renderFlyingHazards(ctx);

    // 5. Held Doll suspended inside claw grip
    if (this.claw.heldDoll) {
      this._renderDoll(
        ctx,
        this.claw.heldDoll,
        this.claw.x + this.claw.heldOffsetX,
        this.claw.y + this.claw.heldOffsetY,
        this.claw.swingAngle * 1.3,
        1.0
      );
    }

    // 6. Dolls dropping & vanishing right inside center of EXIT box
    for (const cd of this.chuteDolls) {
      ctx.save();
      if (cd.alpha != null && cd.alpha < 1) {
        ctx.globalAlpha = Math.max(0, cd.alpha);
      }
      this._renderDoll(ctx, cd.doll, cd.x, cd.y, cd.angle, cd.scale || 1.0);
      ctx.restore();
    }

    for (const ex of this.exitEffects) {
      const t = 1 - clamp(ex.life / ex.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = 1 - t;
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(ex.x, ex.y, 12 + t * 38, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(ex.x, ex.y, 6 + t * 24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 7. Enlarged Articulated Mechanical 3-Prong Claw
    this._renderClawAssembly(ctx, layout);

    // 8. Chute glass divider & front glass highlight
    this._renderFrontTrim(ctx, layout);

    // 9. Particles & Floating Popups
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const ft of this.floatingTexts) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.font = `900 ${Math.round(20 * ft.scale)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    // 10. Bottom HUD
    this._renderHUD(ctx, w, h, layout);

    ctx.restore();
  }

  _renderMarginShelves(ctx, layout, theme = this.currentTheme || CLAW_THEMES[0]) {
    ctx.save();
    const pal = theme.palette;
    const drawSideShelfPanel = (leftX, width, title) => {
      if (width < 90) return;
      ctx.fillStyle = pal.shelfBg;
      ctx.strokeStyle = pal.shelfBorder;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(leftX, layout.cabTop + 60, width, layout.cabBottom - layout.cabTop - 75, 16);
      ctx.fill();
      ctx.stroke();

      ctx.font = '800 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = pal.shelfTitleColor;
      ctx.fillText(title, leftX + width * 0.5, layout.cabTop + 86);

      for (let r = 0; r < 5; r++) {
        const ledgeY = layout.cabBottom - 16 - r * 88;
        if (ledgeY < layout.cabTop + 110) break;
        ctx.fillStyle = pal.shelfLedge;
        ctx.beginPath();
        ctx.roundRect(leftX + 12, ledgeY, width - 24, 6, 3);
        ctx.fill();
      }
    };

    drawSideShelfPanel(16, layout.leftMarginRight - 16, `🧸 컬렉션 (L) · ${theme.shortLabel}`);
    drawSideShelfPanel(layout.rightMarginLeft, this.width - layout.rightMarginLeft - 16, `🧸 컬렉션 (R) · ${theme.shortLabel}`);

    if (this.collectionPets.length > 0) {
      for (const pet of this.collectionPets) {
        const pop = pet.celebrateTimer > 0 ? 1 + Math.abs(Math.sin(this.elapsedTime * 14)) * 0.14 : 1;
        const sqX = pet.squash > 0 ? 1 + pet.squash * 0.18 : 1;
        const sqY = pet.squash > 0 ? 1 - pet.squash * 0.16 : 1;
        const drawScale = pet.shelfScale * pop;

        ctx.save();
        ctx.translate(pet.x, pet.y);
        if (sqX !== 1 || sqY !== 1) ctx.scale(sqX, sqY);
        this._renderDoll(ctx, pet.doll, 0, 0, pet.tilt || 0, drawScale);
        ctx.restore();

        if (pet.bubbleTimer > 0 && pet.bubbleText) {
          ctx.save();
          ctx.globalAlpha = Math.min(1, pet.bubbleTimer * 2);
          ctx.font = '800 12px system-ui, sans-serif';
          ctx.textAlign = 'center';
          const tw = Math.max(40, pet.bubbleText.length * 10 + 14);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
          ctx.strokeStyle = pal.borderColor;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(pet.x - tw * 0.5, pet.y - 54, tw, 20, 8);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#0f172a';
          ctx.fillText(pet.bubbleText, pet.x, pet.y - 40);
          ctx.restore();
        }
      }
    } else {
      this.caughtDolls.forEach((doll, idx) => {
        const slot = this.getShelfSlotPosition(idx, layout);
        const pop = doll.caughtAnim ? 1 + Math.sin(doll.caughtAnim * Math.PI) * 0.32 : 1;
        const uniformScale = this.getUniformShelfScale(doll);
        this._renderDoll(ctx, doll, slot.x, slot.y, 0, uniformScale * pop);
      });
    }

    ctx.restore();
  }

  _renderThemeBackdropMotif(ctx, layout, theme) {
    const cx = (layout.pitLeft + layout.pitRight) * 0.5;
    const cy = (layout.railY + layout.pitFloorY) * 0.52;
    const pal = theme.palette;
    ctx.save();
    ctx.globalAlpha = 0.22;

    if (theme.motif === 'POKEBALL') {
      const r = 78;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - r, cy);
      ctx.lineTo(cx - 22, cy);
      ctx.moveTo(cx + 22, cy);
      ctx.lineTo(cx + r, cy);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 22, 0, Math.PI * 2);
      ctx.stroke();
    } else if (theme.motif === 'BUBBLES') {
      // Signature underwater sponge flowers & bubbles
      const spots = [
        [cx - 110, cy - 65, 26],
        [cx + 100, cy - 85, 32],
        [cx + 25, cy + 15, 20],
        [cx - 60, cy + 50, 16]
      ];
      spots.forEach(([bx, by, br], idx) => {
        ctx.strokeStyle = idx % 2 === 0 ? '#fef08a' : '#7dd3fc';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.stroke();
        for (let p = 0; p < 5; p++) {
          const ang = (Math.PI * 2 * p) / 5;
          ctx.beginPath();
          ctx.arc(bx + Math.cos(ang) * (br * 0.55), by + Math.sin(ang) * (br * 0.55), br * 0.28, 0, Math.PI * 2);
          ctx.stroke();
        }
      });
    } else if (theme.motif === 'WAVES') {
      // Pirate ocean waves & helm compass
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 4;
      for (let row = 0; row < 3; row++) {
        const wy = cy + 35 + row * 28;
        for (let wx = layout.pitLeft + 30; wx < layout.pitRight - 30; wx += 48) {
          ctx.beginPath();
          ctx.arc(wx, wy, 20, Math.PI * 0.15, Math.PI * 0.85);
          ctx.stroke();
        }
      }
      ctx.strokeStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(cx, cy - 45, 36, 0, Math.PI * 2);
      ctx.stroke();
    } else if (theme.motif === 'SPOOKY') {
      // Crescent moon & cobweb corner motif
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(cx + 80, cy - 75, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.arc(cx + 92, cy - 82, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.22;
      ctx.strokeStyle = '#5eead4';
      ctx.lineWidth = 2.5;
      for (let k = 0; k < 4; k++) {
        ctx.beginPath();
        ctx.moveTo(layout.pitRight, layout.railY + 8);
        ctx.lineTo(layout.pitRight - 95 + k * 22, layout.railY + 95 - k * 14);
        ctx.stroke();
      }
    } else if (theme.motif === 'STITCH') {
      // Quilted cross-stitch patches & giant quirky button
      ctx.strokeStyle = pal.borderGlow;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy - 18, 44, 0, Math.PI * 2);
      ctx.stroke();
      [[-14, -14], [14, -14], [-14, 14], [14, 14]].forEach(([dx, dy]) => {
        ctx.beginPath();
        ctx.arc(cx + dx, cy - 18 + dy, 5, 0, Math.PI * 2);
        ctx.stroke();
      });
    } else if (theme.motif === 'STARS') {
      // Ringed planet & cosmic stars
      ctx.strokeStyle = '#67e8f9';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy - 30, 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(cx, cy - 30, 74, 18, -0.25, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      // Soft clouds, stars & sweet hearts
      ctx.strokeStyle = pal.borderGlow;
      ctx.lineWidth = 3;
      [[-95, -55, 22], [90, -40, 26], [0, 10, 18]].forEach(([dx, dy, r]) => {
        ctx.beginPath();
        ctx.arc(cx + dx, cy + dy, r, 0, Math.PI * 2);
        ctx.stroke();
      });
    }
    ctx.restore();
  }

  _renderFlyingHazards(ctx) {
    if (this.level < 2 || this.flyingHazards.length === 0) return;

    const geom = this.getClawProngGeometry();
    for (const h of this.flyingHazards) {
      const centerDist = Math.hypot(h.x - geom.pocketCenter.x, h.y - geom.pocketCenter.y);
      const isAlignedX = Math.abs(h.x - this.claw.x) <= FLYING_CENTER_MATCH_DIST;
      const pulse = 0.5 + 0.5 * Math.sin(this.elapsedTime * 9);

      ctx.save();
      // Subtle warning ring or center-match target ring!
      ctx.strokeStyle = isAlignedX || centerDist <= FLYING_CENTER_MATCH_DIST ? '#4ade80' : '#f43f5e';
      ctx.lineWidth = isAlignedX ? 3 : 2;
      ctx.globalAlpha = 0.45 + pulse * 0.35;
      ctx.beginPath();
      ctx.arc(h.x, h.y, (h.radius || 26) + 8 + pulse * 4, 0, Math.PI * 2);
      ctx.stroke();

      // Exact center crosshair dot so player sees pinpoint catch target!
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = isAlignedX ? '#4ade80' : '#fde047';
      ctx.beginPath();
      ctx.arc(h.x, h.y, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      const tilt = Math.sin(this.elapsedTime * 7 + h.phase) * 0.14 + (h.vx >= 0 ? 0.08 : -0.08);
      this._renderDoll(ctx, h, h.x, h.y, tilt, 0.96);

      ctx.save();
      ctx.font = '800 10.5px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = isAlignedX ? '#86efac' : '#fca5a5';
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.lineWidth = 3;
      const badge = isAlignedX ? '🎯 정중앙 포획!' : h.disruptMode === 'SNATCH' ? '⚠️ 오포획 -1❤️' : '💨 방해물';
      ctx.strokeText(badge, h.x, h.y - 34);
      ctx.fillText(badge, h.x, h.y - 34);
      ctx.restore();
    }
  }

  _renderCabinet(ctx, w, h, layout, theme = this.currentTheme || CLAW_THEMES[0]) {
    const pal = theme.palette;
    const gradKey = `${theme.id}_${layout.cabTop}_${layout.cabBottom}`;
    if (this._cachedGradKey !== gradKey) {
      const g = ctx.createLinearGradient(0, layout.cabTop, 0, layout.cabBottom);
      g.addColorStop(0, pal.bgTop);
      g.addColorStop(0.55, pal.bgMid);
      g.addColorStop(1, pal.bgBottom);
      this._cachedCabGrad = g;
      this._cachedGradKey = gradKey;
    }

    ctx.save();
    ctx.fillStyle = this._cachedCabGrad;
    ctx.strokeStyle = pal.borderColor;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(layout.cabLeft, layout.cabTop, layout.cabWidth, layout.cabBottom - layout.cabTop, 22);
    ctx.fill();
    ctx.stroke();

    // Inner glowing accent trim matching the stage theme
    ctx.strokeStyle = pal.borderGlow;
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.65;
    ctx.beginPath();
    ctx.roundRect(layout.cabLeft + 6, layout.cabTop + 6, layout.cabWidth - 12, layout.cabBottom - layout.cabTop - 12, 18);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Stage theme background motif inside glass
    this._renderThemeBackdropMotif(ctx, layout, theme);

    // Top marquee header pill with stage & concept title
    const headerW = Math.min(layout.cabWidth - 96, 300);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
    ctx.strokeStyle = pal.borderGlow;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect((layout.cabLeft + layout.cabRight - headerW) * 0.5, layout.cabTop + 7, headerW, 24, 12);
    ctx.fill();
    ctx.stroke();
    ctx.font = '900 12.5px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = pal.ledA;
    ctx.fillText(`STAGE ${this.level} · ${theme.name}`, (layout.cabLeft + layout.cabRight) * 0.5, layout.cabTop + 23);

    const dotCount = 10;
    const span = layout.cabWidth - 44;
    const blinkPhase = Math.floor(this.elapsedTime * 4) % 2;
    for (let i = 0; i <= dotCount; i++) {
      if (i >= 3 && i <= 7) continue; // Keep center clear for stage theme marquee pill
      const lx = layout.cabLeft + 22 + (span * i) / dotCount;
      const ly = layout.cabTop + 19;
      ctx.fillStyle = (i + blinkPhase) % 2 === 0 ? pal.ledA : pal.ledB;
      ctx.beginPath();
      ctx.arc(lx, ly, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    const chuteLeft = layout.cabLeft + 10;
    const chuteTop = layout.dividerTopY;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.strokeStyle = pal.chuteColor;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(chuteLeft, chuteTop, layout.chuteWidth - 6, layout.cabBottom - chuteTop - 12, 12);
    ctx.fill();
    ctx.stroke();

    ctx.font = '900 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = pal.chuteColor;
    ctx.fillText('🎁 EXIT', layout.chuteCenterX, chuteTop + 22);

    // Subtle vanishing portal ring in the exact center of the EXIT box
    const chuteCenterY = (chuteTop + (layout.cabBottom - 12)) * 0.5;
    ctx.strokeStyle = pal.chuteColor;
    ctx.globalAlpha = 0.42;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(layout.chuteCenterX, chuteCenterY, 22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Tilting Pit Floor Cushion (A-4: slopes gently from Level 2+)
    ctx.save();
    const floorCx = (layout.pitLeft + layout.pitRight) * 0.5;
    const floorCy = layout.pitFloorY + 6;
    ctx.translate(floorCx, floorCy);
    if (this.floorTiltAngle !== 0) {
      ctx.rotate(this.floorTiltAngle);
    }
    ctx.fillStyle = pal.floorColor;
    ctx.beginPath();
    ctx.roundRect(-(layout.pitRight - layout.pitLeft) * 0.5 - 4, -14, layout.pitRight - layout.pitLeft + 8, 28, 10);
    ctx.fill();
    ctx.restore();
    ctx.restore();
  }

  _renderClawAssembly(ctx, layout) {
    ctx.save();

    // Twin steel overhead rail bars
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(layout.cabLeft + 14, layout.railY - 5);
    ctx.lineTo(layout.cabRight - 14, layout.railY - 5);
    ctx.stroke();

    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(layout.cabLeft + 14, layout.railY + 3);
    ctx.lineTo(layout.cabRight - 14, layout.railY + 3);
    ctx.stroke();

    // Motorized gantry trolley leads in travel direction so claw trails at swingAngle!
    const cableDrop = Math.max(24, this.claw.y - layout.railY);
    const trolleyX = clamp(
      this.claw.x + Math.sin(this.claw.swingAngle) * Math.min(90, cableDrop * 0.42),
      layout.cabLeft + 44,
      layout.cabRight - 44
    );

    ctx.fillStyle = '#e11d48';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(trolleyX - 38, layout.railY - 16, 76, 30, 9);
    ctx.fill();
    ctx.stroke();

    [-20, 20].forEach((bx) => {
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(trolleyX + bx, layout.railY - 1, 5, 0, Math.PI * 2);
      ctx.fill();
    });

    // Angled Steel cable connecting leading trolley down to swinging hydraulic head top
    const topAnchorX = this.claw.x + 34 * Math.sin(this.claw.swingAngle);
    const topAnchorY = this.claw.y - 34 * Math.cos(this.claw.swingAngle);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.moveTo(trolleyX, layout.railY + 14);
    ctx.lineTo(topAnchorX, topAnchorY);
    ctx.stroke();

    ctx.translate(this.claw.x, this.claw.y);
    ctx.rotate(this.claw.swingAngle);

    // Hydraulic cylinder & LED strip
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-14, -34, 28, 22, 6);
    ctx.fill();
    ctx.stroke();

    const isWorking = this.clawState !== ClawState.AIMING;
    ctx.fillStyle = this.claw.heldDoll ? '#4ade80' : isWorking ? '#f472b6' : '#38bdf8';
    ctx.beginPath();
    ctx.roundRect(-9, -29, 18, 6, 3);
    ctx.fill();

    // Linkage turret housing (Golden glow when Fever is active!)
    ctx.fillStyle = this.feverCharges > 0 ? '#fde047' : '#facc15';
    ctx.strokeStyle = this.feverCharges > 0 ? '#f97316' : '#1e293b';
    ctx.lineWidth = this.feverCharges > 0 ? 4 : 3;
    ctx.beginPath();
    ctx.roundRect(-26, -14, 52, 22, 9);
    ctx.fill();
    ctx.stroke();

    // Background 3rd depth prong
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.lineTo(0, 34 + (1 - this.claw.openFactor) * 14);
    ctx.lineTo(0, 62);
    ctx.stroke();

    // Articulated Left & Right 2-link mechanical prongs matching physical collision geometry!
    const spreadRad = 0.12 + this.claw.openFactor * 0.74;
    const inwardRad = 0.52 - this.claw.openFactor * 0.42;

    [-1, 1].forEach((side) => {
      const shX = side * 20;
      const shY = 4;
      const elX = shX + side * Math.sin(spreadRad) * 44;
      const elY = shY + Math.cos(spreadRad) * 44;
      const tipX = elX - side * Math.sin(inwardRad) * 44;
      const tipY = elY + Math.cos(inwardRad) * 44;

      // Red actuator link
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(side * 8, -4);
      ctx.lineTo(elX, elY);
      ctx.stroke();

      // Chrome main claw arm + angled grabber blade
      ctx.strokeStyle = '#f1f5f9';
      ctx.lineWidth = 9;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(shX, shY);
      ctx.lineTo(elX, elY);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();

      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Elbow pivot rivet
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(elX, elY, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner rubber grip pads
      const midGripX = (elX + tipX) * 0.5;
      const midGripY = (elY + tipY) * 0.5;
      ctx.fillStyle = '#e11d48';
      ctx.beginPath();
      ctx.arc(midGripX, midGripY, 4.5, 0, Math.PI * 2);
      ctx.arc(tipX, tipY, 6.5, 0, Math.PI * 2);
      ctx.fill();
    });

    // Central Mechanical Gear Hub
    ctx.fillStyle = '#f59e0b';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 6, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 6, 5.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  _renderFrontTrim(ctx, layout) {
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(layout.dividerX, layout.dividerTopY);
    ctx.lineTo(layout.dividerX, layout.cabBottom - 12);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 24;
    ctx.beginPath();
    ctx.moveTo(layout.cabLeft + 80, layout.cabTop + 20);
    ctx.lineTo(layout.cabLeft + 210, layout.cabBottom - 20);
    ctx.stroke();
    ctx.restore();
  }

  _renderDoll(ctx, doll, x, y, tilt = 0, scale = 1.0) {
    const baked = this._getDollSprite(doll);
    if (baked) {
      ctx.save();
      ctx.translate(x, y);
      if (tilt !== 0) ctx.rotate(tilt);
      if (scale !== 1.0) ctx.scale(scale, scale);
      ctx.drawImage(baked.canvas, -baked.anchorX, -baked.anchorY);
      ctx.restore();
      return;
    }

    ctx.save();
    ctx.translate(x, y);
    if (tilt !== 0) ctx.rotate(tilt);
    if (scale !== 1.0) ctx.scale(scale, scale);
    this._drawDollVectors(ctx, doll, 0, 0);
    ctx.restore();
  }

  _drawExtendedThemeVectors(ctx, doll, rx, ry, outline) {
    const k = doll.kind;
    const drawButtonEye = (ex, ey, r, btnColor = '#fde047') => {
      ctx.fillStyle = btnColor;
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ex, ey, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#7c2d12';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ex - r * 0.45, ey - r * 0.45);
      ctx.lineTo(ex + r * 0.45, ey + r * 0.45);
      ctx.moveTo(ex + r * 0.45, ey - r * 0.45);
      ctx.lineTo(ex - r * 0.45, ey + r * 0.45);
      ctx.stroke();
    };
    const drawKawaiiEyes = (ey, spread, r = Math.max(3.6, rx * 0.14)) => {
      [-1, 1].forEach((s) => {
        const ex = s * spread;
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(ex, ey, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex - r * 0.3, ey - r * 0.32, Math.max(1.4, r * 0.36), 0, Math.PI * 2);
        ctx.fill();
      });
    };
    const drawToothGrin = (yPos, teethCount = 5) => {
      const mw = rx * 0.50;
      const mh = ry * 0.17;
      ctx.fillStyle = '#450a0a';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-mw, yPos, mw * 2, mh * 1.4, 6);
      ctx.fill();
      ctx.stroke();
      const tw = (mw * 1.72) / teethCount;
      for (let t = 0; t < teethCount; t++) {
        ctx.fillStyle = '#fefce8';
        ctx.beginPath();
        ctx.roundRect(-mw * 0.86 + t * tw + 1, yPos + 2, tw - 2, mh * (0.7 + (t % 2) * 0.24), 2);
        ctx.fill();
      }
    };

    // 1. FUGGLER VARIANTS
    if (k === 'FUGGLER_TRICLOPS' || k === 'FUGGLER_BUNNY' || k === 'FUGGLER_CYCLOPS' || k === 'FUGGLER_MUMMY') {
      if (k === 'FUGGLER_BUNNY') {
        [-1, 1].forEach((s) => {
          ctx.fillStyle = doll.bodyColor;
          ctx.strokeStyle = outline;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.ellipse(s * rx * 0.42, -ry * 0.85, rx * 0.24, ry * 0.42, s * (s < 0 ? -0.18 : 0.36), 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        });
      } else {
        [-1, 1].forEach((s) => {
          ctx.fillStyle = doll.accentColor;
          ctx.strokeStyle = outline;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(s * rx * 0.36, -ry * 0.72);
          ctx.lineTo(s * rx * 0.62, -ry * 1.04);
          ctx.lineTo(s * rx * 0.70, -ry * 0.62);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        });
      }
      ctx.fillStyle = doll.bodyColor;
      ctx.strokeStyle = outline;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(-rx * 0.94, -ry * 0.80, rx * 1.88, ry * 1.58, rx * 0.44);
      ctx.fill();
      ctx.stroke();

      if (k === 'FUGGLER_MUMMY') {
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 3;
        [-0.45, -0.05, 0.36].forEach((f) => {
          ctx.beginPath();
          ctx.moveTo(-rx * 0.85, ry * f);
          ctx.lineTo(rx * 0.85, ry * (f - 0.14));
          ctx.stroke();
        });
        drawButtonEye(-rx * 0.30, -ry * 0.22, rx * 0.20);
        drawButtonEye(rx * 0.32, -ry * 0.20, rx * 0.16, '#fb7185');
      } else if (k === 'FUGGLER_CYCLOPS') {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = outline;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, -ry * 0.24, rx * 0.34, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#e11d48';
        ctx.beginPath();
        ctx.arc(2, -ry * 0.24, rx * 0.16, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(2, -ry * 0.24, rx * 0.08, 0, Math.PI * 2);
        ctx.fill();
      } else if (k === 'FUGGLER_TRICLOPS') {
        drawButtonEye(-rx * 0.42, -ry * 0.22, rx * 0.16);
        drawKawaiiEyes(-ry * 0.30, 0.01, rx * 0.18);
        drawButtonEye(rx * 0.42, -ry * 0.20, rx * 0.15, '#38bdf8');
      } else {
        drawButtonEye(-rx * 0.30, -ry * 0.24, rx * 0.19);
        drawKawaiiEyes(-ry * 0.22, rx * 0.34, rx * 0.15);
      }
      drawToothGrin(ry * 0.03, 5);
      return true;
    }

    // 2. GHOST / SPOOKY MANSION
    if (k && k.startsWith('GHOST_')) {
      if (k === 'GHOST_BAT') {
        [-1, 1].forEach((s) => {
          ctx.fillStyle = '#581c87';
          ctx.strokeStyle = outline;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(s * rx * 0.65, -ry * 0.1);
          ctx.lineTo(s * rx * 1.25, -ry * 0.55);
          ctx.lineTo(s * rx * 1.10, ry * 0.35);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          // Pointy bat ears
          ctx.fillStyle = doll.bodyColor;
          ctx.beginPath();
          ctx.moveTo(s * rx * 0.28, -ry * 0.68);
          ctx.lineTo(s * rx * 0.62, -ry * 1.08);
          ctx.lineTo(s * rx * 0.72, -ry * 0.55);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        });
      }

      ctx.fillStyle = doll.bodyColor;
      ctx.strokeStyle = outline;
      ctx.lineWidth = 3;
      ctx.beginPath();
      if (k === 'GHOST_SHEET') {
        ctx.arc(0, -ry * 0.15, rx * 0.92, Math.PI, 0);
        ctx.lineTo(rx * 0.92, ry * 0.72);
        ctx.lineTo(rx * 0.46, ry * 0.56);
        ctx.lineTo(0, ry * 0.76);
        ctx.lineTo(-rx * 0.46, ry * 0.56);
        ctx.lineTo(-rx * 0.92, ry * 0.72);
        ctx.closePath();
      } else {
        ctx.ellipse(0, 0, rx, ry * 0.84, 0, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.stroke();

      if (k === 'GHOST_PUMPKIN') {
        // Pumpkin vertical ridges + purple witch hat
        ctx.strokeStyle = '#c2410c';
        ctx.lineWidth = 2;
        [-0.38, 0.38].forEach((f) => {
          ctx.beginPath();
          ctx.ellipse(rx * f, 0, rx * 0.22, ry * 0.78, 0, 0, Math.PI * 2);
          ctx.stroke();
        });
        ctx.fillStyle = '#6b21a8';
        ctx.strokeStyle = outline;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(0, -ry * 0.72, rx * 0.95, ry * 0.18, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-rx * 0.55, -ry * 0.74);
        ctx.lineTo(0, -ry * 1.32);
        ctx.lineTo(rx * 0.55, -ry * 0.74);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fde047';
        [-1, 1].forEach((s) => {
          ctx.beginPath();
          ctx.moveTo(s * rx * 0.30, -ry * 0.28);
          ctx.lineTo(s * rx * 0.14, -ry * 0.06);
          ctx.lineTo(s * rx * 0.48, -ry * 0.06);
          ctx.closePath();
          ctx.fill();
        });
        drawToothGrin(ry * 0.08, 4);
      } else if (k === 'GHOST_JIANGSHI') {
        // Blue Qing hat + yellow forehead talisman scroll!
        ctx.fillStyle = '#1e3a8a';
        ctx.strokeStyle = outline;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(0, -ry * 0.72, rx * 0.82, ry * 0.24, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(0, -ry * 0.98, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fde047';
        ctx.strokeStyle = '#b45309';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(-rx * 0.22, -ry * 0.65, rx * 0.44, ry * 0.46, 3);
        ctx.fill();
        ctx.stroke();
        drawKawaiiEyes(-ry * 0.08, rx * 0.36);
        ctx.fillStyle = '#fb7185';
        [-1, 1].forEach((s) => {
          ctx.beginPath();
          ctx.arc(s * rx * 0.54, ry * 0.06, 5, 0, Math.PI * 2);
          ctx.fill();
        });
      } else if (k === 'GHOST_SKULL') {
        ctx.fillStyle = '#0f172a';
        [-1, 1].forEach((s) => {
          ctx.beginPath();
          ctx.arc(s * rx * 0.34, -ry * 0.12, rx * 0.21, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.fillStyle = '#2dd4bf';
        ctx.beginPath();
        ctx.arc(0, -ry * 0.94, rx * 0.26, 0, Math.PI * 2);
        ctx.fill();
        drawToothGrin(ry * 0.14, 4);
      } else {
        drawKawaiiEyes(-ry * 0.20, rx * 0.31);
        ctx.fillStyle = '#fb7185';
        ctx.beginPath();
        ctx.ellipse(0, ry * 0.06, rx * 0.16, ry * 0.14, 0, 0, Math.PI * 2);
        ctx.fill();
        if (k === 'GHOST_BAT') {
          ctx.fillStyle = '#ffffff';
          [-1, 1].forEach((s) => {
            ctx.beginPath();
            ctx.moveTo(s * rx * 0.18, ry * 0.02);
            ctx.lineTo(s * rx * 0.28, ry * 0.18);
            ctx.lineTo(s * rx * 0.08, ry * 0.02);
            ctx.closePath();
            ctx.fill();
          });
        }
      }
      return true;
    }

    // 3. ONEPIECE-INSPIRED PIRATE ADVENTURE (Signature traits only!)
    if (k && k.startsWith('OP_')) {
      if (k === 'OP_DEVILFRUIT') {
        // Curly green fruit stem + swirling devil-fruit motif
        ctx.strokeStyle = '#15803d';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(0, -ry * 0.80);
        ctx.lineTo(4, -ry * 1.08);
        ctx.lineTo(12, -ry * 1.02);
        ctx.stroke();
        ctx.fillStyle = doll.bodyColor;
        ctx.strokeStyle = outline;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry * 0.86, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = doll.accentColor;
        ctx.lineWidth = 2.6;
        [[-0.34, -0.22], [0.34, -0.18], [0, 0.22]].forEach(([sx, sy]) => {
          ctx.beginPath();
          ctx.arc(rx * sx, ry * sy, rx * 0.18, 0, Math.PI * 1.65);
          ctx.stroke();
        });
        drawKawaiiEyes(-ry * 0.06, rx * 0.30);
        return true;
      }

      if (k === 'OP_REINDEER') {
        [-1, 1].forEach((s) => {
          ctx.strokeStyle = '#78350f';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(s * rx * 0.45, -ry * 0.72);
          ctx.lineTo(s * rx * 0.72, -ry * 1.12);
          ctx.stroke();
        });
      }

      ctx.fillStyle = k === 'OP_STRAWHAT' ? '#fde68a' : k === 'OP_SWORDSMAN' ? '#dcfce7' : k === 'OP_CHEF' ? '#fef3c7' : doll.bodyColor;
      ctx.strokeStyle = outline;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry * 0.84, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (k === 'OP_STRAWHAT') {
        // Signature Straw Hat + red ribbon + tiny left eye scar!
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = '#a16207';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(0, -ry * 0.54, rx * 1.16, ry * 0.22, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, -ry * 0.56, rx * 0.62, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.roundRect(-rx * 0.60, -ry * 0.68, rx * 1.20, 7, 3);
        ctx.fill();
        drawKawaiiEyes(-ry * 0.14, rx * 0.31);
        ctx.strokeStyle = '#991b1b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-rx * 0.42, 0);
        ctx.lineTo(-rx * 0.24, 3);
        ctx.stroke();
      } else if (k === 'OP_REINDEER') {
        // Fluffy pink X-hat + blue nose
        ctx.fillStyle = '#f472b6';
        ctx.strokeStyle = outline;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.roundRect(-rx * 0.72, -ry * 0.92, rx * 1.44, ry * 0.46, 10);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-6, -ry * 0.76);
        ctx.lineTo(6, -ry * 0.62);
        ctx.moveTo(6, -ry * 0.76);
        ctx.lineTo(-6, -ry * 0.62);
        ctx.stroke();
        drawKawaiiEyes(-ry * 0.14, rx * 0.31);
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(0, -ry * 0.02, 5.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (k === 'OP_SWORDSMAN') {
        // Mint spiky hair + dark bandana + bamboo katana handle
        ctx.fillStyle = '#22c55e';
        ctx.strokeStyle = outline;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, -ry * 0.45, rx * 0.85, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.roundRect(-rx * 0.82, -ry * 0.56, rx * 1.64, 10, 4);
        ctx.fill();
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(rx * 0.75, -ry * 0.55);
        ctx.lineTo(-rx * 0.55, ry * 0.48);
        ctx.stroke();
        drawKawaiiEyes(-ry * 0.12, rx * 0.30);
      } else if (k === 'OP_CHEF') {
        // Blond bangs + iconic spiral eyebrow + suit collar
        ctx.fillStyle = '#fde047';
        ctx.strokeStyle = outline;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(-rx * 0.25, -ry * 0.46, rx * 0.55, ry * 0.30, -0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(rx * 0.28, -ry * 0.30, 5.5, 0, Math.PI * 1.7);
        ctx.stroke();
        drawKawaiiEyes(-ry * 0.10, rx * 0.30);
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.ellipse(0, ry * 0.35, rx * 0.55, ry * 0.28, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      return true;
    }

    // 4. SPONGE-INSPIRED UNDERSEA PLUSHES (Signature traits only!)
    if (k && k.startsWith('SB_')) {
      if (k === 'SB_SPONGE') {
        ctx.fillStyle = '#fde047';
        ctx.strokeStyle = outline;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(-rx * 0.90, -ry * 0.82, rx * 1.80, ry * 1.56, 12);
        ctx.fill();
        ctx.stroke();
        // Sponge pores & brown pants stripe
        ctx.fillStyle = '#eab308';
        [[-0.58, -0.52, 4.5], [0.60, -0.45, 5], [-0.52, 0.14, 3.5]].forEach(([px, py, pr]) => {
          ctx.beginPath();
          ctx.arc(rx * px, ry * py, pr, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.fillStyle = '#78350f';
        ctx.beginPath();
        ctx.roundRect(-rx * 0.88, ry * 0.34, rx * 1.76, ry * 0.38, 6);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        [-1, 1].forEach((s) => {
          ctx.beginPath();
          ctx.arc(s * rx * 0.28, -ry * 0.22, rx * 0.22, 0, Math.PI * 2);
          ctx.fill();
        });
        drawKawaiiEyes(-ry * 0.22, rx * 0.28, rx * 0.11);
        // Buck teeth & red tie!
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.roundRect(-7, ry * 0.02, 5.5, 8, 1.5);
        ctx.roundRect(1.5, ry * 0.02, 5.5, 8, 1.5);
        ctx.fill();
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.moveTo(0, ry * 0.25);
        ctx.lineTo(-5, ry * 0.45);
        ctx.lineTo(0, ry * 0.56);
        ctx.lineTo(5, ry * 0.45);
        ctx.closePath();
        ctx.fill();
      } else if (k === 'SB_STARFISH') {
        ctx.fillStyle = doll.bodyColor;
        ctx.strokeStyle = outline;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, -ry * 0.96);
        ctx.lineTo(rx * 0.95, -ry * 0.15);
        ctx.lineTo(rx * 0.64, ry * 0.78);
        ctx.lineTo(-rx * 0.64, ry * 0.78);
        ctx.lineTo(-rx * 0.95, -ry * 0.15);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#a3e635';
        ctx.beginPath();
        ctx.roundRect(-rx * 0.62, ry * 0.24, rx * 1.24, ry * 0.48, 8);
        ctx.fill();
        drawKawaiiEyes(-ry * 0.25, rx * 0.24);
      } else if (k === 'SB_SQUID') {
        ctx.fillStyle = doll.bodyColor;
        ctx.strokeStyle = outline;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(0, -ry * 0.18, rx * 0.90, ry * 0.65, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        drawKawaiiEyes(-ry * 0.22, rx * 0.28);
        ctx.fillStyle = '#2dd4bf';
        ctx.beginPath();
        ctx.ellipse(0, ry * 0.08, rx * 0.22, ry * 0.36, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (k === 'SB_CRAB') {
        [-1, 1].forEach((s) => {
          ctx.fillStyle = '#ef4444';
          ctx.strokeStyle = outline;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(s * rx * 0.85, -ry * 0.32, rx * 0.28, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        });
        ctx.fillStyle = doll.bodyColor;
        ctx.strokeStyle = outline;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(0, ry * 0.08, rx * 0.88, ry * 0.68, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        drawKawaiiEyes(-ry * 0.56, rx * 0.26, rx * 0.13);
      } else {
        // SB_SNAIL
        ctx.fillStyle = '#f472b6';
        ctx.strokeStyle = outline;
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.arc(-rx * 0.12, -ry * 0.05, rx * 0.72, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#60a5fa';
        ctx.beginPath();
        ctx.ellipse(rx * 0.18, ry * 0.40, rx * 0.76, ry * 0.32, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        drawKawaiiEyes(-ry * 0.62, rx * 0.34, rx * 0.13);
      }
      return true;
    }

    // 5. POKEMON-INSPIRED ARENA PLUSHES (Signature traits only!)
    if (k && k.startsWith('PK_')) {
      if (k === 'PK_ELECTRIC') {
        // Tall yellow ears with black tips + lightning tail peek
        [-1, 1].forEach((s) => {
          ctx.fillStyle = '#facc15';
          ctx.strokeStyle = outline;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.ellipse(s * rx * 0.45, -ry * 0.86, rx * 0.18, ry * 0.42, s * 0.26, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.arc(s * rx * 0.54, -ry * 1.12, rx * 0.12, 0, Math.PI * 2);
          ctx.fill();
        });
      } else if (k === 'PK_PUFF') {
        [-1, 1].forEach((s) => {
          ctx.fillStyle = '#fbcfe8';
          ctx.strokeStyle = outline;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(s * rx * 0.25, -ry * 0.66);
          ctx.lineTo(s * rx * 0.78, -ry * 1.02);
          ctx.lineTo(s * rx * 0.74, -ry * 0.36);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        });
      } else if (k === 'PK_FLAME') {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(rx * 0.92, ry * 0.20, rx * 0.24, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(rx * 0.92, ry * 0.22, rx * 0.12, 0, Math.PI * 2);
        ctx.fill();
      } else if (k === 'PK_SLEEPY') {
        [-1, 1].forEach((s) => {
          ctx.fillStyle = doll.bodyColor;
          ctx.strokeStyle = outline;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(s * rx * 0.38, -ry * 0.66);
          ctx.lineTo(s * rx * 0.68, -ry * 0.98);
          ctx.lineTo(s * rx * 0.76, -ry * 0.52);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        });
      }

      ctx.fillStyle = doll.bodyColor;
      ctx.strokeStyle = outline;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry * 0.85, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (k === 'PK_ELECTRIC') {
        drawKawaiiEyes(-ry * 0.18, rx * 0.32);
        ctx.fillStyle = '#ef4444';
        [-1, 1].forEach((s) => {
          ctx.beginPath();
          ctx.arc(s * rx * 0.54, ry * 0.04, rx * 0.17, 0, Math.PI * 2);
          ctx.fill();
        });
      } else if (k === 'PK_PUFF') {
        [-1, 1].forEach((s) => {
          ctx.fillStyle = '#2dd4bf';
          ctx.beginPath();
          ctx.arc(s * rx * 0.34, -ry * 0.12, rx * 0.21, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(s * rx * 0.30, -ry * 0.18, rx * 0.08, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.fillStyle = '#f9a8d4';
        ctx.beginPath();
        ctx.arc(0, -ry * 0.66, rx * 0.24, 0, Math.PI * 2);
        ctx.fill();
      } else if (k === 'PK_TURTLE') {
        // Cool pointed sunglasses!
        ctx.fillStyle = '#0f172a';
        [-1, 1].forEach((s) => {
          ctx.beginPath();
          ctx.moveTo(0, -ry * 0.16);
          ctx.lineTo(s * rx * 0.68, -ry * 0.38);
          ctx.lineTo(s * rx * 0.46, 0);
          ctx.closePath();
          ctx.fill();
        });
      } else if (k === 'PK_SLEEPY') {
        ctx.fillStyle = doll.accentColor;
        ctx.beginPath();
        ctx.ellipse(0, ry * 0.12, rx * 0.66, ry * 0.58, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2.6;
        [-1, 1].forEach((s) => {
          ctx.beginPath();
          ctx.moveTo(s * rx * 0.16, -ry * 0.18);
          ctx.lineTo(s * rx * 0.46, -ry * 0.18);
          ctx.stroke();
        });
      } else {
        drawKawaiiEyes(-ry * 0.18, rx * 0.30);
      }
      return true;
    }

    // 6. SWEET DESSERT & SPACE CYBER THEME DOLLS
    if (k && (k.startsWith('SWEET_') || k.startsWith('SPACE_'))) {
      ctx.fillStyle = doll.bodyColor;
      ctx.strokeStyle = outline;
      ctx.lineWidth = 3;
      ctx.beginPath();
      if (k === 'SPACE_ROBOT') {
        ctx.roundRect(-rx * 0.88, -ry * 0.76, rx * 1.76, ry * 1.50, 12);
      } else {
        ctx.ellipse(0, 0, rx, ry * 0.85, 0, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.stroke();

      if (k === 'SWEET_PUDDING') {
        ctx.fillStyle = '#78350f';
        ctx.beginPath();
        ctx.ellipse(0, -ry * 0.68, rx * 0.65, ry * 0.24, 0, 0, Math.PI * 2);
        ctx.fill();
        drawKawaiiEyes(-ry * 0.14, rx * 0.32);
      } else if (k === 'SWEET_MACARON') {
        ctx.fillStyle = '#fffbeb';
        ctx.beginPath();
        ctx.roundRect(-rx * 0.94, -ry * 0.08, rx * 1.88, 11, 5);
        ctx.fill();
        drawKawaiiEyes(-ry * 0.26, rx * 0.30);
      } else if (k === 'SWEET_CREAM') {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(0, -ry * 0.90, 7, 0, Math.PI * 2);
        ctx.fill();
        drawKawaiiEyes(-ry * 0.14, rx * 0.30);
      } else if (k === 'SPACE_ALIEN3') {
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, -ry * 0.82);
        ctx.lineTo(0, -ry * 1.12);
        ctx.stroke();
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(0, -ry * 1.15, 5, 0, Math.PI * 2);
        ctx.fill();
        [-0.38, 0, 0.38].forEach((ex) => {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(rx * ex, -ry * 0.18, rx * 0.16, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#0f172a';
          ctx.beginPath();
          ctx.arc(rx * ex, -ry * 0.18, rx * 0.08, 0, Math.PI * 2);
          ctx.fill();
        });
      } else if (k === 'SPACE_ASTRO') {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(0, -ry * 0.06, rx * 0.88, 0, Math.PI * 2);
        ctx.stroke();
        drawKawaiiEyes(-ry * 0.14, rx * 0.28);
      } else if (k === 'SPACE_ROBOT') {
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.roundRect(-rx * 0.62, -ry * 0.38, rx * 1.24, ry * 0.38, 8);
        ctx.fill();
        ctx.fillStyle = '#22d3ee';
        [-0.28, 0.28].forEach((ex) => {
          ctx.beginPath();
          ctx.arc(rx * ex, -ry * 0.19, 5, 0, Math.PI * 2);
          ctx.fill();
        });
      } else {
        drawKawaiiEyes(-ry * 0.16, rx * 0.30);
      }
      return true;
    }

    // 7. LEVEL 2+ FLYING DISRUPTOR OBJECTS
    if (k && k.startsWith('FLY_')) {
      // Flapping wings / hover aura
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2;
      [-1, 1].forEach((s) => {
        ctx.beginPath();
        ctx.ellipse(s * rx * 0.92, -ry * 0.20, rx * 0.42, ry * 0.22, s * -0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });

      ctx.fillStyle = doll.bodyColor;
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      if (k === 'FLY_UFO') {
        ctx.ellipse(0, ry * 0.1, rx * 1.05, ry * 0.45, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = doll.accentColor;
        ctx.beginPath();
        ctx.arc(0, -ry * 0.05, rx * 0.56, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.ellipse(0, 0, rx * 0.92, ry * 0.86, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      if (k === 'FLY_VOLTBALL') {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 0, rx * 0.90, 0, Math.PI);
        ctx.fill();
      } else if (k === 'FLY_JELLY') {
        ctx.strokeStyle = '#f472b6';
        ctx.lineWidth = 2.4;
        [-0.36, 0, 0.36].forEach((tx) => {
          ctx.beginPath();
          ctx.moveTo(rx * tx, ry * 0.55);
          ctx.lineTo(rx * tx, ry * 0.98);
          ctx.stroke();
        });
      }
      drawKawaiiEyes(-ry * 0.14, rx * 0.30, 3.6);
      return true;
    }

    return false;
  }

  _drawDollVectors(ctx, doll, ox, oy) {
    ctx.save();
    ctx.translate(ox, oy);
    const rx = doll.radiusX;
    const ry = doll.radiusY;
    const outline = '#1e293b';

    // Soft plush floor shadow
    ctx.fillStyle = 'rgba(15, 23, 42, 0.34)';
    ctx.beginPath();
    ctx.ellipse(0, ry * 0.88, rx * 0.82, ry * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Special Cases: Golden Fever Capsule & Bomb Doll!
    if (doll.kind === 'CAPSULE') {
      ctx.fillStyle = '#fef08a';
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, rx, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(-rx, -4, rx * 2, 8, 3);
      ctx.fill();
      ctx.stroke();

      ctx.font = '900 18px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#b45309';
      ctx.fillText('★', 0, 6);
      ctx.restore();
      return;
    }

    if (this._drawExtendedThemeVectors(ctx, doll, rx, ry, outline)) {
      ctx.font = '900 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(15, 23, 42, 0.80)';
      ctx.beginPath();
      ctx.roundRect(-20, ry * 0.58, 40, 14, 6);
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.fillText(`+${doll.points}`, 0, ry * 0.68 + 1);
      ctx.restore();
      return;
    }

    if (doll.kind === 'BOMB') {
      // Sizzling bomb fuse & sparks
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(4, -ry * 0.85);
      ctx.lineTo(14, -ry * 1.12);
      ctx.lineTo(22, -ry * 1.05);
      ctx.stroke();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(22, -ry * 1.05, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(22, -ry * 1.05, 3, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Angry glowing eyes & fuse tag
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(-9, -4, 4.5, 0, Math.PI * 2);
      ctx.arc(9, -4, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '900 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fca5a5';
      ctx.fillText('💣 DANGER', 0, ry * 0.6);
      ctx.restore();
      return;
    }

    // Back-layer appendages: ears, horns, tentacles, spikes
    if (doll.kind === 'BUNNY') {
      [-1, 1].forEach((side) => {
        ctx.fillStyle = doll.bodyColor;
        ctx.strokeStyle = outline;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(side * rx * 0.42, -ry * 0.84, rx * 0.25, ry * 0.44, side * 0.14, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Inner pink ear lining
        ctx.fillStyle = '#f472b6';
        ctx.beginPath();
        ctx.ellipse(side * rx * 0.42, -ry * 0.82, rx * 0.12, ry * 0.27, side * 0.14, 0, Math.PI * 2);
        ctx.fill();
      });
    } else if (doll.kind === 'USAHANA') {
      // Iconic mismatched Pink (left) upright ear + SkyBlue (right) floppy bent ear!
      ctx.fillStyle = '#f472b6';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(-rx * 0.42, -ry * 0.88, rx * 0.24, ry * 0.44, -0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Right blue ear gently bent sideways
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.ellipse(rx * 0.46, -ry * 0.86, rx * 0.23, ry * 0.36, 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(rx * 0.72, -ry * 0.64, rx * 0.20, ry * 0.26, 0.88, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (doll.kind === 'BEAR' || doll.kind === 'PANDA' || doll.kind === 'MONCHHICHI') {
      [-1, 1].forEach((side) => {
        ctx.fillStyle = doll.kind === 'PANDA' ? doll.accentColor : doll.bodyColor;
        ctx.strokeStyle = outline;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(side * rx * 0.68, -ry * 0.62, rx * 0.31, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        if (doll.kind !== 'PANDA') {
          ctx.fillStyle = doll.accentColor;
          ctx.beginPath();
          ctx.arc(side * rx * 0.68, -ry * 0.62, rx * 0.16, 0, Math.PI * 2);
          ctx.fill();
        }
      });
    } else if (doll.kind === 'CAT' || doll.kind === 'FOX') {
      [-1, 1].forEach((side) => {
        ctx.fillStyle = doll.bodyColor;
        ctx.strokeStyle = outline;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(side * rx * 0.2, -ry * 0.68);
        ctx.lineTo(side * rx * 0.86, -ry * 1.12);
        ctx.lineTo(side * rx * 0.84, -ry * 0.32);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Inner ear triangle
        ctx.fillStyle = doll.kind === 'CAT' ? '#fbcfe8' : '#fef3c7';
        ctx.beginPath();
        ctx.moveTo(side * rx * 0.36, -ry * 0.66);
        ctx.lineTo(side * rx * 0.75, -ry * 0.96);
        ctx.lineTo(side * rx * 0.74, -ry * 0.45);
        ctx.closePath();
        ctx.fill();
      });
    } else if (doll.kind === 'UNICORN') {
      // Rainbow mane curls
      ['#f43f5e', '#facc15', '#38bdf8'].forEach((mc, idx) => {
        ctx.fillStyle = mc;
        ctx.beginPath();
        ctx.arc(rx * 0.56 - idx * 6, -ry * (0.58 - idx * 0.22), rx * 0.22, 0, Math.PI * 2);
        ctx.fill();
      });
      // Spiraled golden horn
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-rx * 0.16, -ry * 0.72);
      ctx.lineTo(0, -ry * 1.28);
      ctx.lineTo(rx * 0.16, -ry * 0.72);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (doll.kind === 'FROG') {
      [-1, 1].forEach((side) => {
        ctx.fillStyle = doll.bodyColor;
        ctx.strokeStyle = '#14532d';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(side * rx * 0.46, -ry * 0.74, rx * 0.31, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
    } else if (doll.kind === 'DINO') {
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2;
      for (let k = -1; k <= 1; k++) {
        ctx.beginPath();
        ctx.arc(k * rx * 0.38, -ry * 0.84, rx * 0.19, Math.PI, 0);
        ctx.fill();
        ctx.stroke();
      }
    } else if (doll.kind === 'FUGGLER') {
      // Quirky fuzzy monster tufts & tiny nub horns
      ctx.fillStyle = '#c4b5fd';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2.2;
      [-1, 1].forEach((side) => {
        ctx.beginPath();
        ctx.moveTo(side * rx * 0.42, -ry * 0.74);
        ctx.lineTo(side * rx * 0.64, -ry * 1.05);
        ctx.lineTo(side * rx * 0.72, -ry * 0.66);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      });
    } else if (doll.kind === 'OCTO') {
      // Cute curly octopus tentacles along bottom
      ctx.fillStyle = doll.bodyColor;
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2.2;
      [-0.68, -0.24, 0.24, 0.68].forEach((tx) => {
        ctx.beginPath();
        ctx.ellipse(tx * rx, ry * 0.72, rx * 0.2, ry * 0.24, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
    }

    // Little stubby plush feet (for non-octo dolls)
    if (doll.kind !== 'OCTO') {
      ctx.fillStyle = doll.kind === 'PANDA' ? '#1e293b' : doll.bodyColor;
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2.2;
      [-1, 1].forEach((side) => {
        ctx.beginPath();
        ctx.ellipse(side * rx * 0.44, ry * 0.75, rx * 0.24, ry * 0.16, side * 0.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
    }

    // Main Chubby Kawaii Plush Body
    ctx.fillStyle = doll.bodyColor;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 3;
    ctx.beginPath();
    if (doll.kind === 'FUGGLER') {
      ctx.roundRect(-rx * 0.96, -ry * 0.82, rx * 1.92, ry * 1.64, rx * 0.48);
    } else {
      ctx.ellipse(0, 0, rx, ry * 0.85, 0, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.stroke();

    // Soft forehead gloss highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.beginPath();
    ctx.ellipse(-rx * 0.26, -ry * 0.50, rx * 0.34, ry * 0.14, -0.25, 0, Math.PI * 2);
    ctx.fill();

    // Belly patch or Monchhichi face mask
    if (doll.kind === 'MONCHHICHI') {
      // Heart-like peach monkey face mask + cream belly
      ctx.fillStyle = doll.accentColor;
      ctx.beginPath();
      ctx.arc(-rx * 0.24, -ry * 0.24, rx * 0.36, 0, Math.PI * 2);
      ctx.arc(rx * 0.24, -ry * 0.24, rx * 0.36, 0, Math.PI * 2);
      ctx.ellipse(0, -ry * 0.04, rx * 0.58, ry * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
      // Cute red bib scarf!
      ctx.fillStyle = '#ef4444';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-rx * 0.44, ry * 0.18, rx * 0.88, ry * 0.36, 8);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = doll.accentColor;
      ctx.beginPath();
      ctx.ellipse(0, ry * 0.26, rx * 0.56, ry * 0.41, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Little stubby side arms hugging the belly
    ctx.fillStyle = doll.kind === 'PANDA' ? '#1e293b' : doll.bodyColor;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2.2;
    [-1, 1].forEach((side) => {
      ctx.beginPath();
      ctx.ellipse(side * rx * 0.78, ry * 0.16, rx * 0.18, ry * 0.24, side * -0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });

    // Special Character Accessories & Facial Markings
    if (doll.kind === 'USAHANA') {
      // Yellow 5-petal flower hairpin on forehead!
      const fx = -rx * 0.36;
      const fy = -ry * 0.62;
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#ca8a04';
      ctx.lineWidth = 1.5;
      for (let p = 0; p < 5; p++) {
        const ang = (Math.PI * 2 * p) / 5;
        ctx.beginPath();
        ctx.arc(fx + Math.cos(ang) * 5.2, fy + Math.sin(ang) * 5.2, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = '#fb923c';
      ctx.beginPath();
      ctx.arc(fx, fy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (doll.kind === 'CHICK') {
      // Cute 2-feather tuft atop chick's head
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -ry * 0.85);
      ctx.lineTo(-4, -ry * 1.05);
      ctx.moveTo(2, -ry * 0.85);
      ctx.lineTo(6, -ry * 1.02);
      ctx.stroke();
    } else if (doll.kind === 'PANDA') {
      ctx.fillStyle = '#1e293b';
      [-1, 1].forEach((side) => {
        ctx.beginPath();
        ctx.ellipse(side * rx * 0.34, -ry * 0.18, rx * 0.2, ry * 0.17, side * 0.25, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // Expressive Eyes (Fuggler gets mismatched button/sleepy eyes; others get sparkling kawaii eyes!)
    if (doll.kind === 'FUGGLER') {
      // Left eye: X-stitched plush button eye
      const lx = -rx * 0.32;
      const ly = -ry * 0.22;
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(lx, ly, rx * 0.21, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#7c2d12';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(lx - 4, ly - 4);
      ctx.lineTo(lx + 4, ly + 4);
      ctx.moveTo(lx + 4, ly - 4);
      ctx.lineTo(lx - 4, ly + 4);
      ctx.stroke();

      // Right eye: Wide wonky goofy eye with half-drooped eyelid
      const rxPos = rx * 0.34;
      const ryPos = -ry * 0.20;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(rxPos, ryPos, rx * 0.19, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(rxPos + 1.5, ryPos + 1, rx * 0.09, 0, Math.PI * 2);
      ctx.fill();
      // Heavy goofy eyelid
      ctx.fillStyle = doll.bodyColor;
      ctx.beginPath();
      ctx.arc(rxPos, ryPos, rx * 0.19, Math.PI, 0);
      ctx.fill();
    } else {
      const eyeY = doll.kind === 'FROG' ? -ry * 0.74 : -ry * 0.18;
      const eyeSpread = doll.kind === 'FROG' ? rx * 0.46 : rx * 0.31;
      const eyeR = Math.max(3.8, rx * 0.14);
      [-1, 1].forEach((side) => {
        const ex = side * eyeSpread;
        if (doll.kind === 'FROG') {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(ex, eyeY, eyeR * 1.35, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = doll.kind === 'PANDA' ? '#e2e8f0' : '#0f172a';
        ctx.beginPath();
        ctx.arc(ex, eyeY, eyeR, 0, Math.PI * 2);
        ctx.fill();

        // Twin sparkling kawaii eye highlights!
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex - eyeR * 0.3, eyeY - eyeR * 0.32, Math.max(1.5, eyeR * 0.38), 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(ex + eyeR * 0.28, eyeY + eyeR * 0.25, Math.max(1, eyeR * 0.18), 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // Rosy Cheeks (plus Monchhichi freckles!)
    ctx.fillStyle = doll.cheekColor;
    ctx.globalAlpha = 0.72;
    [-1, 1].forEach((side) => {
      const cx = side * rx * 0.50;
      const cy = ry * 0.01;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx * 0.15, ry * 0.09, 0, 0, Math.PI * 2);
      ctx.fill();
      if (doll.kind === 'MONCHHICHI') {
        ctx.fillStyle = '#78350f';
        [-3, 0, 3].forEach((fx) => {
          ctx.beginPath();
          ctx.arc(cx + fx, cy + (fx === 0 ? -2 : 1), 1.3, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.fillStyle = doll.cheekColor;
      }
    });
    ctx.globalAlpha = 1;

    // Signature Mouths & Pacifier / Blocky Monster Teeth
    if (doll.kind === 'FUGGLER') {
      // Wide mischievous grin packed with quirky square human-like teeth!
      const mw = rx * 0.52;
      const mh = ry * 0.18;
      ctx.fillStyle = '#450a0a';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(-mw, ry * 0.01, mw * 2, mh * 1.4, 7);
      ctx.fill();
      ctx.stroke();

      const teethCount = 5;
      const tw = (mw * 1.75) / teethCount;
      for (let t = 0; t < teethCount; t++) {
        ctx.fillStyle = '#fefce8';
        ctx.strokeStyle = '#78716c';
        ctx.lineWidth = 1;
        const tx = -mw * 0.88 + t * tw;
        const th = mh * (0.72 + (t % 2) * 0.22);
        ctx.beginPath();
        ctx.roundRect(tx + 1, ry * 0.03, tw - 2, th, 2);
        ctx.fill();
        ctx.stroke();
      }
    } else if (doll.kind === 'MONCHHICHI') {
      // Cute yellow-pink pacifier / thumb-suck motif!
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#ca8a04';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, ry * 0.05, rx * 0.18, ry * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f472b6';
      ctx.beginPath();
      ctx.arc(0, ry * 0.05, rx * 0.09, 0, Math.PI * 2);
      ctx.fill();
    } else if (doll.kind === 'CHICK' || doll.kind === 'PENGUIN') {
      ctx.fillStyle = '#f97316';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-6, -ry * 0.04);
      ctx.lineTo(6, -ry * 0.04);
      ctx.lineTo(0, ry * 0.12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      // Kawaii ':3' double smile + tiny nose
      ctx.fillStyle = doll.kind === 'USAHANA' ? '#facc15' : '#1e293b';
      ctx.beginPath();
      ctx.ellipse(0, -ry * 0.05, Math.max(2.5, rx * 0.1), Math.max(2, ry * 0.06), 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = outline;
      ctx.lineWidth = 2.1;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(-rx * 0.09, 0, rx * 0.09, 0.1 * Math.PI, 0.9 * Math.PI);
      ctx.arc(rx * 0.09, 0, rx * 0.09, 0.1 * Math.PI, 0.9 * Math.PI);
      ctx.stroke();
    }

    // Subtle compact points badge pill at bottom edge
    ctx.font = '900 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(15, 23, 42, 0.80)';
    ctx.beginPath();
    ctx.roundRect(-20, ry * 0.58, 40, 14, 6);
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.fillText(`+${doll.points}`, 0, ry * 0.68 + 1);

    ctx.restore();
  }

  _renderHUD(ctx, w, h, layout) {
    ctx.save();
    const barW = 175;
    const barH = 14;
    const barX = layout.cabLeft + 14;
    const barY = h - 22;

    const progress = clamp((this.armSpreadRatio - 1.2) / (2.15 - 1.2), 0, 1);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, barH, 7);
    ctx.fill();

    ctx.fillStyle = progress >= 1 ? '#4ade80' : '#38bdf8';
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW * Math.max(0.05, progress), barH, 7);
    ctx.fill();

    ctx.font = '800 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
    const themeTag = this.currentTheme ? this.currentTheme.shortLabel : '';
    const feverTxt = this.feverCharges > 0 ? ` · ⚡피버x${this.feverCharges}` : '';
    const shakeTxt = ` · 🙌흔들기x${this.shakeCharges}`;
    const flyTxt = this.level >= 2 ? ' · 🛸방해물(정중앙포획!)' : '';
    const statusTxt =
      this.clawState === ClawState.AIMING
        ? `ST.${this.level} [${themeTag}] · 🙂좌우/🙌하강${feverTxt}${shakeTxt}${flyTxt}`
        : `ST.${this.level} [${themeTag}] · 🏗️ 작동 중${feverTxt}${shakeTxt}`;
    ctx.strokeText(statusTxt, barX + barW + 12, barY + 12);
    ctx.fillStyle = this.feverCharges > 0 ? '#fde047' : '#f8fafc';
    ctx.fillText(statusTxt, barX + barW + 12, barY + 12);

    ctx.textAlign = 'right';
    ctx.font = '900 14px system-ui, sans-serif';
    const rightTxt = `🧸 획득 ${this.caughtCount} · 🏷️세트 ${this.achievedSets.size}/3`;
    ctx.strokeText(rightTxt, layout.cabRight - 14, barY + 12);
    ctx.fillStyle = '#fde047';
    ctx.fillText(rightTxt, layout.cabRight - 14, barY + 12);

    ctx.restore();
  }
}
