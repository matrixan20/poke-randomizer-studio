// Official Gen 3–7 Pokémon Catch Rate Probability Calculator (inspired by PokeInfo)

import { PokemonType } from './typeData';

export type BallId =
  | 'poke'
  | 'great'
  | 'ultra'
  | 'master'
  | 'quick'
  | 'dusk'
  | 'net'
  | 'timer'
  | 'nest'
  | 'dive'
  | 'repeat';

export type StatusCondition = 'none' | 'par_brn_psn' | 'slp_frz';

export interface CatchCalcInput {
  catchRate: number; // 3..255
  types: PokemonType[];
  hpPercent: number; // 1..100
  level: number; // 1..100
  ball: BallId;
  status: StatusCondition;
  turn: number; // 1..40
  isNightOrCave: boolean;
  isWaterEncounter: boolean;
  alreadyOwned: boolean;
  genGroup: 'gen34' | 'gen57';
  minCatchRateOverride?: number; // From Randomizer minCatchRate (0 = off, else floor)
}

export interface CatchCalcResult {
  perThrowPct: number;
  prob5BallsPct: number;
  prob10BallsPct: number;
  avgBalls: number;
  ballMultiplier: number;
  statusMultiplier: number;
  effectiveCatchRate: number;
  guaranteed: boolean;
}

export const BALL_CATALOG: readonly { id: BallId; name: string; hint: string; color: string }[] = [
  { id: 'poke', name: 'Poké Ball', hint: '×1.0 estándar', color: '#ef4444' },
  { id: 'great', name: 'Super Ball', hint: '×1.5 estándar', color: '#3b82f6' },
  { id: 'ultra', name: 'Ultra Ball', hint: '×2.0 estándar', color: '#eab308' },
  { id: 'quick', name: 'Veloz Ball', hint: '×4 / ×5 en Turno 1', color: '#06b6d4' },
  { id: 'dusk', name: 'Ocaso Ball', hint: '×3 / ×3.5 noche o cueva', color: '#22c55e' },
  { id: 'timer', name: 'Turno Ball', hint: 'Sube con turnos (máx. ×4)', color: '#f97316' },
  { id: 'net', name: 'Malla Ball', hint: '×3 / ×3.5 Agua o Bicho', color: '#14b8a6' },
  { id: 'nest', name: 'Nido Ball', hint: 'Mejor si el nivel es bajo (<30)', color: '#84cc16' },
  { id: 'dive', name: 'Buceo Ball', hint: '×3.5 en agua / surf / pesca', color: '#0284c7' },
  { id: 'repeat', name: 'Acopio Ball', hint: '×3 / ×3.5 si ya lo tienes', color: '#f59e0b' },
  { id: 'master', name: 'Master Ball', hint: '100% garantizado', color: '#a855f7' },
];

export function computeBallMultiplier(input: CatchCalcInput): number {
  const isGen57 = input.genGroup === 'gen57';
  switch (input.ball) {
    case 'master':
      return 255;
    case 'poke':
      return 1;
    case 'great':
      return 1.5;
    case 'ultra':
      return 2;
    case 'quick':
      return input.turn <= 1 ? (isGen57 ? 5 : 4) : 1;
    case 'dusk':
      return input.isNightOrCave ? (isGen57 ? 3.5 : 3.5) : 1;
    case 'net': {
      const matches = input.types.includes('Water') || input.types.includes('Bug');
      return matches ? (isGen57 ? 3.5 : 3) : 1;
    }
    case 'timer':
      return isGen57
        ? Math.min(4, 1 + (Math.max(1, input.turn) - 1) * 0.3)
        : Math.min(4, (Math.max(1, input.turn) + 10) / 10);
    case 'nest':
      return isGen57
        ? Math.max(1, (41 - Math.min(40, Math.max(1, input.level))) / 10)
        : Math.max(1, (40 - Math.min(39, Math.max(1, input.level))) / 10);
    case 'dive':
      return input.isWaterEncounter ? 3.5 : 1;
    case 'repeat':
      return input.alreadyOwned ? (isGen57 ? 3.5 : 3) : 1;
  }
}

export function calculateCatchProbability(input: CatchCalcInput): CatchCalcResult {
  const effectiveCatchRate = Math.max(
    3,
    Math.min(255, Math.max(input.catchRate, input.minCatchRateOverride || 0))
  );
  const ballMultiplier = computeBallMultiplier(input);
  const isGen57 = input.genGroup === 'gen57';
  const statusMultiplier =
    input.status === 'slp_frz'
      ? isGen57
        ? 2.5
        : 2.0
      : input.status === 'par_brn_psn'
        ? 1.5
        : 1.0;

  if (input.ball === 'master') {
    return {
      perThrowPct: 100,
      prob5BallsPct: 100,
      prob10BallsPct: 100,
      avgBalls: 1,
      ballMultiplier,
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
      ballMultiplier,
      statusMultiplier,
      effectiveCatchRate,
      guaranteed: true,
    };
  }

  let pSingle: number;
  if (isGen57) {
    const b = Math.floor(65536 / Math.pow(255 / Math.max(1, a), 0.1875));
    pSingle = Math.pow(Math.min(1, b / 65536), 4);
  } else {
    const b = Math.floor(1048560 / Math.sqrt(Math.sqrt(16711680 / Math.max(1, a))));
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
    statusMultiplier,
    effectiveCatchRate,
    guaranteed: false,
  };
}
