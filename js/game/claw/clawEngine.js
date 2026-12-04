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

export const CLAW_DOLL_TYPES = [
  {
    id: 'MINI_CHICK',
    name: '꼬마 병아리',
    kind: 'CHICK',
    radiusX: 22,
    radiusY: 23,
    points: 120,
    bodyColor: '#fde047',
    accentColor: '#f97316',
    cheekColor: '#fb7185'
  },
  {
    id: 'MINI_BEAR',
    name: '꼬마 곰돌이',
    kind: 'BEAR',
    radiusX: 25,
    radiusY: 27,
    points: 110,
    bodyColor: '#d97706',
    accentColor: '#fef3c7',
    cheekColor: '#fb7185'
  },
  {
    id: 'CHEESE_CAT',
    name: '치즈 냥이',
    kind: 'CAT',
    radiusX: 27,
    radiusY: 28,
    points: 130,
    bodyColor: '#fb923c',
    accentColor: '#fffbeb',
    cheekColor: '#f43f5e'
  },
  {
    id: 'BABY_PENGUIN',
    name: '아기 펭귄',
    kind: 'PENGUIN',
    radiusX: 28,
    radiusY: 31,
    points: 140,
    bodyColor: '#38bdf8',
    accentColor: '#f8fafc',
    cheekColor: '#f472b6'
  },
  {
    id: 'FLUFFY_BUNNY',
    name: '토실 토끼',
    kind: 'BUNNY',
    radiusX: 30,
    radiusY: 39,
    points: 160,
    bodyColor: '#fbcfe8',
    accentColor: '#fdf2f8',
    cheekColor: '#f43f5e'
  },
  {
    id: 'FENNEC_FOX',
    name: '사막 여우',
    kind: 'FOX',
    radiusX: 32,
    radiusY: 33,
    points: 180,
    bodyColor: '#f59e0b',
    accentColor: '#fef9c3',
    cheekColor: '#fb7185'
  },
  {
    id: 'SQUISHY_OCTO',
    name: '말랑 문어',
    kind: 'OCTO',
    radiusX: 34,
    radiusY: 31,
    points: 190,
    bodyColor: '#c084fc',
    accentColor: '#f5d0fe',
    cheekColor: '#fb7185'
  },
  {
    id: 'BIGEYE_FROG',
    name: '왕눈 개구리',
    kind: 'FROG',
    radiusX: 36,
    radiusY: 29,
    points: 200,
    bodyColor: '#4ade80',
    accentColor: '#dcfce7',
    cheekColor: '#fb7185'
  },
  {
    id: 'CHUBBY_DINO',
    name: '통통 공룡',
    kind: 'DINO',
    radiusX: 41,
    radiusY: 40,
    points: 280,
    bodyColor: '#10b981',
    accentColor: '#a7f3d0',
    cheekColor: '#f472b6'
  },
  {
    id: 'GIANT_PANDA',
    name: '대왕 판다',
    kind: 'PANDA',
    radiusX: 44,
    radiusY: 44,
    points: 320,
    bodyColor: '#f8fafc',
    accentColor: '#1e293b',
    cheekColor: '#fb7185'
  },
  {
    id: 'RAINBOW_UNICORN',
    name: '무지개 유니콘',
    kind: 'UNICORN',
    radiusX: 42,
    radiusY: 45,
    points: 400,
    bodyColor: '#e879f9',
    accentColor: '#fde047',
    cheekColor: '#f43f5e'
  },
  {
    id: 'FUGGLER_MONSTER',
    name: '퍼글러 몬스터',
    kind: 'FUGGLER',
    radiusX: 38,
    radiusY: 38,
    points: 350,
    bodyColor: '#7c3aed',
    accentColor: '#ddd6fe',
    cheekColor: '#f472b6'
  },
  {
    id: 'MONCHHICHI',
    name: '복실 몬치치',
    kind: 'MONCHHICHI',
    radiusX: 31,
    radiusY: 37,
    points: 260,
    bodyColor: '#92400e',
    accentColor: '#fed7aa',
    cheekColor: '#fb7185'
  },
  {
    id: 'USAHANA',
    name: '알록 우사하나',
    kind: 'USAHANA',
    radiusX: 30,
    radiusY: 42,
    points: 310,
    bodyColor: '#ffffff',
    accentColor: '#fef08a',
    cheekColor: '#f472b6'
  }
];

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
    // Guarantee every single doll style (including Fuggler, Monchhichi, Usahana) + Golden Capsule + Bomb Doll!
    const pool = [...shuffle([...CLAW_DOLL_TYPES]), ...shuffle([...CLAW_DOLL_TYPES])];
    const items = pool.slice(0, Math.max(14, count - 2));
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

    // A-4: Level Up every 4 caught dolls (activates & intensifies tilting floor!)
    const nextLevel = 1 + Math.floor(this.caughtCount / 4);
    if (nextLevel > this.level) {
      this.level = nextLevel;
      this.shakeCharges = Math.min(4, this.shakeCharges + 1);
      this._spawnFloatingText(`🎡 LV.${this.level}! 바닥 흔들림 강화 & 흔들기+1!`, this.width * 0.5, layout.railY + 60, '#a855f7', 1.25);
    }

    // A-5: Collection Set Bonuses
    this._checkSetBonuses();

    if (this.dolls.length <= 10) {
      this._populatePit(20);
      this._spawnFloatingText('🧸 인형 가득 보충!', this.width * 0.5, layout.railY + 95, '#38bdf8', 1.15);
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

    // 1. Left & Right Margin Trophy Shelves
    this._renderMarginShelves(ctx, layout);

    // 2. Centered Compact Cabinet Backdrop
    this._renderCabinet(ctx, w, h, layout);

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

  _renderMarginShelves(ctx, layout) {
    ctx.save();
    const drawSideShelfPanel = (leftX, width, title) => {
      if (width < 90) return;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.48)';
      ctx.strokeStyle = 'rgba(244, 114, 182, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(leftX, layout.cabTop + 60, width, layout.cabBottom - layout.cabTop - 75, 16);
      ctx.fill();
      ctx.stroke();

      ctx.font = '800 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fde047';
      ctx.fillText(title, leftX + width * 0.5, layout.cabTop + 86);

      for (let r = 0; r < 5; r++) {
        const ledgeY = layout.cabBottom - 16 - r * 88;
        if (ledgeY < layout.cabTop + 110) break;
        ctx.fillStyle = 'rgba(244, 114, 182, 0.25)';
        ctx.beginPath();
        ctx.roundRect(leftX + 12, ledgeY, width - 24, 6, 3);
        ctx.fill();
      }
    };

    drawSideShelfPanel(16, layout.leftMarginRight - 16, '🧸 획득 컬렉션 (L)');
    drawSideShelfPanel(layout.rightMarginLeft, this.width - layout.rightMarginLeft - 16, '🧸 획득 컬렉션 (R)');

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
          ctx.strokeStyle = '#f472b6';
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

  _renderCabinet(ctx, w, h, layout) {
    const gradKey = `${layout.cabTop}_${layout.cabBottom}`;
    if (this._cachedGradKey !== gradKey) {
      const g = ctx.createLinearGradient(0, layout.cabTop, 0, layout.cabBottom);
      g.addColorStop(0, 'rgba(30, 27, 75, 0.72)');
      g.addColorStop(0.55, 'rgba(49, 46, 129, 0.62)');
      g.addColorStop(1, 'rgba(15, 23, 42, 0.85)');
      this._cachedCabGrad = g;
      this._cachedGradKey = gradKey;
    }

    ctx.save();
    ctx.fillStyle = this._cachedCabGrad;
    ctx.strokeStyle = '#f472b6';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(layout.cabLeft, layout.cabTop, layout.cabWidth, layout.cabBottom - layout.cabTop, 22);
    ctx.fill();
    ctx.stroke();

    const dotCount = 10;
    const span = layout.cabWidth - 44;
    const blinkPhase = Math.floor(this.elapsedTime * 4) % 2;
    for (let i = 0; i <= dotCount; i++) {
      const lx = layout.cabLeft + 22 + (span * i) / dotCount;
      const ly = layout.cabTop + 18;
      ctx.fillStyle = (i + blinkPhase) % 2 === 0 ? '#fde047' : '#f472b6';
      ctx.beginPath();
      ctx.arc(lx, ly, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    const chuteLeft = layout.cabLeft + 10;
    const chuteTop = layout.dividerTopY;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(chuteLeft, chuteTop, layout.chuteWidth - 6, layout.cabBottom - chuteTop - 12, 12);
    ctx.fill();
    ctx.stroke();

    ctx.font = '900 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#38bdf8';
    ctx.fillText('🎁 EXIT', layout.chuteCenterX, chuteTop + 22);

    // Subtle vanishing portal ring in the exact center of the EXIT box
    const chuteCenterY = (chuteTop + (layout.cabBottom - 12)) * 0.5;
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.38)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(layout.chuteCenterX, chuteCenterY, 22, 0, Math.PI * 2);
    ctx.stroke();

    // Tilting Pit Floor Cushion (A-4: slopes gently from Level 2+)
    ctx.save();
    const floorCx = (layout.pitLeft + layout.pitRight) * 0.5;
    const floorCy = layout.pitFloorY + 6;
    ctx.translate(floorCx, floorCy);
    if (this.floorTiltAngle !== 0) {
      ctx.rotate(this.floorTiltAngle);
    }
    ctx.fillStyle = this.level >= 2 ? 'rgba(168, 85, 247, 0.34)' : 'rgba(236, 72, 153, 0.24)';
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

    if (doll.kind === 'BOMB') {
      // Sizzling bomb fuse & sparks
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(4, -ry * 0.85);
      ctx.quadraticCurveTo(14, -ry * 1.15, 22, -ry * 1.05);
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

    ctx.font = '800 12.5px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
    const feverTxt = this.feverCharges > 0 ? ` · ⚡피버x${this.feverCharges}` : '';
    const shakeTxt = ` · 🙌흔들기x${this.shakeCharges}`;
    const statusTxt =
      this.clawState === ClawState.AIMING
        ? `LV.${this.level} · 🙂좌우 / 🙌팔벌려 하강${feverTxt}${shakeTxt}`
        : `LV.${this.level} · 🏗️ 작동 중 (${this.feverCharges > 0 ? '⚡100%' : '70%'} 잡기)${feverTxt}${shakeTxt}`;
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
