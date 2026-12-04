import { CONFIG } from '../js/config.js';
import {
  CLAW_DOLL_TYPES,
  CLAW_GRIP_HALF_WIDTH,
  CLAW_SPECIAL_ITEMS,
  CLAW_THEMES,
  ClawEngine,
  ClawState,
  FLYING_CARRY_DISRUPT_PROB,
  FLYING_CENTER_MATCH_DIST,
  FLYING_SNATCH_PROB,
  GRAB_SUCCESS_PROB,
  MID_MOVE_DROP_PROB,
  MIN_DOLL_COVERAGE,
  PLUSH_RESTITUTION,
  SHELF_PET_TARGET_RADIUS,
  checkArmsClap,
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
    scale() {},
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
    lm[15] = { x: 0.14, y: 0.48, visibility: 0.99 };
    lm[16] = { x: 0.86, y: 0.48, visibility: 0.99 };
  } else {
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
  console.log('--- Testing Claw Machine Mode (70% Grab, Pendulum Tilt, Fuggler/Monchhichi/Usahana) ---');
  assert(CONFIG.MODES.CLAW_MACHINE === 'CLAW_MACHINE', 'CONFIG.MODES registers CLAW_MACHINE mode');
  assert(
    GRAB_SUCCESS_PROB === 0.7 && MID_MOVE_DROP_PROB === 0.3 && MIN_DOLL_COVERAGE >= 0.5 && CLAW_GRIP_HALF_WIDTH >= 55,
    `Probability & enlarged claw constants match spec (70% grab, 30% drop, clawHalfW=${CLAW_GRIP_HALF_WIDTH})`
  );

  const uniqueWidths = new Set(CLAW_DOLL_TYPES.map((d) => d.radiusX));
  const hasNewStyles =
    CLAW_DOLL_TYPES.some((d) => d.kind === 'FUGGLER') &&
    CLAW_DOLL_TYPES.some((d) => d.kind === 'MONCHHICHI') &&
    CLAW_DOLL_TYPES.some((d) => d.kind === 'USAHANA');
  assert(
    CLAW_DOLL_TYPES.length >= 14 && uniqueWidths.size >= 8 && hasNewStyles,
    `Diverse cute doll roster includes Fuggler, Monchhichi, Usahana (${CLAW_DOLL_TYPES.length} kinds)`
  );

  const mockSfx = {
    playClawDrop: () => {},
    playClawGrab: () => {},
    playClawSlip: () => {},
    playClawWin: () => {}
  };
  const engine = new ClawEngine(1280, 720, null, mockSfx, () => 0.5);
  engine.start();

  // 1. Compact box width & wide side margins so arm-spread stays inside webcam at left/right edges
  const layout = engine.getLayout();
  const widthRatio = layout.cabWidth / engine.width;
  const leftMargin = layout.cabLeft;
  const rightMargin = engine.width - layout.cabRight;
  assert(
    widthRatio <= 0.58 && leftMargin >= 240 && rightMargin >= 240,
    `Cabinet narrowed (${Math.round(widthRatio * 100)}% width, L=${leftMargin}px, R=${rightMargin}px margins)`
  );

  // 2. Dense doll count filling ~1/3 of bin height via physics settling
  const binHeight = layout.pitFloorY - layout.railY;
  const topDollY = Math.min(...engine.dolls.map((d) => d.y - d.radiusY));
  const fillHeight = layout.pitFloorY - topDollY;
  const fillFraction = fillHeight / binHeight;
  assert(
    engine.dolls.length >= 18 && fillFraction >= 0.28 && fillFraction <= 0.44,
    `Dense physics pile (${engine.dolls.length} dolls) fills ~1/3 of bin (${Math.round(fillFraction * 100)}%)`
  );

  // 2b. Cotton plush inelasticity (zero restitution) & sleep stability (dolls stop jittering!)
  assert(PLUSH_RESTITUTION === 0.0, 'Plush doll physics uses zero restitution (inelastic cotton)');
  const allInitiallyAsleep = engine.dolls.every((d) => d.sleeping === true && d.vx === 0 && d.vy === 0);
  const posSnapshot = engine.dolls.map((d) => `${d.x.toFixed(2)},${d.y.toFixed(2)}`);
  for (let i = 0; i < 30; i++) {
    engine.update(0.02, performance.now(), null, null, true);
  }
  const posAfterIdle = engine.dolls.map((d) => `${d.x.toFixed(2)},${d.y.toFixed(2)}`);
  const zeroMovementIdle = posSnapshot.every((p, idx) => p === posAfterIdle[idx]);
  assert(
    allInitiallyAsleep && zeroMovementIdle,
    'Settled plush doll pile stays completely motionless without perpetual collision jitter'
  );

  // 3. Arm spread detection helper
  const neutralPose = makePose({ armSpread: false })[0];
  const spreadPose = makePose({ armSpread: true })[0];
  assert(checkArmsSpread(neutralPose).spread === false, 'Neutral relaxed arms do not trigger spread drop');
  assert(checkArmsSpread(spreadPose).spread === true, 'Wide open arms trigger spread drop');

  // 4. Head X movement steers claw left & right, and top crane motion tilts claw opposite to velocity
  const initialX = engine.claw.x;
  let tiltWhileMovingLeft = 0;
  for (let i = 0; i < 6; i++) {
    engine.update(0.03, performance.now(), makePose({ headX: 0.85, armSpread: false }), null, true);
    tiltWhileMovingLeft = engine.claw.swingAngle;
  }
  const pocketDuringLeftMove = engine.getClawProngGeometry().pocketCenter;
  assert(
    tiltWhileMovingLeft < 0 && pocketDuringLeftMove.x > engine.claw.x,
    'Moving top crane LEFT swings claw tip to the RIGHT (negative swingAngle inertia)'
  );

  for (let i = 0; i < 15; i++) {
    engine.update(0.03, performance.now(), makePose({ headX: 0.72, armSpread: false }), null, true);
  }
  const leftX = engine.claw.x;
  let tiltWhileMovingRight = 0;
  for (let i = 0; i < 8; i++) {
    engine.update(0.03, performance.now(), makePose({ headX: 0.28, armSpread: false }), null, true);
    tiltWhileMovingRight = engine.claw.swingAngle;
  }
  for (let i = 0; i < 20; i++) {
    engine.update(0.03, performance.now(), makePose({ headX: 0.28, armSpread: false }), null, true);
  }
  const rightX = engine.claw.x;
  assert(
    leftX < initialX && rightX > leftX + 140 && tiltWhileMovingRight > 0,
    'Head X coordinate steers claw left and right smoothly with accurate right/left pendulum tilt'
  );

  // 5. Spreading both arms triggers claw DESCENDING (wide open) -> meets doll -> closes prongs physically
  for (let i = 0; i < 10; i++) {
    engine.update(0.03, performance.now(), makePose({ headX: 0.5, armSpread: true }), null, true);
  }
  assert(
    engine.clawState === ClawState.DESCENDING && engine.claw.openFactor === 1.0,
    'Spreading both arms triggers claw descent with wide-open prongs (openFactor = 1.0)'
  );
  let sawGrabbingClose = false;
  for (let i = 0; i < 120; i++) {
    engine.update(0.02, performance.now(), null, null, true);
    if (engine.clawState === ClawState.GRABBING && engine.claw.openFactor < 0.9) {
      sawGrabbingClose = true;
      break;
    }
  }
  assert(sawGrabbingClose, 'Claw stops upon meeting doll and physically closes prongs (GRABBING)');

  // 6. Coverage threshold + physics impulse rejection check
  const testDoll = { ...CLAW_DOLL_TYPES[8], x: 700, y: 600 }; // radiusX = 41
  const centerCov = computeDollCoverage(700, 600, testDoll);
  const edgeCov = computeDollCoverage(785, 600, testDoll);
  assert(
    centerCov >= MIN_DOLL_COVERAGE && edgeCov > 0 && edgeCov < MIN_DOLL_COVERAGE,
    `Coverage threshold rejects shallow edge touch (${edgeCov.toFixed(2)} < ${MIN_DOLL_COVERAGE} <= ${centerCov.toFixed(2)})`
  );

  const edgeEngine = new ClawEngine(1280, 720, null, mockSfx, () => 0.0);
  edgeEngine.start();
  const edgeLayout = edgeEngine.getLayout();
  const soloEdgeDoll = { ...CLAW_DOLL_TYPES[8], x: edgeLayout.pitLeft + 100, y: edgeLayout.pitFloorY - 40 };
  edgeEngine.dolls = [soloEdgeDoll];
  edgeEngine.claw.x = soloEdgeDoll.x + 84; // edge contact only (< 55%)
  edgeEngine.triggerDrop();
  for (let i = 0; i < 120; i++) {
    edgeEngine.update(0.02, performance.now(), null, null, true);
  }
  assert(
    edgeEngine.claw.heldDoll === null && edgeEngine.lives === 4 && edgeEngine.score === 0,
    'Insufficient doll contact prevents grabbing even with 0.0 rng roll and deducts 1 life'
  );

  // 7. 70% grab probability check: rng = 0.69 succeeds; rng = 0.71 slips via physics
  const grabWinEng = new ClawEngine(1280, 720, null, mockSfx);
  grabWinEng.start();
  grabWinEng.rng = makeSeqRng([0.69, 0.99], 0.99);
  const gwLayout = grabWinEng.getLayout();
  grabWinEng.dolls = [{ ...CLAW_DOLL_TYPES[9], x: gwLayout.pitLeft + 160, y: gwLayout.pitFloorY - 42 }];
  grabWinEng.claw.x = gwLayout.pitLeft + 160;
  grabWinEng.triggerDrop();
  for (let i = 0; i < 120; i++) {
    grabWinEng.update(0.02, performance.now(), null, null, true);
    if (grabWinEng.clawState === ClawState.CARRY_UP) break;
  }
  assert(
    grabWinEng.claw.heldDoll !== null && grabWinEng.clawState === ClawState.CARRY_UP,
    'Grab succeeds with rng < 0.70 (70% grab rate) when centered over doll'
  );

  const grabFailEng = new ClawEngine(1280, 720, null, mockSfx);
  grabFailEng.start();
  grabFailEng.rng = makeSeqRng([0.71], 0.71);
  const gfLayout = grabFailEng.getLayout();
  grabFailEng.dolls = [{ ...CLAW_DOLL_TYPES[9], x: gfLayout.pitLeft + 160, y: gfLayout.pitFloorY - 42 }];
  grabFailEng.claw.x = gfLayout.pitLeft + 160;
  grabFailEng.triggerDrop();
  for (let i = 0; i < 120; i++) {
    grabFailEng.update(0.02, performance.now(), null, null, true);
    if (grabFailEng.clawState === ClawState.CARRY_UP) break;
  }
  assert(
    grabFailEng.claw.heldDoll === null && grabFailEng.lives === 4,
    'Grab fails/slips with rng >= 0.70 (70% grab rate) and deducts 1 life'
  );

  // 8. 30% mid-move drop returns doll to live physics pit; >= 0.30 delivers to chute & places on side shelf
  const midDropEng = new ClawEngine(1280, 720, null, mockSfx);
  midDropEng.start();
  midDropEng.rng = makeSeqRng([0.1, 0.29, 0.3], 0.3);
  const mdLayout = midDropEng.getLayout();
  midDropEng.dolls = [{ ...CLAW_DOLL_TYPES[10], x: mdLayout.pitRight - 65, y: mdLayout.pitFloorY - 42 }];
  midDropEng.claw.x = mdLayout.pitRight - 65;
  midDropEng.triggerDrop();
  for (let i = 0; i < 450; i++) {
    midDropEng.update(0.02, performance.now(), null, null, true);
    if (midDropEng.clawState === ClawState.AIMING) break;
  }
  assert(
    midDropEng.claw.dropTriggeredMidway === true && midDropEng.caughtCount === 0 && midDropEng.lives === 4 && midDropEng.dolls.length === 1,
    'Mid-carry roll < 0.30 (30% chance) drops doll back into live physics pit and deducts 1 life'
  );

  let scored = 0;
  let healLivesCallback = null;
  const fullWinEng = new ClawEngine(1280, 720, null, mockSfx);
  fullWinEng.onScore = (s) => { scored = s; };
  fullWinEng.onLivesChanged = (l) => { healLivesCallback = l; };
  fullWinEng.start();
  fullWinEng.lives = 3; // Verify catching a doll adds +1 heart!
  fullWinEng.rng = makeSeqRng([0.1, 0.31], 0.6);
  const fwLayout = fullWinEng.getLayout();
  const prizeDoll = { ...CLAW_DOLL_TYPES[10], x: fwLayout.pitRight - 65, y: fwLayout.pitFloorY - 42 };
  fullWinEng.dolls = [prizeDoll];
  fullWinEng.claw.x = fwLayout.pitRight - 65;
  fullWinEng.triggerDrop();
  let carryMoveTiltSum = 0;
  let carryMoveSamples = 0;
  for (let i = 0; i < 450; i++) {
    fullWinEng.update(0.02, performance.now(), null, null, true);
    if (fullWinEng.clawState === ClawState.CARRY_MOVE) {
      carryMoveTiltSum += fullWinEng.claw.swingAngle;
      carryMoveSamples++;
    }
    if (fullWinEng.clawState === ClawState.AIMING && fullWinEng.chuteDolls.length === 0) break;
  }
  assert(
    carryMoveSamples > 0 && carryMoveTiltSum / carryMoveSamples < 0,
    'During leftward CARRY_MOVE toward chute, top crane leads so claw leans RIGHT (avg swingAngle < 0)'
  );
  assert(
    fullWinEng.caughtCount === 1 &&
      scored === prizeDoll.points &&
      fullWinEng.lives === 4 &&
      healLivesCallback === 4,
    'Mid-carry roll >= 0.30 delivers doll cleanly down chute, awards points, and restores +1 heart (3 -> 4)'
  );

  // Max lives cap check: catching at maxLives (5) caps cleanly at 5
  fullWinEng.lives = fullWinEng.maxLives;
  fullWinEng._awardCaughtDoll({ ...CLAW_DOLL_TYPES[0], x: 500, y: 500 });
  assert(
    fullWinEng.lives === fullWinEng.maxLives,
    'Heart gain on caught doll is capped at maxLives (5)'
  );

  // 9. Caught dolls display in Left and Right margin shelves outside the box
  const slot0 = fullWinEng.getShelfSlotPosition(0, fwLayout);
  const slot1 = fullWinEng.getShelfSlotPosition(1, fwLayout);
  const slot2 = fullWinEng.getShelfSlotPosition(2, fwLayout);
  assert(
    slot0.side === 'LEFT' &&
      slot0.x < fwLayout.cabLeft &&
      slot1.side === 'RIGHT' &&
      slot1.x > fwLayout.cabRight &&
      slot2.side === 'LEFT' &&
      slot2.x < fwLayout.cabLeft,
    'Caught dolls are arranged alternatingly on Left and Right side margin shelves outside the box'
  );

  // 10. Losing all 5 hearts triggers GAMEOVER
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

  // 11. A-1 ~ A-5 Arcade Mechanics Tests
  // A-1: Clap & Jump shake dislodges dolls and wakes pile
  assert(
    checkArmsClap([
      ...new Array(11).fill(null),
      { x: 0.4, y: 0.5, visibility: 0.99 },
      { x: 0.6, y: 0.5, visibility: 0.99 },
      null,
      null,
      { x: 0.48, y: 0.55, visibility: 0.99 },
      { x: 0.52, y: 0.55, visibility: 0.99 }
    ]) === true,
    'checkArmsClap detects wrists coming together cleanly'
  );

  const gimmickEng = new ClawEngine(1280, 720, null, {
    playClawDrop: () => {},
    playClawGrab: () => {},
    playClawSlip: () => {},
    playClawWin: () => {},
    playClawShake: () => {},
    playClawFever: () => {},
    playClawBomb: () => {}
  });
  gimmickEng.start();
  assert(
    gimmickEng.dolls.some((d) => d.specialType === 'FEVER') &&
      gimmickEng.dolls.some((d) => d.specialType === 'BOMB'),
    'Pit spawns Golden Fever Capsule & Bomb Doll hazard among regular dolls'
  );

  const prevCharges = gimmickEng.shakeCharges;
  assert(gimmickEng.triggerCabinetShake() === true && gimmickEng.shakeCharges === prevCharges - 1, 'A-1 Cabinet shake consumes charge and jolts dolls');

  // A-2: Golden Fever Capsule gives 2 guaranteed 100%-grab / 0%-drop fever tries (even with 0.99 & 0.01 rng!)
  gimmickEng.chuteDolls = []; // clear any prize knocked loose by previous shake test
  gimmickEng.score = 0;
  gimmickEng._awardCaughtDoll({ ...CLAW_SPECIAL_ITEMS.GOLDEN_CAPSULE, x: 500, y: 500 });
  assert(gimmickEng.feverCharges === 2, 'A-2 Golden Capsule grants 2 Fever charges');
  const caughtBeforeFeverDrop = gimmickEng.caughtCount;
  gimmickEng.rng = makeSeqRng([0.99, 0.01], 0.99); // Normally 0.99 fails 70% grab & 0.01 triggers 30% drop!
  const gLayout = gimmickEng.getLayout();
  gimmickEng.dolls = [{ ...CLAW_DOLL_TYPES[0], x: gLayout.pitRight - 60, y: gLayout.pitFloorY - 40 }];
  gimmickEng.claw.x = gLayout.pitRight - 60;
  gimmickEng.clawState = ClawState.AIMING;
  gimmickEng.triggerDrop();
  for (let i = 0; i < 450; i++) {
    gimmickEng.update(0.02, performance.now(), null, null, true);
    if (gimmickEng.clawState === ClawState.AIMING && gimmickEng.chuteDolls.length === 0) break;
  }
  assert(
    gimmickEng.feverCharges === 1 && gimmickEng.caughtCount === caughtBeforeFeverDrop + 1,
    `A-2 Active Fever guarantees 100% grab and 0% mid-carry drop even under worst RNG rolls (fever=${gimmickEng.feverCharges}, caught=${gimmickEng.caughtCount})`
  );

  // A-3: Bomb Doll explosion deducts 1 life and scatters pile
  const livesBeforeBomb = gimmickEng.lives;
  gimmickEng._triggerBombExplosion(gimmickEng.width * 0.5, gLayout.pitFloorY - 40);
  assert(gimmickEng.lives === livesBeforeBomb - 1, 'A-3 Bomb explosion deducts 1 life');

  // A-4: Level 2+ enables tilting floor
  gimmickEng.caughtCount = 4;
  gimmickEng.level = 2;
  gimmickEng.elapsedTime = 1.2;
  gimmickEng.update(0.02, performance.now(), null, null, true);
  assert(Math.abs(gimmickEng.floorTiltAngle) > 0.01, 'A-4 Level 2+ tilts the pit floor dynamically');

  // A-5: Set Bonuses (Trio Unique: Fuggler + Monchhichi + Usahana)
  gimmickEng.lives = 2;
  gimmickEng.caughtDolls = [
    CLAW_DOLL_TYPES.find((d) => d.kind === 'FUGGLER'),
    CLAW_DOLL_TYPES.find((d) => d.kind === 'MONCHHICHI')
  ];
  const scoreBeforeSet = gimmickEng.score;
  gimmickEng._awardCaughtDoll({ ...CLAW_DOLL_TYPES.find((d) => d.kind === 'USAHANA'), x: 500, y: 500 });
  assert(
    gimmickEng.achievedSets.has('TRIO_UNIQUE') &&
      gimmickEng.score >= scoreBeforeSet + 310 + 500 &&
      gimmickEng.lives === gimmickEng.maxLives,
    'A-5 Completing Fuggler + Monchhichi + Usahana trio grants +500 bonus and full heart restore'
  );

  // 12. Animated Collection Pets: Uniform Side Size, Row Jumping, Screen Wrap (R->L), Interactions & Celebrations
  const petEng = new ClawEngine(1280, 720, null, mockSfx);
  petEng.start();
  const smallChick = { ...CLAW_DOLL_TYPES[0] }; // radiusX=22, radiusY=23
  const giantPanda = { ...CLAW_DOLL_TYPES.find((d) => d.kind === 'PANDA') }; // radiusX=44, radiusY=44
  petEng._awardCaughtDoll(smallChick);
  petEng._awardCaughtDoll(giantPanda);

  assert(
    petEng.collectionPets.length === 2,
    'Catching dolls spawns living animated collection pets on side shelves'
  );
  const pSmall = petEng.collectionPets[0];
  const pLarge = petEng.collectionPets[1];
  const visualRadiusSmall = Math.max(smallChick.radiusX, smallChick.radiusY) * pSmall.shelfScale;
  const visualRadiusLarge = Math.max(giantPanda.radiusX, giantPanda.radiusY) * pLarge.shelfScale;
  assert(
    Math.abs(visualRadiusSmall - SHELF_PET_TARGET_RADIUS) < 0.01 &&
      Math.abs(visualRadiusLarge - SHELF_PET_TARGET_RADIUS) < 0.01,
    `Left/Right collection dolls share identical uniform size (${visualRadiusSmall.toFixed(1)}px == ${visualRadiusLarge.toFixed(1)}px)`
  );

  // Screen right-edge -> left-edge wrap around & row jumping
  pSmall.x = petEng.width + 15;
  pSmall.vx = 140;
  pSmall.grounded = true;
  pSmall.row = 0;
  pSmall.jumpCooldown = 0;
  pSmall.interactCooldown = 5;
  pLarge.interactCooldown = 5;
  petEng.update(0.05, performance.now(), null, null, true);
  petEng.update(0.05, performance.now(), null, null, true);
  assert(
    pSmall.x < 80 && pSmall.row !== pSmall.targetRow && !pSmall.grounded,
    `Pet wraps from right screen edge -> left edge (x=${pSmall.x.toFixed(1)}) and jumps to another shelf row (${pSmall.row}->${pSmall.targetRow})`
  );

  // Pet-to-pet interaction when meeting on same shelf row
  const row0Y = petEng.getShelfRowYs()[0];
  pSmall.row = 0;
  pSmall.targetRow = 0;
  pSmall.y = row0Y;
  pSmall.grounded = true;
  pSmall.x = 120;
  pSmall.vx = 40;
  pSmall.interactCooldown = 0;

  pLarge.row = 0;
  pLarge.targetRow = 0;
  pLarge.y = row0Y;
  pLarge.grounded = true;
  pLarge.x = 148;
  pLarge.vx = -40;
  pLarge.interactCooldown = 0;
  petEng.update(0.04, performance.now(), null, null, true);
  assert(
    pSmall.bubbleTimer > 0 && pLarge.bubbleTimer > 0 && pSmall.vx < 0 && pLarge.vx > 0,
    'Pets interact playfully (speech bubbles + hop + bounce apart) when meeting on the same shelf'
  );

  // Celebrations on GRAB and EXIT box center vanish
  petEng.particles = [];
  petEng.celebrateCollection('GRAB', smallChick);
  assert(
    pSmall.celebrateTimer > 0 && pSmall.vy < 0 && petEng.particles.length > 0,
    'Collection pets jump and emit confetti celebration when claw grabs a doll'
  );

  const cLayout = petEng.getLayout();
  const expectedExitCenterY = (cLayout.dividerTopY + (cLayout.cabBottom - 12)) * 0.5;
  petEng.claw.heldDoll = { ...CLAW_DOLL_TYPES[2] };
  petEng._releaseDollToChute();
  assert(
    petEng.chuteDolls.length === 1 && Math.abs(petEng.chuteDolls[0].targetCenterY - expectedExitCenterY) < 1,
    'Dropped doll targets exact vertical center of EXIT box before vanishing'
  );
  let sawVanishingAtCenter = false;
  for (let i = 0; i < 60; i++) {
    petEng.update(0.02, performance.now(), null, null, true);
    if (petEng.chuteDolls[0] && petEng.chuteDolls[0].isVanishing && petEng.chuteDolls[0].scale < 0.9) {
      sawVanishingAtCenter = true;
    }
    if (petEng.chuteDolls.length === 0) break;
  }
  assert(
    sawVanishingAtCenter && petEng.chuteDolls.length === 0 && petEng.collectionPets.length === 3,
    'Doll shrinks & vanishes at EXIT box center, triggering WIN celebration and adding 3rd pet'
  );

  // 13. Headless render test across all 14 doll varieties + special capsule/bomb, pets & bubbles
  const renderEng = new ClawEngine(1280, 720, null, mockSfx, () => 0.5);
  renderEng.start();
  renderEng.dolls = CLAW_DOLL_TYPES.map((spec, idx) => ({ ...spec, x: 520 + (idx % 6) * 60, y: 580 }));
  renderEng._awardCaughtDoll(CLAW_DOLL_TYPES[0]);
  renderEng._awardCaughtDoll(CLAW_DOLL_TYPES.find((d) => d.kind === 'FUGGLER'));
  renderEng._awardCaughtDoll(CLAW_DOLL_TYPES.find((d) => d.kind === 'MONCHHICHI'));
  renderEng._awardCaughtDoll(CLAW_DOLL_TYPES.find((d) => d.kind === 'USAHANA'));
  let renderErr = null;
  try {
    renderEng.render(makeMockCtx());
  } catch (err) {
    renderErr = err;
  }
  assert(renderErr === null, 'Headless render draws all 14 cute doll styles, pets, bubbles & EXIT glow without errors');

  // 14. Stage Character Concepts (Random start theme + Stage progression + Background/Border + All 8 Themes)
  const expectedThemeIds = ['FUGGLER', 'ANIMAL', 'GHOST', 'ONEPIECE', 'SPONGE', 'POKEMON', 'SWEET', 'SPACE'];
  assert(
    expectedThemeIds.every((id) => CLAW_THEMES.some((t) => t.id === id)),
    `All 8 stage themes present (${CLAW_THEMES.map((t) => t.id).join(', ')})`
  );

  const engRandA = new ClawEngine(1280, 720, null, mockSfx, () => 0.0);
  const engRandB = new ClawEngine(1280, 720, null, mockSfx, () => 0.99);
  assert(
    engRandA.currentTheme.id !== engRandB.currentTheme.id &&
      engRandA.currentTheme.palette.borderColor !== engRandB.currentTheme.palette.borderColor,
    `Random initial concept applied on start/reset (${engRandA.currentTheme.id} vs ${engRandB.currentTheme.id})`
  );

  // Stage progression switches theme, pit character roster, and spawns Lv2 flying hazards
  const stageEng = new ClawEngine(1280, 720, null, mockSfx, () => 0.5);
  stageEng.start();
  const stage1Theme = stageEng.currentTheme;
  assert(stageEng.level === 1 && stageEng.flyingHazards.length === 0, 'Stage 1 has no flying disruptors');
  for (let k = 0; k < 4; k++) {
    stageEng._awardCaughtDoll({ ...stage1Theme.dolls[0], x: 500, y: 500 });
  }
  const stage2Theme = stageEng.currentTheme;
  const pitKindsLv2 = new Set(stageEng.dolls.filter((d) => !d.specialType).map((d) => d.kind));
  const theme2Kinds = new Set(stage2Theme.dolls.map((d) => d.kind));
  const pitMatchesTheme2 = [...pitKindsLv2].every((k) => theme2Kinds.has(k));
  assert(
    stageEng.level === 2 &&
      stage2Theme.id !== stage1Theme.id &&
      pitMatchesTheme2 &&
      stageEng.flyingHazards.length >= 1,
    `Leveling to Stage 2 switches theme (${stage1Theme.id} -> ${stage2Theme.id}), repopulates themed dolls, and spawns flying disruptor (${stageEng.flyingHazards[0]?.name})`
  );

  // 15. Level 2+ Flying Disruptor Mechanics (4 behaviors)
  // 15a. Exact center alignment -> captures flying object cleanly into collection!
  const snipeEng = new ClawEngine(1280, 720, null, mockSfx, () => 0.5);
  snipeEng.start();
  snipeEng.level = 2;
  const snLayout = snipeEng.getLayout();
  const snHazard = {
    ...snipeEng.currentTheme.hazard,
    id: 'FLY_TEST_CENTER',
    radius: 26,
    x: snipeEng.claw.x,
    y: snipeEng.claw.y + 58,
    baseY: snipeEng.claw.y + 58,
    vx: 0,
    phase: 0,
    amp: 0,
    freq: 1,
    hitCooldown: 0,
    disruptMode: 'SNATCH'
  };
  snipeEng.flyingHazards = [snHazard];
  snipeEng.triggerDrop();
  for (let i = 0; i < 20; i++) {
    snipeEng.update(0.02, performance.now(), null, null, true);
    if (snipeEng.clawState === ClawState.CARRY_UP) break;
  }
  const capturedFlying = snipeEng.claw.heldDoll && snipeEng.claw.heldDoll.isFlyingCollector === true;
  for (let i = 0; i < 350; i++) {
    snipeEng.update(0.02, performance.now(), null, null, true);
    if (snipeEng.clawState === ClawState.AIMING && snipeEng.chuteDolls.length === 0) break;
  }
  assert(
    capturedFlying && snipeEng.caughtDolls.some((d) => d.id === 'FLY_TEST_CENTER') && snipeEng.collectionPets.some((p) => p.doll.id === 'FLY_TEST_CENTER'),
    'Flying hazard captured at exact claw center joins caughtDolls & animated collectionPets'
  );

  // 15b. Off-center BUMP shifts descending claw position horizontally
  const bumpEng = new ClawEngine(1280, 720, null, mockSfx, () => 0.5);
  bumpEng.start();
  bumpEng.level = 2;
  const startBumpClawX = bumpEng.claw.x;
  bumpEng.flyingHazards = [
    {
      ...bumpEng.currentTheme.hazard,
      id: 'FLY_TEST_BUMP',
      radius: 26,
      x: startBumpClawX - 32,
      y: bumpEng.claw.y + 62,
      baseY: bumpEng.claw.y + 62,
      vx: 140,
      phase: 0,
      amp: 0,
      freq: 1,
      hitCooldown: 0,
      disruptMode: 'BUMP'
    }
  ];
  bumpEng.triggerDrop();
  bumpEng.update(0.02, performance.now(), null, null, true);
  assert(
    Math.abs(bumpEng.claw.x - startBumpClawX) >= 35,
    `Flying hazard off-center collision pushes descending claw horizontally (dx=${Math.round(bumpEng.claw.x - startBumpClawX)}px)`
  );

  // 15c. Off-center SNATCH intercepts claw grab and deducts 1 heart
  const snatchEng = new ClawEngine(1280, 720, null, mockSfx, () => 0.5);
  snatchEng.start();
  snatchEng.level = 2;
  snatchEng.lives = 4;
  snatchEng.triggerDrop();
  snatchEng.flyingHazards = [
    {
      ...snatchEng.currentTheme.hazard,
      id: 'FLY_TEST_SNATCH',
      radius: 26,
      x: snatchEng.claw.x + 34,
      y: snatchEng.claw.y + 56,
      baseY: snatchEng.claw.y + 56,
      vx: -60,
      phase: 0,
      amp: 0,
      freq: 1,
      hitCooldown: 0,
      disruptMode: 'SNATCH'
    }
  ];
  snatchEng.update(0.02, performance.now(), null, null, true);
  assert(
    snatchEng.lives === 3 && snatchEng.clawState === ClawState.CARRY_UP && snatchEng.claw.heldDoll === null,
    'Flying hazard caught off-center instead of doll deducts 1 heart and aborts grab'
  );

  // 15d. Colliding mid-carry very rarely (< 15%) forces claw to drop carried doll back into pit
  const knockEng = new ClawEngine(1280, 720, null, mockSfx, () => 0.05);
  knockEng.start();
  knockEng.level = 2;
  const kLayout = knockEng.getLayout();
  knockEng.dolls = [];
  knockEng.clawState = ClawState.CARRY_MOVE;
  knockEng.claw.moveStartX = kLayout.pitRight - 60;
  knockEng.claw.x = kLayout.pitRight - 80;
  knockEng.claw.y = kLayout.clawHomeY;
  knockEng.claw.heldDoll = { ...knockEng.currentTheme.dolls[0] };
  knockEng.claw.heldOffsetX = 0;
  knockEng.claw.heldOffsetY = 54;
  knockEng.flyingHazards = [
    {
      ...knockEng.currentTheme.hazard,
      id: 'FLY_TEST_KNOCK',
      radius: 26,
      x: knockEng.claw.x + 28,
      y: knockEng.claw.y + 54,
      baseY: knockEng.claw.y + 54,
      vx: -120,
      phase: 0,
      amp: 0,
      freq: 1,
      hitCooldown: 0,
      disruptMode: 'BUMP'
    }
  ];
  knockEng.update(0.02, performance.now(), null, null, true);
  assert(
    knockEng.claw.heldDoll === null && knockEng.dolls.length === 1 && knockEng.clawState === ClawState.RETURNING,
    'Flying hazard hitting mid-carry with rare roll (< 15%) knocks held doll back into pit'
  );

  // 15d2. Normal carry contact (>= 15%) harmlessly passes so capture/carry disruption stays very rare
  const safeCarryEng = new ClawEngine(1280, 720, null, mockSfx, () => 0.5);
  safeCarryEng.start();
  safeCarryEng.level = 2;
  const sLayout = safeCarryEng.getLayout();
  safeCarryEng.dolls = [];
  safeCarryEng.clawState = ClawState.CARRY_MOVE;
  safeCarryEng.claw.moveStartX = sLayout.pitRight - 60;
  safeCarryEng.claw.x = sLayout.pitRight - 80;
  safeCarryEng.claw.y = sLayout.clawHomeY;
  safeCarryEng.claw.heldDoll = { ...safeCarryEng.currentTheme.dolls[0] };
  safeCarryEng.claw.heldOffsetX = 0;
  safeCarryEng.claw.heldOffsetY = 54;
  safeCarryEng.flyingHazards = [
    {
      ...safeCarryEng.currentTheme.hazard,
      id: 'FLY_TEST_SAFE',
      radius: 26,
      x: safeCarryEng.claw.x + 28,
      y: safeCarryEng.claw.y + 54,
      baseY: safeCarryEng.claw.y + 54,
      vx: -120,
      phase: 0,
      amp: 0,
      freq: 1,
      hitCooldown: 0,
      disruptMode: 'BUMP'
    }
  ];
  safeCarryEng.update(0.02, performance.now(), null, null, true);
  assert(
    safeCarryEng.claw.heldDoll !== null && safeCarryEng.flyingHazards[0].hitCooldown >= 2.0,
    `Flying hazard passes harmlessly during carry on normal rolls (CARRY_DISRUPT_PROB=${FLYING_CARRY_DISRUPT_PROB})`
  );

  // 15f. Reduced hazard frequency: Lv2 spawns 1 hazard defaulting to BUMP & pauses 6.5s after crossing
  const freqEng = new ClawEngine(1280, 720, null, mockSfx, () => 0.5);
  freqEng.start();
  freqEng.level = 2;
  freqEng._syncFlyingHazards(true);
  assert(
    freqEng.flyingHazards.length === 1 &&
      freqEng.flyingHazards[0].disruptMode === 'BUMP' &&
      FLYING_SNATCH_PROB <= 0.15,
    'Lv2 spawns only 1 calm hazard defaulting to BUMP descending claw disruption'
  );
  // Step until the hazard finishes its 2 crossing passes and enters rest cooldown
  for (let i = 0; i < 450; i++) {
    freqEng.update(0.04, performance.now(), null, null, true);
    if (freqEng.flyingHazards.length === 0 && freqEng.hazardRespawnTimer > 0) break;
  }
  assert(
    freqEng.flyingHazards.length === 0 && freqEng.hazardRespawnTimer >= 5.5,
    `Flying hazard leaves pit for rest breather after crossing (respawnTimer=${freqEng.hazardRespawnTimer.toFixed(1)}s)`
  );

  // 15g. Capturing & removing flying hazard triggers long level-scaled respawn cooldown (22s -> 19s -> 16s -> 10s)
  const capLv2 = freqEng.getHazardCaptureRespawnDelay(2);
  const capLv3 = freqEng.getHazardCaptureRespawnDelay(3);
  const capLv5 = freqEng.getHazardCaptureRespawnDelay(5);
  const capLv7 = freqEng.getHazardCaptureRespawnDelay(7);
  freqEng.hazardRespawnTimer = 0;
  freqEng.flyingHazards = [
    {
      ...freqEng.currentTheme.hazard,
      id: 'FLY_CAP_DELAY',
      radius: 26,
      x: freqEng.claw.x,
      y: freqEng.claw.y + 58,
      baseY: freqEng.claw.y + 58,
      vx: 0,
      phase: 0,
      amp: 0,
      freq: 1,
      hitCooldown: 0,
      disruptMode: 'BUMP'
    }
  ];
  freqEng.level = 3;
  freqEng.clawState = ClawState.AIMING;
  freqEng.triggerDrop();
  for (let i = 0; i < 15; i++) {
    freqEng.update(0.02, performance.now(), null, null, true);
    if (freqEng.clawState === ClawState.CARRY_UP) break;
  }
  assert(
    capLv2 === 22 && capLv3 === 19 && capLv5 === 13 && capLv7 === 10 && freqEng.hazardRespawnTimer >= 18.5,
    `Capturing flying hazard grants long level-scaled safe delay (Lv2=${capLv2}s > Lv3=${capLv3}s > Lv5=${capLv5}s >= Lv7=${capLv7}s; actual=${freqEng.hazardRespawnTimer.toFixed(1)}s)`
  );

  // 15e. Headless render across all 8 stage themes + their hazards succeeds error-free
  let allThemesRenderErr = null;
  try {
    for (const theme of CLAW_THEMES) {
      stageEng.currentTheme = theme;
      stageEng._cachedGradKey = '';
      stageEng.flyingHazards = [{ ...theme.hazard, x: 640, y: 260, vx: 120, phase: 0, amp: 20, freq: 2 }];
      stageEng.render(makeMockCtx());
    }
  } catch (err) {
    allThemesRenderErr = err;
  }
  assert(allThemesRenderErr === null, 'Headless render succeeds across all 8 themes, borders, backdrops, and flying hazards');

  console.log(`\nClaw Tests: ${passed}/${total} passed.`);
  if (passed !== total) process.exit(1);
}

runTests();
