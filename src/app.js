import { Chess, restoreGame, describeGame, latestMoves, animationPieces } from './game.js';
import { pieceSVG, pieceNames } from './pieces.js';
import { Engine, difficultySettings, uciMove, moveFromUci } from './engine.js';
import { analyzeGame, gameTimeline, moveLabel, formatScore } from './analysis.js';

const $ = (id) => document.getElementById(id);
const storageKey = 'midnight-chess-v1';
let game = new Chess();
let mode = 'computer';
let human = 'w';
let difficulty = 35;
let flipped = false;
let selected = null;
let pendingPromotion = null;
let computerTimer = null;
let storageFailed = false;
let thinking = false;
let computerFailed = false;
let computerGeneration = 0;
let playEngine = new Engine();
let review = null;
let focusSquare = 'e2';
let renderedBoard = null;
let cancelPieceAnimation = () => {};
const files = 'abcdefgh';
const colorName = (color) => color === 'w' ? 'White' : 'Black';

function notify(message, kind = 'general') {
  $('notice').textContent = message;
  $('notice').dataset.kind = kind;
  $('notice').hidden = false;
}

try {
  const saved = localStorage.getItem(storageKey);
  if (saved) ({ game, mode, human, flipped, difficulty } = restoreGame(JSON.parse(saved)));
} catch (error) {
  console.warn('Unable to restore the saved chess game:', error);
  notify('Your saved game could not be loaded. A fresh board is ready; starting a new game will replace the old save.');
}

function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify({ mode, human, flipped, difficulty, moves: game.history() }));
  } catch (error) {
    if (!storageFailed) {
      console.warn('Unable to save the chess game:', error);
      notify('This browser could not save your game. You can keep playing, but refreshing may lose your progress.');
      storageFailed = true;
    }
  }
}

function isComputerTurn() {
  return mode === 'computer' && game.turn() !== human && !game.isGameOver();
}

function renderBoard() {
  const shown = review?.board || game;
  const board = $('board');
  const hadFocus = board.contains(document.activeElement);
  const active = hadFocus ? document.activeElement.dataset.square : focusSquare;
  const ranks = flipped ? [1, 2, 3, 4, 5, 6, 7, 8] : [8, 7, 6, 5, 4, 3, 2, 1];
  const orderedFiles = flipped ? [...files].reverse() : [...files];
  const legal = selected && !review ? shown.moves({ square: selected, verbose: true }) : [];
  const history = shown.history({ verbose: true });
  const last = history.at(-1);
  const latest = latestMoves(history);
  const fen = shown.fen();
  const key = `${fen}|${history.map((move) => move.lan).join(',')}|${selected}|${focusSquare}|${flipped}|${$('hints').checked}|${Boolean(review)}`;
  if (renderedBoard?.key === key) return;
  const previous = renderedBoard;
  cancelPieceAnimation();
  const fragment = document.createDocumentFragment();
  for (const [row, rank] of ranks.entries()) {
    for (const [col, file] of orderedFiles.entries()) {
      const square = `${file}${rank}`;
      const piece = shown.get(square);
      const destination = legal.some((move) => move.to === square);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `square${(files.indexOf(file) + rank) % 2 === 1 ? ' dark' : ''}`;
      if (review) button.classList.add('review-square');
      button.dataset.square = square;
      button.tabIndex = square === active ? 0 : -1;
      const trail = [last, latest.w, latest.b].find((move) => move && [move.from, move.to].includes(square));
      button.setAttribute('aria-label', `${square}${piece ? `, ${colorName(piece.color)} ${pieceNames[piece.type]}` : ', empty'}${destination ? ', legal destination' : ''}${trail ? `, ${colorName(trail.color)}'s last move ${trail.from} to ${trail.to}` : ''}`);
      button.setAttribute('aria-pressed', String(selected === square));
      if (trail) {
        button.classList.add(`last-${trail.color}`);
        if (square === trail.to) button.classList.add('last-destination');
      }
      if (selected === square) button.classList.add('selected');
      if (shown.isCheck() && piece?.type === 'k' && piece.color === shown.turn()) button.classList.add('check');
      if (piece) button.innerHTML = pieceSVG(piece.type, piece.color);
      if (destination && $('hints').checked) {
        const indicator = document.createElement('span');
        indicator.className = piece ? 'legal-ring' : 'legal-dot';
        button.append(indicator);
      }
      if (col === 0) {
        const label = document.createElement('span');
        label.className = 'rank-label';
        label.textContent = rank;
        label.setAttribute('aria-hidden', 'true');
        button.append(label);
      }
      if (row === 7) {
        const label = document.createElement('span');
        label.className = 'file-label';
        label.textContent = file;
        label.setAttribute('aria-hidden', 'true');
        button.append(label);
      }
      fragment.append(button);
    }
  }
  board.replaceChildren(fragment);
  renderedBoard = { key, fen, last, flipped };
  if (hadFocus) board.querySelector(`[data-square="${active}"]`)?.focus({ preventScroll: true });
  if (previous && previous.flipped === flipped && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const forward = last?.before === previous.fen;
    const backward = previous.last?.before === fen && previous.last.after === previous.fen;
    if (forward || backward) animatePieces(animationPieces(forward ? last : previous.last, backward));
  }
}

function animatePieces(pieces) {
  const frame = document.querySelector('.board-frame');
  const origin = frame.getBoundingClientRect();
  const cleanups = [];
  for (const piece of pieces) {
    const from = $('board').querySelector(`[data-square="${piece.from}"]`).getBoundingClientRect();
    const destination = $('board').querySelector(`[data-square="${piece.to}"]`);
    const to = destination.getBoundingClientRect();
    const targetPiece = destination.querySelector('.piece');
    const moving = document.createElement('span');
    moving.className = 'moving-piece';
    moving.setAttribute('aria-hidden', 'true');
    moving.innerHTML = pieceSVG(piece.type, piece.color);
    Object.assign(moving.style, {
      left: `${to.left - origin.left - frame.clientLeft}px`,
      top: `${to.top - origin.top - frame.clientTop}px`,
      width: `${to.width}px`,
      height: `${to.height}px`
    });
    if (targetPiece) targetPiece.style.visibility = 'hidden';
    frame.append(moving);
    const animation = moving.animate([
      { transform: `translate(${from.left - to.left}px, ${from.top - to.top}px)` },
      { transform: 'translate(0, 0)' }
    ], { duration: 480, easing: 'cubic-bezier(.25,.7,.25,1)' });
    const cleanup = () => {
      moving.remove();
      if (targetPiece) targetPiece.style.visibility = '';
    };
    animation.addEventListener('finish', cleanup, { once: true });
    animation.addEventListener('cancel', cleanup, { once: true });
    cleanups.push(() => { animation.cancel(); cleanup(); });
  }
  cancelPieceAnimation = () => {
    for (const cleanup of cleanups) cleanup();
    cancelPieceAnimation = () => {};
  };
}

window.addEventListener('resize', () => cancelPieceAnimation());
matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', () => cancelPieceAnimation());

function renderHistory() {
  const moves = (review?.board || game).history();
  const container = $('history');
  if (moves.length === 0) {
    container.innerHTML = '<div class="empty-history"><span aria-hidden="true">♞</span><strong>Every game starts with a move.</strong><p>Your story unfolds here.</p></div>';
  } else {
    const fragment = document.createDocumentFragment();
    for (let i = 0; i < moves.length; i += 2) {
      const row = document.createElement('div');
      row.className = 'move-row';
      for (const [j, text] of [String(i / 2 + 1).padStart(2, '0'), moves[i], moves[i + 1] || '—'].entries()) {
        const cell = document.createElement('span');
        cell.textContent = text;
        if (j === 0) cell.className = 'move-number';
        if (i + j - 1 === moves.length - 1 && j > 0) cell.className = 'latest-move';
        row.append(cell);
      }
      fragment.append(row);
    }
    container.replaceChildren(fragment);
    container.scrollTop = container.scrollHeight;
  }
  const turns = Math.ceil(moves.length / 2);
  $('move-count').textContent = `${turns} ${turns === 1 ? 'move' : 'moves'}`;
  $('download').disabled = game.history().length === 0;
  $('undo').disabled = Boolean(review) || moves.length === 0 || (mode === 'computer' && human === 'b' && moves.length === 1);
}

function renderPlayers() {
  const topColor = flipped ? 'w' : 'b';
  const history = (review?.board || game).history({ verbose: true });
  const latest = latestMoves(history);
  for (const [position, color] of [['top', topColor], ['bottom', topColor === 'w' ? 'b' : 'w']]) {
    const computer = mode === 'computer' && color !== human;
    $(`${position}-name`).textContent = mode === 'local' ? `${colorName(color)} player` : computer ? 'Midnight computer' : 'You';
    $(`${position}-detail`).textContent = `${colorName(color)} pieces${computer ? ` · Level ${difficulty} / 100` : ''}`;
    $(`${position}-tag`).textContent = computer ? 'COMPUTER' : colorName(color).toUpperCase();
    $(`${position}-avatar`).textContent = color === 'w' ? '♙' : '♟';
    const last = $(`${position}-last`);
    last.dataset.color = color;
    last.textContent = latest[color] ? `${latest[color].from} → ${latest[color].to} · ${latest[color].san}` : '';
    const captured = history.filter((move) => move.color === color && move.captured);
    $(`${position}-captured`).innerHTML = captured.map((move) => pieceSVG(move.captured, color === 'w' ? 'b' : 'w')).join('');
  }
}

function render() {
  document.body.classList.toggle('reviewing', Boolean(review));
  renderHistory();
  renderPlayers();
  const shown = review?.board || game;
  const status = describeGame(shown);
  $('status').textContent = review ? `Review · ${status.title}` : thinking ? 'Computer is thinking…' : status.title;
  $('status-detail').textContent = review ? 'Use the learning menu to explore each position.' : thinking ? `Stockfish · Difficulty ${difficulty} / 100` : status.detail;
  $('turn-piece').textContent = shown.turn() === 'w' ? '♙' : '♟';
  $('turn-dot').hidden = shown.isGameOver();
  $('mode-badge').textContent = mode === 'computer' ? 'VS COMPUTER' : 'LOCAL TWO-PLAYER';
  $('engine-retry').hidden = !computerFailed;
  $('review-open').hidden = !game.isGameOver() || Boolean(review);
  $('review-panel').hidden = !review;
  if (review) renderReview();
  renderBoard();
}

function cancelComputer() {
  computerGeneration++;
  clearTimeout(computerTimer);
  computerTimer = null;
  if (playEngine.busy) {
    playEngine.dispose();
    playEngine = new Engine();
  }
  thinking = false;
}

function scheduleComputer() {
  cancelComputer();
  if (!isComputerTurn()) return;
  const generation = computerGeneration;
  computerFailed = false;
  thinking = true;
  render();
  computerTimer = setTimeout(async () => {
    computerTimer = null;
    try {
      const result = await playEngine.search(game.history({ verbose: true }).map(uciMove), difficultySettings(difficulty));
      if (generation !== computerGeneration) return;
      game.move(moveFromUci(result.move));
      thinking = false;
      save();
      if ($('notice').dataset.kind === 'engine') $('notice').hidden = true;
      render();
    } catch (error) {
      if (generation !== computerGeneration || error.name === 'AbortError') return;
      thinking = false;
      computerFailed = true;
      console.error('Computer move failed:', error);
      render();
      notify(`${error.message} Use “Retry computer move”, undo, or start a new game.`, 'engine');
    }
  }, 300);
}

function makeMove(move) {
  game.move(move);
  selected = null;
  pendingPromotion = null;
  save();
  render();
  scheduleComputer();
}

function selectSquare(square) {
  if (review || game.isGameOver() || isComputerTurn() || pendingPromotion) return;
  focusSquare = square;
  if (selected === square) {
    selected = null;
  } else if (selected) {
    const options = game.moves({ square: selected, verbose: true }).filter((move) => move.to === square);
    if (options.length) {
      if (options.some((move) => move.promotion)) {
        pendingPromotion = { from: selected, to: square };
        $('promotion-options').innerHTML = '';
        for (const type of ['q', 'r', 'b', 'n']) {
          const button = document.createElement('button');
          button.type = 'button';
          button.setAttribute('aria-label', `Promote to ${pieceNames[type]}`);
          button.innerHTML = pieceSVG(type, game.turn());
          button.addEventListener('click', () => {
            const move = { ...pendingPromotion, promotion: type };
            pendingPromotion = null;
            $('promotion-dialog').close();
            makeMove(move);
          });
          $('promotion-options').append(button);
        }
        $('promotion-dialog').showModal();
        return;
      }
      makeMove({ from: selected, to: square });
      return;
    }
    selected = game.get(square)?.color === game.turn() ? square : null;
  } else if (game.get(square)?.color === game.turn()) {
    selected = square;
  }
  renderBoard();
}

$('board').addEventListener('click', (event) => {
  const square = event.target.closest('[data-square]')?.dataset.square;
  if (square) selectSquare(square);
});
$('board').addEventListener('keydown', (event) => {
  const directions = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] };
  if (event.key === 'Escape') {
    selected = null;
    renderBoard();
    return;
  }
  if (!directions[event.key]) return;
  event.preventDefault();
  const buttons = [...$('board').children];
  const current = buttons.indexOf(document.activeElement);
  if (current < 0) return;
  const [dx, dy] = directions[event.key];
  const row = Math.max(0, Math.min(7, Math.floor(current / 8) + dy));
  const col = Math.max(0, Math.min(7, current % 8 + dx));
  const next = buttons[row * 8 + col];
  buttons[current].tabIndex = -1;
  next.tabIndex = 0;
  focusSquare = next.dataset.square;
  next.focus({ preventScroll: true });
});
$('promotion-dialog').addEventListener('close', () => {
  pendingPromotion = null;
  selected = null;
  renderBoard();
  $('board').querySelector(`[data-square="${focusSquare}"]`)?.focus({ preventScroll: true });
});
$('hints').addEventListener('change', renderBoard);
$('flip').addEventListener('click', () => {
  flipped = !flipped;
  save();
  render();
});
$('undo').addEventListener('click', () => {
  if (review) return;
  cancelComputer();
  game.undo();
  if (mode === 'computer' && game.turn() !== human && game.history().length) game.undo();
  selected = null;
  save();
  render();
  scheduleComputer();
});
$('new-game').addEventListener('click', () => {
  $('game-mode').value = mode;
  $('play-color').value = human;
  $('play-color').disabled = mode === 'local';
  $('difficulty').value = difficulty;
  $('difficulty-value').textContent = `${difficulty} / 100`;
  $('difficulty-field').hidden = mode === 'local';
  $('new-dialog').returnValue = '';
  $('new-dialog').showModal();
});
$('game-mode').addEventListener('change', () => {
  $('play-color').disabled = $('game-mode').value === 'local';
  $('difficulty-field').hidden = $('game-mode').value === 'local';
});
$('difficulty').addEventListener('input', () => {
  $('difficulty-value').textContent = `${$('difficulty').value} / 100`;
});
$('new-dialog').addEventListener('close', () => {
  if ($('new-dialog').returnValue !== 'start') return;
  cancelComputer();
  cancelPieceAnimation();
  renderedBoard = null;
  closeReview();
  game = new Chess();
  mode = $('game-mode').value;
  human = $('play-color').value;
  difficulty = Number($('difficulty').value);
  computerFailed = false;
  flipped = mode === 'computer' && human === 'b';
  selected = null;
  focusSquare = flipped ? 'e7' : 'e2';
  save();
  render();
  scheduleComputer();
});
$('engine-retry').addEventListener('click', scheduleComputer);

function activeFrames() {
  return review.line === 'variation' ? review.variation : review.actual;
}

function jumpToPosition(cursor) {
  const frames = activeFrames();
  const first = review.line === 'variation' ? review.result.index : 0;
  review.cursor = Math.max(first, Math.min(frames.length - 1, cursor));
  review.board = new Chess();
  for (const frame of frames.slice(1, review.cursor + 1)) review.board.move(moveFromUci(frame.uci));
  render();
}

function renderReview() {
  const frames = activeFrames();
  const first = review.line === 'variation' ? review.result.index : 0;
  const cursor = review.cursor;
  $('review-line').value = review.line;
  $('variation-option').disabled = !review.variation;
  $('review-first').disabled = $('review-back').disabled = cursor === first;
  $('review-last').disabled = $('review-next').disabled = cursor === frames.length - 1;
  $('review-position').textContent = `${cursor - first} / ${frames.length - 1 - first}`;
  $('review-analyze').disabled = review.busy;
  $('review-analyze').textContent = review.busy ? 'Analyzing…' : 'Analyze again';
  const fragment = document.createDocumentFragment();
  const initial = document.createElement('button');
  initial.type = 'button';
  initial.textContent = first ? 'Before the turn' : 'Starting board';
  initial.setAttribute('aria-current', cursor === first ? 'step' : 'false');
  initial.addEventListener('click', () => jumpToPosition(first));
  fragment.append(initial);
  for (let i = first + 1; i < frames.length; i++) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = moveLabel(i, frames[i].san);
    button.setAttribute('aria-current', cursor === i ? 'step' : 'false');
    button.addEventListener('click', () => jumpToPosition(i));
    fragment.append(button);
  }
  $('review-steps').replaceChildren(fragment);
}

function closeReview() {
  review?.analysis?.controller.abort();
  review?.analysis?.engine.dispose();
  review = null;
}

async function runAnalysis() {
  const session = review;
  session.analysis?.controller.abort();
  session.analysis?.engine.dispose();
  const task = { engine: new Engine(), controller: new AbortController() };
  session.analysis = task;
  session.busy = true;
  session.result = null;
  session.variation = null;
  session.line = 'actual';
  $('review-explanation').textContent = '';
  $('review-progress').textContent = 'Loading Stockfish and reviewing your latest turns first…';
  jumpToPosition(session.actual.length - 1);
  try {
    const result = await analyzeGame(game, $('review-color').value, task.engine, {
      signal: task.controller.signal,
      onProgress: (text) => {
        if (review === session && session.analysis === task) $('review-progress').textContent = text;
      }
    });
    if (review !== session || session.analysis !== task) return;
    session.result = result;
    if (result.kind === 'none') {
      $('review-progress').textContent = 'No clear missed winning chance found.';
      $('review-explanation').textContent = 'At this search depth, Stockfish did not find a different move improving your evaluation by at least one pawn. This does not prove that no winning line exists. You can still step through the game as played.';
    } else {
      session.variation = gameTimeline([...result.prefix, ...result.line]);
      session.line = 'variation';
      const recommended = session.variation[result.index + 1].san;
      $('review-progress').textContent = result.kind === 'winning' ? 'Latest missed winning chance found.' : 'No missed win found · A learning opportunity';
      $('review-explanation').textContent = `${moveLabel(result.index + 1, result.played)} was played. Try ${recommended} instead. From ${colorName($('review-color').value)}'s perspective, Stockfish evaluated the alternative as ${formatScore(result.before.score)}, versus ${formatScore(result.after.score)} after the actual move (search depth ${result.before.depth}). ${result.kind === 'winning' ? 'This was the latest turn found where an estimated winning advantage was lost.' : 'This is the largest improvement found, not a demonstrated winning line.'} Step forward to explore the suggested replies. The line may end before the game is decided.`;
      jumpToPosition(result.index);
    }
  } catch (error) {
    if (error.name === 'AbortError' || review !== session || session.analysis !== task) return;
    console.error('Game review failed:', error);
    $('review-progress').textContent = 'Analysis could not finish.';
    $('review-explanation').textContent = `${error.message} You can retry analysis or explore the game as played.`;
  } finally {
    task.engine.dispose();
    if (review === session && session.analysis === task) {
      session.busy = false;
      renderReview();
    }
  }
}

$('review-open').addEventListener('click', () => {
  if (!game.isGameOver()) return;
  const actual = gameTimeline(game.history());
  review = { actual, variation: null, line: 'actual', cursor: actual.length - 1, board: game, result: null, busy: false, analysis: null };
  selected = null;
  $('review-color').value = mode === 'computer' ? human : 'w';
  $('review-color').disabled = mode === 'computer';
  render();
  $('review-line').focus({ preventScroll: true });
  runAnalysis();
});
$('review-color').addEventListener('change', runAnalysis);
$('review-analyze').addEventListener('click', runAnalysis);
$('review-line').addEventListener('change', () => {
  review.line = $('review-line').value;
  jumpToPosition(review.line === 'variation' ? review.result.index : 0);
});
$('review-first').addEventListener('click', () => jumpToPosition(review.line === 'variation' ? review.result.index : 0));
$('review-back').addEventListener('click', () => jumpToPosition(review.cursor - 1));
$('review-next').addEventListener('click', () => jumpToPosition(review.cursor + 1));
$('review-last').addEventListener('click', () => jumpToPosition(activeFrames().length - 1));
$('review-close').addEventListener('click', () => {
  closeReview();
  render();
  $('review-open').focus({ preventScroll: true });
});
$('download').addEventListener('click', () => {
  const result = game.isCheckmate() ? (game.turn() === 'w' ? '0-1' : '1-0') : game.isDraw() ? '1/2-1/2' : '*';
  game.header('Event', 'Midnight Chess', 'Site', 'https://upasnarayan.github.io/midnight-chess/', 'White', mode === 'computer' && human === 'b' ? 'Midnight computer' : 'White player', 'Black', mode === 'computer' && human === 'w' ? 'Midnight computer' : 'Black player', 'Result', result);
  const url = URL.createObjectURL(new Blob([game.pgn()], { type: 'application/x-chess-pgn' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'midnight-chess.pgn';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

render();
scheduleComputer();
