import { CONFIG } from '../js/config.js';
import { HOLE_COUNT, MoleEngine, MoleKind } from '../js/game/mole/moleEngine.js';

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
    rect() {},
    clip() {},
    beginPath() {},
    closePath() {},
    arc() {},
    ellipse() {},
    roundRect() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    fill() {},
    stroke() {},
    strokeText() {},
    fillText() {},
    createLinearGradient() {
      return { addColorStop() {} };
    },
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
    globalAlpha: 1
  };
}

function makeSmashPose(handX, handY, isRight = true, w = 1280, h = 720) {
  const lm = new Array(33).fill(null);
  // Mirroring: screenX = (1 - rawX) * w -> rawX = 1 - screenX / w
  const rx = 1.0 - handX / w;
  const ry = handY / h;
  if (isRight) {
    lm[16] = { x: rx, y: ry, visibility: 0.99 };
    lm[20] = { x: rx, y: ry, visibility: 0.99 };
  } else {
    lm[15] = { x: rx, y: ry, visibility: 0.99 };
    lm[19] = { x: rx, y: ry, visibility: 0.99 };
  }
  return [lm];
}

function runTests() {
  console.log('--- Testing Whack-A-Mole Mode (Two-Hand Smash, Helmet/Golden/Heal/Bomb Moles) ---');
  assert(CONFIG.MODES.WHACK_A_MOLE === 'WHACK_A_MOLE', 'CONFIG.MODES registers WHACK_A_MOLE mode');

  const sfxLog = [];
  const mockSfx = {
    playMoleBonk: () => sfxLog.push('BONK'),
    playMoleHelmet: () => sfxLog.push('HELMET'),
    playMoleGolden: () => sfxLog.push('GOLDEN'),
    playClawBomb: () => sfxLog.push('BOMB'),
    playClawFever: () => sfxLog.push('FEVER'),
    playClawSlip: () => sfxLog.push('MISS')
  };

  let lastScore = 0;
  let gameOverCalled = false;
  const engine = new MoleEngine(1280, 720, null, mockSfx);
  engine.onScore = (s) => { lastScore = s; };
  engine.onGameOver = () => { gameOverCalled = true; };

  engine.start();
  assert(engine.holes.length === HOLE_COUNT && HOLE_COUNT === 6, 'Board has 6 mole holes in 2x3 grid');

  // 1. Hand smash downward motion (vy >= 165) hits popped normal mole
  engine.spawnTimer = 999;
  const hole0 = engine.spawnMole(0, MoleKind.NORMAL);
  hole0.mole.popProgress = 1.0;
  hole0.mole.state = 'HOLD';
  const targetY = hole0.y - hole0.rx * 0.7;

  // Position hand just above hole until settled, then drive rapidly downward
  for (let i = 0; i < 12; i++) {
    engine.update(0.02, performance.now(), makeSmashPose(hole0.x, targetY - 75, true), true);
  }
  engine.update(0.02, performance.now(), makeSmashPose(hole0.x, targetY + 25, true), true);
  assert(
    engine.score === 10 && lastScore === 10 && engine.whackedCount === 1 && sfxLog.includes('BONK'),
    'Downward hand smash motion strikes popped mole for +10 pts and BONK SFX'
  );

  // 2. Helmet mole takes 2 hits: 1st breaks helmet (+5), 2nd bonks (+25)
  const hole1 = engine.spawnMole(1, MoleKind.HELMET);
  hole1.mole.popProgress = 1.0;
  hole1.mole.state = 'HOLD';
  engine.whackHole(1);
  assert(
    hole1.mole && hole1.mole.hp === 1 && engine.score === 15 && sfxLog.includes('HELMET'),
    '1st hit on Helmet mole knocks off helmet (+5 pts) while mole remains active with 1 HP'
  );
  engine.whackHole(1);
  assert(
    hole1.mole.state === 'STUNNED' && engine.score === 40,
    '2nd hit stuns Helmet mole and awards +25 pts'
  );

  // 3. Golden mole awards +35 pts; Heal mole restores +1 heart
  const hole2 = engine.spawnMole(2, MoleKind.GOLDEN);
  hole2.mole.popProgress = 1.0;
  hole2.mole.state = 'HOLD';
  engine.whackHole(2);
  assert(engine.score === 75 && sfxLog.includes('GOLDEN'), 'Golden mole awards +35 bonus points');

  engine.lives = 3;
  const hole3 = engine.spawnMole(3, MoleKind.HEAL);
  hole3.mole.popProgress = 1.0;
  hole3.mole.state = 'HOLD';
  engine.whackHole(3);
  assert(engine.lives === 4 && engine.score === 90, 'Heal mole restores +1 heart (3 -> 4)');

  // 4. Bomb mole deducts -1 heart when hit, vanishes harmlessly if ignored
  const hole4 = engine.spawnMole(4, MoleKind.BOMB);
  hole4.mole.popProgress = 1.0;
  hole4.mole.state = 'HOLD';
  engine.whackHole(4);
  assert(engine.lives === 3 && engine.combo === 0 && sfxLog.includes('BOMB'), 'Hitting Bomb mole deducts 1 heart and resets combo');

  const safeBombHole = engine.spawnMole(5, MoleKind.BOMB);
  safeBombHole.mole.popProgress = 0.05;
  safeBombHole.mole.state = 'DOWN';
  engine.update(0.05, performance.now(), null, true);
  assert(engine.lives === 3 && safeBombHole.mole === null, 'Ignoring Bomb mole lets it retreat safely with zero penalty');

  // 5. Missing regular mole deducts 1 heart and triggers GAMEOVER at 0 lives
  engine.lives = 1;
  const missHole = engine.spawnMole(0, MoleKind.NORMAL);
  missHole.mole.popProgress = 0.05;
  missHole.mole.state = 'DOWN';
  engine.update(0.05, performance.now(), null, true);
  assert(engine.lives === 0 && engine.state === 'GAMEOVER' && gameOverCalled === true, 'Missing final mole triggers GAMEOVER');

  // 6. 10-combo triggers 2x fever score
  engine.start();
  engine.spawnTimer = 999;
  engine.combo = 9;
  const feverHole = engine.spawnMole(2, MoleKind.NORMAL);
  feverHole.mole.popProgress = 1.0;
  feverHole.mole.state = 'HOLD';
  engine.whackHole(2);
  assert(engine.feverTimer > 4.0 && sfxLog.includes('FEVER'), '10th consecutive whack activates 2x Fever mode');

  // 7. Headless render test with active moles & hammers
  engine.spawnMole(0, MoleKind.NORMAL);
  engine.spawnMole(1, MoleKind.HELMET);
  engine.spawnMole(3, MoleKind.GOLDEN);
  engine.spawnMole(4, MoleKind.BOMB);
  engine.spawnMole(5, MoleKind.HEAL);
  engine.holes.forEach((h) => { if (h.mole) h.mole.popProgress = 0.9; });
  engine.hammers.LEFT.active = true;
  engine.hammers.RIGHT.active = true;
  let renderErr = null;
  try {
    engine.render(makeMockCtx());
  } catch (err) {
    renderErr = err;
  }
  assert(renderErr === null, 'Headless render draws meadow, burrows, all mole types, and dual hammers without errors');

  console.log(`\nMole Tests: ${passed}/${total} passed.`);
  if (passed !== total) process.exit(1);
}

runTests();
