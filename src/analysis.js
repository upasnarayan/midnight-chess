import { Chess } from './game.js';
import { uciMove, moveFromUci } from './engine.js';

export function relativeScore(score, turn, learner) {
  const sign = turn === learner ? 1 : -1;
  return { type: score.type, value: score.value * sign };
}

function scoreValue(score) {
  return score.type === 'mate'
    ? Math.sign(score.value) * (100000 - Math.min(Math.abs(score.value), 999) * 10)
    : score.value;
}

export function isMissedWin(before, after) {
  const a = scoreValue(before);
  const b = scoreValue(after);
  return a >= 200 && b < 200 && a - b >= 100;
}

export function formatScore(score) {
  if (score.type === 'mate') return score.value > 0 ? `mate in ${score.value}` : `opponent mate in ${Math.abs(score.value)}`;
  return `${score.value >= 0 ? '+' : ''}${(score.value / 100).toFixed(2)}`;
}

export function gameTimeline(moves) {
  const game = new Chess();
  const frames = [{ fen: game.fen(), san: null, uci: null, ply: 0 }];
  for (const move of moves) {
    const played = typeof move === 'string' && /^[a-h][1-8][a-h][1-8]/.test(move)
      ? game.move(moveFromUci(move))
      : game.move(move);
    frames.push({ fen: game.fen(), san: played.san, uci: uciMove(played), ply: frames.length });
  }
  return frames;
}

export function moveLabel(ply, san) {
  return `${Math.ceil(ply / 2)}${ply % 2 ? '.' : '...'} ${san}`;
}

function checkCancelled(signal) {
  if (signal?.aborted) throw new DOMException('Analysis cancelled', 'AbortError');
}

async function positionScore(moves, learner, engine, signal) {
  checkCancelled(signal);
  const board = new Chess();
  for (const move of moves) board.move(moveFromUci(move));
  if (board.isCheckmate()) {
    return { score: { type: 'cp', value: board.turn() === learner ? -100000 : 100000 }, pv: [], depth: 0 };
  }
  if (board.isDraw()) return { score: { type: 'cp', value: 0 }, pv: [], depth: 0 };
  const result = await engine.search(moves, { time: 250, depth: 18 });
  checkCancelled(signal);
  return { ...result, score: relativeScore(result.score, board.turn(), learner) };
}

export async function analyzeGame(game, learner, engine, { signal, onProgress = () => {} } = {}) {
  const played = game.history({ verbose: true });
  const moves = played.map(uciMove);
  const candidates = played.map((move, index) => ({ move, index })).filter(({ move }) => move.color === learner);
  let improvement = null;
  let result = null;
  let scanned = 0;
  for (const { move, index } of candidates.reverse()) {
    checkCancelled(signal);
    onProgress(`Reviewing ${moveLabel(index + 1, move.san)} · ${++scanned} of ${candidates.length} turns`);
    const before = await positionScore(moves.slice(0, index), learner, engine, signal);
    if (!before.pv.length || before.pv[0] === moves[index]) continue;
    const after = await positionScore(moves.slice(0, index + 1), learner, engine, signal);
    const loss = scoreValue(before.score) - scoreValue(after.score);
    const candidate = { index, played: move.san, before, after, loss };
    if (isMissedWin(before.score, after.score)) {
      result = { ...candidate, kind: 'winning' };
      break;
    }
    if (loss >= 100 && (!improvement || loss > improvement.loss)) improvement = candidate;
  }
  checkCancelled(signal);
  result ||= improvement ? { ...improvement, kind: 'improvement' } : { kind: 'none' };
  if (result.kind === 'none') return result;
  onProgress('Building your suggested continuation…');
  const line = [];
  const continuation = new Chess();
  for (const move of moves.slice(0, result.index)) continuation.move(moveFromUci(move));
  let pv = [...result.before.pv];
  for (let i = 0; i < 16 && !continuation.isGameOver(); i++) {
    checkCancelled(signal);
    if (!pv.length) {
      const next = await engine.search([...moves.slice(0, result.index), ...line], { time: 250, depth: 18 });
      checkCancelled(signal);
      pv = [...next.pv];
      if (!pv.length) throw new Error('Stockfish did not return a continuation.');
    }
    const uci = pv.shift();
    continuation.move(moveFromUci(uci));
    line.push(uci);
  }
  return { ...result, line, prefix: moves.slice(0, result.index), scanned };
}
