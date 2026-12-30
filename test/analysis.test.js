import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from '../dist/game.js';
import { uciMove, moveFromUci } from '../dist/engine.js';
import { analyzeGame, gameTimeline, relativeScore, isMissedWin, formatScore } from '../dist/analysis.js';

test('scores are normalized to the learner and improvements are not mistaken for wins', () => {
  assert.deepEqual(relativeScore({ type: 'cp', value: 200 }, 'b', 'w'), { type: 'cp', value: -200 });
  assert.equal(isMissedWin({ type: 'cp', value: 150 }, { type: 'cp', value: -300 }), false);
  assert.equal(isMissedWin({ type: 'cp', value: 350 }, { type: 'cp', value: 150 }), true);
  assert.equal(isMissedWin({ type: 'mate', value: 3 }, { type: 'mate', value: 7 }), false);
  assert.equal(formatScore({ type: 'mate', value: -3 }), 'opponent mate in 3');
});

test('analysis picks the latest missed winning turn and constructs a legal mate continuation', async () => {
  const game = new Chess();
  for (const move of ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'a3', 'a6', 'b3']) game.move(move);
  const original = game.fen();
  const calls = [];
  const engine = {
    async search(moves) {
      calls.push(moves.length);
      return moves.length === 8
        ? { score: { type: 'mate', value: 1 }, pv: ['h5f7'], depth: 16 }
        : { score: { type: 'cp', value: 0 }, pv: ['a6a5'], depth: 16 };
    }
  };
  const result = await analyzeGame(game, 'w', engine);
  assert.equal(result.kind, 'winning');
  assert.equal(result.index, 8);
  assert.deepEqual(calls, [8, 9]);
  assert.deepEqual(result.line, ['h5f7']);
  const frames = gameTimeline([...result.prefix, ...result.line]);
  assert.equal(frames[8].fen, gameTimeline(game.history())[8].fen);
  assert.equal(frames.at(-1).san, 'Qxf7#');
  assert.equal(new Chess(frames.at(-1).fen).isCheckmate(), true);
  assert.equal(game.fen(), original);
});

test('a defensive improvement is explicitly labeled as an improvement, not a winning line', async () => {
  const game = new Chess();
  for (const move of ['f3', 'e5', 'g4', 'Qh4#']) game.move(move);
  const engine = {
    async search(moves) {
      const position = new Chess();
      for (const move of moves) position.move(moveFromUci(move));
      const chosen = position.moves({ verbose: true }).find((move) => uciMove(move) !== 'g2g4');
      return { score: { type: 'cp', value: 50 }, pv: [uciMove(chosen)], depth: 12 };
    }
  };
  const result = await analyzeGame(game, 'w', engine);
  assert.equal(result.kind, 'improvement');
  assert.equal(result.index, 2);
  assert.ok(result.line.length > 0);
  assert.doesNotThrow(() => gameTimeline([...result.prefix, ...result.line]));
});

test('a Black learner receives a positive mate score and a legal Black continuation', async () => {
  const game = new Chess();
  for (const move of ['f3', 'e5', 'g4', 'a6', 'a3', 'a5']) game.move(move);
  const result = await analyzeGame(game, 'b', {
    async search(moves) {
      return moves.length === 5
        ? { score: { type: 'mate', value: 1 }, pv: ['d8h4'], depth: 16 }
        : { score: { type: 'cp', value: 0 }, pv: ['a3a4'], depth: 16 };
    }
  });
  assert.equal(result.kind, 'winning');
  assert.equal(result.index, 5);
  assert.equal(result.before.score.value, 1);
  const frames = gameTimeline([...result.prefix, ...result.line]);
  assert.equal(frames.at(-1).san, 'Qh4#');
});

test('no opportunity is invented when the played moves match the engine', async () => {
  const game = new Chess();
  game.move('e4');
  const result = await analyzeGame(game, 'w', {
    async search() { return { score: { type: 'cp', value: 30 }, pv: ['e2e4'], depth: 14 }; }
  });
  assert.equal(result.kind, 'none');
});

test('analysis honors cancellation before starting engine work', async () => {
  const controller = new AbortController();
  controller.abort();
  const game = new Chess();
  game.move('e4');
  await assert.rejects(analyzeGame(game, 'w', { search() { throw new Error('must not run'); } }, { signal: controller.signal }), { name: 'AbortError' });
});
