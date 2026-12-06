import {
  KID_STRETCH_POSES,
  PASS_FIT_THRESHOLD,
  createNeutralAvatarState,
  extractNormalizedAvatarTarget,
  computeAvatarSkeletonPoints,
  evaluatePoseMatch,
  normVec
} from './holePoses.js';

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function lerpAvatarState(cur, target, t) {
  const lerpVec = (a, b, fbX, fbY) =>
    normVec(lerp(a.x, b.x, t), lerp(a.y, b.y, t), fbX, fbY);

  return {
    facing: lerp(cur.facing || 0, target.facing || 0, t),
    leftUpper: lerpVec(cur.leftUpper, target.leftUpper, -0.34, 0.94),
    leftFore: lerpVec(cur.leftFore, target.leftFore, -0.18, 0.98),
    rightUpper: lerpVec(cur.rightUpper, target.rightUpper, 0.34, 0.94),
    rightFore: lerpVec(cur.rightFore, target.rightFore, 0.18, 0.98),
    leftThigh: lerpVec(
      cur.leftThigh || normVec(-0.12, 0.99),
      target.leftThigh || normVec(-0.12, 0.99),
      -0.12,
      0.99
    ),
    leftShin: lerpVec(
      cur.leftShin || normVec(-0.04, 1.0),
      target.leftShin || normVec(-0.04, 1.0),
      -0.04,
      1.0
    ),
    rightThigh: lerpVec(
      cur.rightThigh || normVec(0.12, 0.99),
      target.rightThigh || normVec(0.12, 0.99),
      0.12,
      0.99
    ),
    rightShin: lerpVec(
      cur.rightShin || normVec(0.04, 1.0),
      target.rightShin || normVec(0.04, 1.0),
      0.04,
      1.0
    ),
    torsoLean: lerp(cur.torsoLean || 0, target.torsoLean || 0, t),
    crouch: lerp(cur.crouch || 0, target.crouch || 0, t),
    headTilt: lerp(cur.headTilt || 0, target.headTilt || 0, t),
    hasLivePose: Boolean(target.hasLivePose),
    hasLiveLegs: Boolean(target.hasLiveLegs)
  };
}

export const QUICK_POSE_LABELS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', 'Q', 'E'];

/**
 * Computes progressive stage level & wall speed multiplier.
 * Every 3 cleared walls increases level and clearly speeds up approaching walls!
 */
export function getStageSpeedProfile(wallsCleared = 0) {
  const level = 1 + Math.floor(Math.max(0, wallsCleared) / 3);
  const durations = [5.4, 4.4, 3.6, 2.95, 2.45];
  const duration =
    level <= durations.length
      ? durations[level - 1]
      : Math.max(1.78, 2.45 - (level - durations.length) * 0.18);
  const speedMultiplier = +(durations[0] / duration).toFixed(2);
  const betweenWallDelay = Math.max(0.42, 0.85 - (level - 1) * 0.09);
  return { level, duration, speedMultiplier, betweenWallDelay };
}

/**
 * Hole in the Wall ("🤸 홀 인 더 월") - TV Studio Kids Healthy Stretching Mode
 * - Fixed-position athletic mascot in horizontal center (NO lateral translation)
 * - Tracks live arms, legs, crouch, torso lean, and sideways orientation
 * - Progressive speed escalation per stage inside a vibrant TV variety studio set
 */
export class HoleEngine {
  constructor(width, height, ui, sound, rng = Math.random) {
    this.width = width;
    this.height = height;
    this.ui = ui;
    this.sound = sound;
    this.rng = rng;

    this.onScore = null;
    this.onLivesChanged = null;
    this.onGameOver = null;

    this.isActive = false;
    this.poses = KID_STRETCH_POSES;

    this.score = 0;
    this.lives = 3;
    this.maxLives = 3;
    this.streak = 0;
    this.bestStreak = 0;
    this.wallsCleared = 0;
    this.level = 1;
    this.speedMultiplier = 1.0;

    this.avatar = createNeutralAvatarState();
    this.avatarTarget = createNeutralAvatarState();
    this.presetPoseIndex = null;
    this.standingShoulderY = null;
    this.lastEval = evaluatePoseMatch(this.avatar, this.poses[0]);

    this.currentWall = null;
    this.flybyWalls = [];
    this.betweenWallTimer = 0;
    this.lastPoseIndex = -1;

    this.particles = [];
    this.popups = [];
    this.shakeTimer = 0;
    this.flashTimer = 0;
    this.flashColor = '#22c55e';
    this.elapsedTime = 0;
    this.floorScroll = 0;
  }

  resize(width, height) {
    this.width = width;
    this.height = height;
  }

  start() {
    this.reset();
    this.isActive = true;
    this.betweenWallTimer = 0.5;
    this.spawnWall();
    this.ui?.updateScore?.(this.score, this.score);
    this.ui?.updateLives?.(this.lives);
  }

  stop() {
    this.isActive = false;
  }

  reset() {
    this.score = 0;
    this.lives = this.maxLives;
    this.streak = 0;
    this.bestStreak = 0;
    this.wallsCleared = 0;
    this.level = 1;
    this.speedMultiplier = 1.0;

    this.avatar = createNeutralAvatarState();
    this.avatarTarget = createNeutralAvatarState();
    this.presetPoseIndex = null;
    this.standingShoulderY = null;

    this.currentWall = null;
    this.flybyWalls = [];
    this.betweenWallTimer = 0;
    this.lastPoseIndex = -1;

    this.particles = [];
    this.popups = [];
    this.shakeTimer = 0;
    this.flashTimer = 0;
    this.elapsedTime = 0;
    this.floorScroll = 0;
    this.lastEval = evaluatePoseMatch(this.avatar, this.poses[0]);
  }

  /**
   * Keyboard / click preset fallback so players without full-body webcam framing can still enjoy every pose.
   */
  setPresetPose(indexOrId) {
    let idx = -1;
    if (typeof indexOrId === 'number') {
      idx = indexOrId;
    } else if (typeof indexOrId === 'string') {
      idx = this.poses.findIndex((p) => p.id === indexOrId);
    }
    if (idx < 0 || idx >= this.poses.length) return false;

    const p = this.poses[idx];
    this.presetPoseIndex = idx;
    this.avatarTarget = {
      facing: p.facing || 0,
      leftUpper: { ...p.leftUpper },
      leftFore: { ...p.leftFore },
      rightUpper: { ...p.rightUpper },
      rightFore: { ...p.rightFore },
      leftThigh: { ...(p.leftThigh || normVec(-0.12, 0.99)) },
      leftShin: { ...(p.leftShin || normVec(-0.04, 1.0)) },
      rightThigh: { ...(p.rightThigh || normVec(0.12, 0.99)) },
      rightShin: { ...(p.rightShin || normVec(0.04, 1.0)) },
      torsoLean: p.torsoLean || 0,
      crouch: p.crouch || 0,
      headTilt: p.headTilt || 0,
      hasLivePose: false,
      hasLiveLegs: true
    };
    return true;
  }

  clearPresetPose() {
    this.presetPoseIndex = null;
    this.avatarTarget = createNeutralAvatarState();
  }

  getAvatarOrigin() {
    return {
      originX: this.width * 0.5,
      floorY: this.height * 0.80,
      unitScale: Math.min(this.width / 1280, this.height / 720) * 1.12
    };
  }

  _pickNextPoseIndex() {
    if (this.poses.length <= 1) return 0;
    let idx = Math.floor(this.rng() * this.poses.length);
    if (idx === this.lastPoseIndex) {
      idx = (idx + 1 + Math.floor(this.rng() * (this.poses.length - 1))) % this.poses.length;
    }
    this.lastPoseIndex = idx;
    return idx;
  }

  spawnWall(poseOverride = null) {
    const pose = poseOverride || this.poses[this._pickNextPoseIndex()];
    const profile = getStageSpeedProfile(this.wallsCleared);
    this.level = profile.level;
    this.speedMultiplier = profile.speedMultiplier;

    this.currentWall = {
      pose,
      z: 0.06,
      duration: profile.duration,
      speed: (1.0 - 0.06) / profile.duration,
      resolved: false
    };
    return this.currentWall;
  }

  _emitParticles(x, y, color, count = 20, speed = 260) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (this.rng() - 0.5) * 0.4;
      const spd = speed * (0.45 + this.rng() * 0.75);
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 60,
        size: 5 + this.rng() * 7,
        color,
        life: 0.7 + this.rng() * 0.45,
        maxLife: 1.15
      });
    }
  }

  _addPopup(text, color = '#22c55e', subtext = '') {
    this.popups.push({
      text,
      subtext,
      x: this.width * 0.5,
      y: this.height * 0.40,
      color,
      life: 1.65,
      maxLife: 1.65
    });
  }

  evaluateCurrentWall() {
    if (!this.currentWall || this.currentWall.resolved) return null;
    const wall = this.currentWall;
    wall.resolved = true;

    const evalRes = evaluatePoseMatch(this.avatar, wall.pose);
    const { originX, floorY, unitScale } = this.getAvatarOrigin();
    const burstY = floorY - 120 * unitScale;

    if (evalRes.passed) {
      const prevLevel = this.level;
      this.streak += 1;
      this.bestStreak = Math.max(this.bestStreak, this.streak);
      this.wallsCleared += 1;

      const profile = getStageSpeedProfile(this.wallsCleared);
      this.level = profile.level;
      this.speedMultiplier = profile.speedMultiplier;
      const leveledUp = this.level > prevLevel;

      const bonus = Math.round(evalRes.fitRatio * 60 + (this.level - 1) * 30);
      const pts = 100 + (this.streak - 1) * 25 + bonus;
      this.score += pts;

      let statusMsg = `${wall.pose.shortName} · 일치도 ${Math.round(evalRes.fitRatio * 100)}%`;
      if (this.streak > 0 && this.streak % 4 === 0 && this.lives < this.maxLives) {
        this.lives = Math.min(this.maxLives, this.lives + 1);
        statusMsg = '💖 4연속 통과 보너스! 하트 +1';
        this.ui?.updateLives?.(this.lives);
        this.onLivesChanged?.(this.lives);
      }

      this.onScore?.(this.score);
      this.ui?.updateScore?.(this.score, this.score);

      if (leveledUp) {
        this.sound?.playLevelUp?.(this.level);
        this.flashColor = '#facc15';
        this.flashTimer = 0.36;
        this._addPopup(
          `⚡ STAGE ${this.level}! 속도 ${this.speedMultiplier.toFixed(2)}x UP!`,
          '#fde047',
          `벽이 더 빠르게 다가와요! (+${pts}점)`
        );
      } else {
        this.sound?.playWallPass?.(this.streak);
        this.flashColor = '#22c55e';
        this.flashTimer = 0.28;
        this._addPopup(`✨ 완벽 통과! +${pts}점`, '#4ade80', statusMsg);
      }

      this._emitParticles(originX, burstY, wall.pose.wallColor || '#38bdf8', 28, 310);

      this.flybyWalls.push({
        pose: wall.pose,
        z: 1.0,
        passed: true,
        alpha: 0.92
      });
      this.currentWall = null;
      this.betweenWallTimer = profile.betweenWallDelay;
      return { passed: true, points: pts, leveledUp, level: this.level, evalRes };
    }

    // Crash!
    this.streak = 0;
    this.lives = Math.max(0, this.lives - 1);
    this.onLivesChanged?.(this.lives);
    this.ui?.updateLives?.(this.lives);
    this.sound?.playWallHit?.();

    this.shakeTimer = 0.42;
    this.flashColor = '#ef4444';
    this.flashTimer = 0.35;
    this._emitParticles(originX, burstY, '#fca5a5', 24, 340);
    this._addPopup(
      '💥 쿵! 스튜디오 수영장으로 퐁당!',
      '#f87171',
      evalRes.hint || `일치도 ${Math.round(evalRes.fitRatio * 100)}% (목표 ${Math.round(PASS_FIT_THRESHOLD * 100)}%)`
    );

    this.flybyWalls.push({
      pose: wall.pose,
      z: 1.0,
      passed: false,
      alpha: 0.9
    });
    this.currentWall = null;

    if (this.lives <= 0) {
      this.isActive = false;
      this.onGameOver?.();
      return { passed: false, gameOver: true, evalRes };
    }

    this.betweenWallTimer = getStageSpeedProfile(this.wallsCleared).betweenWallDelay;
    return { passed: false, gameOver: false, evalRes };
  }

  _getQuickBarLayout() {
    const total = this.poses.length;
    const cols = 6;
    const rows = Math.ceil(total / cols);
    const gapX = 6;
    const gapY = 5;
    const pillH = 26;
    const maxRowW = Math.min(this.width - 36, 980);
    const pillW = Math.floor((maxRowW - (cols - 1) * gapX) / cols);
    const rowW = cols * (pillW + gapX) - gapX;
    const startX = (this.width - rowW) * 0.5;
    const startY = this.height - (rows * (pillH + gapY) + 6);
    return { cols, rows, pillW, pillH, gapX, gapY, startX, startY };
  }

  handlePointerDown(x, y) {
    if (!this.isActive) return false;
    const layout = this._getQuickBarLayout();
    for (let i = 0; i < this.poses.length; i++) {
      const col = i % layout.cols;
      const row = Math.floor(i / layout.cols);
      const px = layout.startX + col * (layout.pillW + layout.gapX);
      const py = layout.startY + row * (layout.pillH + layout.gapY);
      if (x >= px && x <= px + layout.pillW && y >= py && y <= py + layout.pillH) {
        this.setPresetPose(i);
        return true;
      }
    }
    return false;
  }

  update(dt, _currentTime, poses = [], mirror = true) {
    if (!this.isActive) return;

    const safeDt = clamp(dt || 0.016, 0.001, 0.08);
    this.elapsedTime += safeDt;
    this.floorScroll = (this.floorScroll + safeDt * (1.2 + this.speedMultiplier * 0.65)) % 1;

    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - safeDt);
    if (this.flashTimer > 0) this.flashTimer = Math.max(0, this.flashTimer - safeDt);

    // 1. Live webcam joint tracking (NO lateral avatar position change — pure relative joint vectors + facing)
    const liveTarget = extractNormalizedAvatarTarget(poses, mirror, this.standingShoulderY);
    if (liveTarget) {
      const onSquatWall =
        this.currentWall && ((this.currentWall.pose.crouch || 0) >= 0.35 || (this.currentWall.pose.facing || 0) !== 0);
      if (this.standingShoulderY == null) {
        this.standingShoulderY = liveTarget.shoulderMidY;
      } else if (!onSquatWall) {
        const rate = liveTarget.shoulderMidY < this.standingShoulderY ? 0.08 : 0.015;
        this.standingShoulderY = lerp(this.standingShoulderY, liveTarget.shoulderMidY, rate);
      }
      this.presetPoseIndex = null;
      this.avatarTarget = liveTarget;
    } else if (this.presetPoseIndex == null) {
      this.avatarTarget = createNeutralAvatarState();
    }

    const blendRate = clamp(safeDt * 12, 0.08, 0.65);
    this.avatar = lerpAvatarState(this.avatar, this.avatarTarget, blendRate);

    // 2. Active approaching wall progression (accelerates cleanly as stage level climbs)
    if (this.currentWall) {
      this.lastEval = evaluatePoseMatch(this.avatar, this.currentWall.pose);
      this.currentWall.z += this.currentWall.speed * safeDt;
      if (this.currentWall.z >= 1.0) {
        this.currentWall.z = 1.0;
        this.evaluateCurrentWall();
      }
    } else if (this.isActive) {
      this.betweenWallTimer -= safeDt;
      if (this.betweenWallTimer <= 0) {
        this.spawnWall();
      }
    }

    // 3. Flyby walls zooming past camera
    for (let i = this.flybyWalls.length - 1; i >= 0; i--) {
      const fw = this.flybyWalls[i];
      fw.z += safeDt * (0.95 * this.speedMultiplier);
      fw.alpha -= safeDt * 2.4;
      if (fw.alpha <= 0 || fw.z > 1.38) {
        this.flybyWalls.splice(i, 1);
      }
    }

    // 4. Particles & popups
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * safeDt;
      p.y += p.vy * safeDt;
      p.vy += 420 * safeDt;
      p.life -= safeDt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.y -= 36 * safeDt;
      pop.life -= safeDt;
      if (pop.life <= 0) this.popups.splice(i, 1);
    }
  }

  _drawCapsuleBone(ctx, a, b, radius, fillStyle, strokeStyle = null, strokeWidth = 2) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len < 0.5) return;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (strokeStyle) {
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = radius * 2 + strokeWidth * 2;
      ctx.stroke();
    }
    ctx.strokeStyle = fillStyle;
    ctx.lineWidth = radius * 2;
    ctx.stroke();
    ctx.restore();
  }

  _drawSkeletonSilhouette(ctx, pts, scale, fillColor, rimColor = null, padding = 0) {
    const limbR = 14 * scale + padding;
    const torsoR = (22 - Math.abs(pts.facing || 0) * 6) * scale + padding;
    const headR = pts.headR + padding;

    // Legs
    this._drawCapsuleBone(ctx, pts.hipL, pts.kneeL, limbR * 0.95, fillColor, rimColor, 3);
    this._drawCapsuleBone(ctx, pts.kneeL, pts.footL, limbR * 0.88, fillColor, rimColor, 3);
    this._drawCapsuleBone(ctx, pts.hipR, pts.kneeR, limbR * 0.95, fillColor, rimColor, 3);
    this._drawCapsuleBone(ctx, pts.kneeR, pts.footR, limbR * 0.88, fillColor, rimColor, 3);

    // Torso
    this._drawCapsuleBone(ctx, pts.hipMid, pts.shMid, torsoR, fillColor, rimColor, 3);

    // Arms
    this._drawCapsuleBone(ctx, pts.shLeft, pts.elLeft, limbR * 0.85, fillColor, rimColor, 3);
    this._drawCapsuleBone(ctx, pts.elLeft, pts.wrLeft, limbR * 0.78, fillColor, rimColor, 3);
    this._drawCapsuleBone(ctx, pts.shRight, pts.elRight, limbR * 0.85, fillColor, rimColor, 3);
    this._drawCapsuleBone(ctx, pts.elRight, pts.wrRight, limbR * 0.78, fillColor, rimColor, 3);

    // Head (with optional sideways cap visor bump in cutout silhouette so direction is unmistakable!)
    ctx.save();
    ctx.beginPath();
    ctx.arc(pts.headCenter.x, pts.headCenter.y, headR, 0, Math.PI * 2);
    if (rimColor) {
      ctx.strokeStyle = rimColor;
      ctx.lineWidth = 6;
      ctx.stroke();
    }
    ctx.fillStyle = fillColor;
    ctx.fill();

    if (Math.abs(pts.facing || 0) >= 0.45) {
      const fDir = Math.sign(pts.facing);
      ctx.beginPath();
      ctx.moveTo(pts.headCenter.x + fDir * headR * 0.55, pts.headCenter.y - headR * 0.35);
      ctx.lineTo(pts.headCenter.x + fDir * (headR + 12 * scale), pts.headCenter.y - headR * 0.05);
      ctx.lineTo(pts.headCenter.x + fDir * headR * 0.75, pts.headCenter.y + headR * 0.12);
      ctx.closePath();
      ctx.fillStyle = fillColor;
      ctx.fill();
    }
    ctx.restore();
  }

  _drawStudioCameraRig(ctx, x, y, pointDir = 1, scale = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(pointDir * scale, scale);

    // Tripod legs
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-22, 54);
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 56);
    ctx.moveTo(0, 0);
    ctx.lineTo(20, 54);
    ctx.stroke();

    // Camera body
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-20, -24, 38, 24);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2;
    ctx.strokeRect(-20, -24, 38, 24);

    // Matte box lens hood pointing toward center stage
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(18, -20);
    ctx.lineTo(34, -26);
    ctx.lineTo(34, 2);
    ctx.lineTo(18, -4);
    ctx.closePath();
    ctx.fill();

    // Glowing Red ON-AIR Tally Lamp!
    const pulse = 0.65 + 0.35 * Math.sin(this.elapsedTime * 5);
    ctx.fillStyle = `rgba(239, 68, 68, ${pulse.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(4, -29, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawTunnelBackdrop(ctx) {
    const w = this.width;
    const h = this.height;
    const vpX = w * 0.5;
    const vpY = h * 0.34;
    const { floorY } = this.getAvatarOrigin();

    ctx.save();

    // 1. Studio Dimmed Backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, 'rgba(9, 14, 32, 0.84)');
    bgGrad.addColorStop(0.5, 'rgba(22, 32, 62, 0.56)');
    bgGrad.addColorStop(1, 'rgba(10, 18, 38, 0.90)');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // 2. Volumetric Moving Studio Spotlights from Overhead Truss
    const beamPhase = this.elapsedTime * 1.1;
    const spots = [
      { x: w * 0.16, targetX: vpX + Math.sin(beamPhase) * w * 0.14, color: 'rgba(56, 189, 248, 0.13)' },
      { x: w * 0.37, targetX: vpX - Math.cos(beamPhase * 0.8) * w * 0.08, color: 'rgba(250, 204, 21, 0.11)' },
      { x: w * 0.63, targetX: vpX + Math.cos(beamPhase * 0.8) * w * 0.08, color: 'rgba(250, 204, 21, 0.11)' },
      { x: w * 0.84, targetX: vpX - Math.sin(beamPhase) * w * 0.14, color: 'rgba(244, 114, 182, 0.13)' }
    ];
    for (const sp of spots) {
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.moveTo(sp.x - 10, 44);
      ctx.lineTo(sp.x + 10, 44);
      ctx.lineTo(sp.targetX + 95, floorY + 28);
      ctx.lineTo(sp.targetX - 95, floorY + 28);
      ctx.closePath();
      ctx.fill();
    }

    // 3. Acoustic Studio Side Walls & Glowing Equalizer/Neon Pillars
    const wallPanels = [0.06, 0.14, 0.86, 0.94];
    for (const pxRatio of wallPanels) {
      const px = w * pxRatio;
      ctx.fillStyle = 'rgba(30, 41, 59, 0.68)';
      ctx.fillRect(px - 14, 46, 28, floorY - 56);
      const activeHue = this.streak >= 3 ? 'rgba(74, 222, 128, 0.6)' : 'rgba(56, 189, 248, 0.45)';
      ctx.fillStyle = activeHue;
      ctx.fillRect(px - 3, 52, 6, floorY - 68);
    }

    // 4. Studio Pool Water Zones flanking the central runway!
    const poolTopY = lerp(vpY + 34, floorY, 0.25);
    const runwayHalfBottom = Math.min(w * 0.27, 320);
    const runwayHalfTop = w * 0.07;

    // Left Pool
    ctx.fillStyle = 'rgba(14, 165, 233, 0.30)';
    ctx.beginPath();
    ctx.moveTo(0, poolTopY);
    ctx.lineTo(vpX - runwayHalfTop, poolTopY);
    ctx.lineTo(vpX - runwayHalfBottom, floorY + 40);
    ctx.lineTo(0, floorY + 40);
    ctx.closePath();
    ctx.fill();

    // Right Pool
    ctx.beginPath();
    ctx.moveTo(w, poolTopY);
    ctx.lineTo(vpX + runwayHalfTop, poolTopY);
    ctx.lineTo(vpX + runwayHalfBottom, floorY + 40);
    ctx.lineTo(w, floorY + 40);
    ctx.closePath();
    ctx.fill();

    // Animated water shimmer ripples inside studio pools
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.28)';
    ctx.lineWidth = 1.5;
    for (let r = 0; r < 5; r++) {
      const ry = lerp(poolTopY + 18, floorY + 12, r / 4);
      const shift = Math.sin(this.elapsedTime * 3 + r) * 14;
      ctx.beginPath();
      ctx.moveTo(24 + shift, ry);
      ctx.lineTo(vpX - runwayHalfBottom * (0.4 + r * 0.14) - 24 + shift, ry);
      ctx.moveTo(vpX + runwayHalfBottom * (0.4 + r * 0.14) + 24 - shift, ry);
      ctx.lineTo(w - 24 - shift, ry);
      ctx.stroke();
    }

    // 5. Central TV Show Runway Deck & Horizon Neon Stage Gate
    const runwayGrad = ctx.createLinearGradient(0, poolTopY, 0, floorY + 30);
    runwayGrad.addColorStop(0, 'rgba(30, 41, 59, 0.86)');
    runwayGrad.addColorStop(1, 'rgba(51, 65, 85, 0.92)');
    ctx.fillStyle = runwayGrad;
    ctx.beginPath();
    ctx.moveTo(vpX - runwayHalfTop, poolTopY);
    ctx.lineTo(vpX + runwayHalfTop, poolTopY);
    ctx.lineTo(vpX + runwayHalfBottom, floorY + 30);
    ctx.lineTo(vpX - runwayHalfBottom, floorY + 30);
    ctx.closePath();
    ctx.fill();

    // Neon runway curbs
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(vpX - runwayHalfTop, poolTopY);
    ctx.lineTo(vpX - runwayHalfBottom, floorY + 30);
    ctx.moveTo(vpX + runwayHalfTop, poolTopY);
    ctx.lineTo(vpX + runwayHalfBottom, floorY + 30);
    ctx.stroke();

    // Horizon Stage Gate Door with marquee bulbs
    const gateW = runwayHalfTop * 2.1;
    const gateH = (floorY - vpY) * 0.25;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.fillRect(vpX - gateW * 0.5, vpY - gateH * 0.45, gateW, gateH);
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 3;
    ctx.strokeRect(vpX - gateW * 0.5, vpY - gateH * 0.45, gateW, gateH);

    // Moving runway chevrons synced to wall speed!
    for (let i = 0; i < 8; i++) {
      const z = ((i / 8) + this.floorScroll * (1 / 8)) % 1;
      const p = Math.pow(z, 1.5);
      const y = lerp(poolTopY + 4, floorY + 18, p);
      const halfSpan = lerp(runwayHalfTop, runwayHalfBottom, p);
      ctx.strokeStyle = `rgba(250, 204, 21, ${(0.12 + p * 0.36).toFixed(2)})`;
      ctx.lineWidth = 1.2 + p * 2.2;
      ctx.beginPath();
      ctx.moveTo(vpX - halfSpan + 8, y);
      ctx.lineTo(vpX + halfSpan - 8, y);
      ctx.stroke();
    }

    // 6. Overhead Steel Studio Lighting Truss Bar & Spot Lamps
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.fillRect(0, 12, w, 24);
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2;
    for (let tx = 0; tx < w; tx += 44) {
      ctx.beginPath();
      ctx.moveTo(tx, 14);
      ctx.lineTo(tx + 22, 34);
      ctx.lineTo(tx + 44, 14);
      ctx.stroke();
    }
    for (const sp of spots) {
      ctx.fillStyle = '#334155';
      ctx.fillRect(sp.x - 12, 28, 24, 16);
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(sp.x, 44, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    // 7. Flanking Broadcast Studio Cameras
    const camScale = clamp(w / 1280, 0.65, 1.05);
    this._drawStudioCameraRig(ctx, w * 0.11, floorY - 26, 1, camScale);
    this._drawStudioCameraRig(ctx, w * 0.89, floorY - 26, -1, camScale);

    // 8. Top-Left ON AIR Studio Sign & Top-Right Level/Speed Counter
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.fillRect(18, 46, 178, 34);
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2;
    ctx.strokeRect(18, 46, 178, 34);

    const recPulse = 0.55 + 0.45 * Math.sin(this.elapsedTime * 6);
    ctx.fillStyle = `rgba(239, 68, 68, ${recPulse.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(36, 63, 6.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px "Jua", "Noto Sans KR", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('ON AIR · 생방송', 50, 63);

    // Stage & Speed Board (top right)
    const lvBoxW = 196;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.fillRect(w - lvBoxW - 18, 46, lvBoxW, 34);
    ctx.strokeStyle = this.level >= 3 ? '#facc15' : '#38bdf8';
    ctx.lineWidth = 2;
    ctx.strokeRect(w - lvBoxW - 18, 46, lvBoxW, 34);

    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 14px "Jua", "Noto Sans KR", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      `STAGE ${this.level} · 속도 ${this.speedMultiplier.toFixed(2)}x`,
      w - lvBoxW * 0.5 - 18,
      63
    );

    ctx.restore();
  }

  _drawApproachingWall(ctx, wall, evalRes, alpha = 1.0) {
    const { originX, floorY, unitScale } = this.getAvatarOrigin();
    const vpX = this.width * 0.5;
    const vpY = this.height * 0.34;

    const z = clamp(wall.z, 0.05, 1.38);
    const persp = 0.16 + 0.84 * Math.pow(z, 1.28);
    const wallFloorY = lerp(vpY + 34, floorY, persp);
    const wallScale = unitScale * persp;

    const wallW = Math.max(115, 505 * wallScale);
    const wallH = Math.max(90, 325 * wallScale);
    const wallX = originX - wallW * 0.5;
    const wallY = wallFloorY - wallH;

    const pose = wall.pose;
    const isPassing = evalRes ? evalRes.passed : false;

    ctx.save();
    ctx.globalAlpha = alpha;

    // 3D depth edge bevel
    const depthOffset = 20 * persp;
    ctx.fillStyle = pose.rimColor || '#0284c7';
    ctx.fillRect(wallX + depthOffset * 0.6, wallY - depthOffset * 0.6, wallW, wallH);

    // Main vibrant styrofoam wall face
    const faceGrad = ctx.createLinearGradient(wallX, wallY, wallX, wallY + wallH);
    faceGrad.addColorStop(0, pose.wallColor || '#38bdf8');
    faceGrad.addColorStop(1, pose.rimColor || '#0369a1');
    ctx.fillStyle = faceGrad;
    ctx.fillRect(wallX, wallY, wallW, wallH);

    // Crisp outer border glow synced to pass state
    ctx.strokeStyle = isPassing ? '#4ade80' : '#f8fafc';
    ctx.lineWidth = Math.max(2, 5 * persp);
    ctx.strokeRect(wallX, wallY, wallW, wallH);

    // Side TV-show hazard trim stripes
    if (persp > 0.30) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      const stripeW = 14 * persp;
      ctx.fillRect(wallX + 10 * persp, wallY + 10 * persp, stripeW, wallH - 20 * persp);
      ctx.fillRect(wallX + wallW - 10 * persp - stripeW, wallY + 10 * persp, stripeW, wallH - 20 * persp);
    }

    // Cutout silhouette inside wall
    const cutoutPts = computeAvatarSkeletonPoints(pose, vpX, wallFloorY, wallScale);
    const rimGlow = isPassing ? '#4ade80' : '#fde047';
    this._drawSkeletonSilhouette(ctx, cutoutPts, wallScale, '#0b1120', rimGlow, 11 * wallScale);

    if (isPassing && persp > 0.4) {
      this._drawSkeletonSilhouette(
        ctx,
        cutoutPts,
        wallScale,
        'rgba(34, 197, 94, 0.24)',
        null,
        7 * wallScale
      );
    }

    // Header badge (+ Sideways indicator badge when facing !== 0)
    if (persp > 0.36) {
      const sideText =
        pose.facing < 0 ? ' · ↩️왼쪽 측면!' : pose.facing > 0 ? ' · ↪️오른쪽 측면!' : '';
      const badgeLabel = `${pose.shortName}${sideText}`;
      const badgeW = Math.min(wallW * 0.84, (pose.facing !== 0 ? 270 : 210) * persp);
      const badgeH = 30 * persp;

      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.fillRect(vpX - badgeW * 0.5, wallY - badgeH * 0.45, badgeW, badgeH);
      ctx.strokeStyle = rimGlow;
      ctx.lineWidth = 2;
      ctx.strokeRect(vpX - badgeW * 0.5, wallY - badgeH * 0.45, badgeW, badgeH);

      ctx.fillStyle = '#ffffff';
      ctx.font = `bold ${Math.round(14 * persp)}px "Jua", "Noto Sans KR", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(badgeLabel, vpX, wallY + badgeH * 0.05);
    }

    ctx.restore();
  }

  _drawSneakerShoe(ctx, foot, facingDir, color, scale) {
    const dir = Math.abs(facingDir) >= 0.45 ? Math.sign(facingDir) : color === 'L' ? -1 : 1;
    ctx.save();
    // Sneaker upper
    ctx.fillStyle = '#0ea5e9';
    ctx.beginPath();
    ctx.ellipse(foot.x + dir * 5 * scale, foot.y - 3 * scale, 14 * scale, 8 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Crisp white sneaker sole
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(foot.x + dir * 5 * scale, foot.y + 2 * scale, 14.5 * scale, 4 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawFixedPlayerAvatar(ctx, evalRes) {
    const { originX, floorY, unitScale } = this.getAvatarOrigin();
    const pts = computeAvatarSkeletonPoints(this.avatar, originX, floorY, unitScale);
    const s = unitScale;
    const facing = pts.facing || 0;
    const isProfile = Math.abs(facing) >= 0.45;
    const fDir = isProfile ? Math.sign(facing) : 0;

    const passed = evalRes ? evalRes.passed : false;
    const lColor = evalRes && evalRes.leftArmOk ? '#4ade80' : '#fb923c';
    const rColor = evalRes && evalRes.rightArmOk ? '#4ade80' : '#fb923c';
    const bodyColor = evalRes && evalRes.postureOk ? '#38bdf8' : '#f59e0b';
    const legLColor = evalRes && evalRes.legsOk ? '#34d399' : '#38bdf8';
    const legRColor = evalRes && evalRes.legsOk ? '#34d399' : '#38bdf8';

    ctx.save();

    // Illuminated TV Studio Center Mat / Podium under player's feet (NO lateral movement!)
    ctx.beginPath();
    ctx.ellipse(originX, floorY + 8, 98 * s, 21 * s, 0, 0, Math.PI * 2);
    ctx.fillStyle = passed ? 'rgba(34, 197, 94, 0.36)' : 'rgba(56, 189, 248, 0.28)';
    ctx.fill();
    ctx.strokeStyle = passed ? '#4ade80' : '#fde047';
    ctx.lineWidth = 3.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(originX, floorY + 8, 66 * s, 12 * s, 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // celebratory halo when pose fits wall
    if (passed) {
      this._drawSkeletonSilhouette(ctx, pts, s, 'rgba(74, 222, 128, 0.25)', '#86efac', 7 * s);
    }

    const limbR = 11.5 * s;
    const torsoR = (20 - Math.abs(facing) * 5) * s;

    // Sporty Jogger Legs + Knee Pads + Sneakers
    this._drawCapsuleBone(ctx, pts.hipL, pts.kneeL, limbR, legLColor, '#0f172a', 2);
    this._drawCapsuleBone(ctx, pts.kneeL, pts.footL, limbR * 0.92, '#1e293b', '#0f172a', 2);
    this._drawCapsuleBone(ctx, pts.hipR, pts.kneeR, limbR, legRColor, '#0f172a', 2);
    this._drawCapsuleBone(ctx, pts.kneeR, pts.footR, limbR * 0.92, '#1e293b', '#0f172a', 2);

    // Colorful Knee Pads
    for (const kp of [pts.kneeL, pts.kneeR]) {
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(kp.x, kp.y, 9 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Athletic Sneakers
    this._drawSneakerShoe(ctx, pts.footL, facing, 'L', s);
    this._drawSneakerShoe(ctx, pts.footR, facing, 'R', s);

    // Tracksuit Hoodie Torso + Zipper + Chest Star + Golden Belt
    this._drawCapsuleBone(ctx, pts.hipMid, pts.shMid, torsoR, bodyColor, '#0f172a', 2.5);

    // Center jersey stripe & hoodie collar
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 3 * s;
    ctx.beginPath();
    ctx.moveTo(pts.hipMid.x, pts.hipMid.y);
    ctx.lineTo(pts.shMid.x, pts.shMid.y);
    ctx.stroke();

    // Belt buckle at hips
    ctx.fillStyle = '#facc15';
    ctx.fillRect(pts.hipMid.x - torsoR * 0.65, pts.hipMid.y - 4 * s, torsoR * 1.3, 8 * s);

    // Chest emblem star badge
    const chestX = lerp(pts.hipMid.x, pts.shMid.x, 0.58) + fDir * 6 * s;
    const chestY = lerp(pts.hipMid.y, pts.shMid.y, 0.58);
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(chestX, chestY, 7.5 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ca8a04';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Arms + Wristbands + Padded Gloves
    this._drawCapsuleBone(ctx, pts.shLeft, pts.elLeft, limbR * 0.85, lColor, '#0f172a', 2);
    this._drawCapsuleBone(ctx, pts.elLeft, pts.wrLeft, limbR * 0.78, lColor, '#0f172a', 2);
    this._drawCapsuleBone(ctx, pts.shRight, pts.elRight, limbR * 0.85, rColor, '#0f172a', 2);
    this._drawCapsuleBone(ctx, pts.elRight, pts.wrRight, limbR * 0.78, rColor, '#0f172a', 2);

    for (const [el, hand, col] of [
      [pts.elLeft, pts.wrLeft, lColor],
      [pts.elRight, pts.wrRight, rColor]
    ]) {
      // Sport wristband slightly before hand
      const wx = lerp(el.x, hand.x, 0.78);
      const wy = lerp(el.y, hand.y, 0.78);
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(wx, wy, 7.5 * s, 0, Math.PI * 2);
      ctx.fill();

      // White athletic glove
      ctx.beginPath();
      ctx.arc(hand.x, hand.y, 10 * s, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // Character Head: Sporty Cap/Headband + Fluttering Ribbons + Expressive Face
    const hc = pts.headCenter;
    const hr = pts.headR;

    // Fluttering red sweatband ribbon tail behind head!
    const flutter = Math.sin(this.elapsedTime * 8) * 5 * s;
    const tailDir = isProfile ? -fDir : 1;
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 5 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(hc.x + tailDir * hr * 0.85, hc.y - hr * 0.35);
    ctx.lineTo(hc.x + tailDir * (hr + 15 * s), hc.y - hr * 0.45 + flutter);
    ctx.stroke();

    // Head base
    ctx.beginPath();
    ctx.arc(hc.x, hc.y, hr, 0, Math.PI * 2);
    ctx.fillStyle = '#fde68a';
    ctx.fill();
    ctx.strokeStyle = passed ? '#22c55e' : '#0f172a';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Sporty Cap Crown + Visor Brim (points sideways when facing !== 0!)
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(hc.x, hc.y - 2 * s, hr * 0.98, Math.PI, 0);
    ctx.closePath();
    ctx.fill();

    // Headband stripe across forehead
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(hc.x - hr * 0.92, hc.y - hr * 0.42, hr * 1.84, 5 * s);

    if (isProfile) {
      // Sideways cap visor pointing cleanly Left or Right!
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.moveTo(hc.x + fDir * hr * 0.55, hc.y - hr * 0.38);
      ctx.lineTo(hc.x + fDir * (hr + 14 * s), hc.y - hr * 0.14);
      ctx.lineTo(hc.x + fDir * hr * 0.72, hc.y - hr * 0.02);
      ctx.closePath();
      ctx.fill();

      // Side profile eye + cheek + headset earpiece
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(hc.x + fDir * 9 * s, hc.y + 1 * s, 3.3 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(hc.x + fDir * 9.8 * s, hc.y - 0.2 * s, 1.1 * s, 0, Math.PI * 2);
      ctx.fill();

      // Rosy cheek
      ctx.fillStyle = 'rgba(244, 114, 182, 0.55)';
      ctx.beginPath();
      ctx.ellipse(hc.x + fDir * 6 * s, hc.y + 7 * s, 4 * s, 2.5 * s, 0, 0, Math.PI * 2);
      ctx.fill();

      // Studio headset earpiece on side
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(hc.x - fDir * 4 * s, hc.y + 2 * s, 6 * s, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Front-facing expressive cartoon eyes + catchlights
      const eyeY = hc.y + 1 * s;
      const eyeDX = 7.5 * s;
      for (const sx of [-1, 1]) {
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(hc.x + sx * eyeDX, eyeY, 3.2 * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(hc.x + sx * eyeDX + 1 * s, eyeY - 1.1 * s, 1.1 * s, 0, Math.PI * 2);
        ctx.fill();

        // Rosy cheeks
        ctx.fillStyle = 'rgba(244, 114, 182, 0.55)';
        ctx.beginPath();
        ctx.ellipse(hc.x + sx * 12 * s, hc.y + 6.5 * s, 3.8 * s, 2.3 * s, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Studio headset earpieces on both sides
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(hc.x - hr - 3 * s, hc.y - 4 * s, 5 * s, 11 * s);
      ctx.fillRect(hc.x + hr - 2 * s, hc.y - 4 * s, 5 * s, 11 * s);

      // Expressive mouth (cheers when matching!)
      if (passed) {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(hc.x, hc.y + 7 * s, 6 * s, 0, Math.PI);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(hc.x, hc.y + 6 * s, 6 * s, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  _drawHUD(ctx, evalRes) {
    const w = this.width;
    const h = this.height;
    const wall = this.currentWall;

    ctx.save();

    // Top Stretch Prompt & Benefit Banner
    if (wall) {
      const cardW = Math.min(550, w - 40);
      const cardX = (w - cardW) * 0.5;
      const cardY = 86;
      const cardH = 82;

      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.fillRect(cardX, cardY, cardW, cardH);
      ctx.strokeStyle = evalRes.passed ? '#4ade80' : wall.pose.wallColor || '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.strokeRect(cardX, cardY, cardW, cardH);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 21px "Jua", "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(wall.pose.name, w * 0.5, cardY + 24);

      ctx.fillStyle = '#bae6fd';
      ctx.font = '13.5px "Noto Sans KR", sans-serif';
      ctx.fillText(`💡 ${wall.pose.benefit}`, w * 0.5, cardY + 47);

      // Fit meter bar + target 68% marker
      const pct = Math.round((evalRes?.fitRatio || 0) * 100);
      const barW = cardW - 140;
      const barX = cardX + 20;
      const barY = cardY + 61;
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(barX, barY, barW, 10);
      ctx.fillStyle = evalRes.passed ? '#22c55e' : '#f59e0b';
      ctx.fillRect(barX, barY, barW * clamp(evalRes.fitRatio || 0, 0, 1), 10);

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(barX + barW * PASS_FIT_THRESHOLD, barY - 2, 2, 14);

      ctx.textAlign = 'right';
      ctx.fillStyle = evalRes.passed ? '#4ade80' : '#fde047';
      ctx.font = 'bold 14px "Jua", sans-serif';
      ctx.fillText(`${pct}% ${evalRes.passed ? 'PASS!' : ''}`, cardX + cardW - 18, barY + 9);
    }

    // Bottom Quick-Pose 2-Row Bar
    const layout = this._getQuickBarLayout();

    // Hint or Streak line sitting cleanly above the 2-row quick bar
    const hintY = layout.startY - 14;
    if (wall && evalRes && !evalRes.passed && evalRes.hint) {
      ctx.fillStyle = 'rgba(251, 146, 60, 0.96)';
      ctx.font = 'bold 16px "Jua", "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(evalRes.hint, w * 0.5, hintY);
    } else if (this.streak > 1) {
      ctx.fillStyle = '#4ade80';
      ctx.font = 'bold 16px "Jua", "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`🔥 ${this.streak}연속 통과 중! (4연속마다 하트 회복 · 3벽마다 스피드 UP!)`, w * 0.5, hintY);
    }

    for (let i = 0; i < this.poses.length; i++) {
      const p = this.poses[i];
      const col = i % layout.cols;
      const row = Math.floor(i / layout.cols);
      const px = layout.startX + col * (layout.pillW + layout.gapX);
      const py = layout.startY + row * (layout.pillH + layout.gapY);
      const isSelected = this.presetPoseIndex === i;
      const isTarget = wall && wall.pose.id === p.id;
      const keyLabel = QUICK_POSE_LABELS[i] || `${i + 1}`;

      ctx.fillStyle = isSelected
        ? 'rgba(34, 197, 94, 0.92)'
        : isTarget
          ? 'rgba(56, 189, 248, 0.42)'
          : 'rgba(15, 23, 42, 0.78)';
      ctx.fillRect(px, py, layout.pillW, layout.pillH);
      ctx.strokeStyle = isTarget ? '#fde047' : 'rgba(148, 163, 184, 0.48)';
      ctx.lineWidth = isTarget ? 2 : 1;
      ctx.strokeRect(px, py, layout.pillW, layout.pillH);

      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 12px "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`[${keyLabel}] ${p.shortName}`, px + layout.pillW * 0.5, py + layout.pillH * 0.5);
    }

    ctx.restore();
  }

  render(ctx) {
    if (!ctx) return;

    ctx.save();
    if (this.shakeTimer > 0) {
      const mag = (this.shakeTimer / 0.42) * 14;
      ctx.translate((this.rng() - 0.5) * mag * 2, (this.rng() - 0.5) * mag * 2);
    }

    this._drawTunnelBackdrop(ctx);

    const evalRes = this.currentWall
      ? evaluatePoseMatch(this.avatar, this.currentWall.pose)
      : this.lastEval;

    if (this.currentWall) {
      this._drawApproachingWall(ctx, this.currentWall, evalRes, 0.96);
    }

    this._drawFixedPlayerAvatar(ctx, evalRes);

    for (const fw of this.flybyWalls) {
      this._drawApproachingWall(ctx, fw, { passed: fw.passed }, Math.max(0, fw.alpha));
    }

    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
      ctx.restore();
    }

    for (const pop of this.popups) {
      ctx.save();
      ctx.globalAlpha = clamp(pop.life / 0.45, 0, 1);
      ctx.font = 'bold 28px "Jua", "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
      if (pop.subtext) {
        ctx.font = 'bold 16px "Noto Sans KR", sans-serif';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(pop.subtext, pop.x, pop.y + 28);
      }
      ctx.restore();
    }

    if (this.flashTimer > 0) {
      ctx.save();
      ctx.globalAlpha = clamp(this.flashTimer * 0.75, 0, 0.35);
      ctx.fillStyle = this.flashColor;
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.restore();
    }

    this._drawHUD(ctx, evalRes);
    ctx.restore();
  }
}
