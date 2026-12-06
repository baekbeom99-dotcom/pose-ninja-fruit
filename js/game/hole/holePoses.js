/**
 * Kids Healthy Stretching Poses & Joint-vs-Cutout Geometric Fit Evaluator
 * for "🤸 홀 인 더 월 (Hole in the Wall)" mode.
 *
 * Screen-Space Coordinate Convention:
 *   +X = screen right, +Y = screen down
 *   Unit vectors point from parent joint -> child joint:
 *     UP    = (0, -1),  DOWN = (0, 1)
 *     LEFT  = (-1, 0),  RIGHT = (1, 0)
 *
 * `facing`:
 *   0  = Front-facing camera
 *  -1  = Sideways profile facing screen LEFT
 *  +1  = Sideways profile facing screen RIGHT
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
 * 12 diverse kid-friendly stretching & balance poses:
 * - Upper-body stretches (Manse, Butterfly W, Side Arcs)
 * - Active leg & balance poses (Star Spread, Flamingo Knee L/R, Ballet Side Kick L/R, Frog Squat)
 * - Sideways profile poses (Side Archer Lunge Left, Side Chair Right, Side Airplane Balance Left)
 */
export const KID_STRETCH_POSES = [
  {
    id: 'SKY_MANSE',
    name: '🙌 하늘 쭉쭉 만세',
    shortName: '하늘 만세',
    benefit: '굽은 척추와 어깨를 위로 쭉 펴주는 키 크는 스트레칭!',
    wallColor: '#38bdf8',
    rimColor: '#0284c7',
    facing: 0,
    leftUpper: normVec(-0.18, -0.98),
    leftFore: normVec(0.05, -1.0),
    rightUpper: normVec(0.18, -0.98),
    rightFore: normVec(-0.05, -1.0),
    leftThigh: normVec(-0.08, 0.99),
    leftShin: normVec(-0.03, 1.0),
    rightThigh: normVec(0.08, 0.99),
    rightShin: normVec(0.03, 1.0),
    torsoLean: 0,
    crouch: 0,
    headTilt: 0,
    requireLegs: false
  },
  {
    id: 'STAR_SPREAD',
    name: '⭐ 큰 별 활짝 벌리기',
    shortName: '큰 별 벌리기',
    benefit: '팔다리를 별처럼 활짝 펴서 전신 혈액순환과 성장판 자극!',
    wallColor: '#a855f7',
    rimColor: '#7e22ce',
    facing: 0,
    leftUpper: normVec(-0.80, -0.60),
    leftFore: normVec(-0.80, -0.60),
    rightUpper: normVec(0.80, -0.60),
    rightFore: normVec(0.80, -0.60),
    leftThigh: normVec(-0.46, 0.89),
    leftShin: normVec(-0.46, 0.89),
    rightThigh: normVec(0.46, 0.89),
    rightShin: normVec(0.46, 0.89),
    torsoLean: 0,
    crouch: 0,
    headTilt: 0,
    requireLegs: true
  },
  {
    id: 'FLAMINGO_LEFT',
    name: '🦩 왼쪽 학다리 균형',
    shortName: '왼쪽 학다리',
    benefit: '왼쪽 무릎을 높이 들어 한 발 균형감각과 코어 힘 기르기!',
    wallColor: '#f472b6',
    rimColor: '#db2777',
    facing: 0,
    leftUpper: normVec(-0.98, 0.14),
    leftFore: normVec(-0.98, 0.05),
    rightUpper: normVec(0.98, 0.14),
    rightFore: normVec(0.98, 0.05),
    leftThigh: normVec(-0.52, -0.85),
    leftShin: normVec(-0.06, 0.99),
    rightThigh: normVec(0.04, 0.99),
    rightShin: normVec(0.02, 1.0),
    torsoLean: 0.04,
    crouch: 0,
    headTilt: 0,
    requireLegs: true
  },
  {
    id: 'FLAMINGO_RIGHT',
    name: '🦩 오른쪽 학다리 균형',
    shortName: '오른쪽 학다리',
    benefit: '오른쪽 무릎을 높이 들어 좌우 대칭 균형을 맞춘다!',
    wallColor: '#ec4899',
    rimColor: '#be185d',
    facing: 0,
    leftUpper: normVec(-0.98, 0.14),
    leftFore: normVec(-0.98, 0.05),
    rightUpper: normVec(0.98, 0.14),
    rightFore: normVec(0.98, 0.05),
    leftThigh: normVec(-0.04, 0.99),
    leftShin: normVec(-0.02, 1.0),
    rightThigh: normVec(0.52, -0.85),
    rightShin: normVec(0.06, 0.99),
    torsoLean: -0.04,
    crouch: 0,
    headTilt: 0,
    requireLegs: true
  },
  {
    id: 'SIDE_KICK_LEFT',
    name: '🩰 왼쪽 다리 쭉 뻗기',
    shortName: '왼쪽 발레킥',
    benefit: '다리를 옆으로 길게 뻗어 고관절과 햄스트링을 유연하게!',
    wallColor: '#fb7185',
    rimColor: '#e11d48',
    facing: 0,
    leftUpper: normVec(-0.88, 0.47),
    leftFore: normVec(-0.88, 0.47),
    rightUpper: normVec(0.18, -0.98),
    rightFore: normVec(-0.55, -0.83),
    leftThigh: normVec(-0.84, 0.54),
    leftShin: normVec(-0.84, 0.54),
    rightThigh: normVec(0.06, 0.99),
    rightShin: normVec(0.04, 1.0),
    torsoLean: 0.14,
    crouch: 0,
    headTilt: 0.1,
    requireLegs: true
  },
  {
    id: 'SIDE_KICK_RIGHT',
    name: '🩰 오른쪽 다리 쭉 뻗기',
    shortName: '오른쪽 발레킥',
    benefit: '오른쪽 다리도 시원하게 뻗어 골반 균형 UP!',
    wallColor: '#fb923c',
    rimColor: '#ea580c',
    facing: 0,
    leftUpper: normVec(-0.18, -0.98),
    leftFore: normVec(0.55, -0.83),
    rightUpper: normVec(0.88, 0.47),
    rightFore: normVec(0.88, 0.47),
    leftThigh: normVec(-0.06, 0.99),
    leftShin: normVec(-0.04, 1.0),
    rightThigh: normVec(0.84, 0.54),
    rightShin: normVec(0.84, 0.54),
    torsoLean: -0.14,
    crouch: 0,
    headTilt: -0.1,
    requireLegs: true
  },
  {
    id: 'BUTTERFLY_W',
    name: '🦋 나비 날개 등 모으기',
    shortName: '나비 W자',
    benefit: '팔꿈치를 90도 굽혀 날개뼈를 모으면 거북목 예방 최고!',
    wallColor: '#facc15',
    rimColor: '#ca8a04',
    facing: 0,
    leftUpper: normVec(-0.98, 0.14),
    leftFore: normVec(-0.04, -1.0),
    rightUpper: normVec(0.98, 0.14),
    rightFore: normVec(0.04, -1.0),
    leftThigh: normVec(-0.14, 0.99),
    leftShin: normVec(-0.06, 0.99),
    rightThigh: normVec(0.14, 0.99),
    rightShin: normVec(0.06, 0.99),
    torsoLean: 0,
    crouch: 0,
    headTilt: 0,
    requireLegs: false
  },
  {
    id: 'FROG_SQUAT',
    name: '🐸 튼튼 개구리 스쿼트',
    shortName: '개구리 스쿼트',
    benefit: '무릎을 굽혀 쏙 내려앉으면 다리 힘과 무릎 탄력이 쑥쑥!',
    wallColor: '#2dd4bf',
    rimColor: '#0d9488',
    facing: 0,
    leftUpper: normVec(-0.52, 0.85),
    leftFore: normVec(-0.15, 0.99),
    rightUpper: normVec(0.52, 0.85),
    rightFore: normVec(0.15, 0.99),
    leftThigh: normVec(-0.78, 0.62),
    leftShin: normVec(0.28, 0.96),
    rightThigh: normVec(0.78, 0.62),
    rightShin: normVec(-0.28, 0.96),
    torsoLean: 0,
    crouch: 0.68,
    headTilt: 0,
    requireLegs: true
  },
  {
    id: 'SIDE_ARC_LEFT',
    name: '🌙 왼쪽 반달 옆구리',
    shortName: '왼쪽 옆구리',
    benefit: '오른쪽 옆구리와 갈비뼈를 무지개처럼 부드럽게 늘려요!',
    wallColor: '#34d399',
    rimColor: '#059669',
    facing: 0,
    leftUpper: normVec(-0.55, 0.83),
    leftFore: normVec(0.35, 0.94),
    rightUpper: normVec(0.14, -0.99),
    rightFore: normVec(-0.80, -0.60),
    leftThigh: normVec(-0.16, 0.98),
    leftShin: normVec(-0.08, 0.99),
    rightThigh: normVec(0.16, 0.98),
    rightShin: normVec(0.08, 0.99),
    torsoLean: -0.28,
    crouch: 0,
    headTilt: -0.22,
    requireLegs: false
  },
  {
    id: 'SIDE_LUNGE_LEFT',
    name: '🏹 왼쪽 측면 활시위 런지',
    shortName: '측면 활 런지',
    benefit: '몸을 왼쪽으로 돌려 앞다리를 굽히면 허벅지와 가슴이 쫙!',
    wallColor: '#f59e0b',
    rimColor: '#b45309',
    facing: -1,
    leftUpper: normVec(-0.99, -0.05),
    leftFore: normVec(-0.99, -0.05),
    rightUpper: normVec(0.92, -0.18),
    rightFore: normVec(-0.75, -0.20),
    leftThigh: normVec(-0.85, 0.52),
    leftShin: normVec(-0.08, 0.99),
    rightThigh: normVec(0.62, 0.78),
    rightShin: normVec(0.55, 0.83),
    torsoLean: -0.10,
    crouch: 0.42,
    headTilt: -0.15,
    requireLegs: true
  },
  {
    id: 'SIDE_CHAIR_RIGHT',
    name: '🪑 오른쪽 측면 투명의자',
    shortName: '측면 투명의자',
    benefit: '오른쪽으로 돌아 투명의자에 앉듯 버티며 척추와 허벅지 강화!',
    wallColor: '#6366f1',
    rimColor: '#4338ca',
    facing: 1,
    leftUpper: normVec(0.98, -0.12),
    leftFore: normVec(0.98, -0.08),
    rightUpper: normVec(0.98, 0.04),
    rightFore: normVec(0.98, 0.04),
    leftThigh: normVec(0.86, 0.50),
    leftShin: normVec(-0.12, 0.99),
    rightThigh: normVec(0.88, 0.46),
    rightShin: normVec(-0.14, 0.99),
    torsoLean: 0.22,
    crouch: 0.62,
    headTilt: 0.16,
    requireLegs: true
  },
  {
    id: 'SIDE_AIRPLANE_LEFT',
    name: '✈️ 측면 슈퍼 비행기 균형',
    shortName: '측면 비행기',
    benefit: '옆으로 돌아 한 다리를 뒤로 뻗으면 온몸 밸런스가 최고!',
    wallColor: '#06b6d4',
    rimColor: '#0e7490',
    facing: -1,
    leftUpper: normVec(-0.86, 0.50),
    leftFore: normVec(-0.86, 0.50),
    rightUpper: normVec(0.85, -0.52),
    rightFore: normVec(0.85, -0.52),
    leftThigh: normVec(-0.06, 0.99),
    leftShin: normVec(-0.02, 1.0),
    rightThigh: normVec(0.94, 0.34),
    rightShin: normVec(0.94, 0.34),
    torsoLean: -1.12,
    crouch: 0.08,
    headTilt: -0.75,
    requireLegs: true
  }
];

export function createNeutralAvatarState() {
  return {
    facing: 0,
    leftUpper: normVec(-0.34, 0.94),
    leftFore: normVec(-0.18, 0.98),
    rightUpper: normVec(0.34, 0.94),
    rightFore: normVec(0.18, 0.98),
    leftThigh: normVec(-0.12, 0.99),
    leftShin: normVec(-0.04, 1.0),
    rightThigh: normVec(0.12, 0.99),
    rightShin: normVec(0.04, 1.0),
    torsoLean: 0,
    crouch: 0,
    headTilt: 0,
    hasLivePose: false,
    hasLiveLegs: false
  };
}

/**
 * Extracts normalized, scale-invariant joint directions from MediaPipe PoseLandmarker landmarks.
 * Note: The avatar does NOT translate laterally — we read relative joint vectors (arms, legs,
 * torso lean, squat crouch, and sideways facing orientation) around the fixed podium center.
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
  const scrLeftArmIdx = leftIs11 ? { sh: 11, el: 13, wr: 15 } : { sh: 12, el: 14, wr: 16 };
  const scrRightArmIdx = leftIs11 ? { sh: 12, el: 14, wr: 16 } : { sh: 11, el: 13, wr: 15 };

  const shL = toScreen(lm[scrLeftArmIdx.sh]);
  const shR = toScreen(lm[scrRightArmIdx.sh]);
  const shMid = { x: (shL.x + shR.x) * 0.5, y: (shL.y + shR.y) * 0.5 };
  const shoulderSpanX = Math.abs(shR.x - shL.x);

  const extractLimb = (startRaw, midRaw, endRaw, defUpper, defLower) => {
    let upper = { ...defUpper };
    let fore = { ...defLower };
    if (!isVisible(startRaw)) return { upper, fore, detected: false };

    const st = toScreen(startRaw);
    if (isVisible(midRaw)) {
      const mid = toScreen(midRaw);
      upper = normVec(mid.x - st.x, mid.y - st.y, upper.x, upper.y);
      if (isVisible(endRaw)) {
        const end = toScreen(endRaw);
        fore = normVec(end.x - mid.x, end.y - mid.y, upper.x, upper.y);
      } else {
        fore = { ...upper };
      }
      return { upper, fore, detected: true };
    }
    if (isVisible(endRaw)) {
      const end = toScreen(endRaw);
      upper = normVec(end.x - st.x, end.y - st.y, upper.x, upper.y);
      fore = { ...upper };
      return { upper, fore, detected: true };
    }
    return { upper, fore, detected: false };
  };

  const leftArm = extractLimb(
    lm[scrLeftArmIdx.sh],
    lm[scrLeftArmIdx.el],
    lm[scrLeftArmIdx.wr],
    normVec(-0.34, 0.94),
    normVec(-0.18, 0.98)
  );
  const rightArm = extractLimb(
    lm[scrRightArmIdx.sh],
    lm[scrRightArmIdx.el],
    lm[scrRightArmIdx.wr],
    normVec(0.34, 0.94),
    normVec(0.18, 0.98)
  );

  // Torso lean (+right, -left) and torso length
  let torsoLean = 0;
  let hipMidX = shMid.x;
  let hipMidY = null;
  let torsoSpan = 0.25;
  const hasHips = isVisible(lm[23]) && isVisible(lm[24]);

  if (hasHips) {
    const h23 = toScreen(lm[23]);
    const h24 = toScreen(lm[24]);
    hipMidX = (h23.x + h24.x) * 0.5;
    hipMidY = (h23.y + h24.y) * 0.5;
    const dxTorso = shMid.x - hipMidX;
    const dyTorso = hipMidY - shMid.y;
    torsoSpan = Math.max(0.12, Math.hypot(dxTorso, dyTorso));
    torsoLean = clamp(Math.atan2(dxTorso, Math.max(0.02, dyTorso)), -1.35, 1.35);
  } else {
    const shTilt = clamp((shR.y - shL.y) / Math.max(0.08, shoulderSpanX), -0.35, 0.35);
    let headOffset = 0;
    if (isVisible(lm[0])) {
      const nose = toScreen(lm[0]);
      headOffset = clamp((nose.x - shMid.x) / Math.max(0.1, shoulderSpanX), -0.35, 0.35);
    }
    torsoLean = clamp(shTilt * 0.65 + headOffset * 0.55, -0.65, 0.65);
  }

  // Squat / Crouch detection relative to calibrated standing shoulder baseline
  let crouch = 0;
  if (standingShoulderY != null) {
    const drop = shMid.y - standingShoulderY;
    crouch = clamp((drop - 0.03) / 0.14, 0, 1);
  }

  // Sideways Profile Detection (`facing`: -1 facing LEFT, 0 FRONT, +1 facing RIGHT)
  let facing = 0;
  const shoulderRatio = shoulderSpanX / Math.max(0.12, torsoSpan);
  const noseOffset = isVisible(lm[0]) ? (toScreen(lm[0]).x - shMid.x) / Math.max(0.12, torsoSpan) : 0;
  const armAvgX = (leftArm.upper.x + leftArm.fore.x + rightArm.upper.x + rightArm.fore.x) * 0.25;

  if (shoulderRatio < 0.56) {
    // Turned sideways relative to camera: use nose direction, lean, or reach direction
    if (Math.abs(noseOffset) >= 0.05) {
      facing = noseOffset < 0 ? -1 : 1;
    } else if (Math.abs(torsoLean) >= 0.14) {
      facing = torsoLean < 0 ? -1 : 1;
    } else if (Math.abs(armAvgX) >= 0.22) {
      facing = armAvgX < 0 ? -1 : 1;
    } else {
      facing = sh11.z != null && sh12.z != null ? (sh11.z < sh12.z ? -1 : 1) : 1;
    }
  } else if (Math.abs(torsoLean) >= 0.62) {
    // Deep sideways airplane lean
    facing = torsoLean < 0 ? -1 : 1;
  }

  // Leg tracking (hips 23/24 -> knees 25/26 -> ankles 27/28)
  let leftLeg = { upper: normVec(-0.12, 0.99), fore: normVec(-0.04, 1.0), detected: false };
  let rightLeg = { upper: normVec(0.12, 0.99), fore: normVec(0.04, 1.0), detected: false };
  let hasLiveLegs = false;

  if (hasHips && (isVisible(lm[25]) || isVisible(lm[26]))) {
    const h23 = toScreen(lm[23]);
    const h24 = toScreen(lm[24]);
    const hipLeftIs23 = facing === 0 ? h23.x <= h24.x : h23.x <= h24.x;
    const lLegIdx = hipLeftIs23 ? { hip: 23, knee: 25, ankle: 27 } : { hip: 24, knee: 26, ankle: 28 };
    const rLegIdx = hipLeftIs23 ? { hip: 24, knee: 26, ankle: 28 } : { hip: 23, knee: 25, ankle: 27 };

    leftLeg = extractLimb(
      lm[lLegIdx.hip],
      lm[lLegIdx.knee],
      lm[lLegIdx.ankle],
      normVec(-0.12, 0.99),
      normVec(-0.04, 1.0)
    );
    rightLeg = extractLimb(
      lm[rLegIdx.hip],
      lm[rLegIdx.knee],
      lm[rLegIdx.ankle],
      normVec(0.12, 0.99),
      normVec(0.04, 1.0)
    );
    hasLiveLegs = leftLeg.detected || rightLeg.detected;

    // Infer crouch cleanly if knees visibly bend deeply even before baseline calibration settles
    if (leftLeg.detected && rightLeg.detected && crouch < 0.2) {
      const avgThighY = (leftLeg.upper.y + rightLeg.upper.y) * 0.5;
      if (avgThighY < 0.72 && Math.abs(torsoLean) < 0.55) {
        crouch = clamp((0.78 - avgThighY) / 0.32, crouch, 0.85);
      }
    }
  } else if (crouch > 0.35) {
    // Waist-up fallback matches bent crouch leg stance gracefully
    const fDir = facing !== 0 ? facing : 0;
    if (fDir === 0) {
      leftLeg = { upper: normVec(-0.68, 0.73), fore: normVec(0.24, 0.97), detected: false };
      rightLeg = { upper: normVec(0.68, 0.73), fore: normVec(-0.24, 0.97), detected: false };
    } else {
      leftLeg = { upper: normVec(fDir * 0.82, 0.56), fore: normVec(-fDir * 0.12, 0.99), detected: false };
      rightLeg = { upper: normVec(fDir * 0.82, 0.56), fore: normVec(-fDir * 0.12, 0.99), detected: false };
    }
  }

  let headTilt = torsoLean * 0.68;
  if (isVisible(lm[0])) {
    const nose = toScreen(lm[0]);
    headTilt = clamp((nose.x - shMid.x) * 2.2 + torsoLean * 0.45, -0.85, 0.85);
  }

  return {
    facing,
    leftUpper: leftArm.upper,
    leftFore: leftArm.fore,
    rightUpper: rightArm.upper,
    rightFore: rightArm.fore,
    leftThigh: leftLeg.upper,
    leftShin: leftLeg.fore,
    rightThigh: rightLeg.upper,
    rightShin: rightLeg.fore,
    torsoLean,
    crouch,
    headTilt,
    shoulderMidY: shMid.y,
    hasLivePose: true,
    hasLiveLegs
  };
}

/**
 * Computes forward-kinematics pixel joint positions around a fixed podium center (originX, floorY).
 * Handles front-facing poses, single-leg lifts, deep splits, squats, AND sideways profiles identically
 * for both the Player Avatar and the Approaching Wall Cutout!
 */
export function computeAvatarSkeletonPoints(poseState, originX, floorY, unitScale = 1.0) {
  const s = unitScale;
  const facing = poseState.facing || 0;
  const profileFactor = clamp(Math.abs(facing), 0, 1);

  const thighLen = 42 * s;
  const shinLen = 42 * s;
  const torsoLen = 68 * s;
  const upperLen = 36 * s;
  const foreLen = 34 * s;

  const lt = poseState.leftThigh || normVec(-0.12, 0.99);
  const ls = poseState.leftShin || normVec(-0.04, 1.0);
  const rt = poseState.rightThigh || normVec(0.12, 0.99);
  const rs = poseState.rightShin || normVec(0.04, 1.0);

  // Hip spread narrows into a sleek stacked side profile when turned sideways
  const hipSpread = (13 - profileFactor * 9) * s;
  const shHalf = (22 - profileFactor * 16) * s;

  // Build relative to temporary hipMid (0, 0), then snap lowest planted foot cleanly to floorY!
  const relHipL = { x: -hipSpread, y: 0 };
  const relHipR = { x: hipSpread, y: 0 };

  const relKneeL = { x: relHipL.x + lt.x * thighLen, y: relHipL.y + lt.y * thighLen };
  const relFootL = { x: relKneeL.x + ls.x * shinLen, y: relKneeL.y + ls.y * shinLen };

  const relKneeR = { x: relHipR.x + rt.x * thighLen, y: relHipR.y + rt.y * thighLen };
  const relFootR = { x: relKneeR.x + rs.x * shinLen, y: relKneeR.y + rs.y * shinLen };

  // Grounding offset: lowest foot stands firmly on podium floorY!
  const lowestFootY = Math.max(relFootL.y, relFootR.y, 26 * s);
  const hipX = originX;
  const hipY = floorY - lowestFootY;

  const lean = poseState.torsoLean || 0;
  const shMidX = hipX + Math.sin(lean) * torsoLen;
  const shMidY = hipY - Math.cos(lean) * torsoLen;

  const cosL = Math.cos(lean);
  const sinL = Math.sin(lean);
  const shLeft = { x: shMidX - cosL * shHalf, y: shMidY - sinL * shHalf };
  const shRight = { x: shMidX + cosL * shHalf, y: shMidY + sinL * shHalf };

  const headTilt = poseState.headTilt != null ? poseState.headTilt : lean * 0.65;
  const headCenter = {
    x: shMidX + Math.sin(headTilt) * 26 * s,
    y: shMidY - Math.cos(headTilt) * 28 * s
  };

  const lu = poseState.leftUpper || normVec(-0.34, 0.94);
  const lf = poseState.leftFore || normVec(-0.18, 0.98);
  const ru = poseState.rightUpper || normVec(0.34, 0.94);
  const rf = poseState.rightFore || normVec(0.18, 0.98);

  const elLeft = { x: shLeft.x + lu.x * upperLen, y: shLeft.y + lu.y * upperLen };
  const wrLeft = { x: elLeft.x + lf.x * foreLen, y: elLeft.y + lf.y * foreLen };
  const elRight = { x: shRight.x + ru.x * upperLen, y: shRight.y + ru.y * upperLen };
  const wrRight = { x: elRight.x + rf.x * foreLen, y: elRight.y + rf.y * foreLen };

  const shift = (p) => ({ x: hipX + p.x, y: hipY + p.y });

  return {
    originX,
    floorY,
    facing,
    lean,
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
    hipL: shift(relHipL),
    hipR: shift(relHipR),
    kneeL: shift(relKneeL),
    kneeR: shift(relKneeR),
    footL: shift(relFootL),
    footR: shift(relFootR)
  };
}

function dotScore(v1, v2) {
  const dot = clamp(v1.x * v2.x + v1.y * v2.y, -1, 1);
  // dot >= 0.88 (~28 deg) => 1.0, dot <= 0.25 (~75 deg) => 0.0
  return clamp((dot - 0.25) / (0.88 - 0.25), 0, 1);
}

/**
 * Evaluates how well the live fixed-center avatar matches the approaching wall's stretching cutout,
 * checking upper-limb angles, leg angles (balance/kicks/squats), torso lean, and sideways orientation.
 */
export function evaluatePoseMatch(avatar, targetPose) {
  if (!avatar || !targetPose) {
    return {
      fitRatio: 0,
      passed: false,
      leftArmOk: false,
      rightArmOk: false,
      legsOk: false,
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

  const ltScore = dotScore(avatar.leftThigh || normVec(-0.12, 0.99), targetPose.leftThigh || normVec(-0.12, 0.99));
  const lsScore = dotScore(avatar.leftShin || normVec(-0.04, 1.0), targetPose.leftShin || normVec(-0.04, 1.0));
  const rtScore = dotScore(avatar.rightThigh || normVec(0.12, 0.99), targetPose.rightThigh || normVec(0.12, 0.99));
  const rsScore = dotScore(avatar.rightShin || normVec(0.04, 1.0), targetPose.rightShin || normVec(0.04, 1.0));
  const rawLegsScore = (ltScore * 0.58 + lsScore * 0.42 + rtScore * 0.58 + rsScore * 0.42) * 0.5;

  // If live waist-up webcam cannot see knees/ankles, evaluate softly unless preset/full-body active
  const legsStrict = avatar.hasLivePose ? Boolean(avatar.hasLiveLegs) : true;
  const legsScore = legsStrict ? rawLegsScore : Math.max(0.74, rawLegsScore);

  let postureScore = 1.0;
  let postureHint = '';
  const targetCrouch = targetPose.crouch || 0;
  const targetLean = targetPose.torsoLean || 0;
  const targetFacing = targetPose.facing || 0;
  let facingOk = true;

  if (targetFacing !== 0) {
    const avFacing = avatar.facing || 0;
    const sameSide = Math.sign(avFacing) === Math.sign(targetFacing) && Math.abs(avFacing) >= 0.45;
    if (!sameSide) {
      facingOk = false;
      postureScore *= 0.35;
      postureHint =
        targetFacing < 0
          ? '↩️ 몸을 화면 왼쪽 옆으로 돌려 측면 자세를 잡으세요!'
          : '↪️ 몸을 화면 오른쪽 옆으로 돌려 측면 자세를 잡으세요!';
    }
  }

  if (targetCrouch >= 0.35) {
    const cr = avatar.crouch || 0;
    const crScore = clamp(cr / 0.36, 0, 1);
    postureScore *= crScore;
    if (!postureHint && crScore < 0.7) {
      postureHint = '🐸 무릎을 굽혀 쏙 내려앉으세요!';
    }
  } else {
    const excessCrouchPenalty = Math.max(0, (avatar.crouch || 0) - 0.34) * 1.4;
    if (Math.abs(targetLean) >= 0.55) {
      // Deep forward/side airplane lean
      const sameDir = Math.sign(avatar.torsoLean || 0) === Math.sign(targetLean);
      const leanMag = Math.abs(avatar.torsoLean || 0);
      const leanMatch = sameDir ? clamp(leanMag / (Math.abs(targetLean) * 0.65), 0.35, 1) : 0.35;
      postureScore *= clamp(leanMatch - excessCrouchPenalty, 0, 1);
      if (!postureHint && (!sameDir || leanMag < 0.45)) {
        postureHint = '✈️ 상체를 더 앞으로 숙이고 뒤 다리를 쭉 뻗으세요!';
      }
    } else if (Math.abs(targetLean) >= 0.16) {
      const sameDir = Math.sign(avatar.torsoLean || 0) === Math.sign(targetLean);
      const leanMag = Math.abs(avatar.torsoLean || 0);
      const leanMatch = sameDir ? clamp(leanMag / (Math.abs(targetLean) * 0.65), 0.55, 1) : 0.45;
      postureScore *= clamp(leanMatch - excessCrouchPenalty, 0, 1);
      if (!postureHint && (!sameDir || leanMag < 0.08)) {
        postureHint = targetLean < 0 ? '🌙 몸을 왼쪽으로 더 굽히세요!' : '🌙 몸을 오른쪽으로 더 굽히세요!';
      }
    } else {
      postureScore *= clamp(1.0 - excessCrouchPenalty, 0, 1);
    }
  }

  let fitRatio;
  if (targetPose.requireLegs) {
    fitRatio = leftArmScore * 0.28 + rightArmScore * 0.28 + legsScore * 0.28 + postureScore * 0.16;
  } else if (targetCrouch >= 0.35) {
    fitRatio = postureScore * 0.45 + legsScore * 0.20 + leftArmScore * 0.175 + rightArmScore * 0.175;
  } else {
    fitRatio = leftArmScore * 0.36 + rightArmScore * 0.36 + legsScore * 0.12 + postureScore * 0.16;
  }

  if (!facingOk) {
    fitRatio = Math.min(fitRatio * 0.65, PASS_FIT_THRESHOLD - 0.08);
  }

  const leftArmOk = leftArmScore >= 0.64;
  const rightArmOk = rightArmScore >= 0.64;
  const legsOk = legsScore >= 0.64;
  const postureOk = postureScore >= 0.64;
  const passed = fitRatio >= PASS_FIT_THRESHOLD;

  let hint = '';
  if (!passed) {
    if (postureHint) hint = postureHint;
    else if (targetPose.requireLegs && !legsOk) hint = '🦵 다리·무릎 자세도 벽 구멍에 맞춰보세요!';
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
    legsScore,
    postureScore,
    leftArmOk,
    rightArmOk,
    legsOk,
    postureOk,
    hint
  };
}
