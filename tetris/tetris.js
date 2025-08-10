/* ====== Config ====== */
const COLS = 10;
const ROWS = 20;
const CELL = 28; // size of each cell in pixels
const NEXT_CANVAS_SIZE = 96;

/* ====== DOM ====== */
const playfield = document.getElementById('playfield');
const ctx = playfield.getContext('2d');
const nextCanvas = document.getElementById('nextCanvas');
const nextCtx = nextCanvas.getContext('2d');

const scoreEl = document.getElementById('score');
const highEl = document.getElementById('highscore');
const comboEl = document.getElementById('combo');
const gameOverEl = document.getElementById('gameOver');
const finalScoreEl = document.getElementById('finalScore');

const retryBtn = document.getElementById('retry');
const resetBtn = document.getElementById('reset');
const playAgainBtn = document.getElementById('playAgain');

/* ====== Canvas sizes ====== */
playfield.width = COLS * CELL;
playfield.height = ROWS * CELL;
playfield.style.width = playfield.width + 'px';
playfield.style.height = playfield.height + 'px';

nextCanvas.width = NEXT_CANVAS_SIZE;
nextCanvas.height = NEXT_CANVAS_SIZE;

/* ====== Game state ====== */
let arena = createMatrix(COLS, ROWS);
let player = { pos: { x: 0, y: 0 }, matrix: null };
let nextPiece = null;
let isRunning = false;

let score = 0;
let combo = 0;
let highscore = parseInt(localStorage.getItem('tetris_minimal_high') || '0', 10);

/* ====== Tetromino shapes (1 marks block) ====== */
const SHAPES = {
  'T': [[0,1,0],[1,1,1],[0,0,0]],
  'O': [[1,1],[1,1]],
  'L': [[0,0,1],[1,1,1],[0,0,0]],
  'J': [[1,0,0],[1,1,1],[0,0,0]],
  'I': [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]],
  'S': [[0,1,1],[1,1,0],[0,0,0]],
  'Z': [[1,1,0],[0,1,1],[0,0,0]],
};

/* ====== Utilities ====== */
function createMatrix(w, h) {
  return Array.from({length: h}, () => Array(w).fill(0));
}
function deepCopy(m) { return m.map(r => r.slice()); }
function randShape() {
  const keys = Object.keys(SHAPES);
  const k = keys[Math.floor(Math.random() * keys.length)];
  return deepCopy(SHAPES[k]);
}

/* ====== Collision & Rotation (with simple wall kick) ====== */
function collide(field, p) {
  const m = p.matrix, o = p.pos;
  for (let y = 0; y < m.length; y++) {
    for (let x = 0; x < m[y].length; x++) {
      if (m[y][x] && (field[y + o.y] && field[y + o.y][x + o.x]) !== 0) {
        return true;
      }
    }
  }
  return false;
}
function rotateMatrix(matrix, dir) {
  // transpose
  for (let y = 0; y < matrix.length; y++) {
    for (let x = 0; x < y; x++) {
      [matrix[x][y], matrix[y][x]] = [matrix[y][x], matrix[x][y]];
    }
  }
  if (dir > 0) matrix.forEach(row => row.reverse());
  else matrix.reverse();
}
function tryRotate(dir) {
  const posX = player.pos.x;
  let offset = 1;
  rotateMatrix(player.matrix, dir);
  // simple wall kick: shift left/right increasing distance
  while (collide(arena, player)) {
    player.pos.x += offset;
    offset = -(offset + (offset > 0 ? 1 : -1));
    if (Math.abs(offset) > player.matrix[0].length + 1) {
      // cannot rotate, undo
      rotateMatrix(player.matrix, -dir);
      player.pos.x = posX;
      return;
    }
  }
}

/* ====== Merge and clear lines ====== */
function merge(field, p) {
  p.matrix.forEach((row, y) => {
    row.forEach((val, x) => {
      if (val !== 0) {
        if (field[y + p.pos.y]) field[y + p.pos.y][x + p.pos.x] = val;
      }
    });
  });
}

function arenaSweep() {
  let lines = 0;
  outer: for (let y = arena.length - 1; y >= 0; y--) {
    for (let x = 0; x < arena[y].length; x++) {
      if (arena[y][x] === 0) continue outer;
    }
    // remove full row
    const removed = arena.splice(y, 1)[0].fill(0);
    arena.unshift(removed);
    y++;
    lines++;
  }

  if (lines > 0) {
    const linePoints = [0, 100, 300, 500, 800];
    score += linePoints[lines] || 0;

    // combo logic: increment when you clear lines; reset when none
    combo++;
    if (combo > 1) score += combo * 50;
  } else {
    combo = 0;
  }
  updateUI();
}

/* ====== Drawing ====== */
function draw() {
  // background
  ctx.fillStyle = '#050505';
  ctx.fillRect(0, 0, playfield.width, playfield.height);

  // draw arena blocks
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (arena[y][x]) {
        ctx.fillStyle = '#fff';
        ctx.fillRect(x * CELL + 1, y * CELL + 1, CELL - 2, CELL - 2);
      }
    }
  }

  // draw active piece
  drawMatrix(player.matrix, player.pos);

  // grid lines
  ctx.strokeStyle = '#141414';
  ctx.lineWidth = 1;
  for (let x = 0; x <= COLS; x++) {
    const px = x * CELL + 0.5;
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, playfield.height);
    ctx.stroke();
  }
  for (let y = 0; y <= ROWS; y++) {
    const py = y * CELL + 0.5;
    ctx.beginPath();
    ctx.moveTo(0, py);
    ctx.lineTo(playfield.width, py);
    ctx.stroke();
  }
}

function drawMatrix(matrix, offset) {
  if (!matrix) return;
  ctx.fillStyle = '#fff';
  matrix.forEach((row, y) => {
    row.forEach((val, x) => {
      if (val) {
        ctx.fillRect((x + offset.x) * CELL + 1, (y + offset.y) * CELL + 1, CELL - 2, CELL - 2);
      }
    });
  });
}

/* ====== Next preview (drawn blocks) ====== */
function drawNext() {
  nextCtx.clearRect(0,0,nextCanvas.width,nextCanvas.height);
  nextCtx.fillStyle = '#070707';
  nextCtx.fillRect(0,0,nextCanvas.width,nextCanvas.height);

  if (!nextPiece) return;

  const matrix = nextPiece;
  const block = 18; // preview block size
  const offsetX = Math.floor((nextCanvas.width - matrix[0].length * block) / 2);
  const offsetY = Math.floor((nextCanvas.height - matrix.length * block) / 2);

  nextCtx.fillStyle = '#fff';
  matrix.forEach((row, y) => {
    row.forEach((val, x) => {
      if (val) nextCtx.fillRect(offsetX + x * block, offsetY + y * block, block - 1, block - 1);
    });
  });

}

/* ====== Controls ====== */
function move(dirX) {
  player.pos.x += dirX;
  if (collide(arena, player)) player.pos.x -= dirX;
}

function softDrop() {
  player.pos.y++;
  score += 1; // soft drop point
  if (collide(arena, player)) {
    player.pos.y--;
    lockPiece();
  } else {
    updateUI();
  }
}

function hardDrop() {
  let dropped = 0;
  while (!collide(arena, player)) {
    player.pos.y++;
    dropped++;
  }
  player.pos.y--;
  score += dropped * 2; // hard drop points
  lockPiece();
}

function lockPiece() {
  merge(arena, player);
  arenaSweep();
  playerReset();
  dropCounter = 0;
}

/* ====== Input handlers ====== */
document.addEventListener('keydown', (e) => {
  if (!isRunning && (e.code.startsWith('Arrow') || e.code === 'Space')) {
    e.preventDefault();
    return;
  }
  if (e.code === 'ArrowLeft') { e.preventDefault(); move(-1); draw(); }
  else if (e.code === 'ArrowRight') { e.preventDefault(); move(1); draw(); }
  else if (e.code === 'ArrowDown') { e.preventDefault(); softDrop(); draw(); }
  else if (e.code === 'ArrowUp') { e.preventDefault(); tryRotate(1); draw(); }
  else if (e.code === 'Space') { e.preventDefault(); hardDrop(); draw(); }
});

/* ====== Game loop ====== */
let dropCounter = 0;
let dropInterval = 900;
let lastTime = 0;

function update(time = 0) {
  if (!isRunning) return;
  const delta = time - lastTime;
  lastTime = time;
  dropCounter += delta;
  if (dropCounter > dropInterval) {
    player.pos.y++;
    if (collide(arena, player)) {
      player.pos.y--;
      lockPiece();
    }
    dropCounter = 0;
  }
  draw();
  drawNext();
  requestAnimationFrame(update);
}

/* ====== Player spawn & game over ====== */
function playerReset() {
  if (!nextPiece) nextPiece = randShape();
  player.matrix = nextPiece;
  nextPiece = randShape();
  player.pos.y = 0;
  player.pos.x = Math.floor(COLS / 2) - Math.floor(player.matrix[0].length / 2);

  // if spawn collides -> game over
  if (collide(arena, player)) {
    gameOver();
  }
}

function gameOver() {
  isRunning = false;
  finalScoreEl.textContent = score;
  updateUI();
  gameOverEl.classList.remove('hidden');
}

/* ====== UI & Buttons ====== */
function updateUI() {
  scoreEl.textContent = score;
  comboEl.textContent = combo;
  if (score > highscore) {
    highscore = score;
    localStorage.setItem('tetris_minimal_high', highscore);
  }
  highEl.textContent = highscore;
}

retryBtn.addEventListener('click', () => startGame());
resetBtn.addEventListener('click', () => {
  localStorage.removeItem('tetris_minimal_high');
  highscore = 0;
  highEl.textContent = highscore;
  startGame();
});
playAgainBtn.addEventListener('click', () => startGame());

/* ====== Start/Restart ====== */
function startGame() {
  arena = createMatrix(COLS, ROWS);
  score = 0;
  combo = 0;
  dropCounter = 0;
  nextPiece = null;
  player.matrix = null;
  isRunning = true;
  playerReset();
  gameOverEl.classList.add('hidden');
  updateUI();
  lastTime = performance.now();
  requestAnimationFrame(update);
}

/* ====== Kick off ====== */
startGame();
