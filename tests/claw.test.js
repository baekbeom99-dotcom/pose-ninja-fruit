import { CONFIG } from '../js/config.js';
import {
  CLAW_DOLL_TYPES,
  ClawEngine,
  ClawState,
  GRAB_SUCCESS_PROB,
  MID_MOVE_DROP_PROB,
  MIN_DOLL_COVERAGE,
  checkArmsSpread,
  computeDollCoverage
} from '../js/game/claw/clawEngine.js';

let passed = 0;
let total = 0;

function assert(condition, message) {
  total++;
  if (condition) {
    passed++;
    console.log(`[PASS] ${message}`);
  } else {
    console.error(`[FAIL] ${message}`);
  }
}

function makeMockCtx() {
  return {
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    beginPath() {},
    closePath() {},
    arc() {},
    ellipse() {},
    roundRect() {},
    moveTo() {},
    lineTo() {},
    fill() {},
    stroke() {},
    strokeText() {},
    fillText() {},
    setLineDash() {},
    createLinearGradient() {
      return { addColorStop() {} };
    },
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    globalAlpha: 1
  };
}

function makePose({ headX = 0.5, armSpread = false } = {}) {
  const lm = new Array(33).fill(null);
  lm[0] = { x: headX, y: 0.25, visibility: 0.99 };
  lm[11] = { x: 0.42, y: 0.48, visibility: 0.99 };
  lm[12] = { x: 0.58, y: 0.48, visibility: 0.99 };
  if (armSpread) {
    // Wide apart horizontally (> 2.15x shoulder width)
    lm[15] = { x: 0.14, y: 0.48, visibility: 0.99 };
    lm[16] = { x: 0.86, y: 0.48, visibility: 0.99 };
  } else {
    // Arms relaxed near body
    lm[15] = { x: 0.40, y: 0.70, visibility: 0.99 };
    lm[16] = { x: 0.60, y: 0.70, visibility: 0.99 };
  }
  return [lm];
}

function makeSeqRng(values, fallback = 0.9) {
  let idx = 0;
  return () => {
    if (idx < values.length) return values[idx++];
    return fallback;
  };
}

function runTests() {
  console.log('--- Testing Claw Machine Mode (Head Aim, Arm Spread Drop, Coverage, 50%/30% Odds) ---');
  assert(CONFIG.MODES.CLAW_MACHINE === 'CLAW_MACHINE', 'CONFIG.MODES registers CLAW_MACHINE mode');
  assert(
    GRAB_SUCCESS_PROB === 0.5 && MID_MOVE_DROP_PROB === 0.3 && MIN_DOLL_COVERAGE >= 0.5,
    'Probability constants match spec (50% grab, 30% mid-move drop, >= 50% coverage threshold)'
  );

  const uniqueWidths = new Set(CLAW_DOLL_TYPES.map((d) => d.radiusX));
  assert(
    CLAW_DOLL_TYPES.length >= 8 && uniqueWidths.size >= 6,
    `Diverse doll roster (${CLAW_DOLL_TYPES.length} kinds, ${uniqueWidths.size} distinct sizes)`
  );

  // 1. Arm spread detection helper
  const neutralPose = makePose({ armSpread: false })[0];
  const spreadPose = makePose({ armSpread: true })[0];
  assert(checkArmsSpread(neutralPose).spread === false, 'Neutral relaxed arms do not trigger spread drop');
  assert(checkArmsSpread(spreadPose).spread === true, 'Wide open arms trigger spread drop');

  // 2. Head X movement steers claw left & right
  const mockSfx = {
    playClawDrop: () => {},
    playClawGrab: () => {},
    playClawSlip: () => {},
    playClawWin: () => {}
  };
  const engine = new ClawEngine(1280, 720, null, mockSfx, () => 0.5);
  engine.start();
  const initialX = engine.claw.x;
  // Raw headX = 0.75 -> mirrored 0.25 -> left side of pit
  for (let i = 0; i < 20; i++) {
    engine.update(0.03, performance.now(), makePose({ headX: 0.75, armSpread: false }), null, true);
  }
  const leftX = engine.claw.x;
  // Raw headX = 0.25 -> mirrored 0.75 -> right side of pit
  for (let i = 0; i < 25; i++) {
    engine.update(0.03, performance.now(), makePose({ headX: 0.25, armSpread: false }), null, true);
  }
  const rightX = engine.claw.x;
  assert(leftX < initialX && rightX > leftX + 200, 'Head X coordinate steers claw left and right smoothly');

  // 3. Spreading both arms triggers claw DESCENDING state
  for (let i = 0; i < 10; i++) {
    engine.update(0.03, performance.now(), makePose({ headX: 0.5, armSpread: true }), null, true);
  }
  assert(engine.clawState === ClawState.DESCENDING, 'Spreading both arms triggers claw descent');

  // 4. Coverage threshold check: peripheral touch (< MIN_DOLL_COVERAGE) cannot grab even if rng = 0.0
  const testDoll = { ...CLAW_DOLL_TYPES[8], x: 700, y: 600, rowOffset: 0.95 }; // radiusX = 41
  const centerCov = computeDollCoverage(700, 600, testDoll);
  const edgeCov = computeDollCoverage(775, 600, testDoll); // barely clipping right corner
  assert(
    centerCov >= MIN_DOLL_COVERAGE && edgeCov > 0 && edgeCov < MIN_DOLL_COVERAGE,
    `Coverage threshold rejects shallow edge touch (${edgeCov.toFixed(2)} < ${MIN_DOLL_COVERAGE} <= ${centerCov.toFixed(2)})`
  );

  const edgeEngine = new ClawEngine(1280, 720, null, mockSfx, () => 0.0); // rng=0.0 would always grab if allowed
  edgeEngine.start();
  edgeEngine.dolls = [{ ...CLAW_DOLL_TYPES[8], x: 700, y: edgeEngine.getLayout().pitFloorY - 40, rowOffset: 1.0 }];
  edgeEngine.claw.x = 772; // edge contact only (< 55%)
  edgeEngine.triggerDrop();
  for (let i = 0; i < 120; i++) {
    edgeEngine.update(0.02, performance.now(), null, null, true);
  }
  assert(
    edgeEngine.claw.heldDoll === null && edgeEngine.lives === 4 && edgeEngine.score === 0,
    'Insufficient doll contact prevents grabbing even with 0.0 rng roll and deducts 1 life'
  );

  // 5. 50% grab probability check: rng = 0.49 succeeds in picking up doll; rng = 0.51 slips
  const grabWinEng = new ClawEngine(1280, 720, null, mockSfx);
  grabWinEng.start();
  grabWinEng.rng = makeSeqRng([0.49, 0.99], 0.99); // set after start() so pit spawn does not consume rolls
  const targetDollWin = { ...CLAW_DOLL_TYPES[9], x: 750, y: grabWinEng.getLayout().pitFloorY - 42, rowOffset: 0.95 };
  grabWinEng.dolls = [targetDollWin];
  grabWinEng.claw.x = 750;
  grabWinEng.triggerDrop();
  for (let i = 0; i < 110; i++) {
    grabWinEng.update(0.02, performance.now(), null, null, true);
    if (grabWinEng.clawState === ClawState.CARRY_UP) break;
  }
  assert(
    grabWinEng.claw.heldDoll !== null && grabWinEng.clawState === ClawState.CARRY_UP,
    'Grab succeeds with rng < 0.50 (50% grab rate) when centered over doll'
  );

  const grabFailEng = new ClawEngine(1280, 720, null, mockSfx);
  grabFailEng.start();
  grabFailEng.rng = makeSeqRng([0.51], 0.51);
  grabFailEng.dolls = [{ ...CLAW_DOLL_TYPES[9], x: 750, y: grabFailEng.getLayout().pitFloorY - 42, rowOffset: 0.95 }];
  grabFailEng.claw.x = 750;
  grabFailEng.triggerDrop();
  for (let i = 0; i < 110; i++) {
    grabFailEng.update(0.02, performance.now(), null, null, true);
    if (grabFailEng.clawState === ClawState.CARRY_UP) break;
  }
  assert(
    grabFailEng.claw.heldDoll === null && grabFailEng.lives === 4,
    'Grab fails/slips with rng >= 0.50 (50% grab rate) and deducts 1 life'
  );

  // 6. 30% mid-move drop check: rng = 0.29 drops doll during CARRY_MOVE; rng = 0.31 delivers to chute for score
  const midDropEng = new ClawEngine(1280, 720, null, mockSfx);
  midDropEng.start();
  midDropEng.rng = makeSeqRng([0.1, 0.29, 0.4], 0.4);
  midDropEng.dolls = [{ ...CLAW_DOLL_TYPES[10], x: 920, y: midDropEng.getLayout().pitFloorY - 42, rowOffset: 0.95 }];
  midDropEng.claw.x = 920;
  midDropEng.triggerDrop();
  for (let i = 0; i < 450; i++) {
    midDropEng.update(0.02, performance.now(), null, null, true);
    if (midDropEng.clawState === ClawState.AIMING && midDropEng.fallingDolls.length === 0) break;
  }
  assert(
    midDropEng.claw.dropTriggeredMidway === true && midDropEng.caughtCount === 0 && midDropEng.lives === 4 && midDropEng.dolls.length === 1,
    'Mid-carry roll < 0.30 (30% chance) drops doll back into pit and deducts 1 life'
  );

  let scored = 0;
  const fullWinEng = new ClawEngine(1280, 720, null, mockSfx);
  fullWinEng.onScore = (s) => { scored = s; };
  fullWinEng.start();
  fullWinEng.rng = makeSeqRng([0.1, 0.31], 0.6);
  const prizeDoll = { ...CLAW_DOLL_TYPES[10], x: 920, y: fullWinEng.getLayout().pitFloorY - 42, rowOffset: 0.95 };
  fullWinEng.dolls = [prizeDoll];
  fullWinEng.claw.x = 920;
  fullWinEng.triggerDrop();
  for (let i = 0; i < 450; i++) {
    fullWinEng.update(0.02, performance.now(), null, null, true);
    if (fullWinEng.clawState === ClawState.AIMING && fullWinEng.fallingDolls.length === 0) break;
  }
  assert(
    fullWinEng.caughtCount === 1 && scored === prizeDoll.points && fullWinEng.lives === 5,
    'Mid-carry roll >= 0.30 delivers doll cleanly to chute, awards points, and preserves lives'
  );

  // 7. Losing all 5 hearts triggers GAMEOVER
  let isGameOver = false;
  const goEng = new ClawEngine(1280, 720, null, mockSfx, () => 0.99);
  goEng.onGameOver = () => { isGameOver = true; };
  goEng.start();
  goEng.lives = 1;
  goEng.dolls = [];
  goEng.triggerDrop();
  for (let i = 0; i < 180; i++) {
    goEng.update(0.02, performance.now(), null, null, true);
  }
  assert(goEng.state === 'GAMEOVER' && isGameOver === true, 'Reaching 0 lives triggers GAMEOVER callback');

  // 8. Headless render test
  const renderEng = new ClawEngine(1280, 720, null, mockSfx, () => 0.5);
  renderEng.start();
  let renderErr = null;
  try {
    renderEng.render(makeMockCtx());
  } catch (err) {
    renderErr = err;
  }
  assert(renderErr === null, 'Headless render draws cabinet, claw, and all doll varieties without errors');

  console.log(`\nClaw Tests: ${passed}/${total} passed.`);
  if (passed !== total) process.exit(1);
}

runTests();
