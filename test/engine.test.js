import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Engine, difficultySettings, parseInfo, moveFromUci } from '../dist/engine.js';
import { Chess } from '../dist/game.js';

function nativeWorker() {
  const child = spawn(process.execPath, [fileURLToPath(new URL('../node_modules/stockfish/bin/stockfish-19-lite-single.js', import.meta.url))]);
  const worker = {
    onmessage: null,
    onerror: null,
    postMessage: (command) => child.stdin.write(`${command}\n`),
    terminate: () => child.kill()
  };
  let buffer = '';
  child.stdout.on('data', (data) => {
    buffer += data.toString();
    const lines = buffer.split('\n');
    buffer = lines.pop();
    for (const data of lines) worker.onmessage?.({ data });
  });
  child.on('error', (error) => worker.onerror?.(error));
  return worker;
}

test('difficulty covers all 100 settings with nondecreasing skill and distinct budgets', () => {
  let previous = { skill: -1, time: -1 };
  for (let level = 1; level <= 100; level++) {
    const settings = difficultySettings(level);
    assert.ok(settings.skill >= previous.skill);
    assert.ok(settings.time > previous.time);
    previous = settings;
  }
  assert.equal(difficultySettings(1).skill, 0);
  assert.equal(difficultySettings(100).skill, 20);
  for (const value of [0, 101, 1.5, NaN]) assert.throws(() => difficultySettings(value));
});

test('UCI parsing ignores bound-only and secondary lines and preserves promotion/mate', () => {
  assert.equal(parseInfo('info depth 10 score cp 300 lowerbound pv e2e4'), null);
  assert.equal(parseInfo('info depth 10 multipv 2 score cp 30 pv e2e4'), null);
  const parsed = parseInfo('info depth 15 multipv 1 score mate 3 nodes 100 pv a7a8q h8g7');
  assert.deepEqual(parsed, { score: { type: 'mate', value: 3 }, pv: ['a7a8q', 'h8g7'], depth: 15 });
  assert.deepEqual(moveFromUci('a7a8n'), { from: 'a7', to: 'a8', promotion: 'n' });
  assert.throws(() => moveFromUci('(none)'));
});

test('real Stockfish returns a legal move and finds a mating move', async () => {
  const engine = new Engine(nativeWorker);
  try {
    const ordinary = await engine.search(['e2e4'], { ...difficultySettings(1), depth: 12 });
    const game = new Chess();
    game.move('e4');
    assert.ok(game.move(moveFromUci(ordinary.move)));
    const mate = await engine.search(['f2f3', 'e7e5', 'g2g4'], { time: 150, depth: 14 });
    assert.equal(mate.move, 'd8h4');
    assert.equal(mate.score.type, 'mate');
  } finally {
    engine.dispose();
  }
});

test('cancellation rejects a pending initialization instead of hanging', async () => {
  let terminated = false;
  const engine = new Engine(() => ({ postMessage() {}, terminate() { terminated = true; } }));
  const pending = engine.search([]);
  engine.dispose();
  await assert.rejects(pending, { name: 'AbortError' });
  assert.equal(terminated, true);
  assert.equal(engine.busy, false);
});
