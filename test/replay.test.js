import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/game/game.js';
import { REPLAY_VERSION, createRecorder, createPlayer, encodeReplay, decodeReplay } from '../src/game/replay.js';

const dt = 1 / 60;

test('recorded run replays to the exact same score, day, and position', () => {
  const seed = 42;
  const game = createGame({ seed });
  const recorder = createRecorder();
  recorder.reset(seed);

  function stepGame(ticks = 1) {
    for (let i = 0; i < ticks; i++) {
      recorder.step(game.state);
      game.step(dt);
    }
  }

  function doMove(dc, dr) {
    recorder.move(dc, dr);
    return game.move(dc, dr);
  }

  // Wait a few ticks in ready mode, then move, pause, resume, hold, and play to game over.
  stepGame(15);
  doMove(0, -1);
  stepGame(10);
  game.pause();
  stepGame(20); // paused ticks must not affect replay timing
  game.resume();
  stepGame(190); // wait out countdown

  for (let ticks = 0; ticks < 60 * 30 && game.state.mode !== 'over'; ticks++) {
    if (ticks % 12 === 0) {
      if (ticks % 36 === 0) {
        recorder.hold(0, -1);
        game.hold(0, -1);
      } else if (ticks % 36 === 12) {
        recorder.hold(null);
        game.hold(null);
        doMove(ticks % 24 === 0 ? 1 : -1, 0);
      } else {
        doMove(0, -1);
      }
    }
    stepGame(1);
  }
  assert.equal(game.state.mode, 'over');

  const expected = {
    score: game.state.score,
    day: game.state.day,
    col: game.state.player.col,
    row: game.state.player.row,
    lives: game.state.lives,
  };

  const encoded = encodeReplay(recorder.data());
  assert.match(encoded, /^[A-Za-z0-9_-]+$/);
  assert.ok(encoded.length < 300, `expected compact URL payload, got ${encoded.length} chars`);

  const decoded = decodeReplay(encoded);
  assert.equal(decoded.error, undefined);
  assert.equal(decoded.version, REPLAY_VERSION);

  const replayGame = createGame({ seed: decoded.seed });
  const player = createPlayer(decoded, replayGame);
  for (let ticks = 0; ticks < 60 * 60 && replayGame.state.mode !== 'over'; ticks++) {
    player.step();
    replayGame.step(dt);
  }

  assert.equal(replayGame.state.mode, 'over');
  assert.deepEqual(
    {
      score: replayGame.state.score,
      day: replayGame.state.day,
      col: replayGame.state.player.col,
      row: replayGame.state.player.row,
      lives: replayGame.state.lives,
    },
    expected,
  );
});

test('replays from a different rules version are rejected as too old', () => {
  const encoded = encodeReplay({ version: REPLAY_VERSION + 1, seed: 7, events: [[0, 0]] });
  const decoded = decodeReplay(encoded);
  assert.equal(decoded.error, 'old');
  assert.equal(decoded.version, REPLAY_VERSION + 1);
});

test('corrupt replay strings are rejected as invalid', () => {
  assert.equal(decodeReplay('abc').error, 'invalid');
  assert.equal(decodeReplay('!!!').error, 'invalid');
});
