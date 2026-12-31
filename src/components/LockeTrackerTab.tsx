import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Copy,
  Dices,
  Download,
  Eye,
  EyeOff,
  Heart,
  Image as ImageIcon,
  Link2,
  Plus,
  Radio,
  RefreshCw,
  Shield,
  ShieldCheck,
  Skull,
  Swords,
  Target,
  Trash2,
  Trophy,
  Upload,
  Users,
} from 'lucide-react';
import { renderFallenMemorialPng, renderHallOfFamePng } from '../core/universal/hallOfFameCanvas';
import { LOCKE_GAME_PRESETS, isEventEncounter, isShinyEncounter } from '../core/universal/lockeRoutes';
import { parsePokemonSaveFile } from '../core/universal/saveParser';
import {
  ShowdownMon,
  createEmptyMon,
  parseSpoilerLogForShowdown,
} from '../core/universal/showdown';
import {
  CoopCombatAlert,
  DEFAULT_DUAL_WHEEL_OPTIONS,
  DuelRecord,
  EncounterStatus,
  LinkedRouteEncounter,
  LivePlayerTelemetry,
  RUN_MODE_META,
  RouteCatchCheckin,
  RunMode,
  SoulLinkRun,
  applyChainDeath,
  createSoulLinkRun,
  detectDupesInRun,
  getDeathNoteForTeam,
  getEncounterStatusForTeam,
  getSlotStatus,
  isCompetitivePrivateMode,
  migrateLegacyRun,
  parseShowdownBattleLog,
  shuffleSoulDualTeams,
  syncLivePartyIntoRun,
  syncPresetRoutesIntoRun,
} from '../core/universal/soullink';
import { InfoCallout } from './Controls';
import { LiveSaveSyncPanel } from './LiveSaveSyncPanel';
import { TeamCoveragePanel } from './TeamCoveragePanel';

const STORAGE_KEY = 'prs2_locke_runs_v1';

const STATUS_META: Record<EncounterStatus, { label: string; color: string; short: string }> = {
  pending: { label: 'Pendiente', color: 'border-slate-700 bg-slate-900 text-slate-400', short: 'Pendiente' },
  team: { label: 'En Equipo', color: 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200', short: 'Equipo' },
  box: { label: 'En PC', color: 'border-sky-500/50 bg-sky-500/15 text-sky-200', short: 'PC' },
  dead: { label: 'Caído 💀', color: 'border-rose-500/60 bg-rose-500/15 text-rose-200', short: 'Caído' },
  missed: { label: 'Fallado', color: 'border-amber-500/40 bg-amber-500/10 text-amber-200', short: 'Fallado' },
  dupes: { label: 'Dupes', color: 'border-violet-500/40 bg-violet-500/10 text-violet-200', short: 'Dupes' },
};

function loadRuns(): SoulLinkRun[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const migrated = parsed.map(migrateLegacyRun).filter(Boolean) as SoulLinkRun[];
        // Clean out old untouched phantom default Platinum run if it has zero Pokémon logged
        return migrated.filter((r) => {
          const isOldPhantom =
            r.name === 'Dualocke Principal' &&
            r.gameId === 'platinum' &&
            r.duels.length === 0 &&
            r.encounters.every((e) => e.status === 'pending' && e.slots.every((s) => !s.species.trim()));
          return !isOldPhantom;
        });
      }
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

type TrackerSubTab = 'routes' | 'coverage' | 'duels' | 'hof';

export function LockeTrackerTab({
  activeCaps,
  currentSeed,
  shareCode,
  lastSpoilerText,
  serverOnline,
  lanBaseUrl,
  defaultGameId,
  initialRoomCode,
  initialPlayerName,
  onApplyPlayerSeed,
  onSendTeamToShowdown,
}: {
  activeCaps: { leader: string; cap: number }[];
  currentSeed: string;
  shareCode: string;
  lastSpoilerText: string;
  serverOnline: boolean;
  lanBaseUrl: string;
  defaultGameId?: string | null;
  initialRoomCode?: string;
  initialPlayerName?: string;
  onApplyPlayerSeed: (seed: string) => void;
  onSendTeamToShowdown: (team: ShowdownMon[]) => void;
}) {
  const [subTab, setSubTab] = useState<TrackerSubTab>('routes');
  const [runs, setRuns] = useState<SoulLinkRun[]>(() => loadRuns());
  const [activeRunId, setActiveRunId] = useState<string>(() => runs[0]?.id || '');
  const [showCreator, setShowCreator] = useState<boolean>(false);

  // Filters & creation form
  const [filter, setFilter] = useState<'all' | 'routes' | 'events' | EncounterStatus>('all');
  const [search, setSearch] = useState('');
  const [customRoute, setCustomRoute] = useState('');
  const [newGameId, setNewGameId] = useState(
    defaultGameId && LOCKE_GAME_PRESETS.some((g) => g.id === defaultGameId) ? defaultGameId : 'oras'
  );
  const [newMode, setNewMode] = useState<RunMode>('dual');
  const [newPlayerCount, setNewPlayerCount] = useState<1 | 2 | 3 | 4>(2);
  const [newDistinctSeeds, setNewDistinctSeeds] = useState(true);
  const [newPlayerNames, setNewPlayerNames] = useState<string[]>(['Jugador 1', 'Jugador 2', 'Jugador 3', 'Jugador 4']);
  const [newTeamNames, setNewTeamNames] = useState<[string, string]>(['Equipo A', 'Equipo B']);
  const [selectedPlayerIdx, setSelectedPlayerIdx] = useState(0);
  const [capIdx, setCapIdx] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Co-op real-time SSE room state (with Team-Scoped Channels for SoulDual 2v2!)
  const [roomCode, setRoomCode] = useState<string>('');
  const [joinInput, setJoinInput] = useState<string>(initialRoomCode || '');
  const [joinMyNameInput, setJoinMyNameInput] = useState<string>(initialPlayerName || '');
  const [myCoopName, setMyCoopName] = useState<string>(initialPlayerName || 'Jugador 1');
  const [onlineCount, setOnlineCount] = useState<number>(0);
  const [combatAlertsByScope, setCombatAlertsByScope] = useState<Record<string, CoopCombatAlert | null>>({});
  const [catchCheckinsByScope, setCatchCheckinsByScope] = useState<Record<string, RouteCatchCheckin | null>>({});
  const [liveTelemetryByPlayer, setLiveTelemetryByPlayer] = useState<Record<string, LivePlayerTelemetry>>({});
  const [watchedSavePaths, setWatchedSavePaths] = useState<Record<string, string>>({});
  const [hofRevealAll, setHofRevealAll] = useState<boolean>(false);
  const [alertRouteInput, setAlertRouteInput] = useState<string>('');
  const [checkinSpeciesDraft, setCheckinSpeciesDraft] = useState<string>('');
  const [checkinNickDraft, setCheckinNickDraft] = useState<string>('');
  const [checkinStatusDraft, setCheckinStatusDraft] = useState<'caught' | 'missed' | 'dupes'>('caught');
  const esRef = useRef<EventSource | null>(null);
  const skipNextPushRef = useRef(false);

  // Duels form & Reward/Punishment Wheel state
  const [duelLabel, setDuelLabel] = useState('Dual Medalla 1');
  const [duelWinnerId, setDuelWinnerId] = useState('p1');
  const [duelMvp, setDuelMvp] = useState('');
  const [duelMvpKos, setDuelMvpKos] = useState(2);
  const [duelNotes, setDuelNotes] = useState('');
  const [replayPaste, setReplayPaste] = useState('');
  const [wheelOptions, setWheelOptions] = useState<string[]>([...DEFAULT_DUAL_WHEEL_OPTIONS]);
  const [wheelSpinning, setWheelSpinning] = useState(false);
  const [wheelResult, setWheelResult] = useState<string>('');

  // Hall of Fame & Fallen Memorial PNG state
  const [hofTitle, setHofTitle] = useState('');
  const [hofPngUrl, setHofPngUrl] = useState<string | null>(null);
  const [memorialPngUrl, setMemorialPngUrl] = useState<string | null>(null);
  const [hofBusy, setHofBusy] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(runs));
    } catch {
      // ignore quota errors
    }
  }, [runs]);

  const activeRun: SoulLinkRun | null = useMemo(
    () => runs.find((r) => r.id === activeRunId) || runs[0] || null,
    [runs, activeRunId]
  );

  // Keep default game synced when user loads a ROM in Step 1
  useEffect(() => {
    if (defaultGameId && LOCKE_GAME_PRESETS.some((g) => g.id === defaultGameId)) {
      setNewGameId(defaultGameId);
    }
  }, [defaultGameId]);

  // Keep subTab valid when switching between modes (e.g. solo/soullink don't show Duals tab)
  useEffect(() => {
    if (activeRun && subTab === 'duels' && !RUN_MODE_META[activeRun.mode].hasDuels) {
      setSubTab('routes');
    }
  }, [activeRun?.mode, subTab]);

  const spoilerMap = useMemo(
    () => parseSpoilerLogForShowdown(lastSpoilerText || ''),
    [lastSpoilerText]
  );

  const currentCap = activeCaps[Math.min(capIdx, Math.max(0, activeCaps.length - 1))] || null;
  const fallbackPlayer = { id: 'p1', name: 'Jugador 1', color: '#8b5cf6', teamId: 'p1', teamName: 'Jugador 1' };
  const activePlayer =
    (activeRun &&
      (activeRun.players[Math.min(selectedPlayerIdx, Math.max(0, activeRun.players.length - 1))] ||
        activeRun.players[0])) ||
    fallbackPlayer;

  // Channel Scope: isolates EVERY player in Dualocke FFA and Equipo A vs Equipo B in SoulDual 2v2!
  const isPrivateMode = Boolean(activeRun && isCompetitivePrivateMode(activeRun.mode));
  const activeScope =
    activeRun?.mode === 'souldual_teams' || activeRun?.mode === 'dual'
      ? activePlayer.teamId
      : activeRun?.mode === 'soullink'
        ? 'coop'
        : 'global';

  const visiblePlayers = useMemo(() => {
    if (!activeRun) return [];
    if (activeRun.mode === 'dual') {
      return [activePlayer];
    }
    if (activeRun.mode === 'souldual_teams') {
      return activeRun.players.filter((p) => p.teamId === activePlayer.teamId);
    }
    return activeRun.players;
  }, [activeRun, activePlayer]);

  // Active combat alert visible to this player: global Dual alert OR own team's scoped alert!
  const combatAlert: CoopCombatAlert | null =
    combatAlertsByScope['global']?.active
      ? combatAlertsByScope['global']
      : combatAlertsByScope[activeScope]?.active
        ? combatAlertsByScope[activeScope]
        : null;

  const activeCatchCheckin: RouteCatchCheckin | null =
    activeRun?.mode === 'dual'
      ? null
      : catchCheckinsByScope[activeScope]?.active
        ? catchCheckinsByScope[activeScope]
        : catchCheckinsByScope['global']?.active
          ? catchCheckinsByScope['global']
          : null;

  const alertTargetPlayers = useMemo(() => {
    if (!activeRun) return [];
    if (!combatAlert) return activeRun.players;
    if (combatAlert.targetTeamId === 'teamA' || combatAlert.targetTeamId === 'teamB') {
      return activeRun.players.filter((p) => p.teamId === combatAlert.targetTeamId);
    }
    return activeRun.players;
  }, [combatAlert, activeRun]);

  // Push state to Co-op Room whenever local activeRun changes (unless it came from SSE)
  // Sends actorPlayerId so the server strictly merges ONLY our own player/team scope in Dual/SoulDual!
  const pushCoopState = async (nextRun: SoulLinkRun) => {
    if (!roomCode || !serverOnline || skipNextPushRef.current) return;
    try {
      await fetch(`/api/coop/${roomCode}/state`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ run: nextRun, actorPlayerId: activePlayer.id }),
      });
    } catch {
      // ignore transient network errors
    }
  };

  const updateRun = (updater: (r: SoulLinkRun) => SoulLinkRun) => {
    if (!activeRun) return;
    setRuns((prev) =>
      prev.map((r) => {
        if (r.id !== activeRun.id) return r;
        const next = updater(r);
        void pushCoopState(next);
        return next;
      })
    );
  };

  // Connect to Co-op SSE stream (passes player name so server redacts rival teams in Dual/SoulDual!)
  const connectRoomStream = (code: string, playerNameOverride?: string, revealAllFlag = false) => {
    if (esRef.current) {
      esRef.current.close();
      esRef.current = null;
    }
    const clean = code.trim().toUpperCase();
    const who = (playerNameOverride ?? myCoopName ?? initialPlayerName ?? '').trim();
    const qsParams = new URLSearchParams();
    if (who) qsParams.set('player', who);
    if (revealAllFlag) qsParams.set('revealAll', '1');
    const qs = qsParams.toString() ? `?${qsParams.toString()}` : '';
    const es = new EventSource(`/api/coop/${clean}/stream${qs}`);
    es.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data) as {
          code: string;
          run: SoulLinkRun;
          combatAlert: CoopCombatAlert | null;
          combatAlertsByScope?: Record<string, CoopCombatAlert | null>;
          catchCheckinsByScope?: Record<string, RouteCatchCheckin | null>;
          liveTelemetryByPlayer?: Record<string, LivePlayerTelemetry>;
          watchedSavePaths?: Record<string, string>;
          onlineCount: number;
        };
        setOnlineCount(msg.onlineCount || 1);
        if (msg.combatAlertsByScope) {
          setCombatAlertsByScope(msg.combatAlertsByScope);
        } else if (msg.combatAlert) {
          setCombatAlertsByScope({ [msg.combatAlert.targetTeamId || 'global']: msg.combatAlert });
        } else {
          setCombatAlertsByScope({});
        }
        if (msg.catchCheckinsByScope) {
          setCatchCheckinsByScope(msg.catchCheckinsByScope);
        }
        if (msg.liveTelemetryByPlayer) {
          setLiveTelemetryByPlayer(msg.liveTelemetryByPlayer);
        }
        if (msg.watchedSavePaths) {
          setWatchedSavePaths(msg.watchedSavePaths);
        }
        if (msg.run) {
          skipNextPushRef.current = true;
          setRuns((prev) => {
            const exists = prev.some((r) => r.id === msg.run.id);
            return exists ? prev.map((r) => (r.id === msg.run.id ? msg.run : r)) : [msg.run, ...prev];
          });
          setActiveRunId(msg.run.id);
          const targetName = who || initialPlayerName || '';
          if (targetName) {
            const pIdx = msg.run.players.findIndex(
              (p) => p.name.toLowerCase() === targetName.toLowerCase()
            );
            if (pIdx >= 0) {
              setSelectedPlayerIdx(pIdx);
              setMyCoopName(msg.run.players[pIdx].name);
            }
          }
          setTimeout(() => {
            skipNextPushRef.current = false;
          }, 50);
        }
      } catch {
        // ignore parse errors
      }
    };
    es.onerror = () => {
      setFeedback('Conexión en vivo interrumpida; intentando reconectar...');
    };
    esRef.current = es;
    setRoomCode(clean);
  };

  useEffect(() => {
    if (initialRoomCode && serverOnline && !roomCode) {
      connectRoomStream(initialRoomCode, initialPlayerName || myCoopName);
    }
    return () => {
      if (esRef.current) esRef.current.close();
    };
  }, [initialRoomCode, serverOnline]);

  // Re-sync SSE viewer scope if initialPlayerName updates after claiming a name in Step 2 Lobby
  useEffect(() => {
    if (roomCode && serverOnline && initialPlayerName && initialPlayerName.toLowerCase() !== myCoopName.toLowerCase()) {
      setMyCoopName(initialPlayerName);
      connectRoomStream(roomCode, initialPlayerName, hofRevealAll);
    }
  }, [initialPlayerName]);

  const handleCreateCoopRoom = async () => {
    try {
      const resp = await fetch('/api/coop/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ run: activeRun, settingsCode: shareCode }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Error creando sala');
      setMyCoopName(activePlayer.name);
      connectRoomStream(data.code, activePlayer.name);
      setFeedback(`¡Sala ${data.code} creada con tus reglas! Comparte el link para que tus amigos entren.`);
    } catch (e) {
      setFeedback(e instanceof Error ? e.message : 'No se pudo crear la sala');
    }
  };

  const copyPlayerInviteLink = async (playerName: string, playerSeed?: string) => {
    const base = lanBaseUrl || window.location.origin;
    const url = roomCode
      ? `${base}/?room=${encodeURIComponent(roomCode)}&player=${encodeURIComponent(playerName)}`
      : `${base}/?seed=${encodeURIComponent(playerSeed || activeRun?.seed || currentSeed)}&code=${encodeURIComponent(shareCode)}`;
    try {
      await navigator.clipboard.writeText(url);
      setFeedback(`📋 Link para ${playerName} copiado (semilla: ${playerSeed || activeRun?.seed || currentSeed}, mismas reglas).`);
      setTimeout(() => setFeedback(null), 3000);
    } catch {
      setFeedback(`Link para ${playerName}: ${url}`);
    }
  };

  const handleJoinCoopRoom = async () => {
    const cleanCode = joinInput.trim().toUpperCase();
    if (!cleanCode) return;
    const chosenName = joinMyNameInput.trim();
    if (chosenName && serverOnline) {
      try {
        const resp = await fetch(`/api/coop/${encodeURIComponent(cleanCode)}/join-player`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: chosenName }),
        });
        if (resp.ok) {
          setMyCoopName(chosenName);
        }
      } catch {
        // continue connecting SSE
      }
    } else if (activePlayer) {
      setMyCoopName(activePlayer.name);
    }
    connectRoomStream(cleanCode, chosenName || activePlayer?.name || '');
    setFeedback(`Conectado a la sala ${cleanCode}${chosenName ? ` como ${chosenName}` : ''}.`);
  };

  const triggerCombatAlert = async (kind: 'route_trainer' | 'gym_boss' | 'duel') => {
    const label =
      alertRouteInput.trim() ||
      (kind === 'gym_boss'
        ? currentCap?.leader || 'Líder de Gimnasio'
        : kind === 'duel'
          ? duelLabel
          : 'Entrenador en Ruta');
    const targetTeamId = kind === 'duel' ? 'global' : activeScope;
    const localAlert: CoopCombatAlert = {
      id: Math.random().toString(36).slice(2, 8),
      triggeredBy: myCoopName || activePlayer.name,
      routeOrBoss: label,
      kind,
      targetTeamId,
      createdAt: Date.now(),
      readyPlayers: [myCoopName || activePlayer.name],
      active: true,
    };
    if (roomCode && serverOnline) {
      await fetch(`/api/coop/${roomCode}/combat-alert`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          triggeredBy: localAlert.triggeredBy,
          routeOrBoss: label,
          kind,
          targetTeamId,
        }),
      });
    } else {
      setCombatAlertsByScope((prev) => ({ ...prev, [targetTeamId]: localAlert }));
    }
    setAlertRouteInput('');
  };

  const markReadyForCombat = async (playerName: string) => {
    const targetTeamId = combatAlert?.targetTeamId || activeScope;
    if (roomCode && serverOnline) {
      await fetch(`/api/coop/${roomCode}/ready`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerName, targetTeamId }),
      });
    } else if (combatAlert) {
      setCombatAlertsByScope((prev) => ({
        ...prev,
        [targetTeamId]: {
          ...combatAlert,
          readyPlayers: combatAlert.readyPlayers.includes(playerName)
            ? combatAlert.readyPlayers
            : [...combatAlert.readyPlayers, playerName],
        },
      }));
    }
  };

  const clearCombatAlert = async () => {
    const targetTeamId = combatAlert?.targetTeamId || activeScope;
    if (roomCode && serverOnline) {
      await fetch(`/api/coop/${roomCode}/combat-alert`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clear: true, targetTeamId }),
      });
    } else {
      setCombatAlertsByScope((prev) => ({ ...prev, [targetTeamId]: null }));
    }
  };

  // Route First-Catch Check-in (Simultaneous Reveal + Dupes Clause Check)
  const startRouteCatchCheckin = async (enc: LinkedRouteEncounter) => {
    const scope = activeScope;
    if (roomCode && serverOnline) {
      await fetch(`/api/coop/${roomCode}/catch-checkin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          op: 'start',
          targetTeamId: scope,
          encounterId: enc.id,
          routeName: enc.route,
          startedBy: activePlayer.name,
        }),
      });
    } else {
      const entries: RouteCatchCheckin['entries'] = {};
      for (const p of visiblePlayers) {
        entries[p.id] = {
          playerId: p.id,
          playerName: p.name,
          species: '',
          nickname: '',
          status: 'pending',
        };
      }
      setCatchCheckinsByScope((prev) => ({
        ...prev,
        [scope]: {
          id: Math.random().toString(36).slice(2, 8),
          encounterId: enc.id,
          routeName: enc.route,
          targetTeamId: scope,
          startedBy: activePlayer.name,
          entries,
          createdAt: Date.now(),
          active: true,
        },
      }));
    }
    setCheckinSpeciesDraft('');
    setCheckinNickDraft('');
    setCheckinStatusDraft('caught');
  };

  const submitMyCatchCheckin = async () => {
    if (!activeCatchCheckin) return;
    const scope = activeCatchCheckin.targetTeamId;
    if (roomCode && serverOnline) {
      await fetch(`/api/coop/${roomCode}/catch-checkin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          op: 'submit',
          targetTeamId: scope,
          playerId: activePlayer.id,
          playerName: activePlayer.name,
          species: checkinSpeciesDraft.trim(),
          nickname: checkinNickDraft.trim(),
          status: checkinStatusDraft,
        }),
      });
    } else {
      setCatchCheckinsByScope((prev) => {
        const cur = prev[scope];
        if (!cur) return prev;
        return {
          ...prev,
          [scope]: {
            ...cur,
            entries: {
              ...cur.entries,
              [activePlayer.id]: {
                playerId: activePlayer.id,
                playerName: activePlayer.name,
                species: checkinSpeciesDraft.trim(),
                nickname: checkinNickDraft.trim(),
                status: checkinStatusDraft,
              },
            },
          },
        };
      });
    }
  };

  const commitCatchCheckin = async (finalStatus: 'team' | 'box' | 'missed' | 'dupes') => {
    if (!activeCatchCheckin) return;
    const scope = activeCatchCheckin.targetTeamId;
    if (roomCode && serverOnline) {
      await fetch(`/api/coop/${roomCode}/catch-checkin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ op: 'commit', targetTeamId: scope, finalStatus }),
      });
    } else {
      updateRun((r) => ({
        ...r,
        encounters: r.encounters.map((enc) => {
          if (enc.id !== activeCatchCheckin.encounterId) return enc;
          const nextSlots = enc.slots.map((sl) => {
            const ent = activeCatchCheckin.entries[sl.playerId];
            if (!ent) return sl;
            return {
              ...sl,
              species: ent.species || sl.species,
              nickname: ent.nickname || sl.nickname,
            };
          });
          const nextTeamStatuses = { ...(enc.teamStatuses || {}) };
          if (scope === 'teamA' || scope === 'teamB') nextTeamStatuses[scope] = finalStatus;
          else for (const p of r.players) nextTeamStatuses[p.teamId] = finalStatus;
          return {
            ...enc,
            status: scope === 'teamA' || scope === 'teamB' ? enc.status : finalStatus,
            teamStatuses: nextTeamStatuses,
            slots: nextSlots,
          };
        }),
      }));
      setCatchCheckinsByScope((prev) => ({ ...prev, [scope]: null }));
    }
    setFeedback(`🎯 Vínculo de ${activeCatchCheckin.routeName} guardado en ${STATUS_META[finalStatus].label}.`);
    setTimeout(() => setFeedback(null), 3000);
  };

  const clearCatchCheckin = async () => {
    if (!activeCatchCheckin) return;
    const scope = activeCatchCheckin.targetTeamId;
    if (roomCode && serverOnline) {
      await fetch(`/api/coop/${roomCode}/catch-checkin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ op: 'clear', targetTeamId: scope }),
      });
    } else {
      setCatchCheckinsByScope((prev) => ({ ...prev, [scope]: null }));
    }
  };

  const updateEncounter = (encId: string, patch: Partial<LinkedRouteEncounter>) => {
    updateRun((r) => ({
      ...r,
      encounters: r.encounters.map((e) => {
        if (e.id !== encId) return e;
        if (isCompetitivePrivateMode(r.mode)) {
          const nextTeamStatuses = { ...(e.teamStatuses || {}) };
          if (patch.status) nextTeamStatuses[activePlayer.teamId] = patch.status;
          const nextDeathNotesByTeam = { ...(e.deathNotesByTeam || {}) };
          if (patch.deathNote !== undefined) {
            if (patch.deathNote) nextDeathNotesByTeam[activePlayer.teamId] = patch.deathNote;
            else delete nextDeathNotesByTeam[activePlayer.teamId];
          }
          return {
            ...e,
            ...patch,
            status: e.status, // keep shared status untouched; per-team status is authoritative in private modes!
            deathNote: undefined,
            teamStatuses: nextTeamStatuses,
            deathNotesByTeam: nextDeathNotesByTeam,
          };
        }
        return { ...e, ...patch };
      }),
    }));
  };

  const updateSlot = (
    encId: string,
    playerId: string,
    patch: Partial<{ species: string; nickname: string; level: number; shiny: boolean }>
  ) => {
    updateRun((r) => ({
      ...r,
      encounters: r.encounters.map((e) => {
        if (e.id !== encId) return e;
        return {
          ...e,
          slots: e.slots.map((s) => (s.playerId === playerId ? { ...s, ...patch } : s)),
        };
      }),
    }));
  };

  const handleSpinWheel = () => {
    if (wheelOptions.length === 0 || wheelSpinning) return;
    setWheelSpinning(true);
    let ticks = 0;
    const timer = setInterval(() => {
      const pick = wheelOptions[Math.floor(Math.random() * wheelOptions.length)];
      setWheelResult(pick);
      ticks++;
      if (ticks >= 14) {
        clearInterval(timer);
        setWheelSpinning(false);
        setDuelNotes((prev) => (prev ? `${prev} · Ruleta: ${pick}` : `Ruleta: ${pick}`));
      }
    }, 85);
  };

  const handleApplyFaintChainDeathFromLive = (playerId: string, species: string) => {
    if (!activeRun) return;
    const matchedEnc = activeRun.encounters.find((e) =>
      e.slots.some(
        (s) => s.playerId === playerId && s.species.trim().toLowerCase() === species.trim().toLowerCase()
      )
    );
    if (!matchedEnc) {
      setFeedback(`No se encontró una ruta asignada para ${species}. Búscalo en la lista y pulsa 💀.`);
      setTimeout(() => setFeedback(null), 3500);
      return;
    }
    handleChainDeathClick(matchedEnc.id, playerId);
  };

  const handleChainDeathClick = (encId: string, playerId: string) => {
    if (!activeRun) return;
    const cause = combatAlert?.active ? combatAlert.routeOrBoss : 'combate';
    updateRun((r) => applyChainDeath(r, encId, playerId, cause));
    const hasChain = RUN_MODE_META[activeRun.mode].hasChainDeath;
    setFeedback(
      hasChain && activeRun.players.length > 1
        ? '💀 Muerte en cadena aplicada: toda la pareja/trío vinculado de esa ruta pasó a Caído.'
        : '💀 Pokémon marcado como Caído.'
    );
    setTimeout(() => setFeedback(null), 3500);
  };

  const stats = useMemo(() => {
    if (!activeRun) return { team: [], box: [], dead: [], pending: [], overCap: [] };
    const visibleIdSet = new Set(visiblePlayers.map((p) => p.id));
    const list = activeRun.encounters.filter(
      (e) => !e.ownerTeamId || e.ownerTeamId === activePlayer.teamId
    );
    const getSt = (e: LinkedRouteEncounter) =>
      getEncounterStatusForTeam(activeRun, e, activePlayer.teamId);
    const team = list.filter((e) => getSt(e) === 'team');
    const box = list.filter((e) => getSt(e) === 'box');
    const dead = list.filter((e) => getSt(e) === 'dead');
    const pending = list.filter((e) => getSt(e) === 'pending');
    const overCap: { player: string; mon: string; level: number }[] = [];
    if (currentCap) {
      for (const enc of team) {
        for (const sl of enc.slots) {
          if (!visibleIdSet.has(sl.playerId)) continue;
          if (sl.species.trim() && sl.level > currentCap.cap) {
            const pl = activeRun.players.find((p) => p.id === sl.playerId);
            overCap.push({
              player: pl?.name || sl.playerId,
              mon: sl.nickname || sl.species,
              level: sl.level,
            });
          }
        }
      }
    }
    return { team, box, dead, pending, overCap };
  }, [activeRun, currentCap, activePlayer.teamId, visiblePlayers]);

  const missingPresetCount = useMemo(() => {
    if (!activeRun) return 0;
    const preset = LOCKE_GAME_PRESETS.find((g) => g.id === activeRun.gameId);
    if (!preset) return 0;
    const have = new Set(
      activeRun.encounters.map((e) => {
        if (/^Inicial \(Ruta 101\)$/i.test(e.route) && (activeRun.gameId === 'oras' || activeRun.gameId === 'emerald')) {
          return 'inicial (villa raíz)';
        }
        if (/^Isla del Sur \(Lati@s\)$/i.test(e.route) && activeRun.gameId === 'oras') {
          return 'evento · isla del sur (lati@s)';
        }
        return e.route.trim().toLowerCase();
      })
    );
    return preset.routes.filter((r) => !have.has(r.trim().toLowerCase())).length;
  }, [activeRun]);

  const visibleEncounters = useMemo(() => {
    if (!activeRun) return [];
    const visibleIdSet = new Set(visiblePlayers.map((p) => p.id));
    const q = search.trim().toLowerCase();
    return activeRun.encounters.filter((e) => {
      if (e.ownerTeamId && e.ownerTeamId !== activePlayer.teamId) return false;
      const effStatus = getEncounterStatusForTeam(activeRun, e, activePlayer.teamId);
      if (filter === 'routes' && (isEventEncounter(e.route, e.kind) || isShinyEncounter(e.route, e.kind))) return false;
      if (filter === 'events' && !isEventEncounter(e.route, e.kind) && !isShinyEncounter(e.route, e.kind)) return false;
      if (filter !== 'all' && filter !== 'routes' && filter !== 'events' && effStatus !== filter) return false;
      if (!q) return true;
      if (e.route.toLowerCase().includes(q)) return true;
      return e.slots.some(
        (s) =>
          visibleIdSet.has(s.playerId) &&
          (s.species.toLowerCase().includes(q) || s.nickname.toLowerCase().includes(q))
      );
    });
  }, [activeRun, filter, search, activePlayer.teamId, visiblePlayers]);

  const handleCreateRun = () => {
    const count = newMode === 'solo' ? 1 : newMode === 'souldual_teams' ? 4 : newPlayerCount;
    const names = newPlayerNames.slice(0, count);
    const next = createSoulLinkRun({
      presetId: newGameId,
      mode: newMode,
      distinctSeeds: newDistinctSeeds,
      seed: currentSeed,
      playerNames: names,
      teamNames: newTeamNames,
    });
    setRuns((prev) => [next, ...prev]);
    setActiveRunId(next.id);
    setSelectedPlayerIdx(0);
    setShowCreator(false);
    setSubTab('routes');
    setFeedback(`Nueva partida "${next.name}" (${RUN_MODE_META[next.mode].label}) creada.`);
    setTimeout(() => setFeedback(null), 2500);
  };

  const handleAddCustomRoute = (kind: 'route' | 'event' | 'shiny' = 'route') => {
    const raw = customRoute.trim();
    if (!raw && kind !== 'shiny') return;
    const name =
      kind === 'shiny'
        ? raw
          ? `✨ Shiny Comodín (${raw})`
          : `✨ Shiny Comodín (${activePlayer.name})`
        : kind === 'event' && !isEventEncounter(raw)
          ? `Evento · ${raw}`
          : raw;
    updateRun((r) => {
      const priv = isCompetitivePrivateMode(r.mode);
      const initSt: EncounterStatus = kind === 'shiny' ? 'team' : 'pending';
      return {
        ...r,
        encounters: [
          ...r.encounters,
          {
            id: `${kind}_${Date.now()}`,
            route: name,
            kind,
            status: priv ? 'pending' : initSt,
            teamStatuses: priv && initSt !== 'pending' ? { [activePlayer.teamId]: initSt } : {},
            ownerTeamId: priv && kind === 'shiny' ? activePlayer.teamId : undefined,
            slots: r.players.map((p) => ({
              playerId: p.id,
              species: '',
              nickname: '',
              level: 5,
            })),
          },
        ],
      };
    });
    setCustomRoute('');
    if (kind === 'shiny') {
      setFeedback(`✨ Añadido hueco "${name}" (Comodín: no gasta ruta ni tiene muerte en cadena).`);
      setTimeout(() => setFeedback(null), 3500);
    }
  };

  const handleSyncPresetRoutes = () => {
    let added = 0;
    updateRun((r) => {
      const res = syncPresetRoutesIntoRun(r);
      added = res.addedCount;
      return res.run;
    });
    setFeedback(
      added > 0
        ? `¡Listo! Se añadieron ${added} rutas y eventos separados (Inicial, Ruta 101, Kecleon, Lati@s, regalos...) sin perder tus capturas.`
        : 'Tus rutas y eventos ya están actualizados.'
    );
    setTimeout(() => setFeedback(null), 4000);
  };

  const handleImportSavForPlayer = async (file: File) => {
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const parsed = parsePokemonSaveFile(bytes);
      if (parsed.party.length === 0) {
        setFeedback('No se encontraron Pokémon activos en el equipo de ese .sav.');
        return;
      }
      const targetPid = activePlayer.id;
      const party = parsed.party.map((m) => ({
        species: m.species,
        nickname: m.nickname || '',
        level: m.level,
        ability: m.ability || '',
        item: m.item || '',
        nature: m.nature || 'Hardy',
        curHp: m.curHp,
        maxHp: m.maxHp,
        fainted: Boolean(m.fainted),
        shiny: m.shiny,
        moves: m.moves.filter(Boolean),
      }));
      updateRun((r) => syncLivePartyIntoRun(r, targetPid, party, parsed.gameLabel));
      setFeedback(`¡Sincronizados ${parsed.party.length} Pokémon para ${activePlayer.name} desde ${parsed.gameLabel}!`);
      setTimeout(() => setFeedback(null), 3500);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Error leyendo el archivo .sav');
    }
  };

  const handleSendPlayerTeamToShowdown = () => {
    const mons = stats.team
      .slice(0, 6)
      .map((enc) => enc.slots.find((s) => s.playerId === activePlayer.id))
      .filter((s): s is NonNullable<typeof s> => Boolean(s && s.species.trim()))
      .map((s) => {
        const m = createEmptyMon(s.species, s.level || 50);
        m.nickname = s.nickname || '';
        if (s.ability) m.ability = s.ability;
        return m;
      });
    if (mons.length === 0) {
      setFeedback(`Marca al menos 1 Pokémon de ${activePlayer.name} en "En Equipo" para enviarlo a Showdown.`);
      setTimeout(() => setFeedback(null), 2500);
      return;
    }
    onSendTeamToShowdown(mons);
  };

  const handleParseShowdownReplay = (rawText: string) => {
    const parsed = parseShowdownBattleLog(rawText);
    if (!parsed.winner && parsed.turns === 0) {
      setFeedback('No se detectaron líneas válidas de log/replay de Pokémon Showdown.');
      return;
    }
    // Match winner name to one of our players if possible
    const matchedPlayer = activeRun.players.find(
      (p) => parsed.winner.toLowerCase().includes(p.name.toLowerCase()) || p.name.toLowerCase().includes(parsed.winner.toLowerCase())
    );
    if (matchedPlayer) setDuelWinnerId(matchedPlayer.id);
    if (parsed.mvpSpecies) setDuelMvp(parsed.mvpSpecies);
    if (parsed.mvpKos > 0) setDuelMvpKos(parsed.mvpKos);
    setDuelNotes(
      `Showdown (${parsed.turns} turnos): ${parsed.player1} vs ${parsed.player2} · Ganador: ${parsed.winner || '?'} · Bajas: ${parsed.fainted.length}`
    );
    setFeedback(`¡Replay de Showdown analizado! Ganador: ${parsed.winner || 'Detectado'} · MVP: ${parsed.mvpSpecies || 'N/A'} (${parsed.mvpKos} KOs). Pulsa "Guardar Combate".`);
  };

  const handleAddDuel = () => {
    const winner = activeRun.players.find((p) => p.id === duelWinnerId) || activeRun.players[0];
    const rec: DuelRecord = {
      id: `duel_${Date.now()}`,
      label: duelLabel.trim() || `Dual #${activeRun.duels.length + 1}`,
      date: new Date().toLocaleDateString('es-CL'),
      winnerPlayerId: winner.id,
      winnerName: winner.name,
      participants: activeRun.players.map((p) => p.name),
      mvpSpecies: duelMvp.trim(),
      mvpKos: duelMvpKos,
      notes: duelNotes.trim(),
    };
    updateRun((r) => ({ ...r, duels: [rec, ...r.duels] }));
    setDuelLabel(`Dual Medalla ${activeRun.duels.length + 2}`);
    setDuelNotes('');
    setReplayPaste('');
    setFeedback(`⚔️ Combate "${rec.label}" registrado (Ganador: ${winner.name}).`);
    setTimeout(() => setFeedback(null), 3000);
  };

  const handleRenderHof = async () => {
    setHofBusy(true);
    try {
      let runToRender = activeRun;
      if (roomCode && serverOnline && isPrivateMode && hofRevealAll) {
        const resp = await fetch(`/api/coop/${encodeURIComponent(roomCode)}?revealAll=1`);
        if (resp.ok) {
          const data = await resp.json();
          if (data?.run) runToRender = data.run;
        }
      } else if (isPrivateMode && !hofRevealAll) {
        // Keep rivals hidden if user generates a mid-run personal preview!
        runToRender = {
          ...activeRun,
          players: visiblePlayers,
          encounters: activeRun.encounters
            .filter((e) => !e.ownerTeamId || e.ownerTeamId === activePlayer.teamId)
            .map((e) => ({
              ...e,
              status: getEncounterStatusForTeam(activeRun, e, activePlayer.teamId),
              slots: e.slots.filter((s) => visiblePlayers.some((vp) => vp.id === s.playerId)),
            })),
        };
      }
      const url = await renderHallOfFamePng(runToRender, hofTitle || activeRun.name);
      setHofPngUrl(url);
    } catch (e) {
      setFeedback(e instanceof Error ? e.message : 'Error generando tarjeta Salón de la Fama');
    } finally {
      setHofBusy(false);
    }
  };

  const handleRenderMemorial = async () => {
    setHofBusy(true);
    try {
      let runToRender = activeRun;
      if (roomCode && serverOnline && isPrivateMode && hofRevealAll) {
        const resp = await fetch(`/api/coop/${encodeURIComponent(roomCode)}?revealAll=1`);
        if (resp.ok) {
          const data = await resp.json();
          if (data?.run) runToRender = data.run;
        }
      } else if (isPrivateMode && !hofRevealAll) {
        runToRender = {
          ...activeRun,
          players: visiblePlayers,
          encounters: activeRun.encounters
            .filter((e) => !e.ownerTeamId || e.ownerTeamId === activePlayer.teamId)
            .map((e) => ({
              ...e,
              status: getEncounterStatusForTeam(activeRun, e, activePlayer.teamId),
              deathNote: getDeathNoteForTeam(activeRun, e, activePlayer.teamId),
              slots: e.slots.filter((s) => visiblePlayers.some((vp) => vp.id === s.playerId)),
            })),
        };
      }
      const url = await renderFallenMemorialPng(runToRender);
      setMemorialPngUrl(url);
    } catch (e) {
      setFeedback(e instanceof Error ? e.message : 'Error generando Memorial de Caídos');
    } finally {
      setHofBusy(false);
    }
  };

  const handleDownloadHof = () => {
    if (!hofPngUrl) return;
    const a = document.createElement('a');
    a.href = hofPngUrl;
    a.download = `SalonDeLaFama_${activeRun.name.replace(/[^a-zA-Z0-9_-]/g, '_')}.png`;
    a.click();
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(activeRun, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SoulLink_${activeRun.name.replace(/[^a-zA-Z0-9_-]/g, '_')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = async (file: File) => {
    try {
      const parsed = migrateLegacyRun(JSON.parse(await file.text()));
      if (!parsed) throw new Error('Archivo JSON inválido.');
      parsed.id = Math.random().toString(36).slice(2, 10);
      setRuns((prev) => [parsed, ...prev]);
      setActiveRunId(parsed.id);
      setFeedback(`Partida "${parsed.name}" importada.`);
      setTimeout(() => setFeedback(null), 2500);
    } catch (e) {
      setFeedback(e instanceof Error ? e.message : 'No se pudo importar el respaldo.');
    }
  };

  // Team of currently selected player for Weakness Analyzer
  const selectedPlayerTeam = useMemo(
    () =>
      stats.team
        .map((e) => e.slots.find((s) => s.playerId === activePlayer.id))
        .filter((s): s is NonNullable<typeof s> => Boolean(s && s.species.trim()))
        .map((s) => ({
          species: s.species,
          nickname: s.nickname,
          ability: s.ability || '',
        })),
    [stats.team, activePlayer.id]
  );

  const duelWinsByPlayer = useMemo(() => {
    const map = new Map<string, number>();
    if (!activeRun) return map;
    for (const p of activeRun.players) map.set(p.id, 0);
    for (const d of activeRun.duels) {
      map.set(d.winnerPlayerId, (map.get(d.winnerPlayerId) || 0) + 1);
    }
    return map;
  }, [activeRun]);

  // Shared Creator Form (rendered ONLY in Empty State OR when user clicks "+ Nueva partida")
  const renderRunCreator = () => (
    <div className="rounded-xl border border-violet-500/35 bg-slate-950/85 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-extrabold uppercase tracking-wider text-violet-300">
          Crear Nueva Partida (elige modalidad y juego)
        </label>
        {activeRun && (
          <button
            type="button"
            onClick={() => setShowCreator(false)}
            className="text-[11px] font-bold text-slate-400 hover:text-white"
          >
            Cerrar
          </button>
        )}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
        {(Object.keys(RUN_MODE_META) as RunMode[]).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => {
              setNewMode(m);
              if (m === 'solo') setNewPlayerCount(1);
              else if (m === 'souldual_teams') setNewPlayerCount(4);
              else if (newPlayerCount < 2) setNewPlayerCount(2);
            }}
            className={`rounded-lg border px-3 py-2 text-left transition-all ${
              newMode === m
                ? 'border-violet-400 bg-violet-500/20 text-white'
                : 'border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-700'
            }`}
          >
            <div className="text-xs font-extrabold">{RUN_MODE_META[m].label}</div>
            <div className="text-[10px] opacity-80">{RUN_MODE_META[m].badge}</div>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={newGameId}
          onChange={(e) => setNewGameId(e.target.value)}
          className="flex-1 min-w-[160px] rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-white outline-none"
        >
          {LOCKE_GAME_PRESETS.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
        {(newMode === 'dual' || newMode === 'soullink') && (
          <select
            value={newPlayerCount}
            onChange={(e) => setNewPlayerCount(Number(e.target.value) as 2 | 3 | 4)}
            className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs font-bold text-violet-200 outline-none"
          >
            <option value={2}>2 Jugadores</option>
            <option value={3}>3 Jugadores</option>
            <option value={4}>4 Jugadores</option>
          </select>
        )}
        {newMode !== 'solo' && (
          <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={newDistinctSeeds}
              onChange={(e) => setNewDistinctSeeds(e.target.checked)}
            />
            <span>Semilla propia</span>
          </label>
        )}
        <button
          type="button"
          onClick={handleCreateRun}
          className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 px-4 py-2 text-xs font-extrabold text-white"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Crear Partida</span>
        </button>
      </div>
      {newMode === 'souldual_teams' && (
        <div className="flex flex-wrap items-center gap-1.5">
          <input
            value={newTeamNames[0]}
            onChange={(e) => setNewTeamNames([e.target.value, newTeamNames[1]])}
            placeholder="Nombre Equipo A (P1+P2)"
            className="flex-1 min-w-[120px] rounded-lg border border-violet-500/40 bg-slate-900 px-2 py-1 text-[11px] font-bold text-violet-200"
          />
          <input
            value={newTeamNames[1]}
            onChange={(e) => setNewTeamNames([newTeamNames[0], e.target.value])}
            placeholder="Nombre Equipo B (P3+P4)"
            className="flex-1 min-w-[120px] rounded-lg border border-amber-500/40 bg-slate-900 px-2 py-1 text-[11px] font-bold text-amber-200"
          />
          <button
            type="button"
            onClick={() => {
              const res = shuffleSoulDualTeams(newPlayerNames, currentSeed, newDistinctSeeds, newTeamNames);
              setNewPlayerNames(res.shuffledNames);
            }}
            className="inline-flex items-center gap-1 rounded-lg bg-fuchsia-600 hover:bg-fuchsia-500 px-2.5 py-1 text-[11px] font-bold text-white"
          >
            <RefreshCw className="h-3 w-3" /> Reroll
          </button>
        </div>
      )}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
        {Array.from({ length: newMode === 'solo' ? 1 : newMode === 'souldual_teams' ? 4 : newPlayerCount }).map((_, idx) => (
          <input
            key={idx}
            value={newPlayerNames[idx]}
            onChange={(e) => {
              const copy = [...newPlayerNames];
              copy[idx] = e.target.value;
              setNewPlayerNames(copy);
            }}
            placeholder={idx === 0 ? 'Tu nombre' : `Jugador ${idx + 1} (o lo pone él)`}
            className="rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-[11px] text-white outline-none"
          />
        ))}
      </div>
    </div>
  );

  // CLEAN EMPTY STATE — never invents a phantom Platinum run!
  if (!activeRun) {
    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300 border border-emerald-500/25">
              <Heart className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Modos &amp; Seguimiento Locke</h2>
              <p className="text-xs text-slate-400">
                Aún no tienes una partida activa aquí. Crea una partida nueva para tu juego o únete a la sala de tus amigos.
              </p>
            </div>
          </div>

          {feedback && <InfoCallout tone="success">{feedback}</InfoCallout>}

          {serverOnline && (
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3.5 space-y-2">
              <div className="text-xs font-extrabold text-emerald-200">
                🔗 ¿Te pasaron un código de Sala? Únete poniendo tu propio nombre:
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  value={joinInput}
                  onChange={(e) => setJoinInput(e.target.value.toUpperCase())}
                  placeholder="Código SL-XXXX"
                  className="w-36 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-mono uppercase text-white outline-none focus:border-emerald-400"
                />
                <input
                  value={joinMyNameInput}
                  onChange={(e) => setJoinMyNameInput(e.target.value)}
                  placeholder="Tu nombre"
                  className="flex-1 min-w-[140px] rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-bold text-white outline-none focus:border-emerald-400"
                />
                <button
                  type="button"
                  disabled={!joinInput.trim()}
                  onClick={handleJoinCoopRoom}
                  className="rounded-lg bg-emerald-500 hover:bg-emerald-400 px-4 py-2 text-xs font-extrabold text-slate-950 disabled:opacity-40"
                >
                  Entrar a Sala
                </button>
              </div>
            </div>
          )}

          {renderRunCreator()}

          <div className="flex items-center justify-end">
            <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 hover:border-slate-500 px-3 py-1.5 text-xs font-bold text-slate-300">
              <Upload className="h-3.5 w-3.5" />
              <span>Importar respaldo (.json)</span>
              <input
                type="file"
                accept=".json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleImportJson(f);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
        </div>
      </div>
    );
  }

  const modeMeta = RUN_MODE_META[activeRun.mode];
  const isSoloMode = activeRun.mode === 'solo';
  const hasDuelsTab = modeMeta.hasDuels;
  const hasSoulLinkFeatures = modeMeta.hasChainDeath;

  const visibleSubTabs: { id: TrackerSubTab; label: string; icon: React.ReactNode }[] = [
    {
      id: 'routes',
      label: isSoloMode ? 'Rutas' : hasSoulLinkFeatures ? 'Rutas y Vínculos' : 'Rutas y Equipo',
      icon: <Link2 className="h-3.5 w-3.5" />,
    },
    { id: 'coverage', label: 'Debilidades', icon: <Shield className="h-3.5 w-3.5" /> },
    ...(hasDuelsTab
      ? [{ id: 'duels' as const, label: `Duals (${activeRun.duels.length})`, icon: <Swords className="h-3.5 w-3.5" /> }]
      : []),
    { id: 'hof', label: 'Salón de la Fama', icon: <Award className="h-3.5 w-3.5" /> },
  ];

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 sm:p-5 space-y-4">
        {/* Mode-Specific Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300 border border-emerald-500/25">
              <Heart className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-white">{modeMeta.label}</h2>
                <span className="rounded-full bg-violet-500/15 border border-violet-500/35 px-2.5 py-0.5 text-[10px] font-bold text-violet-200">
                  {activeRun.players.length === 1 ? '1 Jugador' : `${activeRun.players.length} Jugadores`}
                </span>
              </div>
              <p className="text-xs text-slate-400">{modeMeta.desc}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 px-3 py-2 text-xs font-bold text-emerald-200">
              <Upload className="h-3.5 w-3.5" />
              <span>.sav ({activePlayer.name})</span>
              <input
                type="file"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleImportSavForPlayer(f);
                  e.target.value = '';
                }}
              />
            </label>
            <button
              type="button"
              onClick={handleSendPlayerTeamToShowdown}
              className="inline-flex items-center gap-1.5 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 px-3 py-2 text-xs font-bold text-white"
            >
              <Swords className="h-3.5 w-3.5" />
              <span>Showdown</span>
            </button>
          </div>
        </div>

        {/* Mode-Filtered Inner Sub-tabs (Solo & SoulLink hide Duals!) */}
        <div
          className={`grid gap-1.5 rounded-xl bg-slate-950 border border-slate-800 p-1 ${
            visibleSubTabs.length === 3 ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-4'
          }`}
        >
          {visibleSubTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-bold transition-all ${
                subTab === t.id
                  ? 'bg-violet-500 text-white shadow'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        {/* LIVE COMBAT CHECK-IN BANNER (visible across all subtabs!) */}
        {combatAlert && combatAlert.active && (
          <div className="rounded-xl border-2 border-amber-400/70 bg-amber-500/15 p-3.5 space-y-2.5 animate-pulse">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-amber-100">
                <AlertTriangle className="h-5 w-5 text-amber-300 shrink-0" />
                <div>
                  <div className="text-xs font-black uppercase tracking-wider text-amber-300">
                    🚨 ¡Combate Sincronizado Activado por {combatAlert.triggeredBy}!
                  </div>
                  <div className="text-sm font-bold text-white">
                    {combatAlert.routeOrBoss} — Todos entran al mismo combate a la par
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={clearCombatAlert}
                className="rounded-lg border border-amber-400/40 bg-slate-950/70 px-2.5 py-1 text-[11px] font-bold text-amber-200 hover:bg-slate-900"
              >
                Finalizar combate
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {alertTargetPlayers.map((p) => {
                const isReady = combatAlert.readyPlayers.includes(p.name);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => markReadyForCombat(p.name)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-bold ${
                      isReady
                        ? 'border-emerald-400 bg-emerald-500/25 text-emerald-100'
                        : 'border-slate-600 bg-slate-900 text-slate-300 hover:border-amber-400'
                    }`}
                  >
                    {isReady ? `✅ ${p.name} Listo` : `⏳ Marcar ${p.name} Listo`}
                  </button>
                );
              })}
              {combatAlert.readyPlayers.length >= alertTargetPlayers.length && (
                <span className="text-xs font-extrabold text-emerald-300">
                  🔥 ¡TODOS LISTOS! Peleen en paralelo (si cae uno, pulsa 💀 en su ruta).
                </span>
              )}
            </div>
          </div>
        )}

        {/* LIVE ROUTE FIRST-CATCH CHECK-IN BANNER (Scoped to Team in 2v2!) */}
        {activeCatchCheckin && activeCatchCheckin.active && (
          <div className="rounded-xl border-2 border-cyan-400/70 bg-cyan-500/10 p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Target className="h-5 w-5 text-cyan-300 shrink-0" />
                <div>
                  <div className="text-xs font-black uppercase tracking-wider text-cyan-300">
                    🎯 Check-in "Primera Captura" — {activeCatchCheckin.routeName}
                    {activeRun.mode === 'souldual_teams' ? ` · Canal Privado ${activePlayer.teamName}` : ''}
                  </div>
                  <div className="text-[11px] text-slate-300">
                    Iniciado por {activeCatchCheckin.startedBy} · Cada compañero registra su encuentro antes de confirmar el vínculo.
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={clearCatchCheckin}
                className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] font-bold text-slate-300 hover:text-white"
              >
                Cancelar
              </button>
            </div>

            {/* My submission bar */}
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/80 p-2.5">
              <span className="text-xs font-extrabold text-white">Tú ({activePlayer.name}):</span>
              <input
                value={checkinSpeciesDraft}
                onChange={(e) => setCheckinSpeciesDraft(e.target.value)}
                placeholder="Pokémon aparecido (ej. Gible)"
                className="flex-1 min-w-[140px] rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white outline-none focus:border-cyan-400"
              />
              <input
                value={checkinNickDraft}
                onChange={(e) => setCheckinNickDraft(e.target.value)}
                placeholder="Mote (opcional)"
                className="w-28 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-slate-200 outline-none"
              />
              <select
                value={checkinStatusDraft}
                onChange={(e) => setCheckinStatusDraft(e.target.value as 'caught' | 'missed' | 'dupes')}
                className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs font-bold text-cyan-200"
              >
                <option value="caught">✅ Capturado</option>
                <option value="missed">❌ Fallado</option>
                <option value="dupes">🔄 Dupes</option>
              </select>
              <button
                type="button"
                onClick={submitMyCatchCheckin}
                className="rounded-lg bg-cyan-500 hover:bg-cyan-400 px-3 py-1.5 text-xs font-extrabold text-slate-950"
              >
                Enviar mi captura
              </button>
            </div>

            {/* Entries status & Dupes Clause live detector */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {Object.values(activeCatchCheckin.entries).map((ent) => {
                const dupeCheck = ent.species
                  ? detectDupesInRun(activeRun, ent.species, activeCatchCheckin.targetTeamId, activeCatchCheckin.encounterId)
                  : { isDupe: false, matchedRoutes: [] };
                return (
                  <div
                    key={ent.playerId}
                    className={`rounded-lg border px-3 py-2 text-xs flex items-center justify-between gap-2 ${
                      dupeCheck.isDupe
                        ? 'border-amber-400/70 bg-amber-500/15'
                        : ent.status === 'pending'
                          ? 'border-slate-800 bg-slate-950/70 text-slate-400'
                          : 'border-emerald-500/40 bg-emerald-500/10 text-white'
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="font-extrabold">{ent.playerName}: </span>
                      <span>
                        {ent.status === 'pending'
                          ? '⏳ Esperando encuentro...'
                          : `${ent.species || 'Sin especie'}${ent.nickname ? ` ("${ent.nickname}")` : ''} · ${ent.status}`}
                      </span>
                      {dupeCheck.isDupe && (
                        <div className="text-[10px] font-bold text-amber-300 mt-0.5">
                          ⚠️ ¡Cláusula Dupes! Ya registrado en: {dupeCheck.matchedRoutes.join(', ')}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => commitCatchCheckin('team')}
                className="rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3 py-1.5 text-xs font-extrabold text-slate-950"
              >
                ✅ Confirmar Vínculo → Equipo
              </button>
              <button
                type="button"
                onClick={() => commitCatchCheckin('box')}
                className="rounded-lg border border-sky-500/50 bg-sky-500/15 hover:bg-sky-500/25 px-3 py-1.5 text-xs font-bold text-sky-200"
              >
                📦 Confirmar → PC
              </button>
              <button
                type="button"
                onClick={() => commitCatchCheckin('missed')}
                className="rounded-lg border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 px-3 py-1.5 text-xs font-bold text-amber-200"
              >
                ❌ Marcar Fallado
              </button>
            </div>
          </div>
        )}

        {feedback && <InfoCallout tone="success">{feedback}</InfoCallout>}

        {/* ============================================================
            SUBTAB 1: ROUTES, LINKED PAIRS, CHAIN DEATH & CO-OP SYNC
           ============================================================ */}
        {subTab === 'routes' && (
          <div className="space-y-4">
            {/* Compact Active Run Bar + Collapsible "+ Nueva partida" button (only shown when requested!) */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[200px]">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Partida · Medallas: {activeRun.badgesEarned}
                  </span>
                  <select
                    value={activeRun.id}
                    onChange={(e) => {
                      setActiveRunId(e.target.value);
                      setSelectedPlayerIdx(0);
                    }}
                    className="flex-1 min-w-[170px] rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white outline-none"
                  >
                    {runs.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} ({RUN_MODE_META[r.mode].label})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => updateRun((r) => ({ ...r, badgesEarned: Math.min(16, r.badgesEarned + 1) }))}
                    className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-xs font-bold text-amber-200"
                    title="Sumar medalla ganada"
                  >
                    +1 🏅
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCreator((v) => !v)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold ${
                      showCreator
                        ? 'border-violet-400 bg-violet-500/25 text-white'
                        : 'border-violet-500/40 bg-violet-500/10 hover:bg-violet-500/20 text-violet-200'
                    }`}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{showCreator ? 'Cerrar' : 'Nueva partida'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-slate-300 hover:text-white"
                    title="Exportar respaldo JSON"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                  <label
                    className="cursor-pointer rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-slate-300 hover:text-white"
                    title="Importar respaldo JSON"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <input
                      type="file"
                      accept=".json"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleImportJson(f);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const rest = runs.filter((r) => r.id !== activeRun.id);
                      setRuns(rest);
                      setActiveRunId(rest[0]?.id || '');
                    }}
                    className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20"
                    title="Eliminar partida"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {showCreator && renderRunCreator()}
            </div>

            {/* LIVE .SAV AUTO-WATCHER & REAL-TIME PARTY HUD (melonDS / mGBA / Azahar) */}
            <LiveSaveSyncPanel
              activeRun={activeRun}
              activePlayer={activePlayer}
              visiblePlayers={visiblePlayers}
              currentCap={currentCap}
              roomCode={roomCode}
              serverOnline={serverOnline}
              liveTelemetryByPlayer={liveTelemetryByPlayer}
              watchedSavePaths={watchedSavePaths}
              onTelemetryParsedLocal={(telemetry) => {
                setLiveTelemetryByPlayer((prev) => ({ ...prev, [telemetry.playerId]: telemetry }));
                updateRun((r) =>
                  syncLivePartyIntoRun(r, telemetry.playerId, telemetry.party, telemetry.gameLabel)
                );
                setFeedback(
                  `📡 Auto-Sync: ${telemetry.party.length} Pokémon actualizados para ${telemetry.playerName} (${telemetry.gameLabel}).`
                );
                setTimeout(() => setFeedback(null), 3000);
              }}
              onApplyFaintChainDeath={handleApplyFaintChainDeathFromLive}
              onSendPartyToShowdown={onSendTeamToShowdown}
            />

            {/* CO-OP / MULTIPLAYER LIVE SYNC BAR (strictly adapted to Dual vs SoulLink vs 2v2!) */}
            {!isSoloMode && activeRun.players.length >= 2 && (
              <div className="rounded-xl border border-violet-500/35 bg-violet-500/5 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Radio className={`h-4 w-4 ${roomCode ? 'text-emerald-400' : 'text-violet-300'}`} />
                    <span className="text-xs font-extrabold text-white">
                      {hasSoulLinkFeatures
                        ? 'Sala en Vivo · Sincronización "A la par"'
                        : 'Sala Dualocke en Vivo'}
                    </span>
                    {roomCode && (
                      <span className="rounded-full bg-emerald-500/20 border border-emerald-500/40 px-2.5 py-0.5 text-[11px] font-mono font-bold text-emerald-200">
                        Sala {roomCode} · {onlineCount} en línea
                      </span>
                    )}
                  </div>

                  {serverOnline && !roomCode && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleCreateCoopRoom}
                        className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-2.5 py-1.5 text-[11px] font-bold text-white"
                      >
                        Crear Sala Live
                      </button>
                      <input
                        value={joinInput}
                        onChange={(e) => setJoinInput(e.target.value.toUpperCase())}
                        placeholder="SL-XXXX"
                        className="w-24 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] font-mono uppercase text-white outline-none"
                      />
                      <input
                        value={joinMyNameInput}
                        onChange={(e) => setJoinMyNameInput(e.target.value)}
                        placeholder="Tu nombre"
                        className="w-28 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-[11px] text-white outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleJoinCoopRoom}
                        className="rounded-lg border border-slate-600 bg-slate-900 hover:border-violet-400 px-2.5 py-1.5 text-[11px] font-bold text-slate-200"
                      >
                        Unirse
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    value={alertRouteInput}
                    onChange={(e) => setAlertRouteInput(e.target.value)}
                    placeholder={
                      hasSoulLinkFeatures
                        ? 'Ej: Ruta 104 (Entrenador) o Líder Petra...'
                        : 'Ej: Dual Medalla 1 (Showdown)...'
                    }
                    className="flex-1 min-w-[200px] rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white outline-none"
                  />
                  {hasSoulLinkFeatures && (
                    <>
                      <button
                        type="button"
                        onClick={() => triggerCombatAlert('route_trainer')}
                        className="rounded-lg bg-amber-600 hover:bg-amber-500 px-3 py-1.5 text-xs font-bold text-white"
                      >
                        🚨 ¡Me comí un Trainer! ({activeRun.mode === 'souldual_teams' ? activePlayer.teamName : 'Esperar'})
                      </button>
                      <button
                        type="button"
                        onClick={() => triggerCombatAlert('gym_boss')}
                        className="rounded-lg bg-rose-600 hover:bg-rose-500 px-3 py-1.5 text-xs font-bold text-white"
                      >
                        🏆 ¡Combate de Jefe!
                      </button>
                    </>
                  )}
                  {hasDuelsTab && (
                    <button
                      type="button"
                      onClick={() => triggerCombatAlert('duel')}
                      className="rounded-lg bg-fuchsia-600 hover:bg-fuchsia-500 px-3 py-1.5 text-xs font-bold text-white"
                    >
                      ⚔️ ¡Alerta de Dual Global!
                    </button>
                  )}
                </div>

                {/* Per-player seeds & direct join links (rival seeds masked in Dualocke / SoulDual!) */}
                <div className="pt-2 border-t border-violet-500/20 flex flex-wrap gap-1.5">
                  {activeRun.players.map((pl) => {
                    const isVisiblePl = visiblePlayers.some((vp) => vp.id === pl.id);
                    const seedHidden = isPrivateMode && !isVisiblePl;
                    return (
                      <div
                        key={pl.id}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950/80 px-2 py-1 text-[11px]"
                      >
                        <span style={{ color: pl.color }} className="font-bold">
                          {pl.name}
                          {activeRun.mode === 'souldual_teams' ? ` (${pl.teamName})` : ''}:
                        </span>
                        <span className="font-mono text-slate-300">
                          {seedHidden ? '🔒 Privado' : pl.playerSeed || activeRun.seed}
                        </span>
                        {!seedHidden && (
                          <button
                            type="button"
                            onClick={() => onApplyPlayerSeed(pl.playerSeed || activeRun.seed)}
                            className="rounded bg-violet-500/20 hover:bg-violet-500/35 px-1.5 py-0.5 text-[10px] font-bold text-violet-200"
                            title="Aplicar esta semilla en el Randomizer"
                          >
                            Usar
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => copyPlayerInviteLink(pl.name, seedHidden ? undefined : pl.playerSeed)}
                          className="inline-flex items-center gap-0.5 rounded bg-emerald-500/20 hover:bg-emerald-500/35 px-1.5 py-0.5 text-[10px] font-bold text-emerald-200"
                          title="Copiar link directo a la sala para este jugador"
                        >
                          <Copy className="h-2.5 w-2.5" /> Link
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* KPI Summary + Active Level Cap */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
                <div className="text-[11px] text-emerald-300 font-bold uppercase">
                  {hasSoulLinkFeatures ? 'Vínculos Equipo' : 'En Equipo'}
                </div>
                <div className="text-xl font-black text-white">{stats.team.length} / 6</div>
              </div>
              <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-3">
                <div className="text-[11px] text-sky-300 font-bold uppercase">En PC</div>
                <div className="text-xl font-black text-white">{stats.box.length}</div>
              </div>
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3">
                <div className="text-[11px] text-rose-300 font-bold uppercase flex items-center gap-1">
                  <Skull className="h-3.5 w-3.5" /> Caídos
                </div>
                <div className="text-xl font-black text-white">{stats.dead.length}</div>
              </div>
              <div className="rounded-xl border border-slate-700 bg-slate-950/70 p-3">
                <div className="text-[11px] text-slate-400 font-bold uppercase">Rutas Libres</div>
                <div className="text-xl font-black text-white">{stats.pending.length}</div>
              </div>
              <div className="col-span-2 sm:col-span-1 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3">
                <div className="text-[11px] text-amber-300 font-bold uppercase">Cap Actual</div>
                {activeCaps.length > 0 ? (
                  <select
                    value={capIdx}
                    onChange={(e) => setCapIdx(Number(e.target.value))}
                    className="mt-1 w-full rounded bg-slate-950 border border-amber-500/40 px-1.5 py-1 text-xs font-bold text-amber-200 outline-none"
                  >
                    {activeCaps.map((c, i) => (
                      <option key={i} value={i}>
                        {c.leader}: Nv. {c.cap}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="text-xs text-slate-400 mt-1">Sin caps</div>
                )}
              </div>
            </div>

            {/* Active Player Selector + Automatic Dualocke / SoulDual 2v2 Anti-Spoiler Privacy Bar */}
            {activeRun.players.length > 1 && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-slate-400 font-bold flex items-center gap-1">
                    <Users className="h-3.5 w-3.5" />{' '}
                    {isPrivateMode && roomCode ? 'Tu vista privada:' : 'Jugador activo:'}
                  </span>
                  {(isPrivateMode && roomCode ? visiblePlayers : activeRun.players).map((p) => {
                    const idx = activeRun.players.findIndex((ap) => ap.id === p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          if (idx >= 0) {
                            setSelectedPlayerIdx(idx);
                            setMyCoopName(p.name);
                          }
                        }}
                        style={{
                          borderColor: selectedPlayerIdx === idx ? p.color : undefined,
                        }}
                        className={`rounded-lg border px-2.5 py-1 font-bold ${
                          selectedPlayerIdx === idx
                            ? 'bg-slate-800 text-white'
                            : 'border-slate-800 bg-slate-950 text-slate-400'
                        }`}
                      >
                        ● {p.name}
                        {activeRun.mode === 'souldual_teams' ? ` (${p.teamName})` : ''}
                      </button>
                    );
                  })}
                </div>

                {isPrivateMode && (
                  <div className="inline-flex items-center gap-1.5 rounded-lg border border-fuchsia-400/50 bg-fuchsia-500/15 px-2.5 py-1 text-[11px] font-bold text-fuchsia-200">
                    <EyeOff className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {activeRun.mode === 'dual'
                        ? '🔒 Sorpresa Dualocke: solo ves tu equipo, capturas y caídos'
                        : `🔒 Canal Privado ${activePlayer.teamName}: equipo rival oculto hasta el Dual`}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Level Cap Anti-Cheat Banner */}
            {currentCap && stats.team.length > 0 && (
              stats.overCap.length > 0 ? (
                <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/50 bg-rose-500/15 p-3 text-xs text-rose-100">
                  <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                  <div>
                    <strong>¡Alerta de Level Cap ({currentCap.leader} — máx. Nv. {currentCap.cap})!</strong>{' '}
                    Sobre el límite:{' '}
                    <span className="font-bold">
                      {stats.overCap.map((o) => `${o.mon} [${o.player}] Nv.${o.level}`).join(', ')}
                    </span>
                    .
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
                  <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
                  <span>
                    Todos los equipos vinculados son legales para <strong>{currentCap.leader}</strong> (≤ Nv. {currentCap.cap}).
                  </span>
                </div>
              )
            )}

            {/* Filter & Search Bar */}
            <div className="flex flex-wrap items-center gap-2">
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar ruta, Pokémon o mote..."
                className="flex-1 min-w-[180px] rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
              />
              <div className="flex flex-wrap gap-1">
                {(['all', 'routes', 'events', 'pending', 'team', 'box', 'dead', 'missed'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setFilter(st)}
                    className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold border ${
                      filter === st
                        ? st === 'events'
                          ? 'border-amber-400 bg-amber-500/25 text-amber-100'
                          : 'border-violet-400 bg-violet-500/25 text-white'
                        : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {st === 'all'
                      ? 'Todas'
                      : st === 'routes'
                        ? '🌿 Rutas'
                        : st === 'events'
                          ? '🎁 Eventos'
                          : STATUS_META[st].short}
                  </button>
                ))}
                {missingPresetCount > 0 && (
                  <button
                    type="button"
                    onClick={handleSyncPresetRoutes}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-500/50 bg-amber-500/15 hover:bg-amber-500/25 px-2.5 py-1.5 text-[11px] font-bold text-amber-200"
                    title="Añade rutas faltantes (como Ruta 101 separada del Inicial) y eventos/regalos estáticos sin borrar tus capturas"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>+ {missingPresetCount} Rutas/Eventos</span>
                  </button>
                )}
              </div>
            </div>

            {/* Linked Route Encounter Cards */}
            <div className="space-y-2.5 max-h-[540px] overflow-auto pr-1">
              {visibleEncounters.map((enc) => {
                const isShiny = isShinyEncounter(enc.route, enc.kind);
                const isEvent = isEventEncounter(enc.route, enc.kind);
                const effStatus = getEncounterStatusForTeam(activeRun, enc, activePlayer.teamId);
                const effDeathNote = getDeathNoteForTeam(activeRun, enc, activePlayer.teamId);
                const visibleIdSet = new Set(visiblePlayers.map((p) => p.id));
                const anyOverCap =
                  currentCap &&
                  effStatus === 'team' &&
                  enc.slots.some((s) => visibleIdSet.has(s.playerId) && s.species.trim() && s.level > currentCap.cap);
                return (
                  <div
                    key={enc.id}
                    className={`rounded-xl border p-3 space-y-2 ${
                      anyOverCap
                        ? 'border-rose-500/60 bg-rose-950/25'
                        : effStatus === 'dead'
                          ? 'border-rose-900/50 bg-slate-950/50 opacity-80'
                          : effStatus === 'missed'
                            ? 'border-amber-500/30 bg-slate-950/45 opacity-75'
                            : isShiny
                              ? 'border-yellow-400/55 bg-yellow-950/20'
                              : isEvent
                                ? 'border-amber-500/35 bg-amber-950/15'
                                : 'border-slate-800 bg-slate-950/65'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {effStatus === 'team' && <CheckCircle2 className="h-4 w-4 text-emerald-400" />}
                        {effStatus === 'dead' && <Skull className="h-4 w-4 text-rose-400" />}
                        <span className="text-xs font-extrabold text-white">{enc.route}</span>
                        {isShiny ? (
                          <span className="text-[10px] rounded-full bg-yellow-400/20 border border-yellow-400/50 px-2 py-0.5 text-yellow-200 font-bold">
                            ✨ Shiny Comodín (Sin vínculo)
                          </span>
                        ) : isEvent ? (
                          <span className="text-[10px] rounded-full bg-amber-500/15 border border-amber-500/40 px-2 py-0.5 text-amber-200 font-bold">
                            🎁 Evento / Estático
                          </span>
                        ) : (
                          <span className="text-[10px] rounded-full bg-emerald-500/10 border border-emerald-500/25 px-2 py-0.5 text-emerald-300 font-semibold">
                            🌿 Ruta
                          </span>
                        )}
                        {hasSoulLinkFeatures && visiblePlayers.length > 1 && !isShiny && (
                          <span className="text-[10px] rounded-full bg-fuchsia-500/15 border border-fuchsia-500/30 px-2 py-0.5 text-fuchsia-200 font-bold">
                            🔗 Vínculo {visiblePlayers.length}P
                          </span>
                        )}
                        {effStatus === 'missed' && (
                          <span className="text-[10px] rounded-full bg-amber-500/15 border border-amber-500/35 px-2 py-0.5 text-amber-200 font-semibold">
                            ❌ Ruta perdida (sin Pokémon)
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {effStatus === 'pending' && !isShiny && (
                          <button
                            type="button"
                            onClick={() =>
                              updateEncounter(enc.id, {
                                status: 'missed',
                                deathNote: 'Primer Pokémon debilitado o escapado — ruta cerrada sin captura.',
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/25 px-2 py-1 text-[10px] font-bold text-amber-200"
                            title="Marcar ruta como fallada (se murió o escapó el primer encuentro — cierra la ruta sin Pokémon)"
                          >
                            ❌ Falló
                          </button>
                        )}
                        {hasSoulLinkFeatures && visiblePlayers.length > 1 && effStatus === 'pending' && (
                          <button
                            type="button"
                            onClick={() => startRouteCatchCheckin(enc)}
                            className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/15 hover:bg-cyan-500/25 px-2 py-1 text-[10px] font-bold text-cyan-200"
                            title="Abrir check-in simultáneo de primera captura en esta ruta"
                          >
                            <Target className="h-3 w-3" /> Check-in
                          </button>
                        )}
                        <select
                          value={effStatus}
                          onChange={(e) =>
                            updateEncounter(enc.id, { status: e.target.value as EncounterStatus })
                          }
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold outline-none ${STATUS_META[effStatus].color}`}
                        >
                          {(Object.keys(STATUS_META) as EncounterStatus[]).map((k) => (
                            <option key={k} value={k} className="bg-slate-950 text-slate-100">
                              {STATUS_META[k].label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Per-player linked slots (scoped strictly to you in Dualocke and to your team in SoulDual 2v2!) */}
                    <div
                      className={`grid gap-2 ${
                        visiblePlayers.length === 1
                          ? 'grid-cols-1'
                          : visiblePlayers.length === 2
                            ? 'grid-cols-1 md:grid-cols-2'
                            : 'grid-cols-1 md:grid-cols-3'
                      }`}
                    >
                      {visiblePlayers.map((pl) => {
                        const slot = enc.slots.find((s) => s.playerId === pl.id) || {
                          playerId: pl.id,
                          species: '',
                          nickname: '',
                          level: 5,
                        };
                        const slotStatus = getSlotStatus(activeRun, enc, pl.id);
                        const slotOverCap = currentCap && slotStatus === 'team' && slot.level > currentCap.cap;
                        return (
                          <div
                            key={pl.id}
                            className={`flex flex-wrap items-center gap-1.5 rounded-lg border p-2 ${
                              slotStatus === 'dead'
                                ? 'border-rose-500/50 bg-rose-950/30 opacity-75'
                                : slot.shiny
                                  ? 'border-yellow-400/55 bg-yellow-950/20'
                                  : 'border-slate-800/90 bg-slate-900/70'
                            }`}
                          >
                            <span
                              style={{ color: pl.color }}
                              className="text-[10px] font-extrabold uppercase min-w-[54px] truncate"
                              title={activeRun.mode === 'souldual_teams' ? `${pl.name} (${pl.teamName})` : pl.name}
                            >
                              ● {pl.name}
                              {activeRun.mode === 'souldual_teams' ? ` [${pl.teamName}]` : ''}
                            </span>
                            <input
                              value={slot.species}
                              onChange={(e) => updateSlot(enc.id, pl.id, { species: e.target.value })}
                              placeholder="Pokémon"
                              className="flex-1 min-w-[95px] rounded border border-slate-800 bg-slate-950 px-2 py-1 text-xs text-white outline-none focus:border-violet-400"
                            />
                            <input
                              value={slot.nickname}
                              onChange={(e) => updateSlot(enc.id, pl.id, { nickname: e.target.value })}
                              placeholder="Mote"
                              className="w-24 rounded border border-slate-800 bg-slate-950 px-2 py-1 text-xs text-slate-300 outline-none focus:border-violet-400"
                            />
                            <input
                              type="number"
                              min={1}
                              max={100}
                              value={slot.level}
                              onChange={(e) =>
                                updateSlot(enc.id, pl.id, {
                                  level: Math.max(1, Math.min(100, Number(e.target.value) || 1)),
                                })
                              }
                              className={`w-14 rounded border px-1.5 py-1 text-xs font-bold text-center outline-none ${
                                slotOverCap
                                  ? 'border-rose-500 bg-rose-950/60 text-rose-200'
                                  : 'border-slate-800 bg-slate-950 text-amber-200'
                              }`}
                              title="Nivel"
                            />
                            {slotStatus !== 'dead' && slot.species.trim() && (
                              <button
                                type="button"
                                onClick={() => updateSlot(enc.id, pl.id, { shiny: !slot.shiny })}
                                className={`rounded border px-1.5 py-1 text-[11px] font-bold transition ${
                                  slot.shiny
                                    ? 'bg-yellow-400/25 border-yellow-400/60 text-yellow-200'
                                    : 'bg-slate-900 border-slate-700 text-slate-500 hover:border-yellow-400/50 hover:text-yellow-300'
                                }`}
                                title={
                                  slot.shiny
                                    ? 'Shiny ✨ activo en este vínculo (clic para quitar marca)'
                                    : 'Marcar como Shiny ✨ (útil si reemplazaste tu Pokémon de esta ruta por un Shiny 2do+ manteniendo el vínculo)'
                                }
                              >
                                ✨
                              </button>
                            )}
                            {slotStatus !== 'dead' && slot.species.trim() && (
                              <button
                                type="button"
                                onClick={() => handleChainDeathClick(enc.id, pl.id)}
                                className="rounded bg-rose-500/15 border border-rose-500/40 hover:bg-rose-500/30 px-2 py-1 text-[11px] font-bold text-rose-200"
                                title={
                                  activeRun.mode === 'souldual_teams'
                                    ? `Marcar caído → Muerte en cadena solo para ${pl.teamName}`
                                    : activeRun.mode === 'soullink'
                                      ? 'Marcar caído → Muerte en cadena para todo el grupo'
                                      : 'Marcar Pokémon caído'
                                }
                              >
                                💀
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {effDeathNote && (
                      <div className="text-[11px] text-rose-300 italic pl-1">💀 {effDeathNote}</div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Add custom route or event/gift */}
            <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-800">
              <input
                value={customRoute}
                onChange={(e) => setCustomRoute(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAddCustomRoute('route')}
                placeholder="Añadir ruta o evento extra (ej. Kecleon, Intercambio, Fósil)..."
                className="flex-1 min-w-[200px] rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
              />
              <button
                type="button"
                onClick={() => handleAddCustomRoute('route')}
                className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 px-3 py-2 text-xs font-bold text-emerald-200"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>🌿 Añadir Ruta</span>
              </button>
              <button
                type="button"
                onClick={() => handleAddCustomRoute('event')}
                className="inline-flex items-center gap-1 rounded-xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 px-3 py-2 text-xs font-bold text-amber-200"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>🎁 Añadir Evento</span>
              </button>
              <button
                type="button"
                onClick={() => handleAddCustomRoute('shiny')}
                className="inline-flex items-center gap-1 rounded-xl border border-yellow-400/50 bg-yellow-400/15 hover:bg-yellow-400/25 px-3 py-2 text-xs font-bold text-yellow-200"
                title="Añade un hueco Shiny Comodín independiente (no gasta ruta ni tiene muerte en cadena)"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>✨ Shiny Comodín</span>
              </button>
            </div>
          </div>
        )}

        {/* ============================================================
            SUBTAB 2: TEAM WEAKNESS & COVERAGE ANALYZER
           ============================================================ */}
        {subTab === 'coverage' && (
          <div className="space-y-3">
            {visiblePlayers.length > 1 && (
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-slate-400 font-bold">Analizar equipo de:</span>
                {visiblePlayers.map((p) => {
                  const idx = activeRun.players.findIndex((ap) => ap.id === p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => idx >= 0 && setSelectedPlayerIdx(idx)}
                      style={{ borderColor: selectedPlayerIdx === idx ? p.color : undefined }}
                      className={`rounded-lg border px-3 py-1.5 font-bold ${
                        selectedPlayerIdx === idx
                          ? 'bg-slate-800 text-white'
                          : 'border-slate-800 bg-slate-950 text-slate-400'
                      }`}
                    >
                      ● {p.name}
                    </button>
                  );
                })}
              </div>
            )}
            <TeamCoveragePanel
              title={`Analizador de Debilidades — Equipo de ${activePlayer.name}`}
              team={selectedPlayerTeam}
              spoilerMap={spoilerMap}
            />
          </div>
        )}

        {/* ============================================================
            SUBTAB 3: DUALS SCOREBOARD & SHOWDOWN REPLAY IMPORTER
           ============================================================ */}
        {subTab === 'duels' && (
          <div className="space-y-4">
            {/* Live Scoreboard */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {activeRun.players.map((p) => (
                <div
                  key={p.id}
                  style={{ borderColor: `${p.color}66` }}
                  className="rounded-xl border bg-slate-950/80 p-3 text-center"
                >
                  <div style={{ color: p.color }} className="text-xs font-extrabold uppercase">
                    {p.name}
                  </div>
                  <div className="text-2xl font-black text-white mt-0.5">
                    {duelWinsByPlayer.get(p.id) || 0}
                  </div>
                  <div className="text-[10px] text-slate-400">Victorias Dual</div>
                </div>
              ))}
            </div>

            {/* Import Showdown Replay (.html or pasted log) */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-white">Registrar Combate Dual / Importar Replay de Showdown</h3>
                  <p className="text-xs text-slate-400">
                    Sube un replay descargado de Pokémon Showdown (<code>.html</code>) o pega el log de batalla para detectar automáticamente ganador y MVP, o regístralo a mano.
                  </p>
                </div>
                <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-fuchsia-500/40 bg-fuchsia-500/15 hover:bg-fuchsia-500/25 px-3 py-2 text-xs font-bold text-fuchsia-200">
                  <Upload className="h-3.5 w-3.5" />
                  <span>Cargar Replay Showdown (.html/.txt)</span>
                  <input
                    type="file"
                    accept=".html,.htm,.txt,.log"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      handleParseShowdownReplay(await f.text());
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>

              <div className="flex gap-2">
                <input
                  value={replayPaste}
                  onChange={(e) => setReplayPaste(e.target.value)}
                  placeholder="O pega aquí el texto del battle log de Showdown (|player|...|win|...)..."
                  className="flex-1 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs text-white outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleParseShowdownReplay(replayPaste)}
                  className="rounded-lg border border-violet-500/40 bg-violet-500/20 px-3 py-1.5 text-xs font-bold text-violet-200"
                >
                  Analizar Log
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-800">
                <div>
                  <label className="text-[10px] text-slate-400 uppercase font-bold">Nombre del Combate</label>
                  <input
                    value={duelLabel}
                    onChange={(e) => setDuelLabel(e.target.value)}
                    className="w-full mt-0.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-400 uppercase font-bold">Ganador</label>
                  <select
                    value={duelWinnerId}
                    onChange={(e) => setDuelWinnerId(e.target.value)}
                    className="w-full mt-0.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                  >
                    {activeRun.players.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[10px] text-slate-400 uppercase font-bold">Pokémon MVP</label>
                  <input
                    value={duelMvp}
                    onChange={(e) => setDuelMvp(e.target.value)}
                    placeholder="Ej. Garchomp"
                    className="w-full mt-0.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-400 uppercase font-bold">KOs del MVP</label>
                  <input
                    type="number"
                    min={0}
                    max={6}
                    value={duelMvpKos}
                    onChange={(e) => setDuelMvpKos(Number(e.target.value) || 0)}
                    className="w-full mt-0.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                  />
                </div>
              </div>

              <div className="flex gap-2">
                <input
                  value={duelNotes}
                  onChange={(e) => setDuelNotes(e.target.value)}
                  placeholder="Notas del combate (opcional)..."
                  className="flex-1 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs text-slate-200"
                />
                <button
                  type="button"
                  onClick={handleAddDuel}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-extrabold text-white"
                >
                  <Trophy className="h-3.5 w-3.5" />
                  <span>Guardar Combate</span>
                </button>
              </div>
            </div>

            {/* Dual Reward / Punishment Wheel */}
            <div className="rounded-xl border border-amber-500/35 bg-gradient-to-r from-amber-500/10 via-fuchsia-500/10 to-violet-500/10 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-white">🎡 Ruleta de Recompensas / Castigos Post-Dual</h3>
                  <p className="text-xs text-slate-300">
                    Gírala después de cada combate Dual para añadir una cláusula épica (se copia directo a las notas del Dual).
                  </p>
                </div>
                <button
                  type="button"
                  disabled={wheelSpinning}
                  onClick={handleSpinWheel}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 px-4 py-2 text-xs font-extrabold text-slate-950 shadow-lg"
                >
                  <Dices className="h-4 w-4" />
                  <span>{wheelSpinning ? 'Girando...' : 'Girar Ruleta'}</span>
                </button>
              </div>
              {wheelResult && (
                <div className="rounded-xl border border-amber-400/50 bg-slate-950/90 px-4 py-3 text-sm font-bold text-amber-200 text-center">
                  {wheelResult}
                </div>
              )}
              <details className="text-xs text-slate-400">
                <summary className="cursor-pointer font-semibold hover:text-slate-200">
                  Editar opciones de la ruleta ({wheelOptions.length})
                </summary>
                <textarea
                  rows={4}
                  value={wheelOptions.join('\n')}
                  onChange={(e) =>
                    setWheelOptions(e.target.value.split('\n').map((l) => l.trim()).filter(Boolean))
                  }
                  className="w-full mt-2 rounded-lg border border-slate-700 bg-slate-950 p-2 text-xs text-slate-200"
                />
              </details>
            </div>

            {/* History list */}
            <div className="space-y-2">
              {activeRun.duels.length === 0 ? (
                <div className="text-center py-6 text-xs text-slate-500">
                  Aún no hay combates registrados. Los resultados que guardes aparecerán automáticamente en tu Tarjeta del Salón de la Fama.
                </div>
              ) : (
                activeRun.duels.map((d) => (
                  <div
                    key={d.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <span className="font-extrabold text-white">{d.label}</span>
                      <span className="mx-2 text-slate-600">·</span>
                      <span className="text-emerald-300 font-bold">🏆 {d.winnerName}</span>
                      {d.mvpSpecies && (
                        <>
                          <span className="mx-2 text-slate-600">·</span>
                          <span className="text-amber-300 font-semibold">
                            ⭐ MVP: {d.mvpSpecies} ({d.mvpKos} KOs)
                          </span>
                        </>
                      )}
                      {d.notes && <div className="text-[11px] text-slate-400 mt-0.5">{d.notes}</div>}
                    </div>
                    <button
                      type="button"
                      onClick={() => updateRun((r) => ({ ...r, duels: r.duels.filter((x) => x.id !== d.id) }))}
                      className="text-slate-500 hover:text-rose-400 p-1"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* ============================================================
            SUBTAB 4: HALL OF FAME HD PNG CARD GENERATOR
           ============================================================ */}
        {subTab === 'hof' && (
          <div className="space-y-4">
            <InfoCallout>
              Genera una <strong>Tarjeta del Salón de la Fama en PNG HD (1600px)</strong> adaptada automáticamente a tu modalidad:
              <strong> Solo (1P)</strong>, <strong>Dualocke (2P con marcador de Duals + MVP)</strong> o{' '}
              <strong>SoulLink / SoulDual (2–4P)</strong>. Lista para mandar por WhatsApp o Discord.
            </InfoCallout>

            {isPrivateMode && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-fuchsia-500/35 bg-fuchsia-500/10 px-3.5 py-2.5 text-xs">
                <span className="text-fuchsia-100">
                  {hofRevealAll
                    ? '🔓 Modo Fin de Partida activo: la tarjeta final incluirá a TODOS los jugadores/equipos.'
                    : '🔒 Privacidad Dual activa: mientras juegan, la vista previa solo muestra tu equipo para no spoilear al rival.'}
                </span>
                <button
                  type="button"
                  onClick={() => setHofRevealAll((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[11px] font-bold ${
                    hofRevealAll
                      ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                      : 'border-fuchsia-400 bg-fuchsia-500/20 text-fuchsia-100 hover:bg-fuchsia-500/30'
                  }`}
                >
                  {hofRevealAll ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  <span>
                    {hofRevealAll
                      ? 'Volver a ocultar rivales'
                      : 'Fin de partida: Revelar todos para Tarjeta Final'}
                  </span>
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-end gap-2.5">
              <div className="flex-1 min-w-[200px]">
                <label className="text-[11px] font-bold uppercase text-slate-400">Título de la Tarjeta</label>
                <input
                  value={hofTitle}
                  onChange={(e) => setHofTitle(e.target.value)}
                  placeholder={activeRun.name}
                  className="w-full mt-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
                />
              </div>
              <button
                type="button"
                disabled={hofBusy}
                onClick={handleRenderHof}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-fuchsia-600 hover:brightness-110 px-4 py-2.5 text-xs font-extrabold text-white shadow-lg"
              >
                <ImageIcon className="h-4 w-4" />
                <span>{hofBusy ? 'Renderizando...' : 'Salón de la Fama HD'}</span>
              </button>
              <button
                type="button"
                disabled={hofBusy}
                onClick={handleRenderMemorial}
                className="inline-flex items-center gap-2 rounded-xl border border-rose-500/50 bg-rose-500/15 hover:bg-rose-500/25 px-4 py-2.5 text-xs font-extrabold text-rose-200"
              >
                <Skull className="h-4 w-4" />
                <span>Memorial Caídos PNG</span>
              </button>
              {hofPngUrl && (
                <button
                  type="button"
                  onClick={handleDownloadHof}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2.5 text-xs font-extrabold text-slate-950"
                >
                  <Download className="h-4 w-4" />
                  <span>Descargar Campeones</span>
                </button>
              )}
              {memorialPngUrl && (
                <button
                  type="button"
                  onClick={() => {
                    const a = document.createElement('a');
                    a.href = memorialPngUrl;
                    a.download = `InMemoriam_${activeRun.name.replace(/[^a-zA-Z0-9_-]/g, '_')}.png`;
                    a.click();
                  }}
                  className="inline-flex items-center gap-2 rounded-xl bg-rose-500 hover:bg-rose-400 px-4 py-2.5 text-xs font-extrabold text-white"
                >
                  <Download className="h-4 w-4" />
                  <span>Descargar Memorial</span>
                </button>
              )}
            </div>

            {hofPngUrl && (
              <div className="rounded-2xl border border-amber-500/30 bg-slate-950 p-2 overflow-hidden">
                <img
                  src={hofPngUrl}
                  alt="Tarjeta Salón de la Fama"
                  className="w-full h-auto rounded-xl shadow-2xl"
                />
              </div>
            )}

            {memorialPngUrl && (
              <div className="rounded-2xl border border-rose-500/30 bg-slate-950 p-2 overflow-hidden">
                <img
                  src={memorialPngUrl}
                  alt="Memorial de Caídos"
                  className="w-full h-auto rounded-xl shadow-2xl"
                />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
