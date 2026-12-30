import { Chess } from './chess.js';

export { Chess };

export function restoreGame(data) {
  const difficulty = data?.difficulty ?? 35;
  if (!data || !['computer', 'local'].includes(data.mode) || !['w', 'b'].includes(data.human) || typeof data.flipped !== 'boolean' || !Number.isInteger(difficulty) || difficulty < 1 || difficulty > 100 || !Array.isArray(data.moves) || data.moves.length > 20000) {
    throw new Error('Invalid saved game');
  }
  const game = new Chess();
  for (const move of data.moves) {
    if (typeof move !== 'string' || move.length > 16) throw new Error('Invalid saved move');
    game.move(move);
  }
  return { game, mode: data.mode, human: data.human, flipped: data.flipped, difficulty };
}

export function describeGame(game) {
  const turn = game.turn() === 'w' ? 'White' : 'Black';
  if (game.isCheckmate()) return { title: `${turn === 'White' ? 'Black' : 'White'} wins!`, detail: 'Checkmate. A game well played.' };
  if (game.isStalemate()) return { title: 'Draw by stalemate', detail: 'No legal moves, but the king is safe.' };
  if (game.isThreefoldRepetition()) return { title: 'Draw by repetition', detail: 'The same position appeared three times.' };
  if (game.isInsufficientMaterial()) return { title: 'Draw', detail: 'Not enough material for checkmate.' };
  if (game.isDrawByFiftyMoves()) return { title: 'Draw · Fifty-move rule', detail: 'Fifty moves without a pawn move or capture.' };
  return { title: `${turn} to move${game.isCheck() ? ' · Check!' : ''}`, detail: game.isCheck() ? 'Your king needs a little attention.' : game.history().length ? 'Take your time. Find your next move.' : 'A fresh board. A world of possibilities.' };
}
