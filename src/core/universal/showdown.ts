// Pokémon Showdown Team & Spoiler Log Exporter for Duals & Competitive Battles

export interface ShowdownMon {
  id: string;
  species: string;
  nickname: string;
  item: string;
  ability: string;
  level: number;
  nature: string;
  shiny: boolean;
  evs: { hp: number; atk: number; def: number; spa: number; spd: number; spe: number };
  ivs: { hp: number; atk: number; def: number; spa: number; spd: number; spe: number };
  moves: [string, string, string, string];
}

export const NATURES: readonly string[] = [
  'Hardy', 'Lonely', 'Brave', 'Adamant', 'Naughty',
  'Bold', 'Docile', 'Relaxed', 'Impish', 'Lax',
  'Timid', 'Hasty', 'Serious', 'Jolly', 'Naive',
  'Modest', 'Mild', 'Quiet', 'Bashful', 'Rash',
  'Calm', 'Gentle', 'Sassy', 'Careful', 'Quirky',
];

export function createEmptyMon(species = 'Garchomp', level = 50): ShowdownMon {
  return {
    id: Math.random().toString(36).slice(2, 9),
    species,
    nickname: '',
    item: 'Leftovers',
    ability: 'Rough Skin',
    level,
    nature: 'Jolly',
    shiny: false,
    evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 },
    moves: ['Earthquake', 'Dragon Claw', 'Swords Dance', 'Protect'],
  };
}

export function formatMonToShowdown(mon: ShowdownMon): string {
  const lines: string[] = [];
  const namePart = mon.nickname.trim()
    ? `${mon.nickname.trim()} (${mon.species.trim()})`
    : mon.species.trim();
  const itemPart = mon.item.trim() ? ` @ ${mon.item.trim()}` : '';
  lines.push(`${namePart}${itemPart}`);

  if (mon.ability.trim()) lines.push(`Ability: ${mon.ability.trim()}`);
  if (mon.level !== 100) lines.push(`Level: ${mon.level}`);
  if (mon.shiny) lines.push('Shiny: Yes');

  const evParts: string[] = [];
  if (mon.evs.hp > 0) evParts.push(`${mon.evs.hp} HP`);
  if (mon.evs.atk > 0) evParts.push(`${mon.evs.atk} Atk`);
  if (mon.evs.def > 0) evParts.push(`${mon.evs.def} Def`);
  if (mon.evs.spa > 0) evParts.push(`${mon.evs.spa} SpA`);
  if (mon.evs.spd > 0) evParts.push(`${mon.evs.spd} SpD`);
  if (mon.evs.spe > 0) evParts.push(`${mon.evs.spe} Spe`);
  if (evParts.length > 0) lines.push(`EVs: ${evParts.join(' / ')}`);

  if (mon.nature.trim()) lines.push(`${mon.nature.trim()} Nature`);

  const ivParts: string[] = [];
  if (mon.ivs.hp !== 31) ivParts.push(`${mon.ivs.hp} HP`);
  if (mon.ivs.atk !== 31) ivParts.push(`${mon.ivs.atk} Atk`);
  if (mon.ivs.def !== 31) ivParts.push(`${mon.ivs.def} Def`);
  if (mon.ivs.spa !== 31) ivParts.push(`${mon.ivs.spa} SpA`);
  if (mon.ivs.spd !== 31) ivParts.push(`${mon.ivs.spd} SpD`);
  if (mon.ivs.spe !== 31) ivParts.push(`${mon.ivs.spe} Spe`);
  if (ivParts.length > 0) lines.push(`IVs: ${ivParts.join(' / ')}`);

  for (const mv of mon.moves) {
    if (mv.trim()) lines.push(`- ${mv.trim()}`);
  }
  return lines.join('\n');
}

export function formatTeamToShowdown(team: ShowdownMon[]): string {
  return team.map(formatMonToShowdown).join('\n\n');
}

export interface ParsedSpoilerEntry {
  species: string;
  types: string;
  abilities: string[];
  moves: string[];
}

/**
 * Parses a UPR-FVX or PokeRandomizer Studio Spoiler Log to extract randomized
 * abilities and movesets so you can 1-click populate a Showdown Dual team!
 */
export function parseSpoilerLogForShowdown(logText: string): Map<string, ParsedSpoilerEntry> {
  const map = new Map<string, ParsedSpoilerEntry>();
  const lines = logText.split(/\r?\n/);

  // 1) Parse UPR-FVX {PKST} / "--Pokemon Base Stats & Types--" table:
  // UPR-FVX v1.6.4 (with BST col): NUM|NAME|TYPE|BST|HP|ATK|DEF|SPA|SPD|SPE|ABILITY1|ABILITY2|ITEM
  // Classic UPR (no BST col):      NUM|NAME|TYPE|HP|ATK|DEF|SPE|SPA|SPD|ABILITY1|ABILITY2|...
  for (const line of lines) {
    if (!line.includes('|')) continue;
    const cols = line.split('|').map((c) => c.trim());
    if (cols.length >= 10 && /^\d+$/.test(cols[0])) {
      const name = cols[1];
      const types = cols[2];
      // Detect whether col 9 is numeric (meaning BST column is present -> abilities start at col 10)
      const abStart = /^\d+$/.test(cols[9] || '') ? 10 : 9;
      const abilities = [cols[abStart], cols[abStart + 1]]
        .filter((a) => a && a !== '-' && a !== '--' && a !== '—' && !/^\d+$/.test(a));
      if (name) {
        map.set(name.toLowerCase(), {
          species: name === name.toUpperCase() ? name.charAt(0) + name.slice(1).toLowerCase() : name,
          types,
          abilities,
          moves: [],
        });
      }
    }
  }

  // 2) Parse UPR-FVX "--Pokemon Movesets--" blocks:
  // 001 Bulbasaur -> ... / Level 1 : Tackle
  let currentMonKey: string | null = null;
  for (const line of lines) {
    const hdr = line.match(/^\d+\s+([A-Za-z0-9'\-.\s♀♂]+?)\s*(?:->|:|\()/);
    if (hdr) {
      const sp = hdr[1].trim();
      const key = sp.toLowerCase();
      currentMonKey = key;
      if (!map.has(key)) {
        map.set(key, { species: sp, types: '', abilities: [], moves: [] });
      }
      continue;
    }
    if (currentMonKey) {
      const mv = line.match(/(?:Level\s+\d+|Lv\.\s*\d+|Evo)\s*:\s*(.+)$/i);
      if (mv) {
        const moveName = mv[1].trim();
        const entry = map.get(currentMonKey);
        if (entry && moveName && !entry.moves.includes(moveName)) {
          entry.moves.push(moveName);
        }
      } else if (line.trim() === '') {
        currentMonKey = null;
      }
    }
  }

  return map;
}
