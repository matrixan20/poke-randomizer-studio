// Bit-exact Settings String encoder for Universal Pokémon Randomizer FVX v1.6.4 (Version 430)
// Sourced directly from com.uprfvx.random.Settings.toStringWithoutVersion()
import { crc32 } from '../nds/crc16';
import { UniversalSettings } from './settings';

const UPR_FVX_VERSION = 430;

function bits(...bools: boolean[]): number {
  let val = 0;
  for (let i = 0; i < bools.length; i++) {
    if (bools[i]) val |= 1 << i;
  }
  return val & 0xff;
}

function writeU16LE(arr: number[], val: number): void {
  arr.push(val & 0xff, (val >>> 8) & 0xff);
}

function writeI32LE(arr: number[], val: number): void {
  arr.push(val & 0xff, (val >>> 8) & 0xff, (val >>> 16) & 0xff, (val >>> 24) & 0xff);
}

function writeI32BE(arr: number[], val: number): void {
  arr.push((val >>> 24) & 0xff, (val >>> 16) & 0xff, (val >>> 8) & 0xff, val & 0xff);
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function buildMiscTweaksMask(s: UniversalSettings): number {
  let m = 0;
  if (s.tweakBwExpPatch) m |= 1 << 0;
  if (s.tweakFastestText) m |= 1 << 3;
  if (s.tweakRunningShoesIndoors) m |= 1 << 4;
  if (s.tweakNationalDexAtStart) m |= 1 << 7;
  if (s.tweakFastEggHatching) m |= 1 << 8;
  if (s.tweakRandomizeCatchingTutorial) m |= 1 << 11;
  if (s.tweakRunWithoutShoes) m |= 1 << 18;
  if (s.tweakFasterHpExpBars) m |= 1 << 19;
  if (s.tweakFastDistortionWorld) m |= 1 << 20;
  if (s.tweakDisableLowHpMusic) m |= 1 << 22;
  if (s.tweakReusableTMs) m |= 1 << 23;
  if (s.tweakForgettableHMs) m |= 1 << 24;
  if (s.tweakNoEvYields) m |= 1 << 25;
  return m;
}

export function encodeToUprFvxSettingsString(
  s: UniversalSettings,
  romName = 'Universal',
  targetGeneration = 7
): string {
  const out: number[] = [];

  // 0: general options #1
  out.push(
    bits(
      s.evosRemoveImpossible,
      s.updateMovesToLatest,
      false, // updateMovesLegacy
      false, // randomizeTrainerNames
      false, // randomizeTrainerClassNames
      s.evosMakeEasier,
      s.evosRemoveTimeBased,
      s.evosEstimateLevels
    )
  );

  // 1: pokemon base stats
  out.push(
    bits(
      s.statsFollowEvolutions,
      s.statsMode === 'random',
      s.statsMode === 'shuffle',
      s.statsMode === 'unchanged',
      false, // standardizeEXPCurves
      s.updateBaseStatsToLatest,
      s.statsFollowMegas,
      false // assignEvoStatsRandomly
    )
  );

  // 2: pokemon types
  out.push(
    bits(
      s.typesMode === 'random_follow_evos',
      s.typesMode === 'random_all',
      s.typesMode === 'unchanged',
      false,
      false,
      false,
      s.typesFollowMegas,
      false // dualTypeOnly
    )
  );

  // 3: abilities (NOTE: allowWonderGuard = !banWonderGuard!)
  out.push(
    bits(
      s.abilitiesMode === 'unchanged',
      s.abilitiesMode === 'random',
      !s.banWonderGuard, // allowWonderGuard
      s.abilitiesFollowEvolutions,
      s.banTrappingAbilities,
      s.banNegativeAbilities,
      s.banBadAbilities,
      s.abilitiesFollowMegas
    )
  );

  // 4: starters
  out.push(
    bits(
      s.startersMode === 'custom',
      s.startersMode === 'random_any',
      s.startersMode === 'unchanged',
      s.startersMode === 'random_2evos',
      s.startersRandomHeldItems,
      true, // banBadRandomStarterHeldItems
      false, // allowStarterAltFormes
      s.startersMode === 'random_basic'
    )
  );

  // 5-10: custom starters (3 x 2-byte LE)
  writeU16LE(out, s.customStarters[0] ?? 1);
  writeU16LE(out, s.customStarters[1] ?? 4);
  writeU16LE(out, s.customStarters[2] ?? 7);

  // 11: movesets (bits 0..5 flags, bits 6..7 = guaranteedMoveCount - 2)
  const guaranteedCount = s.learnsetsStartWith4Moves ? 4 : 2;
  out.push(
    bits(
      s.learnsetsMode === 'completely_random',
      s.learnsetsMode === 'prefer_same_type',
      s.learnsetsMode === 'unchanged',
      s.learnsetsMode === 'metronome_only',
      s.learnsetsStartWith4Moves,
      s.learnsetsReorderByPower
    ) | (((guaranteedCount - 2) & 0x03) << 6)
  );

  // 12: movesets good damaging (bit 7 flag + 0..100 percent)
  out.push((s.learnsetsForceGoodDamaging ? 0x80 : 0) | (s.learnsetsForceGoodDamaging ? 60 : 0));

  // 13: trainer pokemon mod
  out.push(
    bits(
      s.trainersMode === 'unchanged',
      s.trainersMode === 'random_all',
      false, // DISTRIBUTED
      false, // MAINPLAYTHROUGH
      s.trainersMode === 'type_themed_all',
      s.trainersMode === 'type_themed_bosses',
      s.trainersMode === 'keep_themes',
      false // KEEP_THEME_OR_PRIMARY
    )
  );

  // 14: trainer evolution level modifier (shifted by -28, stored as byte)
  const evoLvlMod = s.trainersForceFullyEvolvedAt > 0 ? clamp(s.trainersForceFullyEvolvedAt, 1, 100) : 36;
  out.push((evoLvlMod - 28) & 0xff);

  // 15: wild pokemon zones
  const wildEnabled = s.wildMode !== 'unchanged';
  out.push(
    bits(
      !wildEnabled,
      s.wildMode === 'random_all',
      s.wildMode === 'area_1to1',
      s.wildMode === 'global_1to1',
      false, // keepWildEvolutionFamilies
      false, // NAMED_LOCATION
      s.wildMode === 'map_1to1',
      false // splitWildZoneByEncounterTypes
    )
  );

  // 16: wild pokemon restriction
  out.push(
    bits(
      false,
      s.wildSimilarStrength,
      s.wildCatchEmAll,
      false,
      false,
      false,
      false,
      false
    )
  );

  // 17: wild pokemon types/evolutions
  out.push(
    bits(
      true, // WildPokemonTypeMod.NONE
      false,
      false,
      false,
      s.wildEvoMod === 'none',
      s.wildEvoMod === 'basic_only',
      s.wildEvoMod === 'keep_stage',
      false
    )
  );

  // 18: wild pokemon various
  out.push(
    bits(
      s.wildUseTimeOfDay,
      s.wildMinCatchRate > 0,
      s.wildNoLegendaries,
      s.wildRandomHeldItems,
      true, // banBadRandomWildPokemonHeldItems
      true, // balanceShakingGrass
      false,
      false
    )
  );

  // 19: static pokemon & NPC gifts
  out.push(
    bits(
      s.staticsMode === 'unchanged',
      s.staticsMode === 'swap_matching',
      s.staticsMode === 'completely_random',
      s.staticsMode === 'similar_strength',
      false, // limitMainGameLegendaries
      false, // limit600
      false, // allowStaticAltFormes
      s.staticsSwapMegas
    )
  );

  // 20: TM randomization & compatibility
  out.push(
    bits(
      s.tmCompatMode === 'completely_random',
      s.tmCompatMode === 'prefer_same_type',
      s.tmCompatMode === 'unchanged',
      s.tmsMode === 'random',
      s.tmsMode === 'unchanged',
      true, // tmLevelUpMoveSanity
      false, // keepFieldMoveTMs
      s.tmCompatMode === 'full'
    )
  );

  // 21: TMs part 2
  out.push(bits(s.hmFullCompat, s.tmsFollowEvolutions, s.tutorFollowEvolutions));

  // 22: TMs good damaging
  out.push(0);

  // 23: Move Tutor randomization & compatibility
  out.push(
    bits(
      s.tutorCompatMode === 'completely_random',
      s.tutorCompatMode === 'prefer_same_type',
      s.tutorCompatMode === 'unchanged',
      s.tutorsMode === 'random',
      s.tutorsMode === 'unchanged',
      true, // tutorLevelUpMoveSanity
      false, // keepFieldMoveTutors
      s.tutorCompatMode === 'full'
    )
  );

  // 24: Tutors good damaging
  out.push(0);

  // 25: In-game trades (Gen 1–7 scripts require a fixed species, so wonder_trade falls back to randomize_given)
  out.push(
    bits(
      s.inGameTradesMode === 'randomize_both',
      s.inGameTradesMode === 'randomize_given' || s.inGameTradesMode === 'wonder_trade',
      s.tradesRandomItems,
      s.tradesRandomIVs,
      false,
      false,
      s.inGameTradesMode === 'unchanged'
    )
  );

  // 26: Field items
  out.push(
    bits(
      s.fieldItemsMode === 'random',
      s.fieldItemsMode === 'shuffle',
      s.fieldItemsMode === 'unchanged',
      s.fieldItemsBanBad,
      s.fieldItemsMode === 'random_even'
    )
  );

  // 27: Move randomizers + static music
  out.push(
    bits(
      s.movesRandomPower,
      s.movesRandomAccuracy,
      s.movesRandomPP,
      s.movesRandomTypes,
      s.movesRandomCategory,
      true, // correctStaticMusic
      false // randomizeMoveNames
    )
  );

  // 28: Evolutions 1
  out.push(
    bits(
      s.evosRandomMode === 'unchanged',
      s.evosRandomMode === 'random',
      s.evosSimilarStrength,
      s.evosSameTyping,
      s.evosMaxThreeStages,
      false, // evosForceChange
      false, // evosAllowAltFormes
      s.evosRandomMode === 'random_every_level'
    )
  );

  // 29: Trainer misc
  out.push(
    bits(
      s.trainersSimilarStrength,
      s.trainersRivalCarriesStarter,
      false, // trainersMatchTypingDistribution
      s.trainersNoLegendaries,
      s.trainersBlockEarlyWonderGuard,
      s.trainersSwapMegas,
      false, // shinyChance
      s.trainersAvoidDuplicates
    )
  );

  // 30-33: GenRestrictions (-1 = all generations allowed)
  writeI32LE(out, -1);

  // 34-37: MiscTweaks (Big Endian!)
  writeI32BE(out, buildMiscTweaksMask(s));

  // 38: Trainer level modifier (step 1%, shifted -28)
  out.push((clamp(s.trainersLevelModifierPct, -100, 155) - 28) & 0xff);

  // 39: Shop items 1 (Secondary/Special clerk randomization!)
  out.push(
    bits(
      s.shopsSecondaryMode === 'random_100',
      s.shopsSecondaryMode === 'shuffle',
      s.shopsSecondaryMode === 'unchanged',
      false, // banBadRandomShopItems = false for 100% pure random when user wants 100% random!
      s.shopsBanRegularItems,
      s.shopsBanOPItems,
      false,
      s.shopsGuaranteeEvoItems
    )
  );

  // 40: Wild level modifier (step 1%, shifted -28)
  out.push((clamp(s.wildLevelModifierPct, -100, 155) - 28) & 0xff);

  // 41: EXP curve mod, block broken moves, alt forme
  out.push(
    bits(
      true, // ExpCurveMod.LEGENDARIES
      false,
      false,
      s.learnsetsBlockBrokenEarly,
      false, // blockBrokenTMMoves
      false, // blockBrokenTutorMoves
      false, // allowTrainerAlternateFormes
      false // allowWildAltFormes
    )
  );

  // 42: Additional Boss (3 bits << 1) + Important (3 bits << 4) Trainer Pokemon (auto-capped at 6 by UPR-FVX!)
  const bossExtra = clamp(s.trainersBossExtraPokemon, 0, 5);
  const impExtra = clamp(s.trainersImportantExtraPokemon, 0, 5);
  out.push(((bossExtra & 0x07) << 1) | ((impExtra & 0x07) << 4));

  // 43: Additional Regular (0) + AuraMod (UNCHANGED = 0x08) + evolutionMovesForAll (0x40)
  out.push(0x08 | (s.learnsetsEvolutionMovesForAll ? 0x40 : 0));

  // 44: Totem Pokemon (Gen 7)
  out.push(
    bits(
      s.totemsMode === 'unchanged',
      s.totemsMode === 'random',
      s.totemsMode === 'similar_strength',
      s.totemsMode === 'unchanged',
      s.totemsMode === 'random',
      s.totemsMode === 'similar_strength',
      s.totemsMode !== 'unchanged',
      false
    )
  );

  // 45: Totem level modifier
  out.push((clamp(s.totemsLevelModifierPct, -100, 155) - 28) & 0xff);

  // 46-47: Update Base Stats / Moves target generation (Gen 9 = 9 -> clamped cleanly by UPR-FVX to latest supported Gen 9/8/7)
  const latestUpdateGen = Math.max(targetGeneration, 9);
  out.push(latestUpdateGen);
  out.push(latestUpdateGen);

  // 48: Selected EXP Curve (0 = MEDIUM_FAST)
  out.push(0);

  // 49: Static level modifier
  out.push((clamp(s.staticsLevelModifierPct, -100, 155) - 28) & 0xff);

  // 50: Trainer held items & ensure two abilities
  out.push(
    bits(
      s.trainersRandomHeldItemsBosses || s.trainersRandomHeldItemsAll,
      s.trainersRandomHeldItemsBosses || s.trainersRandomHeldItemsAll,
      s.trainersRandomHeldItemsAll,
      false, // consumableOnly
      s.trainersSensibleItemsOnly,
      false, // highestLevelOnly
      s.abilitiesEnsureTwo,
      false // trainersUseLocalPokemon
    )
  );

  // 51: Pickup items
  out.push(
    bits(
      s.pickupItemsMode === 'random',
      s.pickupItemsMode === 'unchanged',
      true, // banBadRandomPickupItems
      true // banIrregularAltFormes
    )
  );

  // 52: Elite Four unique (0) + minimumCatchRateLevel (1..4 -> minus 1, shifted << 3)
  const catchRateLvl = clamp(s.wildMinCatchRate || 1, 1, 4);
  out.push(((catchRateLvl - 1) & 0x07) << 3);

  // 53: Starter type restrictions
  out.push(
    bits(
      s.startersTypeMod === 'none',
      s.startersTypeMod === 'fire_water_grass',
      s.startersTypeMod === 'triangle',
      s.startersTypeMod === 'unique',
      false, // SINGLE_TYPE
      false,
      s.startersNoLegendaries,
      s.startersNoDualTypes
    )
  );

  // 54: starter single-type choice (0 = none)
  out.push(0);

  // 55: Pokémon palettes
  out.push(
    bits(
      s.palettesMode === 'unchanged',
      s.palettesMode === 'random',
      s.palettesFollowTypes,
      s.palettesFollowEvos,
      false
    )
  );

  // 56: Type effectiveness
  out.push(
    bits(
      s.typeEffectivenessMode === 'unchanged',
      s.typeEffectivenessMode === 'random',
      s.typeEffectivenessMode === 'random_balanced',
      false, // KEEP_IDENTITIES
      s.typeEffectivenessMode === 'inverse',
      false,
      s.tweakUpdateTypeEffectiveness
    )
  );

  // 57: Evolutions 2 (Progressive Force Growth!)
  out.push(
    bits(
      s.evosForceGrowth,
      s.evosNoConvergence,
      s.evosMakeEasier, // adjustEvolutionLevels
      false,
      false,
      false,
      false,
      false
    )
  );

  // 58-60: Starter BST limits (0 = disabled)
  out.push(0, 0, 0);

  // 61: Trainer type diversity + better boss movesets
  out.push(
    bits(
      false,
      false,
      false,
      s.trainersBetterBossMovesets,
      s.trainersBetterBossMovesets,
      false,
      false,
      false
    )
  );

  // 62: Battle Style (bits 0..2 mod, bits 3..6 style)
  const bsMod = bits(
    s.trainersBattleStyle === 'unchanged',
    s.trainersBattleStyle === 'random_styles',
    s.trainersBattleStyle === 'all_doubles'
  );
  const bsStyle = bits(
    s.trainersBattleStyle !== 'all_doubles',
    s.trainersBattleStyle === 'all_doubles',
    false,
    false
  );
  out.push(bsMod | (bsStyle << 3));

  // 63: Trainer evolve checkbox + spin slider activation checkboxes
  out.push(
    bits(
      s.trainersForceFullyEvolvedAt > 0,
      false, // banPrematureEvos
      s.trainersLevelModifierPct !== 0,
      s.wildLevelModifierPct !== 0,
      s.totemsLevelModifierPct !== 0,
      s.staticsLevelModifierPct !== 0
    )
  );

  // 64: Shop items 2 (Balance prices + Rare Candy at 10₽!)
  out.push(bits(s.shopsBalancePrices, s.shopsAddCheapRareCandies, false, false, false, false, false, false));

  // 65: General options #2
  out.push(bits(false, false, false, false, false, false, false, false));

  // 66: Make evolutions easier level cap (e.g. 40 for 3-stage pseudos!)
  out.push(clamp(s.evosEasierMaxLevel, 20, 60));

  // 67: BSTMod (UNCHANGED)
  out.push(bits(true, false, false, false, false, false, false, false));

  // 68: BST buff/nerf max pct
  out.push(0);

  // Sanity check: must be exactly 69 bytes before romName
  if (out.length !== 69) {
    throw new Error(`UPR-FVX encoder internal error: expected 69 bytes, got ${out.length}`);
  }

  // Append ASCII romName (length byte + ASCII chars)
  const asciiName = romName.replace(/[^\x20-\x7e]/g, '').slice(0, 60) || 'ROM';
  out.push(asciiName.length);
  for (let i = 0; i < asciiName.length; i++) {
    out.push(asciiName.charCodeAt(i));
  }

  // Append CRC32 (Big Endian) of all bytes so far
  const payload = new Uint8Array(out);
  const sum = crc32(payload);
  writeI32BE(out, sum);

  // Append 4 bytes zero padding
  writeI32LE(out, 0);

  const finalBytes = new Uint8Array(out);
  let bin = '';
  for (let i = 0; i < finalBytes.length; i++) bin += String.fromCharCode(finalBytes[i]);
  return `${UPR_FVX_VERSION}${btoa(bin)}`;
}
