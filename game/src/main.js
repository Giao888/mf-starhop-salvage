// Starhop Salvage: a one-screen space exploration game on a 1280x720 canvas.
// Click a planet inside your jump ring (or steer with the arrow keys / WASD) to
// fly there. Every first landing is a discovery: ruins and crystals pay credits,
// gas giants refuel you, storm worlds bite the hull. Chart 8 discoveries to win.
const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
const W = 1280, H = 720, MAP_W = 952; // the right-hand strip is the ship's log
const RANGE = 265, GOAL = 8;

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const NAMES = ['Vesper', 'Kite’s Rest', 'Ondine', 'Barrow', 'Thistledown', 'Mercy', 'Caldera', 'Ivo', 'Sable', 'Umbra', 'Pell', 'Auriga Minor', 'Hollow Star', 'Tern', 'Obsidian', 'Wren', 'Cinder', 'Loam', 'Vigil', 'Ostara', 'Marrow', 'Quill', 'Sorrow', 'Tidewater', 'Ember', 'Null Point'];
const TYPES = [
  { k: 'ruins', color: '#e8b84b', label: 'Ancient ruins' },
  { k: 'crystal', color: '#7fe3ff', label: 'Crystal fields' },
  { k: 'verdant', color: '#6fe08a', label: 'Verdant wilds' },
  { k: 'fuel', color: '#ff9d5c', label: 'Gas giant' },
  { k: 'hazard', color: '#e5534b', label: 'Storm world' },
  { k: 'barren', color: '#9aa5b5', label: 'Barren rock' },
];
const FINDS = {
  ruins: ['a star-chart carved in basalt', 'the tomb of a nameless admiral', 'a library that hums in vacuum', 'coins from a fallen empire'],
  crystal: ['singing crystal caves', 'a lens-grass meadow of quartz', 'frozen lightning in the cliffs'],
  verdant: ['orchards of glass fruit', 'a river that flows uphill at dawn', 'moths the size of sails'],
  fuel: ['skimmed hydrogen from the upper clouds', 'scooped helium-3 from the storm band'],
  hazard: ['rode out a glass-shard storm', 'a wreck that still transmits a warning'],
  barren: ['dust, regolith, and more dust', 'a very scenic nothing'],
};

const S = {
  screen: 'title', seed: 1, planets: [], ship: null, stars: [],
  fuel: 100, hull: 3, credits: 0, found: 0, day: 1, log: [], target: null,
  keys: {}, msg: '', msgT: 0, won: false, floaters: [],
};

function newSector(seed) {
  const rand = rng(seed);
  S.planets = [];
  S.stars = Array.from({ length: 170 }, () => ({ x: rand() * MAP_W, y: rand() * H, r: rand() * 1.4 + 0.3, a: 0.25 + rand() * 0.6 }));
  const home = { x: 130, y: 360, r: 17, name: 'Home Port', type: TYPES[5], visited: true, home: true };
  S.planets.push(home);
  const bag = ['ruins', 'crystal', 'verdant', 'fuel', 'hazard', 'barren', 'ruins', 'crystal', 'fuel', 'verdant', 'hazard', 'ruins', 'crystal', 'barren', 'verdant', 'fuel', 'ruins', 'crystal', 'hazard', 'barren', 'verdant', 'ruins', 'crystal', 'fuel'];
  let tries = 0;
  while (S.planets.length < 25 && tries < 3000) {
    tries++;
    const x = 50 + rand() * (MAP_W - 100), y = 70 + rand() * (H - 130);
    if (S.planets.some((p) => Math.hypot(p.x - x, p.y - y) < 86)) continue;
    const tk = bag[S.planets.length - 1] || 'barren';
    const type = TYPES.find((t) => t.k === tk);
    S.planets.push({ x, y, r: 10 + rand() * 8, name: NAMES[S.planets.length - 1], type, visited: false });
  }
  S.ship = { x: home.x, y: home.y, angle: 0, moving: null };
  S.fuel = 100; S.hull = 3; S.credits = 0; S.found = 0; S.day = 1;
  S.log = ['Day 1 — Undocked from Home Port.', 'The sector is uncharted. Eight', 'discoveries will make the trip pay.'];
  S.target = null; S.floaters = [];
  S.rand = rand;
}

function say(text) { S.msg = text; S.msgT = 3.2; }
function logLine(text) {
  // wrap into the log panel at ~30 chars
  const words = text.split(' ');
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > 30) { S.log.push(cur.trim()); cur = w; }
    else cur += ' ' + w;
  }
  if (cur.trim()) S.log.push(cur.trim());
  if (S.log.length > 26) S.log.splice(0, S.log.length - 26);
}

function arrive(p) {
  p.visited = true;
  S.found += 1;
  S.day += 1;
  const find = FINDS[p.type.k][Math.floor(S.rand() * FINDS[p.type.k].length)];
  let gain = 0;
  if (p.type.k === 'ruins') gain = 30 + Math.floor(S.rand() * 41);
  if (p.type.k === 'crystal') gain = 50 + Math.floor(S.rand() * 41);
  if (p.type.k === 'verdant') gain = 20 + Math.floor(S.rand() * 21);
  if (p.type.k === 'hazard') { gain = 40; S.hull -= 1; }
  if (p.type.k === 'barren') gain = 5;
  if (p.type.k === 'fuel') {
    S.fuel = Math.min(100, S.fuel + 35);
    logLine(`Day ${S.day} — ${p.name}: ${find}. Tanks topped up (+35 fuel).`);
    S.floaters.push({ x: p.x, y: p.y - 24, text: '+35 FUEL', color: '#ff9d5c', t: 1.6 });
  } else {
    S.credits += gain;
    logLine(`Day ${S.day} — ${p.name} (${p.type.label.toLowerCase()}): found ${find}. +${gain} credits.`);
    S.floaters.push({ x: p.x, y: p.y - 24, text: `+${gain} cr`, color: '#e8b84b', t: 1.6 });
    if (p.type.k === 'hazard') { S.floaters.push({ x: p.x, y: p.y - 46, text: 'HULL −1', color: '#e5534b', t: 1.6 }); say('The storm world bites! Hull damaged.'); }
  }
  document.getElementById('status').textContent = S.log.slice(-2).join(' ');
  if (S.found >= GOAL) return endRun(true);
  if (S.hull <= 0) return endRun(false, 'Your hull gave out among the storm worlds.');
  if (S.fuel <= 0.5 && !reachableUnvisited()) return endRun(false, 'Out of fuel, drifting in the dark.');
}

function reachableUnvisited() {
  return S.planets.some((p) => !p.visited && Math.hypot(p.x - S.ship.x, p.y - S.ship.y) <= RANGE + p.r && (S.fuel * 10) >= Math.hypot(p.x - S.ship.x, p.y - S.ship.y));
}

function endRun(won, why) {
  S.won = won;
  S.screen = 'end';
  S.score = S.credits + S.found * 50 + (won ? Math.round(S.fuel) * 2 : 0);
  if (!won) S.failWhy = why || '';
}

function tryJump(tx, ty) {
  if (S.screen !== 'play' || S.ship.moving) return;
  const p = S.planets.find((q) => Math.hypot(q.x - tx, q.y - ty) <= q.r + 10);
  if (!p) { say('No planet there. Click a world inside the ring.'); return; }
  if (p.visited && !p.home) { say(`${p.name} is already charted — nothing left to find.`); return; }
  const d = Math.hypot(p.x - S.ship.x, p.y - S.ship.y);
  if (d > RANGE + p.r) { say(`${p.name} is beyond jump range. Hop to a nearer world first.`); return; }
  if (S.fuel * 10 < d) { say('Not enough fuel for that jump.'); return; }
  S.target = p;
  S.ship.moving = { x: p.x, y: p.y, planet: p };
  S.ship.angle = Math.atan2(p.y - S.ship.y, p.x - S.ship.x);
}

function update(dt) {
  if (S.screen !== 'play') return;
  if (S.msgT > 0) S.msgT -= dt;
  for (const f of S.floaters) { f.t -= dt; f.y -= 18 * dt; }
  S.floaters = S.floaters.filter((f) => f.t > 0);
  const sh = S.ship;
  if (sh.moving) {
    const dx = sh.moving.x - sh.x, dy = sh.moving.y - sh.y;
    const d = Math.hypot(dx, dy);
    const step = 340 * dt;
    const burn = Math.min(d, step) / 10;
    S.fuel = Math.max(0, S.fuel - burn);
    if (d <= step) {
      sh.x = sh.moving.x; sh.y = sh.moving.y;
      const p = sh.moving.planet;
      sh.moving = null; S.target = null;
      if (!p.home && !p.visited) arrive(p);
      else if (p.home) say('Back at Home Port. The kettle is on.');
    } else {
      sh.x += dx / d * step; sh.y += dy / d * step;
    }
    return;
  }
  // free flight with keys: slow, thirsty, but precise
  let vx = 0, vy = 0;
  if (S.keys.ArrowLeft || S.keys.a) vx -= 1;
  if (S.keys.ArrowRight || S.keys.d) vx += 1;
  if (S.keys.ArrowUp || S.keys.w) vy -= 1;
  if (S.keys.ArrowDown || S.keys.s) vy += 1;
  if ((vx || vy) && S.fuel > 0) {
    const sp = 130 * dt, m = Math.hypot(vx, vy);
    sh.x = Math.min(MAP_W - 8, Math.max(8, sh.x + vx / m * sp));
    sh.y = Math.min(H - 8, Math.max(46, sh.y + vy / m * sp));
    sh.angle = Math.atan2(vy, vx);
    S.fuel = Math.max(0, S.fuel - sp / 16);
    const p = S.planets.find((q) => !q.visited && Math.hypot(q.x - sh.x, q.y - sh.y) <= q.r + 4);
    if (p) arrive(p);
    else if (S.fuel <= 0.05 && !reachableUnvisited()) endRun(false, 'Out of fuel, drifting in the dark.');
  }
}

// ---------- rendering ----------
function drawPlanet(p) {
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
  ctx.fillStyle = p.home ? '#5c7fb8' : p.type.color;
  ctx.globalAlpha = p.visited && !p.home ? 0.45 : 1;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.stroke();
  if (p.type.k === 'fuel') {
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.r * 1.7, p.r * 0.5, -0.4, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,157,92,0.7)';
    ctx.stroke();
  }
  if (p.visited && !p.home) {
    ctx.fillStyle = '#0b0f1c';
    ctx.font = `bold ${Math.round(p.r)}px system-ui`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('✓', p.x, p.y + 1);
  }
  ctx.fillStyle = p.visited ? 'rgba(200,210,225,0.55)' : 'rgba(230,236,245,0.92)';
  ctx.font = '12px system-ui';
  ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  ctx.fillText(p.name, p.x, p.y + p.r + 4);
}

function drawShip() {
  const sh = S.ship;
  ctx.save();
  ctx.translate(sh.x, sh.y);
  ctx.rotate(sh.angle);
  ctx.beginPath();
  ctx.moveTo(13, 0); ctx.lineTo(-9, 8); ctx.lineTo(-5, 0); ctx.lineTo(-9, -8);
  ctx.closePath();
  ctx.fillStyle = '#eef1f5';
  ctx.fill();
  ctx.strokeStyle = '#e8b84b'; ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();
}

function drawHUD() {
  ctx.fillStyle = 'rgba(10,14,26,0.9)';
  ctx.fillRect(0, 0, MAP_W, 38);
  ctx.font = 'bold 15px system-ui'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#93a0b8';
  ctx.fillText('FUEL', 16, 20);
  ctx.fillStyle = '#182238'; ctx.fillRect(66, 11, 190, 16);
  ctx.fillStyle = S.fuel < 25 ? '#e5534b' : '#3ec6ae';
  ctx.fillRect(66, 11, 190 * Math.max(0, S.fuel) / 100, 16);
  ctx.fillStyle = '#eef1f5';
  ctx.fillText(`HULL ${'◆'.repeat(Math.max(0, S.hull))}${'◇'.repeat(Math.max(0, 3 - S.hull))}`, 286, 20);
  ctx.fillStyle = '#e8b84b';
  ctx.fillText(`CREDITS ${S.credits}`, 470, 20);
  ctx.fillStyle = '#eef1f5';
  ctx.fillText(`DISCOVERIES ${S.found} / ${GOAL}`, 640, 20);
  ctx.fillStyle = '#93a0b8';
  ctx.fillText(`DAY ${S.day}`, 856, 20);
}

function drawLog() {
  ctx.fillStyle = '#0d1322';
  ctx.fillRect(MAP_W, 0, W - MAP_W, H);
  ctx.strokeStyle = '#33477a'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(MAP_W + 0.5, 0); ctx.lineTo(MAP_W + 0.5, H); ctx.stroke();
  ctx.fillStyle = '#e8b84b';
  ctx.font = 'bold 17px Georgia, serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  ctx.fillText('SHIP’S LOG', MAP_W + 22, 18);
  ctx.font = '13.5px system-ui';
  ctx.fillStyle = '#c6cfdd';
  S.log.slice(-24).forEach((line, i) => ctx.fillText(line, MAP_W + 22, 52 + i * 21));
  ctx.fillStyle = '#93a0b8';
  ctx.font = '12.5px system-ui';
  const legend = [['#e8b84b', 'Ruins — credits'], ['#7fe3ff', 'Crystal — rich'], ['#6fe08a', 'Verdant — modest'], ['#ff9d5c', 'Gas giant — +35 fuel'], ['#e5534b', 'Storm — hull −1, pays 40'], ['#9aa5b5', 'Barren — a scenic 5']];
  legend.forEach(([c, t], i) => {
    ctx.fillStyle = c; ctx.fillRect(MAP_W + 22, 596 + i * 19, 10, 10);
    ctx.fillStyle = '#c6cfdd'; ctx.fillText(t, MAP_W + 40, 594 + i * 19);
  });
}

function panel(x, y, w, h) {
  ctx.fillStyle = 'rgba(16,22,40,0.92)';
  ctx.strokeStyle = '#33477a'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 16); ctx.fill(); ctx.stroke();
}

function drawTitle() {
  ctx.fillStyle = '#070a14'; ctx.fillRect(0, 0, W, H);
  for (const s of S.stars) { ctx.globalAlpha = s.a; ctx.fillStyle = '#dfe8ff'; ctx.beginPath(); ctx.arc(s.x + 140, s.y, s.r, 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e8b84b';
  ctx.font = 'bold 72px Georgia, serif';
  ctx.fillText('STARHOP SALVAGE', W / 2, 150);
  ctx.fillStyle = '#c6cfdd';
  ctx.font = '21px system-ui';
  ctx.fillText('Chart the sector. Strip it rich. Get home before the tanks run dry.', W / 2, 196);
  panel(W / 2 - 350, 236, 700, 302);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#3ec6ae'; ctx.font = 'bold 16px system-ui';
  ctx.fillText('HOW TO PLAY', W / 2 - 316, 264);
  ctx.fillStyle = '#eef1f5'; ctx.font = '17px system-ui';
  const lines = [
    '• Click any planet inside your dashed jump ring to fly to it.',
    '  Jumps burn fuel by distance; steer freehand with arrow keys',
    '  or WASD when you need a gentle landing (it sips fuel too).',
    '• Every first landing is a discovery. Ruins and crystal fields',
    '  pay credits, gas giants refill 35 fuel, storm worlds pay 40',
    '  but tear 1 point off your hull. Barren rocks pay a scenic 5.',
    '• Chart 8 discoveries to win. Run out of hull, or strand',
    '  yourself with no reachable world, and the run is over.',
    '• Score: credits + 50 per discovery + leftover fuel × 2.',
  ];
  lines.forEach((l, i) => ctx.fillText(l, W / 2 - 316, 296 + i * 26));
  ctx.fillStyle = '#e8b84b';
  ctx.beginPath(); ctx.roundRect(W / 2 - 130, 566, 260, 56, 12); ctx.fill();
  ctx.fillStyle = '#191204'; ctx.font = 'bold 21px system-ui'; ctx.textAlign = 'center';
  ctx.fillText('LAUNCH', W / 2, 602);
}

function drawEnd() {
  drawPlay(true);
  ctx.fillStyle = 'rgba(5,7,13,0.72)'; ctx.fillRect(0, 0, W, H);
  panel(W / 2 - 300, 190, 600, 330);
  ctx.textAlign = 'center';
  ctx.fillStyle = S.won ? '#3ec6ae' : '#e5534b';
  ctx.font = 'bold 44px Georgia, serif';
  ctx.fillText(S.won ? 'SECTOR CHARTED!' : 'THE RUN ENDS', W / 2, 258);
  ctx.fillStyle = '#eef1f5'; ctx.font = '19px system-ui';
  if (!S.won) ctx.fillText(S.failWhy || '', W / 2, 300);
  ctx.font = '22px system-ui';
  ctx.fillText(`Discoveries  ${S.found} / ${GOAL}`, W / 2, 348);
  ctx.fillText(`Credits salvaged  ${S.credits}`, W / 2, 386);
  ctx.fillText(`Fuel in the tanks  ${Math.round(S.fuel)}`, W / 2, 424);
  ctx.fillStyle = '#e8b84b'; ctx.font = 'bold 30px system-ui';
  ctx.fillText(`FINAL SCORE  ${S.score}`, W / 2, 472);
  ctx.fillStyle = '#93a0b8'; ctx.font = '15px system-ui';
  ctx.fillText('Press ENTER or click to fly again', W / 2, 552);
}

function drawPlay(dim) {
  ctx.fillStyle = '#070a14'; ctx.fillRect(0, 0, W, H);
  for (const s of S.stars) { ctx.globalAlpha = s.a; ctx.fillStyle = '#dfe8ff'; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1;
  if (S.ship && !S.ship.moving) {
    ctx.beginPath();
    ctx.arc(S.ship.x, S.ship.y, RANGE, 0, Math.PI * 2);
    ctx.setLineDash([6, 9]);
    ctx.strokeStyle = 'rgba(62,198,174,0.4)'; ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (S.target && S.ship.moving) {
    ctx.beginPath();
    ctx.moveTo(S.ship.x, S.ship.y); ctx.lineTo(S.target.x, S.target.y);
    ctx.setLineDash([4, 6]); ctx.strokeStyle = 'rgba(232,184,75,0.65)'; ctx.stroke(); ctx.setLineDash([]);
  }
  for (const p of S.planets) drawPlanet(p);
  if (S.ship) drawShip();
  for (const f of S.floaters) {
    ctx.globalAlpha = Math.min(1, f.t);
    ctx.fillStyle = f.color; ctx.font = 'bold 16px system-ui'; ctx.textAlign = 'center';
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
  drawHUD();
  drawLog();
  if (S.msgT > 0 && S.msg) {
    ctx.fillStyle = 'rgba(16,22,40,0.92)';
    const wmsg = Math.max(300, ctx.measureText(S.msg).width + 190);
    ctx.beginPath(); ctx.roundRect((MAP_W - wmsg) / 2, H - 56, wmsg, 38, 10); ctx.fill();
    ctx.fillStyle = '#ffd97a'; ctx.font = '16px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(S.msg, MAP_W / 2, H - 36);
  }
}

function draw() {
  if (S.screen === 'title') drawTitle();
  else if (S.screen === 'end') drawEnd();
  else drawPlay(false);
}

// ---------- input & loop ----------
function fit() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = W * dpr; cv.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
function toGame(e) {
  const r = cv.getBoundingClientRect();
  return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
}
cv.addEventListener('click', (e) => {
  const { x, y } = toGame(e);
  if (S.screen === 'title') { S.screen = 'play'; return; }
  if (S.screen === 'end') { newSector((Math.random() * 1e9) | 0); S.screen = 'play'; return; }
  tryJump(x, y);
});
window.addEventListener('keydown', (e) => {
  S.keys[e.key.length === 1 ? e.key.toLowerCase() : e.key] = true;
  if (e.key === 'Enter') {
    if (S.screen === 'title') S.screen = 'play';
    else if (S.screen === 'end') { newSector((Math.random() * 1e9) | 0); S.screen = 'play'; }
  }
  if (e.key.startsWith('Arrow')) e.preventDefault();
});
window.addEventListener('keyup', (e) => { S.keys[e.key.length === 1 ? e.key.toLowerCase() : e.key] = false; });
window.addEventListener('resize', fit);

// ---------- screenshot scenes ----------
function shotScene(kind, seed) {
  newSector(seed);
  if (kind === 'start') { S.screen = 'title'; return; }
  S.screen = 'play';
  if (kind === 'end') {
    // a finished, victorious run
    const vis = S.planets.slice(1, 9);
    for (const p of vis) p.visited = true;
    S.found = 8; S.credits = 385; S.fuel = 34; S.day = 9; S.hull = 2;
    S.ship.x = vis[7].x; S.ship.y = vis[7].y;
    S.log = ['Day 2 — Vesper (ruins): a star-chart', 'carved in basalt. +52 credits.', 'Day 4 — Ondine (gas giant): skimmed', 'hydrogen. Tanks topped up (+35 fuel).', 'Day 6 — Caldera (storm world): rode', 'out a glass-shard storm. +40 credits.', 'Day 9 — Sector charted. Eight', 'discoveries logged. Heading home.'];
    endRun(true);
    return;
  }
  // play: three discoveries in, ship mid-jump toward a fourth
  const vis = S.planets.slice(1, 4);
  for (const p of vis) p.visited = true;
  S.found = 3; S.credits = 171; S.fuel = 63; S.day = 4; S.hull = 3;
  S.ship.x = vis[2].x + 60; S.ship.y = vis[2].y - 30;
  S.ship.angle = 0.6;
  const dest = S.planets[4];
  S.target = dest; S.ship.moving = { x: dest.x, y: dest.y, planet: dest };
  S.log = ['Day 1 — Undocked from Home Port.', 'Day 2 — Vesper (ruins): found a', 'library that hums in vacuum.', '+48 credits.', 'Day 3 — Kite’s Rest (crystal fields):', 'singing crystal caves. +77 credits.', 'Day 4 — Barrow (barren rock): dust,', 'regolith, and more dust. +5 credits.', 'En route to Barrow. Tanks at 63%.'];
}

let last = performance.now();
function frame(ts) {
  const dt = Math.min(0.05, (ts - last) / 1000);
  last = ts;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}

fit();
const q = new URLSearchParams(location.search);
if (q.has('shot')) shotScene(q.get('shot'), Number(q.get('seed') || 1));
else newSector(20261204);
requestAnimationFrame(frame);
