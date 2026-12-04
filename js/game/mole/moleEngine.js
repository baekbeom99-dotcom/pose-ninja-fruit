/**
 * Whack-A-Mole Mode Core Engine ("🔨 두더지 잡기")
 *
 * Progression & Controls:
 *   - Starts at 4 holes (2x2) and expands slowly every 12 whacks (HOLE_EXPAND_INTERVAL = 12) up to 9 holes (3x3)
 *   - MediaPipe Pose tracks both hands (Left & Right toy mallets) in mirrored coordinates
 *   - Regular holes: downward smash motion (vy >= 165) or click/touch/keys 1-9 bonks popped moles
 *   - Giant Center Shield Boss: rises large in screen center; hold mallet over the boss and wave/swing
 *     rapidly (every swing stroke counted directly!) to shatter its shield!
 *   - Decoy Bomb: unmistakable black bomb body wearing a brown mole-face hat on top — DO NOT HIT!
 */

import { soundManager } from '../../audio/soundManager.js';

export const MoleKind = {
  NORMAL: 'NORMAL',
  GOLDEN: 'GOLDEN',
  HELMET: 'HELMET',
  SHIELD_BOSS: 'SHIELD_BOSS',
  HEAL: 'HEAL',
  BOMB: 'BOMB',
  DECOY_BOMB: 'DECOY_BOMB',
  TWIN: 'TWIN',
  TRICKSTER: 'TRICKSTER',
  ICE: 'ICE',
  GIANT_HAMMER: 'GIANT_HAMMER'
};

export const INITIAL_HOLE_COUNT = 4;
export const MAX_HOLE_COUNT = 9;
export const HOLE_EXPAND_INTERVAL = 12; // Slowly expands 1 burrow per 12 whacks (12, 24, 36, 48, 60)
export const SHIELD_BOSS_HP = 10; // Number of hammer swings over center boss to shatter barrier
export const RUSH_WAVE_INTERVAL = 16; // First bonus Rush Wave at 16 whacks, then +20 whacks (16, 36, 56...)
export const RUSH_WAVE_DURATION = 7.0;
export const TWIN_SYNC_WINDOW = 0.65;
export const ICE_SLOW_DURATION = 5.0;
export const GIANT_HAMMER_DURATION = 6.0;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function isVisible(pt) {
  return pt && (pt.visibility === undefined || pt.visibility > 0.35);
}

export class MoleEngine {
  constructor(width = 1280, height = 720, ui = null, sound = null, rng = Math.random) {
    this.width = width;
    this.height = height;
    this.ui = ui;
    this.sound = sound || soundManager;
    this.rng = rng;

    this.state = 'IDLE'; // 'IDLE', 'PLAYING', 'GAMEOVER'
    this.score = 0;
    this.lives = 5;
    this.maxLives = 5;
    this.whackedCount = 0;
    this.activeHoleCount = INITIAL_HOLE_COUNT;
    this.combo = 0;
    this.feverTimer = 0;
    this.slowTimer = 0; // Ice Mole 5s slow motion buff
    this.giantHammerTimer = 0; // Giant Hammer 6s AoE & Bomb-deflect buff
    this.rushTimer = 0; // Bonus Rush Wave 7s bomb-free frenzy
    this.nextRushAtWhacks = RUSH_WAVE_INTERVAL;
    this.twinCounter = 0;
    this.elapsedTime = 0;
    this.spawnTimer = 0.6;
    this.nextBossAtWhacks = 8; // First mega boss wave around 8 whacks, then every ~14
    this.shakeTimer = 0;

    this.holes = [];
    this.boss = null; // Dedicated large center Shield Boss entity
    this.particles = [];
    this.floatingTexts = [];
    this.swingTrails = [];

    this.hammers = {
      LEFT: this._makeHammer(width * 0.32, height * 0.55),
      RIGHT: this._makeHammer(width * 0.68, height * 0.55)
    };

    this.pointerPos = null;

    this._cachedGradKey = '';
    this._cachedLawnGrad = null;
    this._cachedSkyGrad = null;

    this.onScore = () => {};
    this.onLivesChanged = () => {};
    this.onGameOver = () => {};

    this.reset();
  }

  _makeHammer(x, y) {
    return {
      x,
      y,
      prevX: x,
      prevY: y,
      vx: 0,
      vy: 0,
      active: false,
      swingTimer: 0,
      cooldown: 0,
      bossSwingDist: 0,
      bossCooldown: 0,
      lastSwingSignX: 0,
      lastSwingSignY: 0
    };
  }

  getHolePositions(count = this.activeHoleCount || INITIAL_HOLE_COUNT) {
    const w = this.width;
    const h = this.height;
    const safeCount = clamp(count, INITIAL_HOLE_COUNT, MAX_HOLE_COUNT);

    let rowsDistribution;
    if (safeCount <= 4) {
      rowsDistribution = [2, 2];
    } else if (safeCount === 5) {
      rowsDistribution = [2, 3];
    } else if (safeCount === 6) {
      rowsDistribution = [3, 3];
    } else if (safeCount === 7) {
      rowsDistribution = [2, 3, 2];
    } else if (safeCount === 8) {
      rowsDistribution = [3, 2, 3];
    } else {
      rowsDistribution = [3, 3, 3];
    }

    const numRows = rowsDistribution.length;
    const topY = numRows === 2 ? clamp(h * 0.45, 220, 335) : clamp(h * 0.37, 195, 275);
    const botY = clamp(h * 0.79, 390, h - 108);
    const rowSpan = Math.max(120, botY - topY);

    const holeRx = clamp(w * (numRows === 3 ? 0.056 : 0.066), 48, 82);
    const holeRy = holeRx * 0.38;

    const coords = [];
    let idx = 0;
    for (let r = 0; r < numRows; r++) {
      const colsInRow = rowsDistribution[r];
      const rowY = topY + (numRows === 1 ? 0 : (rowSpan * r) / (numRows - 1));
      const marginX = colsInRow === 2 ? Math.max(200, w * 0.30) : Math.max(150, w * 0.21);
      const usableW = Math.max(180, w - marginX * 2);

      for (let c = 0; c < colsInRow; c++) {
        if (idx >= safeCount) break;
        const x = colsInRow === 1 ? w * 0.5 : marginX + (usableW * c) / (colsInRow - 1);
        coords.push({
          index: idx,
          row: r,
          col: c,
          x,
          y: rowY,
          rx: holeRx,
          ry: holeRy
        });
        idx++;
      }
    }
    return coords;
  }

  _syncHoleLayouts() {
    const coords = this.getHolePositions(this.activeHoleCount);
    while (this.holes.length < coords.length) {
      const c = coords[this.holes.length];
      this.holes.push({ ...c, mole: null, spawnPopAnim: 1.0 });
    }
    for (let i = 0; i < coords.length; i++) {
      this.holes[i].index = coords[i].index;
      this.holes[i].row = coords[i].row;
      this.holes[i].col = coords[i].col;
      this.holes[i].x = coords[i].x;
      this.holes[i].y = coords[i].y;
      this.holes[i].rx = coords[i].rx;
      this.holes[i].ry = coords[i].ry;
    }
  }

  _checkHoleExpansion() {
    // Much gentler progression: +1 burrow every HOLE_EXPAND_INTERVAL (12) whacked moles
    const targetCount = Math.min(MAX_HOLE_COUNT, INITIAL_HOLE_COUNT + Math.floor(this.whackedCount / HOLE_EXPAND_INTERVAL));
    if (targetCount > this.activeHoleCount) {
      this.activeHoleCount = targetCount;
      this._syncHoleLayouts();
      const newest = this.holes[this.holes.length - 1];
      if (newest) {
        this._spawnBurst(newest.x, newest.y, '#4ade80', 16, 180);
      }
      this._spawnFloatingText(
        `🕳️ 새 두더지 굴 오픈! (${this.activeHoleCount}개 구멍!)`,
        this.width * 0.5,
        145,
        '#4ade80',
        1.3
      );
      if (this.sound && typeof this.sound.playMoleHoleExpand === 'function') {
        this.sound.playMoleHoleExpand();
      }
    }
  }

  resize(width, height) {
    this.width = width;
    this.height = height;
    this._cachedGradKey = '';
    this._syncHoleLayouts();
    if (this.boss) {
      this.boss.x = width * 0.5;
      this.boss.y = clamp(height * 0.58, 280, height - 160);
      this.boss.rx = clamp(width * 0.125, 108, 154);
    }
  }

  reset() {
    this.score = 0;
    this.lives = this.maxLives;
    this.whackedCount = 0;
    this.activeHoleCount = INITIAL_HOLE_COUNT;
    this.combo = 0;
    this.feverTimer = 0;
    this.slowTimer = 0;
    this.giantHammerTimer = 0;
    this.rushTimer = 0;
    this.nextRushAtWhacks = RUSH_WAVE_INTERVAL;
    this.twinCounter = 0;
    this.elapsedTime = 0;
    this.spawnTimer = 0.55;
    this.nextBossAtWhacks = 8;
    this.shakeTimer = 0;
    this.boss = null;
    this.particles = [];
    this.floatingTexts = [];
    this.swingTrails = [];
    this.pointerPos = null;

    this.hammers.LEFT = this._makeHammer(this.width * 0.32, this.height * 0.55);
    this.hammers.RIGHT = this._makeHammer(this.width * 0.68, this.height * 0.55);

    this.holes = [];
    this._syncHoleLayouts();

    if (this.ui) {
      this.ui.updateScores(0, 0, false);
      this.ui.updateLives(this.lives, this.maxLives);
    }
  }

  start() {
    this.reset();
    this.state = 'PLAYING';
  }

  stop() {
    this.state = 'IDLE';
  }

  setPointerPos(x, y) {
    if (x == null || y == null) return;
    const h = this.hammers.RIGHT;
    const dx = x - h.x;
    const dy = y - h.y;
    this.pointerPos = { x, y };
    h.prevX = h.x;
    h.prevY = h.y;
    h.x = x;
    h.y = y;
    h.active = true;

    // Allow shaking the mouse right over the center Shield Boss to count swings directly!
    if (this.state === 'PLAYING' && this.boss && this.boss.state !== 'STUNNED') {
      this._processBossSwingInput(h, Math.hypot(dx, dy), dx, dy);
    }
  }

  whackAt(x, y) {
    if (this.state !== 'PLAYING') return false;
    const h = this.hammers.RIGHT;
    h.x = x;
    h.y = y;
    h.vy = 520;
    h.active = true;
    h.swingTimer = 0.22;
    h.cooldown = 0.05;
    this._addSwingTrail(x, y, '#fde047');

    if (this.boss && this._isPointOverBoss(x, y)) {
      this._hitBoss(h);
      return true;
    }
    return this._checkHammerStrike(x, y, h);
  }

  whackHole(holeIndex) {
    if (this.state !== 'PLAYING') return false;
    // Key smash while center boss is active also hits boss cleanly if Space/5/Enter or center key
    const hole = this.holes[holeIndex];
    if (!hole) return false;
    return this.whackAt(hole.x, hole.y - 24);
  }

  _pickRandomMoleKind() {
    if (this.rushTimer > 0) {
      return this.rng() < 0.65 ? MoleKind.NORMAL : MoleKind.GOLDEN;
    }
    const r = this.rng();
    if (r < 0.36) return MoleKind.NORMAL;
    if (r < 0.50) return MoleKind.HELMET;
    if (r < 0.60) return MoleKind.GOLDEN;
    if (r < 0.70) return MoleKind.TRICKSTER;
    if (r < 0.78) return MoleKind.ICE;
    if (r < 0.85) return MoleKind.GIANT_HAMMER;
    if (r < 0.92) return MoleKind.DECOY_BOMB;
    if (r < 0.96) return MoleKind.BOMB;
    return MoleKind.HEAL;
  }

  /**
   * Starts the 7-second Bomb-Free Bonus Rush Wave where burrows erupt rapidly with Normal & Golden moles!
   */
  startRushWave(duration = RUSH_WAVE_DURATION) {
    this.rushTimer = duration;
    // Purge any bombs/decoys already in holes so Rush Wave is 100% pure bonus fun
    for (const h of this.holes) {
      if (h.mole && (h.mole.kind === MoleKind.BOMB || h.mole.kind === MoleKind.DECOY_BOMB)) {
        h.mole = null;
      }
    }
    this.spawnTimer = 0.12;
    this._spawnFloatingText('🌧️ 보너스 러시 웨이브!! 폭탄 없음! 전부 두드리세요!', this.width * 0.5, 134, '#f472b6', 1.32);
    if (this.sound && typeof this.sound.playClawFever === 'function') {
      this.sound.playClawFever();
    }
  }

  /**
   * Spawns a linked pair of Co-op Twin Moles across two empty burrows (hit both within TWIN_SYNC_WINDOW!).
   */
  spawnTwinPair(idxA = null, idxB = null) {
    if (this.boss) return null;
    const emptyHoles = this.holes.filter((h) => !h.mole);
    if (emptyHoles.length < 2) return null;

    let holeA = idxA != null && this.holes[idxA] && !this.holes[idxA].mole ? this.holes[idxA] : null;
    let holeB = idxB != null && this.holes[idxB] && !this.holes[idxB].mole ? this.holes[idxB] : null;

    if (!holeA) {
      holeA = emptyHoles[Math.floor(this.rng() * emptyHoles.length)];
    }
    if (!holeB || holeB.index === holeA.index) {
      const others = emptyHoles.filter((h) => h.index !== holeA.index);
      // Prefer adjacent burrow on the same row for intuitive two-hand reach!
      const sameRow = others.filter((h) => h.row === holeA.row);
      const pool = sameRow.length > 0 ? sameRow : others;
      holeB = pool[Math.floor(this.rng() * pool.length)];
    }
    if (!holeA || !holeB) return null;

    this.twinCounter++;
    const pairId = `TWIN_${this.twinCounter}`;
    const speedFactor = Math.max(0.65, 1.0 - this.elapsedTime / 180);
    const stayDuration = 3.1 * speedFactor;

    holeA.mole = {
      kind: MoleKind.TWIN,
      hp: 1,
      maxHp: 1,
      popProgress: 0.08,
      state: 'UP',
      timer: 0,
      stayDuration,
      dizzyTimer: 0,
      twinPairId: pairId,
      partnerHoleIdx: holeB.index,
      twinHitWindow: 0
    };
    holeB.mole = {
      kind: MoleKind.TWIN,
      hp: 1,
      maxHp: 1,
      popProgress: 0.08,
      state: 'UP',
      timer: 0,
      stayDuration,
      dizzyTimer: 0,
      twinPairId: pairId,
      partnerHoleIdx: holeA.index,
      twinHitWindow: 0
    };
    this._spawnFloatingText('👯 쌍둥이 출현! 양손으로 동시 타격!', (holeA.x + holeB.x) * 0.5, Math.min(holeA.y, holeB.y) - 64, '#e879f9', 1.15);
    return [holeA, holeB];
  }

  /**
   * Spawns the giant Shield Boss in the center of the screen!
   */
  spawnBoss(hpOverride = SHIELD_BOSS_HP) {
    if (this.boss) return this.boss;
    const bossRx = clamp(this.width * 0.125, 108, 154);
    const bossY = clamp(this.height * 0.58, 280, this.height - 160);

    // Clear active hole moles gently so player focuses cleanly on center Boss Raid
    for (const h of this.holes) {
      h.mole = null;
    }

    this.boss = {
      kind: MoleKind.SHIELD_BOSS,
      x: this.width * 0.5,
      y: bossY,
      rx: bossRx,
      ry: bossRx * 0.42,
      hp: hpOverride,
      maxHp: hpOverride,
      popProgress: 0.08,
      state: 'UP',
      timer: 0,
      stayDuration: 6.2, // Generous window to wave mallet over boss and shatter shield
      dizzyTimer: 0,
      shieldFlash: 0,
      swingHits: 0
    };
    this.shakeTimer = 0.35;
    this._spawnFloatingText(
      `🚨 거대 방어막 보스 등장! 위에서 망치를 ${hpOverride}번 휘두르세요!`,
      this.width * 0.5,
      138,
      '#38bdf8',
      1.25
    );
    if (this.sound && typeof this.sound.playMoleHoleExpand === 'function') {
      this.sound.playMoleHoleExpand();
    }
    return this.boss;
  }

  spawnMole(holeIdx = null, kindOverride = null) {
    if (kindOverride === MoleKind.SHIELD_BOSS) {
      return this.spawnBoss();
    }
    // Don't clutter with regular moles while center mega boss is up
    if (this.boss && !kindOverride) return null;

    const emptyHoles = this.holes.filter((h) => !h.mole);
    if (emptyHoles.length === 0) return null;

    let hole = null;
    if (holeIdx != null && this.holes[holeIdx] && !this.holes[holeIdx].mole) {
      hole = this.holes[holeIdx];
    } else {
      hole = emptyHoles[Math.floor(this.rng() * emptyHoles.length)];
    }

    const kind = kindOverride || this._pickRandomMoleKind();
    const speedFactor = Math.max(0.58, 1.0 - this.elapsedTime / 160);
    let stayDuration = 2.05 * speedFactor;
    let hp = 1;

    if (kind === MoleKind.GOLDEN) {
      stayDuration = 1.28 * speedFactor;
    } else if (kind === MoleKind.HELMET) {
      hp = 2;
      stayDuration = 2.6 * speedFactor;
    } else if (kind === MoleKind.TRICKSTER) {
      stayDuration = 2.35 * speedFactor;
    } else if (kind === MoleKind.ICE || kind === MoleKind.GIANT_HAMMER) {
      stayDuration = 1.75 * speedFactor;
    } else if (kind === MoleKind.BOMB || kind === MoleKind.DECOY_BOMB) {
      stayDuration = 1.85 * speedFactor;
    } else if (kind === MoleKind.HEAL) {
      stayDuration = 1.65 * speedFactor;
    }

    hole.mole = {
      kind,
      hp,
      maxHp: hp,
      popProgress: 0.05,
      state: 'UP',
      timer: 0,
      stayDuration,
      dizzyTimer: 0,
      teleportsLeft: kind === MoleKind.TRICKSTER ? 1 : 0
    };
    return hole;
  }

  _extractHandPos(lm, wristIdx, indexIdx, mirror = true) {
    const w = lm[wristIdx];
    const idx = lm[indexIdx];
    if (!isVisible(w)) return null;
    let nx = w.x;
    let ny = w.y;
    if (isVisible(idx)) {
      nx = w.x * 0.4 + idx.x * 0.6;
      ny = w.y * 0.4 + idx.y * 0.6;
    }
    const mx = mirror ? 1.0 - nx : nx;
    return {
      x: clamp(mx * this.width, 30, this.width - 30),
      y: clamp(ny * this.height, 40, this.height - 30)
    };
  }

  _isPointOverBoss(hx, hy) {
    const b = this.boss;
    if (!b || b.state === 'STUNNED' || b.popProgress < 0.2) return false;
    const bossBodyY = b.y - b.popProgress * b.rx * 0.72;
    const hitR = b.rx * 1.48;
    return Math.hypot(hx - b.x, hy - bossBodyY) <= hitR;
  }

  /**
   * Counts individual hammer swings performed while holding the mallet over the Shield Boss!
   * Supports both rapid oscillation reversals AND continuous swing distance accumulation.
   */
  _processBossSwingInput(hammer, moveDist, dx, dy) {
    if (!this.boss || this.boss.state === 'STUNNED' || hammer.bossCooldown > 0) return false;
    if (!this._isPointOverBoss(hammer.x, hammer.y)) {
      hammer.bossSwingDist = 0;
      return false;
    }

    const sx = Math.abs(dx) > 5 ? Math.sign(dx) : 0;
    const sy = Math.abs(dy) > 5 ? Math.sign(dy) : 0;
    const reversedX = sx !== 0 && hammer.lastSwingSignX !== 0 && sx !== hammer.lastSwingSignX;
    const reversedY = sy !== 0 && hammer.lastSwingSignY !== 0 && sy !== hammer.lastSwingSignY;

    if (sx !== 0) hammer.lastSwingSignX = sx;
    if (sy !== 0) hammer.lastSwingSignY = sy;

    hammer.bossSwingDist += moveDist;

    if ((reversedX || reversedY || hammer.bossSwingDist >= 30) && moveDist >= 6) {
      hammer.bossSwingDist = 0;
      hammer.bossCooldown = 0.055;
      hammer.swingTimer = 0.16;
      this._hitBoss(hammer);
      return true;
    }
    return false;
  }

  _hitBoss(hammer) {
    const b = this.boss;
    if (!b || b.state === 'STUNNED') return;
    const hitY = b.y - b.popProgress * b.rx * 0.75;

    b.hp--;
    b.swingHits++;
    b.shieldFlash = 0.14;
    this._addSwingTrail(hammer ? hammer.x : b.x, hammer ? hammer.y : hitY, '#38bdf8');

    if (b.hp > 0) {
      const chipPts = this.feverTimer > 0 ? 20 : 10;
      this._addScore(chipPts);
      this._spawnBurst(b.x, hitY - 12, '#38bdf8', 9, 190);
      this._spawnFloatingText(
        `💥 ${b.swingHits}회 휘두름! (${b.hp} 남음)`,
        b.x + (this.rng() - 0.5) * 60,
        hitY - 52,
        '#38bdf8',
        1.15
      );
      if (this.sound && typeof this.sound.playMoleShieldHit === 'function') this.sound.playMoleShieldHit();
      return;
    }

    // Shield shattered!
    b.state = 'STUNNED';
    b.dizzyTimer = 0.45;
    this.whackedCount++;
    this.combo++;
    this.shakeTimer = 0.45;

    if (this.lives < this.maxLives) {
      this.lives++;
      this.onLivesChanged(this.lives);
      if (this.ui) {
        this.ui.updateLives(this.lives, this.maxLives);
        if (typeof this.ui.showHeal === 'function') this.ui.showHeal();
      }
    }

    const totalPts = (this.feverTimer > 0 ? 2 : 1) * 150;
    this._addScore(totalPts);
    this._spawnBurst(b.x, hitY, '#fde047', 28, 260);
    this._spawnBurst(b.x, hitY, '#38bdf8', 18, 210);
    this._spawnFloatingText(`🛡️💥 거대 보스 격파!! +${totalPts} & +1❤️`, b.x, hitY - 40, '#fde047', 1.38);
    if (this.sound && typeof this.sound.playMoleShieldBreak === 'function') this.sound.playMoleShieldBreak();
    this._checkHoleExpansion();
  }

  _addSwingTrail(x, y, color = '#fde047') {
    this.swingTrails.push({ x, y, color, life: 0.22, maxLife: 0.22, r: 34 });
  }

  _updateHammers(poses, dt, mirror = true) {
    const lm = poses && poses.length > 0 ? poses[0] : null;
    const pairs = [
      { key: 'LEFT', wr: 15, idx: 19 },
      { key: 'RIGHT', wr: 16, idx: 20 }
    ];

    for (const p of pairs) {
      const h = this.hammers[p.key];
      if (h.swingTimer > 0) h.swingTimer = Math.max(0, h.swingTimer - dt);
      if (h.cooldown > 0) h.cooldown = Math.max(0, h.cooldown - dt);
      if (h.bossCooldown > 0) h.bossCooldown = Math.max(0, h.bossCooldown - dt);

      if (lm) {
        const pt = this._extractHandPos(lm, p.wr, p.idx, mirror);
        if (pt) {
          h.prevX = h.x;
          h.prevY = h.y;
          h.x += (pt.x - h.x) * Math.min(1, dt * 28);
          h.y += (pt.y - h.y) * Math.min(1, dt * 28);
          const dx = h.x - h.prevX;
          const dy = h.y - h.prevY;
          h.vx = dx / Math.max(0.001, dt);
          h.vy = dy / Math.max(0.001, dt);
          h.active = true;

          // If Center Boss is active, count rapid mallet swings right over the boss!
          if (this.boss && this.boss.state !== 'STUNNED') {
            this._processBossSwingInput(h, Math.hypot(dx, dy), dx, dy);
            continue;
          }

          // Standard holes: downward smash motion triggers strike
          if (h.vy >= 165 && h.cooldown <= 0) {
            h.swingTimer = 0.22;
            const struck = this._checkHammerStrike(h.x, h.y, h);
            if (struck) {
              h.cooldown = 0.16;
              this._addSwingTrail(h.x, h.y, p.key === 'LEFT' ? '#38bdf8' : '#fb7185');
            }
          }
          continue;
        }
      }
      if (p.key === 'LEFT' || !this.pointerPos) {
        h.active = false;
      }
    }
  }

  _checkHammerStrike(hx, hy, hammer) {
    let primaryHole = null;
    const isGiant = this.giantHammerTimer > 0;
    const reachMult = isGiant ? 1.45 : 1.18;

    for (const hole of this.holes) {
      const m = hole.mole;
      if (!m || m.state === 'STUNNED' || m.popProgress < 0.25) continue;

      const moleY = hole.y - m.popProgress * hole.rx * 0.72;
      const dx = hx - hole.x;
      const dy = hy - moleY;
      const hitRadius = hole.rx * reachMult;

      if (dx * dx + dy * dy <= hitRadius * hitRadius) {
        primaryHole = hole;
        break;
      }
    }

    if (!primaryHole) return false;
    this._hitMole(primaryHole, { isSplash: false, hammer });

    // Giant Hammer Splash AoE: strikes neighboring burrows (within radius OR adjacent row/col)!
    if (isGiant) {
      const splashRadius = primaryHole.rx * 3.4;
      this._spawnBurst(primaryHole.x, primaryHole.y - 18, '#fb923c', 18, 260);
      for (const other of this.holes) {
        if (other.index === primaryHole.index) continue;
        const m = other.mole;
        if (!m || m.state === 'STUNNED' || m.popProgress < 0.25) continue;
        const dist = Math.hypot(other.x - primaryHole.x, other.y - primaryHole.y);
        const isGridNeighbor = Math.abs(other.row - primaryHole.row) <= 1 && Math.abs(other.col - primaryHole.col) <= 1;
        if (dist <= splashRadius || isGridNeighbor) {
          this._hitMole(other, { isSplash: true, hammer });
        }
      }
    }
    return true;
  }

  _hitMole(hole, opts = {}) {
    const m = hole.mole;
    if (!m || m.state === 'STUNNED') return;
    const hitY = hole.y - m.popProgress * hole.rx * 0.75;

    if (m.kind === MoleKind.BOMB || m.kind === MoleKind.DECOY_BOMB) {
      if (this.giantHammerTimer > 0) {
        // Giant Hammer safely deflects bombs for bonus points without heart damage!
        hole.mole = null;
        const pts = (this.feverTimer > 0 ? 2 : 1) * 15;
        this._addScore(pts);
        this._spawnBurst(hole.x, hitY, '#fb923c', 16, 220);
        this._spawnFloatingText(`🔨🛡️ 폭탄 튕겨냄! +${pts}`, hole.x, hitY - 26, '#fb923c', 1.2);
        if (this.sound && typeof this.sound.playMoleHelmet === 'function') this.sound.playMoleHelmet();
        return;
      }

      const wasDecoy = m.kind === MoleKind.DECOY_BOMB;
      hole.mole = null;
      this.combo = 0;
      this.feverTimer = 0;
      this.lives = Math.max(0, this.lives - 1);
      this.onLivesChanged(this.lives);
      this.shakeTimer = 0.45;
      if (this.ui) this.ui.updateLives(this.lives, this.maxLives);
      this._spawnBurst(hole.x, hitY, '#ef4444', 22, 250);
      this._spawnFloatingText(
        wasDecoy ? '🎭💥 앗! 모자 쓴 폭탄! -1❤️' : '💥 폭탄 펑! -1❤️',
        hole.x,
        hitY - 26,
        '#ef4444',
        1.25
      );
      if (this.sound && typeof this.sound.playClawBomb === 'function') this.sound.playClawBomb();
      if (this.lives <= 0) {
        this.state = 'GAMEOVER';
        this.onGameOver();
      }
      return;
    }

    // Trickster Ninja Mole: teleports in a puff of smoke to another empty burrow on first hit!
    if (m.kind === MoleKind.TRICKSTER && m.teleportsLeft > 0 && this.giantHammerTimer <= 0) {
      const emptyOthers = this.holes.filter((h) => h.index !== hole.index && !h.mole);
      if (emptyOthers.length > 0) {
        const dest = emptyOthers[Math.floor(this.rng() * emptyOthers.length)];
        hole.mole = null;
        this._spawnBurst(hole.x, hitY, '#c084fc', 16, 190);
        this._spawnFloatingText('💨 분신술! 뿅!', hole.x, hitY - 24, '#e879f9', 1.15);

        dest.mole = {
          kind: MoleKind.TRICKSTER,
          hp: 1,
          maxHp: 1,
          popProgress: 0.78,
          state: 'HOLD',
          timer: 0,
          stayDuration: Math.max(1.4, m.stayDuration * 0.88),
          dizzyTimer: 0,
          teleportsLeft: 0
        };
        this._spawnBurst(dest.x, dest.y - 24, '#a855f7', 12, 160);
        if (this.sound && typeof this.sound.playClawSlip === 'function') this.sound.playClawSlip();
        return;
      }
    }

    // Twin Mole Co-op Simultaneous Strike!
    if (m.kind === MoleKind.TWIN) {
      const partnerHole = m.partnerHoleIdx != null ? this.holes[m.partnerHoleIdx] : null;
      const partnerMole = partnerHole && partnerHole.mole && partnerHole.mole.kind === MoleKind.TWIN ? partnerHole.mole : null;

      // Check if partner was hit within TWIN_SYNC_WINDOW OR another active hammer hovers over partnerhole!
      const otherHammerNearPartner =
        partnerHole &&
        [this.hammers.LEFT, this.hammers.RIGHT].some(
          (hm) =>
            hm &&
            hm.active &&
            hm !== opts.hammer &&
            Math.hypot(hm.x - partnerHole.x, hm.y - (partnerHole.y - partnerHole.rx * 0.55)) <= partnerHole.rx * 1.35
        );

      if (!partnerMole || partnerMole.twinHitWindow > 0 || otherHammerNearPartner || opts.isSplash) {
        // Complete Co-op Twin Smash!
        m.state = 'STUNNED';
        m.dizzyTimer = 0.30;
        m.twinHitWindow = 0;
        let struckCount = 1;
        if (partnerMole && partnerMole.state !== 'STUNNED') {
          partnerMole.state = 'STUNNED';
          partnerMole.dizzyTimer = 0.30;
          partnerMole.twinHitWindow = 0;
          struckCount = 2;
        }
        this.whackedCount += struckCount;
        this.combo += struckCount;
        const mult = this.feverTimer > 0 ? 2 : 1;
        const totalPts = (struckCount === 2 ? 60 : 30) * mult;
        this._addScore(totalPts);
        this._spawnBurst(hole.x, hitY, '#e879f9', 16, 220);
        if (partnerHole) this._spawnBurst(partnerHole.x, partnerHole.y - 25, '#fde047', 16, 220);
        this._spawnFloatingText(`👯 합동 콤보! +${totalPts}`, hole.x, hitY - 30, '#e879f9', 1.28);
        if (this.sound && typeof this.sound.playMoleGolden === 'function') this.sound.playMoleGolden();
        this._checkHoleExpansion();
        return;
      }

      // First twin struck: opens short sync window for partner hole!
      m.twinHitWindow = TWIN_SYNC_WINDOW;
      m.timer = Math.max(0, m.timer - 0.5);
      this._spawnBurst(hole.x, hitY, '#f0abfc', 8, 130);
      this._spawnFloatingText('⚡ 짝꿍도 빨리!', partnerHole.x, partnerHole.y - 45, '#fde047', 1.15);
      if (this.sound && typeof this.sound.playMoleHelmet === 'function') this.sound.playMoleHelmet();
      return;
    }

    m.hp--;
    if (m.hp > 0) {
      const pts = this.feverTimer > 0 ? 10 : 5;
      this._addScore(pts);
      this._spawnBurst(hole.x, hitY - 14, '#facc15', 10, 160);
      this._spawnFloatingText('⛑️ 헬멧 깨짐! 한 번 더!', hole.x, hitY - 30, '#fde047', 1.12);
      if (this.sound && typeof this.sound.playMoleHelmet === 'function') this.sound.playMoleHelmet();
      return;
    }

    m.state = 'STUNNED';
    m.dizzyTimer = 0.28;
    this.whackedCount++;
    this.combo++;

    if (this.combo >= 10 && this.feverTimer <= 0) {
      this.feverTimer = 5.0;
      this._spawnFloatingText('🔥 10콤보 피버! 점수 2배!', this.width * 0.5, 130, '#fde047', 1.35);
      if (this.sound && typeof this.sound.playClawFever === 'function') this.sound.playClawFever();
    }

    const mult = this.feverTimer > 0 ? 2 : 1;
    let basePts = 10;
    let label = 'BONK!';
    let color = '#4ade80';

    if (m.kind === MoleKind.GOLDEN) {
      basePts = 35;
      label = '👑 GOLDEN';
      color = '#fde047';
      if (this.sound && typeof this.sound.playMoleGolden === 'function') this.sound.playMoleGolden();
    } else if (m.kind === MoleKind.HELMET) {
      basePts = 25;
      label = '💥 SMASH';
      color = '#38bdf8';
      if (this.sound && typeof this.sound.playMoleBonk === 'function') this.sound.playMoleBonk();
    } else if (m.kind === MoleKind.TRICKSTER) {
      basePts = 40;
      label = '🥷 닌자 검거!';
      color = '#c084fc';
      if (this.sound && typeof this.sound.playMoleGolden === 'function') this.sound.playMoleGolden();
    } else if (m.kind === MoleKind.ICE) {
      basePts = 20;
      label = '❄️ 슬로우 5초!';
      color = '#67e8f9';
      this.slowTimer = ICE_SLOW_DURATION;
      if (this.sound && typeof this.sound.playClawFever === 'function') this.sound.playClawFever();
    } else if (m.kind === MoleKind.GIANT_HAMMER) {
      basePts = 25;
      label = '🔨 왕망치 6초!';
      color = '#fb923c';
      this.giantHammerTimer = GIANT_HAMMER_DURATION;
      if (this.sound && typeof this.sound.playMoleShieldBreak === 'function') this.sound.playMoleShieldBreak();
    } else if (m.kind === MoleKind.HEAL) {
      basePts = 15;
      label = '💖 +1❤️';
      color = '#f472b6';
      if (this.lives < this.maxLives) {
        this.lives++;
        this.onLivesChanged(this.lives);
        if (this.ui) {
          this.ui.updateLives(this.lives, this.maxLives);
          if (typeof this.ui.showHeal === 'function') this.ui.showHeal();
        }
      }
      if (this.sound && typeof this.sound.playMoleGolden === 'function') this.sound.playMoleGolden();
    } else {
      if (this.sound && typeof this.sound.playMoleBonk === 'function') this.sound.playMoleBonk();
    }

    const totalPts = basePts * mult;
    this._addScore(totalPts);
    this._spawnBurst(hole.x, hitY, color, 14, 210);
    const comboStr = this.combo >= 3 ? ` (${this.combo}🔥)` : '';
    this._spawnFloatingText(`${label} +${totalPts}${comboStr}`, hole.x, hitY - 26, color, 1.2);

    this._checkHoleExpansion();
  }

  _handleMissedMole(hole) {
    const m = hole.mole;
    if (!m) return;
    hole.mole = null;

    // Bonus/item moles & Rush Wave moles retreat harmlessly without heart penalty!
    if (
      m.kind === MoleKind.BOMB ||
      m.kind === MoleKind.DECOY_BOMB ||
      m.kind === MoleKind.HEAL ||
      m.kind === MoleKind.ICE ||
      m.kind === MoleKind.GIANT_HAMMER ||
      this.rushTimer > 0
    ) {
      return;
    }

    // If a Twin missed, clear partner cleanly so 1 missed pair deducts at most 1 heart
    if (m.kind === MoleKind.TWIN && m.partnerHoleIdx != null) {
      const pHole = this.holes[m.partnerHoleIdx];
      if (pHole && pHole.mole && pHole.mole.twinPairId === m.twinPairId) {
        pHole.mole = null;
      }
    }

    this.combo = 0;
    this.lives = Math.max(0, this.lives - 1);
    this.onLivesChanged(this.lives);
    this.shakeTimer = 0.25;
    if (this.ui) this.ui.updateLives(this.lives, this.maxLives);
    this._spawnFloatingText('💨 놓쳤다! -1❤️', hole.x, hole.y - 40, '#fca5a5', 1.1);
    if (this.sound && typeof this.sound.playClawSlip === 'function') this.sound.playClawSlip();

    if (this.lives <= 0) {
      this.state = 'GAMEOVER';
      this.onGameOver();
    }
  }

  _handleMissedBoss() {
    this.boss = null;
    this.combo = 0;
    this.lives = Math.max(0, this.lives - 1);
    this.onLivesChanged(this.lives);
    this.shakeTimer = 0.35;
    if (this.ui) this.ui.updateLives(this.lives, this.maxLives);
    this._spawnFloatingText('😤 보스가 도망갔다! -1❤️', this.width * 0.5, this.height * 0.45, '#fca5a5', 1.25);
    if (this.sound && typeof this.sound.playClawSlip === 'function') this.sound.playClawSlip();

    if (this.lives <= 0) {
      this.state = 'GAMEOVER';
      this.onGameOver();
    }
  }

  _addScore(pts) {
    if (pts <= 0) return;
    this.score += pts;
    this.onScore(this.score);
    if (this.ui) this.ui.updateScores(this.score, 0, false);
  }

  _spawnBurst(x, y, color, count = 12, speed = 170) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = speed * (0.4 + Math.random() * 0.8);
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 45,
        radius: 3.5 + Math.random() * 4,
        color,
        life: 0.45 + Math.random() * 0.2,
        maxLife: 0.65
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
      life: 0.95,
      maxLife: 0.95
    });
  }

  _updateEffects(dt) {
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    if (this.feverTimer > 0) this.feverTimer = Math.max(0, this.feverTimer - dt);
    if (this.slowTimer > 0) this.slowTimer = Math.max(0, this.slowTimer - dt);
    if (this.giantHammerTimer > 0) this.giantHammerTimer = Math.max(0, this.giantHammerTimer - dt);
    if (this.rushTimer > 0) this.rushTimer = Math.max(0, this.rushTimer - dt);
    if (this.boss && this.boss.shieldFlash > 0) {
      this.boss.shieldFlash = Math.max(0, this.boss.shieldFlash - dt);
    }

    for (const hole of this.holes) {
      if (hole.spawnPopAnim > 0) {
        hole.spawnPopAnim = Math.max(0, hole.spawnPopAnim - dt * 2.5);
      }
    }

    for (let i = this.swingTrails.length - 1; i >= 0; i--) {
      this.swingTrails[i].life -= dt;
      if (this.swingTrails[i].life <= 0) this.swingTrails.splice(i, 1);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 340 * dt;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y -= 42 * dt;
      ft.life -= dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
  }

  update(dt, currentTime, poses = null, mirror = true) {
    const safeDt = clamp(dt || 0, 0, 0.08);
    this._updateEffects(safeDt);

    if (this.state !== 'PLAYING') return;

    this.elapsedTime += safeDt;

    this._updateHammers(poses, safeDt, mirror);

    // Center Boss State Machine
    if (this.boss) {
      const b = this.boss;
      if (b.state === 'UP') {
        b.popProgress += safeDt * 3.6;
        if (b.popProgress >= 1.0) {
          b.popProgress = 1.0;
          b.state = 'HOLD';
          b.timer = 0;
        }
      } else if (b.state === 'HOLD') {
        const bossTimeScale = this.slowTimer > 0 ? 0.55 : 1.0;
        b.timer += safeDt * bossTimeScale;
        if (b.timer >= b.stayDuration) {
          b.state = 'DOWN';
        }
      } else if (b.state === 'DOWN') {
        b.popProgress -= safeDt * 3.6;
        if (b.popProgress <= 0) {
          this._handleMissedBoss();
          if (this.state !== 'PLAYING') return;
        }
      } else if (b.state === 'STUNNED') {
        b.dizzyTimer -= safeDt;
        b.popProgress = Math.max(0, b.popProgress - safeDt * 2.2);
        if (b.dizzyTimer <= 0) {
          this.boss = null;
        }
      }
      return;
    }

    // Trigger Giant Center Boss Raid periodically!
    if (this.whackedCount >= this.nextBossAtWhacks) {
      this.nextBossAtWhacks += 14;
      this.spawnBoss();
      return;
    }

    // Trigger 7-second Bomb-Free Bonus Rush Wave every ~20 whacks!
    if (this.whackedCount >= this.nextRushAtWhacks && this.rushTimer <= 0) {
      this.nextRushAtWhacks += 20;
      this.startRushWave(RUSH_WAVE_DURATION);
    }

    // Standard & Rush Mole Spawner
    this.spawnTimer -= safeDt;
    if (this.spawnTimer <= 0) {
      if (this.rushTimer > 0) {
        // Rapid burst: pop up to 2 normal/golden moles simultaneously during Bonus Rush!
        this.spawnMole();
        if (this.holes.filter((h) => !h.mole).length >= 2) this.spawnMole();
        this.spawnTimer = 0.24;
      } else {
        const hasActiveTwin = this.holes.some((h) => h.mole && h.mole.kind === MoleKind.TWIN);
        const emptyCount = this.holes.filter((h) => !h.mole).length;
        if (!hasActiveTwin && emptyCount >= 2 && this.rng() < 0.16) {
          this.spawnTwinPair();
        } else {
          this.spawnMole();
        }
        const holeScale = Math.max(0.68, 1.0 - (this.activeHoleCount - INITIAL_HOLE_COUNT) * 0.055);
        const baseInt = Math.max(0.45, (1.12 - Math.min(0.55, this.elapsedTime * 0.007)) * holeScale);
        this.spawnTimer = baseInt * (0.72 + this.rng() * 0.48);
      }
    }

    const moleTimeScale = this.slowTimer > 0 ? 0.45 : 1.0;
    for (const hole of this.holes) {
      const m = hole.mole;
      if (!m) continue;

      if (m.twinHitWindow > 0) {
        m.twinHitWindow = Math.max(0, m.twinHitWindow - safeDt);
      }

      if (m.state === 'UP') {
        m.popProgress += safeDt * 4.8;
        if (m.popProgress >= 1.0) {
          m.popProgress = 1.0;
          m.state = 'HOLD';
          m.timer = 0;
        }
      } else if (m.state === 'HOLD') {
        m.timer += safeDt * moleTimeScale;
        if (m.timer >= m.stayDuration) {
          m.state = 'DOWN';
        }
      } else if (m.state === 'DOWN') {
        m.popProgress -= safeDt * 4.2 * moleTimeScale;
        if (m.popProgress <= 0) {
          this._handleMissedMole(hole);
          if (this.state !== 'PLAYING') return;
        }
      } else if (m.state === 'STUNNED') {
        m.dizzyTimer -= safeDt;
        m.popProgress = Math.max(0, m.popProgress - safeDt * 2.2);
        if (m.dizzyTimer <= 0) {
          hole.mole = null;
        }
      }
    }
  }

  render(ctx) {
    if (!ctx) return;
    const w = this.width;
    const h = this.height;

    ctx.save();
    if (this.shakeTimer > 0) {
      const mag = (this.shakeTimer / 0.45) * 11;
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }

    // 1. Rich Stylized Meadow Stage + Wooden Fence Backdrop
    this._renderMeadowStage(ctx, w, h);

    // 2. Render active Mole Burrows (dimmed gracefully if Giant Center Boss is active)
    if (this.boss) {
      ctx.save();
      ctx.globalAlpha = 0.35;
      for (const hole of this.holes) {
        this._renderHole(ctx, hole);
      }
      ctx.restore();

      // Render Giant Center Shield Boss front-and-center!
      this._renderCenterBoss(ctx, this.boss, w);
    } else {
      // Draw Twin Electric Link Wires between linked Co-op Twin burrows!
      this._renderTwinLinks(ctx);
      for (const hole of this.holes) {
        this._renderHole(ctx, hole);
      }
    }

    // Active Rush Wave / Slow Frost top banner indicators
    if (this.rushTimer > 0 && !this.boss) {
      ctx.save();
      ctx.font = '900 16px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(244, 114, 182, 0.9)';
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.lineWidth = 4;
      const rushLabel = `🌧️ 보너스 러시 웨이브! (${this.rushTimer.toFixed(1)}s) · 폭탄 ZERO!`;
      ctx.strokeText(rushLabel, w * 0.5, 96);
      ctx.fillText(rushLabel, w * 0.5, 96);
      ctx.restore();
    }

    // 3. Swing Starburst Arc Trails
    for (const tr of this.swingTrails) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, tr.life / tr.maxLife);
      ctx.strokeStyle = tr.color;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(tr.x, tr.y, tr.r * (1.35 - tr.life * 1.4), -0.9, 0.9);
      ctx.stroke();
      ctx.restore();
    }

    // 4. Render Left & Right Toy Mallets
    this._renderHammer(ctx, this.hammers.LEFT, '#38bdf8', '#0284c7');
    this._renderHammer(ctx, this.hammers.RIGHT, '#fb7185', '#e11d48');

    // 5. Particles & Popups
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

    // 6. Bottom HUD
    this._renderHUD(ctx, w, h);

    ctx.restore();
  }

  _renderMeadowStage(ctx, w, h) {
    const boardTop = Math.max(106, h * 0.21);
    const boardH = h - boardTop - 18;
    const gradKey = `${w}_${h}`;
    if (this._cachedGradKey !== gradKey) {
      const lg = ctx.createLinearGradient(0, boardTop, 0, h);
      lg.addColorStop(0, 'rgba(34, 197, 94, 0.42)');
      lg.addColorStop(0.5, 'rgba(21, 128, 61, 0.56)');
      lg.addColorStop(1, 'rgba(20, 83, 45, 0.80)');
      this._cachedLawnGrad = lg;
      this._cachedGradKey = gradKey;
    }

    // Wooden Fence Posts behind meadow top border
    ctx.save();
    ctx.fillStyle = 'rgba(146, 64, 14, 0.72)';
    ctx.strokeStyle = 'rgba(69, 26, 3, 0.8)';
    ctx.lineWidth = 2;
    const postStep = Math.max(60, (w - 96) / 14);
    for (let px = 48; px <= w - 56; px += postStep) {
      ctx.beginPath();
      ctx.roundRect(px, boardTop - 22, 16, 30, 5);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(180, 83, 9, 0.72)';
    ctx.beginPath();
    ctx.roundRect(36, boardTop - 10, w - 72, 10, 4);
    ctx.fill();

    // Main Lush Lawn Pad (frost trim on Slow, radiant pink/gold border on Rush!)
    ctx.fillStyle = this._cachedLawnGrad;
    ctx.strokeStyle =
      this.slowTimer > 0
        ? 'rgba(103, 232, 249, 0.85)'
        : this.rushTimer > 0
          ? 'rgba(244, 114, 182, 0.85)'
          : 'rgba(134, 239, 172, 0.45)';
    ctx.lineWidth = this.slowTimer > 0 || this.rushTimer > 0 ? 5 : 3;
    ctx.beginPath();
    ctx.roundRect(24, boardTop, w - 48, boardH, 28);
    ctx.fill();
    ctx.stroke();

    if (this.slowTimer > 0) {
      ctx.fillStyle = 'rgba(103, 232, 249, 0.14)';
      ctx.beginPath();
      ctx.roundRect(24, boardTop, w - 48, boardH, 28);
      ctx.fill();
    }

    // Decorative Little Meadow Flowers in corners
    const flowers = [
      [76, boardTop + 42, '#fde047'],
      [w - 78, boardTop + 46, '#f472b6'],
      [82, h - 62, '#f472b6'],
      [w - 84, h - 64, '#fde047']
    ];
    for (const [fx, fy, fc] of flowers) {
      ctx.fillStyle = fc;
      for (let p = 0; p < 5; p++) {
        const ang = (Math.PI * 2 * p) / 5;
        ctx.beginPath();
        ctx.arc(fx + Math.cos(ang) * 7, fy + Math.sin(ang) * 7, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(fx, fy, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  _renderCenterBoss(ctx, boss, w) {
    const { x, y, rx, ry } = boss;

    ctx.save();
    // Pulsing Danger Arena Ring beneath center boss burrow
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(x, y + 6, rx * 1.45, ry * 1.55, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Giant Center Pit
    ctx.fillStyle = '#0c0a09';
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(x, y, rx * 1.15, ry * 1.1, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (boss.popProgress > 0.02) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x - rx * 1.7, y - rx * 2.5, rx * 3.4, rx * 2.5);
      ctx.clip();

      const bodyR = rx * 0.92;
      const moleY = y + bodyR * 0.45 - boss.popProgress * (bodyR * 1.32);
      this._renderMoleSprite(ctx, boss, x, moleY, bodyR);
      ctx.restore();
    }

    // Thick Front Dirt Mound
    ctx.fillStyle = '#78350f';
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(x, y + ry * 0.72, rx * 1.22, ry * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Top Center Boss HP Raid Banner
    if (boss.state !== 'STUNNED') {
      const barW = Math.min(420, w * 0.52);
      const bx = (w - barW) * 0.5;
      const by = 82;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(bx, by, barW, 20, 10);
      ctx.fill();
      ctx.stroke();

      const ratio = clamp(boss.hp / boss.maxHp, 0, 1);
      ctx.fillStyle = boss.shieldFlash > 0 ? '#ffffff' : '#38bdf8';
      ctx.beginPath();
      ctx.roundRect(bx + 3, by + 3, Math.max(8, (barW - 6) * ratio), 14, 7);
      ctx.fill();

      ctx.font = '900 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fde047';
      ctx.fillText(`🛡️ 거대 보스 방어막 (${boss.hp}/${boss.maxHp}) — 보스 위에서 망치를 마구 휘두르세요!`, w * 0.5, by + 38);
    }

    ctx.restore();
  }

  _renderTwinLinks(ctx) {
    const drawn = new Set();
    for (const hole of this.holes) {
      const m = hole.mole;
      if (!m || m.kind !== MoleKind.TWIN || m.state === 'STUNNED' || m.partnerHoleIdx == null) continue;
      if (drawn.has(m.twinPairId)) continue;
      const partner = this.holes[m.partnerHoleIdx];
      if (!partner || !partner.mole || partner.mole.kind !== MoleKind.TWIN || partner.mole.state === 'STUNNED') continue;
      drawn.add(m.twinPairId);

      const ay = hole.y - m.popProgress * hole.rx * 0.55;
      const by = partner.y - partner.mole.popProgress * partner.rx * 0.55;
      ctx.save();
      ctx.strokeStyle = m.twinHitWindow > 0 || partner.mole.twinHitWindow > 0 ? '#fde047' : '#e879f9';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(hole.x, ay);
      const midX = (hole.x + partner.x) * 0.5;
      const midY = (ay + by) * 0.5 + Math.sin(this.elapsedTime * 18) * 10;
      ctx.lineTo(midX, midY);
      ctx.lineTo(partner.x, by);
      ctx.stroke();
      ctx.restore();
    }
  }

  _renderHole(ctx, hole) {
    const { x, y, rx, ry, mole } = hole;
    const scalePop = hole.spawnPopAnim ? 1 + Math.sin(hole.spawnPopAnim * Math.PI) * 0.25 : 1;

    ctx.save();
    ctx.translate(x, y);
    if (scalePop !== 1) ctx.scale(scalePop, scalePop);
    ctx.translate(-x, -y);

    // Grassy tuft ring behind burrow
    ctx.fillStyle = '#16a34a';
    [-0.95, -0.5, 0.5, 0.95].forEach((gx) => {
      ctx.beginPath();
      ctx.arc(x + gx * rx, y - ry * 0.45, 7, Math.PI, 0);
      ctx.fill();
    });

    // Dark burrow opening
    ctx.fillStyle = '#1c1917';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Emerging Mole clipped cleanly above burrow front rim!
    if (mole && mole.popProgress > 0.02) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x - rx * 1.4, y - rx * 2.2, rx * 2.8, rx * 2.2);
      ctx.clip();

      const bodyR = rx * 0.70;
      const moleY = y + bodyR * 0.55 - mole.popProgress * (bodyR * 1.38);
      this._renderMoleSprite(ctx, mole, x, moleY, bodyR);
      ctx.restore();
    }

    // Front dirt mound rim + pebbles
    ctx.fillStyle = '#92400e';
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(x, y + ry * 0.65, rx * 1.06, ry * 0.44, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#b45309';
    ctx.beginPath();
    ctx.arc(x - rx * 0.55, y + ry * 0.75, 4, 0, Math.PI * 2);
    ctx.arc(x + rx * 0.48, y + ry * 0.72, 3.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  _renderMoleSprite(ctx, mole, mx, my, r) {
    ctx.save();
    ctx.translate(mx, my);
    if (mole.state === 'STUNNED') {
      ctx.scale(1.16, 0.72);
    }

    // 1. Plain Bomb Mole
    if (mole.kind === MoleKind.BOMB) {
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.9);
      ctx.quadraticCurveTo(10, -r * 1.25, 18, -r * 1.15);
      ctx.stroke();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(18, -r * 1.15, 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ef4444';
      ctx.font = '900 18px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('💣', 0, 6);
      ctx.restore();
      return;
    }

    // 2. DECOY_BOMB: Unmistakable Black Iron Bomb wearing a Cute Mole-Face Cap on top!
    if (mole.kind === MoleKind.DECOY_BOMB) {
      // Side Fuse & Bright Spark sticking cleanly out from the black bomb body!
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(r * 0.65, -r * 0.12);
      ctx.quadraticCurveTo(r * 1.08, -r * 0.38, r * 1.15, -r * 0.68);
      ctx.stroke();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(r * 1.15, -r * 0.68, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(r * 1.15, -r * 0.68, 3.5, 0, Math.PI * 2);
      ctx.fill();

      // Black Iron Bomb Body (unmistakable metallic bomb!)
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(0, r * 0.18, r * 0.82, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Bomb Danger Mark & Specular Metallic Highlight
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.34, r * 0.02, r * 0.18, r * 0.1, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '900 14px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#f87171';
      ctx.fillText('💣 DANGER', 0, r * 0.42);

      // Cute Mole-Face Disguise Hat perched on top of the black bomb!
      ctx.save();
      ctx.translate(0, -r * 0.48);
      // Brown mole cap brim & dome
      ctx.fillStyle = '#b45309';
      ctx.strokeStyle = '#451a03';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.68, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Cap visor rim
      ctx.fillStyle = '#92400e';
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.76, r * 0.14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Tiny mole eyes + rosy nose + snout drawn on the front of the cap!
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.14, r * 0.36, r * 0.18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      [-1, 1].forEach((side) => {
        ctx.beginPath();
        ctx.arc(side * r * 0.24, -r * 0.34, 3.6, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.arc(0, -r * 0.18, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.restore();
      return;
    }

    // 3. Cute Moles (NORMAL, GOLDEN, HELMET, HEAL, TWIN, TRICKSTER, ICE, GIANT_HAMMER, GIANT SHIELD_BOSS)
    const bodyColor =
      mole.kind === MoleKind.GOLDEN
        ? '#facc15'
        : mole.kind === MoleKind.HEAL
          ? '#f472b6'
          : mole.kind === MoleKind.HELMET
            ? '#a16207'
            : mole.kind === MoleKind.SHIELD_BOSS
              ? '#4f46e5'
              : mole.kind === MoleKind.TWIN
                ? '#c026d3'
                : mole.kind === MoleKind.TRICKSTER
                  ? '#312e81'
                  : mole.kind === MoleKind.ICE
                    ? '#38bdf8'
                    : mole.kind === MoleKind.GIANT_HAMMER
                      ? '#ea580c'
                      : '#b45309';

    // Rounded Mole Body
    ctx.fillStyle = bodyColor;
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = mole.kind === MoleKind.SHIELD_BOSS ? 4 : 3;
    ctx.beginPath();
    ctx.arc(0, 0, r, Math.PI, 0);
    ctx.lineTo(r, r * 0.8);
    ctx.lineTo(-r, r * 0.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Soft forehead sheen
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.26, -r * 0.56, r * 0.28, r * 0.12, -0.3, 0, Math.PI * 2);
    ctx.fill();

    // Cream Belly / Snout Patch
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.14, r * 0.56, r * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cute Gripping Paws clutching burrow rim!
    ctx.fillStyle = '#fde68a';
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = 2;
    [-1, 1].forEach((side) => {
      ctx.beginPath();
      ctx.ellipse(side * r * 0.72, r * 0.55, r * 0.22, r * 0.15, side * 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });

    // Expressive Eyes
    if (mole.state === 'STUNNED') {
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 3;
      [-1, 1].forEach((side) => {
        const ex = side * r * 0.34;
        const ey = -r * 0.24;
        ctx.beginPath();
        ctx.moveTo(ex - 6, ey - 6);
        ctx.lineTo(ex + 6, ey + 6);
        ctx.moveTo(ex + 6, ey - 6);
        ctx.lineTo(ex - 6, ey + 6);
        ctx.stroke();
      });
    } else {
      ctx.fillStyle = mole.kind === MoleKind.SHIELD_BOSS ? '#fde047' : '#0f172a';
      [-1, 1].forEach((side) => {
        const ex = side * r * 0.34;
        const ey = -r * 0.24;
        ctx.beginPath();
        ctx.arc(ex, ey, Math.max(4, r * 0.12), 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex - r * 0.04, ey - r * 0.04, Math.max(1.5, r * 0.045), 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = mole.kind === MoleKind.SHIELD_BOSS ? '#fde047' : '#0f172a';
      });
    }

    // Cheek Blush & Whiskers!
    ctx.fillStyle = 'rgba(251, 113, 133, 0.55)';
    [-1, 1].forEach((side) => {
      ctx.beginPath();
      ctx.ellipse(side * r * 0.52, -r * 0.04, r * 0.14, r * 0.09, 0, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = 1.6;
    [-1, 1].forEach((side) => {
      [-0.04, 0.08].forEach((wy) => {
        ctx.beginPath();
        ctx.moveTo(side * r * 0.34, wy * r);
        ctx.lineTo(side * r * 0.72, (wy - 0.04) * r);
        ctx.stroke();
      });
    });

    // Nose & Buck Tooth
    ctx.fillStyle = '#fb7185';
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.18, r * 0.13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(-5, r * 0.14, 10, 7, 2);
    ctx.fill();
    ctx.stroke();

    // Helmet / Crown / Heart / Giant Energy Shield Dome!
    if (mole.kind === MoleKind.HELMET && mole.hp >= 2) {
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#a16207';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, -r * 0.45, r * 0.88, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(-4, -r * 1.26, 8, r * 0.7, 3);
      ctx.fill();
    } else if (mole.kind === MoleKind.GOLDEN) {
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-14, -r * 0.85);
      ctx.lineTo(-10, -r * 1.25);
      ctx.lineTo(0, -r * 1.0);
      ctx.lineTo(10, -r * 1.25);
      ctx.lineTo(14, -r * 0.85);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (mole.kind === MoleKind.HEAL) {
      ctx.font = '900 18px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('💖', 0, -r * 0.88);
    } else if (mole.kind === MoleKind.TWIN) {
      // Twin lightning headband + glowing co-op ring if partner is primed!
      ctx.fillStyle = '#f0abfc';
      ctx.strokeStyle = '#701a75';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-r * 0.82, -r * 0.62, r * 1.64, 9, 4);
      ctx.fill();
      ctx.stroke();
      ctx.font = '900 16px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(mole.twinHitWindow > 0 ? '⚡READY!' : '👯', 0, -r * 0.86);
    } else if (mole.kind === MoleKind.TRICKSTER) {
      // Ninja Stealth Headband + Cool Shades + Smoke Puff Emblem
      ctx.fillStyle = '#1e1b4b';
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-r * 0.86, -r * 0.60, r * 1.72, 10, 4);
      ctx.fill();
      ctx.stroke();
      // Pointed stealth goggles over eyes
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.roundRect(-r * 0.62, -r * 0.36, r * 1.24, r * 0.24, 5);
      ctx.fill();
      ctx.font = '900 16px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(mole.teleportsLeft > 0 ? '💨' : '🥷', 0, -r * 0.86);
    } else if (mole.kind === MoleKind.ICE) {
      // Frosted Ice Crystal Crown!
      ctx.fillStyle = '#cffafe';
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-12, -r * 0.84);
      ctx.lineTo(-6, -r * 1.24);
      ctx.lineTo(0, -r * 0.96);
      ctx.lineTo(6, -r * 1.24);
      ctx.lineTo(12, -r * 0.84);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.font = '900 16px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('❄️', 0, -r * 0.90);
    } else if (mole.kind === MoleKind.GIANT_HAMMER) {
      // Miniature glowing power-up hammer icon!
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#9a3412';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-14, -r * 1.18, 28, 16, 4);
      ctx.fill();
      ctx.stroke();
      ctx.font = '900 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🔨', 0, -r * 0.96);
    } else if (mole.kind === MoleKind.SHIELD_BOSS && mole.hp > 0) {
      const shieldAlpha = mole.shieldFlash > 0 ? 0.65 : 0.30;
      ctx.fillStyle = `rgba(56, 189, 248, ${shieldAlpha})`;
      ctx.strokeStyle = mole.shieldFlash > 0 ? '#ffffff' : '#38bdf8';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, -r * 0.08, r * 1.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Inner shield ring detail
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -r * 0.08, r * 1.12, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }

    ctx.restore();
  }

  _renderHammer(ctx, hammer, primaryColor, rimColor) {
    if (!hammer.active) return;
    ctx.save();
    ctx.translate(hammer.x, hammer.y);
    const swingRad = hammer.swingTimer > 0 ? -0.95 * (hammer.swingTimer / 0.20) : 0.22;
    ctx.rotate(swingRad);

    const isFever = this.feverTimer > 0;
    const isGiant = this.giantHammerTimer > 0;
    const scale = isGiant ? 1.58 : isFever ? 1.22 : 1.0;
    ctx.scale(scale, scale);

    // Gripped Wooden Handle + Grip Tape
    ctx.fillStyle = '#f59e0b';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(4, -6, 48, 12, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(34, -6, 16, 12, 3);
    ctx.fill();

    // Big Squeaky Mallet Head (King Giant Hammer glows Fiery Gold/Orange!)
    ctx.fillStyle = isGiant ? '#fb923c' : isFever ? '#fde047' : primaryColor;
    ctx.strokeStyle = isGiant ? '#fde047' : isFever ? '#f97316' : rimColor;
    ctx.lineWidth = isGiant ? 4.5 : 3.5;
    ctx.beginPath();
    ctx.roundRect(-24, -28, 36, 56, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.beginPath();
    ctx.roundRect(-16, -24, 20, 8, 4);
    ctx.fill();

    ctx.restore();
  }

  _renderHUD(ctx, w, h) {
    ctx.save();
    ctx.font = '800 14px system-ui, sans-serif';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';

    ctx.textAlign = 'left';
    const buffs = [];
    if (this.feverTimer > 0) buffs.push(`🔥2배(${this.feverTimer.toFixed(1)}s)`);
    if (this.slowTimer > 0) buffs.push(`❄️슬로우(${this.slowTimer.toFixed(1)}s)`);
    if (this.giantHammerTimer > 0) buffs.push(`🔨왕망치(${this.giantHammerTimer.toFixed(1)}s)`);
    if (this.rushTimer > 0) buffs.push(`🌧️러시(${this.rushTimer.toFixed(1)}s)`);
    const buffStr = buffs.length > 0 ? ` · ${buffs.join(' ')}` : '';
    const leftTxt = this.boss
      ? `🛡️ 거대 보스! 위에서 마구 휘두르세요! (${this.boss.hp} 남음)`
      : `🔨 양손 내리치기 · 콤보 ${this.combo}${buffStr}`;
    ctx.strokeText(leftTxt, 26, h - 22);
    ctx.fillStyle = this.boss || this.feverTimer > 0 ? '#fde047' : '#f8fafc';
    ctx.fillText(leftTxt, 26, h - 22);

    ctx.textAlign = 'right';
    const nextExpandIn =
      this.activeHoleCount < MAX_HOLE_COUNT
        ? ` (다음 구멍 ${HOLE_EXPAND_INTERVAL - (this.whackedCount % HOLE_EXPAND_INTERVAL)}마리)`
        : '';
    const rightTxt = `🕳️ 구멍 ${this.activeHoleCount}/${MAX_HOLE_COUNT}${nextExpandIn} · 💥 ${this.whackedCount}`;
    ctx.strokeText(rightTxt, w - 26, h - 22);
    ctx.fillStyle = '#fde047';
    ctx.fillText(rightTxt, w - 26, h - 22);
    ctx.restore();
  }
}
