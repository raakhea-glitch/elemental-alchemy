// Elemental Alchemy 16-bit - biomes.js
// Bioma arena dinamis: palet lantai, obor, partikel ambien, dan nama bioma.
// Lantai sengaja tetap gelap & kalem agar sihir 3-layer dan musuh selalu menonjol.
export const BIOMES = {
  moss_dungeon: {
    id: 'moss_dungeon',
    name: 'DUNGEON BATU LUMUT',
    ambient: 'dust',
    floor: {
      base: '#0b0b12',
      tint: [-6, 2, -4],
      grout: 'rgba(6,6,12,0.85)',
      highlight: 'rgba(190,220,180,0.045)',
      crack: 'rgba(10,10,18,0.8)',
      detail: 'rgba(58,96,58,0.55)',
      detailChance: 0.09,
      detailMode: 'moss',
      rune: 'rgba(140,220,160,0.10)',
      runeInner: 'rgba(140,220,160,0.07)',
      wallBase: '#14141f',
      wallTint: [0, 2, -2],
      pillar: ['#262636', '#343448', '#1a1a26', '#3a3a50'],
      vine: 'rgba(46,84,53,0.55)'
    },
    torch: { outer: '#ff5a1f', mid: '#ff9a3d', core: '#ffd166', white: '#fff3c4', glow: '255,150,60' }
  },
  magma_cavern: {
    id: 'magma_cavern',
    name: 'KAWAH MAGMA',
    ambient: 'ember',
    floor: {
      base: '#100808',
      tint: [10, -12, -14],
      grout: 'rgba(8,4,4,0.9)',
      highlight: 'rgba(255,150,90,0.05)',
      crack: 'rgba(10,4,4,0.85)',
      detail: 'rgba(120,40,16,0.6)',
      detailChance: 0.10,
      detailMode: 'ember',
      emberVein: 'rgba(255,90,30,0.35)',
      rune: 'rgba(255,138,61,0.10)',
      runeInner: 'rgba(255,90,30,0.07)',
      wallBase: '#1a1012',
      wallTint: [8, -2, -4],
      pillar: ['#3a2426', '#503034', '#241416', '#5a3438'],
      vine: 'rgba(120,40,16,0.6)'
    },
    torch: { outer: '#ff2a0f', mid: '#ff5a1f', core: '#ffb347', white: '#ffe08a', glow: '255,90,40' }
  },
  frost_sanctum: {
    id: 'frost_sanctum',
    name: 'KUIL ES KUNO',
    ambient: 'snow',
    floor: {
      base: '#0a0e16',
      tint: [-10, -2, 14],
      grout: 'rgba(5,8,14,0.88)',
      highlight: 'rgba(190,225,255,0.06)',
      crack: 'rgba(8,12,20,0.8)',
      detail: 'rgba(165,216,255,0.30)',
      detailChance: 0.10,
      detailMode: 'frost',
      frostRim: 'rgba(165,216,255,0.14)',
      rune: 'rgba(165,216,255,0.12)',
      runeInner: 'rgba(165,216,255,0.08)',
      wallBase: '#101624',
      wallTint: [-4, 0, 8],
      pillar: ['#22304a', '#2e405e', '#16202f', '#3a506e'],
      vine: 'rgba(140,200,230,0.45)'
    },
    torch: { outer: '#1f6aff', mid: '#4dabf7', core: '#a5d8ff', white: '#eaf7ff', glow: '120,190,255' }
  }
};
// Wave 1-3 lumut, 4-6 magma, 7+ es.
export function biomeForWave(wave) {
  const w = Math.max(1, wave || 1);
  if (w <= 3) return BIOMES.moss_dungeon;
  if (w <= 6) return BIOMES.magma_cavern;
  return BIOMES.frost_sanctum;
}
