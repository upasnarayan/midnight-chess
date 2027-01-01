import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess, restoreGame, describeGame, latestMoves, animationPieces, undoAnimationFrames } from '../dist/game.js';

test('checkmate names the local winner and the result for either human color', () => {
  for (const [moves, winner] of [
    [['f3', 'e5', 'g4', 'Qh4#'], 'b'],
    [['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#'], 'w']
  ]) {
    const game = new Chess();
    for (const move of moves) game.move(move);
    const winnerName = winner === 'w' ? 'White' : 'Black';
    assert.equal(describeGame(game).title, `${winnerName} wins!`);
    for (const human of ['w', 'b']) {
      assert.deepEqual(describeGame(game, { mode: 'computer', human }), {
        title: human === winner ? 'You won!' : 'You lost!',
        detail: `Checkmate · ${winnerName} wins.`,
        result: 'checkmate'
      });
    }
    game.undo();
    assert.equal(describeGame(game).result, null);
    assert.match(describeGame(game).title, /to move/);
    game.reset();
    assert.equal(describeGame(game).result, null);
    assert.equal(describeGame(game).title, 'White to move');
  }
});

test('native engine settings persist and legacy difficulty saves migrate without changing strength', () => {
  const data = { moves: ['e4'], mode: 'computer', human: 'b', flipped: true };
  assert.equal(restoreGame(data).engineSettings.skill, 0);
  assert.equal(restoreGame(data).engineType, 'stockfish');
  assert.equal(restoreGame(data).engineSettings.limitStrength, false);
  assert.equal(restoreGame({ ...data, difficulty: 100 }).engineSettings.skill, 20);
  assert.equal(restoreGame({ ...data, difficulty: 1 }).engineSettings.time, 100);
  assert.equal(restoreGame({ ...data, difficulty: 1 }).engineSettings.limitStrength, false);
  const settings = { skill: 3, limitStrength: true, elo: 1500, time: 750 };
  assert.deepEqual(restoreGame({ ...data, engineSettings: settings }).engineSettings, settings);
  assert.equal(restoreGame({ ...data, engineSettings: settings }).engineSettings.limitStrength, true);
  assert.throws(() => restoreGame({ ...data, engineSettings: { ...settings, elo: 500 } }));
  for (const difficulty of [0, 101, 2.5, '50']) {
    assert.throws(() => restoreGame({ ...data, difficulty }));
  }
});

test('Lozza saves restore their engine, native settings, and complete history', () => {
  const data = {
    moves: ['e4', 'c5'], mode: 'computer', human: 'b', flipped: true,
    engineType: 'lozza', engineSettings: { depth: 3, time: 800 }
  };
  const restored = restoreGame(data);
  assert.equal(restored.engineType, 'lozza');
  assert.deepEqual(restored.engineSettings, data.engineSettings);
  assert.deepEqual(restored.game.history(), data.moves);
  assert.equal(restored.human, 'b');
  assert.equal(restored.flipped, true);
  assert.throws(() => restoreGame({ ...data, engineType: 'unknown' }));
  assert.throws(() => restoreGame({ ...data, engineType: null }));
  assert.throws(() => restoreGame({ ...data, engineSettings: { depth: 0, time: 800 } }));
  assert.throws(() => restoreGame({ ...data, engineType: 'stockfish' }));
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

test('every supported draw has a terminal result with its reason, clearing on repetition undo', () => {
  const stale = new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
  const bare = new Chess('7k/8/6K1/8/8/8/8/8 w - - 0 1');
  const fifty = new Chess('7k/8/6K1/8/8/8/8/R7 w - - 100 51');
  const repeated = new Chess();
  for (const move of ['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8']) repeated.move(move);
  for (const [game, reason, explanation] of [
    [stale, /stalemate/, /No legal moves/],
    [bare, /Insufficient material/, /material/],
    [fifty, /Fifty-move rule/, /pawn move or capture/],
    [repeated, /repetition/, /three times/]
  ]) {
    for (const mode of ['local', 'computer']) {
      const status = describeGame(game, { mode });
      assert.equal(status.result, 'draw');
      assert.match(status.title, reason);
      assert.match(status.detail, explanation);
    }
  }
  repeated.undo();
  assert.equal(describeGame(repeated).result, null);
});

test('promotion offers all four options and castling moves both king and rook', () => {
  const promotion = new Chess('7k/P7/8/8/8/8/8/7K w - - 0 1');
  assert.deepEqual(promotion.moves({ square: 'a7', verbose: true }).map((move) => move.promotion).sort(), ['b', 'n', 'q', 'r']);
  const castling = new Chess();
  for (const move of ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'O-O']) castling.move(move);
  assert.equal(castling.get('g1').type, 'k');
  assert.equal(castling.get('f1').type, 'r');
});

test('both sides keep their latest move trails as play advances and is undone', () => {
  const game = new Chess();
  assert.deepEqual(latestMoves(game.history({ verbose: true })), { w: null, b: null });
  for (const move of ['e4', 'd5', 'exd5']) game.move(move);
  let latest = latestMoves(game.history({ verbose: true }));
  assert.equal(latest.w.san, 'exd5');
  assert.equal(latest.b.san, 'd5');
  game.undo();
  latest = latestMoves(game.history({ verbose: true }));
  assert.equal(latest.w.san, 'e4');
  assert.equal(latest.b.san, 'd5');
});

test('animation paths include castling rooks and reverse promotions correctly', () => {
  const castling = new Chess('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  const kingSide = castling.move('O-O');
  assert.deepEqual(animationPieces(kingSide), [
    { from: 'e1', to: 'g1', type: 'k', color: 'w' },
    { from: 'h1', to: 'f1', type: 'r', color: 'w' }
  ]);
  const queenSide = castling.move('O-O-O');
  assert.deepEqual(animationPieces(queenSide, true), [
    { from: 'c8', to: 'e8', type: 'k', color: 'b' },
    { from: 'd8', to: 'a8', type: 'r', color: 'b' }
  ]);
  const promotion = new Chess('7k/P7/8/8/8/8/8/7K w - - 0 1').move('a8=N');
  assert.equal(animationPieces(promotion)[0].type, 'p');
  assert.deepEqual(animationPieces(promotion, true)[0], { from: 'a8', to: 'a7', type: 'n', color: 'w' });
});

test('computer undo animation reverses the reply before the human move while local undo reverses one ply', () => {
  const history = ['e4', 'e5'];
  const frames = undoAnimationFrames(history, 2);
  assert.deepEqual(frames, [
    { moves: ['e4'], pieces: [{ from: 'e5', to: 'e7', type: 'p', color: 'b' }] },
    { moves: [], pieces: [{ from: 'e4', to: 'e2', type: 'p', color: 'w' }] }
  ]);
  assert.deepEqual(undoAnimationFrames(history, 1), [frames[0]]);
  assert.deepEqual(history, ['e4', 'e5']);
  assert.throws(() => undoAnimationFrames(history, 0), RangeError);
  assert.throws(() => undoAnimationFrames(history, 3), RangeError);
});
