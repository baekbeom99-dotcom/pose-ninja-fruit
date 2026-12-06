import assert from 'node:assert/strict';
import { HoleEngine, getStageSpeedProfile } from '../js/game/hole/holeEngine.js';
import {
  KID_STRETCH_POSES,
  PASS_FIT_THRESHOLD,
  extractNormalizedAvatarTarget,
  computeAvatarSkeletonPoints,
  evaluatePoseMatch,
  normVec
} from '../js/game/hole/holePoses.js';

function makeMockUI() {
  const calls = { score: [], lives: [] };
  return {
    calls,
    updateScore(s) {
      calls.score.push(s);
    },
    updateLives(l) {
      calls.lives.push(l);
    }
  };
}

function makeMockSound() {
  const calls = { pass: 0, hit: 0, levelUp: 0 };
  return {
    calls,
    playWallPass() {
      calls.pass += 1;
    },
    playWallHit() {
      calls.hit += 1;
    },
    playLevelUp() {
      calls.levelUp += 1;
    }
  };
}

function makeMockCtx() {
  const noop = () => {};
  const grad = { addColorStop: noop };
  return {
    save: noop,
    restore: noop,
    clearRect: noop,
    fillRect: noop,
    strokeRect: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    arc: noop,
    ellipse: noop,
    fill: noop,
    stroke: noop,
    translate: noop,
    rotate: noop,
    scale: noop,
    fillText: noop,
    createLinearGradient: () => grad,
    createRadialGradient: () => grad,
    globalAlpha: 1,
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    font: '12px sans-serif',
    textAlign: 'left',
    textBaseline: 'alphabetic'
  };
}

/**
 * Helper to synthesize MediaPipe PoseLandmarker 33-point skeleton shifted to an arbitrary
 * horizontal camera coordinate `centerX`, supporting custom arm angles, leg angles, and sideways facing!
 */
function buildSyntheticMediaPipePose({
  centerX = 0.5,
  shoulderY = 0.40,
  shoulderHalfWidth = 0.08,
  noseOffset = 0,
  leftArmVec = { x: 0, y: -1 },
  leftForeVec = null,
  rightArmVec = { x: 0, y: -1 },
  rightForeVec = null,
  leftThighVec = { x: -0.08, y: 0.99 },
  leftShinVec = { x: -0.03, y: 1.0 },
  rightThighVec = { x: 0.08, y: 0.99 },
  rightShinVec = { x: 0.03, y: 1.0 },
  torsoLean = 0,
  mirror = true
} = {}) {
  const lm = Array.from({ length: 33 }, () => ({ x: centerX, y: 0.5, visibility: 0.99 }));
  const toRawX = (screenX) => (mirror ? 1.0 - screenX : screenX);
  const shScreenCenter = mirror ? 1.0 - centerX : centerX;

  const torsoLen = 0.24;
  const hipCenter = { x: shScreenCenter - Math.sin(torsoLean) * torsoLen, y: shoulderY + Math.cos(torsoLean) * torsoLen };

  const shLScr = { x: shScreenCenter - shoulderHalfWidth, y: shoulderY };
  const shRScr = { x: shScreenCenter + shoulderHalfWidth, y: shoulderY };

  lm[0] = { x: toRawX(shScreenCenter + noseOffset), y: shoulderY - 0.13, visibility: 0.99 };
  lm[11] = { x: toRawX(shLScr.x), y: shLScr.y, visibility: 0.99 };
  lm[12] = { x: toRawX(shRScr.x), y: shRScr.y, visibility: 0.99 };

  // Arms
  const lf = leftForeVec || leftArmVec;
  const rf = rightForeVec || rightArmVec;
  const elL = { x: shLScr.x + leftArmVec.x * 0.10, y: shLScr.y + leftArmVec.y * 0.10 };
  const wrL = { x: elL.x + lf.x * 0.10, y: elL.y + lf.y * 0.10 };
  const elR = { x: shRScr.x + rightArmVec.x * 0.10, y: shRScr.y + rightArmVec.y * 0.10 };
  const wrR = { x: elR.x + rf.x * 0.10, y: elR.y + rf.y * 0.10 };

  lm[13] = { x: toRawX(elL.x), y: elL.y, visibility: 0.99 };
  lm[15] = { x: toRawX(wrL.x), y: wrL.y, visibility: 0.99 };
  lm[14] = { x: toRawX(elR.x), y: elR.y, visibility: 0.99 };
  lm[16] = { x: toRawX(wrR.x), y: wrR.y, visibility: 0.99 };

  // Hips, Knees, Ankles
  const hipHalf = shoulderHalfWidth * 0.72 + 0.01;
  const hipL = { x: hipCenter.x - hipHalf, y: hipCenter.y };
  const hipR = { x: hipCenter.x + hipHalf, y: hipCenter.y };
  const kneeL = { x: hipL.x + leftThighVec.x * 0.14, y: hipL.y + leftThighVec.y * 0.14 };
  const ankleL = { x: kneeL.x + leftShinVec.x * 0.14, y: kneeL.y + leftShinVec.y * 0.14 };
  const kneeR = { x: hipR.x + rightThighVec.x * 0.14, y: hipR.y + rightThighVec.y * 0.14 };
  const ankleR = { x: kneeR.x + rightShinVec.x * 0.14, y: kneeR.y + rightShinVec.y * 0.14 };

  lm[23] = { x: toRawX(hipL.x), y: hipL.y, visibility: 0.99 };
  lm[24] = { x: toRawX(hipR.x), y: hipR.y, visibility: 0.99 };
  lm[25] = { x: toRawX(kneeL.x), y: kneeL.y, visibility: 0.99 };
  lm[26] = { x: toRawX(kneeR.x), y: kneeR.y, visibility: 0.99 };
  lm[27] = { x: toRawX(ankleL.x), y: ankleL.y, visibility: 0.99 };
  lm[28] = { x: toRawX(ankleR.x), y: ankleR.y, visibility: 0.99 };
  return [lm];
}

// 1. All 12 diverse kids stretching poses exist (including active leg poses & sideways poses)
assert.equal(KID_STRETCH_POSES.length, 12);
const legPoses = KID_STRETCH_POSES.filter((p) => p.requireLegs);
const sidePoses = KID_STRETCH_POSES.filter((p) => p.facing !== 0);
assert.ok(legPoses.length >= 6, `Expected >=6 leg-tracked poses, got ${legPoses.length}`);
assert.ok(sidePoses.length >= 3, `Expected >=3 sideways profile poses, got ${sidePoses.length}`);
for (const pose of KID_STRETCH_POSES) {
  assert.ok(pose.id && pose.name && pose.shortName && pose.benefit, `Missing metadata on ${pose.id}`);
}

// 2. Fixed-center podium avatar NEVER shifts laterally even if player stands far left/right on webcam
{
  const engine = new HoleEngine(1280, 720, makeMockUI(), makeMockSound(), () => 0.1);
  engine.start();
  const originBefore = engine.getAvatarOrigin();
  assert.equal(originBefore.originX, 640);

  const farLeftPose = buildSyntheticMediaPipePose({
    centerX: 0.18,
    leftArmVec: normVec(-0.80, -0.60),
    rightArmVec: normVec(0.80, -0.60),
    leftThighVec: normVec(-0.46, 0.89),
    leftShinVec: normVec(-0.46, 0.89),
    rightThighVec: normVec(0.46, 0.89),
    rightShinVec: normVec(0.46, 0.89)
  });
  for (let i = 0; i < 14; i++) engine.update(0.05, i * 0.05, farLeftPose, true);
  const ptsLeft = computeAvatarSkeletonPoints(engine.avatar, originBefore.originX, originBefore.floorY, originBefore.unitScale);
  assert.equal(ptsLeft.originX, 640, 'Avatar podium originX must remain locked to center');

  const starPose = KID_STRETCH_POSES.find((p) => p.id === 'STAR_SPREAD');
  const fitStar = evaluatePoseMatch(engine.avatar, starPose);
  assert.ok(fitStar.passed && fitStar.legsOk, `Expected STAR_SPREAD pass with live wide legs, fit=${fitStar.fitRatio}`);

  // Move player far right on webcam & lift left knee into FLAMINGO_LEFT!
  const farRightFlamingo = buildSyntheticMediaPipePose({
    centerX: 0.82,
    leftArmVec: normVec(-0.98, 0.14),
    rightArmVec: normVec(0.98, 0.14),
    leftThighVec: normVec(-0.52, -0.85),
    leftShinVec: normVec(-0.06, 0.99),
    rightThighVec: normVec(0.04, 0.99),
    rightShinVec: normVec(0.02, 1.0)
  });
  for (let i = 0; i < 16; i++) engine.update(0.05, 1 + i * 0.05, farRightFlamingo, true);
  const ptsRight = computeAvatarSkeletonPoints(engine.avatar, originBefore.originX, originBefore.floorY, originBefore.unitScale);
  assert.equal(ptsRight.originX, 640, 'Avatar podium originX must remain locked to center');

  const flamingoPose = KID_STRETCH_POSES.find((p) => p.id === 'FLAMINGO_LEFT');
  const fitFlamingo = evaluatePoseMatch(engine.avatar, flamingoPose);
  assert.ok(fitFlamingo.passed && fitFlamingo.legsOk, `Expected FLAMINGO_LEFT match with knee lifted, fit=${fitFlamingo.fitRatio}`);
}

// 3. Sideways orientation detection & validation (`facing` = -1 left vs +1 right)
{
  const engine = new HoleEngine(1280, 720, makeMockUI(), makeMockSound(), () => 0.1);
  engine.start();

  const sideLungeWall = KID_STRETCH_POSES.find((p) => p.id === 'SIDE_LUNGE_LEFT');

  // Facing RIGHT sideways while trying a LEFT lunge wall should NOT pass!
  const wrongSidePose = buildSyntheticMediaPipePose({
    shoulderHalfWidth: 0.022,
    noseOffset: 0.08,
    leftArmVec: sideLungeWall.leftUpper,
    rightArmVec: sideLungeWall.rightUpper,
    leftThighVec: sideLungeWall.leftThigh,
    leftShinVec: sideLungeWall.leftShin,
    rightThighVec: sideLungeWall.rightThigh,
    rightShinVec: sideLungeWall.rightShin
  });
  for (let i = 0; i < 16; i++) engine.update(0.05, i * 0.05, wrongSidePose, true);
  assert.ok(engine.avatar.facing > 0.5, `Expected positive RIGHT facing, got ${engine.avatar.facing}`);
  const wrongEval = evaluatePoseMatch(engine.avatar, sideLungeWall);
  assert.equal(wrongEval.passed, false, 'Wrong sideways direction must be rejected');

  // Turning LEFT sideways matches SIDE_LUNGE_LEFT cleanly!
  const leftSidePose = buildSyntheticMediaPipePose({
    shoulderHalfWidth: 0.022,
    noseOffset: -0.08,
    leftArmVec: sideLungeWall.leftUpper,
    leftForeVec: sideLungeWall.leftFore,
    rightArmVec: sideLungeWall.rightUpper,
    rightForeVec: sideLungeWall.rightFore,
    leftThighVec: sideLungeWall.leftThigh,
    leftShinVec: sideLungeWall.leftShin,
    rightThighVec: sideLungeWall.rightThigh,
    rightShinVec: sideLungeWall.rightShin,
    shoulderY: 0.50
  });
  engine.standingShoulderY = 0.36;
  for (let i = 0; i < 18; i++) engine.update(0.05, 1 + i * 0.05, leftSidePose, true);
  assert.ok(engine.avatar.facing < -0.5, `Expected negative LEFT facing, got ${engine.avatar.facing}`);
  const rightEval = evaluatePoseMatch(engine.avatar, sideLungeWall);
  assert.ok(rightEval.passed, `Expected SIDE_LUNGE_LEFT pass when turned left, fit=${rightEval.fitRatio}`);
}

// 4. Stage Speed Escalation: Level increases every 3 walls & speeds up approaching walls + plays level-up sound!
{
  const p1 = getStageSpeedProfile(0);
  const p2 = getStageSpeedProfile(3);
  const p3 = getStageSpeedProfile(6);
  const p4 = getStageSpeedProfile(9);
  assert.equal(p1.level, 1);
  assert.equal(p2.level, 2);
  assert.equal(p3.level, 3);
  assert.equal(p4.level, 4);
  assert.ok(p2.speedMultiplier > p1.speedMultiplier && p3.speedMultiplier > p2.speedMultiplier && p4.speedMultiplier > p3.speedMultiplier,
    'Speed multiplier must increase cleanly at every stage');

  const ui = makeMockUI();
  const sound = makeMockSound();
  const engine = new HoleEngine(1280, 720, ui, sound, () => 0.25);
  let gameOverCount = 0;
  engine.onGameOver = () => {
    gameOverCount += 1;
  };
  engine.start();
  engine.lives = 2;

  // Clear 4 walls -> hits Stage 2 at wall 3 and heals +1 heart at wall 4!
  for (let s = 0; s < 4; s++) {
    const pose = KID_STRETCH_POSES[s];
    engine.spawnWall(pose);
    assert.equal(engine.setPresetPose(s), true);
    for (let step = 0; step < 150 && engine.currentWall; step++) {
      engine.update(0.05, step * 0.05, [], true);
    }
  }

  assert.equal(engine.wallsCleared, 4);
  assert.equal(engine.level, 2);
  assert.ok(engine.speedMultiplier > 1.15, `Stage 2 speed should exceed 1.15x, got ${engine.speedMultiplier}`);
  assert.equal(sound.calls.levelUp, 1, 'Level up sound should trigger on entering Stage 2');
  assert.equal(engine.lives, 3, '4 consecutive passes should restore +1 heart');

  // Verify newly spawned wall in Stage 2 uses higher speed than Stage 1
  const wallLv2 = engine.spawnWall(KID_STRETCH_POSES[0]);
  assert.ok(wallLv2.duration < p1.duration, `Stage 2 duration (${wallLv2.duration}) must be shorter than Stage 1 (${p1.duration})`);

  // Crash 3 times with mismatched neutral pose -> GAMEOVER
  engine.clearPresetPose();
  const skyPose = KID_STRETCH_POSES[0];
  for (let hit = 0; hit < 3; hit++) {
    engine.spawnWall(skyPose);
    for (let step = 0; step < 150 && engine.currentWall; step++) {
      engine.update(0.05, step * 0.05, [], true);
    }
  }
  assert.equal(sound.calls.hit, 3);
  assert.equal(engine.lives, 0);
  assert.equal(engine.isActive, false);
  assert.equal(gameOverCount, 1);
}

// 5. All 12 presets pass their own walls & studio + mascot headless render completes cleanly
{
  const engine = new HoleEngine(1280, 720, makeMockUI(), makeMockSound(), () => 0.1);
  engine.start();
  const ctx = makeMockCtx();

  for (let i = 0; i < KID_STRETCH_POSES.length; i++) {
    const pose = KID_STRETCH_POSES[i];
    engine.spawnWall(pose);
    engine.setPresetPose(i);
    for (let step = 0; step < 14; step++) {
      engine.update(0.04, step * 0.04, [], true);
    }
    const evalRes = evaluatePoseMatch(engine.avatar, pose);
    assert.ok(evalRes.passed, `Preset ${i} (${pose.id}) should pass cleanly (fit=${evalRes.fitRatio})`);
    engine.render(ctx);
  }
}

console.log('ALL_HOLE_IN_WALL_TESTS_PASSED');
