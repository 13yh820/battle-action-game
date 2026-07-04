const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;

const hpFill = document.getElementById('hp-fill');
const scoreEl = document.getElementById('score');
const waveEl = document.getElementById('wave');
const dashFill = document.getElementById('dash-fill');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayText = document.getElementById('overlay-text');
const startBtn = document.getElementById('start-btn');

const keys = {};
const mouse = { x: W / 2, y: H / 2, down: false };

window.addEventListener('keydown', e => { keys[e.key.toLowerCase()] = true; });
window.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
canvas.addEventListener('mousemove', e => {
  const r = canvas.getBoundingClientRect();
  mouse.x = e.clientX - r.left;
  mouse.y = e.clientY - r.top;
});
canvas.addEventListener('mousedown', () => { mouse.down = true; });
canvas.addEventListener('mouseup', () => { mouse.down = false; });

function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function rand(lo, hi) { return lo + Math.random() * (hi - lo); }

let player, enemies, particles, slashes, score, wave, running, spawning;

function resetGame() {
  player = {
    x: W / 2, y: H / 2, r: 16,
    hp: 100, maxHp: 100,
    speed: 230,
    facing: 0,
    attackCd: 0, attackCdMax: 0.32,
    dashCd: 0, dashCdMax: 1.4,
    dashing: 0, dashDir: { x: 0, y: 0 },
    hitFlash: 0,
    invuln: 0,
  };
  enemies = [];
  particles = [];
  slashes = [];
  score = 0;
  wave = 0;
  running = true;
  spawning = false;
  nextWave();
}

function nextWave() {
  wave++;
  spawning = true;
  const count = 3 + wave * 2;
  waveEl.textContent = `WAVE ${wave}`;
  let spawned = 0;
  const spawnOne = () => {
    if (!running) return;
    spawnEnemy();
    spawned++;
    if (spawned < count) {
      setTimeout(spawnOne, rand(220, 500));
    } else {
      spawning = false;
    }
  };
  spawnOne();
}

function spawnEnemy() {
  const side = Math.floor(rand(0, 4));
  let x, y;
  if (side === 0) { x = -20; y = rand(0, H); }
  else if (side === 1) { x = W + 20; y = rand(0, H); }
  else if (side === 2) { x = rand(0, W); y = -20; }
  else { x = rand(0, W); y = H + 20; }

  const fast = wave >= 3 && Math.random() < 0.3;
  enemies.push({
    x, y,
    r: fast ? 11 : 14,
    hp: fast ? 20 : 30 + wave * 4,
    maxHp: fast ? 20 : 30 + wave * 4,
    speed: fast ? rand(150, 190) : rand(70, 110),
    dmg: fast ? 8 : 12,
    color: fast ? '#ff5cf0' : '#ff4d4d',
    hitFlash: 0,
    contactCd: 0,
  });
}

function spawnParticles(x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const a = rand(0, Math.PI * 2);
    const spd = rand(60, 220);
    particles.push({
      x, y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      life: rand(0.25, 0.6),
      maxLife: 0.6,
      color,
    });
  }
}

let shake = 0;

function damagePlayer(amount) {
  if (player.invuln > 0) return;
  player.hp -= amount;
  player.hitFlash = 0.25;
  player.invuln = 0.5;
  shake = Math.min(shake + 8, 18);
  if (player.hp <= 0) {
    player.hp = 0;
    endGame();
  }
}

function endGame() {
  running = false;
  overlayTitle.textContent = 'GAME OVER';
  overlayText.textContent = `SCORE: ${score}  /  WAVE ${wave}  到達`;
  startBtn.textContent = 'RETRY';
  overlay.classList.remove('hidden');
}

function doAttack() {
  if (player.attackCd > 0) return;
  player.attackCd = player.attackCdMax;
  const range = 62;
  const arc = Math.PI / 2.1;
  slashes.push({ x: player.x, y: player.y, angle: player.facing, life: 0.14, maxLife: 0.14, range });

  for (const e of enemies) {
    const d = dist(player.x, player.y, e.x, e.y);
    if (d > range + e.r) continue;
    const angToE = Math.atan2(e.y - player.y, e.x - player.x);
    let diff = angToE - player.facing;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    if (Math.abs(diff) <= arc / 2) {
      e.hp -= 18;
      e.hitFlash = 0.15;
      const kb = 90;
      e.x += Math.cos(angToE) * kb * 0.12;
      e.y += Math.sin(angToE) * kb * 0.12;
      spawnParticles(e.x, e.y, '#ffd35c', 6);
    }
  }
  enemies = enemies.filter(e => {
    if (e.hp <= 0) {
      score += 10;
      spawnParticles(e.x, e.y, e.color, 16);
      return false;
    }
    return true;
  });
}

function update(dt) {
  if (!running) return;

  player.attackCd = Math.max(0, player.attackCd - dt);
  player.dashCd = Math.max(0, player.dashCd - dt);
  player.invuln = Math.max(0, player.invuln - dt);
  player.hitFlash = Math.max(0, player.hitFlash - dt);

  let mx = 0, my = 0;
  if (keys['w'] || keys['arrowup']) my -= 1;
  if (keys['s'] || keys['arrowdown']) my += 1;
  if (keys['a'] || keys['arrowleft']) mx -= 1;
  if (keys['d'] || keys['arrowright']) mx += 1;
  const len = Math.hypot(mx, my) || 1;
  mx /= len; my /= len;

  if (keys['shift'] && player.dashCd <= 0 && (mx !== 0 || my !== 0)) {
    player.dashing = 0.16;
    player.dashDir = { x: mx, y: my };
    player.dashCd = player.dashCdMax;
    shake = Math.min(shake + 4, 10);
  }

  if (player.dashing > 0) {
    player.dashing -= dt;
    player.x += player.dashDir.x * 700 * dt;
    player.y += player.dashDir.y * 700 * dt;
  } else {
    player.x += mx * player.speed * dt;
    player.y += my * player.speed * dt;
  }
  player.x = clamp(player.x, player.r, W - player.r);
  player.y = clamp(player.y, player.r, H - player.r);

  player.facing = Math.atan2(mouse.y - player.y, mouse.x - player.x);

  if (mouse.down) doAttack();

  for (const e of enemies) {
    e.hitFlash = Math.max(0, e.hitFlash - dt);
    e.contactCd = Math.max(0, e.contactCd - dt);
    const a = Math.atan2(player.y - e.y, player.x - e.x);
    e.x += Math.cos(a) * e.speed * dt;
    e.y += Math.sin(a) * e.speed * dt;

    if (dist(e.x, e.y, player.x, player.y) < e.r + player.r && e.contactCd <= 0) {
      damagePlayer(e.dmg);
      e.contactCd = 0.6;
    }
  }

  for (const p of particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.92;
    p.vy *= 0.92;
    p.life -= dt;
  }
  particles = particles.filter(p => p.life > 0);

  for (const s of slashes) s.life -= dt;
  slashes = slashes.filter(s => s.life > 0);

  shake = Math.max(0, shake - dt * 40);

  if (!spawning && enemies.length === 0) {
    setTimeout(() => { if (running) nextWave(); }, 900);
    spawning = true;
  }

  hpFill.style.width = `${(player.hp / player.maxHp) * 100}%`;
  scoreEl.textContent = `SCORE: ${score}`;
  dashFill.style.width = `${(1 - player.dashCd / player.dashCdMax) * 100}%`;
}

function drawPlayer() {
  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.rotate(player.facing);
  ctx.fillStyle = player.hitFlash > 0 ? '#ffffff' : (player.invuln > 0 ? 'rgba(92,200,255,0.6)' : '#5cc8ff');
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(-14, 12);
  ctx.lineTo(-8, 0);
  ctx.lineTo(-14, -12);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawEnemy(e) {
  ctx.beginPath();
  ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : e.color;
  ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
  ctx.fill();

  const w = e.r * 2;
  ctx.fillStyle = '#000';
  ctx.fillRect(e.x - w / 2, e.y - e.r - 9, w, 4);
  ctx.fillStyle = '#5cff8a';
  ctx.fillRect(e.x - w / 2, e.y - e.r - 9, w * (e.hp / e.maxHp), 4);
}

function draw() {
  ctx.clearRect(0, 0, W, H);

  ctx.save();
  if (shake > 0.1) {
    ctx.translate(rand(-shake, shake), rand(-shake, shake));
  }

  ctx.strokeStyle = 'rgba(120,100,200,0.08)';
  ctx.lineWidth = 1;
  for (let x = 0; x < W; x += 40) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
  }
  for (let y = 0; y < H; y += 40) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  }

  for (const s of slashes) {
    const t = s.life / s.maxLife;
    ctx.strokeStyle = `rgba(255, 220, 120, ${t})`;
    ctx.lineWidth = 6 * t + 1;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.range * 0.7, s.angle - 0.7, s.angle + 0.7);
    ctx.stroke();
  }

  for (const e of enemies) drawEnemy(e);
  drawPlayer();

  for (const p of particles) {
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  ctx.restore();
}

let lastT = performance.now();
function loop() {
  const now = performance.now();
  const dt = Math.min(0.033, (now - lastT) / 1000);
  lastT = now;
  update(dt);
  draw();
}

startBtn.addEventListener('click', () => {
  overlay.classList.add('hidden');
  resetGame();
});

setInterval(loop, 1000 / 60);
