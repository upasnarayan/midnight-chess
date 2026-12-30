import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../dist/game.js';
import { suggestMove, findLastMistake, positionBefore, validateSuggestionSettings } from '../dist/analysis.js';

test('a suggestion uses full strength, returns a legal move, and leaves the game untouched', async () => {
  const game = new Chess();
  game.move('e4');
  const fen = game.fen();
  const suggestion = await suggestMove(game, {
    async search(moves, options) {
      assert.deepEqual(moves, ['e2e4']);
      assert.equal(options.skill, 20);
      assert.equal(options.time, 600);
      assert.equal(options.depth, 20);
      assert.equal(options.limitStrength, false);
      return { move: 'c7c5', depth: 19 };
    }
  });
  assert.equal(suggestion.san, 'c5');
  assert.equal(suggestion.from, 'c7');
  assert.equal(suggestion.to, 'c5');
  assert.equal(game.fen(), fen);
});

test('custom suggestion limits pass directly to Stockfish without weakening or changing the game', async () => {
  const game = new Chess();
  const fen = game.fen();
  const result = await suggestMove(game, {
    async search(moves, options) {
      assert.deepEqual(moves, []);
      assert.deepEqual(options, { time: 150, depth: 4, skill: 20, limitStrength: false });
      return { move: 'e2e4', depth: 4 };
    }
  }, { settings: { time: 150, depth: 4, skill: 0, limitStrength: true } });
  assert.equal(result.san, 'e4');
  assert.equal(game.fen(), fen);
});

test('suggestion settings validate exact time and depth boundaries before starting an engine', async () => {
  assert.deepEqual(validateSuggestionSettings({ time: 100, depth: 1 }), { time: 100, depth: 1 });
  assert.deepEqual(validateSuggestionSettings({ time: 5000, depth: 64 }), { time: 5000, depth: 64 });
  for (const settings of [
    { time: 99, depth: 20 }, { time: 5001, depth: 20 }, { time: '600', depth: 20 },
    { time: 600.5, depth: 20 }, { time: 600, depth: 0 }, { time: 600, depth: 65 },
    { time: 600, depth: 1.5 }, {}, null
  ]) {
    assert.throws(() => validateSuggestionSettings(settings));
    await assert.rejects(suggestMove(new Chess(), {
      search() { assert.fail('Invalid settings must not start a search'); }
    }, { settings }), /search time/);
  }
});

test('suggestions reject finished games and illegal engine moves', async () => {
  const game = new Chess();
  for (const move of ['f3', 'e5', 'g4', 'Qh4#']) game.move(move);
  await assert.rejects(suggestMove(game, { search() { throw new Error('must not run'); } }), /game is over/);
  await assert.rejects(suggestMove(new Chess(), { async search() { return { move: 'e2e5', depth: 10 }; } }), /Invalid move/);
});

test('reset finds the latest significant mistake, not the largest or a winning-line detour', async () => {
  const game = new Chess();
  for (const move of ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'a3', 'a6', 'b3']) game.move(move);
  const original = game.fen();
  const calls = [];
  const result = await findLastMistake(game, 'w', {
    async search(moves) {
      calls.push(moves.length);
      return moves.length === 8
        ? { move: 'h5f7', score: { type: 'mate', value: 1 } }
        : { move: 'a6a5', score: { type: 'cp', value: 0 } };
    }
  });
  assert.deepEqual(calls, [8, 9]);
  assert.deepEqual(result, { index: 8, played: 'b3', suggested: 'Qxf7#', move: 'h5f7' });
  assert.equal(game.fen(), original);
  const restored = positionBefore(game, result.index);
  assert.equal(restored.turn(), 'w');
  restored.move('Qxf7#');
  assert.equal(restored.isCheckmate(), true);
  assert.equal(game.history().length, 9);
});

test('a completed defeat can be reset to the human turn before a blunder', async () => {
  const game = new Chess();
  for (const move of ['f3', 'e5', 'g4', 'Qh4#']) game.move(move);
  const result = await findLastMistake(game, 'w', {
    async search(moves) {
      return moves.length === 2
        ? { move: 'e2e4', score: { type: 'cp', value: -50 } }
        : { move: 'd8h4', score: { type: 'mate', value: 1 } };
    }
  });
  assert.equal(result.index, 2);
  const restored = positionBefore(game, result.index);
  assert.deepEqual(restored.history(), ['f3', 'e5']);
  assert.equal(restored.isGameOver(), false);
  assert.equal(restored.turn(), 'w');
  restored.move('e4');
});

test('reset normalizes evaluations for a Black player', async () => {
  const game = new Chess();
  for (const move of ['f3', 'e5', 'g4', 'a6']) game.move(move);
  const result = await findLastMistake(game, 'b', {
    async search(moves) {
      return moves.length === 3
        ? { move: 'd8h4', score: { type: 'mate', value: 1 } }
        : { move: 'a2a3', score: { type: 'cp', value: 0 } };
    }
  });
  assert.equal(result.index, 3);
  assert.equal(result.suggested, 'Qh4#');
  assert.equal(positionBefore(game, result.index).turn(), 'b');
});

test('reset makes no change when the engine finds no significant mistake', async () => {
  const game = new Chess();
  game.move('e4');
  assert.equal(await findLastMistake(game, 'w', {
    async search() { return { move: 'e2e4', score: { type: 'cp', value: 30 } }; }
  }), null);
});

test('a reset requires at least a one-pawn loss, without requiring a winning position', async () => {
  const game = new Chess();
  game.move('a3');
  for (const loss of [99, 100]) {
    const result = await findLastMistake(game, 'w', {
      async search(moves) {
        return moves.length === 0
          ? { move: 'e2e4', score: { type: 'cp', value: -200 } }
          : { move: 'e7e5', score: { type: 'cp', value: 200 + loss } };
      }
    });
    assert.equal(result?.index ?? null, loss === 100 ? 0 : null);
  }
});

test('rewinding replays history so castling, en passant, and repetition remain valid', () => {
  const game = new Chess();
  for (const move of ['e4', 'a6', 'e5', 'd5', 'Nf3']) game.move(move);
  const restored = positionBefore(game, 4);
  assert.ok(restored.moves().includes('exd6'));
  assert.match(restored.fen(), /KQkq/);
  for (const index of [-1, 5, 1.5]) assert.throws(() => positionBefore(game, index));
  const repeated = new Chess();
  for (const move of ['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8']) repeated.move(move);
  const beforeDraw = positionBefore(repeated, 7);
  beforeDraw.move('Ng8');
  assert.equal(beforeDraw.isThreefoldRepetition(), true);
});

test('mate distance alone is not a pawn loss, but reversing a forced mate is a mistake', async () => {
  const game = new Chess();
  game.move('a3');
  for (const [before, after, mistake] of [[2, -12, false], [-12, 2, false], [2, 12, true]]) {
    const result = await findLastMistake(game, 'w', {
      async search(moves) {
        return moves.length === 0
          ? { move: 'e2e4', score: { type: 'mate', value: before } }
          : { move: 'e7e5', score: { type: 'mate', value: after } };
      }
    });
    assert.equal(result?.index ?? null, mistake ? 0 : null);
  }
});

test('cancellation stops suggestions and reset searches without changing the game', async () => {
  const controller = new AbortController();
  controller.abort();
  const game = new Chess();
  game.move('e4');
  const engine = { search() { throw new Error('must not run'); } };
  await assert.rejects(suggestMove(game, engine, { signal: controller.signal }), { name: 'AbortError' });
  await assert.rejects(findLastMistake(game, 'w', engine, { signal: controller.signal }), { name: 'AbortError' });
  assert.deepEqual(game.history(), ['e4']);
});
