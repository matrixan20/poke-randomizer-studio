// Team Weakness, Resistance, Ability Immunity & Offensive Coverage Analyzer (Gen 1-9 + Randomized Types)

import { ParsedSpoilerEntry } from './showdown';
import { PokemonType, TYPE_LIST, getDamagingMoveType, getSpeciesTypeInfo, normalizeId } from './typeData';

export const TYPE_ES: Record<PokemonType, string> = {
  Normal: 'Normal',
  Fire: 'Fuego',
  Water: 'Agua',
  Electric: 'Eléctrico',
  Grass: 'Planta',
  Ice: 'Hielo',
  Fighting: 'Lucha',
  Poison: 'Veneno',
  Ground: 'Tierra',
  Flying: 'Volador',
  Psychic: 'Psíquico',
  Bug: 'Bicho',
  Rock: 'Roca',
  Ghost: 'Fantasma',
  Dragon: 'Dragón',
  Dark: 'Siniestro',
  Steel: 'Acero',
  Fairy: 'Hada',
};

export const TYPE_COLORS: Record<PokemonType, string> = {
  Normal: '#a8a29e',
  Fire: '#f97316',
  Water: '#38bdf8',
  Electric: '#facc15',
  Grass: '#22c55e',
  Ice: '#67e8f9',
  Fighting: '#ef4444',
  Poison: '#a855f7',
  Ground: '#d97706',
  Flying: '#818cf8',
  Psychic: '#ec4899',
  Bug: '#84cc16',
  Rock: '#ca8a04',
  Ghost: '#6366f1',
  Dragon: '#7c3aed',
  Dark: '#52525b',
  Steel: '#94a3b8',
  Fairy: '#f472b6',
};

// Gen 6+ official type effectiveness chart: attackType -> { defType: multiplier }
const CHART: Record<PokemonType, Partial<Record<PokemonType, number>>> = {
  Normal: { Rock: 0.5, Ghost: 0, Steel: 0.5 },
  Fire: { Fire: 0.5, Water: 0.5, Grass: 2, Ice: 2, Bug: 2, Rock: 0.5, Dragon: 0.5, Steel: 2 },
  Water: { Fire: 2, Water: 0.5, Grass: 0.5, Ground: 2, Rock: 2, Dragon: 0.5 },
  Electric: { Water: 2, Electric: 0.5, Grass: 0.5, Ground: 0, Flying: 2, Dragon: 0.5 },
  Grass: { Fire: 0.5, Water: 2, Grass: 0.5, Poison: 0.5, Ground: 2, Flying: 0.5, Bug: 0.5, Rock: 2, Dragon: 0.5, Steel: 0.5 },
  Ice: { Fire: 0.5, Water: 0.5, Grass: 2, Ice: 0.5, Ground: 2, Flying: 2, Dragon: 2, Steel: 0.5 },
  Fighting: { Normal: 2, Ice: 2, Poison: 0.5, Flying: 0.5, Psychic: 0.5, Bug: 0.5, Rock: 2, Ghost: 0, Dark: 2, Steel: 2, Fairy: 0.5 },
  Poison: { Grass: 2, Poison: 0.5, Ground: 0.5, Rock: 0.5, Ghost: 0.5, Steel: 0, Fairy: 2 },
  Ground: { Fire: 2, Electric: 2, Grass: 0.5, Poison: 2, Flying: 0, Bug: 0.5, Rock: 2, Steel: 2 },
  Flying: { Electric: 0.5, Grass: 2, Fighting: 2, Bug: 2, Rock: 0.5, Steel: 0.5 },
  Psychic: { Fighting: 2, Poison: 2, Psychic: 0.5, Dark: 0, Steel: 0.5 },
  Bug: { Fire: 0.5, Grass: 2, Fighting: 0.5, Poison: 0.5, Flying: 0.5, Psychic: 2, Ghost: 0.5, Dark: 2, Steel: 0.5, Fairy: 0.5 },
  Rock: { Fire: 2, Ice: 2, Fighting: 0.5, Ground: 0.5, Flying: 2, Bug: 2, Steel: 0.5 },
  Ghost: { Normal: 0, Psychic: 2, Ghost: 2, Dark: 0.5 },
  Dragon: { Dragon: 2, Steel: 0.5, Fairy: 0 },
  Dark: { Fighting: 0.5, Psychic: 2, Ghost: 2, Dark: 0.5, Fairy: 0.5 },
  Steel: { Fire: 0.5, Water: 0.5, Electric: 0.5, Ice: 2, Rock: 2, Steel: 0.5, Fairy: 2 },
  Fairy: { Fire: 0.5, Fighting: 2, Poison: 0.5, Dragon: 2, Dark: 2, Steel: 0.5 },
};

export interface TeamMemberInput {
  species: string;
  nickname?: string;
  ability?: string;
  moves?: string[];
  overrideTypes?: PokemonType[];
}

export interface TypeRowSummary {
  type: PokemonType;
  labelEs: string;
  weak4: number;
  weak2: number;
  neutral: number;
  resist: number;
  immune: number;
  offensiveHits: number; // How many team moves hit this type super-effectively
}

export interface AnalyzedMon {
  species: string;
  nickname: string;
  types: PokemonType[];
  typesFromSpoiler: boolean;
  ability: string;
  dexNum: number;
}

export interface TeamAnalysisResult {
  members: AnalyzedMon[];
  rows: TypeRowSummary[];
  alerts: { tone: 'danger' | 'warn' | 'good'; text: string }[];
  coveredTypesCount: number;
}

export function getTypeMultiplier(atk: PokemonType, def: PokemonType, inverse = false): number {
  const raw = CHART[atk]?.[def] ?? 1;
  if (!inverse) return raw;
  if (raw === 0 || raw === 0.5) return 2;
  if (raw === 2) return 0.5;
  return 1;
}

function parseSpoilerTypes(rawTypes: string): PokemonType[] {
  if (!rawTypes) return [];
  const found: PokemonType[] = [];
  for (const part of rawTypes.split(/[/,\s]+/)) {
    const p = part.trim().toLowerCase();
    const match = TYPE_LIST.find((t) => t.toLowerCase() === p);
    if (match && !found.includes(match)) found.push(match);
  }
  return found;
}

export function computeDefenseMultiplier(
  atkType: PokemonType,
  defTypes: PokemonType[],
  ability = '',
  inverse = false
): number {
  const ab = normalizeId(ability);
  if (ab === 'levitate' && atkType === 'Ground') return 0;
  if ((ab === 'waterabsorb' || ab === 'stormdrain' || ab === 'dryskin') && atkType === 'Water') return 0;
  if ((ab === 'voltabsorb' || ab === 'lightningrod' || ab === 'motordrive') && atkType === 'Electric') return 0;
  if ((ab === 'flashfire' || ab === 'wellbakedbody') && atkType === 'Fire') return 0;
  if (ab === 'sapsipper' && atkType === 'Grass') return 0;
  if (ab === 'eartheater' && atkType === 'Ground') return 0;

  let mult = 1;
  for (const dt of defTypes) {
    mult *= getTypeMultiplier(atkType, dt, inverse);
  }

  if (ab === 'thickfat' && (atkType === 'Fire' || atkType === 'Ice')) mult *= 0.5;
  if (ab === 'heatproof' && atkType === 'Fire') mult *= 0.5;
  if (ab === 'dryskin' && atkType === 'Fire') mult *= 1.25;
  if (ab === 'wonderguard' && mult <= 1) return 0;

  return mult;
}

export function analyzeTeamCoverage(
  team: TeamMemberInput[],
  spoilerMap?: Map<string, ParsedSpoilerEntry>,
  inverse = false
): TeamAnalysisResult {
  const members: AnalyzedMon[] = [];
  const moveTypesPerMon: PokemonType[][] = [];

  for (const m of team) {
    if (!m.species?.trim()) continue;
    const baseInfo = getSpeciesTypeInfo(m.species);
    const spoilerEntry = spoilerMap?.get(m.species.trim().toLowerCase());
    const spoilerTypes = spoilerEntry ? parseSpoilerTypes(spoilerEntry.types) : [];

    let types: PokemonType[] = [];
    let typesFromSpoiler = false;
    if (m.overrideTypes && m.overrideTypes.length > 0) {
      types = m.overrideTypes;
    } else if (spoilerTypes.length > 0) {
      types = spoilerTypes;
      typesFromSpoiler = true;
    } else if (baseInfo) {
      types = baseInfo.types;
    }

    if (types.length === 0) continue;

    members.push({
      species: m.species.trim(),
      nickname: m.nickname?.trim() || '',
      types,
      typesFromSpoiler,
      ability: m.ability?.trim() || '',
      dexNum: baseInfo?.num || 0,
    });

    const mTypes: PokemonType[] = [];
    for (const mv of m.moves || []) {
      const mt = getDamagingMoveType(mv);
      if (mt) mTypes.push(mt);
    }
    moveTypesPerMon.push(mTypes);
  }

  const rows: TypeRowSummary[] = TYPE_LIST.map((t) => {
    let weak4 = 0;
    let weak2 = 0;
    let neutral = 0;
    let resist = 0;
    let immune = 0;
    let offensiveHits = 0;

    for (let i = 0; i < members.length; i++) {
      const mult = computeDefenseMultiplier(t, members[i].types, members[i].ability, inverse);
      if (mult === 0) immune++;
      else if (mult >= 4) weak4++;
      else if (mult > 1) weak2++;
      else if (mult < 1) resist++;
      else neutral++;

      // Count moves on this mon that hit type `t` super-effectively
      const hasSE = moveTypesPerMon[i].some((atk) => getTypeMultiplier(atk, t, inverse) > 1);
      if (hasSE) offensiveHits++;
    }

    return {
      type: t,
      labelEs: TYPE_ES[t],
      weak4,
      weak2,
      neutral,
      resist,
      immune,
      offensiveHits,
    };
  });

  const alerts: { tone: 'danger' | 'warn' | 'good'; text: string }[] = [];
  const totalMoves = moveTypesPerMon.reduce((acc, l) => acc + l.length, 0);
  const coveredTypesCount = rows.filter((r) => r.offensiveHits > 0).length;

  if (members.length >= 2) {
    const dangerWeak = rows
      .filter((r) => r.weak4 + r.weak2 >= Math.max(3, Math.ceil(members.length * 0.5)) && r.resist + r.immune === 0)
      .sort((a, b) => b.weak4 * 2 + b.weak2 - (a.weak4 * 2 + a.weak2));

    for (const d of dangerWeak.slice(0, 3)) {
      alerts.push({
        tone: 'danger',
        text: `Debilidad crítica a ${d.labelEs}: ${d.weak4 + d.weak2}/${members.length} Pokémon son débiles y no tienes ninguna resistencia ni inmunidad.`,
      });
    }

    const uncoveredDef = rows.filter(
      (r) => r.weak4 + r.weak2 >= 2 && r.resist + r.immune === 0 && !dangerWeak.includes(r)
    );
    if (uncoveredDef.length > 0) {
      alerts.push({
        tone: 'warn',
        text: `Sin respuesta defensiva frente a: ${uncoveredDef.slice(0, 4).map((r) => r.labelEs).join(', ')}.`,
      });
    }

    const quadWeaks = rows.filter((r) => r.weak4 > 0);
    if (quadWeaks.length > 0 && alerts.length < 4) {
      alerts.push({
        tone: 'warn',
        text: `Tienes debilidad ×4 a: ${quadWeaks.map((r) => r.labelEs).join(', ')}.`,
      });
    }

    if (totalMoves > 0) {
      const missingOff = rows.filter((r) => r.offensiveHits === 0).map((r) => r.labelEs);
      if (coveredTypesCount >= 14) {
        alerts.push({
          tone: 'good',
          text: `Excelente cobertura ofensiva: tus movimientos pegan súper eficaz a ${coveredTypesCount}/18 tipos.`,
        });
      } else if (missingOff.length > 0) {
        alerts.push({
          tone: 'warn',
          text: `Cobertura ofensiva (${coveredTypesCount}/18): te falta pegar súper eficaz a ${missingOff.slice(0, 5).join(', ')}.`,
        });
      }
    }

    if (alerts.length === 0) {
      alerts.push({
        tone: 'good',
        text: 'Equipo defensivamente muy equilibrado: no hay debilidades críticas compartidas sin cubrir.',
      });
    }
  }

  return { members, rows, alerts, coveredTypesCount };
}
