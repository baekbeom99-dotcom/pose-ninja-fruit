import { CONFIG } from '../js/config.js';
import {
  GIANT_HAMMER_DURATION,
  HOLE_EXPAND_INTERVAL,
  ICE_SLOW_DURATION,
  INITIAL_HOLE_COUNT,
  MAX_HOLE_COUNT,
  MoleEngine,
  MoleKind,
  RUSH_WAVE_DURATION,
  RUSH_WAVE_INTERVAL,
  SHIELD_BOSS_HP,
  TWIN_SYNC_WINDOW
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
  console.log('--- Testing Whack-A-Mole (Slow 4->9 Expansion, Center Mega Boss Swings, Hat Decoy Bomb) ---');
  assert(CONFIG.MODES.WHACK_A_MOLE === 'WHACK_A_MOLE', 'CONFIG.MODES registers WHACK_A_MOLE mode');
  assert(
    INITIAL_HOLE_COUNT === 4 && MAX_HOLE_COUNT === 9 && HOLE_EXPAND_INTERVAL >= 10,
    `Slow progressive hole expansion interval (${HOLE_EXPAND_INTERVAL} whacks per burrow, 4 -> 9)`
  );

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
    engine.holes.length === 4 && engine.activeHoleCount === 4,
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

  // 3. Golden mole (+35) & Heal mole (+15) -> whackedCount = 4, should STILL stay at 4 holes (no premature expansion!)
  const hole2 = engine.spawnMole(2, MoleKind.GOLDEN);
  hole2.mole.popProgress = 1.0;
  hole2.mole.state = 'HOLD';
  engine.whackHole(2);

  engine.lives = 4;
  const hole3 = engine.spawnMole(3, MoleKind.HEAL);
  hole3.mole.popProgress = 1.0;
  hole3.mole.state = 'HOLD';
  engine.whackHole(3);
  assert(
    engine.whackedCount === 4 && engine.activeHoleCount === 4 && engine.lives === 5,
    'Hole count does NOT expand prematurely at 4 whacks (stays 4 until 12 whacks)'
  );

  // 4. Slow progression expands at HOLE_EXPAND_INTERVAL (12 whacks -> 5 holes)
  while (engine.whackedCount < HOLE_EXPAND_INTERVAL) {
    engine.holes[0].mole = null;
    engine.spawnMole(0, MoleKind.NORMAL);
    engine.holes[0].mole.popProgress = 1.0;
    engine.holes[0].mole.state = 'HOLD';
    engine.whackHole(0);
  }
  assert(
    engine.activeHoleCount === 5 && engine.holes.length === 5 && sfxLog.includes('EXPAND'),
    `Hole count expands from 4 -> 5 smoothly upon reaching ${HOLE_EXPAND_INTERVAL} whacks`
  );

  // 5. Giant Center Shield Boss spawns large in center & counts hammer swings over the boss!
  engine.start();
  engine.spawnTimer = 999;
  const boss = engine.spawnBoss(SHIELD_BOSS_HP);
  boss.popProgress = 1.0;
  boss.state = 'HOLD';
  const regularRx = engine.holes[0].rx;
  assert(
    boss !== null &&
      Math.abs(boss.x - engine.width * 0.5) < 5 &&
      boss.rx >= regularRx * 1.4,
    `Giant Shield Boss spawns large in screen center (boss.rx=${Math.round(boss.rx)} vs hole.rx=${Math.round(regularRx)})`
  );

  // Place mallet over center boss and wave/swing back and forth rapidly -> each swing hits!
  const bossBodyY = boss.y - boss.popProgress * boss.rx * 0.72;
  engine.setPointerPos(boss.x - 20, bossBodyY);
  let swingMoves = 0;
  for (let s = 0; s < SHIELD_BOSS_HP; s++) {
    // Wait out brief bossCooldown (0.055s) cleanly via dt tick & sweep across boss back and forth
    engine.update(0.07, performance.now(), null, true);
    const sweepX = s % 2 === 0 ? boss.x + 35 : boss.x - 35;
    engine.setPointerPos(sweepX, bossBodyY);
    swingMoves++;
  }
  assert(
    boss.swingHits >= SHIELD_BOSS_HP &&
      boss.state === 'STUNNED' &&
      sfxLog.includes('SHIELD_HIT') &&
      sfxLog.includes('SHIELD_BREAK'),
    `Waving mallet over Giant Center Boss counts ${swingMoves} swings directly and shatters shield`
  );

  // Hand pose swinging over center boss also registers swing hits
  engine.start();
  engine.spawnTimer = 999;
  const handBoss = engine.spawnBoss(SHIELD_BOSS_HP);
  handBoss.popProgress = 1.0;
  handBoss.state = 'HOLD';
  const hbY = handBoss.y - handBoss.rx * 0.72;
  for (let i = 0; i < 10; i++) {
    engine.update(0.02, performance.now(), makeSmashPose(handBoss.x - 45, hbY, true), true);
  }
  engine.update(0.07, performance.now(), makeSmashPose(handBoss.x + 45, hbY, true), true);
  engine.update(0.07, performance.now(), makeSmashPose(handBoss.x - 45, hbY, true), true);
  assert(
    handBoss.swingHits >= 2,
    `MediaPipe hand swings left/right over Center Boss register multiple hits (${handBoss.swingHits} hits)`
  );

  // 6. Mole-hat Decoy Bomb explodes on hit and retreats safely when ignored
  engine.start();
  engine.spawnTimer = 999;
  const decoyHole = engine.spawnMole(2, MoleKind.DECOY_BOMB);
  decoyHole.mole.popProgress = 1.0;
  decoyHole.mole.state = 'HOLD';
  engine.whackHole(2);
  assert(
    engine.lives === 4 && engine.combo === 0 && decoyHole.mole === null && sfxLog.includes('BOMB'),
    'Whacking mole-hat Decoy Bomb deducts 1 heart and resets combo'
  );

  // 7. Progressive expansion up to 9 burrows
  while (engine.whackedCount < HOLE_EXPAND_INTERVAL * 5) {
    engine.holes[0].mole = null;
    engine.spawnMole(0, MoleKind.NORMAL);
    engine.holes[0].mole.popProgress = 1.0;
    engine.holes[0].mole.state = 'HOLD';
    engine.whackHole(0);
  }
  assert(
    engine.activeHoleCount === MAX_HOLE_COUNT && engine.holes.length === 9,
    `Progressive expansion slowly scales all the way to ${MAX_HOLE_COUNT} burrows`
  );

  // 8. Missing final mole triggers GAMEOVER
  engine.start();
  engine.spawnTimer = 999;
  engine.lives = 1;
  const missHole = engine.spawnMole(1, MoleKind.NORMAL);
  missHole.mole.popProgress = 0.05;
  missHole.mole.state = 'DOWN';
  engine.update(0.05, performance.now(), null, true);
  assert(engine.lives === 0 && engine.state === 'GAMEOVER' && gameOverCalled === true, 'Missing final mole triggers GAMEOVER');

  // 9. Headless render test: Meadow stage, 9 burrows, Mole-Hat Decoy Bomb, and Giant Center Boss
  engine.start();
  engine.spawnMole(0, MoleKind.NORMAL);
  engine.spawnMole(1, MoleKind.DECOY_BOMB);
  engine.spawnMole(2, MoleKind.GOLDEN);
  engine.spawnMole(3, MoleKind.HELMET);
  engine.holes.forEach((h) => { if (h.mole) h.mole.popProgress = 0.9; });
  let renderErr = null;
  try {
    engine.render(makeMockCtx());
    const rBoss = engine.spawnBoss();
    rBoss.popProgress = 0.9;
    engine.render(makeMockCtx());
  } catch (err) {
    renderErr = err;
  }
  assert(renderErr === null, 'Headless render draws meadow stage, mole-hat decoy bombs, and Giant Center Boss without errors');

  // 10. Gimmick 1: Linked Co-op Twin Moles (both burrows must be struck within TWIN_SYNC_WINDOW!)
  const gEngine = new MoleEngine(1280, 720, null, mockSfx, () => 0.5);
  gEngine.start();
  gEngine.spawnTimer = 999;
  const twinHoles = gEngine.spawnTwinPair(0, 1);
  assert(
    twinHoles &&
      twinHoles.length === 2 &&
      twinHoles[0].mole.kind === MoleKind.TWIN &&
      twinHoles[1].mole.kind === MoleKind.TWIN &&
      twinHoles[0].mole.partnerHoleIdx === twinHoles[1].index,
    'Gimmick 1: spawnTwinPair creates linked Co-op Twin moles across 2 burrows'
  );
  twinHoles[0].mole.popProgress = 1.0;
  twinHoles[0].mole.state = 'HOLD';
  twinHoles[1].mole.popProgress = 1.0;
  twinHoles[1].mole.state = 'HOLD';
  gEngine.whackHole(0);
  assert(
    twinHoles[0].mole.twinHitWindow > 0 && twinHoles[0].mole.state !== 'STUNNED' && gEngine.score === 0,
    `1st Twin strike primes sync window (${TWIN_SYNC_WINDOW}s) while waiting for partner hit`
  );
  gEngine.update(0.15, performance.now(), null, true);
  gEngine.whackHole(1);
  assert(
    twinHoles[0].mole.state === 'STUNNED' &&
      twinHoles[1].mole.state === 'STUNNED' &&
      gEngine.whackedCount === 2 &&
      gEngine.score === 60,
    '2nd Twin strike within sync window defeats both Co-op Twins together (+60 pts)'
  );

  // 11. Gimmick 2: Trickster Ninja Mole teleports to another empty burrow on 1st strike
  gEngine.start();
  gEngine.spawnTimer = 999;
  const trickOrigin = gEngine.spawnMole(0, MoleKind.TRICKSTER);
  trickOrigin.mole.popProgress = 1.0;
  trickOrigin.mole.state = 'HOLD';
  gEngine.whackHole(0);
  const movedHole = gEngine.holes.find((h) => h.index !== 0 && h.mole && h.mole.kind === MoleKind.TRICKSTER);
  assert(
    trickOrigin.mole === null && movedHole && movedHole.mole.teleportsLeft === 0 && gEngine.whackedCount === 0,
    `Gimmick 2: Trickster Ninja teleports in smoke from hole #0 -> hole #${movedHole?.index} on 1st hit`
  );
  gEngine.whackHole(movedHole.index);
  assert(
    movedHole.mole.state === 'STUNNED' && gEngine.whackedCount === 1 && gEngine.score === 40,
    '2nd hit after teleport captures Trickster Ninja mole for +40 bonus pts'
  );

  // 12. Gimmick 3: Ice Slow-Motion & Giant Hammer AoE + Bomb Immunity!
  gEngine.start();
  gEngine.spawnTimer = 999;
  const iceHole = gEngine.spawnMole(0, MoleKind.ICE);
  const normSlowHole = gEngine.spawnMole(1, MoleKind.NORMAL);
  iceHole.mole.popProgress = 1.0;
  iceHole.mole.state = 'HOLD';
  normSlowHole.mole.popProgress = 1.0;
  normSlowHole.mole.state = 'HOLD';
  gEngine.whackHole(0);
  gEngine.update(1.0, performance.now(), null, true);
  assert(
    gEngine.slowTimer > 3.5 && normSlowHole.mole && normSlowHole.mole.timer < 0.65,
    `Gimmick 3a: Ice Mole activates ${ICE_SLOW_DURATION}s slow motion slowing mole retreat (timer=${normSlowHole.mole.timer.toFixed(2)}s)`
  );

  // Giant Hammer Item: AoE splash + safe Bomb deflection!
  gEngine.start();
  gEngine.spawnTimer = 999;
  const ghHole = gEngine.spawnMole(0, MoleKind.GIANT_HAMMER);
  ghHole.mole.popProgress = 1.0;
  ghHole.mole.state = 'HOLD';
  gEngine.whackHole(0);
  assert(
    gEngine.giantHammerTimer === GIANT_HAMMER_DURATION && gEngine.score === 25,
    `Gimmick 3b: Giant Hammer Item activates ${GIANT_HAMMER_DURATION}s power-up (+25 pts)`
  );

  // Put Normal + Decoy Bomb adjacent on row 0; one Giant Hammer strike hits both & deflects Decoy Bomb safely!
  gEngine.holes.forEach((h) => { h.mole = null; });
  const aoeTarget = gEngine.spawnMole(0, MoleKind.NORMAL);
  const aoeAdjacent = gEngine.spawnMole(1, MoleKind.DECOY_BOMB);
  aoeTarget.mole.popProgress = 1.0;
  aoeTarget.mole.state = 'HOLD';
  aoeAdjacent.mole.popProgress = 1.0;
  aoeAdjacent.mole.state = 'HOLD';
  const livesBeforeGiant = gEngine.lives;
  gEngine.whackHole(0);
  assert(
    aoeTarget.mole.state === 'STUNNED' &&
      aoeAdjacent.mole === null &&
      gEngine.lives === livesBeforeGiant &&
      gEngine.score === 25 + 10 + 15,
    'Giant Hammer splashes adjacent burrows AND safely deflects Decoy Bomb (+15 pts, 0 hearts lost!)'
  );

  // 13. Gimmick 4: Bonus Rush Wave (bomb-free high-speed wave + no miss penalty)
  gEngine.start();
  gEngine.spawnTimer = 999;
  gEngine.nextBossAtWhacks = 22; // Boss #1 cleared at 8; next boss at 22
  gEngine.whackedCount = RUSH_WAVE_INTERVAL;
  const preBombHole = gEngine.spawnMole(2, MoleKind.DECOY_BOMB);
  preBombHole.mole.popProgress = 1.0;
  gEngine.update(0.05, performance.now(), null, true); // Triggers Bonus Rush Wave at RUSH_WAVE_INTERVAL!
  const anyBombLeft = gEngine.holes.some((h) => h.mole && (h.mole.kind === MoleKind.BOMB || h.mole.kind === MoleKind.DECOY_BOMB));
  assert(
    gEngine.rushTimer > RUSH_WAVE_DURATION - 0.5 && !anyBombLeft,
    `Gimmick 4: Reaching ${RUSH_WAVE_INTERVAL} whacks launches ${RUSH_WAVE_DURATION}s Bonus Rush Wave and clears bombs`
  );
  // Step multiple spawns during Rush Wave and ensure ONLY NORMAL/GOLDEN appear, and missed moles cost 0 hearts!
  let sawAnyBombInRush = false;
  for (let i = 0; i < 40; i++) {
    gEngine.update(0.08, performance.now(), null, true);
    for (const h of gEngine.holes) {
      if (h.mole && h.mole.kind !== MoleKind.NORMAL && h.mole.kind !== MoleKind.GOLDEN) {
        sawAnyBombInRush = true;
      }
    }
  }
  const rushMissedLives = gEngine.lives;
  assert(
    !sawAnyBombInRush && rushMissedLives === 5,
    'Bonus Rush Wave spawns only Normal & Golden moles with zero bomb or miss penalty'
  );

  // 14. Full Headless Render pass covering ALL new gimmick visual elements (Twin link, Ninja, Ice, Giant Hammer, Rush banner)
  gEngine.slowTimer = 3.0;
  gEngine.giantHammerTimer = 4.0;
  gEngine.rushTimer = 5.0;
  gEngine.hammers.LEFT.active = true;
  gEngine.hammers.RIGHT.active = true;
  gEngine.holes.forEach((h) => { h.mole = null; });
  gEngine.spawnTwinPair(0, 1);
  gEngine.spawnMole(2, MoleKind.TRICKSTER);
  gEngine.spawnMole(3, MoleKind.ICE);
  gEngine.holes.forEach((h) => { if (h.mole) h.mole.popProgress = 1.0; });
  let fullGimmickRenderErr = null;
  try {
    gEngine.render(makeMockCtx());
  } catch (err) {
    fullGimmickRenderErr = err;
  }
  assert(fullGimmickRenderErr === null, 'Headless render draws Twin arcs, Trickster Ninja, Ice Frost, Giant Hammer & Rush banner cleanly');

  console.log(`\nMole Tests: ${passed}/${total} passed.`);
  if (passed !== total) process.exit(1);
}

runTests();
