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
  return {
    leftUpper: normVec(
      lerp(cur.leftUpper.x, target.leftUpper.x, t),
      lerp(cur.leftUpper.y, target.leftUpper.y, t)
    ),
    leftFore: normVec(
      lerp(cur.leftFore.x, target.leftFore.x, t),
      lerp(cur.leftFore.y, target.leftFore.y, t)
    ),
    rightUpper: normVec(
      lerp(cur.rightUpper.x, target.rightUpper.x, t),
      lerp(cur.rightUpper.y, target.rightUpper.y, t)
    ),
    rightFore: normVec(
      lerp(cur.rightFore.x, target.rightFore.x, t),
      lerp(cur.rightFore.y, target.rightFore.y, t)
    ),
    torsoLean: lerp(cur.torsoLean || 0, target.torsoLean || 0, t),
    crouch: lerp(cur.crouch || 0, target.crouch || 0, t),
    legSpread: lerp(cur.legSpread || 0.22, target.legSpread || 0.22, t),
    headTilt: lerp(cur.headTilt || 0, target.headTilt || 0, t),
    hasLivePose: Boolean(target.hasLivePose)
  };
}

/**
 * Hole in the Wall ("🤸 홀 인 더 월") - Kids Healthy Stretching Arcade Mode
 * - Fixed-position articulated avatar in the horizontal center (NO lateral translation)
 * - Reads live player MediaPipe joints (angles, lean, squat) to mirror stretches
 * - Approaching 3D perspective foam walls with glowing pose cutouts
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
    this.betweenWallTimer = 0.55;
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
   * Keyboard / button fallback: holds a kid-stretch preset pose without needing a webcam.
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
      leftUpper: { ...p.leftUpper },
      leftFore: { ...p.leftFore },
      rightUpper: { ...p.rightUpper },
      rightFore: { ...p.rightFore },
      torsoLean: p.torsoLean || 0,
      crouch: p.crouch || 0,
      legSpread: p.legSpread || 0.24,
      headTilt: p.headTilt || 0,
      hasLivePose: false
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
      floorY: this.height * 0.84,
      unitScale: Math.min(this.width / 1280, this.height / 720) * 1.15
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
    // Level 1 starts spacious (~5.6s approach) and speeds up gently with wallsCleared
    const duration = Math.max(3.2, 5.6 - this.wallsCleared * 0.16);
    this.currentWall = {
      pose,
      z: 0.06,
      speed: (1.0 - 0.06) / duration,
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
      y: this.height * 0.42,
      color,
      life: 1.5,
      maxLife: 1.5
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
      this.streak += 1;
      this.bestStreak = Math.max(this.bestStreak, this.streak);
      this.wallsCleared += 1;
      this.level = 1 + Math.floor(this.wallsCleared / 4);

      const bonus = Math.round(evalRes.fitRatio * 60);
      const pts = 100 + (this.streak - 1) * 25 + bonus;
      this.score += pts;

      let healMsg = '';
      if (this.streak > 0 && this.streak % 4 === 0 && this.lives < this.maxLives) {
        this.lives = Math.min(this.maxLives, this.lives + 1);
        healMsg = '💖 4연속 통과 보너스! 하트 +1';
        this.ui?.updateLives?.(this.lives);
        this.onLivesChanged?.(this.lives);
      }

      this.onScore?.(this.score);
      this.ui?.updateScore?.(this.score, this.score);
      this.sound?.playWallPass?.(this.streak);

      this.flashColor = '#22c55e';
      this.flashTimer = 0.28;
      this._emitParticles(originX, burstY, wall.pose.wallColor || '#38bdf8', 26, 300);
      this._addPopup(
        `✨ 완벽 통과! +${pts}점`,
        '#4ade80',
        healMsg || `${wall.pose.shortName} · 일치도 ${Math.round(evalRes.fitRatio * 100)}%`
      );

      this.flybyWalls.push({
        pose: wall.pose,
        z: 1.0,
        passed: true,
        alpha: 0.9
      });
      this.currentWall = null;
      this.betweenWallTimer = 0.85;
      return { passed: true, points: pts, evalRes };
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
      '💥 쿵! 벽에 부딪혔어요',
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

    this.betweenWallTimer = 1.0;
    return { passed: false, gameOver: false, evalRes };
  }

  handlePointerDown(x, y) {
    if (!this.isActive) return false;
    // Check bottom quick-pose pill bar so desktop/touch players can click any stretch pose
    const barY = this.height - 46;
    if (y < barY - 12 || y > this.height - 4) return false;
    const total = this.poses.length;
    const pillW = Math.min(132, (this.width - 48) / total - 6);
    const totalW = total * (pillW + 6) - 6;
    const startX = (this.width - totalW) * 0.5;
    for (let i = 0; i < total; i++) {
      const px = startX + i * (pillW + 6);
      if (x >= px && x <= px + pillW) {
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
    this.floorScroll = (this.floorScroll + safeDt * 1.45) % 1;

    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - safeDt);
    if (this.flashTimer > 0) this.flashTimer = Math.max(0, this.flashTimer - safeDt);

    // 1. Live webcam joint tracking (NO lateral avatar position change — pure relative joint vectors)
    const liveTarget = extractNormalizedAvatarTarget(poses, mirror, this.standingShoulderY);
    if (liveTarget) {
      // Calibrate baseline standing shoulder height smoothly while not on a squat wall
      const onSquatWall = this.currentWall && (this.currentWall.pose.crouch || 0) >= 0.35;
      if (this.standingShoulderY == null) {
        this.standingShoulderY = liveTarget.shoulderMidY;
      } else if (!onSquatWall) {
        // Prefer the higher standing posture baseline (smaller Y in normalized coords)
        const rate = liveTarget.shoulderMidY < this.standingShoulderY ? 0.08 : 0.015;
        this.standingShoulderY = lerp(this.standingShoulderY, liveTarget.shoulderMidY, rate);
      }
      this.presetPoseIndex = null;
      this.avatarTarget = liveTarget;
    } else if (this.presetPoseIndex == null) {
      // Gently return to relaxed idle breathing when neither webcam nor preset key active
      this.avatarTarget = createNeutralAvatarState();
    }

    const blendRate = clamp(safeDt * 12, 0.08, 0.65);
    this.avatar = lerpAvatarState(this.avatar, this.avatarTarget, blendRate);

    // 2. Active approaching wall progression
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
      fw.z += safeDt * 0.95;
      fw.alpha -= safeDt * 2.4;
      if (fw.alpha <= 0 || fw.z > 1.35) {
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
    const torsoR = 23 * scale + padding;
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

    // Head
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
    ctx.restore();
  }

  _drawTunnelBackdrop(ctx) {
    const w = this.width;
    const h = this.height;
    const vpX = w * 0.5;
    const vpY = h * 0.34;
    const { floorY } = this.getAvatarOrigin();

    // Subtle dark vignette overlay so webcam/canvas shows brightly inside TV studio feel
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, 'rgba(15, 23, 42, 0.78)');
    bgGrad.addColorStop(0.55, 'rgba(30, 41, 59, 0.52)');
    bgGrad.addColorStop(1, 'rgba(15, 23, 42, 0.84)');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Perspective corridor rails
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
    ctx.lineWidth = 2;
    const corners = [
      [0, h * 0.08],
      [w, h * 0.08],
      [0, floorY + 28],
      [w, floorY + 28]
    ];
    for (const [cx, cy] of corners) {
      ctx.beginPath();
      ctx.moveTo(vpX, vpY);
      ctx.lineTo(cx, cy);
      ctx.stroke();
    }

    // Horizon stage gate frame
    const gateW = w * 0.14;
    const gateH = (floorY - vpY) * 0.24;
    ctx.strokeStyle = 'rgba(129, 140, 248, 0.55)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(vpX - gateW * 0.5, vpY - gateH * 0.4, gateW, gateH);

    // Moving perspective floor stripes
    for (let i = 0; i < 8; i++) {
      const z = ((i / 8) + this.floorScroll * (1 / 8)) % 1;
      const p = Math.pow(z, 1.55);
      const y = lerp(vpY + gateH * 0.6, floorY + 20, p);
      const halfSpan = lerp(gateW * 0.55, w * 0.52, p);
      ctx.strokeStyle = `rgba(56, 189, 248, ${(0.08 + p * 0.32).toFixed(2)})`;
      ctx.lineWidth = 1 + p * 2;
      ctx.beginPath();
      ctx.moveTo(vpX - halfSpan, y);
      ctx.lineTo(vpX + halfSpan, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawApproachingWall(ctx, wall, evalRes, alpha = 1.0) {
    const { originX, floorY, unitScale } = this.getAvatarOrigin();
    const vpX = this.width * 0.5;
    const vpY = this.height * 0.34;

    const z = clamp(wall.z, 0.05, 1.35);
    const persp = 0.16 + 0.84 * Math.pow(z, 1.28);
    const wallFloorY = lerp(vpY + 34, floorY, persp);
    const wallScale = unitScale * persp;

    const wallW = Math.max(110, 490 * wallScale);
    const wallH = Math.max(85, 315 * wallScale);
    const wallX = originX - wallW * 0.5;
    const wallY = wallFloorY - wallH;

    const pose = wall.pose;
    const isPassing = evalRes ? evalRes.passed : false;

    ctx.save();
    ctx.globalAlpha = alpha;

    // 3D depth edge bevel (gives solid foam block feel)
    const depthOffset = 18 * persp;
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

    // Warning side chevrons on foam panel
    if (persp > 0.32) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      const stripeW = 14 * persp;
      ctx.fillRect(wallX + 10 * persp, wallY + 10 * persp, stripeW, wallH - 20 * persp);
      ctx.fillRect(wallX + wallW - 10 * persp - stripeW, wallY + 10 * persp, stripeW, wallH - 20 * persp);
    }

    // Cutout silhouette inside the wall (scaled cleanly to match player avatar at z=1.0!)
    const cutoutPts = computeAvatarSkeletonPoints(pose, vpX, wallFloorY, wallScale);
    const rimGlow = isPassing ? '#4ade80' : '#fde047';
    this._drawSkeletonSilhouette(
      ctx,
      cutoutPts,
      wallScale,
      '#0b1120',
      rimGlow,
      11 * wallScale
    );

    // Subtle starry shine inside cutout when pose matches!
    if (isPassing && persp > 0.4) {
      this._drawSkeletonSilhouette(
        ctx,
        cutoutPts,
        wallScale,
        'rgba(34, 197, 94, 0.22)',
        null,
        7 * wallScale
      );
    }

    // Pose label badge across top center of wall
    if (persp > 0.38) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      const badgeW = Math.min(wallW * 0.72, 230 * persp);
      const badgeH = 30 * persp;
      ctx.fillRect(vpX - badgeW * 0.5, wallY - badgeH * 0.45, badgeW, badgeH);
      ctx.strokeStyle = rimGlow;
      ctx.lineWidth = 2;
      ctx.strokeRect(vpX - badgeW * 0.5, wallY - badgeH * 0.45, badgeW, badgeH);

      ctx.fillStyle = '#ffffff';
      ctx.font = `bold ${Math.round(15 * persp)}px "Jua", "Noto Sans KR", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pose.shortName, vpX, wallY + badgeH * 0.05);
    }

    ctx.restore();
  }

  _drawFixedPlayerAvatar(ctx, evalRes) {
    const { originX, floorY, unitScale } = this.getAvatarOrigin();
    const pts = computeAvatarSkeletonPoints(this.avatar, originX, floorY, unitScale);

    const passed = evalRes ? evalRes.passed : false;
    const lColor = evalRes && evalRes.leftArmOk ? '#4ade80' : '#fb923c';
    const rColor = evalRes && evalRes.rightArmOk ? '#4ade80' : '#fb923c';
    const bodyColor = evalRes && evalRes.postureOk ? '#38bdf8' : '#f59e0b';

    // Fixed podium base under player's feet (reinforces NO horizontal translation!)
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(originX, floorY + 8, 92 * unitScale, 20 * unitScale, 0, 0, Math.PI * 2);
    ctx.fillStyle = passed ? 'rgba(34, 197, 94, 0.32)' : 'rgba(56, 189, 248, 0.24)';
    ctx.fill();
    ctx.strokeStyle = passed ? '#4ade80' : '#38bdf8';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Soft halo outline on whole avatar when wall pose matches
    if (passed) {
      this._drawSkeletonSilhouette(ctx, pts, unitScale, 'rgba(74, 222, 128, 0.28)', '#86efac', 7 * unitScale);
    }

    const limbR = 11 * unitScale;
    const torsoR = 19 * unitScale;

    // Legs
    this._drawCapsuleBone(ctx, pts.hipL, pts.kneeL, limbR, bodyColor, '#0f172a', 2);
    this._drawCapsuleBone(ctx, pts.kneeL, pts.footL, limbR * 0.92, bodyColor, '#0f172a', 2);
    this._drawCapsuleBone(ctx, pts.hipR, pts.kneeR, limbR, bodyColor, '#0f172a', 2);
    this._drawCapsuleBone(ctx, pts.kneeR, pts.footR, limbR * 0.92, bodyColor, '#0f172a', 2);

    // Shoes
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.ellipse(pts.footL.x - 4 * unitScale, pts.footL.y, 13 * unitScale, 7 * unitScale, 0, 0, Math.PI * 2);
    ctx.ellipse(pts.footR.x + 4 * unitScale, pts.footR.y, 13 * unitScale, 7 * unitScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Torso
    this._drawCapsuleBone(ctx, pts.hipMid, pts.shMid, torsoR, bodyColor, '#0f172a', 2.5);

    // Chest star emblem
    const chestX = lerp(pts.hipMid.x, pts.shMid.x, 0.58);
    const chestY = lerp(pts.hipMid.y, pts.shMid.y, 0.58);
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(chestX, chestY, 7 * unitScale, 0, Math.PI * 2);
    ctx.fill();

    // Screen-Left & Screen-Right arms colored by individual limb match!
    this._drawCapsuleBone(ctx, pts.shLeft, pts.elLeft, limbR * 0.85, lColor, '#0f172a', 2);
    this._drawCapsuleBone(ctx, pts.elLeft, pts.wrLeft, limbR * 0.78, lColor, '#0f172a', 2);
    this._drawCapsuleBone(ctx, pts.shRight, pts.elRight, limbR * 0.85, rColor, '#0f172a', 2);
    this._drawCapsuleBone(ctx, pts.elRight, pts.wrRight, limbR * 0.78, rColor, '#0f172a', 2);

    // Hands (gloves)
    for (const [hand, col] of [
      [pts.wrLeft, lColor],
      [pts.wrRight, rColor]
    ]) {
      ctx.beginPath();
      ctx.arc(hand.x, hand.y, 9.5 * unitScale, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // Head with cheerful visor eyes
    ctx.beginPath();
    ctx.arc(pts.headCenter.x, pts.headCenter.y, pts.headR, 0, Math.PI * 2);
    ctx.fillStyle = '#fde68a';
    ctx.fill();
    ctx.strokeStyle = passed ? '#22c55e' : '#0f172a';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Headband + expressive eyes
    const eyeY = pts.headCenter.y - 1 * unitScale;
    const eyeDX = 7 * unitScale;
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(pts.headCenter.x - eyeDX, eyeY, 2.7 * unitScale, 0, Math.PI * 2);
    ctx.arc(pts.headCenter.x + eyeDX, eyeY, 2.7 * unitScale, 0, Math.PI * 2);
    ctx.fill();

    // Smile
    ctx.beginPath();
    ctx.arc(pts.headCenter.x, pts.headCenter.y + 4 * unitScale, 7 * unitScale, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    ctx.restore();
  }

  _drawHUD(ctx, evalRes) {
    const w = this.width;
    const h = this.height;
    const wall = this.currentWall;

    ctx.save();

    // Top Stretch Prompt & Benefit Banner
    if (wall) {
      const cardW = Math.min(540, w - 40);
      const cardX = (w - cardW) * 0.5;
      const cardY = 74;
      const cardH = 82;

      ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
      ctx.fillRect(cardX, cardY, cardW, cardH);
      ctx.strokeStyle = evalRes.passed ? '#4ade80' : (wall.pose.wallColor || '#38bdf8');
      ctx.lineWidth = 2.5;
      ctx.strokeRect(cardX, cardY, cardW, cardH);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 22px "Jua", "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(wall.pose.name, w * 0.5, cardY + 26);

      ctx.fillStyle = '#bae6fd';
      ctx.font = '14px "Noto Sans KR", sans-serif';
      ctx.fillText(`💡 ${wall.pose.benefit}`, w * 0.5, cardY + 50);

      // Fit meter bar + limb status dots
      const pct = Math.round((evalRes?.fitRatio || 0) * 100);
      const barW = cardW - 140;
      const barX = cardX + 20;
      const barY = cardY + 62;
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(barX, barY, barW, 10);
      ctx.fillStyle = evalRes.passed ? '#22c55e' : '#f59e0b';
      ctx.fillRect(barX, barY, barW * clamp(evalRes.fitRatio || 0, 0, 1), 10);

      // Threshold tick at 68%
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(barX + barW * PASS_FIT_THRESHOLD, barY - 2, 2, 14);

      ctx.textAlign = 'right';
      ctx.fillStyle = evalRes.passed ? '#4ade80' : '#fde047';
      ctx.font = 'bold 14px "Jua", sans-serif';
      ctx.fillText(`${pct}% ${evalRes.passed ? 'OK!' : ''}`, cardX + cardW - 18, barY + 9);
    }

    // Bottom Streak / Live Hint strip
    if (wall && evalRes && !evalRes.passed && evalRes.hint) {
      ctx.fillStyle = 'rgba(251, 146, 60, 0.92)';
      ctx.font = 'bold 16px "Jua", "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(evalRes.hint, w * 0.5, h - 62);
    } else if (this.streak > 1) {
      ctx.fillStyle = '#4ade80';
      ctx.font = 'bold 17px "Jua", "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`🔥 ${this.streak}연속 통과 중! (4연속마다 하트 회복)`, w * 0.5, h - 62);
    }

    // Quick-pose keyboard / click helper pills along the very bottom
    const total = this.poses.length;
    const pillW = Math.min(132, (w - 48) / total - 6);
    const totalW = total * (pillW + 6) - 6;
    const startX = (w - totalW) * 0.5;
    const barY = h - 42;

    for (let i = 0; i < total; i++) {
      const p = this.poses[i];
      const px = startX + i * (pillW + 6);
      const isSelected = this.presetPoseIndex === i;
      const isTarget = wall && wall.pose.id === p.id;
      ctx.fillStyle = isSelected
        ? 'rgba(34, 197, 94, 0.9)'
        : isTarget
          ? 'rgba(56, 189, 248, 0.35)'
          : 'rgba(15, 23, 42, 0.72)';
      ctx.fillRect(px, barY, pillW, 30);
      ctx.strokeStyle = isTarget ? '#fde047' : 'rgba(148, 163, 184, 0.45)';
      ctx.lineWidth = isTarget ? 2 : 1;
      ctx.strokeRect(px, barY, pillW, 30);

      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 12px "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`[${i + 1}] ${p.shortName}`, px + pillW * 0.5, barY + 15);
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

    // Approaching wall behind player until z=1.0
    if (this.currentWall) {
      this._drawApproachingWall(ctx, this.currentWall, evalRes, 0.96);
    }

    // Fixed-position joint-controlled player avatar
    this._drawFixedPlayerAvatar(ctx, evalRes);

    // Walls zooming past foreground camera right after pass/crash
    for (const fw of this.flybyWalls) {
      this._drawApproachingWall(ctx, fw, { passed: fw.passed }, Math.max(0, fw.alpha));
    }

    // Particles
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
      ctx.restore();
    }

    // Popups
    for (const pop of this.popups) {
      ctx.save();
      ctx.globalAlpha = clamp(pop.life / 0.45, 0, 1);
      ctx.font = 'bold 30px "Jua", "Noto Sans KR", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
      if (pop.subtext) {
        ctx.font = 'bold 17px "Noto Sans KR", sans-serif';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(pop.subtext, pop.x, pop.y + 28);
      }
      ctx.restore();
    }

    // Flash tint on pass/crash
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
