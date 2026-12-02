/**
 * Claw Machine Mode Core Engine ("🧸 인형뽑기")
 *
 * Controls:
 *   - Head X coordinate steers the overhead crane cart left/right while AIMING
 *   - Spreading both arms wide triggers the claw descent (mouse/touch/Space fallback supported)
 *
 * Physics & Arcade Mechanics:
 *   - Compact centered cabinet (~50% viewport width) so arm spreads at edges remain inside camera view
 *   - 2D Rigid-Circle Stacking & Prong-Collision Physics Engine for all dolls in the pit
 *   - Dense assortment (~28 dolls) filling the bottom ~1/3 of the machine bin
 *   - Large detailed 3-prong hydraulic claw that physically nudges, squeezes, carries, and drops dolls
 *   - Coverage Gate: claw must wrap >= 55% (MIN_DOLL_COVERAGE) of a doll to attempt grabbing
 *   - Grab Success Probability: 50% (GRAB_SUCCESS_PROB) upon valid grab contact
 *   - Mid-Carry Drop Probability: 30% (MID_MOVE_DROP_PROB) of dropping the doll during carry
 *   - Caught dolls are displayed on dedicated Left & Right margin trophy shelves!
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

export const GRAB_SUCCESS_PROB = 0.5;
export const MID_MOVE_DROP_PROB = 0.3;
export const MIN_DOLL_COVERAGE = 0.55;
export const CLAW_GRIP_HALF_WIDTH = 58; // Large heavy-duty arcade claw reach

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
  }
];

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function isVisible(pt) {
  return pt && (pt.visibility === undefined || pt.visibility > 0.35);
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
  const topTouchY = doll.y - doll.radiusY * 1.25;
  const vertRatio = clamp((clawY - topTouchY) / Math.max(1, doll.radiusY * 1.1), 0, 1);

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
    this.elapsedTime = 0;

    this.caughtDolls = [];
    this.dolls = [];
    this.chuteDolls = []; // Dolls dropping down the prize chute
    this.particles = [];
    this.floatingTexts = [];

    this.claw = {
      x: width * 0.52,
      targetX: width * 0.52,
      y: 120,
      openFactor: 1.0, // 1 = open prongs, 0 = closed prongs
      swingAngle: 0,
      heldDoll: null,
      heldOffsetX: 0,
      heldOffsetY: 56,
      grabSuccess: false,
      dropTriggeredMidway: false,
      willDropMidway: false,
      midDropProgress: 0.5,
      moveStartX: width * 0.52,
      stateTimer: 0
    };

    // Arm spread gesture state
    this.armSpreadRatio = 0;
    this.armSpreadHold = 0;
    this.armDropArmed = true;

    // Optional manual pointer X fallback
    this.pointerX = null;
    this.shakeTimer = 0;

    this.onScore = () => {};
    this.onLivesChanged = () => {};
    this.onGameOver = () => {};

    this.reset();
  }

  /**
   * Compact centered cabinet (~50% viewport width) leaving wide Left & Right margins
   * so arm-spread tracking stays inside the camera frame and caught dolls display cleanly on both sides.
   */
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

  /**
   * Maps caught doll index (0, 1, 2, ...) to alternating Left & Right side margin display shelf coords.
   */
  getShelfSlotPosition(index, layout = this.getLayout()) {
    const isLeftSide = index % 2 === 0;
    const sideSlotIdx = Math.floor(index / 2);
    const col = sideSlotIdx % 2;
    const row = Math.floor(sideSlotIdx / 2);

    const shelfWidth = isLeftSide ? Math.max(120, layout.leftMarginRight - 16) : Math.max(120, this.width - layout.rightMarginLeft - 16);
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

  resize(width, height) {
    const prevLayout = this.getLayout();
    this.width = width;
    this.height = height;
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
    this._stepDollPhysics(0.016, 12);
  }

  reset() {
    this.score = 0;
    this.lives = this.maxLives;
    this.caughtCount = 0;
    this.attemptCount = 0;
    this.elapsedTime = 0;
    this.caughtDolls = [];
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
      swingAngle: 0,
      heldDoll: null,
      heldOffsetX: 0,
      heldOffsetY: 56,
      grabSuccess: false,
      dropTriggeredMidway: false,
      willDropMidway: false,
      midDropProgress: 0.5,
      moveStartX: layout.pitLeft,
      stateTimer: 0
    };

    this._populatePit(22);

    if (this.ui) {
      this.ui.updateScores(0, 0, false);
      this.ui.updateLives(this.lives, this.maxLives);
    }
  }

  /**
   * Spawns a dense variety of dolls (~28) and settles them via physics simulation
   * so they fill roughly the lower 1/3 of the claw machine bin.
   */
  _populatePit(count = 28) {
    this.dolls = [];
    const layout = this.getLayout();
    const usableW = Math.max(160, layout.pitRight - layout.pitLeft - 56);

    const pool = [...CLAW_DOLL_TYPES, ...CLAW_DOLL_TYPES, ...CLAW_DOLL_TYPES];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }

    const cols = 7;
    for (let i = 0; i < count; i++) {
      const spec = pool[i % pool.length];
      const col = i % cols;
      const layer = Math.floor(i / cols);
      const stagger = (layer % 2) * (usableW / (cols * 2.2));
      const baseX = layout.pitLeft + 28 + (col / (cols - 1)) * usableW + stagger + (this.rng() - 0.5) * 20;
      const physicsR = (spec.radiusX + spec.radiusY) * 0.46;
      const startY = layout.pitFloorY - physicsR - layer * 54 - this.rng() * 16;

      this.dolls.push({
        id: `${spec.id}_${i}_${Math.floor(this.rng() * 10000)}`,
        ...spec,
        radius: physicsR,
        mass: (spec.radiusX * spec.radiusY) / 900,
        x: clamp(baseX, layout.pitLeft + physicsR + 3, layout.pitRight - physicsR - 3),
        y: startY,
        vx: (this.rng() - 0.5) * 18,
        vy: 0,
        angle: (this.rng() - 0.5) * 0.25,
        angularVel: 0
      });
    }

    // Settle pile stably using real physics warm-up
    for (let s = 0; s < 85; s++) {
      this._stepDollPhysics(0.016, 4);
    }
    for (const d of this.dolls) {
      d.vx = 0;
      d.vy = 0;
      d.angularVel = 0;
    }
  }

  /**
   * Runs 2D rigid-circle stacking & bin-wall collision physics for all pit dolls.
   */
  _stepDollPhysics(dt, solverIterations = 4) {
    const layout = this.getLayout();
    const gravity = 980;
    const airDamping = Math.max(0, 1 - dt * 1.4);

    for (const d of this.dolls) {
      if (d.radius == null) d.radius = ((d.radiusX || 30) + (d.radiusY || 30)) * 0.46;
      if (d.mass == null) d.mass = Math.max(0.4, ((d.radiusX || 30) * (d.radiusY || 30)) / 900);
      if (d.vx == null) d.vx = 0;
      if (d.vy == null) d.vy = 0;
      if (d.angle == null) d.angle = 0;
      if (d.angularVel == null) d.angularVel = 0;
      d.vy += gravity * dt;
      d.vx *= airDamping;
      d.vy *= airDamping;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.angle += d.angularVel * dt;
      d.angularVel *= Math.max(0, 1 - dt * 4.5);
    }

    for (let iter = 0; iter < solverIterations; iter++) {
      // 1. Doll-vs-Doll elastic separation & friction
      for (let i = 0; i < this.dolls.length; i++) {
        const a = this.dolls[i];
        for (let j = i + 1; j < this.dolls.length; j++) {
          const b = this.dolls[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const minDist = a.radius + b.radius;
          const distSq = dx * dx + dy * dy;

          if (distSq < minDist * minDist) {
            const dist = Math.sqrt(distSq) || 0.001;
            const nx = dx / dist;
            const ny = dy / dist;
            const overlap = minDist - dist;

            const totalMass = a.mass + b.mass;
            const ratioA = b.mass / totalMass;
            const ratioB = a.mass / totalMass;

            a.x -= nx * overlap * ratioA;
            a.y -= ny * overlap * ratioA;
            b.x += nx * overlap * ratioB;
            b.y += ny * overlap * ratioB;

            // Relative velocity along normal
            const rvx = b.vx - a.vx;
            const rvy = b.vy - a.vy;
            const velAlongNormal = rvx * nx + rvy * ny;
            if (velAlongNormal < 0) {
              const restitution = 0.16;
              const jImp = (-(1 + restitution) * velAlongNormal) / (1 / a.mass + 1 / b.mass);
              a.vx -= (jImp / a.mass) * nx;
              a.vy -= (jImp / a.mass) * ny;
              b.vx += (jImp / b.mass) * nx;
              b.vy += (jImp / b.mass) * ny;

              // Subtle rolling friction spin
              const tx = -ny;
              const ty = nx;
              const tangentVel = rvx * tx + rvy * ty;
              a.angularVel -= tangentVel * 0.008;
              b.angularVel += tangentVel * 0.008;
            }
          }
        }
      }

      // 2. Pit Walls, Floor, and Chute Divider boundaries
      for (const d of this.dolls) {
        const r = d.radius;
        if (d.x - r < layout.pitLeft) {
          d.x = layout.pitLeft + r;
          if (d.vx < 0) d.vx *= -0.25;
        } else if (d.x + r > layout.pitRight) {
          d.x = layout.pitRight - r;
          if (d.vx > 0) d.vx *= -0.25;
        }

        const floorStopY = layout.pitFloorY - d.radiusY * 0.85;
        if (d.y > floorStopY) {
          d.y = floorStopY;
          if (d.vy > 0) d.vy *= -0.15;
          d.vx *= 0.86; // ground friction
          d.angularVel *= 0.8;
        }
      }
    }
  }

  /**
   * Computes current prong tip world coordinates based on claw center & openFactor.
   */
  getClawProngTips() {
    const spreadRad = 0.24 + this.claw.openFactor * 0.60;
    const armLen = 68;
    const leftTipX = this.claw.x - Math.sin(spreadRad) * armLen * 0.88 - 8;
    const leftTipY = this.claw.y + 18 + Math.cos(spreadRad) * armLen * 0.82;
    const rightTipX = this.claw.x + Math.sin(spreadRad) * armLen * 0.88 + 8;
    const rightTipY = this.claw.y + 18 + Math.cos(spreadRad) * armLen * 0.82;
    return {
      left: { x: leftTipX, y: leftTipY },
      right: { x: rightTipX, y: rightTipY },
      hub: { x: this.claw.x, y: this.claw.y + 10 }
    };
  }

  /**
   * Physical contact response between lowering claw prongs and dolls in the pit.
   */
  _applyClawProngCollisions() {
    const tips = this.getClawProngTips();
    const colliders = [tips.left, tips.right, tips.hub];
    const prongR = 11;

    for (const col of colliders) {
      for (const d of this.dolls) {
        const dx = d.x - col.x;
        const dy = d.y - col.y;
        const minDist = d.radius + prongR;
        const distSq = dx * dx + dy * dy;
        if (distSq < minDist * minDist) {
          const dist = Math.sqrt(distSq) || 0.001;
          const nx = dx / dist;
          const ny = dy / dist;
          const pen = minDist - dist;
          d.x += nx * pen * 0.45;
          d.y += ny * pen * 0.45;
          d.vx += nx * 75;
          d.vy += Math.max(0, ny * 40);
          d.angularVel += nx * 1.4;
        }
      }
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
    this.claw.heldDoll = null;
    this.claw.grabSuccess = false;
    this.claw.willDropMidway = false;
    this.claw.dropTriggeredMidway = false;
    this.attemptCount++;
    this._spawnFloatingText('⬇️ 집게 하강!', this.claw.x, this.claw.y + 52, '#38bdf8', 1.1);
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
      // Favor upper reachable dolls when multiple overlap vertically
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
    // Evaluate physical grip pocket around claw prongs
    const { doll, coverage } = this._pickTargetDoll(this.claw.x, this.claw.y + 34);

    if (!doll || coverage < MIN_DOLL_COVERAGE) {
      if (doll && coverage > 0.06) {
        // Closing prongs push poorly aligned doll away via physics impulse
        const pushDir = doll.x >= this.claw.x ? 1 : -1;
        doll.vx += pushDir * 145;
        doll.vy -= 45;
        doll.angularVel += pushDir * 3.2;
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

    // Physical squeeze & 50% grab roll
    if (this.rng() < GRAB_SUCCESS_PROB) {
      const idx = this.dolls.indexOf(doll);
      if (idx !== -1) this.dolls.splice(idx, 1);
      this.claw.heldDoll = doll;
      this.claw.heldOffsetX = clamp((doll.x - this.claw.x) * 0.35, -14, 14);
      this.claw.heldOffsetY = Math.max(44, doll.radiusY * 0.95 + 22);
      this.claw.grabSuccess = true;
      this._spawnBurst(doll.x, doll.y, doll.bodyColor, 12, 160);
      this._spawnFloatingText('✊ 꽉 잡았다!!', this.claw.x, this.claw.y - 34, '#4ade80', 1.25);
      if (this.sound && typeof this.sound.playClawGrab === 'function') {
        this.sound.playClawGrab();
      }
    } else {
      // 50% slip: physical squeeze forces the doll downwards/sideways out of rubber pads
      this.claw.grabSuccess = false;
      const slipDir = doll.x >= this.claw.x ? 1 : -1;
      doll.vx += slipDir * 110;
      doll.vy += 90;
      doll.angularVel += slipDir * 3.8;
      this._consumeLifeWithMessage('💦 앗! 집게에서 미끄러졌다!', this.claw.x, this.claw.y - 28, '#fbbf24');
    }

    this.clawState = ClawState.CARRY_UP;
  }

  /**
   * Releases held doll back into live pit physics simulation so it falls & collides naturally!
   */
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
    doll.vx = isMidwayDrop ? -55 : 0;
    doll.vy = 60;
    doll.angularVel = isMidwayDrop ? -3.2 : 0;
    this.dolls.push(doll);
  }

  _releaseDollToChute() {
    const doll = this.claw.heldDoll;
    if (!doll) return;
    this.claw.heldDoll = null;
    const layout = this.getLayout();

    this.chuteDolls.push({
      doll,
      x: layout.chuteCenterX,
      y: this.claw.y + this.claw.heldOffsetY,
      vx: 0,
      vy: 90,
      angle: doll.angle || 0,
      angularVel: 1.5,
      targetBottomY: layout.cabBottom + 24
    });
  }

  _awardCaughtDoll(doll) {
    this.caughtCount++;
    doll.caughtAnim = 1.0;
    this.caughtDolls.push(doll);
    this.score += doll.points;
    this.onScore(this.score);
    if (this.ui) {
      this.ui.updateScores(this.score, 0, false);
    }

    const layout = this.getLayout();
    const slot = this.getShelfSlotPosition(this.caughtDolls.length - 1, layout);
    this._spawnBurst(layout.chuteCenterX, layout.pitFloorY - 40, doll.bodyColor, 18, 220);
    this._spawnBurst(slot.x, slot.y, '#fde047', 12, 140);
    this._spawnFloatingText(
      `🎉 ${doll.name} 획득! +${doll.points}`,
      layout.chuteCenterX + 75,
      layout.pitFloorY - 95,
      '#fde047',
      1.3
    );
    if (this.sound && typeof this.sound.playClawWin === 'function') {
      this.sound.playClawWin();
    }

    if (this.dolls.length <= 12) {
      this._populatePit(22);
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
        life: 0.5 + Math.random() * 0.25,
        maxLife: 0.75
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
      life: 1.25,
      maxLife: 1.25
    });
  }

  _updateEffects(dt) {
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);

    for (const cd of this.caughtDolls) {
      if (cd.caughtAnim > 0) {
        cd.caughtAnim = Math.max(0, cd.caughtAnim - dt * 2.5);
      }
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
      cd.vy += 980 * dt;
      cd.y += cd.vy * dt;
      cd.angle += cd.angularVel * dt;

      if (cd.y >= cd.targetBottomY) {
        this._awardCaughtDoll(cd.doll);
        this.chuteDolls.splice(i, 1);
      }
    }
  }

  update(dt, currentTime, poses = null, fallbackHeadPose = null, mirror = true) {
    const safeDt = clamp(dt || 0, 0, 0.05);
    this._updateEffects(safeDt);

    if (this.state !== 'PLAYING') return;

    this.elapsedTime += safeDt;
    const layout = this.getLayout();

    // Continuously step 2D rigid-circle pit physics so dolls settle & tumble when disturbed
    this._stepDollPhysics(safeDt, 4);

    // Arm spread detector
    const lm = poses && poses.length > 0 ? poses[0] : null;
    const armCheck = checkArmsSpread(lm);
    this.armSpreadRatio = armCheck.ratio;
    if (!armCheck.spread) {
      this.armSpreadHold = Math.max(0, this.armSpreadHold - safeDt * 3);
      this.armDropArmed = true;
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
      this.claw.swingAngle = clamp(-vx * 0.00055, -0.22, 0.22);

      if (armCheck.spread && this.armDropArmed) {
        this.armSpreadHold += safeDt;
        if (this.armSpreadHold >= 0.14) {
          this.armDropArmed = false;
          this.armSpreadHold = 0;
          this.triggerDrop();
        }
      }
    } else if (this.clawState === ClawState.DESCENDING) {
      this.claw.swingAngle *= Math.max(0, 1 - safeDt * 8);
      const descentSpeed = 300;
      this.claw.y += descentSpeed * safeDt;

      // Apply live physical prong-doll nudging while lowering
      this._applyClawProngCollisions();

      // Stop at top/waist of the highest doll centered below claw or pit floor
      let targetStopY = layout.pitFloorY - 46;
      for (const d of this.dolls) {
        if (Math.abs(this.claw.x - d.x) <= d.radiusX + CLAW_GRIP_HALF_WIDTH * 0.65) {
          const grabStop = clamp(d.y - d.radiusY * 0.55 - 12, layout.clawHomeY + 40, layout.pitFloorY - 46);
          if (grabStop < targetStopY) targetStopY = grabStop;
        }
      }

      if (this.claw.y >= targetStopY) {
        this.claw.y = targetStopY;
        this.clawState = ClawState.GRABBING;
        this.claw.stateTimer = 0;
      }
    } else if (this.clawState === ClawState.GRABBING) {
      this.claw.stateTimer += safeDt;
      this.claw.openFactor = Math.max(0.16, 1.0 - (this.claw.stateTimer / 0.36) * 0.84);
      if (this.claw.stateTimer >= 0.36) {
        this._resolveGrabAtBottom();
      }
    } else if (this.clawState === ClawState.CARRY_UP) {
      const ascendSpeed = 235;
      this.claw.y -= ascendSpeed * safeDt;
      if (this.claw.heldDoll) {
        this.claw.swingAngle = Math.sin(this.elapsedTime * 8) * 0.05;
      }
      if (this.claw.y <= layout.clawHomeY) {
        this.claw.y = layout.clawHomeY;
        if (this.claw.heldDoll) {
          this.clawState = ClawState.CARRY_MOVE;
          this.claw.moveStartX = this.claw.x;
          this.claw.dropTriggeredMidway = false;
          // 30% chance to drop while carrying over the pit toward chute
          this.claw.willDropMidway = this.rng() < MID_MOVE_DROP_PROB;
          this.claw.midDropProgress = 0.15 + this.rng() * 0.45;
        } else {
          this.clawState = ClawState.RETURNING;
          this.claw.stateTimer = 0;
        }
      }
    } else if (this.clawState === ClawState.CARRY_MOVE) {
      const moveSpeed = 215;
      const distTotal = Math.max(1, this.claw.moveStartX - layout.chuteCenterX);
      this.claw.x = Math.max(layout.chuteCenterX, this.claw.x - moveSpeed * safeDt);
      this.claw.swingAngle = 0.14 + Math.sin(this.elapsedTime * 16) * (this.claw.willDropMidway ? 0.10 : 0.025);

      const progress = clamp((this.claw.moveStartX - this.claw.x) / distTotal, 0, 1);

      if (
        this.claw.willDropMidway &&
        !this.claw.dropTriggeredMidway &&
        this.claw.heldDoll &&
        progress >= this.claw.midDropProgress
      ) {
        this.claw.dropTriggeredMidway = true;
        this.claw.openFactor = 0.78;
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
        this.claw.x += Math.sign(homeCenterX - this.claw.x) * step;
        this.claw.openFactor = Math.min(1.0, this.claw.openFactor + safeDt * 3);
      }
    }
  }

  render(ctx) {
    if (!ctx) return;
    const w = this.width;
    const h = this.height;
    const layout = this.getLayout();

    ctx.save();
    if (this.shakeTimer > 0) {
      const mag = (this.shakeTimer / 0.25) * 9;
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }

    // 1. Left & Right Side Margin Trophy Shelves (caught dolls displayed cleanly!)
    this._renderMarginShelves(ctx, layout);

    // 2. Centered Compact Arcade Cabinet Backdrop
    this._renderCabinet(ctx, w, h, layout);

    // 3. Vertical Aim Guide Line while AIMING
    if (this.clawState === ClawState.AIMING) {
      const { doll, coverage } = this._pickTargetDoll(this.claw.x, layout.pitFloorY - 40);
      const hasGoodCoverage = doll && coverage >= MIN_DOLL_COVERAGE;
      ctx.save();
      ctx.setLineDash([7, 7]);
      ctx.lineWidth = hasGoodCoverage ? 3 : 2;
      ctx.strokeStyle = hasGoodCoverage ? 'rgba(74, 222, 128, 0.85)' : 'rgba(248, 250, 252, 0.35)';
      ctx.beginPath();
      ctx.moveTo(this.claw.x, this.claw.y + 62);
      ctx.lineTo(this.claw.x, layout.pitFloorY - 10);
      ctx.stroke();

      if (doll && coverage > 0.05) {
        ctx.setLineDash([]);
        ctx.font = '800 13px system-ui, sans-serif';
        ctx.textAlign = 'center';
        const pct = Math.round(coverage * 100);
        const label = hasGoodCoverage ? `✅ 포획 ${pct}% (50% 성공!)` : `⚠️ 접촉 ${pct}% (55% 이상 필요)`;
        ctx.fillStyle = hasGoodCoverage ? '#4ade80' : '#fbbf24';
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
        ctx.lineWidth = 3.5;
        ctx.strokeText(label, this.claw.x, this.claw.y + 88);
        ctx.fillText(label, this.claw.x, this.claw.y + 88);
      }
      ctx.restore();
    }

    // 4. Dolls in Pit (sorted back-to-front by Y)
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

    // 6. Dolls dropping down the prize chute
    for (const cd of this.chuteDolls) {
      this._renderDoll(ctx, cd.doll, cd.x, cd.y, cd.angle, 1.0);
    }

    // 7. Large Detailed Mechanical 3-Prong Claw Assembly
    this._renderClawAssembly(ctx, layout);

    // 8. Chute glass partition wall & front glass highlight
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
    // Draw subtle shelf backboards on Left & Right margins
    const drawSideShelfPanel = (leftX, width, title) => {
      if (width < 90) return;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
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

      // Horizontal display ledge bars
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

    // Render each caught doll nicely on its alternating Left/Right shelf slot
    this.caughtDolls.forEach((doll, idx) => {
      const slot = this.getShelfSlotPosition(idx, layout);
      const pop = doll.caughtAnim ? 1 + Math.sin(doll.caughtAnim * Math.PI) * 0.32 : 1;
      const scale = 0.72 * pop;
      this._renderDoll(ctx, doll, slot.x, slot.y, 0, scale);
    });

    ctx.restore();
  }

  _renderCabinet(ctx, w, h, layout) {
    const bgGrad = ctx.createLinearGradient(0, layout.cabTop, 0, layout.cabBottom);
    bgGrad.addColorStop(0, 'rgba(30, 27, 75, 0.72)');
    bgGrad.addColorStop(0.55, 'rgba(49, 46, 129, 0.62)');
    bgGrad.addColorStop(1, 'rgba(15, 23, 42, 0.85)');

    ctx.save();
    ctx.fillStyle = bgGrad;
    ctx.strokeStyle = '#f472b6';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(layout.cabLeft, layout.cabTop, layout.cabWidth, layout.cabBottom - layout.cabTop, 22);
    ctx.fill();
    ctx.stroke();

    // Marquee bulbs
    const dotCount = 10;
    const span = layout.cabWidth - 44;
    for (let i = 0; i <= dotCount; i++) {
      const lx = layout.cabLeft + 22 + (span * i) / dotCount;
      const ly = layout.cabTop + 18;
      const on = (i + Math.floor(this.elapsedTime * 4)) % 2 === 0;
      ctx.fillStyle = on ? '#fde047' : '#f472b6';
      ctx.beginPath();
      ctx.arc(lx, ly, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Left Prize Chute Drop Box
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

    // Pit Floor Cushion
    ctx.fillStyle = 'rgba(236, 72, 153, 0.24)';
    ctx.beginPath();
    ctx.roundRect(layout.pitLeft - 4, layout.pitFloorY - 8, layout.pitRight - layout.pitLeft + 8, 28, 10);
    ctx.fill();
    ctx.restore();
  }

  /**
   * Renders an enlarged, high-detail articulated 3-prong mechanical claw.
   */
  _renderClawAssembly(ctx, layout) {
    ctx.save();

    // Twin overhead steel rail bars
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

    // Heavy motorized gantry trolley
    ctx.fillStyle = '#e11d48';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(this.claw.x - 38, layout.railY - 16, 76, 30, 9);
    ctx.fill();
    ctx.stroke();

    // Trolley pulley bolts
    [-20, 20].forEach((bx) => {
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(this.claw.x + bx, layout.railY - 1, 5, 0, Math.PI * 2);
      ctx.fill();
    });

    // Braided Steel Cable + coiled cord accent
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.moveTo(this.claw.x, layout.railY + 14);
    ctx.lineTo(this.claw.x, this.claw.y - 26);
    ctx.stroke();

    // Transform into swinging claw local frame
    ctx.translate(this.claw.x, this.claw.y);
    ctx.rotate(this.claw.swingAngle);

    // Hydraulic Cylinder Tower & Spring Collar
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-14, -34, 28, 22, 6);
    ctx.fill();
    ctx.stroke();

    // Piston status LED strip
    const isWorking = this.clawState !== ClawState.AIMING;
    ctx.fillStyle = this.claw.heldDoll ? '#4ade80' : isWorking ? '#f472b6' : '#38bdf8';
    ctx.beginPath();
    ctx.roundRect(-9, -29, 18, 6, 3);
    ctx.fill();

    // Upper linkage bell dome
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-24, -14, 48, 22, 9);
    ctx.fill();
    ctx.stroke();

    // Background 3rd depth prong (for 3-claw arcade depth)
    const spreadRad = 0.24 + this.claw.openFactor * 0.60;
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.lineTo(0, 32 + (1 - this.claw.openFactor) * 14);
    ctx.lineTo(0, 56);
    ctx.stroke();

    // Enlarged Left & Right Articulated Double-Link Hydraulic Prongs
    [-1, 1].forEach((side) => {
      ctx.save();
      ctx.translate(side * 16, 4);
      ctx.rotate(side * spreadRad);

      // Upper actuator strut (red mechanical bar)
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(side * 24, 26);
      ctx.stroke();

      // Chrome outer claw blade + elbow joint + inward curved tip
      ctx.strokeStyle = '#f1f5f9';
      ctx.lineWidth = 8.5;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(side * 2, 2);
      ctx.lineTo(side * 30, 32);
      ctx.lineTo(side * 10, 68);
      ctx.stroke();

      // Inner dark outline for metallic depth
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Elbow pivot rivet
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(side * 30, 32, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Rubber grip teeth pads along lower inner blade
      ctx.fillStyle = '#e11d48';
      ctx.beginPath();
      ctx.arc(side * 19, 51, 4.5, 0, Math.PI * 2);
      ctx.arc(side * 10, 68, 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    });

    // Central Mechanical Gear Hub
    ctx.fillStyle = '#f59e0b';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 4, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 4, 5.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  _renderFrontTrim(ctx, layout) {
    ctx.save();
    // Acrylic chute divider glass edge
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(layout.dividerX, layout.dividerTopY);
    ctx.lineTo(layout.dividerX, layout.cabBottom - 12);
    ctx.stroke();

    // Subtle glass reflection streak
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 24;
    ctx.beginPath();
    ctx.moveTo(layout.cabLeft + 80, layout.cabTop + 20);
    ctx.lineTo(layout.cabLeft + 210, layout.cabBottom - 20);
    ctx.stroke();
    ctx.restore();
  }

  _renderDoll(ctx, doll, x, y, tilt = 0, scale = 1.0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    if (scale !== 1.0) ctx.scale(scale, scale);

    const rx = doll.radiusX;
    const ry = doll.radiusY;

    // Soft drop shadow
    ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.beginPath();
    ctx.ellipse(0, ry * 0.85, rx * 0.85, ry * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();

    // Distinct silhouette ears/horns/tentacles per doll kind
    if (doll.kind === 'BUNNY') {
      [-1, 1].forEach((side) => {
        ctx.fillStyle = doll.bodyColor;
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(side * rx * 0.44, -ry * 0.82, rx * 0.24, ry * 0.42, side * 0.12, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
    } else if (doll.kind === 'BEAR' || doll.kind === 'PANDA') {
      [-1, 1].forEach((side) => {
        ctx.fillStyle = doll.kind === 'PANDA' ? doll.accentColor : doll.bodyColor;
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(side * rx * 0.65, -ry * 0.68, rx * 0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
    } else if (doll.kind === 'CAT' || doll.kind === 'FOX') {
      [-1, 1].forEach((side) => {
        ctx.fillStyle = doll.bodyColor;
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(side * rx * 0.22, -ry * 0.68);
        ctx.lineTo(side * rx * 0.82, -ry * 1.12);
        ctx.lineTo(side * rx * 0.82, -ry * 0.35);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      });
    } else if (doll.kind === 'UNICORN') {
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#ca8a04';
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
        ctx.arc(side * rx * 0.45, -ry * 0.78, rx * 0.28, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
    } else if (doll.kind === 'DINO') {
      ctx.fillStyle = '#facc15';
      for (let k = -1; k <= 1; k++) {
        ctx.beginPath();
        ctx.arc(k * rx * 0.36, -ry * 0.88, rx * 0.18, Math.PI, 0);
        ctx.fill();
      }
    }

    // Main Plush Body
    ctx.fillStyle = doll.bodyColor;
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry * 0.86, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Belly patch
    ctx.fillStyle = doll.accentColor;
    ctx.beginPath();
    ctx.ellipse(0, ry * 0.25, rx * 0.56, ry * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();

    // Panda eye patches
    if (doll.kind === 'PANDA') {
      ctx.fillStyle = '#1e293b';
      [-1, 1].forEach((side) => {
        ctx.beginPath();
        ctx.ellipse(side * rx * 0.34, -ry * 0.18, rx * 0.18, ry * 0.16, side * 0.25, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // Kawaii Eyes
    ctx.fillStyle = doll.kind === 'PANDA' ? '#ffffff' : '#0f172a';
    const eyeY = doll.kind === 'FROG' ? -ry * 0.78 : -ry * 0.18;
    const eyeSpread = doll.kind === 'FROG' ? rx * 0.45 : rx * 0.32;
    [-1, 1].forEach((side) => {
      ctx.beginPath();
      ctx.arc(side * eyeSpread, eyeY, Math.max(3, rx * 0.1), 0, Math.PI * 2);
      ctx.fill();
    });

    // Rosy Cheeks
    ctx.fillStyle = doll.cheekColor;
    ctx.globalAlpha = 0.65;
    [-1, 1].forEach((side) => {
      ctx.beginPath();
      ctx.ellipse(side * rx * 0.52, ry * 0.02, rx * 0.14, ry * 0.09, 0, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;

    // Cute Smile / Beak
    if (doll.kind === 'CHICK' || doll.kind === 'PENGUIN') {
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(-5, -ry * 0.04);
      ctx.lineTo(5, -ry * 0.04);
      ctx.lineTo(0, ry * 0.12);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, -ry * 0.02, rx * 0.16, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }

    // Points badge pill
    ctx.font = '900 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
    ctx.beginPath();
    ctx.roundRect(-22, ry * 0.52, 44, 16, 6);
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.fillText(`+${doll.points}`, 0, ry * 0.63 + 2);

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

    ctx.font = '800 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
    const statusTxt =
      this.clawState === ClawState.AIMING
        ? '🙂 머리: 좌우 이동 · 🙌 양팔 벌리기: 하강!'
        : '🏗️ 물리 집게 작동 중... (50% 잡기 · 30% 낙하)';
    ctx.strokeText(statusTxt, barX + barW + 12, barY + 12);
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(statusTxt, barX + barW + 12, barY + 12);

    ctx.textAlign = 'right';
    ctx.font = '900 15px system-ui, sans-serif';
    const rightTxt = `🧸 획득 ${this.caughtCount}`;
    ctx.strokeText(rightTxt, layout.cabRight - 14, barY + 12);
    ctx.fillStyle = '#fde047';
    ctx.fillText(rightTxt, layout.cabRight - 14, barY + 12);

    ctx.restore();
  }
}
