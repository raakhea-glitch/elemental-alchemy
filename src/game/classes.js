// Elemental Alchemy - classes.js
// Konfigurasi karakter yang bisa dimainkan. Tambah karakter ke-3 cukup di sini.
export const CLASS_DEFS = {
  alchemist: {
    id: 'alchemist',
    name: 'Alchemist',
    role: 'Mage · Jarak jauh',
    desc: 'Kontrol area, charge normal. Max HP 120.',
    color: '#8fd8e8',
    accent: '#4dabf7',
    icon: 'Q',
    maxHp: 120,
    speedMul: 1,
    melee: false
  },
  spellblade: {
    id: 'spellblade',
    name: 'Spellblade',
    role: 'Melee · Jarak dekat cepat',
    desc: 'Max HP 160, +15% kecepatan. Dual-Infusion pedang, Fury 3 bar, Weapon Finisher manual.',
    color: '#ffb347',
    accent: '#ff6b35',
    icon: 'R',
    maxHp: 160,
    speedMul: 1.15,
    melee: true,
    furyMax: 3,
    stanceCd: 0.5,
    defaultElement: 'Q'
  }
};
export const CLASS_ORDER = ['alchemist', 'spellblade'];
// Infusi elemen Spellblade (1 slot = blade dasar, 2 slot = dual-infusion).
export const STANCE_INFO = {
  Q: { name: 'Ignis',   sub: 'Bara · Burn',        kind: 'fire',  col: 'fire',  color: '#ff6b35', light: '#ffb347', blade: 'IGNIS BLADE' },
  W: { name: 'Glacies', sub: 'Es · Slow/Freeze',   kind: 'ice',   col: 'ice',   color: '#4dabf7', light: '#a5d8ff', blade: 'GLACIES BLADE' },
  E: { name: 'Terra',   sub: 'Batu · Berat',       kind: 'earth', col: 'earth', color: '#d9a441', light: '#f2d58a', blade: 'TERRA BLADE' },
  R: { name: 'Ventus',  sub: 'Angin · Cepat',      kind: 'wind',  col: 'wind',  color: '#7ee34a', light: '#d6ff9e', blade: 'VENTUS BLADE' }
};
// 6 Dual-Infusion (kunci kanonik urutan Q-W-E-R).
export const FUSION_INFO = {
  QW: { key: 'QW', name: 'STEAM BLADE',       sub: 'Uap panas · DOT area',   color: '#bfe4ff', light: '#e6f6ff' },
  QE: { key: 'QE', name: 'MAGMA GREATSWORD',  sub: 'Lava berat · genangan',  color: '#ff8a3d', light: '#ffd166' },
  QR: { key: 'QR', name: 'SOLAR WHIP',        sub: 'Cambuk api · jangkauan', color: '#ffcf6a', light: '#fff2b0' },
  WE: { key: 'WE', name: 'GLACIAL HAMMER',    sub: 'Beku + Shatter',         color: '#9fd8ff', light: '#d6fbff' },
  WR: { key: 'WR', name: 'FROST GALE',        sub: 'Cepat + serpihan es',    color: '#9fffe8', light: '#d6fff6' },
  ER: { key: 'ER', name: 'SANDSTORM CLEAVER', sub: 'Tarik + pusaran pasir',  color: '#e8cf8a', light: '#f7ecc4' }
};
export function fusionKey(core, edge) {
  if (!core || !edge || core === edge) return null;
  const order = { Q: 0, W: 1, E: 2, R: 3 };
  return order[core] <= order[edge] ? (core + edge) : (edge + core);
}
export function bladeInfo(core, edge) {
  const C = STANCE_INFO[core] || STANCE_INFO.Q;
  const E = STANCE_INFO[edge] || C;
  const fk = fusionKey(core, edge);
  const F = fk ? FUSION_INFO[fk] : null;
  return {
    core, edge,
    dual: core !== edge,
    key: fk || (core + core),
    name: F ? F.name : (C.blade || (C.name.toUpperCase() + ' BLADE')),
    sub: F ? F.sub : C.sub,
    color: F ? F.color : C.color,
    light: F ? F.light : C.light
  };
}
export function classDef(id) {
  return CLASS_DEFS[id] || CLASS_DEFS.alchemist;
}
