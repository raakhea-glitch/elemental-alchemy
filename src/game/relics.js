// Elemental Alchemy 16-bit - relics.js
// Sistem Relic "ala Balatro" (5 slot), Gold/Essence, dan Altar Alkimia (shop antar-wave).
// Aturan main diubah lewat hook kecil; damage/HP/hitbox/resep tetap di modul aslinya.
import { inRect } from './constants.js';
import { sfxDeny, sfxPage, sfxPickup, sfxUpgrade, tone } from './audio.js';
import { G, markOverlayOpened, mouse, overlayLocked } from './state.js';

export const MAX_RELICS = 5;

// 8 Relic yang mengubah aturan main & saling bersinergi.
export const RELICS = [
  {
    id: 'catalyst', name: 'Catalyst Coin', glyph: 'C', icon: 'light1', color: '#ffd166', price: 10,
    tag: '+0,1x Mult / reaksi', short: 'Reaksi elemen: +0,1x Mult per reaksi (per wave).',
    desc: 'Tiap reaksi elemen (STEAM/COMBUST/FREEZE/FLARE): +0,1x Mult sihir selama wave (reset tiap wave).'
  },
  {
    id: 'twin', name: 'Twin Vial', glyph: 'T', icon: 'item2', color: '#7ef0d0', price: 11,
    tag: '2 proyektil', short: 'Proyektil 1-elemen menjadi 2 proyektil.',
    desc: 'Proyektil 1-elemen menembak 2 proyektil sekaligus (ukuran lebih kecil, spread tipis).'
  },
  {
    id: 'glass', name: 'Glass Vial', glyph: 'G', icon: 'item1', color: '#ff8a9a', price: 12,
    tag: 'x2,0 Mult · HP -30%', short: 'Semua damage x2,0 · Max HP -30%.',
    desc: 'Semua damage x2,0 Mult. Tapi Max HP -30%. High risk, high reward.'
  },
  {
    id: 'echo', name: 'Echo Ring', glyph: 'E', icon: 'thunder3', color: '#a78bfa', price: 12,
    tag: '25% retrigger', short: '25% sihir terpicu ulang 0,25 dtk.',
    desc: '25% peluang sihir terpicu ulang (ECHO) 0,25 dtk kemudian tanpa memakai charge.'
  },
  {
    id: 'brew', name: 'Fresh Brew Mug', glyph: 'B', icon: 'item5', color: '#d2a24a', price: 10,
    tag: '+15 Flat · +20% recharge', short: 'Resep berbeda: +15 damage & +20% recharge.',
    desc: 'Resep berbeda dari cast sebelumnya: +15 Base Damage & +20% Recharge Speed (5 dtk).'
  },
  {
    id: 'volatile', name: 'Volatile Flask', glyph: 'V', icon: 'weapon5', color: '#ff6b35', price: 12,
    tag: 'x1,5 Mult · radius +30%', short: 'Overcharge: radius +30% dan x1,5 Mult.',
    desc: 'Sihir 3-elemen Overcharge: radius ledakan +30% dan x1,5 Mult.'
  },
  {
    id: 'frostbite', name: 'Frostbite Fang', glyph: 'F', icon: 'weapon4', color: '#a5d8ff', price: 11,
    tag: 'x1,6 Mult', short: 'Musuh CHILL/FROZEN: x1,6 Mult.',
    desc: 'Serangan ke musuh berstatus CHILL/FROZEN: x1,6 Mult.'
  },
  {
    id: 'golden', name: 'Golden Alembic', glyph: 'A', icon: 'light2', color: '#e8c46a', price: 9,
    tag: '+50% Gold', short: '+50% Gold dari musuh yang dikalahkan.',
    desc: '+50% Gold/Essence dari setiap musuh yang dikalahkan.'
  }
];
export function relicById(id) { return RELICS.find(r => r.id === id) || null; }
export function hasRelic(id) { return (G.relics || []).includes(id); }

// ---------------------------------------------------------------- damage hooks
export function onElementReaction() {
  if (!hasRelic('catalyst')) return 0;
  G.waveMultStacks = (G.waveMultStacks || 0) + 1;
  return G.waveMultStacks;
}
export function relicFlatDamage() {
  return (hasRelic('brew') && (G.brewBuffT || 0) > 0) ? 15 : 0;
}
export function relicRechargeMul() {
  return (hasRelic('brew') && (G.brewBuffT || 0) > 0) ? 1.2 : 1;
}
export function relicGoldMul() { return hasRelic('golden') ? 1.5 : 1; }
export function relicDamageMult(e, opts = {}) {
  let m = 1;
  if (hasRelic('glass')) m *= 2.0;
  if (hasRelic('volatile') && (G.castTier || 1) >= 3) m *= 1.5;
  if (hasRelic('frostbite') && e && e.st && (e.st.freeze > 0 || e.st.slow > 0)) m *= 1.6;
  if (hasRelic('catalyst') && (G.waveMultStacks || 0) > 0) m *= 1 + 0.1 * G.waveMultStacks;
  return m;
}
export function waveMultReset() { G.waveMultStacks = 0; }

// ---------------------------------------------------------------- HUD rects
export function hudRelicRects() {
  const out = [];
  for (let i = 0; i < MAX_RELICS; i++) out.push({ x: 200 + i * 21, y: 13, w: 18, h: 18, i });
  return out;
}

// ---------------------------------------------------------------- shop rects
export function shopRects() {
  const px = 110, py = 60, pw = 740, ph = 430;
  const cards = [0, 1, 2].map(i => ({ x: px + 40 + i * 220, y: py + 70, w: 200, h: 200 }));
  return {
    panel: { x: px, y: py, w: pw, h: ph },
    cards,
    potion: { x: px + 40, y: py + 300, w: 200, h: 40 },
    reroll: { x: px + 260, y: py + 300, w: 180, h: 40 },
    cont: { x: px + 460, y: py + 300, w: 240, h: 40 },
    sell: [0, 1, 2, 3, 4].map(i => ({ x: px + 40 + i * 44, y: py + 370, w: 36, h: 36, i }))
  };
}

// ---------------------------------------------------------------- shop logic
function rollCards() {
  const owned = new Set(G.relics || []);
  const pool = RELICS.filter(r => !owned.has(r.id));
  const cards = [];
  while (cards.length < 3 && pool.length) {
    const i = Math.floor(Math.random() * pool.length);
    const r = pool[i];
    pool.splice(i, 1);
    cards.push({ id: r.id, price: r.price, sold: false });
  }
  return cards;
}
export function openShop() {
  if (!G.player) return;
  G.shop = { wave: G.wave, cards: rollCards(), rerollCost: 5, potionPrice: 6, t: 0 };
  G.state = 'shop';
  markOverlayOpened(); // grace period 500ms + bersihkan input tertahan
  G.player.moveTarget = null;
  G.player.queue.length = 0;
  sfxUpgrade();
}
export function buyRelic(i) {
  if (!G.shop || !G.player) return;
  const card = G.shop.cards[i];
  if (!card || card.sold) { sfxDeny(); return; }
  if ((G.relics || []).length >= MAX_RELICS) { sfxDeny(); return; }
  if (G.gold < card.price) { sfxDeny(); return; }
  G.gold -= card.price;
  G.relics.push(card.id);
  card.sold = true;
  const r = relicById(card.id);
  if (card.id === 'glass') {
    G.player.maxHp = Math.max(20, Math.round(G.player.maxHp * 0.7));
    G.player.hp = Math.min(G.player.hp, G.player.maxHp);
    G.player.hpTrail = Math.min(G.player.hpTrail === undefined ? G.player.hp : G.player.hpTrail, G.player.maxHp);
  }
  sfxUpgrade();
  tone(880, 0.1, 'triangle', 0.08, 1320);
  if (r) G.banner = { title: 'RELIC: ' + r.name, sub: r.desc, t: 2.6 };
}
export function sellRelic(i) {
  if (!G.shop || !G.player) return;
  const id = (G.relics || [])[i];
  if (!id) { sfxDeny(); return; }
  const r = relicById(id);
  G.relics.splice(i, 1);
  G.gold += Math.max(2, Math.floor((r ? r.price : 4) / 2));
  if (id === 'glass') {
    G.player.maxHp = Math.round(G.player.maxHp / 0.7);
    G.player.hp = Math.min(G.player.maxHp, G.player.hp + 10);
  }
  sfxPage();
  tone(520, 0.08, 'square', 0.06, 260);
}
export function rerollShop() {
  if (!G.shop || !G.player) return;
  if (G.gold < G.shop.rerollCost) { sfxDeny(); return; }
  G.gold -= G.shop.rerollCost;
  G.shop.rerollCost += 5;
  G.shop.cards = rollCards();
  sfxPage();
  tone(660, 0.07, 'triangle', 0.06, 990);
}
export function buyPotion() {
  if (!G.shop || !G.player) return;
  if (G.gold < G.shop.potionPrice) { sfxDeny(); return; }
  G.gold -= G.shop.potionPrice;
  const heal = Math.round(G.player.maxHp * 0.4);
  G.player.hp = Math.min(G.player.maxHp, G.player.hp + heal);
  G.player.hpTrail = Math.max(G.player.hpTrail === undefined ? 0 : G.player.hpTrail, G.player.hp);
  sfxPickup();
  tone(520, 0.12, 'sine', 0.08, 780);
}
export function continueFromShop() {
  if (!G.shop) return;
  G.shopDoneWave = G.shop.wave;
  G.shop = null;
  G.state = 'playing';
  G.waveCooldown = 0.8;
  sfxPage();
}
export function handleShopClick(x, y) {
  if (G.state !== 'shop' || !G.shop) return false;
  const rc = shopRects();
  for (let i = 0; i < rc.cards.length; i++) if (inRect(x, y, rc.cards[i])) { buyRelic(i); return true; }
  if (inRect(x, y, rc.potion)) { buyPotion(); return true; }
  if (inRect(x, y, rc.reroll)) { rerollShop(); return true; }
  if (inRect(x, y, rc.cont)) { continueFromShop(); return true; }
  for (const sl of rc.sell) if (inRect(x, y, sl)) { sellRelic(sl.i); return true; }
  return true; // klik di overlay tidak menembus ke game
}
export function handleShopKey(code) {
  if (G.state !== 'shop' || !G.shop) return false;
  if (overlayLocked()) return true; // grace period: abaikan shortcut

  if (code === 'Digit1') buyRelic(0);
  else if (code === 'Digit2') buyRelic(1);
  else if (code === 'Digit3') buyRelic(2);
  else if (code === 'KeyR') rerollShop();
  else if (code === 'KeyH') buyPotion();
  else if (code === 'Enter' || code === 'Space' || code === 'Escape') continueFromShop();
  return true;
}
