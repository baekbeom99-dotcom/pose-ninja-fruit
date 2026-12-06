import assert from 'node:assert/strict';
import { HoleEngine } from '../js/game/hole/holeEngine.js';
import {
  KID_STRETCH_POSES,
  PASS_FIT_THRESHOLD,
  extractNormalizedAvatarTarget,
  computeAvatarSkeletonPoints,
  evaluatePoseMatch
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
  const calls = { pass: 0, hit: 0 };
  return {
    calls,
    playWallPass() {
      calls.pass += 1;
    },
    playWallHit() {
      calls.hit += 1;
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
 * horizontal camera coordinate `centerX` (in raw non-mirrored space).
 */
function buildSyntheticMediaPipePose({
  centerX = 0.5,
  shoulderY = 0.42,
  leftArmVec = { x: 0, y: -1 }, // Desired MIRRORED screen vector for screen-left arm
  rightArmVec = { x: 0, y: -1 }, // Desired MIRRORED screen vector for screen-right arm
  lean = 0,
  mirror = true
} = {}) {
  const lm = Array.from({ length: 33 }, () => ({ x: centerX, y: 0.5, visibility: 0.99 }));

  const toRawX = (screenX) => (mirror ? 1.0 - screenX : screenX);
  const shScreenCenter = mirror ? 1.0 - centerX : centerX;

  // Screen-left shoulder uses idx 11 (left of center on mirrored screen), screen-right uses idx 12
  const shLScr = { x: shScreenCenter - 0.08 + lean * 0.08, y: shoulderY - lean * 0.06 };
  const shRScr = { x: shScreenCenter + 0.08 + lean * 0.08, y: shoulderY + lean * 0.06 };

  lm[0] = { x: toRawX(shScreenCenter + lean * 0.14), y: shoulderY - 0.14, visibility: 0.99 };
  lm[11] = { x: toRawX(shLScr.x), y: shLScr.y, visibility: 0.99 };
  lm[12] = { x: toRawX(shRScr.x), y: shRScr.y, visibility: 0.99 };

  // Upper arm + forearm pointing along requested mirrored vectors
  lm[13] = { x: toRawX(shLScr.x + leftArmVec.x * 0.10), y: shLScr.y + leftArmVec.y * 0.10, visibility: 0.99 };
  lm[15] = { x: toRawX(shLScr.x + leftArmVec.x * 0.20), y: shLScr.y + leftArmVec.y * 0.20, visibility: 0.99 };

  lm[14] = { x: toRawX(shRScr.x + rightArmVec.x * 0.10), y: shRScr.y + rightArmVec.y * 0.10, visibility: 0.99 };
  lm[16] = { x: toRawX(shRScr.x + rightArmVec.x * 0.20), y: shRScr.y + rightArmVec.y * 0.20, visibility: 0.99 };

  lm[23] = { x: toRawX(shScreenCenter - 0.06), y: shoulderY + 0.24, visibility: 0.99 };
  lm[24] = { x: toRawX(shScreenCenter + 0.06), y: shoulderY + 0.24, visibility: 0.99 };
  return [lm];
}

// 1. All 8 kids stretching poses exist and include clear benefits
assert.equal(KID_STRETCH_POSES.length, 8);
for (const pose of KID_STRETCH_POSES) {
  assert.ok(pose.id && pose.name && pose.shortName && pose.benefit, `Missing metadata on ${pose.id}`);
}

// 2. Fixed-center podium avatar NEVER shifts laterally even if player stands on far left/right of webcam
{
  const engine = new HoleEngine(1280, 720, makeMockUI(), makeMockSound(), () => 0.1);
  engine.start();
  const originBefore = engine.getAvatarOrigin();
  assert.equal(originBefore.originX, 640);

  const farLeftPose = buildSyntheticMediaPipePose({
    centerX: 0.18,
    leftArmVec: { x: 0, y: -1 },
    rightArmVec: { x: 0, y: -1 }
  });
  for (let i = 0; i < 12; i++) engine.update(0.05, i * 0.05, farLeftPose, true);
  const ptsLeft = computeAvatarSkeletonPoints(engine.avatar, originBefore.originX, originBefore.floorY, originBefore.unitScale);
  assert.equal(ptsLeft.originX, 640, 'Avatar podium originX must remain locked to center');

  const farRightPose = buildSyntheticMediaPipePose({
    centerX: 0.84,
    leftArmVec: { x: -1, y: 0 },
    rightArmVec: { x: 1, y: 0 }
  });
  for (let i = 0; i < 12; i++) engine.update(0.05, 1 + i * 0.05, farRightPose, true);
  const ptsRight = computeAvatarSkeletonPoints(engine.avatar, engine.getAvatarOrigin().originX, engine.getAvatarOrigin().floorY, engine.getAvatarOrigin().unitScale);
  assert.equal(ptsRight.originX, 640, 'Avatar podium originX must remain locked to center even when user walks right');
  // Arms stretched horizontally match Airplane T pose!
  const airplanePose = KID_STRETCH_POSES.find((p) => p.id === 'AIRPLANE_T');
  const fit = evaluatePoseMatch(engine.avatar, airplanePose);
  assert.ok(fit.passed && fit.fitRatio >= PASS_FIT_THRESHOLD, `Expected airplane T match >= ${PASS_FIT_THRESHOLD}, got ${fit.fitRatio}`);
}

// 3. Frog Squat detects shoulder drop relative to standing calibration and distinguishes standing vs squat
{
  const engine = new HoleEngine(1280, 720, makeMockUI(), makeMockSound(), () => 0.5);
  engine.start();
  const standingPose = buildSyntheticMediaPipePose({ shoulderY: 0.36, leftArmVec: { x: 0, y: 1 }, rightArmVec: { x: 0, y: 1 } });
  for (let i = 0; i < 8; i++) engine.update(0.05, i * 0.05, standingPose, true);

  const frogWall = KID_STRETCH_POSES.find((p) => p.id === 'FROG_SQUAT');
  engine.spawnWall(frogWall);

  // Standing straight up should fail the squat wall
  assert.equal(evaluatePoseMatch(engine.avatar, frogWall).passed, false);

  // Dipping down into frog squat with arms angled forward-down should pass!
  const squatPose = buildSyntheticMediaPipePose({
    shoulderY: 0.52,
    leftArmVec: { x: -0.45, y: 0.89 },
    rightArmVec: { x: 0.45, y: 0.89 }
  });
  for (let i = 0; i < 18; i++) engine.update(0.05, 1 + i * 0.05, squatPose, true);
  const squatEval = evaluatePoseMatch(engine.avatar, frogWall);
  assert.ok(squatEval.passed, `Expected squat pose to pass FROG_SQUAT wall, fit=${squatEval.fitRatio}`);
}

// 4. Wall progression, scoring, 4-streak heart heal, and crash -> game over
{
  const ui = makeMockUI();
  const sound = makeMockSound();
  const engine = new HoleEngine(1280, 720, ui, sound, () => 0.25);
  let gameOverCount = 0;
  engine.onGameOver = () => {
    gameOverCount += 1;
  };
  engine.start();

  // Force 1 life missing so we can test 4-streak heart recovery
  engine.lives = 2;

  for (let s = 0; s < 4; s++) {
    const pose = KID_STRETCH_POSES[s];
    engine.spawnWall(pose);
    assert.equal(engine.setPresetPose(s), true);
    // Advance smoothly until wall clears at z = 1.0
    for (let step = 0; step < 150 && engine.currentWall; step++) {
      engine.update(0.05, step * 0.05, [], true);
    }
    assert.equal(engine.currentWall, null, 'Wall should resolve by z=1.0');
  }

  assert.equal(engine.wallsCleared, 4);
  assert.equal(engine.streak, 4);
  assert.equal(sound.calls.pass, 4);
  assert.ok(engine.score >= 400, `Expected score >= 400 after 4 clears, got ${engine.score}`);
  assert.equal(engine.lives, 3, '4 consecutive clears should heal +1 heart up to maxLives');

  // Now fail 3 walls by holding neutral / mismatched pose
  engine.clearPresetPose();
  const skyPose = KID_STRETCH_POSES[0]; // Manse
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

// 5. All 8 presets individually pass their own wall cutout & render works headlessly
{
  const engine = new HoleEngine(1280, 720, makeMockUI(), makeMockSound(), () => 0.1);
  engine.start();
  const ctx = makeMockCtx();

  for (let i = 0; i < KID_STRETCH_POSES.length; i++) {
    const pose = KID_STRETCH_POSES[i];
    engine.spawnWall(pose);
    engine.setPresetPose(i);
    for (let step = 0; step < 12; step++) {
      engine.update(0.04, step * 0.04, [], true);
    }
    const evalRes = evaluatePoseMatch(engine.avatar, pose);
    assert.ok(evalRes.passed, `Preset ${i} (${pose.id}) should cleanly pass its own wall (fit=${evalRes.fitRatio})`);
    engine.render(ctx);
  }
}

console.log('ALL_HOLE_IN_WALL_TESTS_PASSED');
