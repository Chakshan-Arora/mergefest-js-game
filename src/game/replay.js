export const REPLAY_VERSION = 1;

const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

function dirOp(dc, dr) {
  return DIRS.findIndex(([x, y]) => x === dc && y === dr);
}

export function createRecorder() {
  let seed = 1;
  let tick = 0;
  let events = [];

  return {
    reset(nextSeed) {
      seed = nextSeed >>> 0;
      tick = 0;
      events = [];
    },
    step(state) {
      if (!state.paused && state.countdown === 0) tick += 1;
    },
    move(dc, dr) {
      const op = dirOp(dc, dr);
      if (op >= 0) events.push([tick, op]);
    },
    hold(dc, dr) {
      const op = dc == null ? 8 : 4 + dirOp(dc, dr);
      if (op >= 4) events.push([tick, op]);
    },
    data() {
      return { version: REPLAY_VERSION, seed, events: events.map((e) => [...e]) };
    },
  };
}

export function createPlayer(replay, game) {
  let tick = 0;
  let i = 0;
  const { events } = replay;

  return {
    step() {
      if (game.state.paused || game.state.countdown > 0) return;
      while (i < events.length && events[i][0] === tick) {
        const op = events[i++][1];
        if (op < 4) game.move(...DIRS[op]);
        else if (op < 8) game.hold(...DIRS[op - 4]);
        else game.hold(null);
      }
      tick += 1;
    },
    done() {
      return i >= events.length;
    },
  };
}

export function encodeReplay({ version = REPLAY_VERSION, seed, events }) {
  const bytes = [version & 255, (seed >>> 24) & 255, (seed >>> 16) & 255, (seed >>> 8) & 255, seed & 255];
  let prev = 0;
  for (const [tick, op] of events) {
    let v = (tick - prev) * 16 + op;
    prev = tick;
    do {
      let b = v % 128;
      v = Math.floor(v / 128);
      if (v > 0) b |= 128;
      bytes.push(b);
    } while (v > 0);
  }
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeReplay(code) {
  let bin;
  try {
    const b64 = code.replace(/-/g, '+').replace(/_/g, '/');
    bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  } catch {
    return { error: 'invalid' };
  }
  if (bin.length < 5) return { error: 'invalid' };
  const version = bin.charCodeAt(0);
  if (version !== REPLAY_VERSION) return { error: 'old', version };
  const seed = (
    (bin.charCodeAt(1) << 24) |
    (bin.charCodeAt(2) << 16) |
    (bin.charCodeAt(3) << 8) |
    bin.charCodeAt(4)
  ) >>> 0;
  const events = [];
  let tick = 0;
  let i = 5;
  while (i < bin.length) {
    let v = 0;
    let shift = 1;
    let b;
    do {
      if (i >= bin.length) return { error: 'invalid' };
      b = bin.charCodeAt(i++);
      v += (b & 127) * shift;
      shift *= 128;
    } while (b & 128);
    const op = v % 16;
    if (op > 8) return { error: 'invalid' };
    tick += Math.floor(v / 16);
    events.push([tick, op]);
  }
  return { version, seed, events };
}
