// Verified Pokémon Platinum ROM profiles (USA, EUR, Español, FR, DE, IT, JP, KR)
// Offsets sourced from Universal Pokémon Randomizer ZX gen4_offsets.ini

export interface PlatinumRomProfile {
  label: string;
  region: string;
  romCode: string;
  version: number;
  files: {
    wildPokemon: string;
    extraEncounters: string;
    pokemonStats: string;
    pokemonEvolutions: string;
    pokemonMovesets: string;
    moveData: string;
    trainerData: string;
    trainerPokemon: string;
    scripts: string;
  };
  starterOvlNumber: number;
  starterOffset: number;
  starterGraphicsPrefix: string;
  starterGraphicsPrefixInner: string;
  fieldOvlNumber: number;
  moveTutorMovesOffset: number;
  moveTutorCount: number;
  moveTutorBytesCount: number;
  moveTutorCompatOffset: number;
  moveTutorCompatBytesCount: number;
  hiddenItemTableOffset: number;
  hiddenItemCount: number;
  itemBallsScriptOffset: number;
  itemBallsSkip: number[];
}

const BASE_PLATINUM_FILES = {
  wildPokemon: 'fielddata/encountdata/pl_enc_data.narc',
  extraEncounters: 'arc/encdata_ex.narc',
  pokemonStats: 'poketool/personal/pl_personal.narc',
  pokemonEvolutions: 'poketool/personal/evo.narc',
  pokemonMovesets: 'poketool/personal/wotbl.narc',
  moveData: 'poketool/waza/pl_waza_tbl.narc',
  trainerData: 'poketool/trainer/trdata.narc',
  trainerPokemon: 'poketool/trainer/trpoke.narc',
  scripts: 'fielddata/script/scr_seq.narc',
};

const BASE_COMMON = {
  files: BASE_PLATINUM_FILES,
  starterOvlNumber: 78,
  starterOffset: 0x1bc0,
  starterGraphicsPrefix: '000222402104120C',
  starterGraphicsPrefixInner: '0290039002200002',
  fieldOvlNumber: 5,
  moveTutorCount: 38,
  moveTutorBytesCount: 12,
  moveTutorCompatBytesCount: 5,
  hiddenItemCount: 257,
  itemBallsScriptOffset: 404,
  itemBallsSkip: [25, 238, 321, 325, 326],
};

export const PLATINUM_PROFILES: PlatinumRomProfile[] = [
  {
    ...BASE_COMMON,
    label: 'Pokémon Platinum (USA)',
    region: 'USA',
    romCode: 'CPUE',
    version: 0,
    moveTutorMovesOffset: 0x2ff64,
    moveTutorCompatOffset: 0x3012c,
    hiddenItemTableOffset: 0xea378,
  },
  {
    ...BASE_COMMON,
    label: 'Pokémon Platinum (USA Rev 1)',
    region: 'USA Rev 1',
    romCode: 'CPUE',
    version: 1,
    moveTutorMovesOffset: 0x2ff64,
    moveTutorCompatOffset: 0x3012c,
    hiddenItemTableOffset: 0xea378,
  },
  {
    ...BASE_COMMON,
    label: 'Pokémon Platinum (Europa EN)',
    region: 'EUR',
    romCode: 'CPUE',
    version: 10,
    moveTutorMovesOffset: 0x2ff64,
    moveTutorCompatOffset: 0x3012c,
    hiddenItemTableOffset: 0xea378,
  },
  {
    ...BASE_COMMON,
    label: 'Pokémon Platino (Español)',
    region: 'ESP',
    romCode: 'CPUS',
    version: 0,
    moveTutorMovesOffset: 0x2ff6c,
    moveTutorCompatOffset: 0x30134,
    hiddenItemTableOffset: 0xea40c,
  },
  {
    ...BASE_COMMON,
    label: 'Pokémon Platine (Francés)',
    region: 'FRA',
    romCode: 'CPUF',
    version: 0,
    moveTutorMovesOffset: 0x2ff6c,
    moveTutorCompatOffset: 0x30134,
    hiddenItemTableOffset: 0xea400,
  },
  {
    ...BASE_COMMON,
    label: 'Pokémon Platin (Alemán)',
    region: 'GER',
    romCode: 'CPUD',
    version: 0,
    moveTutorMovesOffset: 0x2ff80,
    moveTutorCompatOffset: 0x30148,
    hiddenItemTableOffset: 0xea3d0,
  },
  {
    ...BASE_COMMON,
    label: 'Pokémon Platino (Italiano)',
    region: 'ITA',
    romCode: 'CPUI',
    version: 0,
    moveTutorMovesOffset: 0x2ff74,
    moveTutorCompatOffset: 0x3013c,
    hiddenItemTableOffset: 0xea394,
  },
  {
    ...BASE_COMMON,
    label: 'Pokémon Platinum (Japón)',
    region: 'JPN',
    romCode: 'CPUJ',
    version: 0,
    moveTutorMovesOffset: 0x2ff64,
    moveTutorCompatOffset: 0x3012c,
    hiddenItemTableOffset: 0xea378,
  },
  {
    ...BASE_COMMON,
    label: 'Pokémon Platinum (Corea)',
    region: 'KOR',
    romCode: 'CPUK',
    version: 0,
    moveTutorMovesOffset: 0x2ff5c,
    moveTutorCompatOffset: 0x30124,
    hiddenItemTableOffset: 0xeae00,
  },
];

export function detectPlatinumProfile(romCode: string, version: number): PlatinumRomProfile | null {
  const exact = PLATINUM_PROFILES.find(
    (p) => p.romCode === romCode && p.version === version
  );
  if (exact) return exact;
  // Fallback for patched hacks (e.g., Renegade Platinum) based on CPUE/CPUS
  const byCode = PLATINUM_PROFILES.find((p) => p.romCode === romCode);
  return byCode ?? null;
}

// Script & ARM9 constants for Platinum
export const PT_TM_DATA_PREFIX = 'D100D200D300D400';
export const PT_FRIENDSHIP_EVO_PREFIX = 'DC286AD3';
export const PT_SHEDINJA_LOCATOR = '492080000090281C0521';

export const PT_RIVAL_SCRIPT_FILES = [31, 36, 112, 123, 186, 427, 429, 1096];
export const PT_RIVAL_SCRIPT_MAGIC = new Uint8Array([
  0xde, 0x00, 0x0c, 0x80, 0x11, 0x00, 0x0c, 0x80, 0x83, 0x01, 0x1c, 0x00, 0x01,
]);

export const PT_TAG_SCRIPT_FILES = [2, 136, 201, 236];
export const PT_TAG_MAGIC_1 = new Uint8Array([0xde, 0x00, 0x0c, 0x80, 0x28, 0x00, 0x04, 0x80]);
export const PT_TAG_MAGIC_2 = new Uint8Array([0x11, 0x00, 0x0c, 0x80, 0x86, 0x01, 0x1c, 0x00, 0x01]);

export const PT_DPPT_ALTERNATE_SLOTS = [
  0, 1, 2, 3, 2, 3, 4, 5, 10, 11, 8, 9, 8, 9, 8, 9, 8, 9, 8, 9,
];
export const PT_HONEY_TREE_INDICES = [2, 3, 4];

// Trainer tags for Platinum (indices 1-based matching trdata.narc)
export type TrainerTagKind = 'GYM_LEADER' | 'GYM_TRAINER' | 'ELITE4' | 'CHAMPION' | 'BOSS' | 'RIVAL' | 'NORMAL';

export interface TrainerTagInfo {
  kind: TrainerTagKind;
  group: string;
  rivalStarterSlot?: 0 | 1 | 2;
}

export function buildPlatinumTrainerTags(): Map<number, TrainerTagInfo> {
  const m = new Map<number, TrainerTagInfo>();

  const setGroup = (kind: TrainerTagKind, group: string, ids: number[]) => {
    for (const id of ids) m.set(id, { kind, group });
  };

  setGroup('GYM_TRAINER', 'GYM1', [0xf4, 0xf5]);
  setGroup('GYM_TRAINER', 'GYM2', [0x144, 0x103, 0x104, 0x15c]);
  setGroup('GYM_TRAINER', 'GYM3', [0x165, 0x145, 0x154, 0x157, 0x118, 0x11c]);
  setGroup('GYM_TRAINER', 'GYM4', [0x135, 0x136, 0x137, 0x138]);
  setGroup('GYM_TRAINER', 'GYM5', [0x1f1, 0x1f2, 0x191, 0x153, 0x125, 0x1e3]);
  setGroup('GYM_TRAINER', 'GYM6', [0x13a, 0x100, 0x101, 0x117, 0x16f, 0xe8, 0x11b]);
  setGroup('GYM_TRAINER', 'GYM7', [0x10c, 0x10d, 0x10e, 0x10f, 0x33b, 0x33c]);
  setGroup('GYM_TRAINER', 'GYM8', [0x158, 0x155, 0x12d, 0x12e, 0x12f, 0x11d, 0x119, 0x14b]);

  // Gym Leaders (Roark, Gardenia, Fantina, Maylene, Wake, Byron, Candice, Volkner + Battleground)
  setGroup('GYM_LEADER', 'GYM1', [0xf6, 0x35a]);
  setGroup('GYM_LEADER', 'GYM2', [0x13b, 0x359]);
  setGroup('GYM_LEADER', 'GYM3', [0x13e, 0x35c]);
  setGroup('GYM_LEADER', 'GYM4', [0x13d, 0x356]);
  setGroup('GYM_LEADER', 'GYM5', [0x13c, 0x35b]);
  setGroup('GYM_LEADER', 'GYM6', [0xfa, 0x358]);
  setGroup('GYM_LEADER', 'GYM7', [0x13f, 0x355]);
  setGroup('GYM_LEADER', 'GYM8', [0x140, 0x357, 0x399]);

  // Elite Four & Champion Cynthia (+ rematches)
  setGroup('ELITE4', 'ELITE1', [0x105, 0x362]);
  setGroup('ELITE4', 'ELITE2', [0x106, 0x363]);
  setGroup('ELITE4', 'ELITE3', [0x107, 0x364, 0x39a]);
  setGroup('ELITE4', 'ELITE4', [0x108, 0x365]);
  setGroup('CHAMPION', 'CHAMPION', [0x10b, 0x366]);

  // Team Galactic Commanders & Cyrus
  setGroup('BOSS', 'CYRUS', [0x391, 0x193, 0x194]);
  setGroup('BOSS', 'MARS', [0x127, 0x195, 0x210, 0x39e]);
  setGroup('BOSS', 'JUPITER', [0x196, 0x197, 0x39f]);
  setGroup('BOSS', 'SATURN', [0x198, 0x199]);

  // Rival Barry consecutive triplets: base+0 = vs player Turtwig (Barry picks Chimchar = slot 1),
  // base+1 = vs player Chimchar (Barry picks Piplup = slot 2), base+2 = vs player Piplup (Barry picks Turtwig = slot 0)
  const rivalBases = [0x353, 0xf8, 0x1d7, 0x1da, 0x1dd, 0x1e0, 0x346, 0x349, 0x368];
  for (let idx = 0; idx < rivalBases.length; idx++) {
    const base = rivalBases[idx];
    m.set(base, { kind: 'RIVAL', group: `RIVAL${idx + 1}`, rivalStarterSlot: 1 });
    m.set(base + 1, { kind: 'RIVAL', group: `RIVAL${idx + 1}`, rivalStarterSlot: 2 });
    m.set(base + 2, { kind: 'RIVAL', group: `RIVAL${idx + 1}`, rivalStarterSlot: 0 });
  }
  // Tag battle Rival 6
  m.set(0x26b, { kind: 'RIVAL', group: 'RIVAL6', rivalStarterSlot: 1 });
  m.set(0x26c, { kind: 'RIVAL', group: 'RIVAL6', rivalStarterSlot: 2 });
  m.set(0x25f, { kind: 'RIVAL', group: 'RIVAL6', rivalStarterSlot: 0 });

  return m;
}
