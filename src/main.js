import './style.css';
// Elemental Alchemy 16-bit - main.js
// Titik masuk: canvas, input keyboard/mouse, dan start game.
// Dipecah dari index.backup.html (migrasi Vite); perilaku tidak diubah.
import { initAudio, sfxDeny, sfxSlot, sfxUiClick, toggleMute, tone } from './game/audio.js';
import { BOOK_RECT, ELEMENT_KEYS, H, W, audioButton, classCardRects, elementButtonAt, fullscreenButton, inRect } from './game/constants.js';
import { startRun, startTraining, exitTraining, resetTrainingArena } from './game/engine.js';
import { burstParticles, floatText, setMoveTarget, setStance, swordAttack, tryDash, weaponFinisher } from './game/entities.js';
import { castSpell } from './game/spells.js';
import { initRenderer, setBiome } from './game/renderer.js';
import { G, heldKeys, mouse, overlayLocked } from './game/state.js';
import { bookTabRects, chooseUpgrade, starterButtonRects, toggleBook, titleButtonRects, trainingControlRects, trainingBookRects, trainingStatsResetRect } from './game/ui.js';
import { handleShopClick, handleShopKey } from './game/relics.js';
import { enableTouch, touch, touchButtonAt } from './game/touch.js';

export const canvas = document.getElementById('game');
initRenderer(canvas);
export function fitCanvas() {
  const s = Math.min(window.innerWidth / W, window.innerHeight / H);
  canvas.style.width = Math.max(1, Math.floor(W * s)) + 'px';
  canvas.style.height = Math.max(1, Math.floor(H * s)) + 'px';
}
window.addEventListener('resize', fitCanvas);
fitCanvas();
canvas.addEventListener('mousemove', e => {
  const r = canvas.getBoundingClientRect();
  mouse.x = (e.clientX - r.left) * (W / r.width);
  mouse.y = (e.clientY - r.top) * (H / r.height);
});
canvas.addEventListener('mousedown', e => {
  if (e.button === 0) { mouse.down = true; onPointerDown(); }
  if (e.button === 2) { onRightClick(); }
});
// Overlay (kartu upgrade / Shop) memakai mouseup setelah grace period,
// bukan mousedown, agar klik tahan untuk menembak tidak ikut memilih.
canvas.addEventListener('mouseup', e => { if (e.button === 0) onOverlayRelease(); });
window.addEventListener('mouseup', e => { if (e.button === 0) mouse.down = false; });
canvas.addEventListener('contextmenu', e => e.preventDefault());

// ---------------------------------------------------------------- Mobile / Touch
// Joystick kiri (multi-touch) + tombol elemen/aksi kanan. Hanya di perangkat sentuh.
enableTouch();
function touchToCanvas(t) {
  const r = canvas.getBoundingClientRect();
  return { x: (t.clientX - r.left) * (W / r.width), y: (t.clientY - r.top) * (H / r.height) };
}
function touchAction(x, y) {
  const btn = touchButtonAt(x, y);
  if (!btn) return false;
  touch.buttons[btn] = G.time;
  if (btn.startsWith('el:')) queueElement(btn.slice(3));
  else if (btn === 'cast') castSpell();
  else if (btn === 'dash') tryDash();
  else if (btn === 'clear') clearQueue();
  else if (btn === 'book') toggleBook();
  else if (btn === 'pause') { if (G.state === 'playing') G.state = 'paused'; }
  return true;
}
function releaseJoy(id) {
  if (touch.joy.id !== id) return;
  touch.joy.active = false;
  touch.joy.id = null;
  touch.joy.dx = 0; touch.joy.dy = 0;
  G.touchVec = null;
  G.touchAim = null;
}
canvas.addEventListener('touchstart', e => {
  if (!touch.enabled) return;
  e.preventDefault();
  initAudio();
  for (const t of e.changedTouches) {
    const pt = touchToCanvas(t);
    if (G.state !== 'playing') {
      // Menu/overlay: teruskan ke handler pointer yang sudah ada.
      mouse.x = pt.x; mouse.y = pt.y;
      if (G.state === 'levelup' || G.state === 'shop') onOverlayRelease();
      else onPointerDown();
      continue;
    }
    if (touch.joy.id === null && pt.x < W * 0.44 && pt.y > H * 0.36) {
      touch.joy.active = true;
      touch.joy.id = t.identifier;
      touch.joy.baseX = pt.x; touch.joy.baseY = pt.y;
      touch.joy.dx = 0; touch.joy.dy = 0;
      continue;
    }
    touchAction(pt.x, pt.y);
  }
}, { passive: false });
canvas.addEventListener('touchmove', e => {
  if (!touch.enabled) return;
  e.preventDefault();
  for (const t of e.changedTouches) {
    if (t.identifier !== touch.joy.id) continue;
    const pt = touchToCanvas(t);
    let dx = pt.x - touch.joy.baseX, dy = pt.y - touch.joy.baseY;
    const d = Math.hypot(dx, dy) || 1;
    const maxR = 52;
    if (d > maxR) {
      // Floating base: ikut bergeser agar knob tetap di tepi.
      touch.joy.baseX += dx * (1 - maxR / d);
      touch.joy.baseY += dy * (1 - maxR / d);
      dx = pt.x - touch.joy.baseX; dy = pt.y - touch.joy.baseY;
    }
    touch.joy.dx = dx / maxR;
    touch.joy.dy = dy / maxR;
    const mag = Math.min(1, Math.hypot(touch.joy.dx, touch.joy.dy));
    const dd = Math.hypot(touch.joy.dx, touch.joy.dy) || 1;
    G.touchVec = { x: touch.joy.dx / dd * mag, y: touch.joy.dy / dd * mag };
    G.touchAim = { x: G.touchVec.x, y: G.touchVec.y };
  }
}, { passive: false });
canvas.addEventListener('touchend', e => { for (const t of e.changedTouches) releaseJoy(t.identifier); }, { passive: false });
canvas.addEventListener('touchcancel', e => { for (const t of e.changedTouches) releaseJoy(t.identifier); }, { passive: false });
window.addEventListener('keydown', e => {
  heldKeys.add(e.code);
  if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  // Hanya keydown BARU (!repeat) yang boleh memicu aksi/overlay.
  if (e.repeat) return;
  onAction(e.code);
});
window.addEventListener('keyup', e => { heldKeys.delete(e.code); });
function clearTransientInput() {
  // Bersihkan input saat window blur/hidden agar tidak ada state nyangkut (termasuk WASD/Arrow).
  heldKeys.clear();
  mouse.down = false;
  G.inputBuffer = null;
  if (G.player) {
    G.player.moveTarget = null;
    // defensive: bersihkan flag gerak bila ada
    G.player.moveKeys = null;
  }
}
window.addEventListener('blur', clearTransientInput);
export function onAction(code) {
  initAudio();
  if (code === 'KeyM') { toggleMute(); return; }
  if (G.state === 'title' || G.state === 'gameover') {
    // TODO: Re-enable Spellblade later.
    G.selectedClass = 'alchemist';
    if (G.state === 'title') {
      const starterKey = { KeyQ: 'Q', KeyW: 'W', KeyE: 'E', KeyR: 'R' }[code];
      if (starterKey) { G.starterElement = starterKey; sfxUiClick(); return; }
      if (code === 'KeyT') { startTraining(); return; }
    }
    if (code === 'Enter' || code === 'Space' || code === 'Digit1') startRun();
    return;
  }
  if (G.state === 'levelup') {
    // Grace period 500ms: jangan pilih kartu dari tombol yang masih ditahan.
    if (overlayLocked()) return;
    if (code === 'Digit1') chooseUpgrade(0);
    else if (code === 'Digit2') chooseUpgrade(1);
    else if (code === 'Digit3') chooseUpgrade(2);
    return;
  }
  if (G.state === 'book') {
    if (code === 'Tab' || code === 'Escape') toggleBook();
    return;
  }
  if (G.state === 'paused') {
    if (code === 'KeyP' || code === 'Escape') {
      if (G.training) exitTraining();
      else G.state = 'playing';
    }
    return;
  }
  if (G.state === 'shop') { if (!overlayLocked()) handleShopKey(code); return; }
  if (G.state !== 'playing') return;
  if (ELEMENT_KEYS[code]) queueElement(ELEMENT_KEYS[code]);
  else if (code === 'Space') {
    if (G.player && G.player.classId === 'spellblade') {
      // Spellblade: SPASI = tebasan manual (kombo 3-hit). Tanpa auto-attack.
      swordAttack();
    }
    // Input buffering 120 ms: simpan cast jika cooldown belum selesai.
    else if (G.player && G.player.castCd > 0 && G.player.queue.length > 0) G.inputBuffer = { type: 'cast', t: 0.12 };
    else castSpell();
  }
  else if (code === 'ShiftLeft' || code === 'ShiftRight') {
    // Input buffering 120 ms: simpan dash jika cooldown belum selesai.
    if (G.player && G.player.dashCd > 0) G.inputBuffer = { type: 'dash', t: 0.12 };
    else tryDash();
  }
  else if (code === 'KeyF') {
    // Spellblade: F = Weapon Finisher (saat Fury 3/3). Selain itu tetap fullscreen.
    if (G.player && G.player.classId === 'spellblade') weaponFinisher();
    else toggleFullscreen();
  }
  else if (code === 'KeyC') clearQueue();
  else if (code === 'KeyH') G.showHitboxes = !G.showHitboxes;
  else if (code === 'Tab') { if (G.training) G.trainingBook = !G.trainingBook; else toggleBook(); }
  else if (code === 'KeyP' || code === 'Escape') { if (G.training) exitTraining(); else G.state = 'paused'; }
}
export function onPointerDown() {
  initAudio();
  if (G.state === 'title' || G.state === 'gameover') {
    // TODO: Re-enable Spellblade later.
    G.selectedClass = 'alchemist';
    if (G.state === 'title') {
      const starterPick = starterButtonRects().find(r => inRect(mouse.x, mouse.y, r));
      if (starterPick) { G.starterElement = starterPick.id; sfxUiClick(); return; }
      if (inRect(mouse.x, mouse.y, titleButtonRects().train)) { sfxUiClick(); startTraining(); return; }
    }
    sfxUiClick();
    startRun();
    return;
  }
  if (G.state === 'levelup') {
    // Seleksi lewat mouseup (lihat onOverlayRelease), bukan mousedown.
    return;
  }
  if (G.state === 'book') {
    const tab = bookTabRects().find(tr => inRect(mouse.x, mouse.y, tr));
    if (tab) { sfxUiClick(); G.bookTab = tab.id; return; }
    if (!inRect(mouse.x, mouse.y, BOOK_RECT)) { sfxUiClick(); toggleBook(); }
    return;
  }
  if (G.state === 'paused') { sfxUiClick(); G.state = 'playing'; return; }
  if (G.state === 'shop') { return; } // seleksi lewat mouseup
  if (G.state === 'playing') {
    if (inRect(mouse.x, mouse.y, fullscreenButton())) { sfxUiClick(); toggleFullscreen(); return; }
    if (inRect(mouse.x, mouse.y, audioButton())) { sfxUiClick(); toggleMute(); return; }
    if (handleTrainingClick()) return;
    const el = elementButtonAt(mouse.x, mouse.y);
    if (el) { queueElement(el); return; }
    // Spellblade: Klik Kiri = Finisher saat Fury 3/3 (kontrol manual; tebasan ada di SPASI).
    if (G.player && G.player.classId === 'spellblade') {
      if ((G.player.fury || 0) >= (G.player.furyMax || 3)) weaponFinisher();
      setMoveTarget(mouse.x, mouse.y);
      return;
    }
    setMoveTarget(mouse.x, mouse.y);
  }
}
// Seleksi overlay hanya pada pelepasan klik kiri setelah grace period.
export function onOverlayRelease() {
  if (overlayLocked()) return;
  if (G.state === 'levelup') {
    const i = G.uiCards.findIndex(c => inRect(mouse.x, mouse.y, c));
    if (i >= 0) chooseUpgrade(i); // sfxUpgrade dipanggil di chooseUpgrade()
  } else if (G.state === 'shop') {
    handleShopClick(mouse.x, mouse.y);
  }
}
// Fullscreen API: masuk/keluar layar penuh, canvas tetap rasio asli (letterbox).
export function toggleFullscreen() {
  if (typeof document === 'undefined') return;
  const el = document.documentElement;
  if (document.fullscreenElement) {
    if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
  } else if (el.requestFullscreen) {
    el.requestFullscreen().catch(() => {});
  }
}
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('fullscreenchange', () => { fitCanvas(); });
}
export function onRightClick() {
  // Spellblade: Klik Kanan = Dash-Strike ke arah kursor.
  if (G.state === 'playing') {
    if (G.player && G.player.classId === 'spellblade') tryDash();
    else setMoveTarget(mouse.x, mouse.y);
  } else if (G.state === 'book') toggleBook();
}
export function queueElement(el) {
  if (G.state !== 'playing' || !G.player) return;
  const p = G.player;
  // Spellblade: elemen tidak masuk Kuali, tapi langsung menginfusi pedang (stance swap).
  if (p.classId === 'spellblade') { setStance(el); return; }
  // Elemen terkunci: bunyi error, tidak masuk Kuali.
  if (!p.unlockedElements.has(el)) {
    sfxDeny();
    floatText(p.x, p.y - 52, 'TERKUNCI', '#9aa3b8', 10);
    return;
  }
  if (p.queue.length >= p.maxSlots) {
    sfxDeny();
    floatText(p.x, p.y - 52, 'PENUH', '#ff8a8a', 10);
    return;
  }
  // Charge elemen habis: harus menunggu isi ulang (kecuali Training tanpa cooldown).
  if (!p.demoProgress && !(G.training && G.trainingNoCd)) {
    if ((p.elemCharges[el] || 0) <= 0) {
      sfxDeny();
      floatText(p.x, p.y - 52, 'HABIS', '#ffb347', 10);
      return;
    }
    p.elemCharges[el]--;
    if (p.elemCharges[el] === 2) p.elemChargeT[el] = 0;
  }
  G.player.queue.push(el);
  G.player.pop[G.player.queue.length - 1] = 0.18;
  sfxSlot(el, G.player.queue.length - 1);
}
export function clearQueue() {
  if (!G.player || G.state !== 'playing') return;
  if (G.player.queue.length) {
    burstParticles(G.player.x, G.player.y - 20, 'steam', 8, 70);
    G.player.queue.length = 0;
    tone(300, 0.08, 'triangle', 0.08, 180);
  }
}
// Interaksi toolbar Training Arena (klik mouse / sentuh).
function handleTrainingClick() {
  if (!G.training) return false;
  const rs = trainingControlRects();
  if (inRect(mouse.x, mouse.y, rs.noCd)) { G.trainingNoCd = !G.trainingNoCd; return true; }
  if (inRect(mouse.x, mouse.y, rs.reset)) { resetTrainingArena(); return true; }
  if (inRect(mouse.x, mouse.y, rs.biome)) { cycleTrainingBiome(); return true; }
  if (inRect(mouse.x, mouse.y, rs.book)) { G.trainingBook = !G.trainingBook; return true; }
  if (inRect(mouse.x, mouse.y, rs.hitbox)) { G.showHitboxes = !G.showHitboxes; return true; }
  if (inRect(mouse.x, mouse.y, rs.back)) { exitTraining(); return true; }
  if (inRect(mouse.x, mouse.y, trainingStatsResetRect())) { G.trainingDmg = []; G.trainingTotal = 0; return true; }
  if (G.trainingBook) {
    const cell = trainingBookRects().find(c => inRect(mouse.x, mouse.y, c));
    if (cell) { G.pendingTrainingCast = cell.key; return true; }
  }
  return false;
}
function cycleTrainingBiome() {
  const order = ['moss_dungeon', 'magma_cavern', 'frost_sanctum'];
  const next = order[(order.indexOf(G.biome) + 1) % order.length];
  setBiome(next);
}
if (document.addEventListener) {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearTransientInput();
      if (G.state === 'playing') G.state = 'paused';
    }
  });
}
