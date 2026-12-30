// Universal Gen 1-7 Randomizer Settings schema (mapped 1:1 to UPR-FVX v1.6.4 & Offline DS Engine)

export type PresetId = 'classic' | 'hardcore' | 'chaos' | 'vanilla_plus' | 'custom';

export interface UniversalSettings {
  seed: string;

  // 1. Starters
  startersMode: 'unchanged' | 'random_2evos' | 'random_basic' | 'random_any' | 'custom';
  startersTypeMod: 'none' | 'fire_water_grass' | 'triangle' | 'unique';
  startersNoDualTypes: boolean;
  startersNoLegendaries: boolean;
  startersRandomHeldItems: boolean;
  customStarters: [number, number, number];

  // 2. Wild Encounters
  wildMode: 'unchanged' | 'area_1to1' | 'map_1to1' | 'global_1to1' | 'random_all';
  wildSimilarStrength: boolean;
  wildCatchEmAll: boolean;
  wildNoLegendaries: boolean;
  wildUseTimeOfDay: boolean;
  wildEvoMod: 'none' | 'basic_only' | 'keep_stage';
  wildMinCatchRate: number; // 0 = off, 1..4
  wildRandomHeldItems: boolean;
  wildLevelModifierPct: number; // -50..+100 step 1

  // 3. Trainers & Bosses
  trainersMode: 'unchanged' | 'type_themed_bosses' | 'type_themed_all' | 'keep_themes' | 'random_all';
  trainersSimilarStrength: boolean;
  trainersAvoidDuplicates: boolean;
  trainersNoLegendaries: boolean;
  trainersRivalCarriesStarter: boolean;
  trainersLevelModifierPct: number; // -50..+100 step 1
  trainersBossExtraPokemon: number; // 0..5 (auto-capped at 6 total)
  trainersImportantExtraPokemon: number; // 0..5 (auto-capped at 6 total)
  trainersForceFullyEvolvedAt: number; // 0 = off, else 20..60 step 1
  trainersBetterBossMovesets: boolean;
  trainersRandomHeldItemsBosses: boolean;
  trainersRandomHeldItemsAll: boolean;
  trainersSensibleItemsOnly: boolean;
  trainersBlockEarlyWonderGuard: boolean;
  trainersSwapMegas: boolean;
  trainersBattleStyle: 'unchanged' | 'all_doubles' | 'random_styles';

  // 4. Pokemon Attributes, Megas & Evolutions
  statsMode: 'unchanged' | 'shuffle' | 'random';
  statsFollowEvolutions: boolean;
  statsFollowMegas: boolean;
  updateBaseStatsToLatest: boolean;

  typesMode: 'unchanged' | 'random_follow_evos' | 'random_all';
  typesFollowMegas: boolean;

  abilitiesMode: 'unchanged' | 'random';
  banWonderGuard: boolean; // Independent! Default true
  banNegativeAbilities: boolean; // Truant / Slow Start. Default false per user request!
  banBadAbilities: boolean;
  banTrappingAbilities: boolean;
  abilitiesEnsureTwo: boolean;
  abilitiesFollowEvolutions: boolean;
  abilitiesFollowMegas: boolean;

  evosRemoveImpossible: boolean;
  evosEstimateLevels: boolean;
  evosMakeEasier: boolean;
  evosEasierMaxLevel: number; // e.g. 40 for 3-stage (pseudos), 30 for 2-stage
  evosRemoveTimeBased: boolean;
  evosRandomMode: 'unchanged' | 'random' | 'random_every_level';
  evosForceGrowth: boolean; // Progressive Pokemon: evolutions always gain BST
  evosSimilarStrength: boolean;
  evosSameTyping: boolean;
  evosMaxThreeStages: boolean;
  evosNoConvergence: boolean;

  // 5. Moves, Learnsets, TMs, HMs & Tutors
  updateMovesToLatest: boolean; // e.g., Leech Life 80 BP
  learnsetsMode: 'unchanged' | 'prefer_same_type' | 'completely_random' | 'metronome_only';
  learnsetsStartWith4Moves: boolean;
  learnsetsForceGoodDamaging: boolean;
  learnsetsBlockBrokenEarly: boolean;
  learnsetsReorderByPower: boolean; // Progressive Moves!
  learnsetsEvolutionMovesForAll: boolean;

  movesRandomPower: boolean;
  movesRandomAccuracy: boolean;
  movesRandomTypes: boolean;
  movesRandomCategory: boolean;
  movesRandomPP: boolean;

  tmsMode: 'unchanged' | 'random';
  tmCompatMode: 'unchanged' | 'prefer_same_type' | 'completely_random' | 'full';
  hmFullCompat: boolean;
  tmsFollowEvolutions: boolean;

  tutorsMode: 'unchanged' | 'random';
  tutorCompatMode: 'unchanged' | 'prefer_same_type' | 'completely_random' | 'full';
  tutorFollowEvolutions: boolean;

  // 6. Shops, Field Items, Pickup
  shopsAddCheapRareCandies: boolean; // Rare Candy at 10₽ in Marts!
  shopsSecondaryMode: 'unchanged' | 'shuffle' | 'random_100'; // 100% random secondary clerk!
  shopsBanRegularItems: boolean;
  shopsBanOPItems: boolean;
  shopsGuaranteeEvoItems: boolean;
  shopsBalancePrices: boolean;

  fieldItemsMode: 'unchanged' | 'shuffle' | 'random' | 'random_even';
  fieldItemsBanBad: boolean;
  pickupItemsMode: 'unchanged' | 'random';

  // 7. Static Pokemon, NPC Gifts, In-Game Trades & Totems (Gen 7)
  staticsMode: 'unchanged' | 'swap_matching' | 'similar_strength' | 'completely_random';
  staticsSwapMegas: boolean;
  staticsLevelModifierPct: number; // -50..+100 step 1
  inGameTradesMode: 'unchanged' | 'wonder_trade' | 'randomize_given' | 'randomize_both';
  tradesRandomItems: boolean;
  tradesRandomIVs: boolean;
  totemsMode: 'unchanged' | 'random' | 'similar_strength';
  totemsLevelModifierPct: number;

  // 8. Misc Tweaks & QoL (UPR-FVX)
  tweakFastestText: boolean;
  tweakReusableTMs: boolean;
  tweakForgettableHMs: boolean;
  tweakRandomizeCatchingTutorial: boolean;
  tweakRunningShoesIndoors: boolean;
  tweakRunWithoutShoes: boolean;
  tweakNationalDexAtStart: boolean;
  tweakFastEggHatching: boolean;
  tweakFasterHpExpBars: boolean;
  tweakDisableLowHpMusic: boolean;
  tweakNoEvYields: boolean;
  tweakFastDistortionWorld: boolean;
  tweakBwExpPatch: boolean;
  tweakUpdateTypeEffectiveness: boolean;

  // 9. Fun / Visual Extras & 3DS Output
  typeEffectivenessMode: 'unchanged' | 'random' | 'random_balanced' | 'inverse';
  palettesMode: 'unchanged' | 'random';
  palettesFollowTypes: boolean;
  palettesFollowEvos: boolean;
  output3dsLayeredFs: boolean;

  // 10. Nintendo Switch Gen 8 (Pokémon Espada / Escudo v1.3.2 + ExLaunch)
  swshOverworldMode:
    | 'hidden_zone'
    | 'hidden_random'
    | 'hidden_global'
    | 'discovery'
    | 'visible_zone'
    | 'visible_random'
    | 'unchanged';
  swshEmulatorTarget: 'ryujinx' | 'eden_yuzu_switch';
  swshUncapWildAreaLevel: boolean;
  swshOverworldShiny: boolean;
  swshEarlyBike: boolean;
  swshDisableExpShare: boolean;
  swshInGameLevelCap: boolean;
  swshAllowDynamaxAll: boolean;
  swshRandomizeHiddenItems: boolean;
  swshRandomizeTRs: boolean;
  swshAutoInstallRyujinx: boolean;
}

export const DEFAULT_UNIVERSAL_SETTINGS: UniversalSettings = {
  seed: '',

  startersMode: 'random_2evos',
  startersTypeMod: 'none',
  startersNoDualTypes: false,
  startersNoLegendaries: true,
  startersRandomHeldItems: false,
  customStarters: [1, 4, 7],

  wildMode: 'area_1to1',
  wildSimilarStrength: true,
  wildCatchEmAll: true,
  wildNoLegendaries: true,
  wildUseTimeOfDay: true,
  wildEvoMod: 'none',
  wildMinCatchRate: 1,
  wildRandomHeldItems: false,
  wildLevelModifierPct: 0,

  trainersMode: 'type_themed_bosses',
  trainersSimilarStrength: true,
  trainersAvoidDuplicates: true,
  trainersNoLegendaries: true,
  trainersRivalCarriesStarter: true,
  trainersLevelModifierPct: 5,
  trainersBossExtraPokemon: 1,
  trainersImportantExtraPokemon: 0,
  trainersForceFullyEvolvedAt: 36,
  trainersBetterBossMovesets: true,
  trainersRandomHeldItemsBosses: false,
  trainersRandomHeldItemsAll: false,
  trainersSensibleItemsOnly: true,
  trainersBlockEarlyWonderGuard: true,
  trainersSwapMegas: true,
  trainersBattleStyle: 'unchanged',

  statsMode: 'unchanged',
  statsFollowEvolutions: true,
  statsFollowMegas: true,
  updateBaseStatsToLatest: true,

  typesMode: 'unchanged',
  typesFollowMegas: true,

  abilitiesMode: 'random',
  banWonderGuard: true,
  banNegativeAbilities: false, // Only Wonder Guard banned by default!
  banBadAbilities: false,
  banTrappingAbilities: false,
  abilitiesEnsureTwo: false,
  abilitiesFollowEvolutions: true,
  abilitiesFollowMegas: false, // Random Mega abilities!

  evosRemoveImpossible: true,
  evosEstimateLevels: true,
  evosMakeEasier: true,
  evosEasierMaxLevel: 40,
  evosRemoveTimeBased: false,
  evosRandomMode: 'unchanged',
  evosForceGrowth: true,
  evosSimilarStrength: true,
  evosSameTyping: false,
  evosMaxThreeStages: true,
  evosNoConvergence: false,

  updateMovesToLatest: true,
  learnsetsMode: 'prefer_same_type',
  learnsetsStartWith4Moves: true,
  learnsetsForceGoodDamaging: true,
  learnsetsBlockBrokenEarly: true,
  learnsetsReorderByPower: true,
  learnsetsEvolutionMovesForAll: false,

  movesRandomPower: false,
  movesRandomAccuracy: false,
  movesRandomTypes: false,
  movesRandomCategory: false,
  movesRandomPP: false,

  tmsMode: 'random',
  tmCompatMode: 'prefer_same_type',
  hmFullCompat: true,
  tmsFollowEvolutions: true,

  tutorsMode: 'random',
  tutorCompatMode: 'prefer_same_type',
  tutorFollowEvolutions: true,

  shopsAddCheapRareCandies: true,
  shopsSecondaryMode: 'random_100',
  shopsBanRegularItems: false,
  shopsBanOPItems: false,
  shopsGuaranteeEvoItems: true,
  shopsBalancePrices: true,

  fieldItemsMode: 'random',
  fieldItemsBanBad: true,
  pickupItemsMode: 'random',

  staticsMode: 'swap_matching',
  staticsSwapMegas: true,
  staticsLevelModifierPct: 0,
  inGameTradesMode: 'randomize_both',
  tradesRandomItems: true,
  tradesRandomIVs: false,
  totemsMode: 'similar_strength',
  totemsLevelModifierPct: 0,

  tweakFastestText: true,
  tweakReusableTMs: true,
  tweakForgettableHMs: true,
  tweakRandomizeCatchingTutorial: true,
  tweakRunningShoesIndoors: true,
  tweakRunWithoutShoes: false,
  tweakNationalDexAtStart: false,
  tweakFastEggHatching: true,
  tweakFasterHpExpBars: true,
  tweakDisableLowHpMusic: true,
  tweakNoEvYields: false,
  tweakFastDistortionWorld: true,
  tweakBwExpPatch: false,
  tweakUpdateTypeEffectiveness: true,

  typeEffectivenessMode: 'unchanged',
  palettesMode: 'unchanged',
  palettesFollowTypes: false,
  palettesFollowEvos: true,
  output3dsLayeredFs: true,

  swshOverworldMode: 'hidden_zone', // Caminantes originales (ej. Wooloo en Ruta 1), pelea random por zona
  swshEmulatorTarget: 'ryujinx',
  swshUncapWildAreaLevel: true,
  swshOverworldShiny: true,
  swshEarlyBike: false,
  swshDisableExpShare: false,
  swshInGameLevelCap: false,
  swshAllowDynamaxAll: false,
  swshRandomizeHiddenItems: true,
  swshRandomizeTRs: true,
  swshAutoInstallRyujinx: false,
};

export interface PresetDef {
  id: Exclude<PresetId, 'custom'>;
  name: string;
  tagline: string;
  accent: string;
  apply: (seed: string) => UniversalSettings;
}

export const UNIVERSAL_PRESETS: PresetDef[] = [
  {
    id: 'classic',
    name: 'Randomlocke Definitivo',
    tagline: 'Equilibrado y ágil: Carameloraro a 10₽, MTs infinitas, MOs olvidables, pseudos Nv. 40, solo Superguarda baneada y movimientos progresivos.',
    accent: 'from-violet-500 to-indigo-500',
    apply: (seed) => ({ ...DEFAULT_UNIVERSAL_SETTINGS, seed }),
  },
  {
    id: 'hardcore',
    name: 'Hardcore Nuzlocke',
    tagline: '+15% niveles entrenadores, +2 Pokémon a jefes (tope 6), Sin EVs, objetos competitivos en jefes y mejores movesets.',
    accent: 'from-rose-500 to-orange-500',
    apply: (seed) => ({
      ...DEFAULT_UNIVERSAL_SETTINGS,
      seed,
      trainersLevelModifierPct: 15,
      trainersBossExtraPokemon: 2,
      trainersImportantExtraPokemon: 1,
      trainersForceFullyEvolvedAt: 32,
      trainersBetterBossMovesets: true,
      trainersRandomHeldItemsBosses: true,
      trainersSensibleItemsOnly: true,
      wildLevelModifierPct: 10,
      tweakNoEvYields: true,
      shopsAddCheapRareCandies: true,
    }),
  },
  {
    id: 'chaos',
    name: 'Caos Absoluto + Paletas',
    tagline: 'Todo 100% aleatorio: tipos, stats, habilidades, evoluciones, MTs/Tutores 100% random, tiendas 100% random, paletas y estáticos.',
    accent: 'from-fuchsia-500 to-cyan-500',
    apply: (seed) => ({
      ...DEFAULT_UNIVERSAL_SETTINGS,
      seed,
      startersMode: 'random_any',
      startersNoLegendaries: false,
      wildMode: 'random_all',
      wildSimilarStrength: false,
      wildCatchEmAll: false,
      wildNoLegendaries: false,
      trainersMode: 'random_all',
      trainersSimilarStrength: false,
      trainersNoLegendaries: false,
      trainersBossExtraPokemon: 1,
      trainersRandomHeldItemsBosses: true,
      statsMode: 'random',
      statsFollowEvolutions: false,
      typesMode: 'random_all',
      abilitiesMode: 'random',
      banWonderGuard: true,
      banNegativeAbilities: false,
      abilitiesFollowEvolutions: false,
      abilitiesFollowMegas: false,
      evosRandomMode: 'random',
      evosForceGrowth: true,
      learnsetsMode: 'completely_random',
      learnsetsReorderByPower: true,
      tmCompatMode: 'completely_random',
      tutorCompatMode: 'completely_random',
      movesRandomPower: true,
      movesRandomTypes: true,
      staticsMode: 'completely_random',
      shopsSecondaryMode: 'random_100',
      palettesMode: 'random',
    }),
  },
  {
    id: 'vanilla_plus',
    name: 'Aventura Vanilla+ (Solo QoL)',
    tagline: 'Mantiene especies originales, pero agrega MTs infinitas, MOs olvidables, Carameloraro a 10₽, textos rápidos, ataques actualizados y sin evos imposibles.',
    accent: 'from-emerald-500 to-teal-500',
    apply: (seed) => ({
      ...DEFAULT_UNIVERSAL_SETTINGS,
      seed,
      startersMode: 'unchanged',
      wildMode: 'unchanged',
      trainersMode: 'unchanged',
      trainersLevelModifierPct: 0,
      trainersBossExtraPokemon: 0,
      trainersImportantExtraPokemon: 0,
      trainersForceFullyEvolvedAt: 0,
      statsMode: 'unchanged',
      typesMode: 'unchanged',
      abilitiesMode: 'unchanged',
      evosRemoveImpossible: true,
      evosMakeEasier: true,
      evosEasierMaxLevel: 40,
      evosRandomMode: 'unchanged',
      learnsetsMode: 'unchanged',
      tmsMode: 'unchanged',
      tmCompatMode: 'unchanged',
      hmFullCompat: true,
      tutorsMode: 'unchanged',
      tutorCompatMode: 'unchanged',
      shopsAddCheapRareCandies: true,
      shopsSecondaryMode: 'unchanged',
      fieldItemsMode: 'unchanged',
      pickupItemsMode: 'unchanged',
      staticsMode: 'unchanged',
      inGameTradesMode: 'unchanged',
      totemsMode: 'unchanged',
      tweakRandomizeCatchingTutorial: false,
    }),
  },
];

export function encodeUniversalCode(settings: UniversalSettings): string {
  const bytes = new TextEncoder().encode(JSON.stringify(settings));
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return 'PRS2-' + btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeUniversalCode(code: string): UniversalSettings {
  const trimmed = code.trim();
  if (!trimmed.startsWith('PRS2-') && !trimmed.startsWith('PRS1-')) {
    throw new Error('El código debe empezar con PRS2- (o PRS1-)');
  }
  const b64 = trimmed.slice(5).replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const parsed = JSON.parse(new TextDecoder().decode(bytes)) as Partial<UniversalSettings>;
  return { ...DEFAULT_UNIVERSAL_SETTINGS, ...parsed };
}
