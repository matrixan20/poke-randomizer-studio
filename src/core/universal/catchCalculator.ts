// Official Gen 3–9 Pokémon Catch Rate Probability Calculator (inspired by PokeInfo)
// Includes all Poké Balls with distinct catch rate mechanics across Gen 3–9.

import { PokemonType } from './typeData';

export type BallId =
  | 'poke'
  | 'great'
  | 'ultra'
  | 'master'
  | 'quick'
  | 'dusk'
  | 'timer'
  | 'net'
  | 'nest'
  | 'dive'
  | 'repeat'
  | 'level'
  | 'lure'
  | 'fast'
  | 'heavy'
  | 'moon'
  | 'love'
  | 'dream'
  | 'beast'
  | 'safari'
  | 'sport';

export type StatusCondition = 'none' | 'par_brn_psn' | 'slp' | 'frz' | 'slp_frz';

export type CatchGenGroup = 'gen34' | 'gen56' | 'gen7' | 'gen89' | 'gen57';

export interface CatchCalcInput {
  catchRate: number; // 3..255
  types: PokemonType[];
  hpPercent: number; // 1..100
  level: number; // 1..100 (wild Pokémon level)
  ball: BallId;
  status: StatusCondition;
  turn: number; // 1..40
  isNightOrCave: boolean;
  isWaterEncounter: boolean; // Surf / Dive / Underwater
  alreadyOwned: boolean;
  genGroup: CatchGenGroup;
  minCatchRateOverride?: number; // From Randomizer minCatchRate (0 = off, else floor)
  // Optional species & battle context for Apricorn / Special Balls:
  speciesNum?: number; // National Dex # (for Moon Ball & Beast Ball)
  baseSpeed?: number; // Base Speed stat (for Fast Ball: >= 100 -> 4x)
  weightKg?: number; // Weight in kg (for Heavy Ball flat catch-rate modifier)
  playerLevel?: number; // Active player Pokémon level (for Level Ball)
  isFishing?: boolean; // Hooked via fishing rod (for Lure Ball & Dive Ball)
  sameSpeciesOppositeGender?: boolean; // Same species + opposite gender (for Love Ball)
}

export interface CatchCalcResult {
  perThrowPct: number;
  prob5BallsPct: number;
  prob10BallsPct: number;
  avgBalls: number;
  ballMultiplier: number;
  heavyModifier: number; // Flat catch rate delta for Heavy Ball (0 for other balls)
  ballEffectLabel: string; // Human-readable active effect (e.g. "×4", "+30 CR", "×0.1")
  statusMultiplier: number;
  effectiveCatchRate: number;
  guaranteed: boolean;
}

// National Dex numbers of families that evolve via Moon Stone (Piedra Lunar)
const MOON_STONE_FAMILY_NUMS = new Set<number>([
  29, 30, 31, // Nidoran♀, Nidorina, Nidoqueen
  32, 33, 34, // Nidoran♂, Nidorino, Nidoking
  173, 35, 36, // Cleffa, Clefairy, Clefable
  174, 39, 40, // Igglybuff, Jigglypuff, Wigglytuff
  300, 301, // Skitty, Delcatty
  517, 518, // Munna, Musharna
]);

// National Dex numbers of Ultra Beasts (Ultraentes)
const ULTRA_BEAST_NUMS = new Set<number>([
  793, // Nihilego
  794, // Buzzwole
  795, // Pheromosa
  796, // Xurkitree
  797, // Celesteela
  798, // Kartana
  799, // Guzzlord
  803, // Poipole
  804, // Naganadel
  805, // Stakataka
  806, // Blacephalon
]);

export function isMoonStoneFamily(speciesNum?: number): boolean {
  return !!speciesNum && MOON_STONE_FAMILY_NUMS.has(speciesNum);
}

export function isUltraBeast(speciesNum?: number): boolean {
  return !!speciesNum && ULTRA_BEAST_NUMS.has(speciesNum);
}

export function normalizeCatchGen(gen: CatchGenGroup): 'gen34' | 'gen56' | 'gen7' | 'gen89' {
  if (gen === 'gen57') return 'gen7';
  return gen;
}

export const BALL_CATALOG: readonly {
  id: BallId;
  name: string;
  hint: string;
  color: string;
  group: 'standard' | 'conditional' | 'apricorn' | 'special';
}[] = [
  // Standard
  { id: 'poke', name: 'Poké Ball', hint: '×1.0 (igual Honor/Lujo/Sana/Amigo)', color: '#ef4444', group: 'standard' },
  { id: 'great', name: 'Super Ball', hint: '×1.5 estándar', color: '#3b82f6', group: 'standard' },
  { id: 'ultra', name: 'Ultra Ball', hint: '×2.0 estándar', color: '#eab308', group: 'standard' },
  { id: 'master', name: 'Master Ball', hint: '100% garantizado', color: '#a855f7', group: 'standard' },

  // Conditional Shop Balls
  { id: 'quick', name: 'Veloz Ball', hint: '×4 (G4) / ×5 (G5+) en Turno 1', color: '#06b6d4', group: 'conditional' },
  { id: 'dusk', name: 'Ocaso Ball', hint: '×3.5 (G4–6) / ×3 (G7+) noche/cueva', color: '#22c55e', group: 'conditional' },
  { id: 'timer', name: 'Turno Ball', hint: 'Sube por turno (máx. ×4)', color: '#f97316', group: 'conditional' },
  { id: 'net', name: 'Malla Ball', hint: '×3 (G3–6) / ×3.5 (G7+) Agua/Bicho', color: '#14b8a6', group: 'conditional' },
  { id: 'nest', name: 'Nido Ball', hint: 'Mejor si el nivel salvaje es <30', color: '#84cc16', group: 'conditional' },
  { id: 'dive', name: 'Buceo Ball', hint: '×3.5 en surf / buceo / pesca', color: '#0284c7', group: 'conditional' },
  { id: 'repeat', name: 'Acopio Ball', hint: '×3 (G3–6) / ×3.5 (G7+) ya capturado', color: '#f59e0b', group: 'conditional' },

  // Apricorn Balls (Johto / HGSS / Alola / Galar / Paldea)
  { id: 'level', name: 'Nivel Ball', hint: '×2 / ×4 / ×8 si tu nivel es mayor', color: '#facc15', group: 'apricorn' },
  { id: 'lure', name: 'Cebo Ball', hint: '×3 (G4–6) / ×5 (G7) / ×4 (G8+) pesca', color: '#0ea5e9', group: 'apricorn' },
  { id: 'fast', name: 'Rápida Ball', hint: '×4 si Velocidad Base ≥ 100', color: '#fb923c', group: 'apricorn' },
  { id: 'heavy', name: 'Peso Ball', hint: 'Modifica Catch Rate según peso (kg)', color: '#64748b', group: 'apricorn' },
  { id: 'moon', name: 'Luna Ball', hint: '×4 familia Piedra Lunar', color: '#6366f1', group: 'apricorn' },
  { id: 'love', name: 'Amor Ball', hint: '×8 misma especie y género opuesto', color: '#ec4899', group: 'apricorn' },

  // Special & Event Balls
  { id: 'dream', name: 'Ensueño Ball', hint: '×4 si está Dormido (G8–9)', color: '#f472b6', group: 'special' },
  { id: 'beast', name: 'Ente Ball', hint: '×5 Ultraentes / ×0.1 resto', color: '#2563eb', group: 'special' },
  { id: 'safari', name: 'Safari Ball', hint: '×1.5 Zona Safari / G8–9', color: '#65a30d', group: 'special' },
  { id: 'sport', name: 'Competi Ball', hint: '×1.5 Concurso Bichos / G8–9', color: '#dc2626', group: 'special' },
];

/**
 * Heavy Ball flat additive modifier applied directly to base Catch Rate (before clamping to 1..255).
 * Gen 4–6 (HGSS): < 204.8 kg => -20; 204.8–307.1 => +20; 307.2–409.5 => +30; >= 409.6 => +40
 * Gen 7–9:        < 100.0 kg => -20; 100.0–199.9 =>   0; 200.0–299.9 => +20; >= 300.0 => +30
 */
export function computeHeavyBallModifier(weightKg: number, genGroup: CatchGenGroup): number {
  const gen = normalizeCatchGen(genGroup);
  const w = Math.max(0, weightKg);
  if (gen === 'gen34' || gen === 'gen56') {
    if (w >= 409.6) return 40;
    if (w >= 307.2) return 30;
    if (w >= 204.8) return 20;
    return -20;
  }
  // Gen 7–9
  if (w >= 300.0) return 30;
  if (w >= 200.0) return 20;
  if (w >= 100.0) return 0;
  return -20;
}

export function computeBallMultiplier(input: CatchCalcInput): number {
  const gen = normalizeCatchGen(input.genGroup);
  const isGen34 = gen === 'gen34';
  const isGen7Plus = gen === 'gen7' || gen === 'gen89';

  switch (input.ball) {
    case 'master':
      return 255;
    case 'poke':
      return 1;
    case 'great':
    case 'safari':
    case 'sport':
      return 1.5;
    case 'ultra':
      return 2;
    case 'quick':
      return input.turn <= 1 ? (isGen34 ? 4 : 5) : 1;
    case 'dusk':
      return input.isNightOrCave ? (isGen7Plus ? 3 : 3.5) : 1;
    case 'net': {
      const matches = input.types.includes('Water') || input.types.includes('Bug');
      return matches ? (isGen7Plus ? 3.5 : 3) : 1;
    }
    case 'timer':
      return isGen34
        ? Math.min(4, (Math.max(1, input.turn) + 10) / 10)
        : Math.min(4, 1 + (Math.max(1, input.turn) - 1) * 0.3);
    case 'nest':
      return isGen34
        ? Math.max(1, (40 - Math.min(39, Math.max(1, input.level))) / 10)
        : Math.max(1, (41 - Math.min(40, Math.max(1, input.level))) / 10);
    case 'dive':
      return input.isWaterEncounter || input.isFishing ? 3.5 : 1;
    case 'repeat':
      return input.alreadyOwned ? (isGen7Plus ? 3.5 : 3) : 1;
    case 'level': {
      const pLvl = Math.max(1, input.playerLevel ?? input.level);
      const wLvl = Math.max(1, input.level);
      if (pLvl >= wLvl * 4) return 8;
      if (pLvl >= wLvl * 2) return 4;
      if (pLvl > wLvl) return 2;
      return 1;
    }
    case 'lure': {
      if (!input.isFishing) return 1;
      if (gen === 'gen7') return 5;
      if (gen === 'gen89') return 4;
      return 3;
    }
    case 'fast':
      return (input.baseSpeed ?? 0) >= 100 ? 4 : 1;
    case 'heavy':
      // Heavy Ball modifies the base catch rate additively; multiplier stays 1.
      return 1;
    case 'moon':
      return isMoonStoneFamily(input.speciesNum) ? 4 : 1;
    case 'love':
      return input.sameSpeciesOppositeGender ? 8 : 1;
    case 'dream': {
      const isAsleep = input.status === 'slp' || input.status === 'slp_frz';
      return isAsleep ? 4 : 1;
    }
    case 'beast':
      return isUltraBeast(input.speciesNum) ? 5 : 410 / 4096;
  }
}

export function calculateCatchProbability(input: CatchCalcInput): CatchCalcResult {
  const gen = normalizeCatchGen(input.genGroup);
  const isGen34 = gen === 'gen34';

  const baseCatchRate = Math.max(
    3,
    Math.min(255, Math.max(input.catchRate, input.minCatchRateOverride || 0))
  );

  const heavyModifier =
    input.ball === 'heavy' ? computeHeavyBallModifier(input.weightKg ?? 50, input.genGroup) : 0;

  // Heavy Ball clamps modified catch rate to 1..255 (in Gen 7+ min 1, in Gen 4 min 1)
  const effectiveCatchRate =
    input.ball === 'heavy'
      ? Math.max(1, Math.min(255, baseCatchRate + heavyModifier))
      : baseCatchRate;

  const ballMultiplier = computeBallMultiplier(input);
  const isSleepOrFreeze =
    input.status === 'slp' || input.status === 'frz' || input.status === 'slp_frz';
  const statusMultiplier = isSleepOrFreeze
    ? isGen34
      ? 2.0
      : 2.5
    : input.status === 'par_brn_psn'
      ? 1.5
      : 1.0;

  const ballEffectLabel =
    input.ball === 'master'
      ? '100%'
      : input.ball === 'heavy'
        ? `${heavyModifier >= 0 ? '+' : ''}${heavyModifier} CR`
        : `×${Number(ballMultiplier.toFixed(2))}`;

  if (input.ball === 'master') {
    return {
      perThrowPct: 100,
      prob5BallsPct: 100,
      prob10BallsPct: 100,
      avgBalls: 1,
      ballMultiplier,
      heavyModifier: 0,
      ballEffectLabel,
      statusMultiplier,
      effectiveCatchRate,
      guaranteed: true,
    };
  }

  // Approximate maxHP=100, curHP clamped 1..100 for HP% calculation
  const maxHp = 100;
  const curHp = Math.max(1, Math.min(100, input.hpPercent));
  const hpFactor = (3 * maxHp - 2 * curHp) / (3 * maxHp);

  const a = hpFactor * effectiveCatchRate * ballMultiplier * statusMultiplier;

  if (a >= 255) {
    return {
      perThrowPct: 100,
      prob5BallsPct: 100,
      prob10BallsPct: 100,
      avgBalls: 1,
      ballMultiplier: Number(ballMultiplier.toFixed(2)),
      heavyModifier,
      ballEffectLabel,
      statusMultiplier,
      effectiveCatchRate,
      guaranteed: true,
    };
  }

  let pSingle: number;
  if (!isGen34) {
    const b = Math.floor(65536 / Math.pow(255 / Math.max(0.01, a), 0.1875));
    pSingle = Math.pow(Math.min(1, b / 65536), 4);
  } else {
    const b = Math.floor(1048560 / Math.sqrt(Math.sqrt(16711680 / Math.max(0.01, a))));
    pSingle = Math.pow(Math.min(1, b / 65536), 4);
  }

  const pClamped = Math.max(0.0001, Math.min(1, pSingle));
  const p5 = 1 - Math.pow(1 - pClamped, 5);
  const p10 = 1 - Math.pow(1 - pClamped, 10);

  return {
    perThrowPct: Number((pClamped * 100).toFixed(2)),
    prob5BallsPct: Number((p5 * 100).toFixed(1)),
    prob10BallsPct: Number((p10 * 100).toFixed(1)),
    avgBalls: Math.ceil(1 / pClamped),
    ballMultiplier: Number(ballMultiplier.toFixed(2)),
    heavyModifier,
    ballEffectLabel,
    statusMultiplier,
    effectiveCatchRate,
    guaranteed: false,
  };
}
