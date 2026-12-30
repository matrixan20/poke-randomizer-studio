// Locke Survival & Critical Hit Damage Calculator (Gen 3-7)
// Answers the #1 Nuzlocke question fast: "Do I survive a max-roll Crit?"

import { computeDefenseMultiplier } from './typeAnalyzer';
import { PokemonType } from './typeData';

export type MoveCategory = 'physical' | 'special';
export type CritGenMode = 'gen35' | 'gen6plus'; // Gen 3-5 = 2.0x crit, Gen 6+ = 1.5x crit
export type SurvivalVerdict = 'safe' | 'crit_risk' | 'lethal';

export interface DamageCalcInput {
  attackerLevel: number;
  attackerTypes: PokemonType[];
  attackerOffStat: number; // Atk or SpA
  attackerStage: number; // -6..+6
  attackerBurned: boolean;
  moveType: PokemonType;
  moveCategory: MoveCategory;
  movePower: number;
  extraAttackMult: number; // item/ability/weather e.g. 1.0, 1.2, 1.3, 1.5, 2.0

  defenderTypes: PokemonType[];
  defenderMaxHp: number;
  defenderCurrentHpPct: number; // 1..100
  defenderDefStat: number; // Def or SpD
  defenderStage: number; // -6..+6
  hasScreen: boolean; // Reflect (phys) or Light Screen (spec)
  hasEviolite: boolean; // 1.5x Def/SpD
  critGen: CritGenMode;
}

export interface DamageCalcResult {
  effectiveness: number;
  isStab: boolean;
  currentHp: number;
  normalMin: number;
  normalMax: number;
  normalMinPct: number;
  normalMaxPct: number;
  critMin: number;
  critMax: number;
  critMinPct: number;
  critMaxPct: number;
  survivesNormalMax: boolean;
  survivesCritMax: boolean;
  verdict: SurvivalVerdict;
  verdictLabel: string;
  verdictDetail: string;
}

/**
 * Standard official Pokémon stat formula (Gen 3-9) for quick auto-estimation
 * from base stats when the player hasn't typed exact in-game stats.
 */
export function estimatePokemonStat(
  base: number,
  level: number,
  isHp: boolean,
  iv = 15,
  ev = 0,
  natureMult = 1.0
): number {
  const lv = Math.max(1, Math.min(100, Math.round(level)));
  const b = Math.max(1, Math.round(base));
  const evPart = Math.floor(Math.max(0, Math.min(252, ev)) / 4);
  if (isHp) {
    if (b === 1) return 1; // Shedinja
    return Math.floor(((2 * b + iv + evPart) * lv) / 100) + lv + 10;
  }
  const raw = Math.floor(((2 * b + iv + evPart) * lv) / 100) + 5;
  return Math.max(1, Math.floor(raw * natureMult));
}

function stageMultiplier(stage: number): number {
  const s = Math.max(-6, Math.min(6, Math.round(stage)));
  return s >= 0 ? (2 + s) / 2 : 2 / (2 - s);
}

function calcRollDamage(
  level: number,
  power: number,
  atk: number,
  def: number,
  stab: number,
  typeEff: number,
  critMult: number,
  burnMult: number,
  screenMult: number,
  extraMult: number,
  rollPct: number // 85..100
): number {
  if (typeEff === 0 || power <= 0) return 0;
  const base = Math.floor((Math.floor((2 * level) / 5 + 2) * power * atk) / Math.max(1, def) / 50) + 2;
  let dmg = Math.floor((base * rollPct) / 100);
  if (critMult > 1) dmg = Math.floor(dmg * critMult);
  if (stab > 1) dmg = Math.floor(dmg * stab);
  dmg = Math.floor(dmg * typeEff);
  if (burnMult < 1) dmg = Math.floor(dmg * burnMult);
  if (screenMult < 1) dmg = Math.floor(dmg * screenMult);
  if (extraMult !== 1) dmg = Math.floor(dmg * extraMult);
  return Math.max(1, dmg);
}

export function calculateCritSurvival(input: DamageCalcInput): DamageCalcResult {
  const level = Math.max(1, Math.min(100, Math.round(input.attackerLevel)));
  const maxHp = Math.max(1, Math.round(input.defenderMaxHp));
  const currentHp = Math.max(1, Math.round((maxHp * Math.max(1, Math.min(100, input.defenderCurrentHpPct))) / 100));

  const effectiveness = computeDefenseMultiplier(input.moveType, input.defenderTypes);
  const isStab = input.attackerTypes.includes(input.moveType);
  const stabMult = isStab ? 1.5 : 1.0;
  const burnMult = input.moveCategory === 'physical' && input.attackerBurned ? 0.5 : 1.0;
  const evioliteMult = input.hasEviolite ? 1.5 : 1.0;
  const extraMult = Math.max(0.25, Math.min(4, input.extraAttackMult || 1));

  // Normal hit: applies full attacker & defender stages and screens
  const normalAtk = Math.max(1, Math.floor(input.attackerOffStat * stageMultiplier(input.attackerStage)));
  const normalDef = Math.max(
    1,
    Math.floor(input.defenderDefStat * stageMultiplier(input.defenderStage) * evioliteMult)
  );
  const screenMultNormal = input.hasScreen ? 0.5 : 1.0;

  // Critical hit: ignores attacker negative stages, ignores defender positive stages, AND ignores Reflect/Light Screen!
  const critAtk = Math.max(
    1,
    Math.floor(input.attackerOffStat * stageMultiplier(Math.max(0, input.attackerStage)))
  );
  const critDef = Math.max(
    1,
    Math.floor(input.defenderDefStat * stageMultiplier(Math.min(0, input.defenderStage)) * evioliteMult)
  );
  const critMult = input.critGen === 'gen35' ? 2.0 : 1.5;

  const normalMin = calcRollDamage(
    level, input.movePower, normalAtk, normalDef, stabMult, effectiveness, 1.0, burnMult, screenMultNormal, extraMult, 85
  );
  const normalMax = calcRollDamage(
    level, input.movePower, normalAtk, normalDef, stabMult, effectiveness, 1.0, burnMult, screenMultNormal, extraMult, 100
  );

  const critMin = calcRollDamage(
    level, input.movePower, critAtk, critDef, stabMult, effectiveness, critMult, burnMult, 1.0, extraMult, 85
  );
  const critMax = calcRollDamage(
    level, input.movePower, critAtk, critDef, stabMult, effectiveness, critMult, burnMult, 1.0, extraMult, 100
  );

  const normalMinPct = Math.round((normalMin / currentHp) * 1000) / 10;
  const normalMaxPct = Math.round((normalMax / currentHp) * 1000) / 10;
  const critMinPct = Math.round((critMin / currentHp) * 1000) / 10;
  const critMaxPct = Math.round((critMax / currentHp) * 1000) / 10;

  const survivesNormalMax = normalMax < currentHp;
  const survivesCritMax = critMax < currentHp;

  let verdict: SurvivalVerdict;
  let verdictLabel: string;
  let verdictDetail: string;

  if (effectiveness === 0) {
    verdict = 'safe';
    verdictLabel = 'INMUNE (0 daño)';
    verdictDetail = 'Tu Pokémon es completamente inmune a este tipo de ataque.';
  } else if (survivesCritMax) {
    verdict = 'safe';
    verdictLabel = 'SEGURO — Sobrevives incluso a Crítico máximo';
    verdictDetail = `Incluso con Crit Max Roll (${critMax} PS) te quedarían al menos ${currentHp - critMax} PS.`;
  } else if (survivesNormalMax) {
    verdict = 'crit_risk';
    verdictLabel = 'RIESGO DE CRÍTICO — Aguantas normal, pero el Crit te mata';
    verdictDetail = `Un golpe normal máximo hace ${normalMax} PS (${normalMaxPct}%), pero un Crítico llega a ${critMax} PS (${critMaxPct}%). ¡Juega alrededor del crítico!`;
  } else {
    verdict = 'lethal';
    verdictLabel = 'PELIGRO LETAL — Mueres incluso sin Crítico';
    verdictDetail = `El golpe normal máximo (${normalMax} PS = ${normalMaxPct}%) supera tus ${currentHp} PS restantes. ¡Cambia o cura!`;
  }

  return {
    effectiveness,
    isStab,
    currentHp,
    normalMin,
    normalMax,
    normalMinPct,
    normalMaxPct,
    critMin,
    critMax,
    critMinPct,
    critMaxPct,
    survivesNormalMax,
    survivesCritMax,
    verdict,
    verdictLabel,
    verdictDetail,
  };
}
