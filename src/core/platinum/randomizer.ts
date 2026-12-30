// Offline Browser Gen 4 Pokémon Platinum Randomizer Engine (accepts UniversalSettings)
// Used automatically when running 100% offline as standalone HTML without the Universal PC Server.
import { NARCArchive } from '../nds/narc';
import {
  NDSRom,
  findHex,
  readU16LE,
  readU32LE,
  searchBytes,
  writeU16LE,
  writeU32LE,
} from '../nds/ndsRom';
import {
  ABILITY_COUNT,
  ABILITY_NAMES,
  BANNED_RANDOM_MOVES,
  BATTLE_HELD_ITEMS,
  GAME_BREAKING_EARLY_MOVES,
  HM_COUNT,
  LEGENDARY_IDS,
  MOVE_COUNT,
  MOVE_NAMES,
  PLATINUM_STATIC_POKEMON,
  POKEMON_COUNT,
  POKEMON_NAMES,
  SAFE_FIELD_ITEMS,
  TM_COUNT,
  TM_ITEM_OFFSET,
  TYPE_NAMES_ES,
  VALID_TYPES,
  WONDER_GUARD_ID,
} from './data';
import {
  PT_DPPT_ALTERNATE_SLOTS,
  PT_FRIENDSHIP_EVO_PREFIX,
  PT_HONEY_TREE_INDICES,
  PT_RIVAL_SCRIPT_FILES,
  PT_RIVAL_SCRIPT_MAGIC,
  PT_TAG_MAGIC_1,
  PT_TAG_MAGIC_2,
  PT_TAG_SCRIPT_FILES,
  PT_TM_DATA_PREFIX,
  PlatinumRomProfile,
  buildPlatinumTrainerTags,
  detectPlatinumProfile,
} from './romConfig';
import { SeededRng, generateRandomSeed } from './rng';
import { UniversalSettings } from '../universal/settings';

const NEGATIVE_ABILITIES = new Set<number>([54, 112]); // Truant, Slow Start
const BAD_ABILITIES = new Set<number>([59, 121, 122]); // Forecast, Multitype, Flower Gift
const TRAPPING_ABILITIES = new Set<number>([23, 42, 71]); // Shadow Tag, Magnet Pull, Arena Trap

export interface RomInfo {
  gameTitle: string;
  romCode: string;
  version: number;
  profile: PlatinumRomProfile;
  sizeBytes: number;
  currentStarters: [number, number, number];
  trainerCount: number;
  wildAreaCount: number;
}

export interface PokemonEntry {
  id: number;
  hp: number;
  atk: number;
  def: number;
  spe: number;
  spa: number;
  spd: number;
  type1: number;
  type2: number;
  ability1: number;
  ability2: number;
  tmCompat: Uint8Array;
}

export interface MoveEntry {
  id: number;
  effectIndex: number;
  category: number;
  power: number;
  type: number;
  accuracy: number;
  pp: number;
}

export interface EvoEntry {
  method: number;
  param: number;
  target: number;
}

export interface LearnsetMove {
  level: number;
  move: number;
}

export interface OfflineRandomizeOutput {
  romBytes: Uint8Array;
  suggestedFileName: string;
  spoilerLog: string;
  seed: string;
  starters: string[];
  levelCaps: { leader: string; cap: number }[];
  appliedTweaks: string[];
  overviewLines: string[];
  elapsedMs: number;
}

function getBst(p: PokemonEntry): number {
  return p.hp + p.atk + p.def + p.spe + p.spa + p.spd;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function scaleLevel(lvl: number, pct: number): number {
  if (pct === 0) return clamp(lvl, 1, 100);
  return clamp(Math.round(lvl * (1 + pct / 100)), 1, 100);
}

export function inspectPlatinumRom(romBytes: Uint8Array): RomInfo {
  const rom = new NDSRom(romBytes);
  const profile = detectPlatinumProfile(rom.romCode, rom.version);
  if (!profile) {
    throw new Error(
      `Modo Offline sin PC solo soporta Pokémon Platino / Following Renegade Platinum (${rom.romCode}). Para HeartGold, Black 2, GBA o 3DS (Rubí Omega/Ultrasol), inicia el Servidor Universal en tu PC.`
    );
  }

  const personalRaw = rom.getFile(profile.files.pokemonStats);
  const wildRaw = rom.getFile(profile.files.wildPokemon);
  const trRaw = rom.getFile(profile.files.trainerData);
  if (!personalRaw || !wildRaw || !trRaw) {
    throw new Error('La ROM no contiene los archivos NARC esperados.');
  }

  const wildNarc = new NARCArchive(wildRaw);
  const trNarc = new NARCArchive(trRaw);

  let starters: [number, number, number] = [387, 390, 393];
  const ovl78 = rom.getOverlay(profile.starterOvlNumber);
  if (ovl78 && ovl78.length >= profile.starterOffset + 10) {
    const s0 = readU16LE(ovl78, profile.starterOffset);
    const s1 = readU16LE(ovl78, profile.starterOffset + 4);
    const s2 = readU16LE(ovl78, profile.starterOffset + 8);
    if (s0 >= 1 && s0 <= POKEMON_COUNT && s1 >= 1 && s1 <= POKEMON_COUNT && s2 >= 1 && s2 <= POKEMON_COUNT) {
      starters = [s0, s1, s2];
    }
  }

  return {
    gameTitle: rom.gameTitle,
    romCode: rom.romCode,
    version: rom.version,
    profile,
    sizeBytes: romBytes.length,
    currentStarters: starters,
    trainerCount: Math.max(0, trNarc.files.length - 1),
    wildAreaCount: wildNarc.files.length,
  };
}

export function randomizePlatinumOffline(
  romBytes: Uint8Array,
  rawSettings: UniversalSettings,
  originalFileName = 'Pokemon_Platino.nds',
  onProgress?: (pct: number, step: string) => void
): OfflineRandomizeOutput {
  const t0 = performance.now();
  const seed = rawSettings.seed.trim() || generateRandomSeed();
  const settings: UniversalSettings = { ...rawSettings, seed };
  const rng = new SeededRng(seed);

  const report = (pct: number, msg: string) => onProgress?.(pct, msg);
  report(5, 'Leyendo cabecera NitroFS de la ROM...');

  const rom = new NDSRom(romBytes);
  const profile = detectPlatinumProfile(rom.romCode, rom.version);
  if (!profile) {
    throw new Error(`Modo Offline sin PC solo soporta Platino/Renegade Platinum (${rom.romCode}).`);
  }

  const log: string[] = [];
  log.push('====================================================================');
  log.push('   POKERANDOMIZER STUDIO v2 (MODO OFFLINE) — SPOILER LOG');
  log.push('====================================================================');
  log.push(`ROM detectada : ${profile.label} (${rom.romCode} v${rom.version})`);
  log.push(`Semilla (Seed): ${seed}`);
  log.push('');

  report(14, 'Extrayendo tablas de Pokémon, movimientos y evoluciones...');
  const personalNarc = new NARCArchive(rom.getFile(profile.files.pokemonStats)!);
  const evoNarc = new NARCArchive(rom.getFile(profile.files.pokemonEvolutions)!);
  const moveNarc = new NARCArchive(rom.getFile(profile.files.moveData)!);
  const learnsetNarc = new NARCArchive(rom.getFile(profile.files.pokemonMovesets)!);
  const scriptNarc = new NARCArchive(rom.getFile(profile.files.scripts)!);
  const arm9 = rom.getARM9();
  let arm9Dirty = false;
  let scriptsDirty = false;

  const pokes: PokemonEntry[] = new Array(POKEMON_COUNT + 1);
  for (let i = 1; i <= POKEMON_COUNT; i++) {
    const b = personalNarc.files[i];
    pokes[i] = {
      id: i,
      hp: b[0], atk: b[1], def: b[2], spe: b[3], spa: b[4], spd: b[5],
      type1: b[6], type2: b[7],
      ability1: b[22], ability2: b[23],
      tmCompat: b.slice(28, 41),
    };
  }

  const moves: MoveEntry[] = new Array(MOVE_COUNT + 1);
  for (let i = 1; i <= MOVE_COUNT; i++) {
    const b = moveNarc.files[i];
    moves[i] = {
      id: i,
      effectIndex: readU16LE(b, 0),
      category: b[2], power: b[3], type: b[4], accuracy: b[5], pp: b[6],
    };
  }

  // Update iconic Gen 7+ move buffs if requested (e.g. Leech Life 20 -> 80 BP, Giga Drain 60 -> 75, etc.)
  if (settings.updateMovesToLatest) {
    const moveBuffs: Record<number, { power?: number; accuracy?: number; pp?: number }> = {
      141: { power: 80, pp: 10 }, // Leech Life (Chupavidas -> 80 BP!)
      202: { power: 75, pp: 10 }, // Giga Drain
      23: { pp: 20 },
      18: { accuracy: 100 },
      46: { accuracy: 100 },
      95: { accuracy: 60 },
      130: { power: 130 }, // Skull Bash
      143: { power: 140 },
      210: { power: 40 }, // Fury Cutter
      228: { power: 40 },
      250: { power: 35, accuracy: 85 },
      280: { power: 75 },
      317: { power: 60, accuracy: 95 }, // Rock Tomb
      331: { power: 25 }, // Bullet Seed
      333: { power: 25 }, // Icicle Spear
      343: { power: 60 }, // Covet
      350: { power: 25, accuracy: 90 }, // Rock Blast
      359: { power: 100 },
      389: { power: 70 }, // Sucker Punch
      409: { power: 75, pp: 10 }, // Drain Punch
      428: { power: 80 },
      452: { power: 120 },
    };
    for (const [idStr, patch] of Object.entries(moveBuffs)) {
      const m = moves[Number(idStr)];
      if (!m) continue;
      if (patch.power !== undefined) m.power = patch.power;
      if (patch.accuracy !== undefined) m.accuracy = patch.accuracy;
      if (patch.pp !== undefined) m.pp = patch.pp;
    }
  }

  const evos: EvoEntry[][] = new Array(POKEMON_COUNT + 1);
  const preEvoOf = new Map<number, number>();
  for (let i = 1; i <= POKEMON_COUNT; i++) {
    const b = evoNarc.files[i];
    const list: EvoEntry[] = [];
    for (let s = 0; s < 7; s++) {
      const method = readU16LE(b, s * 6);
      const param = readU16LE(b, s * 6 + 2);
      const target = readU16LE(b, s * 6 + 4);
      if (method !== 0 && target >= 1 && target <= POKEMON_COUNT) {
        list.push({ method, param, target });
        if (!preEvoOf.has(target)) preEvoOf.set(target, i);
      }
    }
    evos[i] = list;
  }

  const learnsets: LearnsetMove[][] = new Array(POKEMON_COUNT + 1);
  for (let i = 1; i <= POKEMON_COUNT; i++) {
    const b = learnsetNarc.files[i];
    const list: LearnsetMove[] = [];
    for (let pos = 0; pos + 1 < b.length; pos += 2) {
      if (b[pos] === 0xff && b[pos + 1] === 0xff) break;
      const move = b[pos] | ((b[pos + 1] & 0x01) << 8);
      const level = (b[pos + 1] & 0xfe) >>> 1;
      if (move >= 1 && move <= MOVE_COUNT) list.push({ level, move });
    }
    learnsets[i] = list;
  }

  const getEvoDepthFrom = (id: number, visited = new Set<number>()): number => {
    if (visited.has(id)) return 0;
    visited.add(id);
    const list = evos[id];
    if (!list || list.length === 0) return 0;
    let best = 0;
    for (const e of list) best = Math.max(best, 1 + getEvoDepthFrom(e.target, new Set(visited)));
    return best;
  };

  const getTopologicalOrder = (): number[] => {
    const order: number[] = [];
    const seen = new Set<number>();
    const visit = (id: number, stack: Set<number>) => {
      if (seen.has(id) || stack.has(id)) return;
      stack.add(id);
      const pre = preEvoOf.get(id);
      if (pre && !seen.has(pre)) visit(pre, stack);
      seen.add(id);
      order.push(id);
    };
    for (let i = 1; i <= POKEMON_COUNT; i++) visit(i, new Set());
    return order;
  };

  const pickSimilarPokemon = (origId: number, pool: number[], similarStrength: boolean): number => {
    if (!similarStrength || pool.length <= 5) return rng.pick(pool);
    const targetBst = getBst(pokes[origId]);
    for (const tol of [0.1, 0.18, 0.28, 0.45]) {
      const minBst = targetBst * (1 - tol);
      const maxBst = targetBst * (1 + tol);
      const cands = pool.filter((id) => {
        const bst = getBst(pokes[id]);
        return bst >= minBst && bst <= maxBst;
      });
      if (cands.length >= 3) return rng.pick(cands);
    }
    return rng.pick(pool);
  };

  const allPool = (noLeg: boolean, banUnown = false): number[] => {
    const res: number[] = [];
    for (let i = 1; i <= POKEMON_COUNT; i++) {
      if (noLeg && LEGENDARY_IDS.has(i)) continue;
      if (banUnown && i === 201) continue;
      res.push(i);
    }
    return res;
  };

  // 1. STATS, TYPES & ABILITIES (Wonder Guard ONLY ban separated from Truant/Slow Start!)
  report(24, 'Randomizando stats, tipos y habilidades...');
  let statsChanged = 0;
  let typesChanged = 0;
  let abilitiesChanged = 0;
  const topoOrder = getTopologicalOrder();

  if (settings.statsMode !== 'unchanged') {
    for (const id of topoOrder) {
      const p = pokes[id];
      const preId = preEvoOf.get(id);
      if (settings.statsMode === 'shuffle') {
        const arr = [p.hp, p.atk, p.def, p.spe, p.spa, p.spd];
        rng.shuffle(arr);
        [p.hp, p.atk, p.def, p.spe, p.spa, p.spd] = arr;
      } else {
        const targetBst = getBst(p);
        let weights: number[];
        if (settings.statsFollowEvolutions && preId) {
          const pre = pokes[preId];
          weights = [pre.hp, pre.atk, pre.def, pre.spe, pre.spa, pre.spd].map(
            (v) => Math.max(10, v * (0.88 + rng.next() * 0.24))
          );
        } else {
          weights = [0.4 + rng.next(), 0.2 + rng.next(), 0.2 + rng.next(), 0.2 + rng.next(), 0.2 + rng.next(), 0.2 + rng.next()];
        }
        const sumW = weights.reduce((a, b) => a + b, 0);
        const poolPts = Math.max(60, targetBst - 120);
        const vals = weights.map((w) => clamp(Math.round(20 + (w / sumW) * poolPts), 15, 250));
        [p.hp, p.atk, p.def, p.spe, p.spa, p.spd] = vals;
      }
      statsChanged++;
    }
  }

  if (settings.typesMode !== 'unchanged') {
    const follow = settings.typesMode === 'random_follow_evos';
    for (const id of topoOrder) {
      const p = pokes[id];
      const preId = preEvoOf.get(id);
      if (follow && preId) {
        const pre = pokes[preId];
        p.type1 = pre.type1;
        if (pre.type1 !== pre.type2) {
          p.type2 = pre.type2;
        } else if (rng.chance(0.28)) {
          let t2 = rng.pick(VALID_TYPES);
          while (t2 === p.type1) t2 = rng.pick(VALID_TYPES);
          p.type2 = t2;
        } else {
          p.type2 = p.type1;
        }
      } else {
        const t1 = rng.pick(VALID_TYPES);
        let t2 = t1;
        if (rng.chance(0.45)) {
          while (t2 === t1) t2 = rng.pick(VALID_TYPES);
        }
        p.type1 = t1;
        p.type2 = t2;
      }
      typesChanged++;
    }
  }

  if (settings.abilitiesMode === 'random') {
    const allowedAbilities: number[] = [];
    for (let a = 1; a <= ABILITY_COUNT; a++) {
      if (settings.banWonderGuard && a === WONDER_GUARD_ID) continue;
      if (settings.banNegativeAbilities && NEGATIVE_ABILITIES.has(a)) continue;
      if (settings.banBadAbilities && BAD_ABILITIES.has(a)) continue;
      if (settings.banTrappingAbilities && TRAPPING_ABILITIES.has(a)) continue;
      allowedAbilities.push(a);
    }
    for (const id of topoOrder) {
      const p = pokes[id];
      const preId = preEvoOf.get(id);
      if (settings.abilitiesFollowEvolutions && preId) {
        p.ability1 = pokes[preId].ability1;
        p.ability2 = pokes[preId].ability2;
      } else {
        p.ability1 = rng.pick(allowedAbilities);
        if (settings.abilitiesEnsureTwo || rng.chance(0.5)) {
          let a2 = rng.pick(allowedAbilities);
          if (a2 === p.ability1) a2 = settings.abilitiesEnsureTwo ? rng.pick(allowedAbilities) : 0;
          p.ability2 = a2;
        } else {
          p.ability2 = 0;
        }
      }
      abilitiesChanged++;
    }
  }

  // 2. EVOLUTIONS (Remove impossible + Easier Evolution Levels like Pseudos Lv 40!)
  report(34, 'Facilitando y procesando evoluciones...');
  let evosFixed = 0;
  let evosRandomized = 0;

  if (settings.evosRemoveImpossible) {
    const changeMoveEvos = settings.learnsetsMode !== 'unchanged';
    const wildsChanged = settings.wildMode !== 'unchanged';
    for (let i = 1; i <= POKEMON_COUNT; i++) {
      const extras: EvoEntry[] = [];
      for (const e of evos[i]) {
        if (e.method === 5) {
          e.method = 4; e.param = 37; evosFixed++;
        } else if (e.method === 6) {
          if (i === 79) { e.method = 7; e.param = 84; }
          else { const item = e.param; e.method = 18; extras.push({ method: 19, param: item, target: e.target }); }
          evosFixed++;
        } else if (changeMoveEvos && e.method === 20) {
          const foundMove = learnsets[i].find((m) => m.move === e.param);
          e.method = 4; e.param = foundMove && foundMove.level > 1 ? foundMove.level : 36; evosFixed++;
        } else if (wildsChanged && e.method === 21) {
          e.method = 4; e.param = 35; evosFixed++;
        }
      }
      for (const ex of extras) if (evos[i].length < 7) evos[i].push(ex);
    }
  }

  // Make evolutions easier: lower pseudo-legendary levels to evosEasierMaxLevel (default 40),
  // 2-stage to ~30, and lower happiness requirement from 220 -> 160!
  if (settings.evosMakeEasier) {
    const maxFinalLvl = clamp(settings.evosEasierMaxLevel || 40, 20, 60);
    const maxMidLvl = Math.max(16, Math.round(maxFinalLvl * 0.72));
    for (let i = 1; i <= POKEMON_COUNT; i++) {
      const hasPre = preEvoOf.has(i);
      for (const e of evos[i]) {
        const targetHasEvo = evos[e.target]?.length > 0;
        if (e.method === 4 || e.method === 8 || e.method === 9 || e.method === 10 || e.method === 22 || e.method === 23) {
          const cap = !hasPre && targetHasEvo ? maxMidLvl : maxFinalLvl;
          if (e.param > cap) {
            e.param = cap;
            evosFixed++;
          }
        }
      }
    }
    const off = findHex(arm9, PT_FRIENDSHIP_EVO_PREFIX);
    if (off >= 0) {
      if (arm9[off] === 220) arm9[off] = 160;
      if (arm9[off + 22] === 220) arm9[off + 22] = 160;
      if (arm9[off + 44] === 220) arm9[off + 44] = 160;
      arm9Dirty = true;
    }
  }

  if (settings.evosRandomMode !== 'unchanged') {
    const pool = allPool(true);
    const stageMap = new Map<number, number>();
    for (let i = 1; i <= POKEMON_COUNT; i++) {
      if (evos[i].length === 0) continue;
      const myStage = stageMap.get(i) ?? 1;
      const myBst = getBst(pokes[i]);
      for (const e of evos[i]) {
        const origTarget = e.target;
        let candidates = pool.filter((cand) => {
          if (cand === i) return false;
          if (settings.evosMaxThreeStages && myStage >= 2 && evos[cand].length > 0) return false;
          if (settings.evosForceGrowth && getBst(pokes[cand]) <= myBst) return false;
          if (settings.evosSameTyping) {
            const pA = pokes[i]; const pB = pokes[cand];
            if (pB.type1 !== pA.type1 && pB.type2 !== pA.type1 && pB.type1 !== pA.type2 && pB.type2 !== pA.type2) return false;
          }
          return true;
        });
        if (candidates.length === 0) candidates = pool.filter((c) => c !== i);
        const picked = pickSimilarPokemon(origTarget, candidates, settings.evosSimilarStrength);
        e.target = picked;
        stageMap.set(picked, Math.max(stageMap.get(picked) ?? 1, myStage + 1));
        evosRandomized++;
      }
    }
  }

  // 3. MOVES, LEARNSETS, TMs, HMs & TUTORS (with full Tutor compatibility randomization!)
  report(44, 'Randomizando movimientos, MTs, MOs y tutores...');
  if (settings.movesRandomPower || settings.movesRandomTypes || settings.movesRandomCategory || settings.movesRandomAccuracy || settings.movesRandomPP) {
    for (let i = 1; i <= MOVE_COUNT; i++) {
      const m = moves[i];
      if (BANNED_RANDOM_MOVES.has(i)) continue;
      if (settings.movesRandomTypes) m.type = rng.pick(VALID_TYPES);
      if (settings.movesRandomPower && m.power > 0 && m.category !== 2) m.power = clamp(20 + rng.nextInt(27) * 5, 20, 150);
      if (settings.movesRandomCategory && m.category !== 2) m.category = rng.chance(0.5) ? 0 : 1;
      if (settings.movesRandomAccuracy && m.accuracy > 0) m.accuracy = clamp(50 + rng.nextInt(11) * 5, 50, 100);
      if (settings.movesRandomPP) m.pp = clamp(5 + rng.nextInt(7) * 5, 5, 35);
    }
  }

  const validRandomMoves: number[] = [];
  const earlyDamagingMoves: number[] = [];
  for (let m = 1; m <= MOVE_COUNT; m++) {
    if (BANNED_RANDOM_MOVES.has(m)) continue;
    validRandomMoves.push(m);
    const mv = moves[m];
    if (mv.category !== 2 && mv.power >= 35 && mv.power <= 65 && mv.accuracy >= 85 && !GAME_BREAKING_EARLY_MOVES.has(m)) {
      earlyDamagingMoves.push(m);
    }
  }

  if (settings.learnsetsMode !== 'unchanged') {
    for (let i = 1; i <= POKEMON_COUNT; i++) {
      const p = pokes[i];
      const orig = learnsets[i];
      if (settings.learnsetsMode === 'metronome_only') {
        learnsets[i] = [{ level: 1, move: 118 }]; // Metronome
        continue;
      }
      const newSet: LearnsetMove[] = [];
      const usedMoves = new Set<number>();
      const levels = orig.map((x) => x.level);
      if (settings.learnsetsStartWith4Moves) {
        let lv1Count = levels.filter((l) => l <= 1).length;
        while (lv1Count < 4) { levels.unshift(1); lv1Count++; }
      }
      for (let idx = 0; idx < levels.length; idx++) {
        const lvl = levels[idx];
        const needDamage = settings.learnsetsForceGoodDamaging && idx === 0;
        const preferStab = settings.learnsetsMode === 'prefer_same_type' && rng.chance(0.45);
        let pool = needDamage ? earlyDamagingMoves : validRandomMoves;
        if (settings.learnsetsBlockBrokenEarly && lvl <= 15) {
          pool = pool.filter((id) => !GAME_BREAKING_EARLY_MOVES.has(id));
        }
        let chosen: number | null = null;
        if (preferStab) {
          const stabPool = pool.filter((id) => (moves[id].type === p.type1 || moves[id].type === p.type2) && !usedMoves.has(id));
          if (stabPool.length > 0) chosen = rng.pick(stabPool);
        }
        if (chosen === null) {
          const avail = pool.filter((id) => !usedMoves.has(id));
          chosen = rng.pick(avail.length > 0 ? avail : validRandomMoves);
        }
        usedMoves.add(chosen);
        newSet.push({ level: lvl, move: chosen });
      }
      if (settings.learnsetsReorderByPower) {
        const lvlsSorted = newSet.map((x) => x.level).sort((a, b) => a - b);
        const movesSorted = [...newSet].sort((a, b) => {
          const pa = moves[a.move].category === 2 ? 45 : moves[a.move].power;
          const pb = moves[b.move].category === 2 ? 45 : moves[b.move].power;
          return pa - pb;
        });
        for (let k = 0; k < newSet.length; k++) newSet[k] = { level: lvlsSorted[k], move: movesSorted[k].move };
      }
      learnsets[i] = newSet;
    }
  }

  let tmsRandomized = 0;
  let tmMoves: number[] = [];
  const tmPrefixOff = findHex(arm9, PT_TM_DATA_PREFIX);
  if (tmPrefixOff >= 0) {
    const tmTableOff = tmPrefixOff + PT_TM_DATA_PREFIX.length / 2;
    for (let t = 0; t < TM_COUNT; t++) tmMoves.push(readU16LE(arm9, tmTableOff + t * 2));
    if (settings.tmsMode === 'random') {
      const hmMoves = new Set<number>();
      for (let h = 0; h < HM_COUNT; h++) hmMoves.add(readU16LE(arm9, tmTableOff + (TM_COUNT + h) * 2));
      const tmPool = validRandomMoves.filter((m) => !hmMoves.has(m));
      rng.shuffle(tmPool);
      tmMoves = tmPool.slice(0, TM_COUNT);
      for (let t = 0; t < TM_COUNT; t++) writeU16LE(arm9, tmTableOff + t * 2, tmMoves[t]);
      arm9Dirty = true;
      tmsRandomized = TM_COUNT;
    }
  }

  if (settings.tmCompatMode !== 'unchanged' || settings.hmFullCompat) {
    for (let i = 1; i <= POKEMON_COUNT; i++) {
      const p = pokes[i];
      if (settings.tmCompatMode !== 'unchanged') {
        for (let t = 0; t < TM_COUNT; t++) {
          let learn = false;
          if (settings.tmCompatMode === 'full') learn = true;
          else if (settings.tmCompatMode === 'completely_random') learn = rng.chance(0.5);
          else {
            const mvType = tmMoves[t] ? moves[tmMoves[t]].type : 0;
            learn = rng.chance(mvType === p.type1 || mvType === p.type2 ? 0.9 : 0.25);
          }
          const byteIdx = t >> 3;
          const bit = 1 << (t & 7);
          if (learn) p.tmCompat[byteIdx] |= bit;
          else p.tmCompat[byteIdx] &= ~bit;
        }
      }
      if (settings.hmFullCompat) {
        for (let h = 0; h < HM_COUNT; h++) {
          const idx = TM_COUNT + h;
          p.tmCompat[idx >> 3] |= 1 << (idx & 7);
        }
      }
    }
  }

  // Move Tutors + Tutor Compatibility Randomization
  let tutorsRandomized = 0;
  if (settings.tutorsMode === 'random' || settings.tutorCompatMode !== 'unchanged') {
    const ovl5 = rom.getOverlay(profile.fieldOvlNumber);
    if (ovl5 && ovl5.length > profile.moveTutorCompatOffset + POKEMON_COUNT * profile.moveTutorCompatBytesCount) {
      const tutorMoves: number[] = [];
      for (let t = 0; t < profile.moveTutorCount; t++) {
        tutorMoves.push(readU16LE(ovl5, profile.moveTutorMovesOffset + t * profile.moveTutorBytesCount));
      }
      if (settings.tutorsMode === 'random') {
        const tutorPool = rng.shuffle([...validRandomMoves]);
        for (let t = 0; t < profile.moveTutorCount; t++) {
          tutorMoves[t] = tutorPool[t];
          writeU16LE(ovl5, profile.moveTutorMovesOffset + t * profile.moveTutorBytesCount, tutorPool[t]);
        }
        tutorsRandomized = profile.moveTutorCount;
      }
      if (settings.tutorCompatMode !== 'unchanged') {
        for (let i = 1; i <= POKEMON_COUNT; i++) {
          const p = pokes[i];
          const base = profile.moveTutorCompatOffset + (i - 1) * profile.moveTutorCompatBytesCount;
          for (let t = 0; t < profile.moveTutorCount; t++) {
            let learn = false;
            if (settings.tutorCompatMode === 'full') learn = true;
            else if (settings.tutorCompatMode === 'completely_random') learn = rng.chance(0.5);
            else {
              const mvType = tutorMoves[t] && moves[tutorMoves[t]] ? moves[tutorMoves[t]].type : 0;
              learn = rng.chance(mvType === p.type1 || mvType === p.type2 ? 0.9 : 0.25);
            }
            const byteOff = base + (t >> 3);
            const bit = 1 << (t & 7);
            if (learn) ovl5[byteOff] |= bit;
            else ovl5[byteOff] &= ~bit;
          }
        }
      }
      rom.writeOverlay(profile.fieldOvlNumber, ovl5);
    }
  }

  // 4. STARTERS
  report(54, 'Configurando iniciales...');
  const ovl78 = rom.getOverlay(profile.starterOvlNumber);
  let origStarters: [number, number, number] = [387, 390, 393];
  let newStarters: [number, number, number] = [387, 390, 393];

  if (ovl78 && ovl78.length >= profile.starterOffset + 12) {
    origStarters = [
      readU16LE(ovl78, profile.starterOffset),
      readU16LE(ovl78, profile.starterOffset + 4),
      readU16LE(ovl78, profile.starterOffset + 8),
    ];
    newStarters = [...origStarters] as [number, number, number];

    if (settings.startersMode !== 'unchanged') {
      const pickDistinct = (pool: number[], count: number) => rng.shuffle([...pool]).slice(0, count);
      if (settings.startersMode === 'custom') {
        newStarters = [
          clamp(settings.customStarters[0], 1, POKEMON_COUNT),
          clamp(settings.customStarters[1], 1, POKEMON_COUNT),
          clamp(settings.customStarters[2], 1, POKEMON_COUNT),
        ];
      } else if (settings.startersTypeMod === 'fire_water_grass') {
        const pickType = (t: number, excl: Set<number>) => {
          const cands = allPool(settings.startersNoLegendaries).filter(
            (id) => !excl.has(id) && (pokes[id].type1 === t || pokes[id].type2 === t) && !preEvoOf.has(id)
          );
          return rng.pick(cands.length > 0 ? cands : allPool(settings.startersNoLegendaries));
        };
        const used = new Set<number>();
        const g = pickType(0x0c, used); used.add(g);
        const f = pickType(0x0a, used); used.add(f);
        const w = pickType(0x0b, used); used.add(w);
        newStarters = [g, f, w];
      } else if (settings.startersMode === 'random_2evos') {
        const list = allPool(settings.startersNoLegendaries).filter((id) => !preEvoOf.has(id) && getEvoDepthFrom(id) >= 2);
        const picked = pickDistinct(list.length >= 3 ? list : allPool(true), 3);
        newStarters = [picked[0], picked[1], picked[2]];
      } else if (settings.startersMode === 'random_basic') {
        const list = allPool(settings.startersNoLegendaries).filter((id) => !preEvoOf.has(id));
        const picked = pickDistinct(list.length >= 3 ? list : allPool(true), 3);
        newStarters = [picked[0], picked[1], picked[2]];
      } else {
        const picked = pickDistinct(allPool(settings.startersNoLegendaries), 3);
        newStarters = [picked[0], picked[1], picked[2]];
      }

      writeU16LE(ovl78, profile.starterOffset, newStarters[0]);
      writeU16LE(ovl78, profile.starterOffset + 4, newStarters[1]);
      writeU16LE(ovl78, profile.starterOffset + 8, newStarters[2]);

      let gfxOff = findHex(ovl78, profile.starterGraphicsPrefix);
      if (gfxOff > 0) {
        gfxOff += profile.starterGraphicsPrefix.length / 2;
        writeU16LE(ovl78, gfxOff + 0x0c, readU16LE(ovl78, gfxOff + 0x0a));
        if (gfxOff % 4 === 0) ovl78[gfxOff + 0x0c] = (ovl78[gfxOff + 0x0c] - 1) & 0xff;
        writeU16LE(ovl78, gfxOff + 0x0a, readU16LE(ovl78, gfxOff + 0x08));
        ovl78[gfxOff + 0x0a] = (ovl78[gfxOff + 0x0a] - 1) & 0xff;
        writeU16LE(ovl78, gfxOff + 0x08, readU16LE(ovl78, gfxOff + 0x06));
        writeU16LE(ovl78, gfxOff + 0x06, readU16LE(ovl78, gfxOff + 0x04));
        writeU16LE(ovl78, gfxOff + 0x04, readU16LE(ovl78, gfxOff + 0x02));
        writeU16LE(ovl78, gfxOff + 0x02, 0x6828);
        writeU16LE(ovl78, gfxOff, 0x182d);
        gfxOff += 0x16;
        writeU16LE(ovl78, gfxOff, 0x6828);
        gfxOff += 0x0a;
        for (let i = 0; i < 3; i++) {
          let starterDiff = newStarters[i] - 4 * (i + 1);
          let instr1 = 0x3200;
          let instr2 = 0x3200;
          if (starterDiff < 0) { instr1 |= 0x800; starterDiff = Math.abs(starterDiff); }
          else if (starterDiff > 255) { instr2 |= 0xff; starterDiff -= 255; }
          instr1 |= starterDiff & 0xff;
          ovl78[gfxOff] = 4 * (i + 1);
          writeU16LE(ovl78, gfxOff + 2, readU16LE(ovl78, gfxOff + 4));
          writeU16LE(ovl78, gfxOff + 4, instr1);
          writeU16LE(ovl78, gfxOff + 8, instr2);
          gfxOff += 0x0e;
        }
        ovl78[gfxOff] = 1;
        const innerOff = findHex(ovl78, profile.starterGraphicsPrefixInner);
        if (innerOff > 0) ovl78[innerOff + profile.starterGraphicsPrefixInner.length / 2 + 1] = 0x68;
      }
      rom.writeOverlay(profile.starterOvlNumber, ovl78);

      for (const fileIdx of PT_RIVAL_SCRIPT_FILES) {
        const f = scriptNarc.files[fileIdx];
        if (!f) continue;
        for (const baseOff of searchBytes(f, PT_RIVAL_SCRIPT_MAGIC)) {
          const jumpLoc = baseOff + PT_RIVAL_SCRIPT_MAGIC.length;
          const jumpRel = new DataView(f.buffer, f.byteOffset + jumpLoc, 4).getInt32(0, true);
          const jumpTo = jumpRel + jumpLoc + 4;
          if (jumpTo < 0 || jumpTo + 2 > f.length) continue;
          const cmd = readU16LE(f, jumpTo);
          if (cmd !== 0xe5 && cmd !== 0x28f && cmd !== 0x125) continue;
          writeU16LE(f, baseOff + 0x08, newStarters[0]);
          writeU16LE(f, baseOff + 0x15, newStarters[1]);
          scriptsDirty = true;
        }
      }
      for (const fileIdx of PT_TAG_SCRIPT_FILES) {
        const f = scriptNarc.files[fileIdx];
        if (!f) continue;
        for (const baseOff of searchBytes(f, PT_TAG_MAGIC_1)) {
          const secondStart = baseOff + PT_TAG_MAGIC_1.length + 2;
          if (secondStart + PT_TAG_MAGIC_2.length + 4 > f.length) continue;
          let ok = true;
          for (let k = 0; k < PT_TAG_MAGIC_2.length; k++) if (f[secondStart + k] !== PT_TAG_MAGIC_2[k]) { ok = false; break; }
          if (!ok) continue;
          const jumpLoc = secondStart + PT_TAG_MAGIC_2.length;
          const jumpRel = new DataView(f.buffer, f.byteOffset + jumpLoc, 4).getInt32(0, true);
          const jumpTo = jumpRel + jumpLoc + 4;
          if (jumpTo < 0 || jumpTo + 2 > f.length || readU16LE(f, jumpTo) !== 0x1b) continue;
          if (readU16LE(f, baseOff + 0x21) === 387) writeU16LE(f, baseOff + 0x21, newStarters[0]);
          else writeU16LE(f, baseOff + 0x21, newStarters[2]);
          writeU16LE(f, baseOff + 0x0e, newStarters[1]);
          scriptsDirty = true;
        }
      }
    }
  }

  log.push('( Starter Pokemon {SRPK} )');
  const starterNames = newStarters.map((id, idx) => {
    const p = pokes[id];
    const tStr = p.type2 !== p.type1 ? `${TYPE_NAMES_ES[p.type1]}/${TYPE_NAMES_ES[p.type2]}` : TYPE_NAMES_ES[p.type1];
    log.push(`Set starter ${idx + 1} to ${POKEMON_NAMES[id]} [${tStr}] (Hab: ${ABILITY_NAMES[p.ability1]})`);
    return POKEMON_NAMES[id];
  });
  log.push('');

  // 5. WILD ENCOUNTERS
  report(65, 'Randomizando encuentros salvajes...');
  let wildSlotsRandomized = 0;
  if (settings.wildMode !== 'unchanged' || settings.wildLevelModifierPct !== 0) {
    const wildNarc = new NARCArchive(rom.getFile(profile.files.wildPokemon)!);
    const wildPool = allPool(settings.wildNoLegendaries, true);
    let bag = rng.shuffle([...wildPool]);
    const globalWildMap = new Map<number, number>();

    const pickWild = (origId: number, areaMap: Map<number, number>): number => {
      if (settings.wildMode === 'unchanged') return origId;
      if (settings.wildMode === 'global_1to1') {
        if (!globalWildMap.has(origId)) globalWildMap.set(origId, pickSimilarPokemon(origId, wildPool, settings.wildSimilarStrength));
        return globalWildMap.get(origId)!;
      }
      if (settings.wildMode === 'area_1to1' || settings.wildMode === 'map_1to1') {
        if (!areaMap.has(origId)) {
          if (settings.wildCatchEmAll) {
            if (bag.length === 0) bag = rng.shuffle([...wildPool]);
            areaMap.set(origId, bag.pop()!);
          } else {
            areaMap.set(origId, pickSimilarPokemon(origId, wildPool, settings.wildSimilarStrength));
          }
        }
        return areaMap.get(origId)!;
      }
      if (settings.wildCatchEmAll) {
        if (bag.length === 0) bag = rng.shuffle([...wildPool]);
        return bag.pop()!;
      }
      return pickSimilarPokemon(origId, wildPool, settings.wildSimilarStrength);
    };

    for (const b of wildNarc.files) {
      const areaMap = new Map<number, number>();
      if (readU32LE(b, 0) !== 0) {
        const grassNew: number[] = new Array(12).fill(1);
        for (let s = 0; s < 12; s++) {
          const lvl = readU32LE(b, 4 + s * 8);
          const sp = readU32LE(b, 8 + s * 8);
          if (sp >= 1 && sp <= POKEMON_COUNT) {
            const nextSp = pickWild(sp, areaMap);
            grassNew[s] = nextSp;
            writeU32LE(b, 4 + s * 8, scaleLevel(lvl, settings.wildLevelModifierPct));
            writeU32LE(b, 8 + s * 8, nextSp);
            wildSlotsRandomized++;
          }
        }
        for (let i = 0; i < 4; i++) {
          const sp = readU32LE(b, 108 + i * 4);
          if (sp >= 1 && sp <= POKEMON_COUNT) {
            writeU32LE(b, 108 + i * 4, settings.wildUseTimeOfDay ? pickWild(sp, areaMap) : grassNew[PT_DPPT_ALTERNATE_SLOTS[i + 2]]);
            wildSlotsRandomized++;
          }
        }
        for (let i = 0; i < 20; i++) {
          if (i >= 2 && i <= 5) continue;
          const offs = 100 + i * 4 + (i >= 10 ? 24 : 0);
          const sp = readU32LE(b, offs);
          if (sp >= 1 && sp <= POKEMON_COUNT) {
            writeU32LE(b, offs, pickWild(sp, areaMap));
            wildSlotsRandomized++;
          }
        }
      }
      let wOff = 204;
      for (let g = 0; g < 5; g++) {
        const rate = readU32LE(b, wOff);
        wOff += 4;
        if (rate !== 0 && g !== 1) {
          for (let s = 0; s < 5; s++) {
            const lvlWord = readU32LE(b, wOff + s * 8);
            const minL = scaleLevel((lvlWord >>> 8) & 0xff, settings.wildLevelModifierPct);
            const maxL = scaleLevel(lvlWord & 0xff, settings.wildLevelModifierPct);
            const sp = readU32LE(b, wOff + 4 + s * 8);
            if (sp >= 1 && sp <= POKEMON_COUNT) {
              writeU32LE(b, wOff + s * 8, (Math.min(minL, maxL) << 8) | Math.max(minL, maxL));
              writeU32LE(b, wOff + 4 + s * 8, pickWild(sp, areaMap));
              wildSlotsRandomized++;
            }
          }
        }
        wOff += 40;
      }
    }
    rom.writeFile(profile.files.wildPokemon, wildNarc.toBytes());

    const exRaw = rom.getFile(profile.files.extraEncounters);
    if (exRaw && settings.wildMode !== 'unchanged') {
      const exNarc = new NARCArchive(exRaw);
      const patchExtra = (fileIdx: number, count: number) => {
        const f = exNarc.files[fileIdx];
        if (!f) return;
        const areaMap = new Map<number, number>();
        for (let k = 0; k < count && k * 4 + 4 <= f.length; k++) {
          const sp = readU32LE(f, k * 4);
          if (sp >= 1 && sp <= POKEMON_COUNT) { writeU32LE(f, k * 4, pickWild(sp, areaMap)); wildSlotsRandomized++; }
        }
      };
      patchExtra(0, 1);
      for (const h of PT_HONEY_TREE_INDICES) patchExtra(h, 6);
      patchExtra(8, 16); patchExtra(9, 32); patchExtra(10, 32);
      rom.writeFile(profile.files.extraEncounters, exNarc.toBytes());
    }
  }

  // 6. TRAINERS (Boss +1..+5 capped strictly at 6!) & REAL LEVEL CAPS EXTRACTION
  report(76, 'Randomizando entrenadores y calculando Level Caps...');
  let trainersModified = 0;
  const computedCaps: { leader: string; cap: number }[] = [];
  const capTrainerLabels: Record<number, string> = {
    0xf6: 'Líder Roco (Roark)',
    0x13b: 'Líder Gardenia',
    0x13e: 'Líder Fantina',
    0x13d: 'Líder Brega (Maylene)',
    0x13c: 'Líder Mananti (Wake)',
    0xfa: 'Líder Acerón (Byron)',
    0x13f: 'Líder Inverna (Candice)',
    0x140: 'Líder Lectro (Volkner)',
    0x105: 'Alto Mando Alecrán',
    0x106: 'Alto Mando Gaia',
    0x107: 'Alto Mando Fausto',
    0x108: 'Alto Mando Delos',
    0x10b: 'Campeona Cintia',
  };

  const trDataNarc = new NARCArchive(rom.getFile(profile.files.trainerData)!);
  const trPokeNarc = new NARCArchive(rom.getFile(profile.files.trainerPokemon)!);
  const newTrPokeNarc = new NARCArchive();
  newTrPokeNarc.files.push(new Uint8Array(8));

  const trainerTags = buildPlatinumTrainerTags();
  const trPool = allPool(settings.trainersNoLegendaries);
  const groupThemes = new Map<string, number>();
  const themePool = rng.shuffle([...VALID_TYPES]);
  const themedGroups = ['GYM1','GYM2','GYM3','GYM4','GYM5','GYM6','GYM7','GYM8','ELITE1','ELITE2','ELITE3','ELITE4','CHAMPION','CYRUS','MARS','JUPITER','SATURN'];
  if (settings.trainersMode === 'type_themed_bosses' || settings.trainersMode === 'type_themed_all') {
    themedGroups.forEach((grp, idx) => groupThemes.set(grp, themePool[idx % themePool.length]));
  }

  const getMovesAtLevel = (speciesId: number, lvl: number): [number, number, number, number] => {
    const ls = learnsets[speciesId] ?? [];
    const learned = ls.filter((m) => m.level <= lvl).map((m) => m.move);
    const unique: number[] = [];
    for (const m of learned) {
      const prevIdx = unique.indexOf(m);
      if (prevIdx >= 0) unique.splice(prevIdx, 1);
      unique.push(m);
    }
    const last4 = unique.slice(-4);
    return [last4[0] ?? 33, last4[1] ?? 0, last4[2] ?? 0, last4[3] ?? 0];
  };

  const evolveFully = (speciesId: number): number => {
    let cur = speciesId;
    for (let step = 0; step < 3; step++) {
      if (evos[cur]?.length > 0) cur = rng.pick(evos[cur]).target;
      else break;
    }
    return cur;
  };

  const evolveForLevel = (speciesId: number, lvl: number): number => {
    let cur = speciesId;
    if (lvl >= 16 && evos[cur]?.length > 0) cur = evos[cur][0].target;
    if (lvl >= 34 && evos[cur]?.length > 0) cur = evos[cur][0].target;
    return cur;
  };

  const capMap = new Map<number, number>();

  for (let i = 1; i < trDataNarc.files.length; i++) {
    const td = trDataNarc.files[i];
    const tpRaw = trPokeNarc.files[i];
    if (!td || !tpRaw) { newTrPokeNarc.files.push(tpRaw ? tpRaw.slice() : new Uint8Array(8)); continue; }

    let pokeType = td[0];
    const hasCustomMoves = (pokeType & 0x01) !== 0;
    let hasItems = (pokeType & 0x02) !== 0;
    const numPokes = td[3];
    const tag = trainerTags.get(i);
    const isBoss = tag !== undefined && (tag.kind === 'GYM_LEADER' || tag.kind === 'ELITE4' || tag.kind === 'CHAMPION' || tag.kind === 'BOSS');

    const team: {
      difficulty: number; abilitySlotByte: number; level: number; species: number; forme: number;
      heldItem: number; moves: [number, number, number, number]; resetMoves: boolean;
    }[] = [];

    let ptr = 0;
    for (let p = 0; p < numPokes; p++) {
      if (ptr + 6 > tpRaw.length) break;
      const difficulty = tpRaw[ptr];
      const abilitySlotByte = tpRaw[ptr + 1];
      const level = readU16LE(tpRaw, ptr + 2);
      const spRaw = readU16LE(tpRaw, ptr + 4);
      ptr += 6;
      let heldItem = 0;
      if (hasItems && ptr + 2 <= tpRaw.length) { heldItem = readU16LE(tpRaw, ptr); ptr += 2; }
      let monMoves: [number, number, number, number] = [0, 0, 0, 0];
      if (hasCustomMoves && ptr + 8 <= tpRaw.length) {
        monMoves = [readU16LE(tpRaw, ptr), readU16LE(tpRaw, ptr + 2), readU16LE(tpRaw, ptr + 4), readU16LE(tpRaw, ptr + 6)];
        ptr += 8;
      }
      ptr += 2;
      team.push({ difficulty, abilitySlotByte, level, species: clamp(spRaw & 0x1ff, 1, POKEMON_COUNT), forme: (spRaw >>> 10) & 0x1f, heldItem, moves: monMoves, resetMoves: false });
    }

    // Add extra Pokemon for Bosses, STRICTLY capped at 6!
    const extraCount = isBoss ? settings.trainersBossExtraPokemon : tag?.kind === 'RIVAL' ? settings.trainersImportantExtraPokemon : 0;
    if (extraCount > 0 && team.length > 0 && team.length < 6) {
      const toAdd = Math.min(extraCount, 6 - team.length);
      const avgLvl = Math.round(team.reduce((acc, m) => acc + m.level, 0) / team.length);
      const template = team[0];
      for (let k = 0; k < toAdd; k++) {
        team.unshift({ difficulty: template.difficulty, abilitySlotByte: 0, level: clamp(avgLvl - 1, 2, 100), species: template.species, forme: 0, heldItem: 0, moves: [0, 0, 0, 0], resetMoves: true });
      }
    }

    const groupThemeType = tag ? groupThemes.get(tag.group) : undefined;
    const themedPool = groupThemeType !== undefined ? trPool.filter((id) => pokes[id].type1 === groupThemeType || pokes[id].type2 === groupThemeType) : trPool;
    const activePool = themedPool.length >= 6 ? themedPool : trPool;

    for (let idx = 0; idx < team.length; idx++) {
      const mon = team[idx];
      mon.level = scaleLevel(mon.level, settings.trainersLevelModifierPct);
      const isRivalAce = tag?.kind === 'RIVAL' && tag.rivalStarterSlot !== undefined && settings.trainersRivalCarriesStarter && idx === team.length - 1;
      if (isRivalAce && tag?.rivalStarterSlot !== undefined) {
        mon.species = evolveForLevel(newStarters[tag.rivalStarterSlot], mon.level);
        mon.forme = 0; mon.resetMoves = true;
      } else if (settings.trainersMode !== 'unchanged') {
        mon.species = pickSimilarPokemon(mon.species, activePool, settings.trainersSimilarStrength);
        mon.forme = 0; mon.resetMoves = true;
      }
      if (settings.trainersForceFullyEvolvedAt > 0 && mon.level >= settings.trainersForceFullyEvolvedAt) {
        const evo = evolveFully(mon.species);
        if (evo !== mon.species) { mon.species = evo; mon.forme = 0; mon.resetMoves = true; }
      }
      if (settings.trainersRandomHeldItemsAll || (settings.trainersRandomHeldItemsBosses && (isBoss || tag?.kind === 'RIVAL'))) {
        hasItems = true; pokeType |= 0x02; mon.heldItem = rng.pick(BATTLE_HELD_ITEMS);
      }
    }

    if (capTrainerLabels[i] && team.length > 0) {
      capMap.set(i, Math.max(...team.map((m) => m.level)));
    }

    td[0] = pokeType;
    td[3] = Math.min(6, team.length);
    const bytesPerMon = 8 + (hasItems ? 2 : 0) + (hasCustomMoves ? 8 : 0);
    const outPoke = new Uint8Array(team.length * bytesPerMon);
    let outPtr = 0;
    for (const mon of team) {
      outPoke[outPtr] = mon.difficulty & 0xff;
      outPoke[outPtr + 1] = mon.abilitySlotByte & 0xff;
      writeU16LE(outPoke, outPtr + 2, mon.level);
      writeU16LE(outPoke, outPtr + 4, (mon.species & 0x1ff) | ((mon.forme & 0x1f) << 10));
      outPtr += 6;
      if (hasItems) { writeU16LE(outPoke, outPtr, mon.heldItem); outPtr += 2; }
      if (hasCustomMoves) {
        const finalMoves = mon.resetMoves || settings.learnsetsMode !== 'unchanged' ? getMovesAtLevel(mon.species, mon.level) : mon.moves;
        for (let m = 0; m < 4; m++) writeU16LE(outPoke, outPtr + m * 2, finalMoves[m]);
        outPtr += 8;
      }
      outPtr += 2;
    }
    newTrPokeNarc.files.push(outPoke);
    trainersModified++;
  }
  rom.writeFile(profile.files.trainerData, trDataNarc.toBytes());
  rom.writeFile(profile.files.trainerPokemon, newTrPokeNarc.toBytes());

  for (const [trIdStr, label] of Object.entries(capTrainerLabels)) {
    const cap = capMap.get(Number(trIdStr));
    if (cap !== undefined) computedCaps.push({ leader: label, cap });
  }

  // 7. STATICS & FIELD ITEMS
  report(86, 'Randomizando estáticos, regalos y objetos...');
  let staticsModified = 0;
  if (settings.staticsMode !== 'unchanged') {
    const legPool = Array.from(LEGENDARY_IDS);
    const nonLegPool = allPool(true);
    const anyPool = allPool(false);
    for (const st of PLATINUM_STATIC_POKEMON) {
      const firstRef = st.speciesRefs[0];
      if (!firstRef) continue;
      const firstFile = scriptNarc.files[firstRef.file];
      if (!firstFile || firstRef.offset + 2 > firstFile.length) continue;
      const curSpecies = readU16LE(firstFile, firstRef.offset);
      if (curSpecies < 1 || curSpecies > POKEMON_COUNT) continue;
      let replacement = settings.staticsMode === 'swap_matching'
        ? (LEGENDARY_IDS.has(curSpecies) ? rng.pick(legPool) : rng.pick(nonLegPool))
        : settings.staticsMode === 'similar_strength'
        ? pickSimilarPokemon(curSpecies, anyPool, true)
        : rng.pick(anyPool);
      let validAll = true;
      for (const ref of st.speciesRefs) {
        const sf = scriptNarc.files[ref.file];
        if (!sf || ref.offset + 2 > sf.length || readU16LE(sf, ref.offset) !== curSpecies) { validAll = false; break; }
      }
      if (!validAll) continue;
      for (const ref of st.speciesRefs) writeU16LE(scriptNarc.files[ref.file], ref.offset, replacement);
      scriptsDirty = true;
      staticsModified++;
    }
  }

  let fieldItemsModified = 0;
  if (settings.fieldItemsMode !== 'unchanged') {
    const itemPool = [...SAFE_FIELD_ITEMS];
    for (let t = 0; t < TM_COUNT; t++) itemPool.push(TM_ITEM_OFFSET + t);
    const itemScript = scriptNarc.files[profile.itemBallsScriptOffset];
    const skipSet = new Set(profile.itemBallsSkip);
    const ballOffsets: number[] = [];
    const collectedItems: number[] = [];
    if (itemScript) {
      let ptr = 0; let scriptIdx = 0;
      while (ptr + 4 <= itemScript.length) {
        if (readU16LE(itemScript, ptr) === 0xfd13) break;
        const rel = new DataView(itemScript.buffer, itemScript.byteOffset + ptr, 4).getInt32(0, true);
        const targetOff = rel + ptr + 4;
        ptr += 4;
        if (!skipSet.has(scriptIdx) && targetOff >= 0 && targetOff + 6 <= itemScript.length) {
          if (readU16LE(itemScript, targetOff) === 0x28 && readU16LE(itemScript, targetOff + 2) === 0x8008) {
            ballOffsets.push(targetOff + 4);
            collectedItems.push(readU16LE(itemScript, targetOff + 4));
          }
        }
        scriptIdx++;
      }
    }
    const hiddenItems: number[] = [];
    const hiBase = profile.hiddenItemTableOffset;
    if (hiBase + profile.hiddenItemCount * 8 <= arm9.length) {
      for (let i = 0; i < profile.hiddenItemCount; i++) hiddenItems.push(readU16LE(arm9, hiBase + i * 8));
    }
    const allOrig = [...collectedItems, ...hiddenItems];
    const replacements = settings.fieldItemsMode === 'shuffle' ? rng.shuffle([...allOrig]) : allOrig.map(() => rng.pick(itemPool));
    let rIdx = 0;
    if (itemScript) { for (const off of ballOffsets) { writeU16LE(itemScript, off, replacements[rIdx++]); fieldItemsModified++; } scriptsDirty = true; }
    if (hiddenItems.length > 0) { for (let i = 0; i < hiddenItems.length; i++) { writeU16LE(arm9, hiBase + i * 8, replacements[rIdx++]); fieldItemsModified++; } arm9Dirty = true; }
  }

  // Save modified NARCs & rebuild ROM
  report(93, 'Empaquetando ROM .nds...');
  for (let i = 1; i <= POKEMON_COUNT; i++) {
    const b = personalNarc.files[i];
    const p = pokes[i];
    b[0] = p.hp; b[1] = p.atk; b[2] = p.def; b[3] = p.spe; b[4] = p.spa; b[5] = p.spd;
    b[6] = p.type1; b[7] = p.type2; b[22] = p.ability1; b[23] = p.ability2;
    b.set(p.tmCompat, 28);
  }
  rom.writeFile(profile.files.pokemonStats, personalNarc.toBytes());

  for (let i = 1; i <= MOVE_COUNT; i++) {
    const b = moveNarc.files[i]; const m = moves[i];
    writeU16LE(b, 0, m.effectIndex); b[2] = m.category; b[3] = m.power; b[4] = m.type; b[5] = m.accuracy; b[6] = m.pp;
  }
  rom.writeFile(profile.files.moveData, moveNarc.toBytes());

  for (let i = 1; i <= POKEMON_COUNT; i++) {
    const b = evoNarc.files[i]; const list = evos[i];
    for (let s = 0; s < 7; s++) {
      writeU16LE(b, s * 6, s < list.length ? list[s].method : 0);
      writeU16LE(b, s * 6 + 2, s < list.length ? list[s].param : 0);
      writeU16LE(b, s * 6 + 4, s < list.length ? list[s].target : 0);
    }
  }
  rom.writeFile(profile.files.pokemonEvolutions, evoNarc.toBytes());

  if (settings.learnsetsMode !== 'unchanged') {
    for (let i = 1; i <= POKEMON_COUNT; i++) {
      const list = learnsets[i];
      let sizeNeeded = list.length * 2 + 2;
      if (sizeNeeded % 4 !== 0) sizeNeeded += 2;
      const out = new Uint8Array(sizeNeeded);
      for (let j = 0; j < list.length; j++) {
        out[j * 2] = list[j].move & 0xff;
        let lvlPart = (list[j].level << 1) & 0xfe;
        if (list[j].move > 255) lvlPart |= 1;
        out[j * 2 + 1] = lvlPart;
      }
      out[list.length * 2] = 0xff;
      out[list.length * 2 + 1] = 0xff;
      learnsetNarc.files[i] = out;
    }
    rom.writeFile(profile.files.pokemonMovesets, learnsetNarc.toBytes());
  }

  if (scriptsDirty) rom.writeFile(profile.files.scripts, scriptNarc.toBytes());
  if (arm9Dirty) rom.writeARM9(arm9);

  // Add Showdown-parseable table to spoiler log
  log.push('NUM|NAME|TYPE|HP|ATK|DEF|SPE|SPA|SPD|ABILITY1|ABILITY2');
  for (let i = 1; i <= POKEMON_COUNT; i++) {
    const p = pokes[i];
    const tStr = p.type2 !== p.type1 ? `${TYPE_NAMES_ES[p.type1]}/${TYPE_NAMES_ES[p.type2]}` : TYPE_NAMES_ES[p.type1];
    log.push(`${i}|${POKEMON_NAMES[i]}|${tStr}|${p.hp}|${p.atk}|${p.def}|${p.spe}|${p.spa}|${p.spd}|${ABILITY_NAMES[p.ability1]}|${ABILITY_NAMES[p.ability2] || '-'}`);
  }
  log.push('');
  log.push('( Level Caps {LVLC} )');
  for (const c of computedCaps) log.push(`${c.leader} - Level Cap: ${c.cap}`);

  const finalRom = rom.save();
  const elapsedMs = Math.round(performance.now() - t0);
  report(100, `¡ROM lista en ${(elapsedMs / 1000).toFixed(2)} s!`);

  const cleanBase = originalFileName.replace(/\.nds$/i, '');
  const safeSeed = seed.replace(/[^A-Za-z0-9_-]/g, '');

  return {
    romBytes: finalRom,
    suggestedFileName: `${cleanBase}_RAND_${safeSeed}.nds`,
    spoilerLog: log.join('\n'),
    seed,
    starters: starterNames,
    levelCaps: computedCaps,
    appliedTweaks: [
      ...(settings.evosMakeEasier ? [`Evoluciones facilitadas (máx Nv. ${settings.evosEasierMaxLevel})`] : []),
      ...(settings.evosRemoveImpossible ? ['Evoluciones por intercambio eliminadas'] : []),
      ...(settings.updateMovesToLatest ? ['Movimientos actualizados (ej. Chupavidas 80)'] : []),
      ...(settings.hmFullCompat ? ['100% compatibilidad de MOs'] : []),
    ],
    overviewLines: [
      `Salvajes randomizados: ${wildSlotsRandomized}`,
      `Entrenadores procesados: ${trainersModified}`,
      `Evoluciones arregladas/facilitadas: ${evosFixed}`,
      `MTs randomizadas: ${tmsRandomized} · Tutores: ${tutorsRandomized}`,
      `Estáticos/Regalos: ${staticsModified} · Objetos: ${fieldItemsModified}`,
    ],
    elapsedMs,
  };
}
