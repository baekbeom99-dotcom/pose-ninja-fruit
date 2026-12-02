/**
 * Claw Machine Mode Core Engine ("🧸 인형뽑기")
 *
 * Controls:
 *   - Head X coordinate steers the overhead crane cart left/right while AIMING
 *   - Spreading both arms wide triggers the claw descent (mouse/touch/Space fallback supported)
 *
 * Mechanics:
 *   - Variety of plush dolls with distinct sizes, silhouettes, and point values
 *   - Coverage Gate: claw must overlap at least 55% (MIN_DOLL_COVERAGE) of a doll to attempt grabbing
 *   - Grab Success Probability: 50% (GRAB_SUCCESS_PROB) upon valid grab contact
 *   - Mid-Carry Drop Probability: 30% (MID_MOVE_DROP_PROB) of dropping the carried doll while moving to chute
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
export const CLAW_GRIP_HALF_WIDTH = 44;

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
 * Computes how much of a doll is encompassed by the claw grip [clawX - halfW, clawX + halfW]
 * and vertical reach down to the doll center.
 * Returns normalized coverage in [0, 1].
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
  const topTouchY = doll.y - doll.radiusY * 1.15;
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

  // Require arms significantly wider than shoulder width and reasonably open horizontally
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
    this.fallingDolls = [];
    this.particles = [];
    this.floatingTexts = [];

    this.claw = {
      x: width * 0.55,
      targetX: width * 0.55,
      y: 120,
      openFactor: 1.0, // 1 = open prongs, 0 = closed prongs
      swingAngle: 0,
      heldDoll: null,
      grabSuccess: false,
      dropTriggeredMidway: false,
      willDropMidway: false,
      midDropProgress: 0.5,
      moveStartX: width * 0.55,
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

  getLayout() {
    const w = this.width;
    const h = this.height;
    const cabMarginX = Math.max(48, w * 0.07);
    const cabLeft = cabMarginX;
    const cabRight = w - cabMarginX;
    const cabTop = 74;
    const cabBottom = h - 30;
    const railY = cabTop + 50;
    const chuteWidth = clamp((cabRight - cabLeft) * 0.17, 130, 210);
    const chuteCenterX = cabLeft + chuteWidth * 0.5 + 10;
    const pitLeft = cabLeft + chuteWidth + 24;
    const pitRight = cabRight - 22;
    const pitFloorY = cabBottom - 36;
    const clawHomeY = railY + 46;

    return {
      cabLeft,
      cabRight,
      cabTop,
      cabBottom,
      railY,
      chuteWidth,
      chuteCenterX,
      pitLeft,
      pitRight,
      pitFloorY,
      clawHomeY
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
      d.x = nextLayout.pitLeft + rel * newSpan;
      d.y = nextLayout.pitFloorY - d.radiusY * (d.rowOffset || 0.9);
    }
  }

  reset() {
    this.score = 0;
    this.lives = this.maxLives;
    this.caughtCount = 0;
    this.attemptCount = 0;
    this.elapsedTime = 0;
    this.caughtDolls = [];
    this.fallingDolls = [];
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
      grabSuccess: false,
      dropTriggeredMidway: false,
      willDropMidway: false,
      midDropProgress: 0.5,
      moveStartX: layout.pitLeft,
      stateTimer: 0
    };

    this._populatePit();

    if (this.ui) {
      this.ui.updateScores(0, 0, false);
      this.ui.updateLives(this.lives, this.maxLives);
    }
  }

  _populatePit(count = 11) {
    this.dolls = [];
    const layout = this.getLayout();
    const usableW = Math.max(200, layout.pitRight - layout.pitLeft - 72);
    const step = usableW / Math.max(1, count - 1);

    // Shuffle a wide assortment of small, medium, and large dolls
    const pool = [...CLAW_DOLL_TYPES];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }

    for (let i = 0; i < count; i++) {
      const spec = pool[i % pool.length];
      const jitterX = (this.rng() - 0.5) * Math.min(22, step * 0.35);
      const x = clamp(layout.pitLeft + 36 + i * step + jitterX, layout.pitLeft + spec.radiusX + 4, layout.pitRight - spec.radiusX - 4);
      // Stagger foreground & background rows slightly for realistic arcade pile depth
      const rowOffset = i % 2 === 0 ? 0.92 : 1.18;
      const y = layout.pitFloorY - spec.radiusY * rowOffset;
      this.dolls.push({
        id: `${spec.id}_${i}_${Math.floor(this.rng() * 10000)}`,
        ...spec,
        x,
        y,
        rowOffset,
        tilt: (this.rng() - 0.5) * 0.22
      });
    }
    // Sort back-to-front so front row draws over back row
    this.dolls.sort((a, b) => a.y - b.y);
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
    this._spawnFloatingText('⬇️ 하강!', this.claw.x, this.claw.y + 42, '#38bdf8', 1.1);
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
    // Amplify head movement smoothly around center so slight head leans sweep full pit width
    return clamp(0.5 + (rawMirrored - 0.5) * 1.85, 0, 1);
  }

  _pickTargetDoll(clawX, clawY) {
    let bestDoll = null;
    let bestCoverage = 0;

    for (const doll of this.dolls) {
      const cov = computeDollCoverage(clawX, clawY, doll);
      if (cov > bestCoverage) {
        bestCoverage = cov;
        bestDoll = doll;
      }
    }

    return { doll: bestDoll, coverage: bestCoverage };
  }

  _consumeLifeWithMessage(msg, x, y, color = '#f87171') {
    this.lives = Math.max(0, this.lives - 1);
    this.onLivesChanged(this.lives);
    this.shakeTimer = 0.25;
    if (this.ui) {
      this.ui.updateLives(this.lives, this.maxLives);
    }
    this._spawnFloatingText(msg, x, y, color, 1.18);
    if (this.sound && typeof this.sound.playClawSlip === 'function') {
      this.sound.playClawSlip();
    }
    if (this.lives <= 0) {
      this.state = 'GAMEOVER';
      this.onGameOver();
    }
  }

  _resolveGrabAtBottom() {
    const { doll, coverage } = this._pickTargetDoll(this.claw.x, this.claw.y + 18);

    if (!doll || coverage < MIN_DOLL_COVERAGE) {
      // Did not cover enough of any doll!
      const tip =
        doll && coverage > 0.08
          ? `😅 닿긴 했는데 부족! (${Math.round(coverage * 100)}% < ${Math.round(MIN_DOLL_COVERAGE * 100)}%)`
          : '💨 허공을 집었어요!';
      this._consumeLifeWithMessage(tip, this.claw.x, this.claw.y - 18, '#94a3b8');
      this.claw.grabSuccess = false;
      this.clawState = ClawState.CARRY_UP;
      return;
    }

    // Covered >= MIN_DOLL_COVERAGE! Now roll the 50% grab success probability
    if (this.rng() < GRAB_SUCCESS_PROB) {
      // Grabbed! Remove doll from pit and carry up
      const idx = this.dolls.indexOf(doll);
      if (idx !== -1) this.dolls.splice(idx, 1);
      this.claw.heldDoll = doll;
      this.claw.grabSuccess = true;
      this._spawnBurst(doll.x, doll.y, doll.bodyColor, 10, 140);
      this._spawnFloatingText('✊ 잡았다!!', this.claw.x, this.claw.y - 34, '#4ade80', 1.25);
      if (this.sound && typeof this.sound.playClawGrab === 'function') {
        this.sound.playClawGrab();
      }
    } else {
      // 50% miss: slipped right out of the claw prongs!
      this.claw.grabSuccess = false;
      doll.tilt = (this.rng() - 0.5) * 0.45;
      this._consumeLifeWithMessage('💦 앗! 힘이 약해 미끄러졌다!', this.claw.x, this.claw.y - 28, '#fbbf24');
    }

    this.clawState = ClawState.CARRY_UP;
  }

  _dropHeldDollIntoPit(isMidwayDrop = false) {
    const doll = this.claw.heldDoll;
    if (!doll) return;
    this.claw.heldDoll = null;
    const layout = this.getLayout();
    const targetFloorY = layout.pitFloorY - doll.radiusY * (doll.rowOffset || 0.95);
    const landedX = clamp(this.claw.x, layout.pitLeft + doll.radiusX + 4, layout.pitRight - doll.radiusX - 4);

    this.fallingDolls.push({
      doll,
      x: this.claw.x,
      y: this.claw.y + 38,
      vx: isMidwayDrop ? (landedX - this.claw.x) * 1.4 : 0,
      vy: 40,
      targetFloorY,
      toChute: false
    });
  }

  _releaseDollToChute() {
    const doll = this.claw.heldDoll;
    if (!doll) return;
    this.claw.heldDoll = null;
    const layout = this.getLayout();

    this.fallingDolls.push({
      doll,
      x: layout.chuteCenterX,
      y: this.claw.y + 38,
      vx: 0,
      vy: 80,
      targetFloorY: layout.cabBottom + 40,
      toChute: true
    });
  }

  _awardCaughtDoll(doll) {
    this.caughtCount++;
    this.caughtDolls.push(doll);
    this.score += doll.points;
    this.onScore(this.score);
    if (this.ui) {
      this.ui.updateScores(this.score, 0, false);
    }

    const layout = this.getLayout();
    this._spawnBurst(layout.chuteCenterX, layout.pitFloorY - 40, doll.bodyColor, 18, 220);
    this._spawnFloatingText(
      `🎉 ${doll.name} 뽑기 성공! +${doll.points}`,
      layout.chuteCenterX + 80,
      layout.pitFloorY - 90,
      '#fde047',
      1.35
    );
    if (this.sound && typeof this.sound.playClawWin === 'function') {
      this.sound.playClawWin();
    }

    if (this.dolls.length <= 4) {
      this._populatePit(11);
      this._spawnFloatingText('🧸 새 인형 보충 완료!', this.width * 0.55, layout.railY + 95, '#38bdf8', 1.15);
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
      x: clamp(x, 120, Math.max(140, this.width - 120)),
      y,
      color,
      scale,
      life: 1.25,
      maxLife: 1.25
    });
  }

  _updateEffects(dt) {
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);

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

    const layout = this.getLayout();
    for (let i = this.fallingDolls.length - 1; i >= 0; i--) {
      const fd = this.fallingDolls[i];
      fd.vy += 980 * dt;
      fd.x += fd.vx * dt;
      fd.y += fd.vy * dt;

      if (fd.y >= fd.targetFloorY) {
        if (fd.toChute) {
          this._awardCaughtDoll(fd.doll);
        } else {
          fd.doll.x = clamp(fd.x, layout.pitLeft + fd.doll.radiusX + 4, layout.pitRight - fd.doll.radiusX - 4);
          fd.doll.y = fd.targetFloorY;
          this.dolls.push(fd.doll);
          this.dolls.sort((a, b) => a.y - b.y);
        }
        this.fallingDolls.splice(i, 1);
      }
    }
  }

  update(dt, currentTime, poses = null, fallbackHeadPose = null, mirror = true) {
    const safeDt = clamp(dt || 0, 0, 0.1);
    this._updateEffects(safeDt);

    if (this.state !== 'PLAYING') return;

    this.elapsedTime += safeDt;
    const layout = this.getLayout();

    // Update arm-spread detector regardless of sub-state so player sees meter & arm reset
    const lm = poses && poses.length > 0 ? poses[0] : null;
    const armCheck = checkArmsSpread(lm);
    this.armSpreadRatio = armCheck.ratio;
    if (!armCheck.spread) {
      this.armSpreadHold = Math.max(0, this.armSpreadHold - safeDt * 3);
      this.armDropArmed = true;
    }

    // State machine
    if (this.clawState === ClawState.AIMING) {
      this.claw.y = layout.clawHomeY;
      this.claw.openFactor = Math.min(1, this.claw.openFactor + safeDt * 4);

      const headNormX = this._extractHeadNormX(poses, fallbackHeadPose, mirror);
      if (headNormX != null) {
        this.claw.targetX = layout.pitLeft + 24 + headNormX * Math.max(40, layout.pitRight - layout.pitLeft - 48);
      } else if (this.pointerX != null) {
        this.claw.targetX = this.pointerX;
      }

      const prevX = this.claw.x;
      this.claw.x += (this.claw.targetX - this.claw.x) * Math.min(1, safeDt * 12);
      const vx = (this.claw.x - prevX) / Math.max(0.001, safeDt);
      this.claw.swingAngle = clamp(-vx * 0.0005, -0.22, 0.22);

      // Spread arms wide -> trigger drop!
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
      const descentSpeed = 310;
      this.claw.y += descentSpeed * safeDt;

      // Determine landing depth: hit top/center of aligned doll or pit floor
      let targetStopY = layout.pitFloorY - 24;
      for (const d of this.dolls) {
        if (Math.abs(this.claw.x - d.x) <= d.radiusX + CLAW_GRIP_HALF_WIDTH * 0.8) {
          const touchStop = Math.min(targetStopY, d.y + 4);
          if (touchStop < targetStopY) targetStopY = touchStop;
        }
      }

      if (this.claw.y >= targetStopY) {
        this.claw.y = targetStopY;
        this.clawState = ClawState.GRABBING;
        this.claw.stateTimer = 0;
      }
    } else if (this.clawState === ClawState.GRABBING) {
      this.claw.stateTimer += safeDt;
      this.claw.openFactor = Math.max(0.18, 1.0 - (this.claw.stateTimer / 0.34) * 0.82);
      if (this.claw.stateTimer >= 0.34) {
        this._resolveGrabAtBottom();
      }
    } else if (this.clawState === ClawState.CARRY_UP) {
      const ascendSpeed = 240;
      this.claw.y -= ascendSpeed * safeDt;
      if (this.claw.y <= layout.clawHomeY) {
        this.claw.y = layout.clawHomeY;
        if (this.claw.heldDoll) {
          this.clawState = ClawState.CARRY_MOVE;
          this.claw.moveStartX = this.claw.x;
          this.claw.dropTriggeredMidway = false;
          // 30% chance to drop during horizontal carry move!
          this.claw.willDropMidway = this.rng() < MID_MOVE_DROP_PROB;
          this.claw.midDropProgress = 0.25 + this.rng() * 0.45;
        } else {
          this.clawState = ClawState.RETURNING;
          this.claw.stateTimer = 0;
        }
      }
    } else if (this.clawState === ClawState.CARRY_MOVE) {
      const moveSpeed = 235;
      const distTotal = Math.max(1, this.claw.moveStartX - layout.chuteCenterX);
      const dx = -moveSpeed * safeDt;
      this.claw.x = Math.max(layout.chuteCenterX, this.claw.x + dx);
      this.claw.swingAngle = 0.14 + Math.sin(this.elapsedTime * 16) * (this.claw.willDropMidway ? 0.09 : 0.02);

      const progress = clamp((this.claw.moveStartX - this.claw.x) / distTotal, 0, 1);

      if (
        this.claw.willDropMidway &&
        !this.claw.dropTriggeredMidway &&
        this.claw.heldDoll &&
        progress >= this.claw.midDropProgress
      ) {
        this.claw.dropTriggeredMidway = true;
        this.claw.openFactor = 0.72;
        this._dropHeldDollIntoPit(true);
        this._consumeLifeWithMessage('😱 으악! 옮기다 놓쳤다!', this.claw.x, this.claw.y + 68, '#fb7185');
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
      const step = 360 * safeDt;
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

    // 1. Arcade Cabinet Backdrop
    this._renderCabinet(ctx, w, h, layout);

    // 2. Vertical Drop Aim Guide Line while AIMING
    if (this.clawState === ClawState.AIMING) {
      const { doll, coverage } = this._pickTargetDoll(this.claw.x, layout.pitFloorY);
      const hasGoodCoverage = doll && coverage >= MIN_DOLL_COVERAGE;
      ctx.save();
      ctx.setLineDash([7, 7]);
      ctx.lineWidth = hasGoodCoverage ? 3 : 2;
      ctx.strokeStyle = hasGoodCoverage ? 'rgba(74, 222, 128, 0.85)' : 'rgba(248, 250, 252, 0.35)';
      ctx.beginPath();
      ctx.moveTo(this.claw.x, this.claw.y + 38);
      ctx.lineTo(this.claw.x, layout.pitFloorY - 12);
      ctx.stroke();

      if (doll && coverage > 0.05) {
        ctx.setLineDash([]);
        ctx.font = '800 13px system-ui, sans-serif';
        ctx.textAlign = 'center';
        const pct = Math.round(coverage * 100);
        const label = hasGoodCoverage ? `✅ 포획 범위 ${pct}% (50% 확률!)` : `⚠️ 접촉 ${pct}% (55% 이상 필요)`;
        ctx.fillStyle = hasGoodCoverage ? '#4ade80' : '#fbbf24';
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
        ctx.lineWidth = 3.5;
        ctx.strokeText(label, this.claw.x, this.claw.y + 72);
        ctx.fillText(label, this.claw.x, this.claw.y + 72);
      }
      ctx.restore();
    }

    // 3. Dolls in Pit
    for (const doll of this.dolls) {
      this._renderDoll(ctx, doll, doll.x, doll.y, doll.tilt || 0);
    }

    // 4. Held Doll on Claw
    if (this.claw.heldDoll) {
      this._renderDoll(ctx, this.claw.heldDoll, this.claw.x, this.claw.y + 42, this.claw.swingAngle * 1.4);
    }

    // 5. Falling Dolls (midway drop or chute drop)
    for (const fd of this.fallingDolls) {
      this._renderDoll(ctx, fd.doll, fd.x, fd.y, fd.toChute ? 0.1 : -0.2);
    }

    // 6. Overhead Rail & 3-Prong Mechanical Claw
    this._renderClawAssembly(ctx, layout);

    // 7. Front Chute Glass Rim + Pit Trim (renders slightly over doll feet for depth)
    this._renderFrontTrim(ctx, layout);

    // 8. Particles & Floating Popups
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
      ctx.font = `900 ${Math.round(21 * ft.scale)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    // 9. Bottom HUD: Arm Spread Meter + Collected Dolls Count
    this._renderHUD(ctx, w, h, layout);

    ctx.restore();
  }

  _renderCabinet(ctx, w, h, layout) {
    // Semi-transparent arcade cabinet backdrop so subtle webcam silhouette remains visible
    const bgGrad = ctx.createLinearGradient(0, layout.cabTop, 0, layout.cabBottom);
    bgGrad.addColorStop(0, 'rgba(30, 27, 75, 0.72)');
    bgGrad.addColorStop(0.55, 'rgba(49, 46, 129, 0.62)');
    bgGrad.addColorStop(1, 'rgba(15, 23, 42, 0.85)');

    ctx.save();
    ctx.fillStyle = bgGrad;
    ctx.strokeStyle = '#f472b6';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(layout.cabLeft, layout.cabTop, layout.cabRight - layout.cabLeft, layout.cabBottom - layout.cabTop, 22);
    ctx.fill();
    ctx.stroke();

    // Neon inner marquee lights along top rail
    const dotCount = 14;
    const span = layout.cabRight - layout.cabLeft - 48;
    for (let i = 0; i <= dotCount; i++) {
      const lx = layout.cabLeft + 24 + (span * i) / dotCount;
      const ly = layout.cabTop + 18;
      const on = (i + Math.floor(this.elapsedTime * 4)) % 2 === 0;
      ctx.fillStyle = on ? '#fde047' : '#f472b6';
      ctx.beginPath();
      ctx.arc(lx, ly, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Prize Chute (Drop Zone) on the left side
    const chuteLeft = layout.cabLeft + 14;
    const chuteTop = layout.pitFloorY - 92;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(chuteLeft, chuteTop, layout.chuteWidth - 8, layout.cabBottom - chuteTop - 16, 14);
    ctx.fill();
    ctx.stroke();

    ctx.font = '900 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#38bdf8';
    ctx.fillText('🎁 PRIZE OUT', layout.chuteCenterX, chuteTop + 26);

    // Pit floor surface
    ctx.fillStyle = 'rgba(236, 72, 153, 0.22)';
    ctx.beginPath();
    ctx.roundRect(layout.pitLeft - 6, layout.pitFloorY - 8, layout.pitRight - layout.pitLeft + 12, 34, 10);
    ctx.fill();
    ctx.restore();
  }

  _renderClawAssembly(ctx, layout) {
    ctx.save();
    // Horizontal rail bar
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(layout.cabLeft + 16, layout.railY);
    ctx.lineTo(layout.cabRight - 16, layout.railY);
    ctx.stroke();

    // Moving gantry trolley on rail
    ctx.fillStyle = '#f43f5e';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(this.claw.x - 28, layout.railY - 14, 56, 26, 8);
    ctx.fill();
    ctx.stroke();

    // Vertical cable from trolley down to claw head
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(this.claw.x, layout.railY + 12);
    ctx.lineTo(this.claw.x, this.claw.y - 10);
    ctx.stroke();

    // Claw Head + Articulated Prongs
    ctx.translate(this.claw.x, this.claw.y);
    ctx.rotate(this.claw.swingAngle);

    // Metallic hub
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Left & Right articulated claw prongs
    const spreadRad = 0.26 + this.claw.openFactor * 0.58;
    [-1, 1].forEach((side) => {
      ctx.save();
      ctx.rotate(side * spreadRad);
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(side * 6, 4);
      ctx.lineTo(side * 26, 26);
      ctx.lineTo(side * 10, 48);
      ctx.stroke();

      // Tip pad
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.arc(side * 10, 48, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    ctx.restore();
  }

  _renderFrontTrim(ctx, layout) {
    ctx.save();
    // Diagonal subtle glass reflection streak
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 28;
    ctx.beginPath();
    ctx.moveTo(layout.cabLeft + 140, layout.cabTop + 20);
    ctx.lineTo(layout.cabLeft + 320, layout.cabBottom - 20);
    ctx.stroke();
    ctx.restore();
  }

  _renderDoll(ctx, doll, x, y, tilt = 0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);

    const rx = doll.radiusX;
    const ry = doll.radiusY;

    // Soft drop shadow
    ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.beginPath();
    ctx.ellipse(0, ry * 0.85, rx * 0.85, ry * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();

    // Distinct ears/horns/tentacles silhouette per doll kind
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
      // Golden unicorn horn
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
      // Back spikes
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

    // Points tag pill below/over feet so player knows reward size
    ctx.font = '900 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.beginPath();
    ctx.roundRect(-22, ry * 0.52, 44, 16, 6);
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.fillText(`+${doll.points}`, 0, ry * 0.63 + 2);

    ctx.restore();
  }

  _renderHUD(ctx, w, h, layout) {
    ctx.save();
    // Arm Spread Trigger Bar (Bottom Left)
    const barW = 200;
    const barH = 14;
    const barX = layout.cabLeft + 18;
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
        ? '🙂 머리: 좌우 이동 · 🙌 양팔 벌리기(클릭/Space): 하강!'
        : '🏗️ 집게 작동 중... (잡기 50% · 이동 낙하 30%)';
    ctx.strokeText(statusTxt, barX + barW + 14, barY + 12);
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(statusTxt, barX + barW + 14, barY + 12);

    // Collected dolls counter bottom right
    ctx.textAlign = 'right';
    ctx.font = '900 16px system-ui, sans-serif';
    const rightTxt = `🧸 획득 ${this.caughtCount}`;
    ctx.strokeText(rightTxt, layout.cabRight - 16, barY + 12);
    ctx.fillStyle = '#fde047';
    ctx.fillText(rightTxt, layout.cabRight - 16, barY + 12);

    ctx.restore();
  }
}
