/**
 * Kids Healthy Stretching Poses & Joint-vs-Cutout Geometric Fit Evaluator
 * for "🤸 홀 인 더 월 (Hole in the Wall)" mode.
 *
 * Screen-Space Coordinate Convention:
 *   +X = screen right, +Y = screen down
 *   Unit vectors point from parent joint -> child joint:
 *     UP    = (0, -1),  DOWN = (0, 1)
 *     LEFT  = (-1, 0),  RIGHT = (1, 0)
 */

export const PASS_FIT_THRESHOLD = 0.68;

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function normVec(dx, dy, fallbackX = 0, fallbackY = 1) {
  const len = Math.hypot(dx, dy);
  if (len <= 0.0001) return { x: fallbackX, y: fallbackY };
  return { x: dx / len, y: dy / len };
}

function isVisible(pt) {
  return pt && (pt.visibility === undefined || pt.visibility > 0.35);
}

/**
 * 8 kid-friendly stretching poses promoting spine extension, shoulder mobility,
 * chest opening, side waist flexibility, and lower-body strength.
 */
export const KID_STRETCH_POSES = [
  {
    id: 'SKY_MANSE',
    name: '🙌 하늘 쭉쭉 만세',
    shortName: '하늘 만세',
    benefit: '굽은 척추와 어깨를 위로 쭉 펴주는 키 크는 스트레칭!',
    wallColor: '#38bdf8',
    rimColor: '#0284c7',
    leftUpper: normVec(-0.18, -0.98),
    leftFore: normVec(0.05, -1.0),
    rightUpper: normVec(0.18, -0.98),
    rightFore: normVec(-0.05, -1.0),
    torsoLean: 0,
    crouch: 0,
    legSpread: 0.20,
    headTilt: 0
  },
  {
    id: 'AIRPLANE_T',
    name: '✈️ 비행기 가슴 활짝',
    shortName: '비행기 T자',
    benefit: '말린 어깨와 가슴을 양옆으로 활짝 열어주는 스트레칭!',
    wallColor: '#4ade80',
    rimColor: '#16a34a',
    leftUpper: normVec(-1.0, 0.02),
    leftFore: normVec(-1.0, 0.0),
    rightUpper: normVec(1.0, 0.02),
    rightFore: normVec(1.0, 0.0),
    torsoLean: 0,
    crouch: 0,
    legSpread: 0.22,
    headTilt: 0
  },
  {
    id: 'RAINBOW_Y',
    name: '🌈 큰 Y자 무지개 기지개',
    shortName: '무지개 Y자',
    benefit: '양팔을 대각선 위로 시원하게 뻗어 온몸 활력 충전!',
    wallColor: '#a855f7',
    rimColor: '#7e22ce',
    leftUpper: normVec(-0.68, -0.73),
    leftFore: normVec(-0.68, -0.73),
    rightUpper: normVec(0.68, -0.73),
    rightFore: normVec(0.68, -0.73),
    torsoLean: 0,
    crouch: 0,
    legSpread: 0.30,
    headTilt: 0
  },
  {
    id: 'SIDE_ARC_LEFT',
    name: '🌙 왼쪽 반달 옆구리',
    shortName: '왼쪽 옆구리',
    benefit: '오른쪽 옆구리와 허리를 무지개처럼 부드럽게 늘려요!',
    wallColor: '#f472b6',
    rimColor: '#db2777',
    leftUpper: normVec(-0.55, 0.83),
    leftFore: normVec(0.35, 0.94),
    rightUpper: normVec(0.14, -0.99),
    rightFore: normVec(-0.80, -0.60),
    torsoLean: -0.26,
    crouch: 0,
    legSpread: 0.24,
    headTilt: -0.22
  },
  {
    id: 'SIDE_ARC_RIGHT',
    name: '🌙 오른쪽 반달 옆구리',
    shortName: '오른쪽 옆구리',
    benefit: '왼쪽 옆구리도 균형 있게 늘려 바른 허리를 만들어요!',
    wallColor: '#fb923c',
    rimColor: '#ea580c',
    leftUpper: normVec(-0.14, -0.99),
    leftFore: normVec(0.80, -0.60),
    rightUpper: normVec(0.55, 0.83),
    rightFore: normVec(-0.35, 0.94),
    torsoLean: 0.26,
    crouch: 0,
    legSpread: 0.24,
    headTilt: 0.22
  },
  {
    id: 'BUTTERFLY_W',
    name: '🦋 나비 날개 등 모으기',
    shortName: '나비 W자',
    benefit: '팔꿈치를 90도 굽혀 날개뼈를 모으면 거북목 예방 최고!',
    wallColor: '#facc15',
    rimColor: '#ca8a04',
    leftUpper: normVec(-0.98, 0.14),
    leftFore: normVec(-0.04, -1.0),
    rightUpper: normVec(0.98, 0.14),
    rightFore: normVec(0.04, -1.0),
    torsoLean: 0,
    crouch: 0,
    legSpread: 0.22,
    headTilt: 0
  },
  {
    id: 'FROG_SQUAT',
    name: '🐸 튼튼 개구리 스쿼트',
    shortName: '개구리 스쿼트',
    benefit: '무릎을 굽혀 쏙 내려앉으면 다리 힘과 균형감이 쑥쑥!',
    wallColor: '#2dd4bf',
    rimColor: '#0d9488',
    leftUpper: normVec(-0.52, 0.85),
    leftFore: normVec(-0.15, 0.99),
    rightUpper: normVec(0.52, 0.85),
    rightFore: normVec(0.15, 0.99),
    torsoLean: 0,
    crouch: 0.65,
    legSpread: 0.44,
    headTilt: 0
  },
  {
    id: 'SUPER_HERO_DIAG',
    name: '🦸 슈퍼맨 대각선 뻗기',
    shortName: '슈퍼맨 뻗기',
    benefit: '위아래 대각선으로 시원하게 뻗어 좌우 협응력 UP!',
    wallColor: '#6366f1',
    rimColor: '#4338ca',
    leftUpper: normVec(-0.72, -0.69),
    leftFore: normVec(-0.72, -0.69),
    rightUpper: normVec(0.62, 0.78),
    rightFore: normVec(0.62, 0.78),
    torsoLean: -0.14,
    crouch: 0,
    legSpread: 0.34,
    headTilt: -0.1
  }
];

export function createNeutralAvatarState() {
  return {
    leftUpper: normVec(-0.36, 0.93),
    leftFore: normVec(-0.20, 0.98),
    rightUpper: normVec(0.36, 0.93),
    rightFore: normVec(0.20, 0.98),
    torsoLean: 0,
    crouch: 0,
    legSpread: 0.22,
    headTilt: 0,
    hasLivePose: false
  };
}

/**
 * Extracts normalized, scale-invariant joint directions from MediaPipe PoseLandmarker landmarks.
 * Note: The avatar does NOT translate laterally — we read relative joint vectors only!
 * Side assignment uses actual mirrored screenX so screen-left matches screen-left intuitively.
 */
export function extractNormalizedAvatarTarget(poses, mirror = true, standingShoulderY = null) {
  if (!poses || poses.length === 0 || !poses[0]) return null;
  const lm = poses[0];
  const sh11 = lm[11];
  const sh12 = lm[12];
  if (!isVisible(sh11) || !isVisible(sh12)) return null;

  const toScreen = (pt) => ({
    x: mirror ? 1.0 - pt.x : pt.x,
    y: pt.y
  });

  const s11 = toScreen(sh11);
  const s12 = toScreen(sh12);

  // Assign screenLeft vs screenRight deterministically by screen X coordinate
  const leftIs11 = s11.x <= s12.x;
  const scrLeftIdx = leftIs11 ? { sh: 11, el: 13, wr: 15 } : { sh: 12, el: 14, wr: 16 };
  const scrRightIdx = leftIs11 ? { sh: 12, el: 14, wr: 16 } : { sh: 11, el: 13, wr: 15 };

  const shL = toScreen(lm[scrLeftIdx.sh]);
  const shR = toScreen(lm[scrRightIdx.sh]);
  const shMid = { x: (shL.x + shR.x) * 0.5, y: (shL.y + shR.y) * 0.5 };

  const extractArm = (idxSet, fallbackSide) => {
    const sh = toScreen(lm[idxSet.sh]);
    const elRaw = lm[idxSet.el];
    const wrRaw = lm[idxSet.wr];

    let upper = normVec(fallbackSide * 0.36, 0.93);
    let fore = normVec(fallbackSide * 0.20, 0.98);

    if (isVisible(elRaw)) {
      const el = toScreen(elRaw);
      upper = normVec(el.x - sh.x, el.y - sh.y, upper.x, upper.y);
      if (isVisible(wrRaw)) {
        const wr = toScreen(wrRaw);
        fore = normVec(wr.x - el.x, wr.y - el.y, upper.x, upper.y);
      } else {
        fore = { ...upper };
      }
    } else if (isVisible(wrRaw)) {
      const wr = toScreen(wrRaw);
      upper = normVec(wr.x - sh.x, wr.y - sh.y, upper.x, upper.y);
      fore = { ...upper };
    }
    return { upper, fore };
  };

  const leftArm = extractArm(scrLeftIdx, -1);
  const rightArm = extractArm(scrRightIdx, 1);

  // Torso lean (+right, -left) derived from hip midpoint -> shoulder midpoint, or shoulder tilt
  let torsoLean = 0;
  let hipMidY = null;
  if (isVisible(lm[23]) && isVisible(lm[24])) {
    const h23 = toScreen(lm[23]);
    const h24 = toScreen(lm[24]);
    const hipMidX = (h23.x + h24.x) * 0.5;
    hipMidY = (h23.y + h24.y) * 0.5;
    const dxTorso = shMid.x - hipMidX;
    const dyTorso = Math.max(0.08, hipMidY - shMid.y);
    torsoLean = clamp(Math.atan2(dxTorso, dyTorso), -0.45, 0.45);
  } else {
    // Upper-body webcam fallback: shoulder elevation angle + head X lean relative to shoulders
    const shTilt = clamp((shR.y - shL.y) / Math.max(0.08, Math.abs(shR.x - shL.x)), -0.35, 0.35);
    let headOffset = 0;
    if (isVisible(lm[0])) {
      const nose = toScreen(lm[0]);
      headOffset = clamp((nose.x - shMid.x) / Math.max(0.1, Math.abs(shR.x - shL.x)), -0.35, 0.35);
    }
    torsoLean = clamp(shTilt * 0.65 + headOffset * 0.55, -0.45, 0.45);
  }

  let headTilt = torsoLean * 0.7;
  if (isVisible(lm[0])) {
    const nose = toScreen(lm[0]);
    headTilt = clamp((nose.x - shMid.x) * 2.4 + torsoLean * 0.5, -0.45, 0.45);
  }

  // Squat / Crouch detection relative to calibrated standing shoulder baseline
  let crouch = 0;
  if (standingShoulderY != null) {
    const drop = shMid.y - standingShoulderY;
    crouch = clamp((drop - 0.03) / 0.14, 0, 1);
  }

  // Optional live leg spread if knees/ankles visible
  let legSpread = crouch > 0.35 ? 0.40 : 0.22;
  if (isVisible(lm[27]) && isVisible(lm[28])) {
    const a27 = toScreen(lm[27]);
    const a28 = toScreen(lm[28]);
    const shDist = Math.max(0.08, Math.abs(shR.x - shL.x));
    legSpread = clamp(Math.abs(a28.x - a27.x) / (shDist * 2.2), 0.15, 0.55);
  }

  return {
    leftUpper: leftArm.upper,
    leftFore: leftArm.fore,
    rightUpper: rightArm.upper,
    rightFore: rightArm.fore,
    torsoLean,
    crouch,
    legSpread,
    headTilt,
    shoulderMidY: shMid.y,
    hasLivePose: true
  };
}

/**
 * Computes forward-kinematics pixel joint positions around a fixed podium center (originX, floorY).
 * Used identically for drawing both the Player Avatar and the Approaching Wall Cutout!
 */
export function computeAvatarSkeletonPoints(poseState, originX, floorY, unitScale = 1.0) {
  const s = unitScale;
  const crouchDrop = (poseState.crouch || 0) * 52 * s;
  const legLenUpper = 42 * s;
  const legLenLower = 42 * s;

  // Root hip lifts slightly lower during crouch while keeping feet planted on floorY!
  const hipY = floorY - legLenUpper - legLenLower + crouchDrop;
  const lean = poseState.torsoLean || 0;
  const torsoLen = 68 * s;

  const hipX = originX;
  const shMidX = hipX + Math.sin(lean) * torsoLen;
  const shMidY = hipY - Math.cos(lean) * torsoLen;

  const shHalf = 22 * s;
  const cosL = Math.cos(lean);
  const sinL = Math.sin(lean);
  const shLeft = { x: shMidX - cosL * shHalf, y: shMidY - sinL * shHalf };
  const shRight = { x: shMidX + cosL * shHalf, y: shMidY + sinL * shHalf };

  const headTilt = poseState.headTilt || lean * 0.7;
  const headCenter = {
    x: shMidX + Math.sin(headTilt) * 26 * s,
    y: shMidY - Math.cos(headTilt) * 28 * s
  };

  const upperLen = 36 * s;
  const foreLen = 34 * s;
  const lu = poseState.leftUpper || normVec(-0.36, 0.93);
  const lf = poseState.leftFore || normVec(-0.20, 0.98);
  const ru = poseState.rightUpper || normVec(0.36, 0.93);
  const rf = poseState.rightFore || normVec(0.20, 0.98);

  const elLeft = { x: shLeft.x + lu.x * upperLen, y: shLeft.y + lu.y * upperLen };
  const wrLeft = { x: elLeft.x + lf.x * foreLen, y: elLeft.y + lf.y * foreLen };
  const elRight = { x: shRight.x + ru.x * upperLen, y: shRight.y + ru.y * upperLen };
  const wrRight = { x: elRight.x + rf.x * foreLen, y: elRight.y + rf.y * foreLen };

  // Legs bend knees outward cleanly when crouching
  const hipSpread = 13 * s;
  const ankleSpread = Math.max(16 * s, (poseState.legSpread || 0.22) * 72 * s);
  const hipL = { x: hipX - hipSpread, y: hipY };
  const hipR = { x: hipX + hipSpread, y: hipY };
  const footL = { x: originX - ankleSpread, y: floorY };
  const footR = { x: originX + ankleSpread, y: floorY };

  const kneeOut = (poseState.crouch || 0) * 24 * s;
  const kneeL = {
    x: (hipL.x + footL.x) * 0.5 - kneeOut,
    y: (hipL.y + footL.y) * 0.5 - crouchDrop * 0.15
  };
  const kneeR = {
    x: (hipR.x + footR.x) * 0.5 + kneeOut,
    y: (hipR.y + footR.y) * 0.5 - crouchDrop * 0.15
  };

  return {
    originX,
    floorY,
    headCenter,
    headR: 20 * s,
    shMid: { x: shMidX, y: shMidY },
    shLeft,
    shRight,
    elLeft,
    wrLeft,
    elRight,
    wrRight,
    hipMid: { x: hipX, y: hipY },
    hipL,
    hipR,
    kneeL,
    kneeR,
    footL,
    footR
  };
}

function dotScore(v1, v2) {
  const dot = clamp(v1.x * v2.x + v1.y * v2.y, -1, 1);
  // dot >= 0.88 (~28 deg) => 1.0, dot <= 0.28 (~73 deg) => 0.0
  return clamp((dot - 0.28) / (0.88 - 0.28), 0, 1);
}

/**
 * Evaluates how well the live fixed-center avatar matches the approaching wall's stretching cutout.
 */
export function evaluatePoseMatch(avatar, targetPose) {
  if (!avatar || !targetPose) {
    return {
      fitRatio: 0,
      passed: false,
      leftArmOk: false,
      rightArmOk: false,
      postureOk: false,
      hint: '동작을 맞춰주세요!'
    };
  }

  const lUp = dotScore(avatar.leftUpper, targetPose.leftUpper);
  const lFore = dotScore(avatar.leftFore, targetPose.leftFore);
  const leftArmScore = lUp * 0.52 + lFore * 0.48;

  const rUp = dotScore(avatar.rightUpper, targetPose.rightUpper);
  const rFore = dotScore(avatar.rightFore, targetPose.rightFore);
  const rightArmScore = rUp * 0.52 + rFore * 0.48;

  let postureScore = 1.0;
  let postureHint = '';
  const targetCrouch = targetPose.crouch || 0;
  const targetLean = targetPose.torsoLean || 0;

  if (targetCrouch >= 0.35) {
    // Crouch / Squat pose: requires dipping down smoothly!
    const cr = avatar.crouch || 0;
    postureScore = clamp(cr / 0.38, 0, 1);
    if (postureScore < 0.7) postureHint = '🐸 무릎을 굽혀 쏙 내려앉으세요!';
  } else {
    // Reject accidental crouching under tall standing cutouts
    const excessCrouchPenalty = Math.max(0, (avatar.crouch || 0) - 0.32) * 1.6;
    if (Math.abs(targetLean) >= 0.16) {
      const sameDir = Math.sign(avatar.torsoLean || 0) === Math.sign(targetLean);
      const leanMag = Math.abs(avatar.torsoLean || 0);
      const leanMatch = sameDir ? clamp(leanMag / (Math.abs(targetLean) * 0.65), 0.55, 1) : 0.45;
      postureScore = clamp(leanMatch - excessCrouchPenalty, 0, 1);
      if (!sameDir || leanMag < 0.08) {
        postureHint = targetLean < 0 ? '🌙 몸과 팔을 왼쪽으로 더 굽히세요!' : '🌙 몸과 팔을 오른쪽으로 더 굽히세요!';
      }
    } else {
      postureScore = clamp(1.0 - excessCrouchPenalty, 0, 1);
    }
  }

  let fitRatio;
  if (targetCrouch >= 0.35) {
    fitRatio = postureScore * 0.56 + leftArmScore * 0.22 + rightArmScore * 0.22;
  } else {
    fitRatio = leftArmScore * 0.40 + rightArmScore * 0.40 + postureScore * 0.20;
  }

  const leftArmOk = leftArmScore >= 0.65;
  const rightArmOk = rightArmScore >= 0.65;
  const postureOk = postureScore >= 0.65;
  const passed = fitRatio >= PASS_FIT_THRESHOLD;

  let hint = '';
  if (!passed) {
    if (postureHint) hint = postureHint;
    else if (!leftArmOk && !rightArmOk) hint = '🙌 양팔 각도를 벽 구멍에 맞추세요!';
    else if (!leftArmOk) hint = '💪 화면 왼쪽 팔을 더 맞춰주세요!';
    else if (!rightArmOk) hint = '💪 화면 오른쪽 팔을 더 맞춰주세요!';
    else hint = '✨ 조금만 더 정확하게!';
  }

  return {
    fitRatio,
    passed,
    leftArmScore,
    rightArmScore,
    postureScore,
    leftArmOk,
    rightArmOk,
    postureOk,
    hint
  };
}
