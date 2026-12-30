import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess, restoreGame, describeGame } from '../dist/game.js';

test('checkmate is described with the winning side', () => {
  const game = new Chess();
  for (const move of ['f3', 'e5', 'g4', 'Qh4#']) game.move(move);
  assert.equal(game.isCheckmate(), true);
  assert.equal(describeGame(game).title, 'Black wins!');
});

test('difficulty persists and old saved games receive a compatible default', () => {
  const data = { moves: ['e4'], mode: 'computer', human: 'b', flipped: true };
  assert.equal(restoreGame(data).difficulty, 35);
  assert.equal(restoreGame({ ...data, difficulty: 100 }).difficulty, 100);
  for (const difficulty of [0, 101, 2.5, '50']) {
    assert.throws(() => restoreGame({ ...data, difficulty }));
  }
});

test('saved games restore en passant rights, castling rights, and history', () => {
  const moves = ['e4', 'a6', 'e5', 'd5'];
  const restored = restoreGame({ moves, mode: 'local', human: 'w', flipped: true });
  assert.deepEqual(restored.game.history(), moves);
  assert.equal(restored.flipped, true);
  assert.ok(restored.game.moves({ square: 'e5' }).includes('exd6'));
  restored.game.move('exd6');
  assert.equal(restored.game.get('d5'), undefined);
  assert.equal(restored.game.get('d6').type, 'p');
});

test('illegal saved moves and invalid settings are rejected', () => {
  for (const data of [
    { moves: ['e5'], mode: 'local', human: 'w', flipped: false },
    { moves: [], mode: 'online', human: 'w', flipped: false },
    { moves: ['<script>'], mode: 'local', human: 'w', flipped: false },
    { moves: [], mode: 'local', human: 'x', flipped: false },
    null
  ]) assert.throws(() => restoreGame(data));
});

test('stalemate, repetition, and insufficient material have distinct statuses', () => {
  const stale = new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
  assert.equal(describeGame(stale).title, 'Draw by stalemate');
  const bare = new Chess('7k/8/6K1/8/8/8/8/8 w - - 0 1');
  assert.match(describeGame(bare).detail, /material/);
  const repeated = new Chess();
  for (const move of ['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8']) repeated.move(move);
  assert.equal(describeGame(repeated).title, 'Draw by repetition');
});

test('promotion offers all four options and castling moves both king and rook', () => {
  const promotion = new Chess('7k/P7/8/8/8/8/8/7K w - - 0 1');
  assert.deepEqual(promotion.moves({ square: 'a7', verbose: true }).map((move) => move.promotion).sort(), ['b', 'n', 'q', 'r']);
  const castling = new Chess();
  for (const move of ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'O-O']) castling.move(move);
  assert.equal(castling.get('g1').type, 'k');
  assert.equal(castling.get('f1').type, 'r');
});
