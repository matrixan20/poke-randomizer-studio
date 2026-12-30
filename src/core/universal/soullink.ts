// Multi-Player SoulLink / Dualocke / TriSoulLink Engine + Showdown Battle Replay Parser
// Supports 1 (Solo), 2 (Dualocke), 3 (TriSoulLink) or 4 players with automatic chain-death
// across linked routes, combat check-in alerts, and Duel scoreboard tracking.

import { LOCKE_GAME_PRESETS } from './lockeRoutes';

export type EncounterStatus = 'pending' | 'team' | 'box' | 'dead' | 'missed' | 'dupes';

export interface LockePlayer {
  id: string;
  name: string;
  color: string;
}

export interface LinkedMonSlot {
  playerId: string;
  species: string;
  nickname: string;
  level: number;
  ability?: string;
}

export interface LinkedRouteEncounter {
  id: string;
  route: string;
  status: EncounterStatus;
  slots: LinkedMonSlot[];
  deathNote?: string;
}

export interface DuelRecord {
  id: string;
  label: string; // e.g. "Dual Medalla 1", "Dual Pre-Liga"
  date: string;
  winnerPlayerId: string;
  winnerName: string;
  participants: string[];
  mvpSpecies: string;
  mvpKos: number;
  notes: string;
}

export interface SoulLinkRun {
  id: string;
  name: string;
  gameId: string;
  seed: string;
  createdAt: string;
  badgesEarned: number;
  players: LockePlayer[]; // 1 = Solo, 2 = Dualocke, 3 = TriSoulLink, 4 = Squad
  encounters: LinkedRouteEncounter[];
  duels: DuelRecord[];
}

export interface CoopCombatAlert {
  id: string;
  triggeredBy: string;
  routeOrBoss: string;
  kind: 'route_trainer' | 'gym_boss' | 'duel';
  createdAt: number;
  readyPlayers: string[];
  active: boolean;
}

export const PLAYER_COLORS = ['#8b5cf6', '#10b981', '#f59e0b', '#ec4899'] as const;

export function createSoulLinkRun(params: {
  presetId: string;
  name?: string;
  seed: string;
  playerNames: string[];
}): SoulLinkRun {
  const preset = LOCKE_GAME_PRESETS.find((g) => g.id === params.presetId) || LOCKE_GAME_PRESETS[0];
  const cleanNames = params.playerNames.map((n) => n.trim()).filter(Boolean);
  const finalNames = cleanNames.length > 0 ? cleanNames.slice(0, 4) : ['Entrenador 1'];

  const players: LockePlayer[] = finalNames.map((name, i) => ({
    id: `p${i + 1}`,
    name,
    color: PLAYER_COLORS[i % PLAYER_COLORS.length],
  }));

  const modeLabel =
    players.length === 1
      ? 'Locke Solo'
      : players.length === 2
        ? 'Dualocke'
        : players.length === 3
          ? 'TriSoulLink'
          : 'SquadLink 4P';

  return {
    id: Math.random().toString(36).slice(2, 10),
    name: params.name?.trim() || `${modeLabel} — ${preset.name.split('(')[0].trim()}`,
    gameId: preset.id,
    seed: params.seed,
    createdAt: new Date().toLocaleDateString('es-CL'),
    badgesEarned: 0,
    players,
    encounters: preset.routes.map((route, idx) => ({
      id: `r_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      route,
      status: 'pending',
      slots: players.map((p) => ({
        playerId: p.id,
        species: '',
        nickname: '',
        level: 5,
      })),
    })),
    duels: [],
  };
}

/**
 * Triggers SoulLink Chain Death: when ANY player's Pokémon dies on a route,
 * the entire linked pair/trio/quad on that route dies together!
 */
export function applyChainDeath(
  run: SoulLinkRun,
  encounterId: string,
  fallenPlayerId: string,
  cause = 'combate'
): SoulLinkRun {
  const player = run.players.find((p) => p.id === fallenPlayerId);
  return {
    ...run,
    encounters: run.encounters.map((enc) => {
      if (enc.id !== encounterId) return enc;
      const fallenSlot = enc.slots.find((s) => s.playerId === fallenPlayerId);
      const monLabel = fallenSlot?.nickname || fallenSlot?.species || 'Pokémon';
      const linkedOthers = enc.slots
        .filter((s) => s.playerId !== fallenPlayerId && (s.species || s.nickname))
        .map((s) => s.nickname || s.species);
      const chainMsg =
        linkedOthers.length > 0
          ? `Cayó ${monLabel} (${player?.name || fallenPlayerId}) en ${cause} → arrastra por vínculo a ${linkedOthers.join(', ')}.`
          : `Cayó ${monLabel} (${player?.name || fallenPlayerId}) en ${cause}.`;
      return {
        ...enc,
        status: 'dead',
        deathNote: chainMsg,
      };
    }),
  };
}

/**
 * Migrates legacy v2.1 single-player LockeRun format into SoulLinkRun cleanly.
 */
export function migrateLegacyRun(raw: unknown): SoulLinkRun | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (Array.isArray(obj.players) && Array.isArray(obj.encounters)) {
    return {
      ...(obj as unknown as SoulLinkRun),
      badgesEarned: Number(obj.badgesEarned) || 0,
      duels: Array.isArray(obj.duels) ? (obj.duels as DuelRecord[]) : [],
    };
  }
  // Legacy format had `dualocke: boolean` and flat `species/nickname/level/partnerSpecies`
  if (Array.isArray(obj.encounters)) {
    const isDual = Boolean(obj.dualocke);
    const players: LockePlayer[] = isDual
      ? [
          { id: 'p1', name: 'Jugador 1', color: PLAYER_COLORS[0] },
          { id: 'p2', name: 'Jugador 2', color: PLAYER_COLORS[1] },
        ]
      : [{ id: 'p1', name: 'Jugador 1', color: PLAYER_COLORS[0] }];
    const encs = (obj.encounters as Record<string, unknown>[]).map((e, i) => ({
      id: String(e.id || `m_${i}`),
      route: String(e.route || `Ruta ${i + 1}`),
      status: (e.status as EncounterStatus) || 'pending',
      slots: isDual
        ? [
            {
              playerId: 'p1',
              species: String(e.species || ''),
              nickname: String(e.nickname || ''),
              level: Number(e.level) || 5,
            },
            {
              playerId: 'p2',
              species: String(e.partnerSpecies || ''),
              nickname: '',
              level: Number(e.level) || 5,
            },
          ]
        : [
            {
              playerId: 'p1',
              species: String(e.species || ''),
              nickname: String(e.nickname || ''),
              level: Number(e.level) || 5,
            },
          ],
    }));
    return {
      id: String(obj.id || Math.random().toString(36).slice(2, 10)),
      name: String(obj.name || 'Mi Locke'),
      gameId: String(obj.gameId || 'platinum'),
      seed: String(obj.seed || ''),
      createdAt: String(obj.createdAt || new Date().toLocaleDateString('es-CL')),
      badgesEarned: 0,
      players,
      encounters: encs,
      duels: [],
    };
  }
  return null;
}

export interface ParsedShowdownReplay {
  player1: string;
  player2: string;
  winner: string;
  turns: number;
  mvpSpecies: string;
  mvpKos: number;
  fainted: { side: 'p1' | 'p2'; mon: string }[];
}

/**
 * Parses a pasted Pokémon Showdown battle log OR downloaded Showdown `.html` replay file!
 * Extracts winner, turn count, fainted Pokémon, and KO MVP automatically.
 */
export function parseShowdownBattleLog(rawText: string): ParsedShowdownReplay {
  // If an HTML replay file was dropped, extract the <script type="text/plain" class="battle-log-data"> block
  let logText = rawText;
  const htmlMatch = rawText.match(/<script[^>]*class="battle-log-data"[^>]*>([\s\S]*?)<\/script>/i);
  if (htmlMatch) logText = htmlMatch[1];

  let player1 = 'Jugador 1';
  let player2 = 'Jugador 2';
  let winner = '';
  let turns = 0;

  const activeBySide: Record<'p1' | 'p2', string> = { p1: '', p2: '' };
  const koCounts = new Map<string, number>();
  const fainted: { side: 'p1' | 'p2'; mon: string }[] = [];

  for (const rawLine of logText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line.startsWith('|')) continue;
    const parts = line.split('|');
    const cmd = parts[1];

    if (cmd === 'player') {
      if (parts[2] === 'p1' && parts[3]) player1 = parts[3].trim();
      if (parts[2] === 'p2' && parts[3]) player2 = parts[3].trim();
    } else if (cmd === 'turn') {
      turns = Math.max(turns, Number(parts[2]) || 0);
    } else if (cmd === 'switch' || cmd === 'drag' || cmd === 'replace') {
      const side = parts[2]?.startsWith('p1') ? 'p1' : parts[2]?.startsWith('p2') ? 'p2' : null;
      const details = (parts[3] || '').split(',')[0].trim();
      if (side && details) activeBySide[side] = details;
    } else if (cmd === 'faint') {
      const side = parts[2]?.startsWith('p1') ? 'p1' : parts[2]?.startsWith('p2') ? 'p2' : null;
      if (side) {
        const faintedMon = activeBySide[side] || (parts[2] || '').replace(/^p[12][a-z]?:\s*/i, '').trim();
        fainted.push({ side, mon: faintedMon });
        const oppSide: 'p1' | 'p2' = side === 'p1' ? 'p2' : 'p1';
        const killer = activeBySide[oppSide];
        if (killer) {
          koCounts.set(killer, (koCounts.get(killer) || 0) + 1);
        }
      }
    } else if (cmd === 'win' && parts[2]) {
      winner = parts[2].trim();
    }
  }

  let mvpSpecies = '';
  let mvpKos = 0;
  for (const [sp, count] of koCounts.entries()) {
    if (count > mvpKos) {
      mvpKos = count;
      mvpSpecies = sp;
    }
  }

  return { player1, player2, winner, turns, mvpSpecies, mvpKos, fainted };
}
