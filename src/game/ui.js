// Elemental Alchemy 16-bit - ui.js
// HUD, Buku Alkimia, dan kartu upgrade roguelite.
// Dipecah dari index.backup.html (migrasi Vite); perilaku tidak diubah.
import { isMuted, sfxPage, sfxUpgrade } from './audio.js';
import { BOOK_RECT, BOOK_TABS, ELEMENTS, ELEMENT_HOTKEYS, ELEM_ORDER, H, REACTION_GUIDE, TAU, W, audioButton, clamp, classCardRects, elementButtons, fullscreenButton, inRect } from './constants.js';
import { burstParticles, floatText, openLevelUp } from './entities.js';
import { SPRITES, ctx, drawElementIcon, drawIcon, drawOrb, drawSpellIcon, label, rgba, wrapText } from './renderer.js';
import { ALL_KEYS, SPELLS, canonicalKey, countElements, topRecipes } from './spells.js';
import { CLASS_ORDER, STANCE_INFO, bladeInfo, classDef } from './classes.js';
import { G, mouse, overlayLocked } from './state.js';
import { touch, touchControlRects } from './touch.js';
import { hudRelicRects, relicById, shopRects } from './relics.js';
import { biomeForWave } from './biomes.js';

// Palet teks HUD: kontras tinggi di atas lantai dungeon.
const T_MAIN = '#f8fafc';
const T_GOLD = '#fde047';
const T_SUB = '#cbd5e1';
// Panel tipis semi-transparan dengan border pixel.
function panel(x, y, w, h, border = 'rgba(203,213,225,0.28)') {
  ctx.fillStyle = 'rgba(10,8,16,0.78)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = border;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}
// Ikon gembok pixel kecil (dipakai HUD & Buku).
function drawLock(x, y, col) {
  ctx.fillStyle = col;
  ctx.fillRect(x, y + 3, 6, 4);
  ctx.strokeStyle = col;
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(x + 3, y + 3, 2, Math.PI, 0); ctx.stroke();
}
export function bookTabRects() {
  const tabW = 96, tabH = 20, gap = 6;
  const x0 = BOOK_RECT.x + BOOK_RECT.w - 24 - (BOOK_TABS.length * tabW + (BOOK_TABS.length - 1) * gap);
  const y = BOOK_RECT.y + 24;
  return BOOK_TABS.map((t, i) => ({ id: t.id, x: x0 + i * (tabW + gap), y, w: tabW, h: tabH }));
}
export function toggleBook() {
  if (G.state === 'playing') { G.state = 'book'; sfxPage(); }
  else if (G.state === 'book') { G.state = 'playing'; sfxPage(); }
}
export function chooseUpgrade(i) {
  if (overlayLocked()) return; // grace period setelah overlay terbuka
  const card = G.uiCards[i];
  if (!card) return;
  const u = card.upgrade;
  if (u.apply) u.apply(G.player);
  G.player.upgrades.add(u.id);
  floatText(G.player.x, G.player.y - 50, u.name, u.color, 13);
  burstParticles(G.player.x, G.player.y, 'heal', 18, 180);
  sfxUpgrade();
  G.uiCards = []; G.upgradeChoices = [];
  if (G.pendingLevels > 0) openLevelUp();
  else G.state = 'playing';
}
// HUD khusus Spellblade: Active Blade + 3 Fury + cooldown Finisher & Dash.
function drawSpellbladeHud(p) {
  const sy = H - 58;
  const core = (p.bladeCore && STANCE_INFO[p.bladeCore]) ? p.bladeCore : ((p.activeElement && STANCE_INFO[p.activeElement]) ? p.activeElement : 'Q');
  const edge = (p.bladeEdge && STANCE_INFO[p.bladeEdge]) ? p.bladeEdge : core;
  const info = bladeInfo(core, edge);
  const C = ELEMENTS[core] || ELEMENTS.Q;
  const E = ELEMENTS[edge] || C;
  // Indikator Core + Edge Blade + nama fusi
  label('CORE', W / 2 - 132, sy - 52, 8, 'rgba(200,210,240,0.55)', 'center');
  label('EDGE', W / 2 - 72, sy - 52, 8, 'rgba(200,210,240,0.55)', 'center');
  for (const slot of [{ k: core, x: W / 2 - 132, lab: 'CORE' }, { k: edge, x: W / 2 - 72, lab: 'EDGE' }]) {
    const EE = ELEMENTS[slot.k] || ELEMENTS.Q;
    ctx.fillStyle = rgba(EE.color, 0.28); ctx.fillRect(slot.x - 22, sy - 46, 44, 24);
    ctx.strokeStyle = EE.light; ctx.lineWidth = 2; ctx.strokeRect(slot.x - 21.5, sy - 45.5, 43, 23);
    label(slot.k, slot.x, sy - 31, 13, '#ffffff', 'center');
    label((STANCE_INFO[slot.k] || STANCE_INFO.Q).name.toUpperCase(), slot.x, sy - 20, 6, EE.light, 'center', false);
  }
  label(info.name, W / 2 + 44, sy - 34, 14, info.light, 'center');
  label(info.sub, W / 2 + 44, sy - 20, 8, 'rgba(220,228,248,0.6)', 'center', false);

  const keys = ['Q', 'W', 'E', 'R'];
  for (let i = 0; i < 4; i++) {
    const k = keys[i];
    const EE = ELEMENTS[k], II = STANCE_INFO[k];
    const x = W / 2 - 120 + i * 80;
    const unlocked = p.unlockedElements.has(k);
    const activeEdge = edge === k;
    const activeCore = core === k;
    const hov = inRect(mouse.x, mouse.y, { x: x - 34, y: sy - 8, w: 68, h: 40 });
    ctx.fillStyle = activeEdge ? rgba(EE.color, 0.34) : (unlocked ? rgba(EE.color, hov ? 0.2 : 0.1) : 'rgba(255,255,255,0.03)');
    ctx.fillRect(x - 34, sy - 8, 68, 40);
    ctx.strokeStyle = activeEdge ? EE.light : (activeCore ? rgba(EE.light, 0.8) : rgba(EE.color, unlocked ? 0.45 : 0.2));
    ctx.lineWidth = activeEdge ? 2 : 1;
    ctx.strokeRect(x - 33.5, sy - 7.5, 67, 39);
    if (!unlocked) {
      drawLock(x - 4, sy + 2, 'rgba(200,210,240,0.5)');
      label(k, x, sy + 24, 8, 'rgba(160,170,195,0.45)', 'center');
      continue;
    }
    label(k, x, sy + 10, 13, activeEdge ? '#ffffff' : EE.light, 'center');
    label(II.name.toUpperCase(), x, sy + 24, 7, activeEdge ? EE.light : 'rgba(200,210,240,0.55)', 'center', false);
    if (activeCore && !activeEdge) label('CORE', x, sy - 2, 6, EE.light, 'center', false);
    if (activeEdge) label('EDGE', x, sy - 2, 6, '#ffffff', 'center', false);
  }
  // Cooldown infuse bar kecil di tengah
  if ((p.stanceCd || 0) > 0) {
    const kk = 1 - clamp(p.stanceCd / (p.stanceCdMax || 0.5), 0, 1);
    ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(W / 2 - 80, sy + 34, 160, 3);
    ctx.fillStyle = info.light; ctx.fillRect(W / 2 - 80, sy + 34, 160 * kk, 3);
  }
  // 3 Bar Fury + status Finisher.
  const fy = sy - 82;
  const maxF = p.furyMax || 3;
  const full = (p.fury || 0) >= maxF;
  for (let i = 0; i < maxF; i++) {
    const on = i < (p.fury || 0);
    const x = W / 2 - 34 + i * 17;
    ctx.save();
    ctx.translate(x, fy);
    ctx.rotate(Math.PI / 4);
    if (on) {
      ctx.fillStyle = i === maxF - 1 ? '#ffd166' : E.light;
      ctx.fillRect(-5, -5, 10, 10);
      if (full) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = rgba('#ffd166', 0.2 + 0.18 * Math.sin(G.time * 10));
        ctx.fillRect(-8, -8, 16, 16);
      }
    } else {
      ctx.fillStyle = 'rgba(8,8,16,0.8)'; ctx.fillRect(-5, -5, 10, 10);
      ctx.strokeStyle = 'rgba(200,210,240,0.45)'; ctx.lineWidth = 1; ctx.strokeRect(-5, -5, 10, 10);
    }
    ctx.restore();
  }
  label('FURY ' + (p.fury || 0) + '/' + maxF, W / 2 - 72, fy + 3, 8, full ? '#ffd166' : 'rgba(200,210,240,0.6)', 'right');
  const finNames = { Q: 'FLAME CYCLONE', W: 'FROST NOVA', E: 'EARTH SPLITTER', R: 'GALE TEMPEST' };
  const fName = finNames[core] || 'FINISHER';
  const fTxt = p.finisherCd > 0 ? 'FINISHER ' + p.finisherCd.toFixed(1) + 's'
    : (full ? 'F / KLIK KIRI: ' + fName : 'FINISHER: F / KLIK KIRI');
  label(fTxt, W / 2 + 28, fy + 3, 8, p.finisherCd > 0 ? 'rgba(220,228,248,0.45)' : (full ? '#ffd166' : 'rgba(220,228,248,0.5)'), 'left');
  // Cooldown Dash-Strike.
  const dw = 160, dx = W / 2 - dw / 2, dy = sy + 42;
  ctx.fillStyle = 'rgba(8,8,16,0.85)'; ctx.fillRect(dx - 1, dy - 1, dw + 2, 6);
  const dashMax = 1.6 * (p.dashCdMul || 1);
  const dk = p.dashCd > 0 ? clamp(1 - p.dashCd / dashMax, 0, 1) : 1;
  ctx.fillStyle = dk >= 1 ? '#7ef0d0' : '#e0b34c';
  ctx.fillRect(dx, dy, dw * dk, 4);
  label(p.dashCd > 0 && p.dashCd > 0.05 ? 'DASH-STRIKE ' + p.dashCd.toFixed(1) + 's' : 'SHIFT / KLIK KANAN: DASH-STRIKE',
    W / 2, dy + 16, 8, dk >= 1 ? 'rgba(126,240,208,0.85)' : 'rgba(220,228,248,0.45)', 'center');
}

export function drawHUD() {
  const p = G.player;
  // HP Bar pemain: isi HP + bar sisa damage (trailing) putih-kuning + teks numerik.
  {
    const hx = 20, hy = 10, hw = 170, hh = 18;
    const pct = clamp(p.hp / p.maxHp, 0, 1);
    const trailPct = clamp((p.hpTrail === undefined ? p.hp : p.hpTrail) / p.maxHp, 0, 1);
    ctx.fillStyle = 'rgba(8,8,16,0.9)';
    ctx.fillRect(hx - 1, hy - 1, hw + 2, hh + 2);
    ctx.fillStyle = '#1a1a2a';
    ctx.fillRect(hx, hy, hw, hh);
    if (trailPct > pct) {
      ctx.fillStyle = '#ffe9a8';
      ctx.fillRect(hx, hy, hw * trailPct, hh);
    }
    ctx.fillStyle = pct > 0.5 ? '#6fdc77' : pct > 0.25 ? '#ffd166' : '#e84a5f';
    ctx.fillRect(hx, hy, hw * pct, hh);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(hx, hy, hw * pct, 2);
    ctx.strokeStyle = 'rgba(200,220,255,0.3)';
    ctx.lineWidth = 1;
    ctx.strokeRect(hx + 0.5, hy + 0.5, hw - 1, hh - 1);
    label(Math.ceil(p.hp) + ' / ' + Math.round(p.maxHp) + ' HP', hx + hw / 2, hy + 13, 12, T_MAIN, 'center');
    if (p.shield > 0) {
      if (drawIcon('armor1', hx + hw + 20, hy + 9, 18)) label(String(p.shield), hx + hw + 34, hy + 14, 12, '#7ef0d0');
      else label('â—ˆ' + p.shield, hx + hw + 10, hy + 14, 14, '#7ef0d0');
    }
  }

  const bx = 20, by = 38, bw = 170, bh = 8;
  ctx.fillStyle = 'rgba(8,8,16,0.85)'; ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
  ctx.fillStyle = '#1a1a2a'; ctx.fillRect(bx, by, bw, bh);
  const pct = clamp(p.xp / p.xpNext, 0, 1);
  const grd = ctx.createLinearGradient(bx, 0, bx + bw, 0);
  grd.addColorStop(0, '#4dabf7'); grd.addColorStop(1, '#a78bfa');
  ctx.fillStyle = grd; ctx.fillRect(bx, by, bw * pct, bh);
  ctx.strokeStyle = 'rgba(200,220,255,0.25)'; ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
  label('LV ' + p.level, bx, by + 21, 11, T_SUB);

  // 5 Slot Relic + Gold/Essence (antara HP bar & info wave).
  {
    const slots = hudRelicRects();
    for (const sl of slots) {
      const id = (G.relics || [])[sl.i];
      const r = id ? relicById(id) : null;
      ctx.fillStyle = 'rgba(8,8,16,0.8)';
      ctx.fillRect(sl.x, sl.y, sl.w, sl.h);
      ctx.strokeStyle = r ? rgba(r.color, 0.9) : 'rgba(200,220,255,0.2)';
      ctx.lineWidth = 1;
      ctx.strokeRect(sl.x + 0.5, sl.y + 0.5, sl.w - 1, sl.h - 1);
      if (r) {
        ctx.fillStyle = rgba(r.color, 0.2);
        ctx.fillRect(sl.x + 1, sl.y + 1, sl.w - 2, sl.h - 2);
        if (!drawIcon(r.icon, sl.x + sl.w / 2, sl.y + sl.h / 2, sl.w - 2)) label(r.glyph, sl.x + sl.w / 2, sl.y + 13, 10, r.color, 'center', true, false);
      }
    }
    // Gold
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(207, 43, 5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#8a5a12'; ctx.fillRect(205, 40, 2, 4);
    label(Math.floor(G.gold || 0) + ' GOLD', 216, 47, 12, T_GOLD);
    // Tooltip saat hover ikon Relic.
    for (const sl of slots) {
      const id = (G.relics || [])[sl.i];
      if (!id || !inRect(mouse.x, mouse.y, sl)) continue;
      const r = relicById(id);
      if (!r) continue;
      // Tooltip Relic: lebar menyesuaikan teks, background solid gelap, border emas.
      const maxW = 340;
      const lines = wrapText(r.desc, maxW - 24, 11).slice(0, 5);
      let widest = 0;
      ctx.font = 'bold 11px "Courier New", monospace';
      for (const ln of lines) widest = Math.max(widest, ctx.measureText(ln).width);
      ctx.font = 'bold 13px "Courier New", monospace';
      widest = Math.max(widest, ctx.measureText(r.name).width);
      const tw = Math.min(maxW, Math.max(190, Math.ceil(widest) + 24));
      const th = 30 + lines.length * 14 + 10;
      const tx = clamp(sl.x - 24, 8, W - tw - 8);
      let ty = sl.y + sl.h + 8;
      if (ty + th > H - 8) ty = sl.y - th - 8;
      ctx.fillStyle = '#0f0a19';
      ctx.fillRect(tx, ty, tw, th);
      ctx.strokeStyle = 'rgba(253,224,71,0.55)'; ctx.lineWidth = 1;
      ctx.strokeRect(tx + 0.5, ty + 0.5, tw - 1, th - 1);
      label(r.name, tx + 12, ty + 19, 13, T_GOLD, 'left');
      lines.forEach((ln, j) => {
        label(ln, tx + 12, ty + 36 + j * 14, 11, T_SUB, 'left', false);
      });
    }
  }

  if (G.training) {
    label('TRAINING ARENA', W / 2, 30, 18, '#7ef0d0', 'center');
    label(trainingBiomeName(), W / 2, 44, 10, T_SUB, 'center');
  } else {
    label('GELOMBANG ' + G.wave, W / 2, 30, 18, T_GOLD, 'center');
    // Nama bioma singkat di bawah teks gelombang.
    label(biomeForWave(G.wave).name, W / 2, 44, 10, T_SUB, 'center');
    if (G.enemies.length > 0) label(G.enemies.length + ' musuh tersisa', W / 2, 57, 11, T_SUB, 'center');
    if (G.waveMod) {
      label(G.waveMod.label, W / 2, 69, 11, T_GOLD, 'center');
      label(G.waveMod.desc, W / 2, 81, 10, T_SUB, 'center', false);
    }
  }

  // Panel kanan atas: info resep + tombol TAB / FULL / SFX.
  panel(W - 244, 6, 236, 80);
  if (p.classId === 'spellblade') label(p.className.toUpperCase(), W - 20, 26, 14, '#ffb347', 'right');
  else label(G.found.size + '/34 RESEP', W - 20, 26, 12, T_GOLD, 'right');
  label('TAB: BUKU ALKIMIA', W - 20, 42, 10, T_SUB, 'right');
  // Tombol FULL / EXIT (sinkron dengan fullscreenchange).
  {
    const fb = fullscreenButton();
    const fsOn = typeof document !== 'undefined' && !!document.fullscreenElement;
    const fsHover = inRect(mouse.x, mouse.y, fb);
    ctx.fillStyle = fsOn ? 'rgba(126,240,208,0.16)' : (fsHover ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.05)');
    ctx.fillRect(fb.x, fb.y, fb.w, fb.h);
    ctx.strokeStyle = fsOn ? 'rgba(126,240,208,0.8)' : `rgba(200,210,240,${fsHover ? 0.6 : 0.3})`;
    ctx.lineWidth = 1;
    ctx.strokeRect(fb.x + 0.5, fb.y + 0.5, fb.w - 1, fb.h - 1);
    label(fsOn ? 'EXIT' : 'FULL', fb.x + fb.w / 2, fb.y + 12, 10, fsOn ? '#7ef0d0' : T_MAIN, 'center', true, false);
    label('[F]', fb.x - 6, fb.y + 12, 9, T_SUB, 'right', false, false);
  }
  // Tombol MUTE / SFX (preferensi disimpan di localStorage).
  {
    const ab = audioButton();
    const on = !isMuted();
    const hov = inRect(mouse.x, mouse.y, ab);
    ctx.fillStyle = on ? (hov ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.05)') : 'rgba(232,74,95,0.16)';
    ctx.fillRect(ab.x, ab.y, ab.w, ab.h);
    ctx.strokeStyle = on ? `rgba(200,210,240,${hov ? 0.6 : 0.3})` : 'rgba(232,74,95,0.8)';
    ctx.lineWidth = 1;
    ctx.strokeRect(ab.x + 0.5, ab.y + 0.5, ab.w - 1, ab.h - 1);
    label(on ? 'SFX ON' : 'MUTED', ab.x + ab.w / 2, ab.y + 12, 10, on ? T_MAIN : '#ff8a9a', 'center', true, false);
    label('[M]', ab.x - 6, ab.y + 12, 9, T_SUB, 'right', false, false);
  }

  const boss = G.enemies.find(e => e.boss && !e.dead);
  if (boss) {
    const w = 440, x = W / 2 - w / 2, y = 70, bh = 14;
    ctx.fillStyle = 'rgba(8,8,16,0.9)'; ctx.fillRect(x - 1, y - 1, w + 2, bh + 2);
    ctx.fillStyle = '#2a1424'; ctx.fillRect(x, y, w, bh);
    const bp = clamp(boss.hp / boss.maxHp, 0, 1);
    const btr = clamp((boss.hpTrail === undefined ? boss.hp : boss.hpTrail) / boss.maxHp, 0, 1);
    if (btr > bp) { ctx.fillStyle = '#fff3c4'; ctx.fillRect(x, y, w * btr, bh); }
    const bg = ctx.createLinearGradient(x, 0, x + w, 0);
    bg.addColorStop(0, '#ff4ad8'); bg.addColorStop(1, '#ff8a3d');
    ctx.fillStyle = bg; ctx.fillRect(x, y, w * bp, bh);
    ctx.strokeStyle = 'rgba(255,200,230,0.35)'; ctx.strokeRect(x + 0.5, y + 0.5, w - 1, bh - 1);
    // Ikon boss di kiri bar.
    const bIcon = boss.type === 'ironwoodGuardian' ? 'earth4' : boss.type === 'magmaWyrmLord' ? 'fire5'
      : boss.type === 'glacialArchon' ? 'water5' : 'dark3';
    drawIcon(bIcon, x - 16, y + bh / 2, 28);
    label((boss.name || 'BOSS') + ' · ' + Math.ceil(boss.hp) + ' / ' + Math.ceil(boss.maxHp) + ' HP', W / 2, y + 11, 10, T_MAIN, 'center');
  }

  if (p.classId === 'spellblade') {
    drawSpellbladeHud(p);
  } else {
    // slot elemen
    const sy = H - 54;
    const curKey = canonicalKey(p.queue);
    // Panel info Kuali (bawah tengah): latar gelap tipis + border emas redup.
    panel(W / 2 - 180, sy - 42, 360, 72, 'rgba(253,224,71,0.25)');
    for (let i = 0; i < 3; i++) {
      const x = W / 2 - 62 + i * 62;
      if (i >= p.maxSlots) {
        // Slot belum di-upgrade: orb redup + gembok.
        drawOrb(x, sy, null, 17);
        ctx.fillStyle = 'rgba(5,6,14,0.6)';
        ctx.beginPath(); ctx.arc(x, sy, 17, 0, TAU); ctx.fill();
        drawLock(x - 3, sy - 4, 'rgba(200,210,240,0.6)');
        continue;
      }
      drawOrb(x, sy, p.queue[i] || null, 17 * (1 + 0.35 * Math.max(0, (p.pop[i] || 0)) / 0.18));
      if (p.queue[i]) {
        // Ikon elemen di dalam orb (bukan huruf polos).
        drawElementIcon(p.queue[i], x, sy + 1, 20);
      }
    }
    // Bar cooldown cast utama (radial sederhana di atas slot).
    if (p.castCd > 0 && p.castCdMax > 0) {
      const bw = 128, bx = W / 2 - bw / 2, by = sy - 16;
      const k = clamp(1 - p.castCd / p.castCdMax, 0, 1);
      ctx.fillStyle = 'rgba(8,8,16,0.85)';
      ctx.fillRect(bx - 1, by - 1, bw + 2, 6);
      ctx.fillStyle = k >= 1 ? '#7ef0d0' : '#e0b34c';
      ctx.fillRect(bx, by, bw * k, 4);
      ctx.strokeStyle = 'rgba(224,179,76,0.4)';
      ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, 3);
      if (p.castCd > 0.05) label(p.castCd.toFixed(1) + 's', bx + bw + 6, by + 5, 9, T_SUB);
    }
    // Indikator kombo pedang Spellblade.
    if (p.classId === 'spellblade') {
      label('KOMBO', W / 2 + 108, sy - 14, 7, 'rgba(200,210,240,0.5)', 'center');
      for (let i = 0; i < 3; i++) {
        const on = (p.comboT || 0) > 0 && p.comboIdx >= i;
        ctx.fillStyle = on ? (i === 2 ? '#ffd166' : '#d8e4f0') : 'rgba(255,255,255,0.15)';
        ctx.fillRect(W / 2 + 100 + i * 9, sy - 8, 6, 6);
      }
    }
    label('RAMUAN', W / 2, sy - 28, 10, T_SUB, 'center');
    if (p.queue.length) {
      const names = p.queue.map(e => ELEMENTS[e].name).join(' + ');
      const spellObj = SPELLS[curKey];
      const known = G.found.has(curKey);
      const text = names + '  â†’  ' + (known && spellObj ? spellObj.name : '???');
      const badge = !spellObj ? 'single'
        : spellObj.parts.some(pt => ['zone', 'rain', 'vortex', 'wave', 'tsunami', 'geyser', 'summon'].includes(pt.t)) ? 'aoe'
        : spellObj.parts.some(pt => ['burst', 'ring', 'cone', 'wall', 'dash'].includes(pt.t)) ? 'splash' : 'single';
      ctx.font = 'bold 12px "Courier New", monospace';
      const tw2 = ctx.measureText(text).width;
      drawSpellIcon(p.queue, W / 2 - tw2 / 2 - 11, sy + 24, 14, badge);
      label(text, W / 2, sy + 28, 12, known ? T_MAIN : T_SUB, 'center');
    } else {
      label('kosong · tekan Q / W / E / R', W / 2, sy + 28, 10, T_SUB, 'center');
    }
  }

  // Petunjuk kontrol: panel kiri bawah (padding 6-10px, line-height ~1.5).
  {
    panel(12, H - 64, 260, 56);
    if (p.classId === 'spellblade') {
      label('[SPASI] TEBAS · [Q/W/E/R] INFUSE', 22, H - 46, 10, T_MAIN);
      label('[F/KLIK] FINISHER · [SHIFT] DASH', 22, H - 31, 10, T_SUB);
      label('TAB BUKU · P JEDA · M SFX · H HB', 22, H - 16, 10, T_SUB);
    } else {
      const dashTxt = p.dashCd > 0 ? 'SHIFT DASH ' + p.dashCd.toFixed(1) + 's' : 'SHIFT DASH SIAP';
      label('SPASI CAST · C HAPUS', 22, H - 46, 10, T_MAIN);
      label('KLIK GERAK · ' + dashTxt, 22, H - 31, 10, p.dashCd > 0 ? T_SUB : '#7ef0d0');
      label('TAB BUKU · P JEDA · M SFX · H: HITBOX ' + (G.showHitboxes ? 'ON' : 'OFF'), 22, H - 16, 10, T_SUB);
    }
  }

  // tombol elemen (bisa diklik) - gembok, charge, dan isi ulang
  for (const b of elementButtons()) {
    const E = ELEMENTS[b.el];
    const hover = inRect(mouse.x, mouse.y, b);
    const unlocked = p.unlockedElements.has(b.el);
    ctx.fillStyle = rgba(E.color, unlocked ? (hover ? 0.32 : 0.18) : 0.07);
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.strokeStyle = rgba(E.color, unlocked ? (hover ? 1 : 0.7) : 0.28);
    ctx.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);
    // Ikon elemen di tengah tombol + badge huruf kecil di pojok.
    ctx.globalAlpha = unlocked ? 1 : 0.35;
    drawElementIcon(b.el, b.x + b.w / 2, b.y + b.h / 2 + 1, 15);
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(8,8,16,0.85)';
    ctx.fillRect(b.x + 1, b.y + 1, 10, 10);
    label(ELEMENT_HOTKEYS[b.el], b.x + 6, b.y + 9, 8, unlocked ? T_GOLD : 'rgba(160,170,195,0.6)', 'center', true, false);
    if (!unlocked) {
      drawLock(b.x + b.w - 11, b.y + 5, 'rgba(200,210,240,0.65)');
      continue;
    }
    if (p.classId === 'spellblade') {
      // Spellblade: tidak ada charge; sorot stance aktif.
      if (p.activeElement === b.el) {
        ctx.strokeStyle = E.light;
        ctx.lineWidth = 2;
        ctx.strokeRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);
        label('AKTIF', b.x + b.w - 4, b.y + 16, 7, E.light, 'right');
        if (p.stanceCd > 0) {
          const kk = 1 - clamp(p.stanceCd / (p.stanceCdMax || 0.6), 0, 1);
          ctx.fillStyle = rgba(E.color, 0.6);
          ctx.fillRect(b.x + 1, b.y + b.h - 3, (b.w - 2) * kk, 2);
        }
      }
      continue;
    }
    // 3 pip charge di kanan atas.
    const ch = p.elemCharges[b.el] || 0;
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < ch ? E.light : 'rgba(255,255,255,0.16)';
      ctx.fillRect(b.x + b.w - 17 + i * 5, b.y + 4, 3, 3);
    }
    // Bar isi ulang di dasar tombol.
    if (ch < 3) {
      const k = clamp(p.elemChargeT[b.el] / 1.5, 0, 1);
      ctx.fillStyle = rgba(E.color, 0.55);
      ctx.fillRect(b.x + 1, b.y + b.h - 3, (b.w - 2) * k, 2);
    }
  }
}
export function drawBanner() {
  const a = clamp(G.banner.t, 0, 1);
  ctx.globalAlpha = Math.min(1, a * 2);
  const bw = 430, bh = 52, x = W / 2 - bw / 2, y = 78;
  ctx.fillStyle = 'rgba(9,9,18,0.88)';
  ctx.fillRect(x, y, bw, bh);
  ctx.strokeStyle = 'rgba(224,179,76,0.8)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, bw - 1, bh - 1);
  ctx.fillStyle = 'rgba(224,179,76,0.9)';
  ctx.fillRect(x + 8, y + 8, 2, bh - 16);
  ctx.fillRect(x + bw - 10, y + 8, 2, bh - 16);
  label(G.banner.title, W / 2, y + 21, 14, '#e8c46a', 'center');
  label(G.banner.sub, W / 2, y + 38, 10, '#cfd8ee', 'center');
  ctx.globalAlpha = 1;
}
export function drawFloatingBanner() { if (G.banner) drawBanner(); }
export function drawOverlays() {
  if (G.state === 'title') drawTitle();
  else if (G.state === 'book') drawBook();
  else if (G.state === 'levelup') drawLevelUp();
  else if (G.state === 'paused') drawPaused();
  else if (G.state === 'shop') drawShop();
  else if (G.state === 'gameover') drawGameOver();
}
export function titleButtonRects() {
  const y = 430, w = 170, h = 30, gap = 14;
  return {
    play: { x: W / 2 - w - gap / 2, y, w, h },
    train: { x: W / 2 + gap / 2, y, w, h }
  };
}
export function starterButtonRects() {
  const ids = ['Q', 'W', 'E', 'R'];
  const w = 86, h = 34, gap = 10;
  const total = ids.length * w + (ids.length - 1) * gap;
  const x0 = W / 2 - total / 2;
  const y = 378;
  return ids.map((id, i) => ({ id, x: x0 + i * (w + gap), y, w, h }));
}
export function drawTitle() {
  ctx.fillStyle = 'rgba(4,4,10,0.55)';
  ctx.fillRect(0, 0, W, H);
  const cx = W / 2;
  label('ELEMENTAL ALCHEMY', cx, 104, 52, '#e8c46a', 'center');
  label('ROGUELITE ALKIMIA · 16-BIT DUNGEON', cx, 132, 14, '#8fd8e8', 'center');
  // TODO: Re-enable Spellblade later.
  label('KARAKTER', cx, 162, 11, 'rgba(200,210,240,0.65)', 'center');

  // Dua kartu pilihan karakter.
  classCardRects().forEach((r, i) => {
    const cls = classDef(r.id);
    const sel = (G.selectedClass || 'alchemist') === r.id;
    const hov = inRect(mouse.x, mouse.y, r);
    ctx.fillStyle = sel ? rgba(cls.color, 0.14) : (hov ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.03)');
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = sel ? cls.color : `rgba(200,210,240,${hov ? 0.5 : 0.22})`;
    ctx.lineWidth = sel ? 2 : 1;
    ctx.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
    if (sel) {
      ctx.fillStyle = cls.color;
      ctx.fillRect(r.x, r.y, 3, r.h);
      label('DIPILIH', r.x + r.w - 10, r.y + 16, 8, cls.color, 'right');
    }
    // Preview sprite.
    const spr = r.id === 'spellblade' ? SPRITES.blade.down[0] : SPRITES.wizard.down[0];
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = '#000';
    ctx.beginPath(); ctx.ellipse(r.x + 52, r.y + r.h - 20, 24, 6, 0, 0, TAU); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.drawImage(spr, r.x + 22, r.y + 22, spr.width * 2.2, spr.height * 2.2);
    label('[' + (i + 1) + ']', r.x + 12, r.y + 16, 9, 'rgba(200,210,240,0.5)');
    label(cls.name.toUpperCase(), r.x + 100, r.y + 26, 15, cls.color);
    label(cls.role, r.x + 100, r.y + 44, 9, 'rgba(220,228,248,0.75)');
    wrapText(cls.desc, r.w - 112, 8).slice(0, 2).forEach((ln, j) => {
      label(ln, r.x + 100, r.y + 62 + j * 12, 8, 'rgba(190,200,225,0.65)', 'left', false);
    });
    const stats = r.id === 'spellblade' ? 'HP +25% · SPD +15% · MELEE' : 'HP standar · SPD standar · MAGE';
    label(stats, r.x + 100, r.y + r.h - 14, 8, rgba(cls.accent, 0.85), 'left', false);
  });

  const isBladeSel = (G.selectedClass || 'alchemist') === 'spellblade';
  const lines = isBladeSel ? [
    '[SPASI] Tebas (Combo 3-hit)   |   [Q/W/E/R] Infuse (Core/Edge) instan',
    '[F / KLIK KIRI] Finisher (saat Fury 3/3)   |   [SHIFT / KLIK KANAN] Dash-Strike',
    'Arah tebasan ke kursor (atau target terkunci)   |   TANPA Kuali / ramuan   |   TAB: Buku'
  ] : [
    'KLIK / TAHAN MOUSE: gerak   |   MOUSE: bidik   |   SHIFT: dash',
    'Q Api   |   W Air   |   E Tanah   |   R Angin   |   TAB: Buku Alkimia',
    'SPASI: cast sihir   |   C: hapus   |   Q/W/E/R isi Kuali (maks 3 slot)'
  ];
  lines.forEach((l, i) => label(l, cx, 332 + i * 18, 10, 'rgba(225,232,248,0.75)', 'center'));

  label('PILIH ELEMEN AWAL', cx, 398, 10, 'rgba(200,210,240,0.72)', 'center');
  starterButtonRects().forEach(r => {
    const el = ELEMENTS[r.id];
    const sel = (G.starterElement || 'Q') === r.id;
    const hov = inRect(mouse.x, mouse.y, r);
    ctx.fillStyle = sel ? rgba(el.color, 0.22) : (hov ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.03)');
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = sel ? el.color : rgba(el.light, hov ? 0.8 : 0.35);
    ctx.lineWidth = sel ? 2 : 1;
    ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
    label(r.id, r.x + 14, r.y + 21, 14, el.light, 'center', true, false);
    label(el.name, r.x + 52, r.y + 21, 10, sel ? '#fff6cf' : 'rgba(225,232,248,0.8)', 'center', false, false);
  });

  const btns = titleButtonRects();
  [['play', 'MULAI / PLAY', '#ffe9a8'], ['train', 'LATIHAN / TRAINING', '#7ef0d0']].forEach(([id, txt, col]) => {
    const r = btns[id];
    const hov = inRect(mouse.x, mouse.y, r);
    ctx.fillStyle = hov ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.05)';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = rgba(col, hov ? 0.95 : 0.5);
    ctx.lineWidth = hov ? 2 : 1;
    ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
    label(txt, r.x + r.w / 2, r.y + 20, 11, col, 'center', true, false);
  });
  label('ENTER / KLIK: MULAI  |  T: LATIHAN  |  Q/W/E/R: PILIH ELEMEN AWAL', cx, 478, 9, 'rgba(200,210,240,0.55)', 'center');
  if (G.bestWave > 0) label('Rekor gelombang: ' + G.bestWave, cx, 468, 9, 'rgba(200,210,240,0.5)', 'center');
}
export function drawBook() {
  ctx.fillStyle = 'rgba(3,3,8,0.8)';
  ctx.fillRect(0, 0, W, H);
  const r = BOOK_RECT;
  ctx.fillStyle = '#12121d';
  ctx.fillRect(r.x, r.y, r.w, r.h);
  const grd = ctx.createLinearGradient(r.x, r.y, r.x, r.y + r.h);
  grd.addColorStop(0, 'rgba(60,50,90,0.35)');
  grd.addColorStop(1, 'rgba(10,10,20,0.1)');
  ctx.fillStyle = grd;
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.strokeStyle = '#e0b34c'; ctx.lineWidth = 2;
  ctx.strokeRect(r.x + 2, r.y + 2, r.w - 4, r.h - 4);
  ctx.strokeStyle = 'rgba(224,179,76,0.35)'; ctx.lineWidth = 1;
  ctx.strokeRect(r.x + 8, r.y + 8, r.w - 16, r.h - 16);

  // Tab RESEP / REAKSI di kanan atas.
  for (const tr of bookTabRects()) {
    const on = G.bookTab === tr.id;
    const hov = inRect(mouse.x, mouse.y, tr);
    ctx.fillStyle = on ? 'rgba(224,179,76,0.22)' : 'rgba(255,255,255,0.04)';
    ctx.fillRect(tr.x, tr.y, tr.w, tr.h);
    ctx.strokeStyle = on ? '#e0b34c' : `rgba(224,179,76,${hov ? 0.65 : 0.35})`;
    ctx.lineWidth = 1;
    ctx.strokeRect(tr.x + 0.5, tr.y + 0.5, tr.w - 1, tr.h - 1);
    const tabDef = BOOK_TABS.find(t => t.id === tr.id);
    label(tabDef ? tabDef.label : tr.id, tr.x + tr.w / 2, tr.y + 14, 10, on ? '#ffe9a8' : 'rgba(200,210,240,0.6)', 'center');
  }

  label('BUKU ALKIMIA', W / 2, r.y + 38, 22, '#e8c46a', 'center');
  label('DITEMUKAN: ' + G.bookFound.size + ' / 34', W / 2, r.y + 56, 10, 'rgba(200,210,240,0.65)', 'center');
  const pbW = 220, pbX = W / 2 - pbW / 2, pbY = r.y + 62;
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fillRect(pbX, pbY, pbW, 6);
  ctx.fillStyle = '#e8c46a';
  ctx.fillRect(pbX, pbY, pbW * Math.min(1, G.bookFound.size / 34), 6);
  ctx.strokeStyle = 'rgba(224,179,76,0.4)';
  ctx.strokeRect(pbX + 0.5, pbY + 0.5, pbW - 1, 5);

  if (G.bookTab === 'reaksi') {
    drawBookReactions(r);
  } else {
    const cols = 4, rows = 9;
    const top3 = new Set(topRecipes(3));
    const cellW = (r.w - 64) / cols;
    const cellH = 37;
    const startX = r.x + 32, startY = r.y + 78;
    ALL_KEYS.forEach((k, i) => {
      const col = Math.floor(i / rows), row = i % rows;
      const x = startX + col * cellW;
      const y = startY + row * cellH;
      const known = G.bookFound.has(k);
      const pl = G.player;
      const keyEls = [...new Set(k.split(''))];
      const missingEls = pl ? keyEls.filter(el => !pl.unlockedElements.has(el)) : [];
      const needsSlot = !!(pl && k.length > pl.maxSlots);
      const locked = missingEls.length > 0 || needsSlot;
      if (known && !locked) {
        const counts = countElements(k);
        let ox = 0;
        for (const el of ELEM_ORDER) {
          for (let n = 0; n < counts[el]; n++) {
            const E = ELEMENTS[el];
            ctx.fillStyle = rgba(E.color, 0.9);
            ctx.beginPath(); ctx.arc(x + 5 + ox, y + 8, 4.5, 0, TAU); ctx.fill();
            ox += 10;
          }
        }
        label(SPELLS[k].name, x + 36, y + 12, 10, '#efe6d0');
        label(SPELLS[k].desc.slice(0, 38), x + 2, y + 25, 8, 'rgba(180,190,215,0.55)', 'left', false);
        const uses = G.bookUses[k] || 0;
        if (uses > 0) label('x' + uses, x + cellW - 18, y + 12, 9, 'rgba(200,210,240,0.6)', 'right');
        if (top3.has(k)) label('â˜…', x + cellW - 18, y + 25, 10, '#ffd166', 'right');
      } else if (known && locked) {
        // Diketahui tapi belum bisa dipakai: tampil redup + alasan.
        const counts = countElements(k);
        let ox = 0;
        for (const el of ELEM_ORDER) {
          for (let n = 0; n < counts[el]; n++) {
            const E = ELEMENTS[el];
            ctx.fillStyle = rgba(E.color, 0.22);
            ctx.beginPath(); ctx.arc(x + 5 + ox, y + 8, 4.5, 0, TAU); ctx.fill();
            ox += 10;
          }
        }
        label(SPELLS[k].name, x + 36, y + 12, 10, 'rgba(150,160,185,0.55)');
        const why = missingEls.length
          ? 'butuh ' + missingEls.map(el => ELEMENTS[el].name).join(' + ')
          : 'butuh slot ' + k.length;
        label(why, x + 2, y + 25, 8, 'rgba(140,150,175,0.45)', 'left', false);
        drawLock(x + cellW - 18, y + 20, 'rgba(160,170,195,0.5)');
      } else {
        label('???', x + 2, y + 12, 11, 'rgba(120,130,160,0.5)');
        label('belum ditemukan', x + 2, y + 25, 8, 'rgba(120,130,160,0.3)', 'left', false);
      }
      if (row < rows - 1) {
        ctx.strokeStyle = 'rgba(255,255,255,0.035)';
        ctx.beginPath(); ctx.moveTo(x, y + cellH - 7); ctx.lineTo(x + cellW - 14, y + cellH - 7); ctx.stroke();
      }
    });
  }

  label('TAB / ESC: TUTUP   ·   GAME DIJEDA', W / 2, r.y + r.h - 16, 9, 'rgba(200,210,240,0.55)', 'center');
}
export function drawBookReactions(r) {
  const cardW = 376, cardH = 146, gapX = 24, gapY = 12;
  const x0 = r.x + 32, y0 = r.y + 84;
  REACTION_GUIDE.forEach((g, i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const x = x0 + col * (cardW + gapX), y = y0 + row * (cardH + gapY);
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    ctx.fillRect(x, y, cardW, cardH);
    ctx.strokeStyle = 'rgba(224,179,76,0.25)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, cardW - 1, cardH - 1);
    ctx.fillStyle = g.color;
    ctx.fillRect(x, y, 3, cardH);
    label(g.name, x + 14, y + 27, 16, g.color);
    label('DAMAGE ' + g.mult, x + cardW - 14, y + 27, 11, g.color, 'right');
    label(g.formula, x + 14, y + 49, 10, '#efe6d0');
    ctx.strokeStyle = 'rgba(224,179,76,0.15)';
    ctx.beginPath(); ctx.moveTo(x + 14, y + 58); ctx.lineTo(x + cardW - 14, y + 58); ctx.stroke();
    g.lines.forEach((ln, j) => {
      label(ln, x + 14, y + 76 + j * 15, 9, 'rgba(190,200,225,0.8)', 'left', false);
    });
  });
  label('Reaksi Murni (kartu upgrade) menambah +30% damage reaksi.', W / 2, y0 + 2 * cardH + gapY + 14, 9, 'rgba(200,210,240,0.6)', 'center');
}
export function drawLevelUp() {
  ctx.fillStyle = 'rgba(3,3,8,0.78)';
  ctx.fillRect(0, 0, W, H);
  label('NAIK LEVEL!', W / 2, 108, 34, '#e8c46a', 'center');
  label('Pilih satu kartu upgrade · klik atau tekan 1 / 2 / 3', W / 2, 136, 11, '#cfd8ee', 'center');
  // Grace period: kartu diredupkan sebentar agar pemain sadar overlay baru terbuka.
  const locked = overlayLocked();
  ctx.globalAlpha = locked ? 0.5 : 1;
  for (let i = 0; i < G.uiCards.length; i++) {
    const c = G.uiCards[i];
    const u = c.upgrade;
    const hover = !locked && inRect(mouse.x, mouse.y, c);
    ctx.fillStyle = '#14141f';
    ctx.fillRect(c.x, c.y, c.w, c.h);
    const grd = ctx.createLinearGradient(c.x, c.y, c.x, c.y + c.h);
    grd.addColorStop(0, rgba(u.color, 0.22));
    grd.addColorStop(0.7, 'rgba(10,10,18,0.1)');
    ctx.fillStyle = grd;
    ctx.fillRect(c.x, c.y, c.w, c.h);
    ctx.strokeStyle = hover ? u.color : rgba(u.color, 0.55);
    ctx.lineWidth = hover ? 2 : 1;
    ctx.strokeRect(c.x + 1, c.y + 1, c.w - 2, c.h - 2);

    ctx.fillStyle = rgba(u.color, 0.16);
    ctx.beginPath(); ctx.arc(c.x + c.w / 2, c.y + 62, 34, 0, TAU); ctx.fill();
    ctx.strokeStyle = rgba(u.color, 0.8);
    ctx.beginPath(); ctx.arc(c.x + c.w / 2, c.y + 62, 34, 0, TAU); ctx.stroke();
    label(u.icon, c.x + c.w / 2, c.y + 72, 28, u.color, 'center');

    label(u.name, c.x + c.w / 2, c.y + 126, 14, '#f2e9d2', 'center');
    const lines = wrapText(u.desc, c.w - 32, 10);
    lines.forEach((l, li) => label(l, c.x + c.w / 2, c.y + 150 + li * 15, 10, 'rgba(200,210,235,0.8)', 'center', false));

    ctx.fillStyle = rgba(u.color, 0.15);
    ctx.fillRect(c.x + c.w / 2 - 12, c.y + c.h - 32, 24, 20);
    label(String(i + 1), c.x + c.w / 2, c.y + c.h - 17, 12, u.color, 'center');
  }
  ctx.globalAlpha = 1;
}
export function drawPaused() {
  ctx.fillStyle = 'rgba(3,3,8,0.6)';
  ctx.fillRect(0, 0, W, H);
  label('JEDA', W / 2, H / 2 - 10, 40, '#e8c46a', 'center');
  label('Tekan P / ESC untuk melanjutkan', W / 2, H / 2 + 24, 12, '#cfd8ee', 'center');
}
export function drawGameOver() {
  ctx.fillStyle = 'rgba(14,3,8,0.72)';
  ctx.fillRect(0, 0, W, H);
  label('ANDA TUMBANG', W / 2, 150, 42, '#e84a5f', 'center');
  label('Alkemis jatuh di gelombang ' + G.wave, W / 2, 180, 13, '#f0d8d8', 'center');

  const rows = [
    ['Gelombang tercapai', String(G.wave)],
    ['Musuh dikalahkan', String(G.stats.kills)],
    ['Resep ditemukan', G.found.size + ' / 34'],
    ['Total damage', String(Math.round(G.stats.damage))],
    ['Rekor gelombang', String(G.bestWave)]
  ];
  rows.forEach((r, i) => {
    label(r[0], W / 2 - 150, 240 + i * 26, 12, 'rgba(220,220,240,0.7)');
    label(r[1], W / 2 + 150, 240 + i * 26, 12, '#e8c46a', 'right');
  });

  const blink = 0.6 + Math.sin(G.time * 5) * 0.4;
  ctx.globalAlpha = blink;
  label('KLIK ATAU TEKAN ENTER UNTUK COBA LAGI', W / 2, 420, 16, '#ffe9a8', 'center');
  ctx.globalAlpha = 1;
  label('Setiap run: resep baru, kartu baru, nyawa baru.', W / 2, 452, 10, 'rgba(200,210,240,0.45)', 'center');
}

// ---------------------------------------------------------------- Training Arena
export function trainingBiomeName() {
  return G.biome === 'magma_cavern' ? 'KAWAH MAGMA' : G.biome === 'frost_sanctum' ? 'KUIL ES KUNO' : 'DUNGEON BATU LUMUT';
}
export function trainingControlRects() {
  const x = W - 244, y = 100, w = 236, h = 20, gap = 4;
  const ids = ['noCd', 'reset', 'biome', 'book', 'hitbox', 'back'];
  const out = {};
  ids.forEach((id, i) => { out[id] = { x, y: y + i * (h + gap), w, h }; });
  return out;
}
export function trainingStatsRect() { return { x: W / 2 - 155, y: 56, w: 310, h: 62 }; }
export function trainingStatsResetRect() { const r = trainingStatsRect(); return { x: r.x + r.w - 52, y: r.y + 6, w: 46, h: 15 }; }
export function trainingBookRects() {
  const rows = 9, cw = 150, ch = 22;
  const x0 = 20, y0 = 132;
  return ALL_KEYS.map((k, i) => {
    const col = Math.floor(i / rows), row = i % rows;
    return { key: k, x: x0 + col * (cw + 8), y: y0 + row * ch, w: cw, h: ch - 2 };
  });
}
function trainBtn(r, text, accent, on) {
  const hov = inRect(mouse.x, mouse.y, r);
  ctx.fillStyle = on ? rgba(accent, hov ? 0.24 : 0.14) : (hov ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.04)');
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.strokeStyle = rgba(accent, on ? (hov ? 0.95 : 0.7) : (hov ? 0.6 : 0.3));
  ctx.lineWidth = 1;
  ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
  label(text, r.x + r.w / 2, r.y + 14, 9, on ? accent : 'rgba(210,220,240,0.8)', 'center', true, false);
}
function trainingDps3() {
  const cut = G.time - 3;
  let sum = 0;
  for (const ev of G.trainingDmg || []) if (ev.t >= cut) sum += ev.d;
  return sum / 3;
}
export function drawTrainingUI() {
  if (!G.training || !G.player) return;
  // --- Toolbar kontrol (kanan) ---
  const rs = trainingControlRects();
  panel(W - 250, 92, 244, 6 * 24 + 30);
  label('TRAINING ARENA', W - 128, 106, 10, '#7ef0d0', 'center');
  trainBtn(rs.noCd, G.trainingNoCd ? 'TANPA CD / MANA: ON' : 'TANPA CD / MANA: OFF', '#7ef0d0', G.trainingNoCd);
  trainBtn(rs.reset, 'RESET DUMMY & ZONA', '#ffd166', false);
  trainBtn(rs.biome, 'BIOMA: ' + trainingBiomeName(), '#a5d8ff', false);
  trainBtn(rs.book, G.trainingBook ? 'BUKU CEPAT: ON' : 'BUKU CEPAT: OFF', '#c85aff', G.trainingBook);
  trainBtn(rs.hitbox, 'HITBOX (H): ' + (G.showHitboxes ? 'ON' : 'OFF'), '#7ee34a', G.showHitboxes);
  trainBtn(rs.back, 'KEMBALI KE MENU  [ESC]', '#ff8a8a', false);
  // --- Panel statistik (atas-tengah) ---
  const sr = trainingStatsRect();
  panel(sr.x, sr.y, sr.w, sr.h);
  label('LAST CAST', sr.x + 8, sr.y + 13, 7, 'rgba(200,210,240,0.55)');
  const lc = G.trainingLastCast;
  if (lc) {
    let ex = sr.x + 30;
    for (const el of lc.els.slice(0, 3)) { drawElementIcon(el, ex, sr.y + 24, 11); ex += 14; }
    label(lc.name, ex + 2, sr.y + 28, 11, '#ffe9a8');
  } else {
    label('â€”', sr.x + 30, sr.y + 28, 11, 'rgba(200,210,240,0.5)');
  }
  label('TOTAL: ' + Math.round(G.trainingTotal || 0), sr.x + 8, sr.y + 45, 9, '#f8fafc');
  label('DPS 3s: ' + trainingDps3().toFixed(1), sr.x + 120, sr.y + 45, 9, '#ffd166');
  const re = G.trainingLastReact;
  if (re && G.time - re.t < 2.5) {
    const bl = 0.6 + 0.4 * Math.sin(G.time * 10);
    label('REAKSI: ' + re.text, sr.x + 8, sr.y + 58, 9, rgba('#7ef0d0', bl));
  } else {
    label('REAKSI: â€”', sr.x + 8, sr.y + 58, 9, 'rgba(200,210,240,0.35)');
  }
  trainBtn(trainingStatsResetRect(), 'RESET', '#ffd166', false);
  // --- Buku resep cepat (klik = cast) ---
  if (G.trainingBook) {
    const cells = trainingBookRects();
    const fullW = 4 * 158 + 8, fullH = 9 * 22 + 30;
    ctx.fillStyle = 'rgba(6,5,12,0.82)';
    ctx.fillRect(14, 110, fullW, fullH);
    ctx.strokeStyle = 'rgba(200,170,255,0.4)';
    ctx.strokeRect(14.5, 110.5, fullW - 1, fullH - 1);
    label('BUKU RESEP CEPAT â€” klik untuk cast', 20, 124, 9, '#c85aff');
    for (const c of cells) {
      const hov = inRect(mouse.x, mouse.y, c);
      const sp = SPELLS[c.key];
      ctx.fillStyle = hov ? 'rgba(200,90,255,0.20)' : 'rgba(255,255,255,0.045)';
      ctx.fillRect(c.x, c.y, c.w, c.h);
      ctx.strokeStyle = hov ? 'rgba(200,90,255,0.8)' : 'rgba(200,170,255,0.22)';
      ctx.strokeRect(c.x + 0.5, c.y + 0.5, c.w - 1, c.h - 1);
      label(c.key, c.x + 6, c.y + 14, 9, '#e8c46a');
      label(sp ? sp.name : '', c.x + 40, c.y + 14, 8, 'rgba(225,232,248,0.8)', 'left', false);
    }
  }
}

// ---------------------------------------------------------------- Mobile / Touch UI
export function drawTouchUI() {
  if (!touch.enabled) return;
  const rc = touchControlRects();
  const t = G.time;
  const pressK = (k) => {
    const at = touch.buttons[k];
    return at === undefined ? 0 : clamp(1 - (t - at) / 0.16, 0, 1);
  };
  const btn = (r, key, txt, col, big) => {
    const k = pressK(key);
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1 + k * 0.08, 1 + k * 0.08);
    ctx.translate(-cx, -cy);
    ctx.fillStyle = k > 0 ? rgba(col, 0.34) : 'rgba(10,10,18,0.46)';
    ctx.fillRect(Math.floor(r.x), Math.floor(r.y), r.w, r.h);
    ctx.strokeStyle = rgba(col, k > 0 ? 0.95 : 0.55);
    ctx.lineWidth = k > 0 ? 2 : 1;
    ctx.strokeRect(Math.floor(r.x) + 0.5, Math.floor(r.y) + 0.5, r.w - 1, r.h - 1);
    // sudut pixel
    ctx.fillStyle = rgba(col, 0.85);
    ctx.fillRect(Math.floor(r.x), Math.floor(r.y), 4, 1);
    ctx.fillRect(Math.floor(r.x), Math.floor(r.y), 1, 4);
    ctx.fillRect(Math.floor(r.x + r.w - 4), Math.floor(r.y + r.h - 1), 4, 1);
    ctx.fillRect(Math.floor(r.x + r.w - 1), Math.floor(r.y + r.h - 4), 1, 4);
    label(txt, cx, cy + (big ? 5 : 4), big ? 16 : 11, col, 'center', true, false);
    ctx.restore();
  };
  // Joystick kiri
  const j = touch.joy;
  const jx = j.active ? j.baseX : rc.joyHint.x;
  const jy = j.active ? j.baseY : rc.joyHint.y;
  ctx.fillStyle = `rgba(10,10,18,${j.active ? 0.34 : 0.18})`;
  ctx.beginPath(); ctx.ellipse(Math.floor(jx), Math.floor(jy), 58, 40, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = `rgba(160,180,220,${j.active ? 0.55 : 0.25})`;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(Math.floor(jx), Math.floor(jy), 58, 40, 0, 0, TAU); ctx.stroke();
  const kx = jx + (j.dx || 0) * 42, ky = jy + (j.dy || 0) * 28;
  ctx.fillStyle = `rgba(160,180,220,${j.active ? 0.55 : 0.3})`;
  ctx.beginPath(); ctx.ellipse(Math.floor(kx), Math.floor(ky), 24, 17, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = `rgba(220,230,255,${j.active ? 0.8 : 0.4})`;
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.ellipse(Math.floor(kx), Math.floor(ky), 24, 17, 0, 0, TAU); ctx.stroke();
  if (!j.active) label('MOVE', rc.joyHint.x, rc.joyHint.y + 2, 9, 'rgba(200,210,240,0.5)', 'center', false, false);
  // Tombol kanan
  for (const el of ['Q', 'W', 'E', 'R']) btn(rc.elements[el], 'el:' + el, el, ELEMENTS[el].light, false);
  btn(rc.cast, 'cast', 'CAST', '#ffe9a8', true);
  btn(rc.dash, 'dash', 'DASH', '#7ef0d0', false);
  btn(rc.clear, 'clear', 'C', '#ff8a8a', false);
  btn(rc.book, 'book', 'TAB', '#c85aff', false);
  btn(rc.pause, 'pause', 'II', '#a5d8ff', false);
}

// Bagian layar di atas dunia (dipanggil engine tiap frame setelah render()).
export function drawScreenUI() {
  if (G.state === 'playing' || G.state === 'paused' || G.state === 'shop') drawHUD();
  if (G.state === 'playing') drawTouchUI();
  if (G.training && (G.state === 'playing' || G.state === 'paused')) drawTrainingUI();
  if (G.state !== 'playing') drawOverlays();
  else drawFloatingBanner();
}

// ---------------------------------------------------------------- Altar Alkimia
function drawShopButton(r, title, sub, enabled, accent = '#e8c46a') {
  const hov = inRect(mouse.x, mouse.y, r);
  ctx.fillStyle = enabled ? (hov ? 'rgba(60,54,30,0.95)' : 'rgba(30,28,20,0.9)') : 'rgba(18,18,24,0.8)';
  ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.strokeStyle = enabled ? rgba(accent, hov ? 1 : 0.6) : 'rgba(120,120,140,0.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
  label(title, r.x + r.w / 2, r.y + 18, 12, enabled ? T_MAIN : 'rgba(160,170,195,0.5)', 'center');
  label(sub, r.x + r.w / 2, r.y + 32, 10, enabled ? accent : 'rgba(160,170,195,0.35)', 'center');
}
export function drawShop() {
  const sh = G.shop;
  const rc = shopRects();
  if (!sh) return;
  ctx.fillStyle = 'rgba(6,6,12,0.86)';
  ctx.fillRect(0, 0, W, H);
  // Panel
  ctx.fillStyle = 'rgba(16,14,28,0.97)';
  ctx.fillRect(rc.panel.x, rc.panel.y, rc.panel.w, rc.panel.h);
  ctx.strokeStyle = 'rgba(232,196,106,0.6)';
  ctx.lineWidth = 1;
  ctx.strokeRect(rc.panel.x + 0.5, rc.panel.y + 0.5, rc.panel.w - 1, rc.panel.h - 1);
  label('ALTAR ALKIMIA', W / 2, rc.panel.y + 30, 22, T_GOLD, 'center');
  label('GELOMBANG ' + sh.wave + ' SELESAI · pilih Relic, minum potion, atau lanjut', W / 2, rc.panel.y + 50, 11, T_SUB, 'center');
  // Gold kanan atas panel.
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.arc(rc.panel.x + rc.panel.w - 96, rc.panel.y + 30, 6, 0, TAU); ctx.fill();
  ctx.fillStyle = '#8a5a12'; ctx.fillRect(rc.panel.x + rc.panel.w - 98, rc.panel.y + 26, 2, 5);
  label(Math.floor(G.gold || 0) + ' GOLD', rc.panel.x + rc.panel.w - 84, rc.panel.y + 34, 14, T_GOLD);
  if ((G.relics || []).length >= 5) label('SLOT PENUH 5/5 · jual 1 relic di bawah', rc.panel.x + rc.panel.w - 24, rc.panel.y + 54, 10, '#ff8a8a', 'right');
  // Grace period: isi panel diredupkan sebentar (klik/shortcut diabaikan).
  const shopLocked = overlayLocked();
  ctx.globalAlpha = shopLocked ? 0.5 : 1;
  // 3 Kartu Relic.
  sh.cards.forEach((card, i) => {
    const rr = rc.cards[i];
    if (!rr) return;
    const r = relicById(card.id);
    if (!r) return;
    const hov = inRect(mouse.x, mouse.y, rr);
    const full = (G.relics || []).length >= 5;
    const afford = (G.gold || 0) >= card.price;
    ctx.fillStyle = card.sold ? 'rgba(10,10,18,0.55)' : hov ? 'rgba(42,38,64,0.96)' : 'rgba(24,22,38,0.96)';
    ctx.fillRect(rr.x, rr.y, rr.w, rr.h);
    ctx.strokeStyle = card.sold ? 'rgba(120,120,140,0.3)' : rgba(r.color, hov ? 1 : 0.65);
    ctx.lineWidth = hov ? 2 : 1;
    ctx.strokeRect(rr.x + 0.5, rr.y + 0.5, rr.w - 1, rr.h - 1);
    if (card.sold) {
      label('TERJUAL', rr.x + rr.w / 2, rr.y + rr.h / 2, 16, 'rgba(160,170,195,0.5)', 'center');
      return;
    }
    // Ikon
    ctx.fillStyle = rgba(r.color, 0.18);
    ctx.fillRect(rr.x + rr.w / 2 - 26, rr.y + 20, 52, 52);
    ctx.strokeStyle = rgba(r.color, 0.6);
    ctx.strokeRect(rr.x + rr.w / 2 - 25.5, rr.y + 20.5, 51, 51);
    if (!drawIcon(r.icon, rr.x + rr.w / 2, rr.y + 46, 44)) label(r.glyph, rr.x + rr.w / 2, rr.y + 60, 30, r.color, 'center');
    label('[' + (i + 1) + ']', rr.x + 8, rr.y + 17, 10, T_SUB);
    label(r.name, rr.x + rr.w / 2, rr.y + 95, 15, T_MAIN, 'center');
    label(r.tag || '', rr.x + rr.w / 2, rr.y + 112, 11, T_GOLD, 'center');
    wrapText(r.short || r.desc, rr.w - 28, 11).slice(0, 3).forEach((ln, j) => {
      label(ln, rr.x + 14, rr.y + 131 + j * 14, 11, T_SUB, 'left', false);
    });
    label(card.price + ' GOLD', rr.x + rr.w / 2, rr.y + rr.h - 12, 14, (afford && !full) ? T_GOLD : '#ff8a8a', 'center');
  });
  // Tombol.
  drawShopButton(rc.potion, 'POTION HP', sh.potionPrice + ' GOLD · +40% HP', (G.gold || 0) >= sh.potionPrice, '#ff8a9a');
  drawIcon('item1', rc.potion.x + 18, rc.potion.y + rc.potion.h / 2, 24);
  drawShopButton(rc.reroll, 'RE-ROLL TOKO', sh.rerollCost + ' GOLD', (G.gold || 0) >= sh.rerollCost, '#7ef0d0');
  drawShopButton(rc.cont, 'LANJUT WAVE ' + (sh.wave + 1), 'ENTER / SPACE', true, '#e8c46a');
  // Relic milik pemain (klik untuk jual).
  label('RELIC KAMU · klik untuk jual (50% harga):', rc.panel.x + 40, rc.panel.y + 362, 10, T_SUB);
  rc.sell.forEach((sl, i) => {
    const id = (G.relics || [])[i];
    const r = id ? relicById(id) : null;
    const hov = inRect(mouse.x, mouse.y, sl);
    ctx.fillStyle = r ? rgba(r.color, hov ? 0.35 : 0.15) : 'rgba(255,255,255,0.04)';
    ctx.fillRect(sl.x, sl.y, sl.w, sl.h);
    ctx.strokeStyle = r ? rgba(r.color, hov ? 1 : 0.6) : 'rgba(200,220,255,0.15)';
    ctx.strokeRect(sl.x + 0.5, sl.y + 0.5, sl.w - 1, sl.h - 1);
    if (r) { if (!drawIcon(r.icon, sl.x + sl.w / 2, sl.y + sl.h / 2, sl.h - 6)) label(r.glyph, sl.x + sl.w / 2, sl.y + 24, 16, r.color, 'center'); }
    if (r && hov) label(r.name + ' · JUAL', sl.x, sl.y - 6, 10, r.color);
  });
  label('[1-3] BELI · [R] RE-ROLL · [H] POTION · [ENTER] LANJUT', W / 2, rc.panel.y + rc.panel.h - 8, 10, T_SUB, 'center');
  ctx.globalAlpha = 1;
}
