// Kontrol sentuh Mobile Mode: joystick kiri + tombol aksi kanan.
// Hanya aktif di perangkat sentuh; di PC seluruh kontrol keyboard/mouse tetap.
import { H, W, inRect } from './constants.js';

export const touch = {
  enabled: false,
  joy: { active: false, id: null, baseX: 0, baseY: 0, dx: 0, dy: 0 },
  buttons: {}
};
export function isTouchDevice() {
  if (typeof window === 'undefined') return false;
  const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  return coarse || ('ontouchstart' in window);
}
export function enableTouch(force) {
  touch.enabled = force !== undefined ? !!force : isTouchDevice();
  return touch.enabled;
}
export function touchControlRects() {
  const ew = 50, gap = 8;
  const ex = W - 270, ey = H - 174;
  const elements = {
    Q: { x: ex, y: ey, w: ew, h: ew },
    W: { x: ex + ew + gap, y: ey, w: ew, h: ew },
    E: { x: ex, y: ey + ew + gap, w: ew, h: ew },
    R: { x: ex + ew + gap, y: ey + ew + gap, w: ew, h: ew }
  };
  return {
    joyZone: { x: 0, y: H * 0.36, w: W * 0.44, h: H * 0.64 },
    joyHint: { x: 108, y: H - 118 },
    elements,
    cast: { x: W - 148, y: H - 158, w: 78, h: 78 },
    dash: { x: W - 148, y: H - 224, w: 52, h: 52 },
    clear: { x: W - 206, y: H - 56, w: 44, h: 44 },
    book: { x: W - 400, y: 8, w: 62, h: 24 },
    pause: { x: W - 332, y: 8, w: 62, h: 24 }
  };
}
export function touchButtonAt(x, y) {
  const rc = touchControlRects();
  for (const el of ['Q', 'W', 'E', 'R']) if (inRect(x, y, rc.elements[el])) return 'el:' + el;
  if (inRect(x, y, rc.cast)) return 'cast';
  if (inRect(x, y, rc.dash)) return 'dash';
  if (inRect(x, y, rc.clear)) return 'clear';
  if (inRect(x, y, rc.book)) return 'book';
  if (inRect(x, y, rc.pause)) return 'pause';
  return null;
}
