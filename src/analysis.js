import { Chess } from './game.js';
import { uciMove, moveFromUci } from './engine.js';

function checkCancelled(signal) {
  if (signal?.aborted) throw new DOMException('Analysis cancelled', 'AbortError');
}

function relativeScore(score, turn, learner) {
  return { type: score.type, value: score.value * (turn === learner ? 1 : -1) };
}

function scoreValue(score) {
  return score.type === 'mate'
    ? Math.sign(score.value) * (100000 - Math.min(Math.abs(score.value), 999) * 10)
    : score.value;
}

export function moveLabel(ply, san) {
  return `${Math.ceil(ply / 2)}${ply % 2 ? '.' : '...'} ${san}`;
}

export function positionBefore(game, index) {
  const history = game.history();
  if (!Number.isInteger(index) || index < 0 || index >= history.length) throw new RangeError('Invalid reset position');
  const position = new Chess();
  for (const move of history.slice(0, index)) position.move(move);
  return position;
}

export async function suggestMove(game, engine, { signal } = {}) {
  checkCancelled(signal);
  if (game.isGameOver()) throw new Error('This game is over. Reset a previous mistake or start a new game.');
  const result = await engine.search(game.history({ verbose: true }).map(uciMove), { skill: 20, time: 1000, depth: 20 });
  checkCancelled(signal);
  const position = new Chess(game.fen());
  const move = position.move(moveFromUci(result.move));
  return { from: move.from, to: move.to, promotion: move.promotion, san: move.san, depth: result.depth };
}

async function evaluatePosition(moves, learner, engine, signal) {
  checkCancelled(signal);
  const position = new Chess();
  for (const move of moves) position.move(moveFromUci(move));
  if (position.isCheckmate()) return { score: { type: 'cp', value: position.turn() === learner ? -100000 : 100000 } };
  if (position.isDraw()) return { score: { type: 'cp', value: 0 } };
  const result = await engine.search(moves, { skill: 20, time: 300, depth: 18 });
  checkCancelled(signal);
  const move = position.move(moveFromUci(result.move));
  return { score: relativeScore(result.score, move.color, learner), move: result.move, san: move.san };
}

export async function findLastMistake(game, learner, engine, { signal, onProgress = () => {} } = {}) {
  if (!['w', 'b'].includes(learner)) throw new Error('Choose a side to reset');
  const played = game.history({ verbose: true });
  const moves = played.map(uciMove);
  for (let index = played.length - 1; index >= 0; index--) {
    checkCancelled(signal);
    if (played[index].color !== learner) continue;
    onProgress(`Checking ${moveLabel(index + 1, played[index].san)}…`);
    const before = await evaluatePosition(moves.slice(0, index), learner, engine, signal);
    if (!before.move || before.move === moves[index]) continue;
    const after = await evaluatePosition(moves.slice(0, index + 1), learner, engine, signal);
    if (before.score.type === 'mate' && after.score.type === 'mate' &&
        Math.sign(before.score.value) === Math.sign(after.score.value)) continue;
    if (scoreValue(before.score) - scoreValue(after.score) >= 100) {
      return { index, played: played[index].san, suggested: before.san, move: before.move };
    }
  }
  return null;
}
