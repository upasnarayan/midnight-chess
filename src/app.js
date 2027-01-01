import { Chess, restoreGame, describeGame, latestMoves, animationPieces, undoAnimationFrames } from './game.js';
import { pieceSVG, pieceNames } from './pieces.js';
import { Engine, defaultEngineSettings, defaultSettingsFor, engineNames, validateEngineSettings, uciMove, moveFromUci } from './engine.js';
import { suggestMove, findLastMistake, positionBefore, moveLabel, defaultSuggestionSettings, validateSuggestionSettings } from './analysis.js';
import { initializeTheme } from './theme.js';

const $ = (id) => document.getElementById(id);
const storageKey = 'midnight-chess-v1';
const suggestionStorageKey = 'midnight-chess-suggestions-v1';
let suggestionSettings = { ...defaultSuggestionSettings };
let game = new Chess();
let mode = 'computer';
let human = 'w';
let engineType = 'stockfish';
let engineSettings = { ...defaultEngineSettings };
let flipped = false;
let selected = null;
let pendingPromotion = null;
let computerTimer = null;
let storageFailed = false;
let thinking = false;
let computerFailed = false;
let computerGeneration = 0;
let playEngine;
let assistance = null;
let suggestion = null;
let pendingReset = null;
let focusSquare = 'e2';
let renderedBoard = null;
let cancelPieceAnimation = () => {};
let boardPlaybackGeneration = 0;
let undoPlaybackActive = false;
let boardFlipActive = false;
let boardAnimation = Promise.resolve();
const files = 'abcdefgh';
const colorName = (color) => color === 'w' ? 'White' : 'Black';

function notify(message, kind = 'general') {
  $('notice').textContent = message;
  $('notice').dataset.kind = kind;
  $('notice').hidden = false;
}

initializeTheme(notify);

for (const button of document.querySelectorAll('[data-close-dialog]')) {
  button.addEventListener('click', () => button.closest('dialog').close('cancel'));
}

try {
  const saved = localStorage.getItem(suggestionStorageKey);
  if (saved !== null) suggestionSettings = validateSuggestionSettings(JSON.parse(saved));
} catch (error) {
  console.warn('Unable to restore suggestion settings:', error);
  notify('Your suggestion settings could not be loaded. Using the default 600 ms and depth 20.', 'suggestion-settings');
}

try {
  const saved = localStorage.getItem(storageKey);
  if (saved) ({ game, mode, human, flipped, engineType, engineSettings } = restoreGame(JSON.parse(saved)));
} catch (error) {
  console.warn('Unable to restore the saved chess game:', error);
  notify('Your saved game could not be loaded. The board has been reset. Playing a move, flipping the board, or starting a new game will replace the old save.');
}
playEngine = new Engine(undefined, engineType);

function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify({ mode, human, flipped, engineType, engineSettings, moves: game.history() }));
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

function clearEngineNotice() {
  if ($('notice').dataset.kind === 'engine') $('notice').hidden = true;
}

function renderBoard({ position = game, animate = true, playback = null } = {}) {
  const shown = position;
  const board = $('board');
  if (playback === null) {
    boardPlaybackGeneration++;
    undoPlaybackActive = false;
    board.removeAttribute('aria-busy');
  }
  const hadFocus = board.contains(document.activeElement);
  const active = hadFocus ? document.activeElement.dataset.square : focusSquare;
  const ranks = flipped ? [1, 2, 3, 4, 5, 6, 7, 8] : [8, 7, 6, 5, 4, 3, 2, 1];
  const orderedFiles = flipped ? [...files].reverse() : [...files];
  const legal = selected ? shown.moves({ square: selected, verbose: true }) : [];
  const history = shown.history({ verbose: true });
  const last = history.at(-1);
  const latest = latestMoves(history);
  const fen = shown.fen();
  const key = `${fen}|${history.map((move) => move.lan).join(',')}|${selected}|${focusSquare}|${flipped}|${$('hints').checked}|${suggestion?.from}|${suggestion?.to}`;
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
      button.dataset.square = square;
      button.tabIndex = square === active ? 0 : -1;
      const trail = [last, latest.w, latest.b].find((move) => move && [move.from, move.to].includes(square));
      button.setAttribute('aria-label', `${square}${piece ? `, ${colorName(piece.color)} ${pieceNames[piece.type]}` : ', empty'}${destination ? ', legal destination' : ''}${trail ? `, ${colorName(trail.color)}'s last move ${trail.from} to ${trail.to}` : ''}`);
      button.setAttribute('aria-pressed', String(selected === square));
      if (trail) {
        button.classList.add(`last-${trail.color}`);
        if (square === trail.to) button.classList.add('last-destination');
      }
      if (suggestion && [suggestion.from, suggestion.to].includes(square)) {
        button.classList.add('suggested-square');
        button.setAttribute('aria-description', `Suggested move ${suggestion.from} to ${suggestion.to}: ${suggestion.san}`);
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
  if (animate && previous && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    if (previous.flipped !== flipped) {
      if (previous.fen === fen) animateBoardFlip();
      return;
    }
    const forward = last?.before === previous.fen;
    const backward = previous.last?.before === fen && previous.last.after === previous.fen;
    if (forward || backward) animatePieces(animationPieces(forward ? last : previous.last, backward));
  }
}

function animatePieces(pieces) {
  const frame = document.querySelector('.board-frame');
  const origin = frame.getBoundingClientRect();
  const cleanups = [];
  let settle;
  const completed = new Promise((resolve) => { settle = resolve; });
  boardAnimation = completed;
  let remaining = pieces.length;
  for (const piece of pieces) {
    const from = $('board').querySelector(`[data-square="${piece.from}"]`).getBoundingClientRect();
    const destination = $('board').querySelector(`[data-square="${piece.to}"]`);
    const to = destination.getBoundingClientRect();
    const targetPiece = destination.querySelector('.piece');
    const moving = document.createElement('span');
    moving.className = 'moving-piece';
    moving.dataset.from = piece.from;
    moving.dataset.to = piece.to;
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
    animation.addEventListener('finish', () => { if (--remaining === 0) settle(true); }, { once: true });
    animation.addEventListener('cancel', () => settle(false), { once: true });
    cleanups.push(() => { animation.cancel(); cleanup(); });
  }
  cancelPieceAnimation = () => {
    for (const cleanup of cleanups) cleanup();
    settle(false);
    cancelPieceAnimation = () => {};
  };
  return completed;
}

function animateBoardFlip() {
  const board = $('board');
  boardFlipActive = true;
  const timing = { duration: 480, easing: 'cubic-bezier(.25,.7,.25,1)' };
  const animations = [board.animate([{ transform: 'rotate(180deg)' }, { transform: 'rotate(0)' }], timing)];
  boardAnimation = new Promise((resolve) => {
    animations[0].addEventListener('finish', resolve, { once: true });
    animations[0].addEventListener('cancel', resolve, { once: true });
  });
  for (const piece of board.querySelectorAll('.piece')) {
    animations.push(piece.animate([{ transform: 'rotate(-180deg)' }, { transform: 'rotate(0)' }], timing));
  }
  for (const label of board.querySelectorAll('.file-label, .rank-label')) {
    animations.push(label.animate([{ opacity: 0 }, { opacity: 0 }], timing));
  }
  animations[0].addEventListener('finish', () => { boardFlipActive = false; }, { once: true });
  cancelPieceAnimation = () => {
    for (const animation of animations) animation.cancel();
    boardFlipActive = false;
    cancelPieceAnimation = () => {};
  };
}

function finishBoardPlayback() {
  cancelPieceAnimation();
  renderBoard({ animate: false });
}
async function waitForBoardAnimation() {
  let current;
  do {
    current = boardAnimation;
    await current;
  } while (current !== boardAnimation);
}
window.addEventListener('resize', finishBoardPlayback);
matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', finishBoardPlayback);

function renderHistory() {
  const moves = game.history();
  const container = $('history');
  if (moves.length === 0) {
    container.innerHTML = '<div class="empty-history"><span aria-hidden="true">♞</span><strong>No moves yet.</strong><p>Moves will appear here.</p></div>';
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
  $('undo').disabled = moves.length === 0 || (mode === 'computer' && human === 'b' && moves.length === 1);
}

function renderPlayers() {
  const topColor = flipped ? 'w' : 'b';
  const history = game.history({ verbose: true });
  const latest = latestMoves(history);
  for (const [position, color] of [['top', topColor], ['bottom', topColor === 'w' ? 'b' : 'w']]) {
    const computer = mode === 'computer' && color !== human;
    $(`${position}-name`).textContent = mode === 'local' ? `${colorName(color)} player` : computer ? `${engineNames[engineType]} computer` : 'You';
    const strength = engineType === 'lozza' ? `Depth ${engineSettings.depth}`
      : engineSettings.limitStrength ? `UCI_Elo ${engineSettings.elo}` : `Skill Level ${engineSettings.skill}`;
    $(`${position}-detail`).textContent = `${colorName(color)} pieces${computer ? ` · ${strength}` : ''}`;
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
  renderHistory();
  renderPlayers();
  const shown = game;
  const status = describeGame(shown, { mode, human });
  const last = game.history({ verbose: true }).at(-1);
  const title = status.result ? status.title : thinking ? 'Computer is thinking…' : mode === 'computer' && last && last.color !== human
    ? `${colorName(last.color)} played ${last.san}. ${status.title}` : status.title;
  $('turn-panel').classList.toggle('result-banner', Boolean(status.result));
  if ($('status').textContent !== title) $('status').textContent = title;
  const detail = !status.result && thinking ? `${engineNames[engineType]} · ${engineSettings.time} ms per move` : status.detail;
  if ($('status-detail').textContent !== detail) $('status-detail').textContent = detail;
  $('turn-piece').textContent = status.result === 'draw' ? '=' : status.result ? '♚' : shown.turn() === 'w' ? '♙' : '♟';
  $('turn-dot').hidden = shown.isGameOver();
  $('mode-badge').textContent = mode === 'computer' ? 'VS COMPUTER' : 'LOCAL TWO-PLAYER';
  $('engine-retry').hidden = !computerFailed;
  $('suggest-move').disabled = Boolean(assistance) || game.isGameOver() || isComputerTurn() || Boolean(pendingPromotion);
  $('suggestion-settings').disabled = Boolean(assistance);
  $('suggestion-limits').textContent = `${suggestionSettings.time} ms · Depth ${suggestionSettings.depth}`;
  const learner = mode === 'computer' ? human : $('coach-color').value;
  $('reset-good').disabled = Boolean(assistance) || thinking || !game.history({ verbose: true }).some((move) => move.color === learner);
  $('coach-cancel').hidden = !assistance;
  $('coach-color').disabled = mode === 'computer' || Boolean(assistance);
  $('coach-side').hidden = mode !== 'local';
  renderBoard();
}

function cancelComputer() {
  computerGeneration++;
  clearTimeout(computerTimer);
  computerTimer = null;
  if (playEngine.busy) {
    playEngine.dispose();
    playEngine = new Engine(undefined, engineType);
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
      const result = await playEngine.search(game.history({ verbose: true }).map(uciMove), engineSettings);
      if (generation !== computerGeneration) return;
      await waitForBoardAnimation();
      if (generation !== computerGeneration) return;
      cancelAssistance();
      game.move(moveFromUci(result.move));
      thinking = false;
      save();
      clearEngineNotice();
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
  cancelAssistance();
  game.move(move);
  selected = null;
  pendingPromotion = null;
  save();
  render();
  scheduleComputer();
}

function selectSquare(square) {
  if (boardFlipActive || undoPlaybackActive || game.isGameOver() || isComputerTurn() || pendingPromotion) return;
  focusSquare = square;
  if (selected === square) {
    selected = null;
  } else if (selected) {
    const options = game.moves({ square: selected, verbose: true }).filter((move) => move.to === square);
    if (options.length) {
      if (options.some((move) => move.promotion)) {
        cancelAssistance();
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
        render();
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
    render();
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
  render();
  $('board').querySelector(`[data-square="${focusSquare}"]`)?.focus({ preventScroll: true });
});
$('promotion-cancel').addEventListener('click', () => $('promotion-dialog').close());
$('hints').addEventListener('change', renderBoard);
$('flip').addEventListener('click', () => {
  flipped = !flipped;
  save();
  render();
});
$('undo').addEventListener('click', async () => {
  cancelAssistance();
  cancelComputer();
  computerFailed = false;
  clearEngineNotice();
  const history = game.history();
  game.undo();
  if (mode === 'computer' && game.turn() !== human && game.history().length) game.undo();
  selected = null;
  save();
  cancelPieceAnimation();
  renderedBoard = null;
  render();
  scheduleComputer();
  if (!history.length || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const frames = undoAnimationFrames(history, history.length - game.history().length);
  const generation = ++boardPlaybackGeneration;
  undoPlaybackActive = true;
  $('board').setAttribute('aria-busy', 'true');
  for (const frame of frames) {
    if (generation !== boardPlaybackGeneration) return;
    const position = new Chess();
    for (const move of frame.moves) position.move(move);
    renderBoard({ position, animate: false, playback: generation });
    const completed = await animatePieces(frame.pieces);
    if (!completed || generation !== boardPlaybackGeneration) return;
  }
  renderBoard({ animate: false });
});
$('new-game').addEventListener('click', () => {
  if (assistance) {
    cancelAssistance('Search cancelled. Your game has not changed.');
    render();
  }
  $('game-mode').value = mode;
  $('play-color').value = human;
  $('play-color').disabled = mode === 'local';
  $('opponent-engine').value = engineType;
  const stockfish = engineType === 'stockfish' ? engineSettings : defaultSettingsFor('stockfish');
  const lozza = engineType === 'lozza' ? engineSettings : defaultSettingsFor('lozza');
  $('engine-skill').value = 0;
  $('engine-skill-slider').value = 0;
  $('engine-time').value = stockfish.time;
  $('engine-limit').checked = false;
  $('engine-elo').value = stockfish.elo;
  $('lozza-depth').value = lozza.depth;
  $('lozza-time').value = lozza.time;
  $('engine-preset').value = 'default';
  $('settings-error').hidden = true;
  updateEngineFields();
  $('new-dialog').returnValue = '';
  $('new-dialog').showModal();
});
$('game-mode').addEventListener('change', () => {
  $('play-color').disabled = $('game-mode').value === 'local';
  updateEngineFields();
});
function updateEngineFields() {
  const local = $('game-mode').value === 'local';
  const advanced = !local && $('engine-preset').value === 'advanced';
  const lozza = $('opponent-engine').value === 'lozza';
  const stockfishAdvanced = advanced && !lozza;
  $('engine-fields').hidden = local;
  $('opponent-engine').disabled = local;
  $('engine-preset').disabled = local;
  $('engine-preset').options[1].textContent = `Advanced · ${lozza ? 'Lozza' : 'Stockfish'} options`;
  $('stockfish-options').hidden = !stockfishAdvanced;
  $('stockfish-skill-controls').hidden = lozza;
  $('engine-skill-slider').disabled = local || lozza || (advanced && $('engine-limit').checked);
  $('engine-skill-value').value = $('engine-skill-slider').value;
  $('lozza-options').hidden = !advanced || !lozza;
  $('default-description').hidden = advanced;
  $('default-description').textContent = lozza
    ? 'Uses Lozza depth 2 with a 600 ms limit. Experimental, with no calibrated Elo target.'
    : 'Uses native Stockfish Skill Level with 600 ms per move. Level 0 can still be challenging. Levels are not guaranteed Elo ratings.';
  $('engine-limit').disabled = !stockfishAdvanced;
  $('engine-time').disabled = !stockfishAdvanced;
  $('engine-skill').disabled = !stockfishAdvanced || $('engine-limit').checked;
  $('engine-elo').disabled = !stockfishAdvanced || !$('engine-limit').checked;
  $('lozza-depth').disabled = !advanced || !lozza;
  $('lozza-time').disabled = !advanced || !lozza;
}
$('opponent-engine').addEventListener('change', updateEngineFields);
$('engine-limit').addEventListener('change', updateEngineFields);
$('engine-preset').addEventListener('change', () => {
  if ($('engine-preset').value === 'default') {
    $('engine-skill').value = 0;
    $('engine-skill-slider').value = 0;
    $('engine-limit').checked = false;
  }
  updateEngineFields();
});
$('engine-skill-slider').addEventListener('input', () => {
  $('engine-skill').value = $('engine-skill-slider').value;
  $('engine-skill-value').value = $('engine-skill-slider').value;
});
$('engine-skill').addEventListener('input', () => {
  if ($('engine-skill').checkValidity()) {
    $('engine-skill-slider').value = $('engine-skill').value;
    $('engine-skill-value').value = $('engine-skill').value;
  }
});
function readEngineSettings() {
  if ($('game-mode').value === 'local') return { ...engineSettings };
  const type = $('opponent-engine').value;
  if ($('engine-preset').value === 'default') return type === 'stockfish'
    ? validateEngineSettings({ ...defaultEngineSettings, skill: Number($('engine-skill-slider').value) })
    : { ...defaultSettingsFor(type) };
  if (type === 'lozza') return validateEngineSettings({
    depth: Number($('lozza-depth').value), time: Number($('lozza-time').value)
  }, type);
  const limitStrength = $('engine-limit').checked;
  const stockfish = engineType === 'stockfish' ? engineSettings : defaultSettingsFor('stockfish');
  return validateEngineSettings({
    skill: limitStrength ? stockfish.skill : Number($('engine-skill').value),
    time: Number($('engine-time').value),
    limitStrength,
    elo: limitStrength ? Number($('engine-elo').value) : stockfish.elo
  });
}
$('new-form').addEventListener('submit', (event) => {
  if (event.submitter?.value !== 'start') return;
  try {
    readEngineSettings();
  } catch (error) {
    event.preventDefault();
    console.error('Invalid game settings:', error);
    $('settings-error').textContent = $('opponent-engine').value === 'lozza'
      ? error.message : 'Use Skill Level 0–20, UCI_Elo 1320–3190, and a search time of 100–5000 ms.';
    $('settings-error').hidden = false;
  }
});
$('new-dialog').addEventListener('close', () => {
  if ($('new-dialog').returnValue !== 'start') return;
  cancelComputer();
  cancelPieceAnimation();
  renderedBoard = null;
  cancelAssistance();
  game = new Chess();
  mode = $('game-mode').value;
  human = $('play-color').value;
  $('coach-color').value = mode === 'computer' ? human : 'w';
  engineSettings = readEngineSettings();
  if (mode === 'computer') engineType = $('opponent-engine').value;
  playEngine.dispose();
  playEngine = new Engine(undefined, engineType);
  computerFailed = false;
  clearEngineNotice();
  flipped = mode === 'computer' && human === 'b';
  selected = null;
  focusSquare = flipped ? 'e7' : 'e2';
  save();
  render();
  scheduleComputer();
});
$('engine-retry').addEventListener('click', scheduleComputer);

function updateSuggestionFields() {
  const advanced = $('suggestion-preset').value === 'advanced';
  $('suggestion-options').hidden = !advanced;
  $('suggestion-time').disabled = !advanced;
  $('suggestion-depth').disabled = !advanced;
}

function readSuggestionSettings() {
  return $('suggestion-preset').value === 'default' ? { ...defaultSuggestionSettings } : validateSuggestionSettings({
    time: Number($('suggestion-time').value),
    depth: Number($('suggestion-depth').value)
  });
}

$('suggestion-settings').addEventListener('click', () => {
  if (assistance) return;
  $('suggestion-time').value = suggestionSettings.time;
  $('suggestion-depth').value = suggestionSettings.depth;
  $('suggestion-preset').value = suggestionSettings.time === defaultSuggestionSettings.time &&
    suggestionSettings.depth === defaultSuggestionSettings.depth ? 'default' : 'advanced';
  $('suggestion-settings-error').hidden = true;
  updateSuggestionFields();
  $('suggestion-dialog').returnValue = '';
  $('suggestion-dialog').showModal();
});
$('suggestion-preset').addEventListener('change', updateSuggestionFields);
$('suggestion-form').addEventListener('submit', (event) => {
  if (event.submitter?.value !== 'apply') return;
  try {
    readSuggestionSettings();
  } catch (error) {
    event.preventDefault();
    console.error('Invalid suggestion settings:', error);
    $('suggestion-settings-error').textContent = error.message;
    $('suggestion-settings-error').hidden = false;
  }
});
$('suggestion-dialog').addEventListener('close', () => {
  if ($('suggestion-dialog').returnValue !== 'apply') return;
  suggestionSettings = readSuggestionSettings();
  try {
    localStorage.setItem(suggestionStorageKey, JSON.stringify(suggestionSettings));
    if ($('notice').dataset.kind === 'suggestion-settings') $('notice').hidden = true;
  } catch (error) {
    console.warn('Unable to save suggestion settings:', error);
    notify('This browser could not save your suggestion settings. They will apply until you reload.', 'suggestion-settings');
  }
  render();
});

function cancelAssistance(message = 'Select Suggest move for a Stockfish recommendation.') {
  assistance?.controller.abort();
  assistance?.engine.dispose();
  assistance = null;
  suggestion = null;
  pendingReset = null;
  $('coach-message').textContent = message;
}

async function requestAssistance(kind) {
  if (assistance || thinking || (kind === 'hint' && (game.isGameOver() || isComputerTurn()))) return;
  const task = { engine: new Engine(), controller: new AbortController(), fen: game.fen(), kind };
  assistance = task;
  suggestion = null;
  selected = null;
  const learner = mode === 'computer' ? human : $('coach-color').value;
  $('coach-message').textContent = kind === 'hint'
    ? `Finding a move with up to ${suggestionSettings.time} ms of calculation…` : 'Looking for your most recent significant mistake…';
  render();
  $('coach-cancel').focus({ preventScroll: true });
  try {
    const options = {
      signal: task.controller.signal,
      settings: suggestionSettings,
      onProgress: (text) => {
        if (assistance === task) $('coach-message').textContent = text;
      }
    };
    const result = kind === 'hint'
      ? await suggestMove(game, task.engine, options)
      : await findLastMistake(game, learner, task.engine, options);
    if (assistance !== task || task.fen !== game.fen()) return;
    if (kind === 'hint') {
      suggestion = result;
      $('coach-message').textContent = `${colorName(game.turn())}: try ${result.san} (${result.from} → ${result.to}). Stockfish's best move found at depth ${result.depth}; play it yourself or choose another.`;
      focusSquare = result.from;
    } else if (result) {
      if (document.querySelector('dialog[open]')) {
        $('coach-message').textContent = 'Close the dialog before resetting. Your game has not changed.';
        return;
      }
      pendingReset = { ...result, fen: task.fen };
      $('reset-summary').textContent = `Return to just before ${moveLabel(result.index + 1, result.played)}. Stockfish preferred ${result.suggested}. You'll be able to play a different move from that position.`;
      $('reset-dialog').returnValue = '';
      $('reset-dialog').showModal();
      $('coach-message').textContent = `A retry is available before ${moveLabel(result.index + 1, result.played)}. Confirm to return there.`;
    } else {
      $('coach-message').textContent = 'No significant mistake found at this search depth. Your game has not changed.';
    }
  } catch (error) {
    if (error.name === 'AbortError' || assistance !== task) return;
    console.error('Move assistance failed:', error);
    $('coach-message').textContent = `${error.message} Your game has not changed. You can retry.`;
  } finally {
    task.engine.dispose();
    if (assistance === task) {
      const restoreFocus = document.activeElement === $('coach-cancel');
      assistance = null;
      render();
      if (restoreFocus && !document.querySelector('dialog[open]')) {
        $(kind === 'hint' ? 'suggest-move' : 'reset-good').focus({ preventScroll: true });
      }
    }
  }
}

$('suggest-move').addEventListener('click', () => requestAssistance('hint'));
$('reset-good').addEventListener('click', () => requestAssistance('reset'));
$('coach-cancel').addEventListener('click', () => {
  const control = $(assistance?.kind === 'reset' ? 'reset-good' : 'suggest-move');
  cancelAssistance('Search cancelled. Your game has not changed.');
  render();
  if (!control.disabled) control.focus({ preventScroll: true });
});
$('coach-color').addEventListener('change', () => {
  cancelAssistance();
  render();
});
$('reset-dialog').addEventListener('close', () => {
  const reset = pendingReset;
  pendingReset = null;
  if ($('reset-dialog').returnValue !== 'reset' || !reset || reset.fen !== game.fen()) {
    $('coach-message').textContent = 'Reset cancelled. Your game has not changed.';
    return;
  }
  cancelComputer();
  cancelAssistance();
  cancelPieceAnimation();
  renderedBoard = null;
  game = positionBefore(game, reset.index);
  const recommended = moveFromUci(reset.move);
  suggestion = { ...recommended, san: reset.suggested };
  selected = null;
  computerFailed = false;
  clearEngineNotice();
  focusSquare = recommended.from;
  save();
  $('coach-message').textContent = `Back before ${moveLabel(reset.index + 1, reset.played)}. Try ${reset.suggested} instead, or make your own move.`;
  render();
  $('board').querySelector(`[data-square="${focusSquare}"]`)?.focus({ preventScroll: true });
});
$('download').addEventListener('click', () => {
  const result = game.isCheckmate() ? (game.turn() === 'w' ? '0-1' : '1-0') : game.isDraw() ? '1/2-1/2' : '*';
  game.header('Event', 'Midnight Chess', 'Site', 'https://upasnarayan.github.io/midnight-chess/', 'White', mode === 'computer' && human === 'b' ? engineNames[engineType] : 'White player', 'Black', mode === 'computer' && human === 'w' ? engineNames[engineType] : 'Black player', 'Result', result);
  const url = URL.createObjectURL(new Blob([game.pgn()], { type: 'application/x-chess-pgn' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'midnight-chess.pgn';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

$('coach-color').value = mode === 'computer' ? human : 'w';
render();
scheduleComputer();
