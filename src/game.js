import { Chess } from './chess.js';
import { defaultSettingsFor, validateEngineSettings } from './engine.js';

export { Chess };

export function latestMoves(history) {
  const latest = { w: null, b: null };
  for (let i = history.length - 1; i >= 0; i--) {
    const move = history[i];
    latest[move.color] ||= move;
    if (latest.w && latest.b) break;
  }
  return latest;
}

export function animationPieces(move, reverse = false) {
  const pieces = [{
    from: move.from, to: move.to, type: reverse && move.promotion ? move.promotion : move.piece, color: move.color
  }];
  const rank = move.from[1];
  if (move.flags.includes('k')) pieces.push({ from: `h${rank}`, to: `f${rank}`, type: 'r', color: move.color });
  if (move.flags.includes('q')) pieces.push({ from: `a${rank}`, to: `d${rank}`, type: 'r', color: move.color });
  return reverse ? pieces.map((piece) => ({ ...piece, from: piece.to, to: piece.from })) : pieces;
}

export function undoAnimationFrames(history, plies) {
  if (!Number.isInteger(plies) || plies < 1 || plies > history.length) throw new RangeError('Invalid undo animation length');
  const position = new Chess();
  for (const move of history) position.move(move);
  return Array.from({ length: plies }, () => {
    const move = position.undo();
    return { moves: position.history(), pieces: animationPieces(move, true) };
  });
}

export function restoreGame(data) {
  if (!data || !['computer', 'local'].includes(data.mode) || !['w', 'b'].includes(data.human) || typeof data.flipped !== 'boolean' || !Array.isArray(data.moves) || data.moves.length > 20000) {
    throw new Error('Invalid saved game');
  }
  const engineType = data.engineType === undefined ? 'stockfish' : data.engineType;
  let settings = { ...defaultSettingsFor(engineType) };
  if (data.engineSettings !== undefined) {
    settings = validateEngineSettings(data.engineSettings, engineType);
  } else if (data.difficulty !== undefined) {
    if (engineType !== 'stockfish' || !Number.isInteger(data.difficulty) || data.difficulty < 1 || data.difficulty > 100) throw new Error('Invalid legacy difficulty');
    settings.skill = Math.round((data.difficulty - 1) * 20 / 99);
    settings.time = Math.round(100 + (data.difficulty - 1) * 1400 / 99);
    settings.limitStrength = false;
  }
  const game = new Chess();
  for (const move of data.moves) {
    if (typeof move !== 'string' || move.length > 16) throw new Error('Invalid saved move');
    game.move(move);
  }
  return { game, mode: data.mode, human: data.human, flipped: data.flipped, engineType, engineSettings: settings };
}

export function describeGame(game, { mode = 'local', human = 'w' } = {}) {
  const turn = game.turn() === 'w' ? 'White' : 'Black';
  if (game.isCheckmate()) {
    const winner = game.turn() === 'w' ? 'b' : 'w';
    const winnerName = winner === 'w' ? 'White' : 'Black';
    return {
      title: mode === 'computer' ? (winner === human ? 'You won!' : 'You lost!') : `${winnerName} wins!`,
      detail: `Checkmate · ${winnerName} wins.`,
      result: 'checkmate'
    };
  }
  if (game.isStalemate()) return { title: 'Draw by stalemate', detail: 'No legal moves, but the king is safe.', result: 'draw' };
  if (game.isThreefoldRepetition()) return { title: 'Draw by repetition', detail: 'The same position appeared three times.', result: 'draw' };
  if (game.isInsufficientMaterial()) return { title: 'Draw · Insufficient material', detail: 'Not enough material for checkmate.', result: 'draw' };
  if (game.isDrawByFiftyMoves()) return { title: 'Draw · Fifty-move rule', detail: 'Fifty moves without a pawn move or capture.', result: 'draw' };
  return { title: `${turn} to move${game.isCheck() ? ' · Check!' : ''}`, detail: game.isCheck() ? `${turn} is in check.` : 'Select a piece to move.', result: null };
}
