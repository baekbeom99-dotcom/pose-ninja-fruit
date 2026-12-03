/**
 * Whack-A-Mole Mode Core Engine ("🔨 두더지 잡기")
 *
 * Controls:
 *   - MediaPipe Pose tracks both hands (Left & Right toy mallets) in mirrored coordinates
 *   - Downward smash motion (vy >= 165) bonks regular moles; rapid up-down smash shakes down Shield Bosses!
 *   - Mouse move aims + Click/Touch or keys 1-9 / Q,W,E,A,S,D,Z,X,C smash holes cleanly without webcam
 *
 * Progression & Mole Varieties:
 *   - Starts with 4 burrows (2x2) and expands progressively up to 9 burrows (3x3) as moles are whacked!
 *   - NORMAL: Standard goofy mole (+10 pts)
 *   - GOLDEN: Shiny crown golden mole (+35 pts)
 *   - HELMET: Hard-hat mole requiring 2 hits (1st breaks helmet +5, 2nd bonks +25)
 *   - SHIELD_BOSS: Glowing energy-shield giant mole requiring rapid multi-hits (6 hits) to shatter (+100 & +1❤️)
 *   - HEAL: Pink heart mole (+1❤️ & +15 pts)
 *   - BOMB & DECOY_BOMB (Mole-costumed Bomb): DO NOT HIT! (-1❤️ & resets combo; safe if ignored)
 */

import { soundManager } from '../../audio/soundManager.js';

export const MoleKind = {
  NORMAL: 'NORMAL',
  GOLDEN: 'GOLDEN',
  HELMET: 'HELMET',
  SHIELD_BOSS: 'SHIELD_BOSS',
  HEAL: 'HEAL',
  BOMB: 'BOMB',
  DECOY_BOMB: 'DECOY_BOMB'
};

export const INITIAL_HOLE_COUNT = 4;
export const MAX_HOLE_COUNT = 9;
export const SHIELD_BOSS_HP = 6;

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
    this.elapsedTime = 0;
    this.spawnTimer = 0.6;
    this.shakeTimer = 0;

    this.holes = [];
    this.particles = [];
    this.floatingTexts = [];

    this.hammers = {
      LEFT: { x: width * 0.32, y: height * 0.55, prevY: height * 0.55, vy: 0, active: false, swingTimer: 0, cooldown: 0 },
      RIGHT: { x: width * 0.68, y: height * 0.55, prevY: height * 0.55, vy: 0, active: false, swingTimer: 0, cooldown: 0 }
    };

    this.pointerPos = null;

    this.onScore = () => {};
    this.onLivesChanged = () => {};
    this.onGameOver = () => {};

    this.reset();
  }

  /**
   * Generates balanced burrow coordinates for `count` active holes (4 up to 9).
   */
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
    const topY = numRows === 2 ? clamp(h * 0.43, 200, 320) : clamp(h * 0.34, 175, 255);
    const botY = clamp(h * 0.78, 380, h - 110);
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
    // Expand every 4 whacked moles: 4 -> 5 -> 6 -> 7 -> 8 -> 9 max!
    const targetCount = Math.min(MAX_HOLE_COUNT, INITIAL_HOLE_COUNT + Math.floor(this.whackedCount / 4));
    if (targetCount > this.activeHoleCount) {
      this.activeHoleCount = targetCount;
      this._syncHoleLayouts();
      const newest = this.holes[this.holes.length - 1];
      if (newest) {
        this._spawnBurst(newest.x, newest.y, '#4ade80', 16, 180);
      }
      this._spawnFloatingText(
        `🕳️ 구멍 확장! (${this.activeHoleCount}개 구멍!)`,
        this.width * 0.5,
        150,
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
    this._syncHoleLayouts();
  }

  reset() {
    this.score = 0;
    this.lives = this.maxLives;
    this.whackedCount = 0;
    this.activeHoleCount = INITIAL_HOLE_COUNT;
    this.combo = 0;
    this.feverTimer = 0;
    this.elapsedTime = 0;
    this.spawnTimer = 0.5;
    this.shakeTimer = 0;
    this.particles = [];
    this.floatingTexts = [];
    this.pointerPos = null;

    this.hammers.LEFT = { x: this.width * 0.32, y: this.height * 0.55, prevY: this.height * 0.55, vy: 0, active: false, swingTimer: 0, cooldown: 0 };
    this.hammers.RIGHT = { x: this.width * 0.68, y: this.height * 0.55, prevY: this.height * 0.55, vy: 0, active: false, swingTimer: 0, cooldown: 0 };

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
    this.pointerPos = { x, y };
    this.hammers.RIGHT.x = x;
    this.hammers.RIGHT.y = y;
    this.hammers.RIGHT.active = true;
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
    return this._checkHammerStrike(x, y, h);
  }

  whackHole(holeIndex) {
    if (this.state !== 'PLAYING') return false;
    const hole = this.holes[holeIndex];
    if (!hole) return false;
    return this.whackAt(hole.x, hole.y - 24);
  }

  _pickRandomMoleKind() {
    const r = this.rng();
    if (r < 0.44) return MoleKind.NORMAL;
    if (r < 0.59) return MoleKind.HELMET;
    if (r < 0.70) return MoleKind.GOLDEN;
    if (r < 0.80) return MoleKind.SHIELD_BOSS;
    if (r < 0.88) return MoleKind.DECOY_BOMB;
    if (r < 0.94) return MoleKind.BOMB;
    return MoleKind.HEAL;
  }

  spawnMole(holeIdx = null, kindOverride = null) {
    const emptyHoles = this.holes.filter((h) => !h.mole);
    if (emptyHoles.length === 0) return null;

    let hole = null;
    if (holeIdx != null && this.holes[holeIdx] && !this.holes[holeIdx].mole) {
      hole = this.holes[holeIdx];
    } else {
      hole = emptyHoles[Math.floor(this.rng() * emptyHoles.length)];
    }

    const kind = kindOverride || this._pickRandomMoleKind();
    const speedFactor = Math.max(0.58, 1.0 - this.elapsedTime / 150);
    let stayDuration = 2.05 * speedFactor;
    let hp = 1;

    if (kind === MoleKind.GOLDEN) {
      stayDuration = 1.25 * speedFactor;
    } else if (kind === MoleKind.HELMET) {
      hp = 2;
      stayDuration = 2.6 * speedFactor;
    } else if (kind === MoleKind.SHIELD_BOSS) {
      hp = SHIELD_BOSS_HP;
      stayDuration = 4.3 * speedFactor; // Ample time for rapid multi-whack barrage!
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
      shieldFlash: 0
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

      if (lm) {
        const pt = this._extractHandPos(lm, p.wr, p.idx, mirror);
        if (pt) {
          h.prevY = h.y;
          h.x += (pt.x - h.x) * Math.min(1, dt * 28);
          h.y += (pt.y - h.y) * Math.min(1, dt * 28);
          h.vy = (h.y - h.prevY) / Math.max(0.001, dt);
          h.active = true;

          // Rapid shake/pummel allowed on Shield Boss (|vy| >= 115), crisp downward smash on normal moles (vy >= 165)
          const overShieldBoss = this.holes.some((hole) => {
            const m = hole.mole;
            if (!m || m.kind !== MoleKind.SHIELD_BOSS || m.state === 'STUNNED') return false;
            const moleY = hole.y - m.popProgress * hole.rx * 0.72;
            return Math.hypot(h.x - hole.x, h.y - moleY) <= hole.rx * 1.25;
          });

          const smashTriggered = overShieldBoss ? Math.abs(h.vy) >= 115 : h.vy >= 165;
          if (smashTriggered && h.cooldown <= 0) {
            h.swingTimer = 0.2;
            const struck = this._checkHammerStrike(h.x, h.y, h);
            if (struck) {
              h.cooldown = overShieldBoss ? 0.06 : 0.16;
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
    let hitAny = false;
    for (const hole of this.holes) {
      const m = hole.mole;
      if (!m || m.state === 'STUNNED' || m.popProgress < 0.25) continue;

      const moleY = hole.y - m.popProgress * hole.rx * 0.72;
      const dx = hx - hole.x;
      const dy = hy - moleY;
      const hitRadius = hole.rx * 1.18;

      if (dx * dx + dy * dy <= hitRadius * hitRadius) {
        hitAny = true;
        this._hitMole(hole);
        break;
      }
    }
    return hitAny;
  }

  _hitMole(hole) {
    const m = hole.mole;
    if (!m) return;
    const hitY = hole.y - m.popProgress * hole.rx * 0.75;

    // Bomb or Mole-costumed Decoy Bomb -> explodes on hit!
    if (m.kind === MoleKind.BOMB || m.kind === MoleKind.DECOY_BOMB) {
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
        wasDecoy ? '🎭💥 앗! 두더지 탈 쓴 폭탄! -1❤️' : '💥 폭탄 펑! -1❤️',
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

    m.hp--;

    // Shield Boss still has barrier layers left -> chip score + rapid hit flash!
    if (m.kind === MoleKind.SHIELD_BOSS && m.hp > 0) {
      m.shieldFlash = 0.14;
      const chipPts = this.feverTimer > 0 ? 16 : 8;
      this._addScore(chipPts);
      this._spawnBurst(hole.x, hitY - 12, '#38bdf8', 8, 170);
      this._spawnFloatingText(`🛡️ 방어막 ${m.hp} 남음! 마구 두드려! +${chipPts}`, hole.x, hitY - 34, '#38bdf8', 1.08);
      if (this.sound && typeof this.sound.playMoleShieldHit === 'function') this.sound.playMoleShieldHit();
      return;
    }

    if (m.hp > 0) {
      // Helmet knocked off! +5 chip points
      const pts = this.feverTimer > 0 ? 10 : 5;
      this._addScore(pts);
      this._spawnBurst(hole.x, hitY - 14, '#facc15', 10, 160);
      this._spawnFloatingText('⛑️ 헬멧 깨짐! 한 번 더!', hole.x, hitY - 30, '#fde047', 1.12);
      if (this.sound && typeof this.sound.playMoleHelmet === 'function') this.sound.playMoleHelmet();
      return;
    }

    // Stunned & defeated!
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

    if (m.kind === MoleKind.SHIELD_BOSS) {
      basePts = 100;
      label = '🛡️💥 방어막 격파!';
      color = '#38bdf8';
      this.shakeTimer = 0.35;
      if (this.lives < this.maxLives) {
        this.lives++;
        this.onLivesChanged(this.lives);
        if (this.ui) {
          this.ui.updateLives(this.lives, this.maxLives);
          if (typeof this.ui.showHeal === 'function') this.ui.showHeal();
        }
      }
      if (this.sound && typeof this.sound.playMoleShieldBreak === 'function') this.sound.playMoleShieldBreak();
    } else if (m.kind === MoleKind.GOLDEN) {
      basePts = 35;
      label = '👑 GOLDEN';
      color = '#fde047';
      if (this.sound && typeof this.sound.playMoleGolden === 'function') this.sound.playMoleGolden();
    } else if (m.kind === MoleKind.HELMET) {
      basePts = 25;
      label = '💥 SMASH';
      color = '#38bdf8';
      if (this.sound && typeof this.sound.playMoleBonk === 'function') this.sound.playMoleBonk();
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
    this._spawnBurst(hole.x, hitY, color, m.kind === MoleKind.SHIELD_BOSS ? 24 : 14, 210);
    const comboStr = this.combo >= 3 ? ` (${this.combo}🔥)` : '';
    this._spawnFloatingText(`${label} +${totalPts}${comboStr}`, hole.x, hitY - 26, color, 1.2);

    // Check if hole count expands (4 -> 5 -> ... -> 9)!
    this._checkHoleExpansion();
  }

  _handleMissedMole(hole) {
    const m = hole.mole;
    if (!m) return;
    hole.mole = null;

    // Bombs, Decoy Bombs, and Heal moles vanish harmlessly when ignored!
    if (m.kind === MoleKind.BOMB || m.kind === MoleKind.DECOY_BOMB || m.kind === MoleKind.HEAL) return;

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

    for (const hole of this.holes) {
      if (hole.spawnPopAnim > 0) {
        hole.spawnPopAnim = Math.max(0, hole.spawnPopAnim - dt * 2.5);
      }
      if (hole.mole && hole.mole.shieldFlash > 0) {
        hole.mole.shieldFlash = Math.max(0, hole.mole.shieldFlash - dt);
      }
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

    // Update hand mallets & smash detection
    this._updateHammers(poses, safeDt, mirror);

    // Pop-up spawner (accelerates smoothly with active holes & time)
    this.spawnTimer -= safeDt;
    if (this.spawnTimer <= 0) {
      this.spawnMole();
      const holeScale = Math.max(0.65, 1.0 - (this.activeHoleCount - INITIAL_HOLE_COUNT) * 0.06);
      const baseInt = Math.max(0.42, (1.08 - Math.min(0.55, this.elapsedTime * 0.0075)) * holeScale);
      this.spawnTimer = baseInt * (0.72 + this.rng() * 0.48);
    }

    // Animate holes
    for (const hole of this.holes) {
      const m = hole.mole;
      if (!m) continue;

      if (m.state === 'UP') {
        m.popProgress += safeDt * 4.8;
        if (m.popProgress >= 1.0) {
          m.popProgress = 1.0;
          m.state = 'HOLD';
          m.timer = 0;
        }
      } else if (m.state === 'HOLD') {
        m.timer += safeDt;
        if (m.timer >= m.stayDuration) {
          m.state = 'DOWN';
        }
      } else if (m.state === 'DOWN') {
        m.popProgress -= safeDt * 4.2;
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

    // 1. Sunny Garden Meadow Backdrop (semi-transparent so player sees camera silhouette!)
    const lawnGrad = ctx.createLinearGradient(0, h * 0.22, 0, h);
    lawnGrad.addColorStop(0, 'rgba(22, 101, 52, 0.46)');
    lawnGrad.addColorStop(1, 'rgba(20, 83, 45, 0.78)');
    ctx.fillStyle = lawnGrad;
    ctx.beginPath();
    ctx.roundRect(24, Math.max(108, h * 0.20), w - 48, h - Math.max(108, h * 0.20) - 18, 28);
    ctx.fill();

    // 2. Render active Mole Burrows (4 expanding up to 9!)
    for (const hole of this.holes) {
      this._renderHole(ctx, hole);
    }

    // 3. Render Left & Right Toy Mallets
    this._renderHammer(ctx, this.hammers.LEFT, '#38bdf8', '#0284c7');
    this._renderHammer(ctx, this.hammers.RIGHT, '#fb7185', '#e11d48');

    // 4. Particles & Popups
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

    // 5. Bottom HUD
    this._renderHUD(ctx, w, h);

    ctx.restore();
  }

  _renderHole(ctx, hole) {
    const { x, y, rx, ry, mole } = hole;
    const scalePop = hole.spawnPopAnim ? 1 + Math.sin(hole.spawnPopAnim * Math.PI) * 0.25 : 1;

    ctx.save();
    ctx.translate(x, y);
    if (scalePop !== 1) ctx.scale(scalePop, scalePop);
    ctx.translate(-x, -y);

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
      ctx.rect(x - rx * 1.35, y - rx * 2.1, rx * 2.7, rx * 2.1);
      ctx.clip();

      const bodyR = mole.kind === MoleKind.SHIELD_BOSS ? rx * 0.78 : rx * 0.68;
      const moleY = y + bodyR * 0.55 - mole.popProgress * (bodyR * 1.38);
      this._renderMoleSprite(ctx, mole, x, moleY, bodyR);
      ctx.restore();
    }

    // Front dirt mound rim
    ctx.fillStyle = '#92400e';
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(x, y + ry * 0.65, rx * 1.05, ry * 0.44, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  _renderMoleSprite(ctx, mole, mx, my, r) {
    ctx.save();
    ctx.translate(mx, my);
    if (mole.state === 'STUNNED') {
      ctx.scale(1.16, 0.72);
    }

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

    // Decoy Bomb: looks like a mole wearing a zipped brown disguise over a dark red-rimmed bomb core!
    const isDecoy = mole.kind === MoleKind.DECOY_BOMB;
    if (isDecoy) {
      // Peeking sizzling fuse sticking through the mole hood!
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(4, -r * 0.92);
      ctx.quadraticCurveTo(14, -r * 1.24, 22, -r * 1.12);
      ctx.stroke();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(22, -r * 1.12, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(22, -r * 1.12, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    const bodyColor =
      mole.kind === MoleKind.GOLDEN
        ? '#facc15'
        : mole.kind === MoleKind.HEAL
          ? '#f472b6'
          : mole.kind === MoleKind.HELMET
            ? '#a16207'
            : mole.kind === MoleKind.SHIELD_BOSS
              ? '#4338ca'
              : isDecoy
                ? '#78350f' // Slightly darker costume brown with red rim danger hint
                : '#b45309';

    // Rounded Mole Body
    ctx.fillStyle = bodyColor;
    ctx.strokeStyle = isDecoy ? '#ef4444' : '#451a03';
    ctx.lineWidth = isDecoy ? 3.5 : 3;
    ctx.beginPath();
    ctx.arc(0, 0, r, Math.PI, 0);
    ctx.lineTo(r, r * 0.8);
    ctx.lineTo(-r, r * 0.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Decoy Bomb mask stitching line & peeking dark bomb slit!
    if (isDecoy) {
      ctx.strokeStyle = '#fca5a5';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-r * 0.55, -r * 0.52);
      ctx.lineTo(r * 0.55, -r * 0.52);
      ctx.stroke();
    }

    // Cream Belly / Snout Patch
    ctx.fillStyle = isDecoy ? '#fecaca' : '#fef3c7';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.14, r * 0.56, r * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();

    // Eyes
    if (mole.state === 'STUNNED') {
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2.8;
      [-1, 1].forEach((side) => {
        const ex = side * r * 0.34;
        const ey = -r * 0.24;
        ctx.beginPath();
        ctx.moveTo(ex - 5, ey - 5);
        ctx.lineTo(ex + 5, ey + 5);
        ctx.moveTo(ex + 5, ey - 5);
        ctx.lineTo(ex - 5, ey + 5);
        ctx.stroke();
      });
    } else {
      ctx.fillStyle = isDecoy ? '#dc2626' : '#0f172a';
      [-1, 1].forEach((side) => {
        ctx.beginPath();
        ctx.arc(side * r * 0.34, -r * 0.24, Math.max(4, r * 0.12), 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(side * r * 0.34 - 2, -r * 0.24 - 2, Math.max(1.5, r * 0.045), 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = isDecoy ? '#dc2626' : '#0f172a';
      });
      if (isDecoy) {
        // Sneaky furrowed brow over costume eyes!
        ctx.strokeStyle = '#450a0a';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(-r * 0.5, -r * 0.44);
        ctx.lineTo(-r * 0.16, -r * 0.32);
        ctx.moveTo(r * 0.5, -r * 0.44);
        ctx.lineTo(r * 0.16, -r * 0.32);
        ctx.stroke();
      }
    }

    // Nose & Buck Tooth (or cheeky bomb grin)
    ctx.fillStyle = isDecoy ? '#ef4444' : '#fb7185';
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

    // Hat / Crown / Heart / Energy Shield Dome!
    if (mole.kind === MoleKind.HELMET && mole.hp >= 2) {
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#a16207';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, -r * 0.45, r * 0.88, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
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
    } else if (mole.kind === MoleKind.SHIELD_BOSS && mole.hp > 0) {
      // Glowing Translucent Energy Shield Barrier + Remaining Hit Counter Bar!
      const shieldAlpha = mole.shieldFlash > 0 ? 0.65 : 0.32;
      ctx.fillStyle = `rgba(56, 189, 248, ${shieldAlpha})`;
      ctx.strokeStyle = mole.shieldFlash > 0 ? '#ffffff' : '#38bdf8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, -r * 0.1, r * 1.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Remaining shield HP bar & count badge
      const bw = r * 1.5;
      const ratio = clamp(mole.hp / mole.maxHp, 0, 1);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.beginPath();
      ctx.roundRect(-bw * 0.5, -r * 1.48, bw, 11, 5);
      ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.roundRect(-bw * 0.5, -r * 1.48, bw * ratio, 11, 5);
      ctx.fill();
      ctx.font = '900 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fde047';
      ctx.fillText(`🛡️ x${mole.hp} 연타!`, 0, -r * 1.58);
    }

    ctx.restore();
  }

  _renderHammer(ctx, hammer, primaryColor, rimColor) {
    if (!hammer.active) return;
    ctx.save();
    ctx.translate(hammer.x, hammer.y);
    const swingRad = hammer.swingTimer > 0 ? -0.95 * (hammer.swingTimer / 0.22) : 0.22;
    ctx.rotate(swingRad);

    const isFever = this.feverTimer > 0;
    const scale = isFever ? 1.22 : 1.0;
    ctx.scale(scale, scale);

    ctx.fillStyle = '#f59e0b';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(4, -6, 46, 12, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isFever ? '#fde047' : primaryColor;
    ctx.strokeStyle = isFever ? '#f97316' : rimColor;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.roundRect(-24, -28, 36, 56, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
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
    const leftTxt =
      this.feverTimer > 0
        ? `🔥 피버 2배!! (${this.feverTimer.toFixed(1)}s) · 콤보 ${this.combo}`
        : `🔨 양손 내리치기 (🛡️방어막은 마구 연타!) · 콤보 ${this.combo}`;
    ctx.strokeText(leftTxt, 26, h - 22);
    ctx.fillStyle = this.feverTimer > 0 ? '#fde047' : '#f8fafc';
    ctx.fillText(leftTxt, 26, h - 22);

    ctx.textAlign = 'right';
    const rightTxt = `🕳️ 구멍 ${this.activeHoleCount}/${MAX_HOLE_COUNT} · 💥 격파 ${this.whackedCount} · 🎭탈쓴폭탄 조심!`;
    ctx.strokeText(rightTxt, w - 26, h - 22);
    ctx.fillStyle = '#fde047';
    ctx.fillText(rightTxt, w - 26, h - 22);
    ctx.restore();
  }
}
