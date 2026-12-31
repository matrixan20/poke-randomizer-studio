// Multi-Mode Engine: Solo, Dualocke (FFA 2-4P), SoulLink (Co-op 2-4P) & SoulDual Teams (2v2!)
// Plus per-player deterministic seed derivation (same rules, unique seeds), team-scoped chain death,
// Dual Reward/Punishment Wheel, and Pokémon Showdown Battle Replay Parser.

import { EncounterKind, LOCKE_GAME_PRESETS, isEventEncounter, isShinyEncounter } from './lockeRoutes';

export type RunMode = 'solo' | 'dual' | 'soullink' | 'souldual_teams';
export type EncounterStatus = 'pending' | 'team' | 'box' | 'dead' | 'missed' | 'dupes';

export interface LockePlayer {
  id: string;
  name: string;
  color: string;
  teamId: string; // e.g. 'solo', 'p1', 'coop', 'teamA', 'teamB'
  teamName: string; // e.g. 'Equipo A', 'Equipo B', 'Cooperativo'
  playerSeed?: string; // Unique seed derived from host baseSeed + same rules!
}

export interface LinkedMonSlot {
  playerId: string;
  species: string;
  nickname: string;
  level: number;
  ability?: string;
  shiny?: boolean;
}

export interface LinkedRouteEncounter {
  id: string;
  route: string;
  /** Distinguishes wild route encounters from Starter / Gift / Static / Story Events (which don't use up a route). */
  kind?: EncounterKind;
  status: EncounterStatus;
  /** Per-team status override for 2v2 SoulDual / FFA Dual so Team A dying does NOT kill Team B! */
  teamStatuses?: Record<string, EncounterStatus>;
  /** Per-team death notes so rival teams/players NEVER see each other's fallen Pokémon! */
  deathNotesByTeam?: Record<string, string>;
  /** Optional owner team scope (for private Shiny wildcards / Auto-Sync overflow routes in Dual / SoulDual). */
  ownerTeamId?: string;
  slots: LinkedMonSlot[];
  deathNote?: string;
}

export interface DuelRecord {
  id: string;
  label: string;
  date: string;
  winnerPlayerId: string; // playerId or teamId (in 2v2 SoulDual)
  winnerName: string;
  participants: string[];
  mvpSpecies: string;
  mvpKos: number;
  wheelOutcome?: string;
  notes: string;
}

export interface SoulLinkRun {
  id: string;
  name: string;
  mode: RunMode;
  distinctSeeds: boolean;
  gameId: string;
  seed: string;
  createdAt: string;
  badgesEarned: number;
  players: LockePlayer[];
  encounters: LinkedRouteEncounter[];
  duels: DuelRecord[];
}

export interface CoopCombatAlert {
  id: string;
  triggeredBy: string;
  routeOrBoss: string;
  kind: 'route_trainer' | 'gym_boss' | 'duel';
  /** Channel scope: 'global' for Duals/FFA, 'coop' for SoulLink, 'teamA' or 'teamB' for SoulDual 2v2 */
  targetTeamId?: string;
  createdAt: number;
  readyPlayers: string[];
  active: boolean;
}

export interface PlayerPackInfo {
  playerId: string;
  playerName: string;
  teamId: string;
  teamName: string;
  seed: string;
  romFileName: string;
  sizeBytes: number;
  romUrl: string;
  guideUrl: string | null;
  logUrl: string | null;
  starters: string[];
  levelCapsCount: number;
  generatedAt: number;
}

export interface RouteCatchCheckinEntry {
  playerId: string;
  playerName: string;
  species: string;
  nickname: string;
  status: 'pending' | 'caught' | 'missed' | 'dupes';
}

export interface RouteCatchCheckin {
  id: string;
  encounterId: string;
  routeName: string;
  targetTeamId: string; // 'coop' | 'teamA' | 'teamB' | 'global'
  startedBy: string;
  entries: Record<string, RouteCatchCheckinEntry>;
  createdAt: number;
  active: boolean;
}

export interface LivePartyMon {
  species: string;
  nickname: string;
  level: number;
  ability: string;
  item: string;
  nature: string;
  curHp?: number;
  maxHp?: number;
  fainted: boolean;
  shiny?: boolean;
  moves: string[];
}

export interface LivePlayerTelemetry {
  playerId: string;
  playerName: string;
  teamId: string;
  gameLabel: string;
  fileName?: string;
  party: LivePartyMon[];
  updatedAt: number;
  source: 'browser_watcher' | 'server_watcher' | 'manual_sav';
}

export const PLAYER_COLORS = ['#8b5cf6', '#10b981', '#f59e0b', '#ec4899'] as const;

export const RUN_MODE_META: Record<
  RunMode,
  { label: string; badge: string; desc: string; hasChainDeath: boolean; hasDuels: boolean }
> = {
  solo: {
    label: 'Solo Locke',
    badge: '1 Jugador',
    desc: 'Aventura individual clásica con Level Caps, Debilidades y Salón de la Fama.',
    hasChainDeath: false,
    hasDuels: false,
  },
  dual: {
    label: 'Dualocke (Competitivo)',
    badge: '2–4P · Todos vs Todos',
    desc: 'Competencia entre amigos con combates Dual entre medallas, marcador y ruleta. Sin muerte en cadena.',
    hasChainDeath: false,
    hasDuels: true,
  },
  soullink: {
    label: 'SoulLink (Cooperativo)',
    badge: '2–4P · Grupo Unido',
    desc: 'Todos vinculados por ruta: si muere 1 Pokémon, cae todo el vínculo. Incluye alerta "a la par".',
    hasChainDeath: true,
    hasDuels: false,
  },
  souldual_teams: {
    label: 'SoulDual 2v2 (Parejas vs Parejas)',
    badge: '4P · Equipo A vs Equipo B',
    desc: 'SoulLink con muerte en cadena DENTRO de cada pareja, y Dualocke competitivo entre Equipo A y Equipo B.',
    hasChainDeath: true,
    hasDuels: true,
  },
};

export const DEFAULT_DUAL_WHEEL_OPTIONS: readonly string[] = [
  '🎁 El ganador revive 1 Pokémon/vínculo del Cementerio (una sola vez)',
  '🔄 Intercambio obligatorio de 1 Pokémon del equipo con el rival',
  '🚫 El perdedor no puede usar MTs hasta ganar la siguiente medalla',
  '💎 El ganador puede comprar/usar 1 Objeto extra de tienda especial',
  '🧪 El perdedor debe reemplazar 1 Pokémon de su equipo por uno del PC',
  '⚡ El ganador recibe 1 "Vida Extra" (inmunidad a 1 muerte en ruta)',
  '🎲 Comodín: el ganador elige la regla del próximo Dual (Dobles / Monotipo / Sin objetos)',
  '🛡️ Sin castigo: ambos siguen normal (¡se salvó por poco!)',
];

/**
 * Generates a unique, clean deterministic seed per player while sharing identical rules.
 */
export function derivePlayerSeed(
  baseSeed: string,
  playerName: string,
  playerIndex: number,
  distinctSeeds: boolean
): string {
  const cleanBase = (baseSeed || 'POKE').trim().toUpperCase();
  if (!distinctSeeds) return cleanBase;
  const tag = (playerName || `P${playerIndex + 1}`)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);
  return `${cleanBase}-P${playerIndex + 1}${tag ? `-${tag}` : ''}`;
}

/**
 * Randomly shuffles players into balanced 2v2 teams (SoulDual) using Fisher-Yates,
 * preserving names while reassigning teamA/teamB and regenerating derived player seeds.
 */
export function shuffleSoulDualTeams(
  playerNames: string[],
  baseSeed: string,
  distinctSeeds: boolean,
  teamNames: [string, string] = ['Equipo A', 'Equipo B']
): { shuffledNames: string[]; players: LockePlayer[] } {
  const pool = [...playerNames.slice(0, 4)];
  while (pool.length < 4) pool.push(`Jugador ${pool.length + 1}`);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const teamA = teamNames[0]?.trim() || 'Equipo A';
  const teamB = teamNames[1]?.trim() || 'Equipo B';
  const players: LockePlayer[] = pool.map((name, i) => ({
    id: `p${i + 1}`,
    name: name.trim() || `Jugador ${i + 1}`,
    color: PLAYER_COLORS[i % PLAYER_COLORS.length],
    teamId: i < 2 ? 'teamA' : 'teamB',
    teamName: i < 2 ? teamA : teamB,
    playerSeed: derivePlayerSeed(baseSeed, name, i, distinctSeeds),
  }));
  return { shuffledNames: players.map((p) => p.name), players };
}

/**
 * Checks whether a species has already been caught/registered in this run
 * (scoped to the player's team in SoulDual 2v2 or the whole group in SoulLink)
 * to assist with the Dupes Clause during First-Catch Check-in!
 */
export function detectDupesInRun(
  run: SoulLinkRun,
  species: string,
  scopeTeamId?: string,
  excludeEncounterId?: string
): { isDupe: boolean; matchedRoutes: string[] } {
  const norm = species.trim().toLowerCase();
  if (!norm) return { isDupe: false, matchedRoutes: [] };
  const teamPlayerIds = scopeTeamId && scopeTeamId !== 'global' && scopeTeamId !== 'coop'
    ? new Set(run.players.filter((p) => p.teamId === scopeTeamId).map((p) => p.id))
    : new Set(run.players.map((p) => p.id));

  const matchedRoutes: string[] = [];
  for (const enc of run.encounters) {
    if (excludeEncounterId && enc.id === excludeEncounterId) continue;
    for (const sl of enc.slots) {
      if (!teamPlayerIds.has(sl.playerId)) continue;
      if (sl.species.trim().toLowerCase() === norm) {
        matchedRoutes.push(enc.route);
        break;
      }
    }
  }
  return { isDupe: matchedRoutes.length > 0, matchedRoutes };
}

/**
 * Syncs a player's live parsed .sav party into their run encounters cleanly
 * (updates existing species/nicknames/levels, fills pending slots, never overwrites dead routes!).
 */
export function syncLivePartyIntoRun(
  run: SoulLinkRun,
  targetPlayerId: string,
  party: LivePartyMon[],
  gameLabel: string
): SoulLinkRun {
  if (!party.length) return run;
  const player = run.players.find((p) => p.id === targetPlayerId);
  if (!player) return run;

  const nextEncs = run.encounters.map((e) => ({
    ...e,
    teamStatuses: { ...(e.teamStatuses || {}) },
    slots: e.slots.map((s) => ({ ...s })),
  }));

  for (const mon of party) {
    if (!mon.species?.trim()) continue;
    const existing = nextEncs.find((e) =>
      e.slots.some(
        (s) =>
          s.playerId === targetPlayerId &&
          ((s.species && s.species.toLowerCase() === mon.species.toLowerCase()) ||
            (mon.nickname && s.nickname && s.nickname.toLowerCase() === mon.nickname.toLowerCase()))
      )
    );
    if (existing) {
      const slotSt = getSlotStatus(run, existing, targetPlayerId);
      if (slotSt !== 'dead') {
        if (run.mode === 'souldual_teams' || run.mode === 'dual') {
          existing.teamStatuses[player.teamId] = 'team';
        } else {
          existing.status = 'team';
        }
      }
      const sl = existing.slots.find((s) => s.playerId === targetPlayerId);
      if (sl) {
        sl.species = mon.species;
        if (mon.nickname) sl.nickname = mon.nickname;
        sl.level = mon.level;
        if (mon.ability) sl.ability = mon.ability;
        if (mon.shiny) sl.shiny = true;
      }
    } else {
      // Shiny rule:
      // - If the player manually opened an empty "✨ Shiny Comodín" card (for a 2nd+ encounter Shiny),
      //   put a shiny party mon into that golden wildcard card first.
      // - Otherwise (e.g. Shiny was the 1st encounter of a new route), it fills the normal route slot as usual!
      const openShinyWildcard = mon.shiny
        ? nextEncs.find(
            (e) =>
              isShinyEncounter(e.route, e.kind) &&
              getSlotStatus(run, e, targetPlayerId) !== 'dead' &&
              (e.status === 'team' || e.status === 'pending') &&
              e.slots.some((s) => s.playerId === targetPlayerId && !s.species.trim())
          )
        : undefined;
      // Reserve Starter slot first if empty, otherwise prefer regular wild 'route' slots so normal captures
      // don't accidentally consume mid-game static/gift 'event' or 'shiny' wildcard slots.
      const starterEmpty = nextEncs.find(
        (e) =>
          /^inicial/i.test(e.route) &&
          getSlotStatus(run, e, targetPlayerId) !== 'dead' &&
          (e.status === 'team' || e.status === 'pending') &&
          e.slots.some((s) => s.playerId === targetPlayerId && !s.species.trim())
      );
      const routeAvail = nextEncs.find(
        (e) =>
          !isEventEncounter(e.route, e.kind) &&
          !isShinyEncounter(e.route, e.kind) &&
          getSlotStatus(run, e, targetPlayerId) !== 'dead' &&
          (e.status === 'team' || e.status === 'pending') &&
          e.slots.some((s) => s.playerId === targetPlayerId && !s.species.trim())
      );
      const avail =
        openShinyWildcard ||
        starterEmpty ||
        routeAvail ||
        nextEncs.find(
          (e) =>
            !isShinyEncounter(e.route, e.kind) &&
            getSlotStatus(run, e, targetPlayerId) !== 'dead' &&
            (e.status === 'team' || e.status === 'pending') &&
            e.slots.some((s) => s.playerId === targetPlayerId && !s.species.trim())
        );
      if (avail) {
        if (run.mode === 'souldual_teams' || run.mode === 'dual') {
          avail.teamStatuses[player.teamId] = 'team';
        } else {
          avail.status = 'team';
        }
        const sl = avail.slots.find((s) => s.playerId === targetPlayerId)!;
        sl.species = mon.species;
        sl.nickname = mon.nickname;
        sl.level = mon.level;
        if (mon.ability) sl.ability = mon.ability;
        if (mon.shiny) sl.shiny = true;
      } else {
        const isPrivateMode = run.mode === 'souldual_teams' || run.mode === 'dual';
        nextEncs.push({
          id: `sav_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          route: `Auto-Sync (${gameLabel.split('—')[0].trim()})`,
          status: isPrivateMode ? 'pending' : 'team',
          teamStatuses: isPrivateMode ? { [player.teamId]: 'team' } : {},
          ownerTeamId: isPrivateMode ? player.teamId : undefined,
          slots: run.players.map((p) =>
            p.id === targetPlayerId
              ? {
                  playerId: p.id,
                  species: mon.species,
                  nickname: mon.nickname,
                  level: mon.level,
                  ability: mon.ability,
                  shiny: mon.shiny,
                }
              : { playerId: p.id, species: '', nickname: '', level: mon.level }
          ),
        });
      }
    }
  }

  return { ...run, encounters: nextEncs };
}

export function createSoulLinkRun(params: {
  presetId: string;
  mode?: RunMode;
  distinctSeeds?: boolean;
  name?: string;
  seed: string;
  playerNames: string[];
  teamNames?: [string, string];
}): SoulLinkRun {
  const preset = LOCKE_GAME_PRESETS.find((g) => g.id === params.presetId) || LOCKE_GAME_PRESETS[0];
  const cleanNames = params.playerNames.map((n) => n.trim()).filter(Boolean);

  // Infer mode if not provided
  const mode: RunMode =
    params.mode || (cleanNames.length <= 1 ? 'solo' : 'soullink');
  const distinctSeeds = params.distinctSeeds ?? true;

  let targetCount = cleanNames.length || 1;
  if (mode === 'solo') targetCount = 1;
  else if (mode === 'souldual_teams') targetCount = 4;
  else targetCount = Math.max(2, Math.min(4, targetCount));

  const finalNames: string[] = [];
  for (let i = 0; i < targetCount; i++) {
    finalNames.push(cleanNames[i] || `Jugador ${i + 1}`);
  }

  const teamAName = params.teamNames?.[0]?.trim() || 'Equipo A';
  const teamBName = params.teamNames?.[1]?.trim() || 'Equipo B';

  const players: LockePlayer[] = finalNames.map((name, i) => {
    let teamId = 'coop';
    let teamName = 'Cooperativo';
    if (mode === 'solo') {
      teamId = 'p1';
      teamName = name;
    } else if (mode === 'dual') {
      teamId = `p${i + 1}`;
      teamName = name;
    } else if (mode === 'souldual_teams') {
      const isA = i < 2;
      teamId = isA ? 'teamA' : 'teamB';
      teamName = isA ? teamAName : teamBName;
    }
    return {
      id: `p${i + 1}`,
      name,
      color: PLAYER_COLORS[i % PLAYER_COLORS.length],
      teamId,
      teamName,
      playerSeed: derivePlayerSeed(params.seed, name, i, distinctSeeds),
    };
  });

  const modeTitle = RUN_MODE_META[mode].label.split(' ')[0];

  return {
    id: Math.random().toString(36).slice(2, 10),
    name: params.name?.trim() || `${modeTitle} — ${preset.name.split('(')[0].trim()}`,
    mode,
    distinctSeeds,
    gameId: preset.id,
    seed: params.seed,
    createdAt: new Date().toLocaleDateString('es-CL'),
    badgesEarned: 0,
    players,
    encounters: preset.routes.map((route, idx) => ({
      id: `r_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      route,
      kind: isEventEncounter(route) ? 'event' : 'route',
      status: 'pending',
      teamStatuses: {},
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
 * Safely upgrades an already-started run with missing routes & separated Event/Static slots
 * from its game preset (e.g. separating 'Inicial (Villa Raíz)' from 'Ruta 101' and adding
 * Kecleon / Lati@s / Castform / Fossil events) WITHOUT deleting or overwriting existing catches!
 */
export function syncPresetRoutesIntoRun(run: SoulLinkRun): { run: SoulLinkRun; addedCount: number } {
  const preset = LOCKE_GAME_PRESETS.find((g) => g.id === run.gameId);
  if (!preset) return { run, addedCount: 0 };

  // Normalize legacy names like "Inicial (Ruta 101)" -> "Inicial (Villa Raíz)" and "Isla del Sur (Lati@s)" -> "Evento · Isla del Sur (Lati@s)"
  const renamedExisting = run.encounters.map((enc) => {
    let route = enc.route;
    if (/^Inicial \(Ruta 101\)$/i.test(route) && (run.gameId === 'oras' || run.gameId === 'emerald')) {
      route = 'Inicial (Villa Raíz)';
    } else if (/^Isla del Sur \(Lati@s\)$/i.test(route) && run.gameId === 'oras') {
      route = 'Evento · Isla del Sur (Lati@s)';
    }
    return {
      ...enc,
      route,
      kind: enc.kind ?? (isEventEncounter(route) ? 'event' : 'route'),
    };
  });

  const existingByNorm = new Map<string, LinkedRouteEncounter>();
  for (const enc of renamedExisting) {
    existingByNorm.set(enc.route.trim().toLowerCase(), enc);
  }

  let addedCount = 0;
  const merged: LinkedRouteEncounter[] = [];
  const usedIds = new Set<string>();

  for (let idx = 0; idx < preset.routes.length; idx++) {
    const presetRoute = preset.routes[idx];
    const norm = presetRoute.trim().toLowerCase();
    const found = existingByNorm.get(norm);
    if (found) {
      merged.push(found);
      usedIds.add(found.id);
    } else {
      addedCount++;
      merged.push({
        id: `r_sync_${idx}_${Math.random().toString(36).slice(2, 6)}`,
        route: presetRoute,
        kind: isEventEncounter(presetRoute) ? 'event' : 'route',
        status: 'pending',
        teamStatuses: {},
        slots: run.players.map((p) => ({
          playerId: p.id,
          species: '',
          nickname: '',
          level: 5,
        })),
      });
    }
  }

  // Keep any custom user-added routes/events at the end
  for (const enc of renamedExisting) {
    if (!usedIds.has(enc.id)) {
      merged.push(enc);
    }
  }

  return { run: { ...run, encounters: merged }, addedCount };
}

/**
 * Returns true when rivals must NOT see each other's team, captures, or deaths (Dualocke FFA & SoulDual 2v2).
 */
export function isCompetitivePrivateMode(mode: RunMode): boolean {
  return mode === 'dual' || mode === 'souldual_teams';
}

/**
 * Returns the set of player IDs that `viewerPlayerId` is allowed to see in this run.
 * - `solo` / `soullink` / `revealAll=true`: all players.
 * - `dual` (FFA): ONLY `viewerPlayerId`.
 * - `souldual_teams` (2v2): ONLY players on the same team (`teamA` or `teamB`) as `viewerPlayerId`.
 * - Unclaimed viewer (`viewerPlayerId == null`) in private mode: empty set (zero spoilers before joining!).
 */
export function getVisiblePlayerIds(
  run: SoulLinkRun,
  viewerPlayerId?: string | null,
  revealAll = false
): Set<string> {
  if (revealAll || !isCompetitivePrivateMode(run.mode)) {
    return new Set(run.players.map((p) => p.id));
  }
  if (!viewerPlayerId) return new Set();
  const viewer = run.players.find((p) => p.id === viewerPlayerId);
  if (!viewer) return new Set();
  if (run.mode === 'dual') return new Set([viewer.id]);
  return new Set(run.players.filter((p) => p.teamId === viewer.teamId).map((p) => p.id));
}

/**
 * Returns the effective status of a route for a specific team/player scope without leaking rival statuses.
 */
export function getEncounterStatusForTeam(
  run: SoulLinkRun,
  enc: LinkedRouteEncounter,
  teamId: string
): EncounterStatus {
  if (isCompetitivePrivateMode(run.mode)) {
    return enc.teamStatuses?.[teamId] || 'pending';
  }
  if (enc.teamStatuses && enc.teamStatuses[teamId]) {
    return enc.teamStatuses[teamId];
  }
  return enc.status;
}

/**
 * Returns the death note visible to a specific team/player scope without leaking rival deaths.
 */
export function getDeathNoteForTeam(
  run: SoulLinkRun,
  enc: LinkedRouteEncounter,
  teamId: string
): string | undefined {
  if (isCompetitivePrivateMode(run.mode)) {
    return enc.deathNotesByTeam?.[teamId] || undefined;
  }
  return enc.deathNotesByTeam?.[teamId] || enc.deathNote || undefined;
}

/**
 * Produces a privacy-redacted copy of `run` for `viewerPlayerId` so rival teams' Pokémon,
 * dead mons, death notes, statuses, and private Shiny wildcards are NEVER leaked over the wire.
 */
export function redactRunForViewer(
  run: SoulLinkRun,
  viewerPlayerId?: string | null,
  revealAll = false
): SoulLinkRun {
  if (revealAll || !isCompetitivePrivateMode(run.mode)) return run;
  const visibleIds = getVisiblePlayerIds(run, viewerPlayerId, false);
  const viewer = viewerPlayerId ? run.players.find((p) => p.id === viewerPlayerId) : null;
  const viewerTeamId = viewer?.teamId || null;

  const players = run.players.map((p) =>
    visibleIds.has(p.id)
      ? p
      : {
          ...p,
          playerSeed: run.distinctSeeds ? '🔒 Privado' : p.playerSeed,
        }
  );

  const encounters: LinkedRouteEncounter[] = [];
  for (const enc of run.encounters) {
    // Hide private rival-owned cards (e.g. rival Shiny wildcards / Auto-Sync overflow routes)
    if (enc.ownerTeamId && enc.ownerTeamId !== viewerTeamId) {
      continue;
    }
    const ownStatus: EncounterStatus = viewerTeamId
      ? getEncounterStatusForTeam(run, enc, viewerTeamId)
      : 'pending';
    const ownNote = viewerTeamId ? getDeathNoteForTeam(run, enc, viewerTeamId) : undefined;
    encounters.push({
      ...enc,
      status: ownStatus,
      teamStatuses: viewerTeamId && enc.teamStatuses?.[viewerTeamId]
        ? { [viewerTeamId]: enc.teamStatuses[viewerTeamId] }
        : {},
      deathNotesByTeam: viewerTeamId && ownNote ? { [viewerTeamId]: ownNote } : {},
      deathNote: undefined,
      slots: enc.slots.map((sl) =>
        visibleIds.has(sl.playerId)
          ? sl
          : { playerId: sl.playerId, species: '', nickname: '', level: 5 }
      ),
    });
  }

  return {
    ...run,
    players,
    encounters,
  };
}

/**
 * Safely merges a scoped client state update into the server's authoritative `existingRun`
 * so a player in Dualocke / SoulDual 2v2 NEVER overwrites or erases rival teams' hidden data!
 */
export function mergeScopedRunUpdate(
  existingRun: SoulLinkRun,
  incomingRun: SoulLinkRun,
  actorPlayerId?: string | null
): SoulLinkRun {
  if (!isCompetitivePrivateMode(existingRun.mode) || !actorPlayerId) {
    return incomingRun;
  }
  const actor = existingRun.players.find((p) => p.id === actorPlayerId);
  if (!actor) return existingRun;

  const actorVisibleIds = getVisiblePlayerIds(existingRun, actor.id, false);
  const actorTeamId = actor.teamId;

  const incomingById = new Map<string, LinkedRouteEncounter>();
  for (const inc of incomingRun.encounters) {
    incomingById.set(inc.id, inc);
  }

  const mergedEncounters: LinkedRouteEncounter[] = [];
  const seenIds = new Set<string>();

  for (const ex of existingRun.encounters) {
    seenIds.add(ex.id);
    // Rival-owned private encounter: keep completely untouched!
    if (ex.ownerTeamId && ex.ownerTeamId !== actorTeamId) {
      mergedEncounters.push(ex);
      continue;
    }
    const inc = incomingById.get(ex.id);
    if (!inc) {
      // Keep encounter unless it was owned privately by actor and actor deleted it
      if (ex.ownerTeamId === actorTeamId) continue;
      mergedEncounters.push(ex);
      continue;
    }
    const nextTeamStatuses: Record<string, EncounterStatus> = { ...(ex.teamStatuses || {}) };
    const incStatus = inc.teamStatuses?.[actorTeamId] || inc.status;
    if (incStatus) nextTeamStatuses[actorTeamId] = incStatus;

    const nextDeathNotes: Record<string, string> = { ...(ex.deathNotesByTeam || {}) };
    const incNote = inc.deathNotesByTeam?.[actorTeamId] || inc.deathNote;
    if (incNote) nextDeathNotes[actorTeamId] = incNote;
    else delete nextDeathNotes[actorTeamId];

    const incSlotsByPid = new Map(inc.slots.map((s) => [s.playerId, s]));
    const mergedSlots = ex.slots.map((sl) =>
      actorVisibleIds.has(sl.playerId) ? incSlotsByPid.get(sl.playerId) || sl : sl
    );

    mergedEncounters.push({
      ...ex,
      route: inc.route || ex.route,
      kind: inc.kind ?? ex.kind,
      teamStatuses: nextTeamStatuses,
      deathNotesByTeam: nextDeathNotes,
      slots: mergedSlots,
    });
  }

  // Append any new routes/events/shiny wildcards added by actor
  for (const inc of incomingRun.encounters) {
    if (seenIds.has(inc.id)) continue;
    const isPrivateCard = Boolean(inc.ownerTeamId) || isShinyEncounter(inc.route, inc.kind);
    const incStatus = inc.teamStatuses?.[actorTeamId] || inc.status || 'pending';
    mergedEncounters.push({
      ...inc,
      status: 'pending',
      ownerTeamId: isPrivateCard ? actorTeamId : undefined,
      teamStatuses: incStatus !== 'pending' ? { [actorTeamId]: incStatus } : {},
      deathNotesByTeam:
        inc.deathNotesByTeam?.[actorTeamId] || inc.deathNote
          ? { [actorTeamId]: (inc.deathNotesByTeam?.[actorTeamId] || inc.deathNote)! }
          : {},
      deathNote: undefined,
      slots: existingRun.players.map((p) => {
        if (actorVisibleIds.has(p.id)) {
          const found = inc.slots.find((s) => s.playerId === p.id);
          if (found) return found;
        }
        return { playerId: p.id, species: '', nickname: '', level: 5 };
      }),
    });
  }

  // Preserve real player seeds from existingRun while keeping any shared duels/badges/name updates
  const mergedPlayers = existingRun.players.map((p) => {
    const incP = incomingRun.players.find((ip) => ip.id === p.id);
    if (!incP) return p;
    return {
      ...p,
      name: incP.name || p.name,
      teamName: incP.teamName || p.teamName,
      playerSeed: p.playerSeed, // never let redacted '🔒 Privado' overwrite real seed!
    };
  });

  return {
    ...existingRun,
    name: incomingRun.name || existingRun.name,
    badgesEarned: incomingRun.badgesEarned ?? existingRun.badgesEarned,
    duels: Array.isArray(incomingRun.duels) ? incomingRun.duels : existingRun.duels,
    players: mergedPlayers,
    encounters: mergedEncounters,
  };
}

/**
 * Returns the effective status of a specific player's slot on a route
 * (supports independent Team A / Team B statuses in 2v2 SoulDual and per-player statuses in FFA Dual!).
 */
export function getSlotStatus(run: SoulLinkRun, enc: LinkedRouteEncounter, playerId: string): EncounterStatus {
  const player = run.players.find((p) => p.id === playerId);
  if (player) {
    return getEncounterStatusForTeam(run, enc, player.teamId);
  }
  return enc.status;
}

/**
 * Mode-aware Chain Death:
 * - `soullink`: kills the entire linked route across ALL players.
 * - `souldual_teams` (2v2): kills ONLY the fallen player's TEAM (partner dies too, rival team stays alive!).
 * - `dual` (FFA) / `solo`: kills ONLY the fallen player's own slot on that route.
 */
export function applyChainDeath(
  run: SoulLinkRun,
  encounterId: string,
  fallenPlayerId: string,
  cause = 'combate'
): SoulLinkRun {
  const fallenPlayer = run.players.find((p) => p.id === fallenPlayerId);
  if (!fallenPlayer) return run;
  const privateMode = isCompetitivePrivateMode(run.mode);

  return {
    ...run,
    encounters: run.encounters.map((enc) => {
      if (enc.id !== encounterId) return enc;
      const fallenSlot = enc.slots.find((s) => s.playerId === fallenPlayerId);
      const monLabel = fallenSlot?.nickname || fallenSlot?.species || 'Pokémon';

      const isShinyWildcard = isShinyEncounter(enc.route, enc.kind);

      // Shiny wildcards are independent (no chain death on teammates!)
      const affectedTeamPlayers = isShinyWildcard
        ? [fallenPlayer]
        : run.players.filter((p) => p.teamId === fallenPlayer.teamId);
      const linkedTeammates = affectedTeamPlayers
        .filter((p) => p.id !== fallenPlayerId)
        .map((p) => {
          const sl = enc.slots.find((s) => s.playerId === p.id);
          return sl?.nickname || sl?.species || p.name;
        })
        .filter(Boolean);

      const note = isShinyWildcard
        ? `Cayó ✨ ${monLabel} (${fallenPlayer.name} · Shiny Comodín sin vínculo) en ${cause}.`
        : linkedTeammates.length > 0
          ? `Cayó ${monLabel} (${fallenPlayer.name} · ${fallenPlayer.teamName}) en ${cause} → arrastra por vínculo a ${linkedTeammates.join(', ')}.`
          : `Cayó ${monLabel} (${fallenPlayer.name}) en ${cause}.`;

      const nextTeamStatuses: Record<string, EncounterStatus> = { ...(enc.teamStatuses || {}) };
      nextTeamStatuses[fallenPlayer.teamId] = 'dead';

      const nextDeathNotesByTeam: Record<string, string> = { ...(enc.deathNotesByTeam || {}) };
      const prevTeamNote = nextDeathNotesByTeam[fallenPlayer.teamId];
      nextDeathNotesByTeam[fallenPlayer.teamId] = prevTeamNote ? `${prevTeamNote} | ${note}` : note;

      // Check if ALL distinct teams on this route are now dead
      const distinctTeams = Array.from(new Set(run.players.map((p) => p.teamId)));
      const allTeamsDead = distinctTeams.every((tid) => nextTeamStatuses[tid] === 'dead');

      return {
        ...enc,
        status: !privateMode || allTeamsDead ? 'dead' : enc.status,
        teamStatuses: nextTeamStatuses,
        deathNotesByTeam: nextDeathNotesByTeam,
        deathNote: privateMode ? undefined : enc.deathNote ? `${enc.deathNote} | ${note}` : note,
      };
    }),
  };
}

/**
 * Migrates legacy v2.1/v2.2 runs cleanly to v2.3 SoulLinkRun (with mode & teamId).
 */
export function migrateLegacyRun(raw: unknown): SoulLinkRun | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (Array.isArray(obj.players) && Array.isArray(obj.encounters)) {
    const rawPlayers = obj.players as Partial<LockePlayer>[];
    const mode: RunMode =
      (obj.mode as RunMode) || (rawPlayers.length <= 1 ? 'solo' : 'soullink');
    const seed = String(obj.seed || '');
    const distinctSeeds = obj.distinctSeeds !== undefined ? Boolean(obj.distinctSeeds) : true;
    const players: LockePlayer[] = rawPlayers.map((p, i) => ({
      id: p.id || `p${i + 1}`,
      name: p.name || `Jugador ${i + 1}`,
      color: p.color || PLAYER_COLORS[i % PLAYER_COLORS.length],
      teamId: p.teamId || (mode === 'soullink' ? 'coop' : `p${i + 1}`),
      teamName: p.teamName || (mode === 'soullink' ? 'Cooperativo' : p.name || `Jugador ${i + 1}`),
      playerSeed: p.playerSeed || derivePlayerSeed(seed, p.name || `P${i + 1}`, i, distinctSeeds),
    }));
    return {
      ...(obj as unknown as SoulLinkRun),
      mode,
      distinctSeeds,
      players,
      badgesEarned: Number(obj.badgesEarned) || 0,
      duels: Array.isArray(obj.duels) ? (obj.duels as DuelRecord[]) : [],
    };
  }
  if (Array.isArray(obj.encounters)) {
    const isDual = Boolean(obj.dualocke);
    const mode: RunMode = isDual ? 'soullink' : 'solo';
    const seed = String(obj.seed || '');
    const players: LockePlayer[] = isDual
      ? [
          { id: 'p1', name: 'Jugador 1', color: PLAYER_COLORS[0], teamId: 'coop', teamName: 'Cooperativo', playerSeed: derivePlayerSeed(seed, 'Jugador 1', 0, true) },
          { id: 'p2', name: 'Jugador 2', color: PLAYER_COLORS[1], teamId: 'coop', teamName: 'Cooperativo', playerSeed: derivePlayerSeed(seed, 'Jugador 2', 1, true) },
        ]
      : [{ id: 'p1', name: 'Jugador 1', color: PLAYER_COLORS[0], teamId: 'p1', teamName: 'Jugador 1', playerSeed: seed }];
    const encs = (obj.encounters as Record<string, unknown>[]).map((e, i) => ({
      id: String(e.id || `m_${i}`),
      route: String(e.route || `Ruta ${i + 1}`),
      status: (e.status as EncounterStatus) || 'pending',
      teamStatuses: {},
      slots: isDual
        ? [
            { playerId: 'p1', species: String(e.species || ''), nickname: String(e.nickname || ''), level: Number(e.level) || 5 },
            { playerId: 'p2', species: String(e.partnerSpecies || ''), nickname: '', level: Number(e.level) || 5 },
          ]
        : [{ playerId: 'p1', species: String(e.species || ''), nickname: String(e.nickname || ''), level: Number(e.level) || 5 }],
    }));
    return {
      id: String(obj.id || Math.random().toString(36).slice(2, 10)),
      name: String(obj.name || 'Mi Locke'),
      mode,
      distinctSeeds: true,
      gameId: String(obj.gameId || 'platinum'),
      seed,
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

export function parseShowdownBattleLog(rawText: string): ParsedShowdownReplay {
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
        if (killer) koCounts.set(killer, (koCounts.get(killer) || 0) + 1);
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
