import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Engine, validateEngineSettings, defaultEngineSettings, parseInfo, moveFromUci } from '../dist/engine.js';
import { Chess } from '../dist/game.js';

function nativeWorker(file = new URL('../node_modules/stockfish/bin/stockfish-19-lite-single.js', import.meta.url)) {
  const child = spawn(process.execPath, [fileURLToPath(file)]);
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

test('native strength settings validate exact Stockfish ranges and the search budget', () => {
  assert.deepEqual(validateEngineSettings({ skill: 0, limitStrength: true, elo: 1320, time: 100 }), { skill: 0, limitStrength: true, elo: 1320, time: 100 });
  assert.deepEqual(validateEngineSettings({ skill: 20, limitStrength: false, elo: 3190, time: 5000 }), { skill: 20, limitStrength: false, elo: 3190, time: 5000 });
  for (const patch of [{ skill: -1 }, { skill: 21 }, { skill: 1.5 }, { elo: 1319 }, { elo: 3191 }, { limitStrength: 'true' }, { time: 99 }, { time: 5001 }]) {
    assert.throws(() => validateEngineSettings({ ...defaultEngineSettings, ...patch }));
  }
});

test('UCI parsing ignores bound-only and secondary lines and preserves promotion/mate', () => {
  assert.equal(parseInfo('info depth 10 score cp 300 lowerbound pv e2e4'), null);
  assert.equal(parseInfo('info depth 10 multipv 2 score cp 30 pv e2e4'), null);
  const parsed = parseInfo('info depth 15 multipv 1 score mate 3 nodes 100 pv a7a8q h8g7');
  assert.deepEqual(parsed, { score: { type: 'mate', value: 3 }, pv: ['a7a8q', 'h8g7'], depth: 15 });
  assert.deepEqual(moveFromUci('a7a8n'), { from: 'a7', to: 'a8', promotion: 'n' });
  assert.throws(() => moveFromUci('(none)'));
});

test('Lozza settings accept only supported search limits and reject unknown engines', () => {
  assert.deepEqual(validateEngineSettings({ depth: 1, time: 100 }, 'lozza'), { depth: 1, time: 100 });
  assert.deepEqual(validateEngineSettings({ depth: 127, time: 5000 }, 'lozza'), { depth: 127, time: 5000 });
  for (const patch of [{ depth: 0 }, { depth: 128 }, { depth: 1.5 }, { depth: '2' }, { time: 99 }, { time: 5001 }]) {
    assert.throws(() => validateEngineSettings({ depth: 2, time: 600, ...patch }, 'lozza'));
  }
  assert.throws(() => validateEngineSettings({ depth: 2, time: 600 }, 'unknown'));
  assert.throws(() => new Engine(undefined, '__proto__'));
});

test('real Stockfish returns a legal move and finds a mating move', async () => {
  const commands = [];
  const engine = new Engine(() => {
    const worker = nativeWorker();
    const send = worker.postMessage;
    worker.postMessage = (command) => { commands.push(command); send(command); };
    return worker;
  });
  try {
    const ordinary = await engine.search(['e2e4'], { skill: 0, limitStrength: true, elo: 1320, time: 100, depth: 12 });
    assert.ok(commands.includes('setoption name Skill Level value 0'));
    assert.ok(commands.includes('setoption name UCI_LimitStrength value true'));
    assert.ok(commands.includes('setoption name UCI_Elo value 1320'));
    assert.ok(commands.includes('go movetime 100 depth 12'));
    const game = new Chess();
    game.move('e4');
    assert.ok(game.move(moveFromUci(ordinary.move)));
    const mate = await engine.search(['f2f3', 'e7e5', 'g2g4'], { time: 150, depth: 14 });
    assert.ok(commands.includes('setoption name UCI_LimitStrength value false'));
    assert.ok(commands.includes('setoption name Skill Level value 20'));
    assert.equal(mate.move, 'd8h4');
    assert.equal(mate.score.type, 'mate');
    const unrestricted = await engine.search(['e2e4'], { time: 100 });
    assert.ok(commands.includes('go movetime 100'));
    const position = new Chess();
    position.move('e4');
    assert.ok(position.move(moveFromUci(unrestricted.move)));
  } finally {
    engine.dispose();
  }
});

test('real Lozza returns legal moves and mate using only its native search commands', async () => {
  const commands = [];
  const engine = new Engine(() => {
    const worker = nativeWorker(new URL('../vendor/lozza/lozza12_256.cjs', import.meta.url));
    const send = worker.postMessage;
    worker.postMessage = (command) => { commands.push(command); send(command); };
    return worker;
  }, 'lozza');
  try {
    const game = new Chess();
    const first = await engine.search([], { depth: 2, time: 100 });
    assert.ok(game.move(moveFromUci(first.move)));
    assert.ok(first.depth <= 2);
    game.reset();
    game.move('e4');
    const reply = await engine.search(['e2e4'], { depth: 1, time: 100 });
    assert.ok(game.move(moveFromUci(reply.move)));
    const mate = await engine.search(['f2f3', 'e7e5', 'g2g4'], { depth: 2, time: 100 });
    assert.equal(mate.move, 'd8h4');
    assert.equal(mate.score.type, 'mate');
    assert.ok(commands.includes('go movetime 100 depth 2'));
    assert.ok(commands.includes('go movetime 100 depth 1'));
    assert.ok(commands.includes('position startpos moves e2e4'));
    assert.ok(!commands.some((command) => /Skill Level|UCI_LimitStrength|UCI_Elo|Temperature/.test(command)));
  } finally {
    engine.dispose();
  }
});

test('cancellation rejects a pending initialization instead of hanging', async () => {
  for (const type of ['stockfish', 'lozza']) {
    let terminated = false;
    const engine = new Engine(() => ({ postMessage() {}, terminate() { terminated = true; } }), type);
    const pending = engine.search([]);
    engine.dispose();
    await assert.rejects(pending, { name: 'AbortError' });
    assert.equal(terminated, true);
    assert.equal(engine.busy, false);
  }
});
