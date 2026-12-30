// Nintendo Switch Gen 8 (Pokémon Espada / Escudo v1.3.2 + ExLaunch) Settings Encoder & Report Mapper
// Maps PokeRandomizer Studio UniversalSettings -> SwSh Engine parameters and builds
// Spanish Spoiler Logs + Anti-Spoiler HTML Guides consistent with Gen 1–7.

import { UniversalSettings } from './settings';

export type SwShGameVersion = 'Sword' | 'Shield';

export const SWSH_TITLE_IDS: Record<SwShGameVersion, string> = {
  Sword: '0100ABF008968000',
  Shield: '01008DB008C2C000',
};

export const SWSH_BUILD_IDS_132: Record<SwShGameVersion, string> = {
  Sword: 'A3B75BCD3311385AEED67FBEEB79CBB7BF02F471',
  Shield: 'A16802625E7826BF83B6F9708E475B912A9AB7DF',
};

export const SWSH_OVERWORLD_LABELS: Record<
  UniversalSettings['swshOverworldMode'],
  { short: string; visible: string; battle: string; detail: string }
> = {
  hidden_zone: {
    short: 'Caminantes originales · Pelea random (por zona)',
    visible: 'Vanilla',
    battle: 'Zone',
    detail: 'Ves los Pokémon originales caminando (ej. Wooloo en Ruta 1), pero al entrar al combate sale un Pokémon random fijo por zona.',
  },
  hidden_random: {
    short: 'Caminantes originales · Pelea 100% random',
    visible: 'Vanilla',
    battle: 'Random',
    detail: 'Ves los Pokémon originales caminando (ej. Wooloo en Ruta 1), y cada combate genera un Pokémon completamente al azar.',
  },
  hidden_global: {
    short: 'Caminantes originales · Pelea random 1:1 global',
    visible: 'Vanilla',
    battle: 'Global',
    detail: 'Ves los Pokémon originales caminando, y cada especie siempre se transforma en la misma especie random al pelear.',
  },
  discovery: {
    short: 'Modo Descubrimiento (originales hasta pelear)',
    visible: 'Discovery',
    battle: 'Zone',
    detail: 'Los caminantes se ven originales hasta tu primera pelea en la zona; al pelear se revela y a partir de ahí camina la especie random.',
  },
  visible_zone: {
    short: 'Caminantes y pelea random (por zona)',
    visible: 'Zone',
    battle: 'Zone',
    detail: 'Tanto el modelo que camina en el mapa como el Pokémon del combate están randomizados por zona.',
  },
  visible_random: {
    short: 'Caminantes y pelea 100% random',
    visible: 'Random',
    battle: 'Random',
    detail: 'Cada aparición en el mapa y cada combate son completamente aleatorios.',
  },
  unchanged: {
    short: 'Sin cambios (Overworld y pelea originales)',
    visible: 'Vanilla',
    battle: 'Vanilla',
    detail: 'Mantiene los encuentros caminantes originales del juego base.',
  },
};

export interface SwShEngineContext {
  sourceRomfs: string;
  sourceExefs: string;
  outputRomfs: string;
  jsonReportPath: string;
  gameVersion: SwShGameVersion;
  numericSeed: number;
}

export function buildSwShEngineParams(
  s: UniversalSettings,
  ctx: SwShEngineContext
): Record<string, string | number | boolean> {
  const owSpec = SWSH_OVERWORLD_LABELS[s.swshOverworldMode] || SWSH_OVERWORLD_LABELS.hidden_zone;

  // Starters
  let starterMode = 'Unchanged';
  let starter1 = '';
  let starter2 = '';
  let starter3 = '';
  let starterMinBst = 0;
  let starterMaxBst = 0;
  if (s.startersMode === 'random_2evos') {
    starterMode = 'Random';
    starterMinBst = 280;
    starterMaxBst = 360;
  } else if (s.startersMode === 'random_basic') {
    starterMode = 'Random';
    starterMaxBst = 380;
  } else if (s.startersMode === 'random_any') {
    starterMode = 'Random';
  } else if (s.startersMode === 'custom') {
    starterMode = 'Custom';
    starter1 = String(s.customStarters[0] || 810);
    starter2 = String(s.customStarters[1] || 813);
    starter3 = String(s.customStarters[2] || 816);
  }

  // Hidden grass (!) encounters
  const grassMode =
    s.wildMode === 'unchanged'
      ? 'Unchanged'
      : s.wildSimilarStrength
        ? 'SimilarBST'
        : 'Random';
  const grassMapping =
    s.wildMode === 'random_all'
      ? 'Random'
      : s.wildMode === 'global_1to1'
        ? 'Species'
        : 'Slot';

  // Trainers
  const trainerSpeciesMode =
    s.trainersMode === 'unchanged'
      ? 'Unchanged'
      : s.trainersSimilarStrength
        ? 'SimilarBST'
        : 'Random';
  const trainerMoveMode =
    s.trainersMode === 'unchanged'
      ? 'Unchanged'
      : s.trainersBetterBossMovesets
        ? 'LastLevelUp4'
        : 'Random4';
  const trainerItemMode = s.trainersRandomHeldItemsAll
    ? 'ForceAll'
    : s.trainersRandomHeldItemsBosses
      ? 'RandomWhenPresent'
      : 'Unchanged';
  const trainerLevelMult = Number(Math.max(0.5, Math.min(2.0, 1 + s.trainersLevelModifierPct / 100)).toFixed(2));

  // Stats, Types, Abilities
  const statMode =
    s.statsMode === 'shuffle'
      ? 'Shuffle'
      : s.statsMode === 'random'
        ? 'Redistribute'
        : 'Unchanged';
  const typeMode = s.typesMode === 'unchanged' ? 'Unchanged' : 'Random';
  const abilityMode = s.abilitiesMode === 'unchanged' ? 'Unchanged' : 'Random';

  // Evolutions
  const evoMode =
    s.evosRandomMode === 'unchanged'
      ? 'Unchanged'
      : s.evosSimilarStrength
        ? 'SimilarBST'
        : 'Random';

  // Learnsets, TMs & Tutors
  const learnsetMode =
    s.learnsetsMode === 'unchanged'
      ? 'Unchanged'
      : s.learnsetsMode === 'prefer_same_type'
        ? 'SameType'
        : 'Random';
  const tmMoveMode = s.tmsMode === 'unchanged' ? 'Unchanged' : 'Random';
  const tmCompatMode =
    s.tmCompatMode === 'unchanged'
      ? 'Unchanged'
      : s.tmCompatMode === 'full'
        ? 'Full'
        : s.tmCompatMode === 'prefer_same_type'
          ? 'SameType'
          : 'Random';
  const tutorCompatMode =
    s.tutorCompatMode === 'unchanged'
      ? 'Unchanged'
      : s.tutorCompatMode === 'full'
        ? 'Full'
        : s.tutorCompatMode === 'prefer_same_type'
          ? 'SameType'
          : 'Random';

  // Statics & Trades
  const staticMode =
    s.staticsMode === 'unchanged'
      ? 'Unchanged'
      : s.staticsMode === 'similar_strength'
        ? 'SimilarBST'
        : 'Random';
  const giftMode = s.staticsMode === 'unchanged' ? 'Unchanged' : staticMode;
  const tradeMode = s.inGameTradesMode === 'unchanged' ? 'Unchanged' : 'Random';

  // Minimum catch rate mapping (0..4 -> SwSh catch rate floor)
  const catchRateMap = [0, 75, 120, 180, 255];
  const minCatchRate = catchRateMap[Math.max(0, Math.min(4, s.wildMinCatchRate))] || 0;

  const params: Record<string, string | number | boolean> = {
    NoGui: true,
    SourceRomfs: ctx.sourceRomfs,
    SourceExefs: ctx.sourceExefs,
    OutputRomfs: ctx.outputRomfs,
    GameVersion: ctx.gameVersion,
    Seed: Math.abs(ctx.numericSeed) || 123456,
    InstallToRyujinx: false,
    WriteInstallationPackage: false,
    ExportJsonReport: true,
    ExportEncounterZoneReport: false,
    JsonReportPath: ctx.jsonReportPath,
    ReportLanguage: 'en',

    // 1. Starters
    StarterMode: starterMode,
    PatchStarterRelatedTrainers: s.trainersRivalCarriesStarter,
    AllowLegendaryGifts: !s.startersNoLegendaries,
    ...(starter1 ? { Starter1: starter1, Starter2: starter2, Starter3: starter3 } : {}),
    ...(starterMinBst > 0 ? { StarterMinBaseStatTotal: starterMinBst } : {}),
    ...(starterMaxBst > 0 ? { StarterMaxBaseStatTotal: starterMaxBst } : {}),

    // 2. Wild & Overworld Encounters (Decoupled ExLaunch!)
    LiveVisibleMode: owSpec.visible,
    LiveBattleMode: owSpec.battle,
    AllowLegendaryLiveVisible: !s.wildNoLegendaries,
    AllowLegendaryLiveBattle: !s.wildNoLegendaries,
    GrassEncounterMode: grassMode,
    GrassEncounterStableMapping: grassMapping,
    AllowLegendaryGrassEncounters: !s.wildNoLegendaries,
    WildLevelPercent: s.wildLevelModifierPct,
    MinimumCatchRate: minCatchRate,
    RandomizeWildHeldItems: s.wildRandomHeldItems,
    UndergroundMode: s.wildMode === 'unchanged' ? 'Unchanged' : 'Random',
    AllowLegendaryUnderground: !s.wildNoLegendaries,

    // 3. Trainers & Bosses
    TrainerSpeciesMode: trainerSpeciesMode,
    TrainerMoveMode: trainerMoveMode,
    TrainerItemMode: trainerItemMode,
    TrainerItemPoolMode: s.trainersSensibleItemsOnly ? 'Battle' : 'All',
    TrainerDuplicateMode: s.trainersAvoidDuplicates ? 'NoDuplicates' : 'AllowDuplicates',
    TrainerLevelMultiplier: trainerLevelMult,
    TrainerTypeThemed: s.trainersMode === 'type_themed_bosses' || s.trainersMode === 'type_themed_all',
    ForceTrainerFullyEvolved: s.trainersForceFullyEvolvedAt > 0,
    TrainerFullyEvolvedLevel: s.trainersForceFullyEvolvedAt > 0 ? s.trainersForceFullyEvolvedAt : 40,
    MaxTrainerAI: s.trainersBetterBossMovesets,
    TrainerExtraPokemonBoss: Math.max(0, Math.min(5, s.trainersBossExtraPokemon)),
    TrainerExtraPokemonImportant: Math.max(0, Math.min(5, s.trainersImportantExtraPokemon)),
    AllowLegendaryTrainers: !s.trainersNoLegendaries,
    ForceTrainerCanDynamax: s.swshAllowDynamaxAll,

    // 4. Attributes & Evolutions
    StatMode: statMode,
    TypeMode: typeMode,
    FollowEvolutionsForTypes: s.typesMode === 'random_follow_evos',
    AbilityMode: abilityMode,
    AllowWonderGuard: !s.banWonderGuard,
    FollowEvolutionsForAbilities: s.abilitiesFollowEvolutions,
    EvolutionMode: evoMode,
    AllowLegendaryEvolutions: !s.wildNoLegendaries,
    EvolutionForceGrowth: s.evosForceGrowth,
    EvolutionSameType: s.evosSameTyping,
    EvolutionLimitToThreeStages: s.evosMaxThreeStages,
    NormalizeTradeEvolutions: s.evosRemoveImpossible,
    TradeEvolutionLevel: Math.min(40, Math.max(25, s.evosEasierMaxLevel || 37)),
    NormalizeFriendshipEvolutions: s.evosRemoveImpossible || s.evosMakeEasier,
    FriendshipEvolutionLevel: Math.min(35, Math.max(20, (s.evosEasierMaxLevel || 40) - 10)),
    NormalizeSpecialEvolutions: s.evosRemoveImpossible,
    SpecialEvolutionLevel: Math.min(40, Math.max(25, s.evosEasierMaxLevel || 36)),

    // 5. Moves, Learnsets, TMs & TRs
    LearnsetMoveMode: learnsetMode,
    TmMoveMode: tmMoveMode,
    TmCompatibilityMode: tmCompatMode,
    TutorCompatibilityMode: tutorCompatMode,
    RandomizeMovePower: s.movesRandomPower,
    RandomizeMoveAccuracy: s.movesRandomAccuracy,
    RandomizeMoveTypes: s.movesRandomTypes,
    RandomizeMoveCategory: s.movesRandomCategory,
    RandomizeMovePP: s.movesRandomPP,
    RandomizeTechnicalRecords: s.swshRandomizeTRs,

    // 6. Shops & Field Items
    RandomizeShopItems: s.shopsSecondaryMode !== 'unchanged',
    ShopItemMode: s.shopsSecondaryMode === 'random_100' ? 'FullRandom' : 'SamePocket',
    ShopPriceMode: s.shopsBalancePrices ? 'Vanilla' : 'Multiplier',
    ShopPriceMultiplier: '1',
    RandomizeFieldItems: s.fieldItemsMode !== 'unchanged',
    RandomizeHiddenItems: s.swshRandomizeHiddenItems,
    FieldItemPoolMode: s.fieldItemsBanBad ? 'Safe' : 'All',
    RandomizePickupItems: s.pickupItemsMode !== 'unchanged',

    // 7. Statics, Gifts & Trades
    StaticEncounterMode: staticMode,
    AllowLegendaryStaticEncounters: !s.wildNoLegendaries,
    GiftMode: giftMode,
    TradeMode: tradeMode,
    AllowLegendaryTrades: !s.wildNoLegendaries,

    // 8. Switch ExLaunch Comfort & QoL
    ModUncapLevel: s.swshUncapWildAreaLevel,
    ModOverworldShiny: s.swshOverworldShiny,
    EarlyBike: s.swshEarlyBike,
    DisableExpShare: s.swshDisableExpShare,
    GymLeagueStoryLevelCap: s.swshInGameLevelCap,
    ModDexAnimations: s.tweakFastestText,
  };

  return params;
}

const GALAR_STORY_BOSSES: Record<
  SwShGameVersion,
  { trainerId: number; leader: string; baseCap: number }[]
> = {
  Sword: [
    { trainerId: 32, leader: 'Medalla 1 · Percy (Milo)', baseCap: 20 },
    { trainerId: 36, leader: 'Medalla 2 · Cathy (Nessa)', baseCap: 24 },
    { trainerId: 37, leader: 'Medalla 3 · Naboru (Kabu)', baseCap: 27 },
    { trainerId: 77, leader: 'Medalla 4 · Judith (Bea)', baseCap: 36 },
    { trainerId: 108, leader: 'Medalla 5 · Sally (Opal)', baseCap: 38 },
    { trainerId: 135, leader: 'Medalla 6 · Morris (Gordie)', baseCap: 42 },
    { trainerId: 107, leader: 'Medalla 7 · Nerio (Piers)', baseCap: 46 },
    { trainerId: 144, leader: 'Medalla 8 · Roy (Raihan)', baseCap: 48 },
    { trainerId: 149, leader: 'Campeón Galar · Lionel (Leon)', baseCap: 65 },
  ],
  Shield: [
    { trainerId: 32, leader: 'Medalla 1 · Percy (Milo)', baseCap: 20 },
    { trainerId: 36, leader: 'Medalla 2 · Cathy (Nessa)', baseCap: 24 },
    { trainerId: 37, leader: 'Medalla 3 · Naboru (Kabu)', baseCap: 27 },
    { trainerId: 78, leader: 'Medalla 4 · Alistair (Allister)', baseCap: 36 },
    { trainerId: 108, leader: 'Medalla 5 · Sally (Opal)', baseCap: 38 },
    { trainerId: 136, leader: 'Medalla 6 · Mel (Melony)', baseCap: 42 },
    { trainerId: 107, leader: 'Medalla 7 · Nerio (Piers)', baseCap: 46 },
    { trainerId: 144, leader: 'Medalla 8 · Roy (Raihan)', baseCap: 48 },
    { trainerId: 149, leader: 'Campeón Galar · Lionel (Leon)', baseCap: 65 },
  ],
};

interface SwShTrainerChange {
  trainerId: number;
  teamSize?: { before?: number; after?: number };
  pokemonChanges?: {
    slot?: number;
    changes?: {
      species?: { before?: { en?: string }; after?: { en?: string } };
      level?: { before?: number; after?: number };
      moves?: { after?: { en?: string }[] };
    };
  }[];
}

export function buildSwShSpoilerLogAndMeta(params: {
  gameVersion: SwShGameVersion;
  seed: string;
  settings: UniversalSettings;
  reportJson: Record<string, unknown> | null;
  seedSummaryJson: Record<string, unknown> | null;
  trainerChanges: SwShTrainerChange[];
  wildChanges: Array<{
    block?: string;
    file?: string;
    species?: { before?: { en?: string }; after?: { en?: string } };
  }>;
}): {
  starters: string[];
  levelCaps: { leader: string; cap: number }[];
  appliedTweaks: string[];
  overviewLines: string[];
  spoilerLogText: string;
} {
  const { gameVersion, seed, settings, reportJson, seedSummaryJson, trainerChanges, wildChanges } = params;
  const owSpec = SWSH_OVERWORLD_LABELS[settings.swshOverworldMode] || SWSH_OVERWORLD_LABELS.hidden_zone;
  const titleId = SWSH_TITLE_IDS[gameVersion];
  const counts = (reportJson?.counts as Record<string, number> | undefined) || {};

  // 1) Starters
  const rawStarters = (seedSummaryJson?.starters as Array<{ en?: string; id?: number }> | undefined) || [];
  const starters = rawStarters
    .map((x) => x.en || (x.id ? `Pokémon #${x.id}` : ''))
    .filter(Boolean);

  // 2) Exact post-randomization Level Caps from trainer-changes.json (fallback to baseCap * mult)
  const trainerMap = new Map<number, SwShTrainerChange>();
  for (const t of trainerChanges) {
    if (typeof t?.trainerId === 'number') trainerMap.set(t.trainerId, t);
  }
  const mult = 1 + settings.trainersLevelModifierPct / 100;
  const levelCaps = GALAR_STORY_BOSSES[gameVersion].map((b) => {
    const tr = trainerMap.get(b.trainerId);
    let maxLv = 0;
    if (tr?.pokemonChanges?.length) {
      for (const mon of tr.pokemonChanges) {
        const lv = mon.changes?.level?.after || mon.changes?.level?.before || 0;
        if (lv > maxLv) maxLv = lv;
      }
    }
    const cap = maxLv > 0 ? maxLv : Math.max(1, Math.min(100, Math.round(b.baseCap * mult)));
    return { leader: b.leader, cap };
  });

  // 3) Applied Tweaks & Overview
  const appliedTweaks: string[] = [
    `Caminantes (Overworld): ${owSpec.short}`,
    `Módulo ExLaunch v1.3.2 (${gameVersion === 'Shield' ? 'Escudo' : 'Espada'} · ${titleId} · ${settings.swshEmulatorTarget === 'ryujinx' ? 'Ryujinx' : 'Eden/Yuzu/Switch'})`,
  ];
  if (settings.swshUncapWildAreaLevel) appliedTweaks.push('Área Silvestre sin bloqueo de nivel para capturar');
  if (settings.swshOverworldShiny) appliedTweaks.push('Shinies visibles en el mapa (Overworld Shiny)');
  if (settings.swshEarlyBike) appliedTweaks.push('Bici Rotom desbloqueada desde el inicio');
  if (settings.swshDisableExpShare) appliedTweaks.push('Repartir Exp desactivado (ExLaunch)');
  if (settings.swshInGameLevelCap) appliedTweaks.push('Level Cap nativo aplicado en juego (ExLaunch)');
  if (settings.evosRemoveImpossible) appliedTweaks.push('Evoluciones por intercambio, amistad y especiales convertidas a subida de nivel');
  if (settings.banWonderGuard) appliedTweaks.push('Superguarda (Wonder Guard) baneada');
  if (settings.inGameTradesMode === 'wonder_trade') {
    appliedTweaks.push('Intercambios NPC tipo Intercambio Prodigioso (das cualquier Pokémon → recibes random)');
  }

  const overviewLines: string[] = [
    `Juego: Pokémon ${gameVersion === 'Shield' ? 'Escudo' : 'Espada'} (Nintendo Switch v1.3.2 · ${titleId})`,
    `Semilla: ${seed}`,
    `Caminantes (Overworld): ${owSpec.short}`,
    `Entrenadores editados: ${counts.trainersEdited ?? trainerChanges.length} (${counts.trainerPokemonProcessed ?? 0} Pokémon)`,
    `Encuentros en hierba/estáticos editados: ${counts.wildChangesLogged ?? wildChanges.length}`,
    `Objetos/Tiendas/TRs editados: ${counts.itemChangesLogged ?? 0} (Tiendas: ${counts.shopItemsEdited ?? 0}, DTs: ${counts.technicalRecordsEdited ?? 0})`,
    `Evoluciones normalizadas: Intercambio=${counts.tradeEvolutionsNormalized ?? 0}, Amistad=${counts.friendshipEvolutionsNormalized ?? 0}, Especiales=${counts.specialEvolutionsNormalized ?? 0}`,
  ];

  // 4) Build formatted Spoiler Log compatible with parseGuideFromLog()
  const out: string[] = [];
  out.push(`===== PokeRandomizer Studio v2.6 · Switch Gen 8 (${gameVersion === 'Shield' ? 'Escudo' : 'Espada'}) =====`);
  out.push('(Resumen de Configuración) {OVRD}');
  for (const l of overviewLines) out.push(l);
  out.push('The following Misc. Tweaks were applied:');
  for (const tw of appliedTweaks) out.push(tw);
  out.push('');
  out.push('=====');

  out.push('(Level Caps Galar) {LVLC}');
  for (const c of levelCaps) out.push(`${c.leader} - Level Cap: ${c.cap}`);
  out.push('=====');

  out.push('(Iniciales de Galar) {SRPK}');
  starters.forEach((st, idx) => out.push(`Set starter ${idx + 1} to ${st}`));
  out.push('=====');

  out.push('--Evoluciones Facilitadas (Sin Intercambio / Amistad)-- {PKEI}');
  if (settings.evosRemoveImpossible) {
    const tradeLv = Math.min(40, Math.max(25, settings.evosEasierMaxLevel || 37));
    const friendLv = Math.min(35, Math.max(20, (settings.evosEasierMaxLevel || 40) - 10));
    out.push(`Evoluciones por Intercambio (Haunter, Machoke, Kadabra, Boldore, Gurdurr, etc.) -> Subir de nivel al Nv. ${tradeLv} (${counts.tradeEvolutionsNormalized ?? 0} especies)`);
    out.push(`Evoluciones por Amistad (Riolu, Togepi, Eevee, Budew, Snom, etc.) -> Subir de nivel al Nv. ${friendLv} (${counts.friendshipEvolutionsNormalized ?? 0} especies)`);
    out.push(`Evoluciones Especiales (Inkay, Yamask Galar, Farfetch'd Galar, Milcery, etc.) -> Subir de nivel al Nv. ${Math.min(40, Math.max(25, settings.evosEasierMaxLevel || 36))} (${counts.specialEvolutionsNormalized ?? 0} especies)`);
  }
  out.push('=====');

  out.push('--Entrenadores y Jefes de Galar-- {TRPK}');
  const bossLookup = new Map(GALAR_STORY_BOSSES[gameVersion].map((b) => [b.trainerId, b.leader]));
  const sortedTrainers = [...trainerChanges].sort((a, b) => {
    const aBoss = bossLookup.has(a.trainerId) ? 0 : 1;
    const bBoss = bossLookup.has(b.trainerId) ? 0 : 1;
    return aBoss - bBoss || a.trainerId - b.trainerId;
  });
  for (const tr of sortedTrainers.slice(0, 220)) {
    const label = bossLookup.get(tr.trainerId) || `Entrenador #${String(tr.trainerId).padStart(3, '0')}`;
    const mons = (tr.pokemonChanges || []).map((p) => {
      const sp = p.changes?.species?.after?.en || p.changes?.species?.before?.en || '?';
      const lv = p.changes?.level?.after || p.changes?.level?.before || '?';
      return `${sp} Nv.${lv}`;
    });
    if (mons.length > 0) {
      out.push(`${label} (${mons.length} Pokémon): ${mons.join(', ')}`);
    }
  }
  out.push('=====');

  out.push('--Encuentros Salvajes y Estáticos (Muestra)-- {WDPK}');
  out.push(`Modo Caminantes (ExLaunch): ${owSpec.short} — ${owSpec.detail}`);
  for (const w of wildChanges.slice(0, 250)) {
    const before = w.species?.before?.en || '?';
    const after = w.species?.after?.en || '?';
    const src = w.block || w.file || 'zona';
    out.push(`[${src}] ${before} -> ${after}`);
  }
  out.push('=====');

  return {
    starters,
    levelCaps,
    appliedTweaks,
    overviewLines,
    spoilerLogText: out.join('\n'),
  };
}

export function buildSwitchInstallReadme(params: {
  gameVersion: SwShGameVersion;
  modName: string;
  seed: string;
  settings: UniversalSettings;
}): string {
  const titleId = SWSH_TITLE_IDS[params.gameVersion];
  const gameEs = params.gameVersion === 'Shield' ? 'Pokémon Escudo' : 'Pokémon Espada';
  const owSpec = SWSH_OVERWORLD_LABELS[params.settings.swshOverworldMode] || SWSH_OVERWORLD_LABELS.hidden_zone;
  const targetLabel =
    params.settings.swshEmulatorTarget === 'ryujinx' ? 'Ryujinx' : 'Eden / Yuzu / Nintendo Switch (Atmosphère)';

  return [
    `================================================================`,
    `  PokeRandomizer Studio v2.6 — Mod Pack Switch (${gameEs} v1.3.2)`,
    `  Semilla: ${params.seed}`,
    `  Title ID: ${titleId}`,
    `  Objetivo: ${targetLabel}`,
    `  Caminantes: ${owSpec.short}`,
    `================================================================`,
    ``,
    `REQUISITO IMPORTANTE:`,
    `  Debes tener instalada la actualización v1.3.2 de ${gameEs} en Ryujinx / Switch.`,
    ``,
    `CÓMO INSTALAR EN RYUJINX (2 pasos rápidos):`,
    `  1) Abre Ryujinx -> clic derecho en ${gameEs} -> "Abrir directorio de mods".`,
    `     Copia la carpeta "${params.modName}" (que contiene "romfs" y "exefs") ahí dentro.`,
    `     Ruta final: %APPDATA%\\Ryujinx\\mods\\contents\\${titleId}\\${params.modName}\\`,
    ``,
    `  2) Copia la carpeta "sdcard\\config\\swsh-mods-exl" dentro de la SD virtual de Ryujinx:`,
    `     Ruta final: %APPDATA%\\Ryujinx\\sdcard\\config\\swsh-mods-exl\\config.toml`,
    `     (Este archivo activa los caminantes originales con combate random y los ajustes ExLaunch).`,
    ``,
    `  3) ¡Listo! Inicia ${gameEs}. En Ruta 1 verás los Pokémon originales caminando`,
    `     (ej. Wooloo), y al entrar al combate te saldrá el Pokémon randomizado.`,
    ``,
    `CÓMO INSTALAR EN NINTENDO SWITCH (Atmosphère):`,
    `  - Copia "romfs" y "exefs" en: sd:/atmosphere/contents/${titleId}/`,
    `  - Copia "config.toml" en:     sd:/config/swsh-mods-exl/config.toml`,
    `  (Nota: si vas a usar Switch real o Eden/Yuzu, elige el objetivo "Eden / Yuzu / Switch" al generar).`,
    ``,
  ].join('\r\n');
}

/**
 * Patches SwSh FlatBuffer `bin/script_event_data/field_trade.bin` in-place:
 *   - 'wonder_trade': clears RequiredSpecies (field 18 = 0), RequiredForm (field 17 = 0xFF),
 *     RequiredNature (field 19 = 25), RequiredGender (field 20 = 0) so every in-game NPC trade
 *     box picker (`CallFieldTradeBox_`) accepts ANY Pokémon while giving the randomized species (field 8).
 *   - 'randomize_given': restores original RequiredSpecies (field 18) and RequiredForm (field 17)
 *     from `originalBytes` so only the Pokémon received from the NPC is randomized.
 */
export function patchSwShFieldTradeBytes(
  tradeBytes: Uint8Array,
  mode: 'wonder_trade' | 'randomize_given',
  originalBytes?: Uint8Array
): { patched: Uint8Array; tradesTouched: number } {
  const out = new Uint8Array(tradeBytes);
  const dv = new DataView(out.buffer, out.byteOffset, out.byteLength);
  if (out.length < 16) return { patched: out, tradesTouched: 0 };

  const root = dv.getUint32(0, true);
  if (root + 4 > out.length) return { patched: out, tradesTouched: 0 };
  const vtOff = root - dv.getInt32(root, true);
  if (vtOff < 0 || vtOff + 6 > out.length) return { patched: out, tradesTouched: 0 };
  const f0Off = dv.getUint16(vtOff + 4, true);
  if (!f0Off || root + f0Off + 4 > out.length) return { patched: out, tradesTouched: 0 };
  const vecPtr = root + f0Off + dv.getUint32(root + f0Off, true);
  if (vecPtr + 4 > out.length) return { patched: out, tradesTouched: 0 };
  const vecLen = dv.getUint32(vecPtr, true);

  const origDv =
    originalBytes && originalBytes.length >= 16
      ? new DataView(originalBytes.buffer, originalBytes.byteOffset, originalBytes.byteLength)
      : null;

  const getFieldOff = (view: DataView, tOff: number, fi: number): number => {
    const evOff = tOff - view.getInt32(tOff, true);
    const evSize = view.getUint16(evOff, true);
    const nFields = (evSize - 4) >> 1;
    if (fi >= nFields) return 0;
    return view.getUint16(evOff + 4 + fi * 2, true);
  };

  let origVecPtr = 0;
  let origVecLen = 0;
  if (origDv) {
    const oRoot = origDv.getUint32(0, true);
    const oVt = oRoot - origDv.getInt32(oRoot, true);
    const oF0 = origDv.getUint16(oVt + 4, true);
    if (oF0) {
      origVecPtr = oRoot + oF0 + origDv.getUint32(oRoot + oF0, true);
      origVecLen = origDv.getUint32(origVecPtr, true);
    }
  }

  let tradesTouched = 0;
  for (let i = 0; i < vecLen; i++) {
    const elemPos = vecPtr + 4 + i * 4;
    if (elemPos + 4 > out.length) break;
    const tOff = elemPos + dv.getUint32(elemPos, true);
    if (tOff + 4 > out.length) continue;

    if (mode === 'wonder_trade') {
      const f18 = getFieldOff(dv, tOff, 18); // RequiredSpecies (u32 -> 0 = ANY)
      if (f18 && tOff + f18 + 4 <= out.length) {
        dv.setUint32(tOff + f18, 0, true);
        tradesTouched++;
      }
      const f17 = getFieldOff(dv, tOff, 17); // RequiredForm (u8 -> 0xFF = ANY)
      if (f17 && tOff + f17 + 1 <= out.length) {
        out[tOff + f17] = 0xff;
      }
      const f19 = getFieldOff(dv, tOff, 19); // RequiredNature (u32 -> 25 = ANY)
      if (f19 && tOff + f19 + 4 <= out.length) {
        dv.setUint32(tOff + f19, 25, true);
      }
      const f20 = getFieldOff(dv, tOff, 20); // RequiredGender (u32 -> 0 = ANY)
      if (f20 && tOff + f20 + 4 <= out.length) {
        dv.setUint32(tOff + f20, 0, true);
      }
    } else if (mode === 'randomize_given' && origDv && originalBytes && i < origVecLen) {
      const oElemPos = origVecPtr + 4 + i * 4;
      const oTOff = oElemPos + origDv.getUint32(oElemPos, true);
      const f18 = getFieldOff(dv, tOff, 18);
      const oF18 = getFieldOff(origDv, oTOff, 18);
      if (f18 && oF18 && tOff + f18 + 4 <= out.length) {
        dv.setUint32(tOff + f18, origDv.getUint32(oTOff + oF18, true), true);
        tradesTouched++;
      }
      const f17 = getFieldOff(dv, tOff, 17);
      const oF17 = getFieldOff(origDv, oTOff, 17);
      if (f17 && oF17 && tOff + f17 + 1 <= out.length) {
        out[tOff + f17] = originalBytes[oTOff + oF17];
      }
    }
  }

  return { patched: out, tradesTouched };
}
