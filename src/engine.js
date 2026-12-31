export const defaultEngineSettings = Object.freeze({ skill: 0, limitStrength: false, elo: 1320, time: 600 });
export const defaultLozzaSettings = Object.freeze({ depth: 2, time: 600 });
export const engineNames = Object.freeze({ stockfish: 'Stockfish', lozza: 'Lozza' });

export function defaultSettingsFor(type) {
  if (type === 'stockfish') return defaultEngineSettings;
  if (type === 'lozza') return defaultLozzaSettings;
  throw new RangeError('Unknown chess engine');
}

export function validateEngineSettings(settings, type = 'stockfish') {
  if (type === 'lozza') {
    if (!settings || !Number.isInteger(settings.depth) || settings.depth < 1 || settings.depth > 127 ||
        !Number.isInteger(settings.time) || settings.time < 100 || settings.time > 5000) {
      throw new RangeError('Use Lozza depth 1–127 and a search time of 100–5000 ms.');
    }
    return { depth: settings.depth, time: settings.time };
  }
  if (type !== 'stockfish') throw new RangeError('Unknown chess engine');
  if (!settings || !Number.isInteger(settings.skill) || settings.skill < 0 || settings.skill > 20 ||
      typeof settings.limitStrength !== 'boolean' || !Number.isInteger(settings.elo) || settings.elo < 1320 || settings.elo > 3190 ||
      !Number.isInteger(settings.time) || settings.time < 100 || settings.time > 5000) {
    throw new RangeError('Invalid Stockfish settings');
  }
  return { skill: settings.skill, limitStrength: settings.limitStrength, elo: settings.elo, time: settings.time };
}

export function parseInfo(line) {
  if (!line.startsWith('info ') || /\b(?:upperbound|lowerbound)\b/.test(line)) return null;
  const score = line.match(/\bscore (cp|mate) (-?\d+)/);
  const pv = line.match(/\bpv ((?:[a-h][1-8][a-h][1-8][qrbn]?\s*)+)$/);
  const multipv = line.match(/\bmultipv (\d+)/);
  if (!score || !pv || (multipv && Number(multipv[1]) !== 1)) return null;
  return {
    score: { type: score[1], value: Number(score[2]) },
    pv: pv[1].trim().split(/\s+/),
    depth: Number(line.match(/\bdepth (\d+)/)?.[1] || 0)
  };
}

export function uciMove(move) {
  return `${move.from}${move.to}${move.promotion || ''}`;
}

export function moveFromUci(uci) {
  if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) throw new Error(`Invalid engine move: ${uci}`);
  return { from: uci.slice(0, 2), to: uci.slice(2, 4), ...(uci[4] ? { promotion: uci[4] } : {}) };
}

export class Engine {
  constructor(workerFactory, type = 'stockfish') {
    if (!Object.hasOwn(engineNames, type)) throw new RangeError('Unknown chess engine');
    this.type = type;
    this.name = engineNames[type];
    this.workerFactory = workerFactory ?? (() => new Worker(new URL(type === 'lozza'
      ? './lozza/lozza12_256.js' : './stockfish/stockfish-19-lite-single.js', import.meta.url)));
    this.worker = null;
    this.pending = null;
    this.ready = null;
    this.busy = false;
  }

  waitFor(handle, timeout) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending = null;
        reject(new Error(`${this.name} took too long to respond. Please retry.`));
      }, timeout);
      this.pending = {
        handle,
        resolve: (value) => { clearTimeout(timer); this.pending = null; resolve(value); },
        reject: (error) => { clearTimeout(timer); this.pending = null; reject(error); }
      };
    });
  }

  async initialize() {
    if (this.ready) return this.ready;
    this.ready = (async () => {
      this.worker = this.workerFactory();
      this.worker.onmessage = ({ data }) => {
        for (const line of String(data).split('\n')) this.pending?.handle(line.trim());
      };
      this.worker.onerror = (event) => {
        event.preventDefault?.();
        this.pending?.reject(new Error(`${this.name} could not load. Check your connection and browser support, then retry.`));
      };
      const uci = this.waitFor((line) => {
        if (line === 'uciok') this.pending.resolve();
      }, 30000);
      this.worker.postMessage('uci');
      await uci;
      this.worker.postMessage('setoption name Hash value 16');
      const ready = this.waitFor((line) => {
        if (line === 'readyok') this.pending.resolve();
      }, 10000);
      this.worker.postMessage('isready');
      await ready;
    })();
    return this.ready;
  }

  async search(moves, { skill = 20, time = 300, depth, limitStrength = false, elo = 1320 } = {}) {
    if (this.busy) throw new Error('An engine search is already running');
    this.busy = true;
    try {
      await this.initialize();
      if (this.type === 'stockfish') {
        this.worker.postMessage(`setoption name Skill Level value ${skill}`);
        this.worker.postMessage(`setoption name UCI_LimitStrength value ${limitStrength}`);
        if (limitStrength) this.worker.postMessage(`setoption name UCI_Elo value ${elo}`);
      }
      this.worker.postMessage(`position startpos${moves.length ? ` moves ${moves.join(' ')}` : ''}`);
      let info = null;
      const result = this.waitFor((line) => {
        info = parseInfo(line) || info;
        if (line.startsWith('bestmove ')) {
          const move = line.split(/\s+/)[1];
          if (!info || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move)) {
            this.pending.reject(new Error(`${this.name} returned no usable analysis for this position.`));
          } else {
            this.pending.resolve({ ...info, move });
          }
        }
      }, time + 15000);
      this.worker.postMessage(`go movetime ${time}${depth === undefined ? '' : ` depth ${depth}`}`);
      return await result;
    } catch (error) {
      this.dispose();
      throw error;
    } finally {
      this.busy = false;
    }
  }

  dispose() {
    this.pending?.reject(new DOMException('Analysis cancelled', 'AbortError'));
    this.worker?.terminate();
    this.worker = null;
    this.ready = null;
  }
}
