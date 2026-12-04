/**
 * High-Detail Layered Vector Plush Illustrations, Flying Disruptors,
 * and Stage Theme Cabinet Backdrops & Borders for Claw Machine Mode.
 *
 * Uses universal Canvas 2D path primitives (arc, ellipse, roundRect, moveTo, lineTo)
 * so every sprite bakes identically in both browser Canvas2D and headless test mocks.
 */

// ---------------------------------------------------------------------------
// Shared Plush Craft Helpers
// ---------------------------------------------------------------------------

function drawPlushLimbs(ctx, rx, ry, color, outline, options = {}) {
  const {
    footColor = color,
    armColor = color,
    footY = ry * 0.74,
    armY = ry * 0.14,
    armX = rx * 0.78,
    skipArms = false,
    skipFeet = false
  } = options;

  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.2;

  if (!skipFeet) {
    ctx.fillStyle = footColor;
    [-1, 1].forEach((s) => {
      ctx.beginPath();
      ctx.ellipse(s * rx * 0.42, footY, rx * 0.24, ry * 0.16, s * 0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Tiny toe pad highlight
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.beginPath();
      ctx.ellipse(s * rx * 0.42, footY - 1, rx * 0.11, ry * 0.06, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = footColor;
    });
  }

  if (!skipArms) {
    ctx.fillStyle = armColor;
    [-1, 1].forEach((s) => {
      ctx.beginPath();
      ctx.ellipse(s * armX, armY, rx * 0.19, ry * 0.24, s * -0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
  }
}

function drawForeheadGloss(ctx, rx, ry, yRatio = -0.52) {
  ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.beginPath();
  ctx.ellipse(-rx * 0.24, ry * yRatio, rx * 0.34, ry * 0.13, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.beginPath();
  ctx.arc(rx * 0.20, ry * (yRatio + 0.05), Math.max(2, rx * 0.09), 0, Math.PI * 2);
  ctx.fill();
}

function drawBottomShading(ctx, rx, ry) {
  ctx.fillStyle = 'rgba(15, 23, 42, 0.10)';
  ctx.beginPath();
  ctx.ellipse(0, ry * 0.52, rx * 0.78, ry * 0.24, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawKawaiiEyes(ctx, ey, spread, r, irisColor = '#0f172a', outline = null) {
  [-1, 1].forEach((s) => {
    const ex = s * spread;
    if (outline) {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(ex, ey, r * 1.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = irisColor;
    ctx.beginPath();
    ctx.arc(ex, ey, r, 0, Math.PI * 2);
    ctx.fill();

    // Twin anime sparkles!
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - r * 0.32, ey - r * 0.34, Math.max(1.5, r * 0.40), 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ex + r * 0.28, ey + r * 0.26, Math.max(1, r * 0.20), 0, Math.PI * 2);
    ctx.fill();
  });
}

function drawRosyCheeks(ctx, rx, ry, cheekColor, yRatio = 0.01, spreadRatio = 0.50) {
  ctx.save();
  ctx.fillStyle = cheekColor || '#fb7185';
  ctx.globalAlpha = 0.74;
  [-1, 1].forEach((s) => {
    ctx.beginPath();
    ctx.ellipse(s * rx * spreadRatio, ry * yRatio, rx * 0.16, ry * 0.095, 0, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

function drawCuteCatMouth(ctx, rx, ry, outline, noseColor = '#1e293b', yOff = 0) {
  ctx.fillStyle = noseColor;
  ctx.beginPath();
  ctx.ellipse(0, yOff - ry * 0.05, Math.max(2.6, rx * 0.10), Math.max(2, ry * 0.065), 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.1;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(-rx * 0.09, yOff, rx * 0.09, 0.1 * Math.PI, 0.9 * Math.PI);
  ctx.arc(rx * 0.09, yOff, rx * 0.09, 0.1 * Math.PI, 0.9 * Math.PI);
  ctx.stroke();
}

function drawHappyOpenSmile(ctx, rx, ry, yOff, outline) {
  ctx.fillStyle = '#7f1d1d';
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, yOff, rx * 0.26, 0, Math.PI);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fb7185';
  ctx.beginPath();
  ctx.ellipse(0, yOff + rx * 0.15, rx * 0.14, rx * 0.07, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawButtonEye(ctx, ex, ey, r, btnColor, threadColor, outline) {
  ctx.fillStyle = btnColor;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.arc(ex, ey, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Inner button rim
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(ex, ey, r * 0.72, 0, Math.PI * 2);
  ctx.stroke();

  // Cross X stitching
  ctx.strokeStyle = threadColor;
  ctx.lineWidth = 2.3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(ex - r * 0.42, ey - r * 0.42);
  ctx.lineTo(ex + r * 0.42, ey + r * 0.42);
  ctx.moveTo(ex + r * 0.42, ey - r * 0.42);
  ctx.lineTo(ex - r * 0.42, ey + r * 0.42);
  ctx.stroke();
}

function drawFugglerMouth(ctx, rx, ry, yPos, outline, teethCount = 6) {
  const mw = rx * 0.56;
  const mh = ry * 0.21;
  ctx.fillStyle = '#450a0a';
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.roundRect(-mw, yPos, mw * 2, mh * 1.48, 8);
  ctx.fill();
  ctx.stroke();

  // Pinkish weird gums & chunky square crooked human teeth
  ctx.fillStyle = '#be123c';
  ctx.beginPath();
  ctx.roundRect(-mw + 2, yPos + 2, mw * 2 - 4, 4, 2);
  ctx.fill();

  const tw = (mw * 1.8) / teethCount;
  for (let t = 0; t < teethCount; t++) {
    ctx.fillStyle = t % 3 === 1 ? '#fef9c3' : '#ffffff';
    ctx.strokeStyle = '#78716c';
    ctx.lineWidth = 1;
    const tx = -mw * 0.90 + t * tw;
    const th = mh * (0.68 + ((t * 7) % 3) * 0.16);
    ctx.beginPath();
    ctx.roundRect(tx + 1, yPos + 3, tw - 2, th, 2);
    ctx.fill();
    ctx.stroke();
  }
}

function drawFugglerBodyShell(ctx, rx, ry, doll, outline) {
  drawPlushLimbs(ctx, rx, ry, doll.bodyColor, outline);

  // Fuzzy head hair tufts
  ctx.fillStyle = doll.bodyColor;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 2.2;
  [-1, 0, 1].forEach((s) => {
    ctx.beginPath();
    ctx.moveTo(s * rx * 0.26 - 5, -ry * 0.78);
    ctx.lineTo(s * rx * 0.34, -ry * 1.02);
    ctx.lineTo(s * rx * 0.26 + 7, -ry * 0.78);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  });

  ctx.fillStyle = doll.bodyColor;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(-rx * 0.96, -ry * 0.80, rx * 1.92, ry * 1.60, rx * 0.44);
  ctx.fill();
  ctx.stroke();

  drawBottomShading(ctx, rx, ry);
  drawForeheadGloss(ctx, rx, ry);

  // Stitched X belly button patch
  ctx.strokeStyle = outline;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-4, ry * 0.42);
  ctx.lineTo(4, ry * 0.52);
  ctx.moveTo(4, ry * 0.42);
  ctx.lineTo(-4, ry * 0.52);
  ctx.stroke();
}

// ---------------------------------------------------------------------------
// Extended Themed Character Vectors
// ---------------------------------------------------------------------------

export function drawExtendedDollVectors(ctx, doll, rx, ry, outline) {
  const k = doll.kind;

  // =========================================================================
  // 1. FUGGLER MONSTERS (Quirky fuzzy ugly-cute monsters with X buttons & teeth)
  // =========================================================================
  if (
    k === 'FUGGLER_TRICLOPS' ||
    k === 'FUGGLER_BUNNY' ||
    k === 'FUGGLER_CYCLOPS' ||
    k === 'FUGGLER_MUMMY'
  ) {
    if (k === 'FUGGLER_BUNNY') {
      // Lopsided felt rabbit ears with notched stitch!
      [-1, 1].forEach((s) => {
        ctx.fillStyle = doll.bodyColor;
        ctx.strokeStyle = outline;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(
          s * rx * 0.42,
          -ry * 0.86,
          rx * 0.24,
          ry * 0.43,
          s < 0 ? -0.18 : 0.46,
          0,
          Math.PI * 2
        );
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = doll.accentColor;
        ctx.beginPath();
        ctx.ellipse(
          s * rx * 0.42,
          -ry * 0.84,
          rx * 0.11,
          ry * 0.25,
          s < 0 ? -0.18 : 0.46,
          0,
          Math.PI * 2
        );
        ctx.fill();
      });
    } else {
      // Quirky stubby felt horns
      [-1, 1].forEach((s) => {
        ctx.fillStyle = doll.accentColor;
        ctx.strokeStyle = outline;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(s * rx * 0.68, -ry * 0.66, rx * 0.24, ry * 0.18, s * 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
    }

    drawFugglerBodyShell(ctx, rx, ry, doll, outline);

    if (k === 'FUGGLER_MUMMY') {
      // Overlapping diagonal linen mummy wraps
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 3.2;
      [-0.52, -0.22, 0.28, 0.54].forEach((f, idx) => {
        ctx.beginPath();
        ctx.moveTo(-rx * 0.90, ry * f);
        ctx.lineTo(rx * 0.90, ry * (f + (idx % 2 === 0 ? -0.16 : 0.14)));
        ctx.stroke();
      });
      drawButtonEye(ctx, -rx * 0.30, -ry * 0.22, rx * 0.21, '#fde047', '#7c2d12', outline);
      drawButtonEye(ctx, rx * 0.33, -ry * 0.20, rx * 0.17, '#fb7185', '#881337', outline);
    } else if (k === 'FUGGLER_CYCLOPS') {
      // Giant half-lidded bloodshot monster eye!
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, -ry * 0.25, rx * 0.36, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e11d48';
      ctx.beginPath();
      ctx.arc(2, -ry * 0.24, rx * 0.17, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(2, -ry * 0.24, rx * 0.09, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-rx * 0.06, -ry * 0.30, 3.5, 0, Math.PI * 2);
      ctx.fill();
      // Heavy droopy eyelid
      ctx.fillStyle = doll.bodyColor;
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -ry * 0.25, rx * 0.36, Math.PI * 1.04, -Math.PI * 0.04);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (k === 'FUGGLER_TRICLOPS') {
      drawButtonEye(ctx, -rx * 0.45, -ry * 0.20, rx * 0.16, '#fde047', '#7c2d12', outline);
      drawKawaiiEyes(ctx, -ry * 0.34, 0.001, rx * 0.16, '#be123c', outline);
      drawButtonEye(ctx, rx * 0.45, -ry * 0.18, rx * 0.15, '#38bdf8', '#0c4a6e', outline);
    } else {
      drawButtonEye(ctx, -rx * 0.31, -ry * 0.24, rx * 0.20, '#fef08a', '#7c2d12', outline);
      drawKawaiiEyes(ctx, -ry * 0.22, rx * 0.33, rx * 0.15, '#0f172a', outline);
    }

    drawRosyCheeks(ctx, rx, ry, doll.cheekColor, 0.02, 0.56);
    drawFugglerMouth(ctx, rx, ry, ry * 0.02, outline, 6);
    return true;
  }

  // =========================================================================
  // 2. GHOST / SPOOKY MANSION (Soft spooky-cute Halloween plushies!)
  // =========================================================================
  if (k && k.startsWith('GHOST_')) {
    if (k === 'GHOST_BAT') {
      // Multi-scalloped vampire wings + pointy ears!
      [-1, 1].forEach((s) => {
        ctx.fillStyle = '#4c1d95';
        ctx.strokeStyle = outline;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(s * rx * 0.60, -ry * 0.12);
        ctx.lineTo(s * rx * 1.26, -ry * 0.58);
        ctx.lineTo(s * rx * 1.15, ry * 0.10);
        ctx.lineTo(s * rx * 0.98, ry * 0.28);
        ctx.lineTo(s * rx * 0.72, ry * 0.18);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = doll.bodyColor;
        ctx.beginPath();
        ctx.moveTo(s * rx * 0.26, -ry * 0.65);
        ctx.lineTo(s * rx * 0.62, -ry * 1.10);
        ctx.lineTo(s * rx * 0.74, -ry * 0.52);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#f472b6';
        ctx.beginPath();
        ctx.moveTo(s * rx * 0.38, -ry * 0.66);
        ctx.lineTo(s * rx * 0.58, -ry * 0.94);
        ctx.lineTo(s * rx * 0.64, -ry * 0.58);
        ctx.closePath();
        ctx.fill();
      });
    }

    if (k !== 'GHOST_SHEET') {
      drawPlushLimbs(ctx, rx, ry, doll.bodyColor, outline);
    } else {
      // Floating ghost hands
      ctx.fillStyle = doll.bodyColor;
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2.2;
      [-1, 1].forEach((s) => {
        ctx.beginPath();
        ctx.ellipse(s * rx * 0.88, -ry * 0.05, rx * 0.24, ry * 0.16, s * -0.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
    }

    // Main Silhouette
    ctx.fillStyle = doll.bodyColor;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 3;
    ctx.beginPath();
    if (k === 'GHOST_SHEET') {
      ctx.arc(0, -ry * 0.14, rx * 0.92, Math.PI, 0);
      ctx.lineTo(rx * 0.92, ry * 0.68);
      ctx.lineTo(rx * 0.62, ry * 0.56);
      ctx.lineTo(rx * 0.32, ry * 0.76);
      ctx.lineTo(0, ry * 0.58);
      ctx.lineTo(-rx * 0.32, ry * 0.76);
      ctx.lineTo(-rx * 0.62, ry * 0.56);
      ctx.lineTo(-rx * 0.92, ry * 0.68);
      ctx.closePath();
    } else {
      ctx.ellipse(0, 0, rx, ry * 0.84, 0, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.stroke();

    drawBottomShading(ctx, rx, ry);
    drawForeheadGloss(ctx, rx, ry);

    if (k === 'GHOST_PUMPKIN') {
      // Pumpkin grooves + velvet witch hat with gold buckle + glowing lantern face!
      ctx.strokeStyle = '#c2410c';
      ctx.lineWidth = 2.2;
      [-0.42, 0.42].forEach((f) => {
        ctx.beginPath();
        ctx.ellipse(rx * f, 0, rx * 0.22, ry * 0.78, 0, 0, Math.PI * 2);
        ctx.stroke();
      });
      // Witch hat brim & cone
      ctx.fillStyle = '#6b21a8';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(0, -ry * 0.70, rx * 0.98, ry * 0.19, -0.06, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-rx * 0.54, -ry * 0.72);
      ctx.lineTo(rx * 0.08, -ry * 1.32);
      ctx.lineTo(rx * 0.54, -ry * 0.72);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Gold hat band & buckle
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.roundRect(-rx * 0.42, -ry * 0.84, rx * 0.84, 7, 2);
      ctx.fill();
      // Glowing triangular jack-o-lantern eyes
      ctx.fillStyle = '#fef08a';
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 1.6;
      [-1, 1].forEach((s) => {
        ctx.beginPath();
        ctx.moveTo(s * rx * 0.30, -ry * 0.34);
        ctx.lineTo(s * rx * 0.12, -ry * 0.10);
        ctx.lineTo(s * rx * 0.48, -ry * 0.10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      });
      drawFugglerMouth(ctx, rx * 0.85, ry * 0.85, ry * 0.08, '#78350f', 4);
    } else if (k === 'GHOST_JIANGSHI') {
      // Pale zombie skin face mask inside dark Qing robe + round hat + talisman scroll!
      ctx.fillStyle = '#dcfce7';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, -ry * 0.16, rx * 0.74, ry * 0.50, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Qing Mandarin cap + red pom-pom
      ctx.fillStyle = '#1e3a8a';
      ctx.beginPath();
      ctx.arc(0, -ry * 0.58, rx * 0.74, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(0, -ry * 0.96, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Yellow forehead charm scroll (`符`)
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-rx * 0.19, -ry * 0.62, rx * 0.38, ry * 0.40, 3);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#dc2626';
      ctx.beginPath();
      ctx.moveTo(0, -ry * 0.56);
      ctx.lineTo(-4, -ry * 0.42);
      ctx.lineTo(4, -ry * 0.34);
      ctx.lineTo(0, -ry * 0.26);
      ctx.stroke();

      drawKawaiiEyes(ctx, -ry * 0.08, rx * 0.36, Math.max(3.6, rx * 0.13));
      drawRosyCheeks(ctx, rx, ry, '#fb7185', 0.08, 0.48);
      drawCuteCatMouth(ctx, rx, ry, outline, '#991b1b', ry * 0.08);
    } else if (k === 'GHOST_SKULL') {
      // Spectral teal ghost flame hair + skull sockets + crossed bones belly!
      [-0.3, 0, 0.3].forEach((fx, idx) => {
        ctx.fillStyle = idx === 1 ? '#5eead4' : '#2dd4bf';
        ctx.beginPath();
        ctx.arc(rx * fx, -ry * (0.86 + (idx === 1 ? 0.14 : 0)), rx * 0.20, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.fillStyle = '#0f172a';
      [-1, 1].forEach((s) => {
        ctx.beginPath();
        ctx.arc(s * rx * 0.34, -ry * 0.18, rx * 0.21, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#5eead4';
        ctx.beginPath();
        ctx.arc(s * rx * 0.34, -ry * 0.18, rx * 0.08, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0f172a';
      });
      // Cute heart-upside skull nose + stitched grin
      ctx.beginPath();
      ctx.moveTo(0, -ry * 0.04);
      ctx.lineTo(-4, ry * 0.08);
      ctx.lineTo(4, ry * 0.08);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-rx * 0.38, ry * 0.26);
      ctx.lineTo(rx * 0.38, ry * 0.26);
      [-0.25, 0, 0.25].forEach((sx) => {
        ctx.moveTo(rx * sx, ry * 0.18);
        ctx.lineTo(rx * sx, ry * 0.34);
      });
      ctx.stroke();
    } else if (k === 'GHOST_BAT') {
      ctx.fillStyle = '#a855f7';
      ctx.beginPath();
      ctx.ellipse(0, ry * 0.26, rx * 0.52, ry * 0.38, 0, 0, Math.PI * 2);
      ctx.fill();
      drawKawaiiEyes(ctx, -ry * 0.18, rx * 0.32, Math.max(4, rx * 0.14), '#dc2626', outline);
      drawRosyCheeks(ctx, rx, ry, '#f472b6', 0.02);
      drawCuteCatMouth(ctx, rx, ry, outline, '#4c1d95', ry * 0.05);
      // Twin cute little vampire fangs!
      ctx.fillStyle = '#ffffff';
      [-1, 1].forEach((s) => {
        ctx.beginPath();
        ctx.moveTo(s * rx * 0.18, ry * 0.06);
        ctx.lineTo(s * rx * 0.24, ry * 0.22);
        ctx.lineTo(s * rx * 0.08, ry * 0.08);
        ctx.closePath();
        ctx.fill();
      });
    } else {
      // GHOST_SHEET
      drawKawaiiEyes(ctx, -ry * 0.22, rx * 0.31, Math.max(4.2, rx * 0.15));
      drawRosyCheeks(ctx, rx, ry, '#f472b6', -0.02);
      // Cheeky wide laugh + pink tongue!
      ctx.fillStyle = '#7f1d1d';
      ctx.beginPath();
      ctx.arc(0, -ry * 0.04, rx * 0.24, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.ellipse(0, ry * 0.09, rx * 0.14, ry * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    return true;
  }

  // =========================================================================
  // 3. ONEPIECE-INSPIRED PIRATE PLUSHES (Signature traits crafted nicely!)
  // =========================================================================
  if (k && k.startsWith('OP_')) {
    if (k === 'OP_DEVILFRUIT') {
      // Curly green vine stem & side leaf + vibrant swirled purple fruit plush!
      ctx.strokeStyle = '#15803d';
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -ry * 0.78);
      ctx.lineTo(2, -ry * 1.06);
      ctx.lineTo(14, -ry * 1.08);
      ctx.lineTo(16, -ry * 0.96);
      ctx.stroke();

      ctx.fillStyle = '#4ade80';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(-rx * 0.28, -ry * 0.90, rx * 0.24, ry * 0.12, -0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      drawPlushLimbs(ctx, rx, ry, '#7e22ce', outline);

      ctx.fillStyle = doll.bodyColor;
      ctx.strokeStyle = outline;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry * 0.85, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      drawForeheadGloss(ctx, rx, ry);
      // Signature devil-fruit spiral curls!
      ctx.strokeStyle = '#f3e8ff';
      ctx.lineWidth = 2.6;
      [
        [-0.44, -0.26, 0.16],
        [0.44, -0.22, 0.16],
        [-0.36, 0.34, 0.15],
        [0.38, 0.32, 0.15]
      ].forEach(([sx, sy, sr]) => {
        ctx.beginPath();
        ctx.arc(rx * sx, ry * sy, rx * sr, 0, Math.PI * 1.65);
        ctx.stroke();
      });
      drawKawaiiEyes(ctx, -ry * 0.08, rx * 0.26, Math.max(4, rx * 0.13));
      drawRosyCheeks(ctx, rx, ry, '#f472b6', 0.08);
      drawCuteCatMouth(ctx, rx, ry, outline, '#3b0764', ry * 0.12);
      return true;
    }

    if (k === 'OP_REINDEER') {
      // Cute brown antlers + ears sticking out of fuzzy X-hat
      [-1, 1].forEach((s) => {
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 4.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(s * rx * 0.56, -ry * 0.62);
        ctx.lineTo(s * rx * 0.96, -ry * 1.04);
        ctx.moveTo(s * rx * 0.78, -ry * 0.82);
        ctx.lineTo(s * rx * 0.72, -ry * 1.12);
        ctx.stroke();
      });
    } else if (k === 'OP_SWORDSMAN') {
      // Iconic gold sword hilt sticking behind back!
      [-1, 1].forEach((s) => {
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(s * rx * 0.96, -ry * 0.78);
        ctx.lineTo(-s * rx * 0.52, ry * 0.56);
        ctx.stroke();
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(s * rx * 0.88, -ry * 0.70, 5, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    const skinColor = k === 'OP_REINDEER' ? '#d97706' : '#fef3c7';
    const footColor = k === 'OP_STRAWHAT' ? '#2563eb' : k === 'OP_REINDEER' ? '#78350f' : '#1e293b';
    drawPlushLimbs(ctx, rx, ry, skinColor, outline, { footColor, armColor: skinColor });

    // Plush torso + head silhouette
    ctx.fillStyle = skinColor;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry * 0.84, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    drawBottomShading(ctx, rx, ry);

    if (k === 'OP_STRAWHAT') {
      // Iconic red vest jacket panels + yellow chest buttons + scar under eye + woven Straw Hat!
      ctx.fillStyle = '#ef4444';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2;
      [-1, 1].forEach((s) => {
        ctx.beginPath();
        ctx.roundRect(s < 0 ? -rx * 0.80 : rx * 0.24, ry * 0.20, rx * 0.56, ry * 0.46, 7);
        ctx.fill();
        ctx.stroke();
      });
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(-rx * 0.34, ry * 0.36, 3, 0, Math.PI * 2);
      ctx.arc(rx * 0.34, ry * 0.36, 3, 0, Math.PI * 2);
      ctx.fill();

      // Messy black hair tufts peeking below straw hat
      ctx.fillStyle = '#0f172a';
      [-0.48, -0.18, 0.18, 0.48].forEach((hx, idx) => {
        ctx.beginPath();
        ctx.arc(rx * hx, -ry * (0.43 + (idx % 2) * 0.04), rx * 0.20, 0, Math.PI * 2);
        ctx.fill();
      });

      // Golden woven Straw Hat + red ribbon + subtle weave lines!
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#a16207';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(0, -ry * 0.54, rx * 1.18, ry * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -ry * 0.56, rx * 0.64, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.roundRect(-rx * 0.62, -ry * 0.69, rx * 1.24, 8, 3);
      ctx.fill();

      drawKawaiiEyes(ctx, -ry * 0.16, rx * 0.30, Math.max(4, rx * 0.14), '#0f172a', outline);
      drawRosyCheeks(ctx, rx, ry, '#fb7185', -0.02);
      // Iconic stitch scar under left eye + wide confident grin!
      ctx.strokeStyle = '#991b1b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-rx * 0.46, -ry * 0.03);
      ctx.lineTo(-rx * 0.24, 0);
      ctx.moveTo(-rx * 0.39, -ry * 0.07);
      ctx.lineTo(-rx * 0.37, ry * 0.04);
      ctx.moveTo(-rx * 0.31, -ry * 0.06);
      ctx.lineTo(-rx * 0.29, ry * 0.05);
      ctx.stroke();
      drawHappyOpenSmile(ctx, rx * 0.72, ry, -ry * 0.02, outline);
    } else if (k === 'OP_REINDEER') {
      // Cream muzzle patch + bright blue nose + big plush pink X-hat!
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.ellipse(0, ry * 0.24, rx * 0.60, ry * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f472b6';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.roundRect(-rx * 0.78, -ry * 0.94, rx * 1.56, ry * 0.48, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ec4899';
      ctx.beginPath();
      ctx.ellipse(0, -ry * 0.48, rx * 0.94, ry * 0.16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // White 'X' emblem on hat
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(-8, -ry * 0.80);
      ctx.lineTo(8, -ry * 0.62);
      ctx.moveTo(8, -ry * 0.80);
      ctx.lineTo(-8, -ry * 0.62);
      ctx.stroke();

      drawKawaiiEyes(ctx, -ry * 0.14, rx * 0.32, Math.max(4.2, rx * 0.15));
      drawRosyCheeks(ctx, rx, ry, '#fb7185', 0.02);
      drawCuteCatMouth(ctx, rx, ry, outline, '#38bdf8', ry * 0.04); // Blue nose!
    } else if (k === 'OP_SWORDSMAN') {
      // Green tunic + crimson sash + dark bandana + mint spiky hair!
      ctx.fillStyle = '#15803d';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-rx * 0.66, ry * 0.12, rx * 1.32, ry * 0.56, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.roundRect(-rx * 0.64, ry * 0.34, rx * 1.28, 9, 4);
      ctx.fill();

      // Mint spiky hair + bandana
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.arc(0, -ry * 0.44, rx * 0.86, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.roundRect(-rx * 0.84, -ry * 0.56, rx * 1.68, 11, 4);
      ctx.fill();
      drawKawaiiEyes(ctx, -ry * 0.12, rx * 0.30, Math.max(3.8, rx * 0.13));
      // Determined confident grin & tiny eye scar line
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-rx * 0.32, -ry * 0.30);
      ctx.lineTo(-rx * 0.28, -ry * 0.02);
      ctx.stroke();
      ctx.strokeStyle = outline;
      ctx.beginPath();
      ctx.moveTo(-rx * 0.18, ry * 0.04);
      ctx.lineTo(rx * 0.18, ry * 0.02);
      ctx.stroke();
    } else {
      // OP_CHEF: Crisp suit jacket, golden side-swept hair + curly spiral eyebrow!
      ctx.fillStyle = '#1e293b';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-rx * 0.68, ry * 0.12, rx * 1.36, ry * 0.56, 8);
      ctx.fill();
      ctx.stroke();
      // White shirt V & yellow tie
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(-rx * 0.28, ry * 0.12);
      ctx.lineTo(rx * 0.28, ry * 0.12);
      ctx.lineTo(0, ry * 0.50);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(-5, ry * 0.16);
      ctx.lineTo(5, ry * 0.16);
      ctx.lineTo(0, ry * 0.44);
      ctx.closePath();
      ctx.fill();

      // Blond hair & dramatic swept bang covering left eye
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(0, -ry * 0.42, rx * 0.88, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(-rx * 0.32, -ry * 0.26, rx * 0.46, ry * 0.34, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Visible right eye + iconic curly spiral eyebrow!
      drawKawaiiEyes(ctx, -ry * 0.10, rx * 0.34, Math.max(3.8, rx * 0.13));
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(rx * 0.34, -ry * 0.30, 5.5, 0, Math.PI * 1.75);
      ctx.stroke();
      drawRosyCheeks(ctx, rx, ry, '#fb7185', 0.02);
      drawCuteCatMouth(ctx, rx, ry, outline, '#b45309', ry * 0.05);
    }
    return true;
  }

  // =========================================================================
  // 4. SPONGE-INSPIRED UNDERSEA PLUSHES (Rich clothes, expressions & charm!)
  // =========================================================================
  if (k && k.startsWith('SB_')) {
    if (k === 'SB_SPONGE') {
      drawPlushLimbs(ctx, rx, ry, '#fde047', outline, { footColor: '#1e293b', armY: ry * 0.20 });

      // Rounded bright yellow sponge body + scalloped foam bumps
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(-rx * 0.90, -ry * 0.84, rx * 1.80, ry * 1.58, 12);
      ctx.fill();
      ctx.stroke();

      // Signature sponge pores
      ctx.fillStyle = '#eab308';
      [
        [-0.62, -0.58, 4.8],
        [0.64, -0.52, 5.2],
        [-0.64, 0.06, 3.8],
        [0.66, 0.02, 4.0]
      ].forEach(([px, py, pr]) => {
        ctx.beginPath();
        ctx.arc(rx * px, ry * py, pr, 0, Math.PI * 2);
        ctx.fill();
      });

      // White collared shirt + brown shorts!
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-rx * 0.88, ry * 0.20, rx * 1.76, ry * 0.22, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#78350f';
      ctx.beginPath();
      ctx.roundRect(-rx * 0.88, ry * 0.36, rx * 1.76, ry * 0.36, 6);
      ctx.fill();
      ctx.stroke();

      // Red necktie!
      ctx.fillStyle = '#ef4444';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, ry * 0.20);
      ctx.lineTo(-6, ry * 0.44);
      ctx.lineTo(0, ry * 0.56);
      ctx.lineTo(6, ry * 0.44);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Giant glossy blue eyes + eyelashes!
      drawKawaiiEyes(ctx, -ry * 0.26, rx * 0.28, Math.max(4.5, rx * 0.16), '#0284c7', outline);
      drawRosyCheeks(ctx, rx, ry, '#fb7185', -0.06, 0.48);

      // Cute round yellow sponge nose + wide smile + crisp white buck teeth!
      drawHappyOpenSmile(ctx, rx * 0.9, ry, -ry * 0.02, outline);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(-7, -ry * 0.02, 5.8, 7.5, 1.5);
      ctx.roundRect(1.2, -ry * 0.02, 5.8, 7.5, 1.5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.ellipse(0, -ry * 0.10, rx * 0.12, ry * 0.08, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (k === 'SB_STARFISH') {
      // Rounded chubby 5-point starfish arms + legs + lime floral shorts!
      ctx.fillStyle = doll.bodyColor;
      ctx.strokeStyle = outline;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, -ry * 0.98);
      ctx.lineTo(rx * 0.32, -ry * 0.38);
      ctx.lineTo(rx * 1.00, -ry * 0.22);
      ctx.lineTo(rx * 0.54, ry * 0.24);
      ctx.lineTo(rx * 0.68, ry * 0.80);
      ctx.lineTo(0, ry * 0.54);
      ctx.lineTo(-rx * 0.68, ry * 0.80);
      ctx.lineTo(-rx * 0.54, ry * 0.24);
      ctx.lineTo(-rx * 1.00, -ry * 0.22);
      ctx.lineTo(-rx * 0.32, -ry * 0.38);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      drawForeheadGloss(ctx, rx * 0.7, ry, -0.58);

      // Lime-green floral beach shorts!
      ctx.fillStyle = '#a3e635';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(-rx * 0.56, ry * 0.18, rx * 1.12, ry * 0.44, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#a855f7';
      [[-0.28, 0.38], [0.26, 0.42]].forEach(([fx, fy]) => {
        ctx.beginPath();
        ctx.arc(rx * fx, ry * fy, 4.5, 0, Math.PI * 2);
        ctx.fill();
      });

      drawKawaiiEyes(ctx, -ry * 0.34, rx * 0.22, Math.max(3.8, rx * 0.13), '#0f172a', outline);
      // Goofy arched eyebrows
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.6;
      [-1, 1].forEach((s) => {
        ctx.beginPath();
        ctx.moveTo(s * rx * 0.12, -ry * 0.54);
        ctx.lineTo(s * rx * 0.36, -ry * 0.50);
        ctx.stroke();
      });
      drawRosyCheeks(ctx, rx, ry, '#f43f5e', -0.14, 0.42);
      drawHappyOpenSmile(ctx, rx * 0.75, ry, -ry * 0.12, outline);
    } else if (k === 'SB_SQUID') {
      // Tentacles at bottom + brown shirt + bulbous teal head + big nose!
      ctx.fillStyle = '#5eead4';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2.2;
      [-0.55, -0.18, 0.18, 0.55].forEach((tx) => {
        ctx.beginPath();
        ctx.ellipse(rx * tx, ry * 0.74, rx * 0.18, ry * 0.22, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
      ctx.fillStyle = '#a16207';
      ctx.beginPath();
      ctx.roundRect(-rx * 0.58, ry * 0.16, rx * 1.16, ry * 0.48, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = doll.bodyColor;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, -ry * 0.26, rx * 0.94, ry * 0.60, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      drawForeheadGloss(ctx, rx, ry, -0.58);

      // Sleepy half-lidded eyes + long droopy seafoam nose!
      drawKawaiiEyes(ctx, -ry * 0.28, rx * 0.28, Math.max(4, rx * 0.15), '#991b1b', outline);
      ctx.fillStyle = doll.bodyColor;
      [-1, 1].forEach((s) => {
        ctx.beginPath();
        ctx.arc(s * rx * 0.28, -ry * 0.28, rx * 0.19, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      });
      ctx.fillStyle = '#2dd4bf';
      ctx.beginPath();
      ctx.ellipse(0, -ry * 0.02, rx * 0.20, ry * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = outline;
      ctx.beginPath();
      ctx.moveTo(-rx * 0.24, ry * 0.04);
      ctx.lineTo(rx * 0.24, ry * 0.04);
      ctx.stroke();
    } else if (k === 'SB_CRAB') {
      // Big raised crab claws + tall eye stalks + blue shirt!
      [-1, 1].forEach((s) => {
        ctx.fillStyle = '#ef4444';
        ctx.strokeStyle = outline;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(s * rx * 0.88, -ry * 0.28, rx * 0.32, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(s * rx * 0.26, -ry * 0.42);
        ctx.lineTo(s * rx * 0.30, -ry * 0.86);
        ctx.stroke();
      });
      ctx.fillStyle = doll.bodyColor;
      ctx.strokeStyle = outline;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, ry * 0.10, rx * 0.88, ry * 0.68, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#7dd3fc';
      ctx.beginPath();
      ctx.roundRect(-rx * 0.72, ry * 0.20, rx * 1.44, ry * 0.44, 8);
      ctx.fill();
      ctx.stroke();
      drawKawaiiEyes(ctx, -ry * 0.82, rx * 0.30, Math.max(4.5, rx * 0.16), '#0f172a', outline);
      drawHappyOpenSmile(ctx, rx * 0.8, ry, -ry * 0.06, outline);
    } else {
      // SB_SNAIL: Pink spiral shell + sky-blue squishy slime + tall eye antennae!
      [-1, 1].forEach((s) => {
        ctx.strokeStyle = '#60a5fa';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(rx * (0.28 + s * 0.18), ry * 0.05);
        ctx.lineTo(rx * (0.36 + s * 0.22), -ry * 0.62);
        ctx.stroke();
      });
      ctx.fillStyle = '#f472b6';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(-rx * 0.18, ry * 0.02, rx * 0.70, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#9d174d';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(-rx * 0.18, ry * 0.02, rx * 0.36, 0, Math.PI * 1.75);
      ctx.stroke();

      ctx.fillStyle = '#60a5fa';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(rx * 0.18, ry * 0.44, rx * 0.82, ry * 0.30, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      drawKawaiiEyes(ctx, -ry * 0.62, rx * 0.22, Math.max(4.5, rx * 0.16), '#dc2626', outline);
      drawCuteCatMouth(ctx, rx, ry, outline, '#1e3a8a', ry * 0.40);
    }
    return true;
  }

  // =========================================================================
  // 5. POKEMON-INSPIRED ARENA PLUSHES (Rich signature details & limbs!)
  // =========================================================================
  if (k && k.startsWith('PK_')) {
    if (k === 'PK_ELECTRIC') {
      // Lightning bolt tail peeking behind right side!
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(rx * 0.62, ry * 0.38);
      ctx.lineTo(rx * 1.15, ry * 0.10);
      ctx.lineTo(rx * 0.92, ry * 0.02);
      ctx.lineTo(rx * 1.32, -ry * 0.40);
      ctx.lineTo(rx * 0.84, -ry * 0.18);
      ctx.lineTo(rx * 0.96, -ry * 0.04);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Iconic black-tipped yellow ears!
      [-1, 1].forEach((s) => {
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = outline;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(s * rx * 0.48, -ry * 0.88, rx * 0.20, ry * 0.44, s * 0.32, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(s * rx * 0.60, -ry * 1.15, rx * 0.14, 0, Math.PI * 2);
        ctx.fill();
      });
    } else if (k === 'PK_PUFF') {
      [-1, 1].forEach((s) => {
        ctx.fillStyle = '#fbcfe8';
        ctx.strokeStyle = outline;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(s * rx * 0.26, -ry * 0.66);
        ctx.lineTo(s * rx * 0.82, -ry * 1.04);
        ctx.lineTo(s * rx * 0.78, -ry * 0.32);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      });
    } else if (k === 'PK_TURTLE') {
      // Turtle shell rim peeking behind shoulders + curled blue wave tail
      ctx.fillStyle = '#92400e';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(0, ry * 0.12, rx * 1.06, ry * 0.64, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (k === 'PK_FLAME') {
      // Burning tail flame!
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(rx * 0.56, ry * 0.46);
      ctx.lineTo(rx * 1.02, ry * 0.20);
      ctx.stroke();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(rx * 1.06, ry * 0.06, rx * 0.26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(rx * 1.06, ry * 0.10, rx * 0.14, 0, Math.PI * 2);
      ctx.fill();
    } else if (k === 'PK_SLEEPY') {
      [-1, 1].forEach((s) => {
        ctx.fillStyle = doll.bodyColor;
        ctx.strokeStyle = outline;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(s * rx * 0.38, -ry * 0.66);
        ctx.lineTo(s * rx * 0.70, -ry * 1.00);
        ctx.lineTo(s * rx * 0.78, -ry * 0.48);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      });
    }

    drawPlushLimbs(ctx, rx, ry, doll.bodyColor, outline);

    ctx.fillStyle = doll.bodyColor;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    drawBottomShading(ctx, rx, ry);
    drawForeheadGloss(ctx, rx, ry);

    if (k === 'PK_ELECTRIC') {
      drawKawaiiEyes(ctx, -ry * 0.18, rx * 0.31, Math.max(4.4, rx * 0.15));
      drawRosyCheeks(ctx, rx, ry, '#ef4444', 0.04, 0.54);
      drawCuteCatMouth(ctx, rx, ry, outline, '#0f172a', ry * 0.04);
    } else if (k === 'PK_PUFF') {
      // Signature front curly swirl tuffet + huge sparkling teal eyes + pink `:3` smile!
      ctx.fillStyle = '#fbcfe8';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, -ry * 0.62, rx * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#9d174d';
      ctx.beginPath();
      ctx.arc(0, -ry * 0.62, rx * 0.14, 0, Math.PI * 1.6);
      ctx.stroke();

      drawKawaiiEyes(ctx, -ry * 0.12, rx * 0.34, Math.max(5.2, rx * 0.19), '#14b8a6', outline);
      drawRosyCheeks(ctx, rx, ry, '#f472b6', 0.08);
      drawCuteCatMouth(ctx, rx, ry, outline, '#be185d', ry * 0.08);
    } else if (k === 'PK_TURTLE') {
      // Cream plastron belly grid + cool sharp anime sunglasses!
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.ellipse(0, ry * 0.28, rx * 0.56, ry * 0.38, 0, 0, Math.PI * 2);
      ctx.fill();
      // Pointed black shades with white glint
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 2;
      [-1, 1].forEach((s) => {
        ctx.beginPath();
        ctx.moveTo(0, -ry * 0.18);
        ctx.lineTo(s * rx * 0.74, -ry * 0.42);
        ctx.lineTo(s * rx * 0.46, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      });
      drawRosyCheeks(ctx, rx, ry, '#fb7185', 0.04);
      drawHappyOpenSmile(ctx, rx * 0.7, ry, ry * 0.04, outline);
    } else if (k === 'PK_FLAME') {
      ctx.fillStyle = doll.accentColor;
      ctx.beginPath();
      ctx.ellipse(0, ry * 0.26, rx * 0.56, ry * 0.40, 0, 0, Math.PI * 2);
      ctx.fill();
      drawKawaiiEyes(ctx, -ry * 0.20, rx * 0.32, Math.max(4.4, rx * 0.15), '#0284c7', outline);
      drawRosyCheeks(ctx, rx, ry, '#ef4444', -0.02);
      drawHappyOpenSmile(ctx, rx * 0.72, ry, 0, outline);
    } else {
      // PK_SLEEPY
      ctx.fillStyle = doll.accentColor;
      ctx.beginPath();
      ctx.ellipse(0, ry * 0.12, rx * 0.68, ry * 0.58, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.8;
      ctx.lineCap = 'round';
      [-1, 1].forEach((s) => {
        ctx.beginPath();
        ctx.moveTo(s * rx * 0.16, -ry * 0.20);
        ctx.lineTo(s * rx * 0.48, -ry * 0.20);
        ctx.stroke();
      });
      drawRosyCheeks(ctx, rx, ry, '#f472b6', -0.04);
      drawCuteCatMouth(ctx, rx, ry, outline, '#0f172a', ry * 0.02);
    }
    return true;
  }

  // =========================================================================
  // 6. SWEET DESSERT & SPACE CYBER THEME DOLLS
  // =========================================================================
  if (k && (k.startsWith('SWEET_') || k.startsWith('SPACE_'))) {
    if (k === 'SWEET_PUDDING') {
      // Floppy puppy ears
      [-1, 1].forEach((s) => {
        ctx.fillStyle = '#fde047';
        ctx.strokeStyle = outline;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(s * rx * 0.86, -ry * 0.08, rx * 0.26, ry * 0.38, s * 0.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
    } else if (k === 'SWEET_MACARON') {
      [-1, 1].forEach((s) => {
        ctx.fillStyle = doll.bodyColor;
        ctx.strokeStyle = outline;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(s * rx * 0.64, -ry * 0.62, rx * 0.28, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
    } else if (k === 'SWEET_HOOD') {
      [-1, 1].forEach((s) => {
        ctx.fillStyle = '#f43f5e';
        ctx.strokeStyle = outline;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(s * rx * 0.46, -ry * 0.86, rx * 0.24, ry * 0.40, s * 0.28, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
    } else if (k === 'SWEET_CREAM') {
      [-1, 1].forEach((s) => {
        ctx.fillStyle = doll.bodyColor;
        ctx.strokeStyle = outline;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(s * rx * 0.22, -ry * 0.68);
        ctx.lineTo(s * rx * 0.84, -ry * 1.08);
        ctx.lineTo(s * rx * 0.80, -ry * 0.32);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      });
    } else if (k === 'SPACE_ALIEN3') {
      [-1, 1].forEach((s) => {
        ctx.fillStyle = '#22c55e';
        ctx.strokeStyle = outline;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(s * rx * 0.68, -ry * 0.42);
        ctx.lineTo(s * rx * 1.06, -ry * 0.72);
        ctx.lineTo(s * rx * 0.84, -ry * 0.14);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      });
    }

    drawPlushLimbs(ctx, rx, ry, doll.bodyColor, outline);

    ctx.fillStyle = doll.bodyColor;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 3;
    ctx.beginPath();
    if (k === 'SPACE_ROBOT') {
      ctx.roundRect(-rx * 0.88, -ry * 0.76, rx * 1.76, ry * 1.50, 14);
    } else {
      ctx.ellipse(0, 0, rx, ry * 0.85, 0, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.stroke();

    drawBottomShading(ctx, rx, ry);
    drawForeheadGloss(ctx, rx, ry);

    if (k === 'SWEET_PUDDING') {
      // Chocolate brown beret + caramel drizzle!
      ctx.fillStyle = '#78350f';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(0, -ry * 0.72, rx * 0.68, ry * 0.26, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.roundRect(-4, -ry * 1.02, 8, 9, 3);
      ctx.fill();
      drawKawaiiEyes(ctx, -ry * 0.16, rx * 0.32, Math.max(4, rx * 0.14));
      drawRosyCheeks(ctx, rx, ry, doll.cheekColor, 0.02);
      drawCuteCatMouth(ctx, rx, ry, outline, '#78350f', ry * 0.04);
    } else if (k === 'SWEET_HOOD') {
      // Cream rabbit face inside strawberry-red hood + yellow bow
      ctx.fillStyle = '#fff1f2';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, -ry * 0.08, rx * 0.68, ry * 0.50, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(0, ry * 0.38, 6, 0, Math.PI * 2);
      ctx.fill();
      drawKawaiiEyes(ctx, -ry * 0.14, rx * 0.28, Math.max(4, rx * 0.14));
      drawRosyCheeks(ctx, rx, ry, '#fb7185', 0.02, 0.42);
      drawCuteCatMouth(ctx, rx, ry, outline, '#fb7185', ry * 0.04);
    } else if (k === 'SWEET_MACARON') {
      // Whipped cream belt & rainbow sprinkles!
      ctx.fillStyle = '#fffbeb';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-rx * 0.96, ry * 0.06, rx * 1.92, 12, 6);
      ctx.fill();
      ctx.stroke();
      drawKawaiiEyes(ctx, -ry * 0.24, rx * 0.30, Math.max(4, rx * 0.14));
      drawRosyCheeks(ctx, rx, ry, doll.cheekColor, -0.06);
      drawCuteCatMouth(ctx, rx, ry, outline, '#be185d', -ry * 0.04);
    } else if (k === 'SWEET_CREAM') {
      // Chocolate crown cap + cherry stem on top!
      ctx.fillStyle = '#78350f';
      ctx.beginPath();
      ctx.arc(0, -ry * 0.48, rx * 0.80, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -ry * 0.90, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      drawKawaiiEyes(ctx, -ry * 0.12, rx * 0.30, Math.max(4, rx * 0.14));
      drawRosyCheeks(ctx, rx, ry, doll.cheekColor, 0.04);
      drawCuteCatMouth(ctx, rx, ry, outline, '#78350f', ry * 0.06);
    } else if (k === 'SPACE_ALIEN3') {
      // Glowing bobble antenna + blue spacesuit collar + 3 distinct spaced eyes!
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, -ry * 0.82);
      ctx.lineTo(0, -ry * 1.12);
      ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(0, -ry * 1.15, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3b82f6';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-rx * 0.66, ry * 0.18, rx * 1.32, ry * 0.46, 8);
      ctx.fill();
      ctx.stroke();
      // Draw exact 3 eyes (left, center, right) with crisp white sclera + highlights
      const eyeR = Math.max(3.5, rx * 0.12);
      [-0.44, 0, 0.44].forEach((exFrac) => {
        const ex = rx * exFrac;
        const ey = exFrac === 0 ? -ry * 0.32 : -ry * 0.20;
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = outline;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(ex, ey, eyeR * 1.28, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(ex, ey, eyeR * 0.85, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex - 1.5, ey - 1.5, 1.8, 0, Math.PI * 2);
        ctx.fill();
      });
      drawRosyCheeks(ctx, rx, ry, '#22d3ee', 0.02);
      drawHappyOpenSmile(ctx, rx * 0.68, ry, -ry * 0.01, outline);
    } else if (k === 'SPACE_ASTRO') {
      // Translucent blue glass helmet dome + astronaut control panel!
      ctx.fillStyle = '#f97316';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-rx * 0.56, ry * 0.22, rx * 1.12, ry * 0.42, 7);
      ctx.fill();
      ctx.stroke();
      drawKawaiiEyes(ctx, -ry * 0.14, rx * 0.28, Math.max(4, rx * 0.14));
      drawRosyCheeks(ctx, rx, ry, '#fb7185', 0);
      drawCuteCatMouth(ctx, rx, ry, outline, '#0f172a', ry * 0.02);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.arc(0, -ry * 0.08, rx * 0.88, 0, Math.PI * 2);
      ctx.stroke();
    } else if (k === 'SPACE_ROBOT') {
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, -ry * 0.76);
      ctx.lineTo(0, -ry * 1.06);
      ctx.stroke();
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.arc(0, -ry * 1.10, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.roundRect(-rx * 0.64, -ry * 0.42, rx * 1.28, ry * 0.42, 8);
      ctx.fill();
      ctx.fillStyle = '#22d3ee';
      [-0.30, 0.30].forEach((ex) => {
        ctx.beginPath();
        ctx.arc(rx * ex, -ry * 0.21, 5.2, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.roundRect(-rx * 0.42, ry * 0.18, rx * 0.84, ry * 0.26, 4);
      ctx.fill();
    } else {
      // SPACE_SLIME: floating golden sparkles inside galactic indigo body!
      ctx.fillStyle = '#fde047';
      [[-0.45, -0.45], [0.46, -0.38], [0, 0.36]].forEach(([sx, sy]) => {
        ctx.beginPath();
        ctx.arc(rx * sx, ry * sy, 3.5, 0, Math.PI * 2);
        ctx.fill();
      });
      drawKawaiiEyes(ctx, -ry * 0.14, rx * 0.30, Math.max(4.4, rx * 0.15), '#0f172a', '#fde047');
      drawRosyCheeks(ctx, rx, ry, '#e879f9', 0.02);
      drawCuteCatMouth(ctx, rx, ry, outline, '#fde047', ry * 0.04);
    }
    return true;
  }

  // =========================================================================
  // 7. LEVEL 2+ FLYING DISRUPTOR OBJECTS (Vibrant & expressive silhouettes!)
  // =========================================================================
  if (k && k.startsWith('FLY_')) {
    // Wing / aura layer behind body
    if (k !== 'FLY_UFO' && k !== 'FLY_VOLTBALL' && k !== 'FLY_JELLY') {
      ctx.fillStyle = k === 'FLY_BAT_TOOTH' ? '#6b21a8' : 'rgba(255, 255, 255, 0.84)';
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2.2;
      [-1, 1].forEach((s) => {
        ctx.beginPath();
        ctx.ellipse(s * rx * 0.96, -ry * 0.18, rx * 0.48, ry * 0.24, s * -0.38, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
    }

    ctx.fillStyle = doll.bodyColor;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    if (k === 'FLY_UFO') {
      ctx.ellipse(0, ry * 0.14, rx * 1.12, ry * 0.44, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = doll.accentColor;
      ctx.beginPath();
      ctx.arc(0, -ry * 0.02, rx * 0.60, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      [-0.6, 0, 0.6].forEach((lx) => {
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(rx * lx, ry * 0.16, 3.5, 0, Math.PI * 2);
        ctx.fill();
      });
    } else if (k === 'FLY_CUPCAKE') {
      // Striped pastel wrapper cup + whipped frosting swirl + cherry on top!
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.moveTo(-rx * 0.68, ry * 0.08);
      ctx.lineTo(rx * 0.68, ry * 0.08);
      ctx.lineTo(rx * 0.48, ry * 0.78);
      ctx.lineTo(-rx * 0.48, ry * 0.78);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = doll.bodyColor;
      ctx.beginPath();
      ctx.ellipse(0, -ry * 0.08, rx * 0.88, ry * 0.56, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(0, -ry * 0.74, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (k === 'FLY_WISP') {
      // Flickering spectral ghost-flame silhouette!
      ctx.moveTo(0, -ry * 1.06);
      ctx.lineTo(rx * 0.64, -ry * 0.32);
      ctx.lineTo(rx * 0.88, ry * 0.25);
      ctx.lineTo(0, ry * 0.84);
      ctx.lineTo(-rx * 0.88, ry * 0.25);
      ctx.lineTo(-rx * 0.64, -ry * 0.32);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = doll.accentColor;
      ctx.beginPath();
      ctx.ellipse(0, ry * 0.08, rx * 0.48, ry * 0.50, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.ellipse(0, 0, rx * 0.92, ry * 0.86, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    if (k === 'FLY_VOLTBALL') {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, rx * 0.90, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.roundRect(-rx * 0.92, -3, rx * 1.84, 6, 2);
      ctx.fill();
    } else if (k === 'FLY_SEAGULL') {
      // Sailor postman blue cap + orange beak + tiny mail envelope!
      ctx.fillStyle = '#0284c7';
      ctx.beginPath();
      ctx.roundRect(-rx * 0.48, -ry * 0.86, rx * 0.96, ry * 0.28, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(-rx * 0.44, ry * 0.28, rx * 0.88, ry * 0.36, 4);
      ctx.fill();
      ctx.stroke();
    } else if (k === 'FLY_BEE') {
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.roundRect(-rx * 0.72, ry * 0.08, rx * 1.44, 6, 3);
      ctx.roundRect(-rx * 0.56, ry * 0.36, rx * 1.12, 6, 3);
      ctx.fill();
    } else if (k === 'FLY_JELLY') {
      ctx.strokeStyle = '#f472b6';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      [-0.42, 0, 0.42].forEach((tx) => {
        ctx.beginPath();
        ctx.moveTo(rx * tx, ry * 0.54);
        ctx.lineTo(rx * tx + (tx === 0 ? 3 : -3), ry * 1.02);
        ctx.stroke();
      });
    } else if (k === 'FLY_BAT_TOOTH') {
      drawFugglerMouth(ctx, rx * 0.82, ry * 0.80, ry * 0.04, outline, 4);
    }

    drawKawaiiEyes(ctx, -ry * 0.18, rx * 0.30, 3.8);
    drawRosyCheeks(ctx, rx, ry, doll.cheekColor, -0.02);
    if (k !== 'FLY_BAT_TOOTH') {
      drawCuteCatMouth(ctx, rx, ry, outline, '#0f172a', 0);
    }
    return true;
  }

  return false;
}

// ---------------------------------------------------------------------------
// Lush Stage-Specific Cabinet Backdrop Artworks
// ---------------------------------------------------------------------------

export function drawThemeBackdropMotif(ctx, layout, theme, elapsedTime = 0) {
  const cx = (layout.pitLeft + layout.pitRight) * 0.5;
  const cy = (layout.railY + layout.pitFloorY) * 0.50;
  const pitW = layout.pitRight - layout.pitLeft;
  const pal = theme.palette;

  ctx.save();

  if (theme.motif === 'POKEBALL') {
    // Bold illuminated Battle Stadium Pokéball emblem + sideline court rings + thunderbolts!
    const r = Math.min(96, pitW * 0.25);
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(cx, cy - 14, r, Math.PI, 0);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx, cy - 14, r, 0, Math.PI);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(cx - r, cy - 14);
    ctx.lineTo(cx + r, cy - 14);
    ctx.stroke();

    ctx.fillStyle = '#fde047';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy - 14, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(layout.pitLeft + 18, layout.railY + 24, pitW - 36, layout.pitFloorY - layout.railY - 40, 14);
    ctx.stroke();

    // Lightning bolts in upper corners
    ctx.fillStyle = '#facc15';
    [-1, 1].forEach((s) => {
      const bx = cx + s * (pitW * 0.34);
      const by = layout.railY + 68;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx - s * 16, by + 26);
      ctx.lineTo(bx - s * 2, by + 26);
      ctx.lineTo(bx - s * 14, by + 56);
      ctx.lineTo(bx + s * 14, by + 18);
      ctx.lineTo(bx, by + 18);
      ctx.closePath();
      ctx.fill();
    });
  } else if (theme.motif === 'BUBBLES') {
    // Iconic underwater Sponge flowers + floating bubbles + sandy coral hills!
    ctx.globalAlpha = 0.34;
    const drawSkyFlower = (fx, fy, fr, col) => {
      ctx.strokeStyle = col;
      ctx.lineWidth = 4;
      for (let p = 0; p < 5; p++) {
        const ang = (Math.PI * 2 * p) / 5;
        ctx.beginPath();
        ctx.arc(fx + Math.cos(ang) * fr * 0.56, fy + Math.sin(ang) * fr * 0.56, fr * 0.36, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(fx, fy, fr * 0.24, 0, Math.PI * 2);
      ctx.stroke();
    };
    drawSkyFlower(cx - pitW * 0.28, cy - 75, 32, '#fef08a');
    drawSkyFlower(cx + pitW * 0.26, cy - 90, 36, '#7dd3fc');
    drawSkyFlower(cx + pitW * 0.06, cy + 12, 24, '#f9a8d4');

    // Pineapple roof silhouette + coral branches along sand floor
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.ellipse(layout.pitLeft + 52, layout.pitFloorY - 30, 32, 48, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.moveTo(layout.pitLeft + 34, layout.pitFloorY - 72);
    ctx.lineTo(layout.pitLeft + 52, layout.pitFloorY - 102);
    ctx.lineTo(layout.pitLeft + 70, layout.pitFloorY - 72);
    ctx.closePath();
    ctx.fill();

    // Drifting bubbles
    ctx.strokeStyle = '#bae6fd';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 7; i++) {
      const bx = layout.pitLeft + 36 + ((pitW - 72) * i) / 6;
      const by = layout.railY + 62 + ((i * 47 + Math.floor(elapsedTime * 12)) % 130);
      ctx.beginPath();
      ctx.arc(bx, by, 7 + (i % 3) * 4, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (theme.motif === 'WAVES') {
    // Pirate nautical compass rose + layered cyan ocean waves!
    ctx.globalAlpha = 0.28;
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy - 55, 48, 0, Math.PI * 2);
    ctx.stroke();
    for (let k = 0; k < 8; k++) {
      const a = (Math.PI * k) / 4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 18, cy - 55 + Math.sin(a) * 18);
      ctx.lineTo(cx + Math.cos(a) * 62, cy - 55 + Math.sin(a) * 62);
      ctx.stroke();
    }
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 4.5;
    for (let row = 0; row < 3; row++) {
      const wy = cy + 28 + row * 28;
      for (let wx = layout.pitLeft + 24; wx < layout.pitRight - 24; wx += 44) {
        ctx.beginPath();
        ctx.arc(wx, wy, 22, Math.PI * 0.12, Math.PI * 0.88);
        ctx.stroke();
      }
    }
  } else if (theme.motif === 'SPOOKY') {
    // Luminous crescent moon + manor arched glow + corner spiderwebs!
    ctx.globalAlpha = 0.34;
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(cx + pitW * 0.25, cy - 82, 38, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(cx + pitW * 0.25 + 14, cy - 90, 32, 0, Math.PI * 2);
    ctx.fill();

    // Haunted arched window frame
    ctx.strokeStyle = '#5eead4';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy - 25, 58, Math.PI, 0);
    ctx.lineTo(cx + 58, cy + 55);
    ctx.lineTo(cx - 58, cy + 55);
    ctx.closePath();
    ctx.stroke();

    // Cobwebs on top left/right pit corners
    [layout.pitLeft, layout.pitRight].forEach((cornerX, idx) => {
      const dir = idx === 0 ? 1 : -1;
      for (let k = 0; k < 5; k++) {
        ctx.beginPath();
        ctx.moveTo(cornerX, layout.railY + 12);
        ctx.lineTo(cornerX + dir * (90 - k * 14), layout.railY + 24 + k * 18);
        ctx.stroke();
      }
    });
  } else if (theme.motif === 'STITCH') {
    // Quirky quilted zig-zag fabric seams + oversized sew-on buttons!
    ctx.globalAlpha = 0.28;
    ctx.strokeStyle = '#a3e635';
    ctx.lineWidth = 3;
    [
      [cx - pitW * 0.22, cy - 48, 36],
      [cx + pitW * 0.22, cy + 8, 28]
    ].forEach(([bx, by, br]) => {
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.stroke();
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([dx, dy]) => {
        ctx.beginPath();
        ctx.arc(bx + dx * br * 0.34, by + dy * br * 0.34, br * 0.14, 0, Math.PI * 2);
        ctx.stroke();
      });
    });
    // Cross-stitch line across back panel
    ctx.strokeStyle = '#c084fc';
    for (let sx = layout.pitLeft + 30; sx < layout.pitRight - 30; sx += 34) {
      ctx.beginPath();
      ctx.moveTo(sx - 6, cy - 88);
      ctx.lineTo(sx + 6, cy - 76);
      ctx.moveTo(sx + 6, cy - 88);
      ctx.lineTo(sx - 6, cy - 76);
      ctx.stroke();
    }
  } else if (theme.motif === 'STARS') {
    // Glowing cyber horizon grid + Saturn ring planet + star cluster!
    ctx.globalAlpha = 0.30;
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(cx, cy - 34, 38, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#e879f9';
    ctx.beginPath();
    ctx.ellipse(cx, cy - 34, 84, 20, -0.25, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 1.6;
    for (let g = -3; g <= 3; g++) {
      ctx.beginPath();
      ctx.moveTo(cx + g * 35, cy + 40);
      ctx.lineTo(cx + g * 70, layout.pitFloorY - 12);
      ctx.stroke();
    }
  } else {
    // ANIMAL / SWEET: Fluffy sky clouds, twinkling stars & rainbow arc!
    ctx.globalAlpha = 0.28;
    const cols = ['#f43f5e', '#fde047', '#4ade80', '#38bdf8'];
    cols.forEach((c, idx) => {
      ctx.strokeStyle = c;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(cx, cy + 10, 96 - idx * 9, Math.PI, 0);
      ctx.stroke();
    });
    ctx.fillStyle = '#ffffff';
    [cx - pitW * 0.26, cx + pitW * 0.26].forEach((clx) => {
      ctx.beginPath();
      ctx.arc(clx, cy - 68, 22, 0, Math.PI * 2);
      ctx.arc(clx + 20, cy - 68, 17, 0, Math.PI * 2);
      ctx.arc(clx - 18, cy - 66, 16, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  ctx.restore();
}
