// Level Cap Calculator & Nuzlocke Anti-Cheat Companion (supports live ROM extraction + curated presets)

export interface GymCapEntry {
  id: string;
  label: string;
  leader: string;
  baseCap: number;
}

export interface GameCapPreset {
  id: string;
  name: string;
  gen: number;
  caps: GymCapEntry[];
}

export const GAME_LEVEL_CAPS: GameCapPreset[] = [
  {
    id: 'platinum',
    name: 'Pokémon Platino (Gen 4)',
    gen: 4,
    caps: [
      { id: 'g1', label: 'Medalla 1', leader: 'Roco (Roark)', baseCap: 14 },
      { id: 'g2', label: 'Medalla 2', leader: 'Gardenia', baseCap: 22 },
      { id: 'g3', label: 'Medalla 3', leader: 'Fantina', baseCap: 26 },
      { id: 'g4', label: 'Medalla 4', leader: 'Brega (Maylene)', baseCap: 32 },
      { id: 'g5', label: 'Medalla 5', leader: 'Mananti (Wake)', baseCap: 37 },
      { id: 'g6', label: 'Medalla 6', leader: 'Acerón (Byron)', baseCap: 41 },
      { id: 'g7', label: 'Medalla 7', leader: 'Inverna (Candice)', baseCap: 44 },
      { id: 'g8', label: 'Medalla 8', leader: 'Lectro (Volkner)', baseCap: 50 },
      { id: 'e4', label: 'Alto Mando / Campeona', leader: 'Cintia (Cynthia)', baseCap: 62 },
    ],
  },
  {
    id: 'renegade_platinum',
    name: 'Following Renegade Platinum (Hack Gen 4)',
    gen: 4,
    caps: [
      { id: 'g1', label: 'Medalla 1', leader: 'Roco (Roark)', baseCap: 16 },
      { id: 'g2', label: 'Medalla 2', leader: 'Gardenia', baseCap: 26 },
      { id: 'g3', label: 'Medalla 3', leader: 'Fantina', baseCap: 33 },
      { id: 'g4', label: 'Medalla 4', leader: 'Brega (Maylene)', baseCap: 39 },
      { id: 'g5', label: 'Medalla 5', leader: 'Mananti (Wake)', baseCap: 44 },
      { id: 'g6', label: 'Medalla 6', leader: 'Acerón (Byron)', baseCap: 53 },
      { id: 'g7', label: 'Medalla 7', leader: 'Inverna (Candice)', baseCap: 56 },
      { id: 'g8', label: 'Medalla 8', leader: 'Lectro (Volkner)', baseCap: 62 },
      { id: 'e4', label: 'Alto Mando / Campeona', leader: 'Cintia (Cynthia)', baseCap: 78 },
    ],
  },
  {
    id: 'hgss',
    name: 'HeartGold / SoulSilver (Gen 4)',
    gen: 4,
    caps: [
      { id: 'g1', label: 'Medalla 1', leader: 'Pegaso (Falkner)', baseCap: 13 },
      { id: 'g2', label: 'Medalla 2', leader: 'Antón (Bugsy)', baseCap: 17 },
      { id: 'g3', label: 'Medalla 3', leader: 'Blanca (Whitney)', baseCap: 19 },
      { id: 'g4', label: 'Medalla 4', leader: 'Morti (Morty)', baseCap: 25 },
      { id: 'g5', label: 'Medalla 5', leader: 'Aníbal (Chuck)', baseCap: 31 },
      { id: 'g6', label: 'Medalla 6', leader: 'Yasmina (Jasmine)', baseCap: 35 },
      { id: 'g7', label: 'Medalla 7', leader: 'Fredo (Pryce)', baseCap: 34 },
      { id: 'g8', label: 'Medalla 8', leader: 'Débora (Clair)', baseCap: 41 },
      { id: 'e4', label: 'Liga Johto', leader: 'Lance', baseCap: 50 },
      { id: 'red', label: 'Post-game', leader: 'Rojo (Red)', baseCap: 88 },
    ],
  },
  {
    id: 'bw2',
    name: 'Negro 2 / Blanco 2 (Gen 5)',
    gen: 5,
    caps: [
      { id: 'g1', label: 'Medalla 1', leader: 'Cheren', baseCap: 13 },
      { id: 'g2', label: 'Medalla 2', leader: 'Hiedra (Roxie)', baseCap: 18 },
      { id: 'g3', label: 'Medalla 3', leader: 'Camus (Burgh)', baseCap: 24 },
      { id: 'g4', label: 'Medalla 4', leader: 'Camila (Elesa)', baseCap: 30 },
      { id: 'g5', label: 'Medalla 5', leader: 'Yakón (Clay)', baseCap: 33 },
      { id: 'g6', label: 'Medalla 6', leader: 'Gerania (Skyla)', baseCap: 39 },
      { id: 'g7', label: 'Medalla 7', leader: 'Lirio (Drayden)', baseCap: 48 },
      { id: 'g8', label: 'Medalla 8', leader: 'Ciprián (Marlon)', baseCap: 51 },
      { id: 'e4', label: 'Liga Teselia', leader: 'Iris', baseCap: 59 },
    ],
  },
  {
    id: 'oras',
    name: 'Rubí Omega / Zafiro Alfa (Gen 6 · 3DS)',
    gen: 6,
    caps: [
      { id: 'g1', label: 'Medalla 1', leader: 'Petra (Roxanne)', baseCap: 14 },
      { id: 'g2', label: 'Medalla 2', leader: 'Marcial (Brawly)', baseCap: 16 },
      { id: 'g3', label: 'Medalla 3', leader: 'Erico (Wattson)', baseCap: 21 },
      { id: 'g4', label: 'Medalla 4', leader: 'Candela (Flannery)', baseCap: 28 },
      { id: 'g5', label: 'Medalla 5', leader: 'Norman', baseCap: 30 },
      { id: 'g6', label: 'Medalla 6', leader: 'Alana (Winona)', baseCap: 35 },
      { id: 'g7', label: 'Medalla 7', leader: 'Vito y Leti', baseCap: 45 },
      { id: 'g8', label: 'Medalla 8', leader: 'Plubio (Wallace)', baseCap: 46 },
      { id: 'e4', label: 'Liga Hoenn', leader: 'Máximo (Steven)', baseCap: 59 },
    ],
  },
  {
    id: 'usum',
    name: 'Ultrasol / Ultraluna (Gen 7 · 3DS)',
    gen: 7,
    caps: [
      { id: 't1', label: 'Prueba 1', leader: 'Totem Gumshoos / Raticate', baseCap: 12 },
      { id: 'k1', label: 'Gran Prueba 1', leader: 'Kaudan (Hala)', baseCap: 16 },
      { id: 't2', label: 'Prueba 2', leader: 'Totem Araquanid', baseCap: 20 },
      { id: 't3', label: 'Prueba 3', leader: 'Totem Marowak', baseCap: 22 },
      { id: 't4', label: 'Prueba 4', leader: 'Totem Lurantis', baseCap: 24 },
      { id: 'k2', label: 'Gran Prueba 2', leader: 'Mayla (Olivia)', baseCap: 28 },
      { id: 't5', label: 'Prueba 5', leader: 'Totem Togedemaru', baseCap: 33 },
      { id: 't6', label: 'Prueba 6', leader: 'Totem Mimikyu', baseCap: 35 },
      { id: 'k3', label: 'Gran Prueba 3', leader: 'Denio (Nanu)', baseCap: 44 },
      { id: 't7', label: 'Prueba 7', leader: 'Totem Kommo-o', baseCap: 49 },
      { id: 'un', label: 'Jefe Historia', leader: 'Ultra-Necrozma', baseCap: 60 },
      { id: 'e4', label: 'Liga Alola', leader: 'Tilo (Hau)', baseCap: 60 },
    ],
  },
  {
    id: 'swsh',
    name: 'Espada / Escudo (Gen 8 · Switch)',
    gen: 8,
    caps: [
      { id: 'g1', label: 'Medalla 1 (Planta)', leader: 'Percy (Milo)', baseCap: 20 },
      { id: 'g2', label: 'Medalla 2 (Agua)', leader: 'Cathy (Nessa)', baseCap: 24 },
      { id: 'g3', label: 'Medalla 3 (Fuego)', leader: 'Naboru (Kabu)', baseCap: 27 },
      { id: 'g4', label: 'Medalla 4 (Lucha/Fantasma)', leader: 'Judith / Alistair (Bea / Allister)', baseCap: 36 },
      { id: 'g5', label: 'Medalla 5 (Hada)', leader: 'Sally (Opal)', baseCap: 38 },
      { id: 'g6', label: 'Medalla 6 (Roca/Hielo)', leader: 'Morris / Mel (Gordie / Melony)', baseCap: 42 },
      { id: 'g7', label: 'Medalla 7 (Siniestro)', leader: 'Nerio (Piers)', baseCap: 46 },
      { id: 'g8', label: 'Medalla 8 (Dragón)', leader: 'Roy (Raihan)', baseCap: 48 },
      { id: 'rose', label: 'Jefe Historia', leader: 'Presidente Rose', baseCap: 57 },
      { id: 'champ', label: 'Campeón Galar', leader: 'Lionel (Leon)', baseCap: 65 },
    ],
  },
  {
    id: 'emerald',
    name: 'Pokémon Esmeralda (Gen 3 · GBA)',
    gen: 3,
    caps: [
      { id: 'g1', label: 'Medalla 1', leader: 'Petra', baseCap: 15 },
      { id: 'g2', label: 'Medalla 2', leader: 'Marcial', baseCap: 19 },
      { id: 'g3', label: 'Medalla 3', leader: 'Erico', baseCap: 24 },
      { id: 'g4', label: 'Medalla 4', leader: 'Candela', baseCap: 29 },
      { id: 'g5', label: 'Medalla 5', leader: 'Norman', baseCap: 31 },
      { id: 'g6', label: 'Medalla 6', leader: 'Alana', baseCap: 33 },
      { id: 'g7', label: 'Medalla 7', leader: 'Vito y Leti', baseCap: 42 },
      { id: 'g8', label: 'Medalla 8', leader: 'Galano', baseCap: 46 },
      { id: 'e4', label: 'Liga Hoenn', leader: 'Plubio', baseCap: 58 },
    ],
  },
];

export function computeAdjustedCap(baseCap: number, trainerModifierPct: number): number {
  const scaled = Math.round(baseCap * (1 + trainerModifierPct / 100));
  return Math.max(1, Math.min(100, scaled));
}
