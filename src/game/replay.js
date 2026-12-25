export const REPLAY_VERSION = 1;

const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

function dirOp(dc, dr) {
  return DIRS.findIndex(([x, y]) => x === dc && y === dr);
}

export function createRecorder(seed = 1) {
  let tick = 0;
  let events = [];

  const push = (op, state) => {
    if (op >= 0 && !state?.paused && !state?.countdown) events.push([tick, op]);
  };

  return {
    reset(nextSeed) {
      seed = nextSeed >>> 0;
      tick = 0;
      events = [];
    },
    step(state) {
      if (!state.paused && !state.countdown) tick += 1;
    },
    move: (dc, dr, state) => push(dirOp(dc, dr), state),
    hold: (dc, dr, state) => push(dc == null ? 8 : 4 + dirOp(dc, dr), state),
    data: () => ({ version: REPLAY_VERSION, seed, events }),
  };
}

export function createPlayer(replay, game) {
  let tick = 0;
  let i = 0;
  const { events } = replay;

  return {
    step() {
      const { state } = game;
      if (state.paused || state.countdown) return;
      while (i < events.length && events[i][0] === tick) {
        const op = events[i++][1];
        if (op < 4) game.move(...DIRS[op]);
        else game.hold(...(op < 8 ? DIRS[op - 4] : [null]));
      }
      tick += 1;
    },
  };
}

const bad = { error: 'replayBad' };

export function encodeReplay({ version = REPLAY_VERSION, seed, events }) {
  let bin = '';
  let prev = 0;
  const put = (v) => {
    do {
      let b = v & 127;
      v >>>= 7;
      if (v) b |= 128;
      bin += String.fromCharCode(b);
    } while (v);
  };
  put(version);
  put(seed >>> 0);
  for (const [tick, op] of events) {
    put((tick - prev) * 16 + op);
    prev = tick;
  }
  return btoa(bin);
}

export function decodeReplay(code) {
  let bin;
  try {
    bin = atob(code);
  } catch {
    return bad;
  }
  const nums = [];
  for (let i = 0; i < bin.length; ) {
    let v = 0;
    let shift = 1;
    let b;
    do {
      if (i >= bin.length) return bad;
      b = bin.charCodeAt(i++);
      v += (b & 127) * shift;
      shift *= 128;
    } while (b & 128);
    nums.push(v);
  }
  if (nums.length < 3) return bad;
  const version = nums[0];
  if (version !== REPLAY_VERSION) return { error: 'replayOld', version };
  const events = [];
  let tick = 0;
  for (let j = 2; j < nums.length; j++) {
    const v = nums[j];
    const op = v & 15;
    if (op > 8) return bad;
    tick += v >>> 4;
    events.push([tick, op]);
  }
  return { version, seed: nums[1], events };
}
