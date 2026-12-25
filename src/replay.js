export { createPlayer, encodeReplay, decodeReplay } from './game/replay.js';
import { encodeReplay, createPlayer } from './game/replay.js';

export function showReplayActions(view, announcer, data, shareUrl, onWatch) {
  const replay = view.$('replay');
  const share = view.$('share');
  replay.hidden = share.hidden = false;
  view.write('replay', { id: 'replay' });
  view.write('share', { id: 'share' });
  replay.onclick = () => onWatch(createPlayer);
  share.onclick = async () => {
    let id = 'copyFailed';
    try {
      await navigator.clipboard.writeText(shareUrl(data, encodeReplay));
      id = 'copied';
    } catch {}
    view.write('overlay-text', [{ id }]);
    announcer.handle('toast', [{ id }]);
  };
}

