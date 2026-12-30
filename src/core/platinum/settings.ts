// Typed configuration schema, 1-click presets, and WhatsApp-shareable Config Code codec

export type PresetId = 'classic' | 'hardcore' | 'chaos' | 'vanilla_plus' | 'custom';

export interface RandomizerSettings {
  seed: string;

  // 1. Starters
  startersMode: 'unchanged' | 'random_any' | 'random_3stage' | 'random_elemental' | 'custom';
  customStarters: [number, number, number];
  startersNoLegendaries: boolean;

  // 2. Wild Encounters
  wildMode: 'unchanged' | 'random_all' | 'area_1to1' | 'global_1to1';
  wildSimilarStrength: boolean;
  wildCatchEmAll: boolean;
  wildNoLegendaries: boolean;
  wildUseTimeOfDay: boolean;
  wildLevelModifierPct: number; // -50 to +100

  // 3. Trainers & Bosses
  trainersMode: 'unchanged' | 'random_all' | 'type_themed_bosses';
  trainersSimilarStrength: boolean;
  trainersNoLegendaries: boolean;
  trainersRivalCarriesStarter: boolean;
  trainersLevelModifierPct: number; // -50 to +100
  trainersBossExtraPokemon: number; // 0 to 3 (up to 6 total)
  trainersForceFullyEvolvedAt: number; // 0 = off, else e.g. 36
  trainersBossMaxIVs: boolean;
  trainersRandomHeldItems: boolean;

  // 4. Pokemon Attributes (Stats, Types, Abilities, Evolutions)
  statsMode: 'unchanged' | 'shuffle' | 'random_same_bst' | 'random_free';
  statsFollowEvolutions: boolean;

  typesMode: 'unchanged' | 'random_all';
  typesFollowEvolutions: boolean;

  abilitiesMode: 'unchanged' | 'random_all';
  abilitiesAllowDual: boolean;
  abilitiesBanBroken: boolean;
  abilitiesFollowEvolutions: boolean;

  evosRemoveImpossible: boolean;
  evosEasierHappiness: boolean;
  evosRandomMode: 'unchanged' | 'random_similar' | 'random_same_type' | 'random_any';
  evosLimit3Stages: boolean;

  // 5. Moves, Learnsets, TMs & Tutors
  learnsetsMode: 'unchanged' | 'random_prefer_same_type' | 'random_any';
  learnsetsStartWith4Moves: boolean;
  learnsetsGuaranteeDamaging: boolean;
  learnsetsNoGameBreakingEarly: boolean;
  learnsetsOrderByPower: boolean;

  tmsMode: 'unchanged' | 'random_all';
  tmCompatMode: 'unchanged' | 'prefer_same_type' | 'random_balanced' | 'full_compat';
  hmFullCompat: boolean;
  tutorsRandomize: boolean;
  tutorsFullCompat: boolean;

  movesRandomPower: boolean;
  movesRandomTypes: boolean;
  movesRandomCategory: boolean;

  // 6. Static Pokemon & Field Items
  staticsMode: 'unchanged' | 'swap_legend_for_legend' | 'random_any';
  fieldItemsMode: 'unchanged' | 'shuffle' | 'random_safe';
  fieldItemsIncludeTMs: boolean;
}

export const DEFAULT_SETTINGS: RandomizerSettings = {
  seed: '',
  startersMode: 'random_3stage',
  customStarters: [387, 390, 393],
  startersNoLegendaries: true,

  wildMode: 'area_1to1',
  wildSimilarStrength: true,
  wildCatchEmAll: true,
  wildNoLegendaries: true,
  wildUseTimeOfDay: true,
  wildLevelModifierPct: 0,

  trainersMode: 'type_themed_bosses',
  trainersSimilarStrength: true,
  trainersNoLegendaries: true,
  trainersRivalCarriesStarter: true,
  trainersLevelModifierPct: 5,
  trainersBossExtraPokemon: 1,
  trainersForceFullyEvolvedAt: 36,
  trainersBossMaxIVs: false,
  trainersRandomHeldItems: false,

  statsMode: 'unchanged',
  statsFollowEvolutions: true,
  typesMode: 'unchanged',
  typesFollowEvolutions: true,
  abilitiesMode: 'random_all',
  abilitiesAllowDual: true,
  abilitiesBanBroken: true,
  abilitiesFollowEvolutions: true,

  evosRemoveImpossible: true,
  evosEasierHappiness: true,
  evosRandomMode: 'unchanged',
  evosLimit3Stages: true,

  learnsetsMode: 'random_prefer_same_type',
  learnsetsStartWith4Moves: true,
  learnsetsGuaranteeDamaging: true,
  learnsetsNoGameBreakingEarly: true,
  learnsetsOrderByPower: true,

  tmsMode: 'random_all',
  tmCompatMode: 'prefer_same_type',
  hmFullCompat: true,
  tutorsRandomize: true,
  tutorsFullCompat: false,

  movesRandomPower: false,
  movesRandomTypes: false,
  movesRandomCategory: false,

  staticsMode: 'swap_legend_for_legend',
  fieldItemsMode: 'random_safe',
  fieldItemsIncludeTMs: true,
};

export interface PresetMeta {
  id: Exclude<PresetId, 'custom'>;
  name: string;
  tagline: string;
  accent: string;
  apply: (seed: string) => RandomizerSettings;
}

export const PRESETS: PresetMeta[] = [
  {
    id: 'classic',
    name: 'Randomlocke Clásico',
    tagline: 'Equilibrado: iniciales 3 etapas, fuerza similar, habilidades random sin rotas y sin evoluciones imposibles.',
    accent: 'from-violet-500 to-indigo-500',
    apply: (seed) => ({
      ...DEFAULT_SETTINGS,
      seed,
    }),
  },
  {
    id: 'hardcore',
    name: 'Hardcore Nuzlocke',
    tagline: '+20% niveles en entrenadores, +2 Pokémon en jefes con IVs 31 y objetos competitivos, líderes temáticos.',
    accent: 'from-rose-500 to-orange-500',
    apply: (seed) => ({
      ...DEFAULT_SETTINGS,
      seed,
      startersMode: 'random_3stage',
      wildMode: 'area_1to1',
      wildSimilarStrength: true,
      wildCatchEmAll: true,
      wildLevelModifierPct: 10,
      trainersMode: 'type_themed_bosses',
      trainersSimilarStrength: true,
      trainersLevelModifierPct: 20,
      trainersBossExtraPokemon: 2,
      trainersForceFullyEvolvedAt: 32,
      trainersBossMaxIVs: true,
      trainersRandomHeldItems: true,
      abilitiesMode: 'random_all',
      abilitiesBanBroken: true,
      learnsetsMode: 'random_prefer_same_type',
      learnsetsStartWith4Moves: true,
      learnsetsGuaranteeDamaging: true,
      learnsetsOrderByPower: true,
      evosRemoveImpossible: true,
      evosEasierHappiness: true,
      hmFullCompat: true,
      fieldItemsMode: 'random_safe',
    }),
  },
  {
    id: 'chaos',
    name: 'Caos Absoluto',
    tagline: 'Todo random: tipos, stats, habilidades, evoluciones, movesets, MTs, estáticos, salvajes y objetos.',
    accent: 'from-fuchsia-500 to-cyan-500',
    apply: (seed) => ({
      ...DEFAULT_SETTINGS,
      seed,
      startersMode: 'random_any',
      startersNoLegendaries: false,
      wildMode: 'random_all',
      wildSimilarStrength: false,
      wildCatchEmAll: false,
      wildNoLegendaries: false,
      wildLevelModifierPct: 0,
      trainersMode: 'random_all',
      trainersSimilarStrength: false,
      trainersNoLegendaries: false,
      trainersRivalCarriesStarter: true,
      trainersLevelModifierPct: 10,
      trainersBossExtraPokemon: 1,
      trainersForceFullyEvolvedAt: 0,
      trainersBossMaxIVs: false,
      trainersRandomHeldItems: true,
      statsMode: 'random_same_bst',
      statsFollowEvolutions: false,
      typesMode: 'random_all',
      typesFollowEvolutions: false,
      abilitiesMode: 'random_all',
      abilitiesAllowDual: true,
      abilitiesBanBroken: true,
      abilitiesFollowEvolutions: false,
      evosRemoveImpossible: true,
      evosEasierHappiness: true,
      evosRandomMode: 'random_any',
      evosLimit3Stages: false,
      learnsetsMode: 'random_any',
      learnsetsStartWith4Moves: true,
      learnsetsGuaranteeDamaging: true,
      learnsetsNoGameBreakingEarly: false,
      learnsetsOrderByPower: false,
      tmsMode: 'random_all',
      tmCompatMode: 'full_compat',
      hmFullCompat: true,
      tutorsRandomize: true,
      tutorsFullCompat: true,
      movesRandomPower: true,
      movesRandomTypes: true,
      movesRandomCategory: false,
      staticsMode: 'random_any',
      fieldItemsMode: 'random_safe',
      fieldItemsIncludeTMs: true,
    }),
  },
  {
    id: 'vanilla_plus',
    name: 'Platino Vanilla+ (QoL)',
    tagline: 'Sin randomizar especies: solo quita evoluciones por intercambio, amistad más fácil y MOs para todos.',
    accent: 'from-emerald-500 to-teal-500',
    apply: (seed) => ({
      ...DEFAULT_SETTINGS,
      seed,
      startersMode: 'unchanged',
      wildMode: 'unchanged',
      trainersMode: 'unchanged',
      trainersLevelModifierPct: 0,
      trainersBossExtraPokemon: 0,
      trainersForceFullyEvolvedAt: 0,
      statsMode: 'unchanged',
      typesMode: 'unchanged',
      abilitiesMode: 'unchanged',
      evosRemoveImpossible: true,
      evosEasierHappiness: true,
      evosRandomMode: 'unchanged',
      learnsetsMode: 'unchanged',
      tmsMode: 'unchanged',
      tmCompatMode: 'unchanged',
      hmFullCompat: true,
      tutorsRandomize: false,
      tutorsFullCompat: false,
      staticsMode: 'unchanged',
      fieldItemsMode: 'unchanged',
    }),
  },
];

export function encodeSettingsCode(settings: RandomizerSettings): string {
  const json = JSON.stringify(settings);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return 'PRS1-' + btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeSettingsCode(code: string): RandomizerSettings {
  const trimmed = code.trim();
  if (!trimmed.startsWith('PRS1-')) {
    throw new Error('El código debe empezar con PRS1-');
  }
  const b64 = trimmed.slice(5).replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const parsed = JSON.parse(new TextDecoder().decode(bytes)) as Partial<RandomizerSettings>;
  return { ...DEFAULT_SETTINGS, ...parsed };
}
