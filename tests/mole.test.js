import { CONFIG } from '../js/config.js';
import {
  INITIAL_HOLE_COUNT,
  MAX_HOLE_COUNT,
  MoleEngine,
  MoleKind,
  SHIELD_BOSS_HP
} from '../js/game/mole/moleEngine.js';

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
  console.log('--- Testing Whack-A-Mole Mode (4->9 Expanding Holes, Decoy Bomb, Shield Boss Barrage) ---');
  assert(CONFIG.MODES.WHACK_A_MOLE === 'WHACK_A_MOLE', 'CONFIG.MODES registers WHACK_A_MOLE mode');

  const sfxLog = [];
  const mockSfx = {
    playMoleBonk: () => sfxLog.push('BONK'),
    playMoleHelmet: () => sfxLog.push('HELMET'),
    playMoleGolden: () => sfxLog.push('GOLDEN'),
    playMoleShieldHit: () => sfxLog.push('SHIELD_HIT'),
    playMoleShieldBreak: () => sfxLog.push('SHIELD_BREAK'),
    playMoleHoleExpand: () => sfxLog.push('EXPAND'),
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
  assert(
    engine.holes.length === INITIAL_HOLE_COUNT && INITIAL_HOLE_COUNT === 4 && engine.activeHoleCount === 4,
    'Starts cleanly with 4 mole holes (2x2)'
  );

  // 1. Hand smash downward motion strikes popped normal mole
  engine.spawnTimer = 999;
  const hole0 = engine.spawnMole(0, MoleKind.NORMAL);
  hole0.mole.popProgress = 1.0;
  hole0.mole.state = 'HOLD';
  const targetY = hole0.y - hole0.rx * 0.7;

  for (let i = 0; i < 12; i++) {
    engine.update(0.02, performance.now(), makeSmashPose(hole0.x, targetY - 75, true), true);
  }
  engine.update(0.02, performance.now(), makeSmashPose(hole0.x, targetY + 25, true), true);
  assert(
    engine.score === 10 && lastScore === 10 && engine.whackedCount === 1 && sfxLog.includes('BONK'),
    'Downward hand smash motion strikes popped mole for +10 pts and BONK SFX'
  );

  // 2. Helmet mole takes 2 hits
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

  // 3. Golden mole (+35) & Heal mole (+15 & +1 heart) -> reaches whackedCount === 4!
  const hole2 = engine.spawnMole(2, MoleKind.GOLDEN);
  hole2.mole.popProgress = 1.0;
  hole2.mole.state = 'HOLD';
  engine.whackHole(2);
  assert(engine.score === 75 && sfxLog.includes('GOLDEN'), 'Golden mole awards +35 bonus points');

  engine.lives = 4;
  const hole3 = engine.spawnMole(3, MoleKind.HEAL);
  hole3.mole.popProgress = 1.0;
  hole3.mole.state = 'HOLD';
  engine.whackHole(3);
  assert(engine.lives === 5 && engine.score === 90, 'Heal mole restores +1 heart and +15 pts');

  // WhackedCount just hit 4 -> expands holes from 4 to 5!
  assert(
    engine.whackedCount === 4 && engine.activeHoleCount === 5 && engine.holes.length === 5 && sfxLog.includes('EXPAND'),
    'Hole count expands from 4 -> 5 upon reaching 4 whacked moles'
  );

  // 4. Shield Boss requires rapid multi-hits (SHIELD_BOSS_HP = 6) to break barrier!
  engine.lives = 3;
  const bossHole = engine.spawnMole(4, MoleKind.SHIELD_BOSS);
  bossHole.mole.popProgress = 1.0;
  bossHole.mole.state = 'HOLD';
  assert(bossHole.mole.hp === SHIELD_BOSS_HP && SHIELD_BOSS_HP >= 5, `Shield Boss spawns with thick ${SHIELD_BOSS_HP}-hit barrier`);

  for (let hit = 1; hit < SHIELD_BOSS_HP; hit++) {
    engine.whackHole(4);
  }
  assert(
    bossHole.mole && bossHole.mole.hp === 1 && bossHole.mole.state === 'HOLD' && sfxLog.includes('SHIELD_HIT'),
    `Barrier holds until all ${SHIELD_BOSS_HP} rapid hits land while granting chip score per hit`
  );
  const preBreakScore = engine.score;
  engine.whackHole(4);
  assert(
    bossHole.mole.state === 'STUNNED' &&
      engine.score === preBreakScore + 100 &&
      engine.lives === 4 &&
      sfxLog.includes('SHIELD_BREAK'),
    'Final hit shatters Shield Boss barrier for +100 pts, +1 heart restore, and SHIELD_BREAK SFX'
  );

  // 5. Decoy Bomb (mole-costumed bomb) explodes (-1 heart) if whacked, safe if ignored
  engine.holes[3].mole = null;
  const decoyHole = engine.spawnMole(3, MoleKind.DECOY_BOMB);
  decoyHole.mole.popProgress = 1.0;
  decoyHole.mole.state = 'HOLD';
  engine.whackHole(3);
  assert(
    engine.lives === 3 && engine.combo === 0 && decoyHole.mole === null && sfxLog.includes('BOMB'),
    'Whacking a mole-costumed Decoy Bomb deducts 1 heart and resets combo'
  );

  const safeDecoyHole = engine.spawnMole(3, MoleKind.DECOY_BOMB);
  safeDecoyHole.mole.popProgress = 0.05;
  safeDecoyHole.mole.state = 'DOWN';
  engine.update(0.05, performance.now(), null, true);
  assert(engine.lives === 3 && safeDecoyHole.mole === null, 'Ignoring Decoy Bomb lets it retreat safely with zero penalty');

  // 6. Progressive expansion all the way up to MAX_HOLE_COUNT (9)
  for (let w = engine.whackedCount; w < 20; w++) {
    const h = engine.holes.find((x) => !x.mole) || engine.holes[0];
    h.mole = null;
    engine.spawnMole(h.index, MoleKind.NORMAL);
    h.mole.popProgress = 1.0;
    h.mole.state = 'HOLD';
    engine.whackHole(h.index);
  }
  assert(
    engine.activeHoleCount === MAX_HOLE_COUNT && engine.holes.length === 9,
    `Progressive hole expansion reaches maximum ${MAX_HOLE_COUNT} burrows`
  );

  // 7. Rapid motion barrage via hand oscillation chips Shield Boss faster
  engine.start();
  engine.spawnTimer = 999;
  const rapidHole = engine.spawnMole(0, MoleKind.SHIELD_BOSS);
  rapidHole.mole.popProgress = 1.0;
  rapidHole.mole.state = 'HOLD';
  const rMoleY = rapidHole.y - rapidHole.rx * 0.72;
  for (let i = 0; i < 10; i++) {
    engine.update(0.02, performance.now(), makeSmashPose(rapidHole.x, rMoleY - 40, true), true);
  }
  // Rapid down-up-down swings
  engine.update(0.03, performance.now(), makeSmashPose(rapidHole.x, rMoleY + 25, true), true);
  engine.update(0.08, performance.now(), makeSmashPose(rapidHole.x, rMoleY - 30, true), true);
  engine.update(0.08, performance.now(), makeSmashPose(rapidHole.x, rMoleY + 30, true), true);
  assert(
    rapidHole.mole.hp <= SHIELD_BOSS_HP - 2,
    `Rapid up/down hand oscillation lands multiple hits on Shield Boss (hp=${rapidHole.mole.hp}/${SHIELD_BOSS_HP})`
  );

  // 8. Missing final mole triggers GAMEOVER
  engine.lives = 1;
  const missHole = engine.spawnMole(1, MoleKind.NORMAL);
  missHole.mole.popProgress = 0.05;
  missHole.mole.state = 'DOWN';
  engine.update(0.05, performance.now(), null, true);
  assert(engine.lives === 0 && engine.state === 'GAMEOVER' && gameOverCalled === true, 'Missing final mole triggers GAMEOVER');

  // 9. Headless render test with expanded 9 holes, Decoy Bomb, Shield Boss, & hammers
  engine.start();
  engine.whackedCount = 24;
  engine._checkHoleExpansion();
  engine.spawnMole(0, MoleKind.NORMAL);
  engine.spawnMole(1, MoleKind.HELMET);
  engine.spawnMole(2, MoleKind.GOLDEN);
  engine.spawnMole(3, MoleKind.SHIELD_BOSS);
  engine.spawnMole(4, MoleKind.DECOY_BOMB);
  engine.spawnMole(5, MoleKind.BOMB);
  engine.spawnMole(6, MoleKind.HEAL);
  engine.holes.forEach((h) => { if (h.mole) h.mole.popProgress = 0.9; });
  engine.hammers.LEFT.active = true;
  engine.hammers.RIGHT.active = true;
  let renderErr = null;
  try {
    engine.render(makeMockCtx());
  } catch (err) {
    renderErr = err;
  }
  assert(renderErr === null, 'Headless render draws 4->9 holes, Shield Boss, Decoy Bomb, and dual hammers without errors');

  console.log(`\nMole Tests: ${passed}/${total} passed.`);
  if (passed !== total) process.exit(1);
}

runTests();
