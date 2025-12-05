//Coffee Cup Daily Clock: I drink three cups of coffee per day.
/*
[Concept]
- Represent a day as coffee routines
- Three fill-drain cycles + one full empty period:
08:30 → quick fill → drain to 14:00
14:00 → quick fill → drain to 18:00
18:00 → quick fill → drain to 01:59 (leave ~30%)
02:00 → quick drain to 0
02:00~08:30 → stay empty
*/

let fillDurSec   = 10;   // Duration sec of each quick "fill" animation
let drain2DurSec = 2;    // Duration sec to flush remaining coffee at 02:00

// Schedule key time points (in 24h as decimals)
const T_0830  = 8 + 30/60;
const T_1400  = 14;
const T_1800  = 18;
const T_0159  = 1 + 59/60;
const T_0200  = 2;

// Cup
let cup = { x:0, y:0, w:220, h:380, r:18 };

// Ice
let iceMaxCount = 10;                 // Max number of ice cubes
let minCoffeeAfterThirdDrain = 0.30; // Coffee level kept at 01:59
let iceCubes = [];

function setup() {
  createCanvas(600, 600);
  rectMode(CORNER);
  angleMode(RADIANS);
  noStroke();

  cup.x = width/2 - cup.w/2;
  cup.y = height/2 - cup.h/2;

  iceCubes = [];
  for (let i = 0; i < iceMaxCount; i++) {
    iceCubes.push(new IceCube(
      random(cup.x + 18, cup.x + cup.w - 54), // x with side margins
      random(0.8, 2.0) * random([1, -1]),    // horizontal drift factor
      random(TWO_PI),                         // bobbing phase
      random(0.8, 1.25)                       // bobbing speed scale
    ));
  }
}

function draw() {
  background(245);

  // Current time
  const h = hour();
  const m = minute();
  const s = second();
  const t = h + m/60 + s/3600;

  // Animation time base
  const mt = millis() * 0.001; // seconds

  // Levels + state flags
  const levels = computeLevels(t);
  const coffeeLevel = levels.coffee;
  const iceLevel    = levels.ice;
  const isFillingNow  = levels.isFilling;
  const isEmptyPeriod = levels.isEmpty;

  // Convenience booleans
  const hasCoffee = coffeeLevel > 0.0001;
  const hasIce    = iceLevel > 0.0001 && hasCoffee;

  // Draw
  drawCup(cup);
  if (hasCoffee) {
    drawCoffee(coffeeLevel);
  } else {
    // No coffee → no surface highlight (handled inside drawCoffee)
  }

  // Pass millis-based time to ice
  if (hasIce) {
    drawIceFloating(iceLevel, coffeeLevel, mt);
  } else {
    // Hide ice when no coffee
    for (let i = 0; i < iceMaxCount; i++) iceCubes[i].visible = false;
  }

  drawTitle();
  drawText();
}

/* =========================
   TIME → LEVELS (0..1)
   Converts current time t (0..24) to:
   - coffee level (0..1)
   - ice level (0..1) → melts faster than coffee
   ========================= */
function computeLevels(t) {
  const fillDurH   = fillDurSec   / 3600;
  const drain2DurH = drain2DurSec / 3600;

  // Range check with 24h wrap support
  const inRange = (time, start, end) => {
    if (start <= end) return time >= start && time < end;
    return (time >= start && time < 24) || (time >= 0 && time < end);
  };

  // Normalized progress 0..1 between [start, end], supports wrap
  const prog = (time, start, end) => {
    const span = (start <= end) ? (end - start) : ((24 - start) + end);
    let num;
    if (start <= end) num = time - start;
    else num = (time >= start) ? (time - start) : (24 - start + time);
    return constrain(num / span, 0, 1);
  };

  let coffee = 0, ice = 0;
  let isFilling = false, isEmpty = false;

  // F1: 08:30 → (08:30 + fillDur) quick fill
  if (inRange(t, T_0830, T_0830 + fillDurH)) {
    const p = prog(t, T_0830, T_0830 + fillDurH);
    coffee = p;
    ice    = p;
    isFilling = true;
    return { coffee, ice, isFilling, isEmpty };
  }

  // D1: (08:30 + fillDur) → 14:00 drain to 0
  if (inRange(t, T_0830 + fillDurH, T_1400)) {
    const p = prog(t, T_0830 + fillDurH, T_1400);
    coffee = 1 - p;
    ice    = max(0, 1 - p * 1.3);
    return { coffee, ice, isFilling, isEmpty };
  }

  // F2: 14:00 → (14:00 + fillDur) quick fill
  if (inRange(t, T_1400, T_1400 + fillDurH)) {
    const p = prog(t, T_1400, T_1400 + fillDurH);
    coffee = p;
    ice    = p;
    isFilling = true;
    return { coffee, ice, isFilling, isEmpty };
  }

  // D2: (14:00 + fillDur) → 18:00 drain to 0
  if (inRange(t, T_1400 + fillDurH, T_1800)) {
    const p = prog(t, T_1400 + fillDurH, T_1800);
    coffee = 1 - p;
    ice    = max(0, 1 - p * 1.3);
    return { coffee, ice, isFilling, isEmpty };
  }

  // F3: 18:00 → (18:00 + fillDur) quick fill
  if (inRange(t, T_1800, T_1800 + fillDurH)) {
    const p = prog(t, T_1800, T_1800 + fillDurH);
    coffee = p;
    ice    = p;
    isFilling = true;
    return { coffee, ice, isFilling, isEmpty };
  }

  // D3: (18:00 + fillDur) → 01:59 drain to ~0.30
  if (inRange(t, T_1800 + fillDurH, T_0159)) {
    const p = prog(t, T_1800 + fillDurH, T_0159);
    coffee = 1 - p * (1 - minCoffeeAfterThirdDrain); // 1 → 0.30
    ice    = max(0, 1 - p * 1.45);                   // melts faster
    return { coffee, ice, isFilling, isEmpty };
  }

  // R2: 02:00 → (02:00 + drain2Dur) quick drain to 0
  if (inRange(t, T_0200, T_0200 + drain2DurH)) {
    const p = prog(t, T_0200, T_0200 + drain2DurH);
    coffee = (1 - p) * minCoffeeAfterThirdDrain; // 0.30 → 0
    ice    = 0;
    return { coffee, ice, isFilling, isEmpty };
  }

  // Empty: (02:00 + drain2Dur) → 08:30
  if (inRange(t, T_0200 + drain2DurH, T_0830)) {
    isEmpty = true;
    return { coffee: 0, ice: 0, isFilling, isEmpty };
  }

  // Fallback
  return { coffee: 0, ice: 0, isFilling, isEmpty };
}

// Render cup
function drawCup(c) {
  // Soft shadow
  fill(0, 0, 0, 22);
  ellipse(width/2, c.y + c.h + 14, c.w * 0.95, 20);

  // Outer glass
  push();
  stroke(0, 35);
  strokeWeight(2);
  fill(255, 255, 255, 30);
  rect(c.x, c.y, c.w, c.h, c.r);

  // Inner highlight
  noFill();
  stroke(255, 120);
  strokeWeight(1);
  rect(c.x + 6, c.y + 6, c.w - 12, c.h - 12, c.r - 8);
  pop();
}

// Render Coffee
function drawCoffee(level) {
  if (level <= 0) return;

  const pad = 10;
  const x = cup.x + pad;
  const w = cup.w - pad * 2;
  const hMax = cup.h - pad * 2;
  const h = hMax * level;
  const y = cup.y + cup.h - pad - h;

  // Coffee body
  fill(90, 55, 35, 225);
  rect(x, y, w, h, 12);

  // Flat specular highlight at the surface
  fill(255, 255, 255, 40);
  rect(x, y, w, 8, 8);
}

/* =========================================================
   RENDER ICE
   - Ice floats at the coffee surface (slightly submerged).
   - Each cube has its own bobbing phase and horizontal drift.
   - A quick separation pass reduces overlaps.
   - Size/opacity shrink as "iceLevel" goes down (melting).
   ========================================================= */
function drawIceFloating(iceLevel, coffeeLevel, mt) {
  // Active ice cubes (decrease as ice melts)
  let active = floor(iceMaxCount * iceLevel + 0.0001);
  active = constrain(active, 0, iceMaxCount);

  // If there is no coffee, show no ice
  if (coffeeLevel <= 0 || active <= 0) {
    for (let i = 0; i < iceMaxCount; i++) iceCubes[i].visible = false;
    return;
  }

  // Coffee surface Y-position → for buoyancy
  const pad = 10;
  const hMax = cup.h - pad * 2;
  const coffeeH = hMax * coffeeLevel;
  let surfaceY = cup.y + cup.h - pad - coffeeH;
  // Clamp to avoid touching top/bottom edges with cubes
  surfaceY = constrain(surfaceY, cup.y + pad + 24, cup.y + cup.h - pad - 24);

  // Update active cubes: size/alpha, float target, drift/jitter
  for (let i = 0; i < iceMaxCount; i++) {
    const ic = iceCubes[i];
    const alive = i < active;

    ic.visible = alive;
    ic.size = 36 * (0.7 + 0.3 * iceLevel);        // shrink with level
    ic.alpha = 150 * (0.4 + 0.6 * iceLevel);      // fade with level

    if (!alive) continue;

    // Vertical buoyancy target: slightly submerged + vertical bobbing (millis-based)
    const bobY = sin(mt * 0.9 * ic.bobSpeed + ic.phase) * 3;
    const targetY = surfaceY - ic.size * 0.35 + bobY;
    ic.y = lerp(ic.y || targetY, targetY, 0.2);

    // Horizontal drift + small oscillation (millis-based)
    const bobX = sin(mt * 0.6 * ic.bobSpeed + ic.phase) * 0.8 * ic.drift;
    ic.x += bobX;

    // Keep inside cup walls
    const leftBound  = cup.x + 14;
    const rightBound = cup.x + cup.w - 14 - ic.size;
    ic.x = constrain(ic.x, leftBound, rightBound);
  }

  // Simple separation pass (reduce overlaps)
  for (let r = 0; r < 2; r++) {
    for (let i = 0; i < iceMaxCount; i++) {
      const a = iceCubes[i];
      if (!a.visible) continue;

      for (let j = i + 1; j < iceMaxCount; j++) {
        const b = iceCubes[j];
        if (!b.visible) continue;

        const ax = a.x + a.size/2, ay = a.y + a.size/2;
        const bx = b.x + b.size/2, by = b.y + b.size/2;
        const dx = ax - bx, dy = ay - by;
        const dist = sqrt(dx*dx + dy*dy);
        const minDist = (a.size + b.size) * 0.55;

        if (dist < minDist && dist > 0.0001) {
          const push = (minDist - dist) * 0.5;
          const nx = dx / dist, ny = dy / dist;
          a.x += nx * push; a.y += ny * push * 0.5; // move slightly in Y
          b.x -= nx * push; b.y -= ny * push * 0.5;

          // Clamp within cup after pushing
          const leftBound  = cup.x + 14;
          const rightBound = cup.x + cup.w - 14 - a.size;
          a.x = constrain(a.x, leftBound, rightBound);
          b.x = constrain(b.x, leftBound, rightBound);
        }
      }
    }
  }

  // Draw cubes (slight rotation for natural look; millis-based)
  for (let i = 0; i < iceMaxCount; i++) {
    const ic = iceCubes[i];
    if (!ic.visible) continue;

    push();
    translate(ic.x + ic.size/2, ic.y + ic.size/2);
    rotate(0.05 * sin(mt * 0.5 + ic.phase));
    const s = ic.size;

    fill(230, 245, 255, ic.alpha);
    stroke(180, 210, 230, ic.alpha + 25);
    strokeWeight(1);
    rect(-s/2, -s/2, s, s, 8);

    // Inner highlight (top area)
    noStroke();
    fill(255, 255, 255, ic.alpha * 0.35);
    rect(-s/2 + 4, -s/2 + 4, s - 8, s * 0.22, 6);
    pop();
  }
}

/* =========================
   ICE CUBE CLASS
   - Holds individual bobbing/drift phases.
   ========================= */
class IceCube {
  constructor(x, drift, phase, bobSpeed) {
    this.x = x;
    this.y = cup.y + 40;  // temporary; will lerp to surface
    this.drift = drift;   // horizontal drift factor
    this.phase = phase;   // bobbing phase
    this.bobSpeed = bobSpeed;
    this.size = 34;
    this.alpha = 140;
    this.visible = true;
  }
}

/* =========================
   TITLES / TEXTS
   ========================= */
function drawTitle() {
  fill(25);
  textAlign(CENTER, BOTTOM);
  textSize(18);
  text("Coffee Cup Daily Clock", width/2, cup.y - 30);
}

function drawText() {
  fill(50, 110);
  textAlign(CENTER, TOP);
  textSize(12);
  text(
    "I drink three cups of coffee per day☕️",
    width/2, cup.y + cup.h + 50
  );
}
