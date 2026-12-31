import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Backpack,
  BookOpen,
  Check,
  Copy,
  Dices,
  Download,
  FileText,
  Flame,
  FolderSearch,
  Gamepad2,
  Heart,
  HelpCircle,
  Layers,
  Palette,
  RefreshCw,
  Share2,
  ShieldAlert,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Swords,
  Trees,
  Trophy,
  Upload,
  Wand2,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';
import {
  InfoCallout,
  PokemonPicker,
  SectionCard,
  SegmentedSelect,
  SliderRow,
  ToggleRow,
} from './components/Controls';
import { HelpCenterModal } from './components/HelpCenterModal';
import { LevelCapsTab } from './components/LevelCapsTab';
import { LockeTrackerTab } from './components/LockeTrackerTab';
import { PatcherTab } from './components/PatcherTab';
import { PokeInfoTab } from './components/PokeInfoTab';
import { ActiveRoomSnapshot, SessionLobbyPanel } from './components/SessionLobbyPanel';
import { ShowdownTab } from './components/ShowdownTab';
import { randomizePlatinumOffline } from './core/platinum/randomizer';
import { generateRandomSeed } from './core/platinum/rng';
import { generateAntiSpoilerGuideHtml, parseGuideFromLog } from './core/universal/guideGenerator';
import { GAME_LEVEL_CAPS, computeAdjustedCap } from './core/universal/levelCaps';
import { DetectedRom, detectRomFromHeader } from './core/universal/romDetector';
import { SWSH_OVERWORLD_LABELS } from './core/universal/swshEncoder';
import { ShowdownMon } from './core/universal/showdown';
import {
  DEFAULT_UNIVERSAL_SETTINGS,
  PresetId,
  UNIVERSAL_PRESETS,
  UniversalSettings,
  decodeUniversalCode,
  encodeUniversalCode,
} from './core/universal/settings';
import { RunMode, createSoulLinkRun } from './core/universal/soullink';

type MainTab = 'randomizer' | 'caps' | 'tracker' | 'pokeinfo' | 'showdown' | 'patcher';

interface ServerStatus {
  online: boolean;
  engine: string;
  javaAvailable: boolean;
  swshAvailable?: boolean;
  ryujinxAvailable?: boolean;
  xdeltaAvailable: boolean;
  cloudflaredAvailable?: boolean;
  tunnelRunning?: boolean;
  publicUrl?: string | null;
  tunnelProvider?: string | null;
  lanUrls: string[];
  vpnUrls?: { label: string; url: string }[];
  port: number;
}

interface DetectedSwitchDump {
  id: string;
  rootPath: string;
  sourceRomfs: string;
  sourceExefs: string;
  gameVersion: 'Sword' | 'Shield';
  gameName: string;
  titleId: string;
  buildId: string;
  isV132: boolean;
  hasExefs: boolean;
  valid: boolean;
  missingFiles: string[];
}

interface UnifiedOutput {
  suggestedFileName: string;
  sizeBytes: number;
  elapsedMs: number;
  seed: string;
  starters: string[];
  levelCaps: { leader: string; cap: number }[];
  appliedTweaks: string[];
  overviewLines: string[];
  spoilerText: string;
  downloadUrl?: string;
  logUrl?: string | null;
  guideUrl?: string | null;
  localRomBytes?: Uint8Array;
  isSwitchMod?: boolean;
  ryujinxInstalledPath?: string | null;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<MainTab>('randomizer');
  const [helpOpen, setHelpOpen] = useState(false);
  const [serverStatus, setServerStatus] = useState<ServerStatus | null>(null);
  const [showdownTeamFromTracker, setShowdownTeamFromTracker] = useState<ShowdownMon[] | null>(null);
  const [joinedRoomBanner, setJoinedRoomBanner] = useState<string | null>(null);
  const [urlRoomInfo, setUrlRoomInfo] = useState<{ code: string; player: string }>({ code: '', player: '' });

  // Server-First Multiplayer Session Lobby State
  const [sessionMode, setSessionMode] = useState<'solo' | 'dual' | 'soullink'>('solo');
  const [playerCount, setPlayerCount] = useState<2 | 3 | 4>(2);
  const [dualByTeams, setDualByTeams] = useState(true);
  const [distinctSeeds, setDistinctSeeds] = useState(true);
  const [playerNames, setPlayerNames] = useState<string[]>(['Jugador 1', 'Jugador 2', 'Jugador 3', 'Jugador 4']);
  const [teamNames, setTeamNames] = useState<[string, string]>(['Equipo A', 'Equipo B']);
  const [activeRoom, setActiveRoom] = useState<ActiveRoomSnapshot | null>(null);
  const [myPlayerName, setMyPlayerName] = useState<string>('Jugador 1');
  const [tunnelBusy, setTunnelBusy] = useState(false);
  const lobbyEsRef = useRef<EventSource | null>(null);

  const [romFile, setRomFile] = useState<File | null>(null);
  const [detected, setDetected] = useState<DetectedRom | null>(null);
  const [romError, setRomError] = useState<string | null>(null);

  // Nintendo Switch Gen 8 (Sword / Shield v1.3.2) Dump Picker state
  const [platformMode, setPlatformMode] = useState<'classic' | 'switch'>('classic');
  const [switchDumps, setSwitchDumps] = useState<DetectedSwitchDump[]>([]);
  const [selectedSwitchDump, setSelectedSwitchDump] = useState<DetectedSwitchDump | null>(null);
  const [switchPathInput, setSwitchPathInput] = useState('');
  const [switchDiscoverBusy, setSwitchDiscoverBusy] = useState(false);

  const [preset, setPreset] = useState<PresetId>('classic');
  const [settings, setSettings] = useState<UniversalSettings>(() => ({
    ...DEFAULT_UNIVERSAL_SETTINGS,
    seed: generateRandomSeed(),
  }));

  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ pct: number; msg: string }>({ pct: 0, msg: '' });
  const [output, setOutput] = useState<UnifiedOutput | null>(null);
  const [showSpoiler, setShowSpoiler] = useState(false);

  const [codeModalOpen, setCodeModalOpen] = useState(false);
  const [importCode, setImportCode] = useState('');
  const [codeFeedback, setCodeFeedback] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const subscribeLobbyRoom = (code: string, playerNameHint = '') => {
    if (lobbyEsRef.current) {
      lobbyEsRef.current.close();
      lobbyEsRef.current = null;
    }
    const clean = code.trim().toUpperCase();
    if (!clean) return;
    const qs = playerNameHint.trim() ? `?player=${encodeURIComponent(playerNameHint.trim())}` : '';
    const es = new EventSource(`/api/coop/${clean}/stream${qs}`);
    es.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data) as ActiveRoomSnapshot;
        if (msg?.code && msg?.run) {
          setActiveRoom(msg);
          if (msg.publicUrl) {
            setServerStatus((prev) => (prev ? { ...prev, publicUrl: msg.publicUrl, tunnelRunning: true } : prev));
          }
          if (playerNameHint) setMyPlayerName(playerNameHint);
          setUrlRoomInfo({ code: msg.code, player: playerNameHint || myPlayerName });
        }
      } catch {
        // ignore parse errors
      }
    };
    lobbyEsRef.current = es;
  };

  // Auto-detect Universal Local/LAN Server (Gen 1-7 UPR-FVX) & auto-join ?room=SL-XXXX&player=... links!
  useEffect(() => {
    let alive = true;
    const params = new URLSearchParams(window.location.search);
    const qRoom = params.get('room')?.trim().toUpperCase() || '';
    const qPlayer = params.get('player')?.trim() || '';
    const qCode = params.get('code')?.trim() || '';
    const qSeed = params.get('seed')?.trim() || '';

    if (qCode) {
      try {
        const decoded = decodeUniversalCode(qCode);
        setSettings(qSeed ? { ...decoded, seed: qSeed } : decoded);
        setPreset('custom');
        setJoinedRoomBanner(`Reglas cargadas por enlace${qSeed ? ` con tu semilla propia: ${qSeed}` : ''}.`);
      } catch {
        // ignore invalid query code
      }
    }

    fetch('/api/status')
      .then((r) => (r.ok ? r.json() : null))
      .then(async (data) => {
        if (!alive || !data?.online) return;
        setServerStatus(data as ServerStatus);
        if (data.swshAvailable) {
          fetch('/api/switch/discover')
            .then((r) => (r.ok ? r.json() : null))
            .then((sw) => {
              if (alive && Array.isArray(sw?.dumps)) setSwitchDumps(sw.dumps as DetectedSwitchDump[]);
            })
            .catch(() => { /* ignore */ });
        }
        if (qRoom) {
          setUrlRoomInfo({ code: qRoom, player: qPlayer });
          setMyPlayerName(qPlayer || '');
          try {
            const qParam = qPlayer ? `?player=${encodeURIComponent(qPlayer)}` : '';
            const rRoom = await fetch(`/api/coop/${encodeURIComponent(qRoom)}${qParam}`);
            if (rRoom.ok) {
              const roomData = (await rRoom.json()) as ActiveRoomSnapshot;
              setActiveRoom(roomData);
              subscribeLobbyRoom(qRoom, qPlayer);
              if (roomData.settingsCode) {
                const decoded = decodeUniversalCode(roomData.settingsCode);
                const matchedPlayer = qPlayer
                  ? (roomData.run?.players || []).find(
                      (p) => p.name.toLowerCase() === qPlayer.toLowerCase()
                    )
                  : undefined;
                const pSeed = matchedPlayer?.playerSeed || decoded.seed;
                setSettings({ ...decoded, seed: pSeed });
                setPreset('custom');
              }
              setJoinedRoomBanner(
                qPlayer
                  ? `🔗 Conectado a Sala ${qRoom} como ${qPlayer}.`
                  : `🔗 Conectado a Sala ${qRoom}. Escribe tu nombre abajo para ocupar tu cupo.`
              );
            }
          } catch {
            // ignore room fetch error
          }
        }
      })
      .catch(() => {
        // Running as standalone offline HTML
      });
    return () => {
      alive = false;
      if (lobbyEsRef.current) lobbyEsRef.current.close();
    };
  }, []);

  const isServerUniversal = Boolean(serverStatus?.online && serverStatus.javaAvailable);
  const isSwitchEngineReady = Boolean(serverStatus?.online && serverStatus.swshAvailable);

  const selectSwitchDump = (dump: DetectedSwitchDump) => {
    setRomError(null);
    setOutput(null);
    setRomFile(null);
    setSelectedSwitchDump(dump);
    setSwitchPathInput(dump.rootPath);
    setPlatformMode('switch');
    setDetected({
      fileName: dump.rootPath,
      sizeBytes: 0,
      platform: 'SWITCH',
      generation: 8,
      gameName: dump.gameName,
      romCode: dump.titleId,
      levelCapPresetId: 'swsh',
      switchInfo: {
        gameVersion: dump.gameVersion,
        titleId: dump.titleId,
        buildId: dump.buildId,
        isV132: dump.isV132,
        sourceRomfs: dump.sourceRomfs,
        sourceExefs: dump.sourceExefs,
        hasExefs: dump.hasExefs,
      },
      capabilities: {
        hasAbilities: true,
        hasMegas: false,
        hasMoveTutors: true,
        hasShops: true,
        hasTotems: false,
        hasReusableTmTweak: false,
        hasForgettableHms: false,
        hasOfflineBrowserEngine: false,
        is3ds: false,
        isSwitch: true,
      },
    });
  };

  const handleDiscoverSwitchDumps = async () => {
    setSwitchDiscoverBusy(true);
    setRomError(null);
    try {
      const resp = await fetch('/api/switch/discover');
      const data = await resp.json();
      if (Array.isArray(data?.dumps)) {
        setSwitchDumps(data.dumps as DetectedSwitchDump[]);
        if (data.dumps.length === 0) {
          setRomError('No se encontraron dumps de Espada/Escudo automáticamente. Pega la ruta de la carpeta con Romfs abajo.');
        }
      }
    } catch {
      setRomError('No se pudo escanear dumps de Switch en el servidor.');
    } finally {
      setSwitchDiscoverBusy(false);
    }
  };

  const handleInspectSwitchPath = async () => {
    if (!switchPathInput.trim()) return;
    setSwitchDiscoverBusy(true);
    setRomError(null);
    try {
      const resp = await fetch('/api/switch/inspect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ folderPath: switchPathInput.trim() }),
      });
      const data = await resp.json();
      if (!resp.ok || !data?.dump) {
        throw new Error(data?.error || 'Carpeta de dump Switch no válida.');
      }
      selectSwitchDump(data.dump as DetectedSwitchDump);
    } catch (err) {
      setRomError(err instanceof Error ? err.message : 'Error inspeccionando la carpeta Switch.');
    } finally {
      setSwitchDiscoverBusy(false);
    }
  };

  const updateSetting = <K extends keyof UniversalSettings>(key: K, val: UniversalSettings[K]) => {
    setPreset('custom');
    setSettings((prev) => ({ ...prev, [key]: val }));
  };

  const applyPreset = (id: Exclude<PresetId, 'custom'>) => {
    const found = UNIVERSAL_PRESETS.find((p) => p.id === id);
    if (!found) return;
    setPreset(id);
    setSettings(found.apply(settings.seed || generateRandomSeed()));
  };

  const handleLoadRom = async (file: File) => {
    setRomError(null);
    setOutput(null);
    setSelectedSwitchDump(null);
    setPlatformMode('classic');
    try {
      const headerSlice = new Uint8Array(await file.slice(0, 512).arrayBuffer());
      const info = detectRomFromHeader(headerSlice, file.name, file.size);
      setRomFile(file);
      setDetected(info);
      if (!isServerUniversal && !info.capabilities.hasOfflineBrowserEngine) {
        setRomError(
          `Detectado: ${info.gameName}. Para juegos fuera de Platino (HeartGold, Black 2, GBA o 3DS como Rubí Omega/Ultrasol), abre el Servidor Universal en tu PC (doble clic en Iniciar_PokeRandomizer_Universal.bat) y entra desde tu PC o celular por Wi-Fi.`
        );
      }
    } catch (err) {
      setRomFile(null);
      setDetected(null);
      setRomError(err instanceof Error ? err.message : 'No se pudo inspeccionar la ROM.');
    }
  };

  const effectiveRunMode: RunMode =
    sessionMode === 'solo'
      ? 'solo'
      : sessionMode === 'soullink'
        ? 'soullink'
        : playerCount === 4 && dualByTeams
          ? 'souldual_teams'
          : 'dual';

  const handleToggleTunnel = async () => {
    setTunnelBusy(true);
    setRomError(null);
    try {
      const isRunning = Boolean(serverStatus?.publicUrl);
      const resp = await fetch(isRunning ? '/api/tunnel/stop' : '/api/tunnel/start', { method: 'POST' });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Error cambiando el Túnel Online');
      setServerStatus((prev) =>
        prev
          ? {
              ...prev,
              publicUrl: data.publicUrl || null,
              tunnelProvider: data.tunnelProvider || null,
              tunnelRunning: Boolean(data.tunnelRunning),
            }
          : prev
      );
    } catch (err) {
      setRomError(err instanceof Error ? err.message : 'No se pudo activar el Túnel Online.');
    } finally {
      setTunnelBusy(false);
    }
  };

  const handleCreateLobbyRoom = async (): Promise<ActiveRoomSnapshot | null> => {
    const presetId = detected?.levelCapPresetId || 'platinum';
    const names = playerNames.slice(0, playerCount);
    const run = createSoulLinkRun({
      presetId,
      mode: effectiveRunMode,
      distinctSeeds,
      seed: settings.seed,
      playerNames: names,
      teamNames,
    });
    const resp = await fetch('/api/coop/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        run,
        settingsCode: encodeUniversalCode(settings),
        gameName: detected?.gameName || '',
      }),
    });
    const data = (await resp.json()) as ActiveRoomSnapshot & { error?: string };
    if (!resp.ok) throw new Error(data.error || 'No se pudo crear la sala');
    const hostName = names[0]?.trim() || 'Jugador 1';
    setActiveRoom(data);
    setMyPlayerName(hostName);
    setUrlRoomInfo({ code: data.code, player: hostName });
    subscribeLobbyRoom(data.code, hostName);
    setJoinedRoomBanner(`🚀 Sala ${data.code} creada (${data.run.players.length} jugadores). Comparte los links o genera los packs abajo.`);
    return data;
  };

  const handleJoinLobbyRoom = async (code: string, playerName: string) => {
    setRomError(null);
    const clean = code.trim().toUpperCase();
    let data: (ActiveRoomSnapshot & { error?: string }) | null = null;
    if (playerName.trim()) {
      const rJoin = await fetch(`/api/coop/${encodeURIComponent(clean)}/join-player`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: playerName.trim() }),
      });
      const j = await rJoin.json();
      if (!rJoin.ok) {
        setRomError(j.error || `Sala ${clean} no encontrada.`);
        return;
      }
      data = j.room as ActiveRoomSnapshot;
    } else {
      const resp = await fetch(`/api/coop/${encodeURIComponent(clean)}`);
      const j = (await resp.json()) as ActiveRoomSnapshot & { error?: string };
      if (!resp.ok) {
        setRomError(j.error || `Sala ${clean} no encontrada.`);
        return;
      }
      data = j;
    }
    if (!data) return;
    setActiveRoom(data);
    const resolvedName = playerName.trim();
    setMyPlayerName(resolvedName);
    setUrlRoomInfo({ code: clean, player: resolvedName });
    subscribeLobbyRoom(clean, resolvedName);
    if (data.settingsCode) {
      try {
        const decoded = decodeUniversalCode(data.settingsCode);
        const matched = resolvedName
          ? data.run.players.find((p) => p.name.toLowerCase() === resolvedName.toLowerCase())
          : undefined;
        setSettings(matched?.playerSeed ? { ...decoded, seed: matched.playerSeed } : decoded);
        setPreset('custom');
      } catch {
        // ignore
      }
    }
    setJoinedRoomBanner(
      resolvedName
        ? `🔗 Conectado a la Sala ${clean} como ${resolvedName}.`
        : `🔗 Conectado a la Sala ${clean}. Escribe tu nombre abajo para ocupar tu cupo.`
    );
  };

  const handleClaimPlayerName = async (name: string, playerId?: string) => {
    if (!activeRoom) return;
    setRomError(null);
    const resp = await fetch(`/api/coop/${encodeURIComponent(activeRoom.code)}/join-player`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, playerId }),
    });
    const data = await resp.json();
    if (!resp.ok) {
      setRomError(data.error || 'No se pudo guardar tu nombre en la sala.');
      return;
    }
    const updatedRoom = data.room as ActiveRoomSnapshot;
    const claimed = data.player as { name: string; playerSeed?: string };
    setActiveRoom(updatedRoom);
    setMyPlayerName(claimed.name);
    setUrlRoomInfo({ code: updatedRoom.code, player: claimed.name });
    subscribeLobbyRoom(updatedRoom.code, claimed.name);
    if (updatedRoom.settingsCode) {
      try {
        const decoded = decodeUniversalCode(updatedRoom.settingsCode);
        setSettings(claimed.playerSeed ? { ...decoded, seed: claimed.playerSeed } : decoded);
        setPreset('custom');
      } catch {
        // ignore
      }
    }
    setJoinedRoomBanner(`✅ ¡Listo! Ocupaste tu cupo en Sala ${updatedRoom.code} como ${claimed.name}.`);
  };

  const handleLeaveLobbyRoom = () => {
    if (lobbyEsRef.current) {
      lobbyEsRef.current.close();
      lobbyEsRef.current = null;
    }
    setActiveRoom(null);
    setJoinedRoomBanner(null);
    setUrlRoomInfo({ code: '', player: '' });
  };

  const handleRandomize = async () => {
    const isSwitchRun = Boolean(detected?.capabilities.isSwitch && selectedSwitchDump);
    if (!detected || (!isSwitchRun && !romFile)) return;
    setBusy(true);
    setOutput(null);
    setRomError(null);

    try {
      if (isSwitchRun && selectedSwitchDump) {
        const isMultiplayerSwitch = isSwitchEngineReady && (Boolean(activeRoom) || sessionMode !== 'solo');
        if (isMultiplayerSwitch) {
          let roomToUse = activeRoom;
          if (!roomToUse) {
            setProgress({ pct: 12, msg: 'Creando Sala Central Switch en el servidor...' });
            roomToUse = await handleCreateLobbyRoom();
          }
          if (!roomToUse) throw new Error('No se pudo inicializar la sala multijugador.');
          setProgress({
            pct: 35,
            msg: `Generando Mod Packs Switch (${roomToUse.run.players.length} jugadores: RomFS + ExLaunch + Guía) en Sala ${roomToUse.code}...`,
          });
          const resp = await fetch(`/api/coop/${encodeURIComponent(roomToUse.code)}/generate-switch-packs`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ folderPath: selectedSwitchDump.rootPath, settings }),
          });
          const data = await resp.json();
          if (!resp.ok) throw new Error(data.error || 'Error generando Mod Packs Switch en la sala.');
          setActiveRoom(data as ActiveRoomSnapshot);
          setProgress({ pct: 100, msg: `¡Mod Packs Switch listos para los ${data.run.players.length} jugadores!` });

          const firstPack =
            Object.values((data.packs || {}) as Record<string, {
              playerName: string;
              seed: string;
              romFileName: string;
              sizeBytes: number;
              romUrl: string;
              guideUrl: string | null;
              logUrl: string | null;
              starters: string[];
            }>).find((p) => p.playerName.toLowerCase() === myPlayerName.toLowerCase()) ||
            Object.values((data.packs || {}) as Record<string, {
              playerName: string;
              seed: string;
              romFileName: string;
              sizeBytes: number;
              romUrl: string;
              guideUrl: string | null;
              logUrl: string | null;
              starters: string[];
            }>)[0];
          if (firstPack) {
            setOutput({
              suggestedFileName: firstPack.romFileName,
              sizeBytes: firstPack.sizeBytes,
              elapsedMs: 0,
              seed: firstPack.seed,
              starters: firstPack.starters || [],
              levelCaps: [],
              appliedTweaks: [`Sala ${data.code}: ${Object.keys(data.packs || {}).length} Mod Packs Switch listos`],
              overviewLines: [],
              spoilerText: '',
              downloadUrl: firstPack.romUrl,
              logUrl: firstPack.logUrl,
              guideUrl: firstPack.guideUrl,
              isSwitchMod: true,
            });
          }
        } else {
          setProgress({
            pct: 25,
            msg: `Randomizando ${selectedSwitchDump.gameName} (RomFS + ExLaunch Caminantes + Entrenadores + Guía)...`,
          });
          const resp = await fetch('/api/switch/randomize', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ folderPath: selectedSwitchDump.rootPath, settings }),
          });
          const data = await resp.json();
          if (!resp.ok) throw new Error(data.error || 'Error en el motor Switch Gen 8.');
          setProgress({ pct: 100, msg: '¡Mod Pack Switch listo!' });
          setOutput({
            suggestedFileName: data.suggestedFileName,
            sizeBytes: data.sizeBytes,
            elapsedMs: data.elapsedMs,
            seed: data.seed,
            starters: data.starters || [],
            levelCaps: data.levelCaps || [],
            appliedTweaks: data.appliedTweaks || [],
            overviewLines: data.overviewLines || [],
            spoilerText: data.spoilerPreview || '',
            downloadUrl: data.downloadUrl,
            logUrl: data.logUrl,
            guideUrl: data.guideUrl,
            isSwitchMod: true,
            ryujinxInstalledPath: data.ryujinxInstalledPath || null,
          });
        }
        return;
      }

      if (!romFile) return;
      const isMultiplayerServerRun = isServerUniversal && (Boolean(activeRoom) || sessionMode !== 'solo');

      if (isMultiplayerServerRun) {
        let roomToUse = activeRoom;
        if (!roomToUse) {
          setProgress({ pct: 12, msg: 'Creando Sala Central en el servidor...' });
          roomToUse = await handleCreateLobbyRoom();
        }
        if (!roomToUse) throw new Error('No se pudo inicializar la sala multijugador.');

        const settingsJson = JSON.stringify(settings);
        const bytes = new TextEncoder().encode(settingsJson);
        let bin = '';
        for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
        const settingsB64 = btoa(bin);

        setProgress({
          pct: 35,
          msg: `Generando Packs individuales (${roomToUse.run.players.length} jugadores: ROM + Guía + Log) en Sala ${roomToUse.code}...`,
        });

        const resp = await fetch(`/api/coop/${encodeURIComponent(roomToUse.code)}/generate-packs`, {
          method: 'POST',
          headers: {
            'X-Filename': encodeURIComponent(romFile.name),
            'X-Settings-B64': settingsB64,
            'X-Target-Gen': String(detected.generation || 7),
            'X-GameName': encodeURIComponent(detected.gameName),
          },
          body: romFile,
        });
        const data = await resp.json();
        if (!resp.ok) {
          throw new Error(data.error || 'Error generando los packs multijugador en UPR-FVX');
        }
        setActiveRoom(data as ActiveRoomSnapshot);
        setProgress({ pct: 100, msg: `¡Packs listos para los ${data.run.players.length} jugadores en Sala ${data.code}!` });

        // Also populate output card with current player's own pack so Level Caps / Showdown tabs work immediately
        const firstPack =
          Object.values((data.packs || {}) as Record<string, {
            playerName: string;
            seed: string;
            romFileName: string;
            sizeBytes: number;
            romUrl: string;
            guideUrl: string | null;
            logUrl: string | null;
            starters: string[];
          }>).find((p) => p.playerName.toLowerCase() === myPlayerName.toLowerCase()) ||
          Object.values((data.packs || {}) as Record<string, {
            playerName: string;
            seed: string;
            romFileName: string;
            sizeBytes: number;
            romUrl: string;
            guideUrl: string | null;
            logUrl: string | null;
            starters: string[];
          }>)[0];

        if (firstPack) {
          setOutput({
            suggestedFileName: firstPack.romFileName,
            sizeBytes: firstPack.sizeBytes,
            elapsedMs: 0,
            seed: firstPack.seed,
            starters: firstPack.starters || [],
            levelCaps: [],
            appliedTweaks: [`Sala ${data.code}: ${Object.keys(data.packs || {}).length} packs generados`],
            overviewLines: [],
            spoilerText: '',
            downloadUrl: firstPack.romUrl,
            logUrl: firstPack.logUrl,
            guideUrl: firstPack.guideUrl,
          });
        }
      } else if (isServerUniversal) {
        setProgress({
          pct: 25,
          msg: `Enviando ${detected.gameName} al motor universal UPR-FVX (Gen ${detected.generation || '1-7'})...`,
        });
        const settingsJson = JSON.stringify(settings);
        const bytes = new TextEncoder().encode(settingsJson);
        let bin = '';
        for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
        const settingsB64 = btoa(bin);

        setProgress({ pct: 55, msg: 'Randomizando ROM y generando Spoiler Log + Level Caps...' });
        const resp = await fetch('/api/randomize', {
          method: 'POST',
          headers: {
            'X-Filename': encodeURIComponent(romFile.name),
            'X-Settings-B64': settingsB64,
            'X-Target-Gen': String(detected.generation || 7),
          },
          body: romFile,
        });
        const data = await resp.json();
        if (!resp.ok) {
          throw new Error(data.error || 'Error en el motor universal UPR-FVX');
        }
        setProgress({ pct: 100, msg: '¡ROM lista!' });
        setOutput({
          suggestedFileName: data.suggestedFileName,
          sizeBytes: data.sizeBytes,
          elapsedMs: data.elapsedMs,
          seed: data.seed,
          starters: data.starters || [],
          levelCaps: data.levelCaps || [],
          appliedTweaks: data.appliedTweaks || [],
          overviewLines: data.overviewLines || [],
          spoilerText: data.spoilerPreview || '',
          downloadUrl: data.downloadUrl,
          logUrl: data.logUrl,
          guideUrl: data.guideUrl,
        });
      } else {
        // Offline standalone HTML fallback (Gen 4 Platinum / Following Renegade Platinum)
        setProgress({ pct: 10, msg: 'Leyendo ROM en navegador (Modo Offline)...' });
        const romBytes = new Uint8Array(await romFile.arrayBuffer());
        await new Promise((r) => setTimeout(r, 30));
        const res = randomizePlatinumOffline(romBytes, settings, romFile.name, (pct, msg) => {
          setProgress({ pct, msg });
        });
        setOutput({
          suggestedFileName: res.suggestedFileName,
          sizeBytes: res.romBytes.length,
          elapsedMs: res.elapsedMs,
          seed: res.seed,
          starters: res.starters,
          levelCaps: res.levelCaps,
          appliedTweaks: res.appliedTweaks,
          overviewLines: res.overviewLines,
          spoilerText: res.spoilerLog,
          localRomBytes: res.romBytes,
        });
      }
    } catch (err) {
      setRomError(err instanceof Error ? err.message : 'Error inesperado al randomizar.');
    } finally {
      setBusy(false);
    }
  };

  const downloadLocal = (bytes: Uint8Array | string, fileName: string, mime: string) => {
    const blob =
      typeof bytes === 'string'
        ? new Blob([bytes], { type: mime })
        : new Blob([bytes.buffer as ArrayBuffer], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  const shareCode = useMemo(() => encodeUniversalCode(settings), [settings]);

  const effectiveLevelCaps = useMemo(() => {
    if (output?.levelCaps && output.levelCaps.length > 0) return output.levelCaps;
    const presetGame =
      GAME_LEVEL_CAPS.find((g) => g.id === detected?.levelCapPresetId) || GAME_LEVEL_CAPS[0];
    return presetGame.caps.map((m) => ({
      leader: m.leader,
      cap: computeAdjustedCap(m.baseCap, settings.trainersLevelModifierPct),
    }));
  }, [output?.levelCaps, detected?.levelCapPresetId, settings.trainersLevelModifierPct]);

  const handleDownloadAntiSpoilerGuide = () => {
    if (!output) return;
    if (output.guideUrl) {
      window.location.href = output.guideUrl;
      return;
    }
    const guideData = parseGuideFromLog(output.spoilerText, {
      gameName: detected?.gameName || output.suggestedFileName,
      seed: output.seed,
      settings,
      levelCaps: effectiveLevelCaps,
      starters: output.starters,
      appliedTweaks: output.appliedTweaks,
    });
    const html = generateAntiSpoilerGuideHtml(guideData);
    downloadLocal(html, `Guia_${output.suggestedFileName.replace(/\.[^.]+$/, '')}.html`, 'text/html;charset=utf-8');
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(shareCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      setCodeModalOpen(true);
    }
  };

  const handleImportCode = () => {
    try {
      const parsed = decodeUniversalCode(importCode);
      setSettings(parsed);
      setPreset('custom');
      setCodeFeedback('¡Código cargado! Tú y tu amigo tendrán exactamente la misma Seed y ajustes.');
      setTimeout(() => {
        setCodeFeedback(null);
        setCodeModalOpen(false);
      }, 1600);
    } catch (e) {
      setCodeFeedback(e instanceof Error ? e.message : 'Código inválido');
    }
  };

  const caps = detected?.capabilities;
  const isSwitchSelected = Boolean(detected?.capabilities.isSwitch && selectedSwitchDump);
  const canRunNow = Boolean(
    detected &&
      (isSwitchSelected
        ? isSwitchEngineReady
        : romFile && (isServerUniversal || detected.capabilities.hasOfflineBrowserEngine))
  );

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 pb-28">
      <div className="pointer-events-none fixed inset-x-0 top-0 h-72 bg-[radial-gradient(ellipse_at_top,rgba(139,92,246,0.18),transparent_65%)]" />

      {/* Sticky Header + 4-tab Navigation */}
      <header className="sticky top-0 z-20 border-b border-slate-800/80 bg-[#090d16]/90 backdrop-blur-md">
        <div className="mx-auto max-w-4xl px-4 py-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 shadow-lg shadow-violet-500/25">
                <Sparkles className="h-5 w-5 text-white" />
              </div>
              <div className="min-w-0">
                <h1 className="text-sm sm:text-base font-extrabold tracking-tight text-white truncate">
                  PokeRandomizer Studio v2.7
                </h1>
                <p className="text-[11px] text-slate-400 truncate">
                  Universal Gen 1–8 (GB → 3DS + Switch Espada/Escudo) · Multijugador · Auto-Sync en vivo
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setHelpOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-violet-500/45 bg-violet-500/15 hover:bg-violet-500/25 px-2.5 py-1 text-[11px] font-extrabold text-violet-200 transition-colors"
                title="Abrir Manual y Guía paso a paso"
              >
                <HelpCircle className="h-3.5 w-3.5" />
                <span>Ayuda</span>
              </button>

              {isServerUniversal ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 px-2.5 py-1 text-[11px] font-bold text-emerald-300">
                  <Wifi className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">
                    {isSwitchEngineReady ? 'Universal Gen 1–8 + Switch' : 'Motor Universal Gen 1–7'}
                  </span>
                  <span className="sm:hidden">{isSwitchEngineReady ? 'Gen 1–8' : 'Gen 1–7'}</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 border border-amber-500/35 px-2.5 py-1 text-[11px] font-bold text-amber-300">
                  <WifiOff className="h-3.5 w-3.5" />
                  <span>Offline DS</span>
                </span>
              )}
            </div>
          </div>

          {/* 6 Navigation Tabs */}
          <nav className="grid grid-cols-3 sm:grid-cols-6 gap-1 rounded-xl bg-slate-900/90 border border-slate-800 p-1">
            {(
              [
                { id: 'randomizer', label: 'Randomizer', icon: <Dices className="h-3.5 w-3.5" /> },
                { id: 'tracker', label: 'Modos/Locke', icon: <Heart className="h-3.5 w-3.5" /> },
                { id: 'pokeinfo', label: 'PokeInfo', icon: <BookOpen className="h-3.5 w-3.5" /> },
                { id: 'caps', label: 'Level Caps', icon: <Trophy className="h-3.5 w-3.5" /> },
                { id: 'showdown', label: 'Showdown', icon: <Swords className="h-3.5 w-3.5" /> },
                { id: 'patcher', label: 'Mods/Parche', icon: <Layers className="h-3.5 w-3.5" /> },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-[11px] sm:text-xs font-bold transition-all ${
                  activeTab === t.id
                    ? 'bg-violet-500 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                }`}
              >
                {t.icon}
                <span className="truncate">{t.label}</span>
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="relative mx-auto max-w-4xl px-4 pt-5 space-y-5">
        {/* Wi-Fi Phone Banner when running on Universal PC Server */}
        {isServerUniversal && serverStatus?.lanUrls && serverStatus.lanUrls.length > 0 && (
          <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="text-emerald-200">
              <strong>Acceso desde tu celular (mismo Wi-Fi):</strong> abre{' '}
              <span className="font-mono font-bold text-white select-all">{serverStatus.lanUrls[0]}</span> en Chrome de
              tu celular para randomizar hasta juegos de 3DS.
            </div>
          </div>
        )}

        {joinedRoomBanner && (
          <div className="rounded-xl border border-violet-500/40 bg-violet-500/15 px-3.5 py-2.5 text-xs font-semibold text-violet-100 flex items-center justify-between gap-2">
            <span>{joinedRoomBanner}</span>
            <button
              type="button"
              onClick={() => setActiveTab('tracker')}
              className="shrink-0 rounded-lg bg-violet-500 hover:bg-violet-400 px-2.5 py-1 text-[11px] font-bold text-white"
            >
              Ir a la Sala
            </button>
          </div>
        )}

        {activeTab === 'caps' && (
          <LevelCapsTab
            trainerLevelModifierPct={settings.trainersLevelModifierPct}
            bossExtraPokemon={settings.trainersBossExtraPokemon}
            liveRomCaps={output?.levelCaps || []}
            defaultGameId={detected?.levelCapPresetId || (selectedSwitchDump ? 'swsh' : null)}
          />
        )}

        {activeTab === 'pokeinfo' && (
          <PokeInfoTab
            lastSpoilerText={output?.spoilerText || ''}
            minCatchRateSetting={settings.wildMinCatchRate}
          />
        )}

        {activeTab === 'tracker' && (
          <LockeTrackerTab
            activeCaps={effectiveLevelCaps}
            currentSeed={settings.seed}
            shareCode={shareCode}
            lastSpoilerText={output?.spoilerText || ''}
            serverOnline={Boolean(serverStatus?.online)}
            lanBaseUrl={serverStatus?.publicUrl || serverStatus?.vpnUrls?.[0]?.url || serverStatus?.lanUrls?.[0] || ''}
            defaultGameId={detected?.levelCapPresetId || (selectedSwitchDump ? 'swsh' : null)}
            initialRoomCode={activeRoom?.code || urlRoomInfo.code}
            initialPlayerName={myPlayerName || urlRoomInfo.player}
            onApplyPlayerSeed={(pSeed) => {
              updateSetting('seed', pSeed);
              setActiveTab('randomizer');
            }}
            onSendTeamToShowdown={(team) => {
              setShowdownTeamFromTracker(team);
              setActiveTab('showdown');
            }}
          />
        )}

        {activeTab === 'showdown' && (
          <ShowdownTab
            lastSpoilerText={output?.spoilerText || ''}
            lastStarters={output?.starters || []}
            externalTeam={showdownTeamFromTracker}
          />
        )}

        {activeTab === 'patcher' && (
          <PatcherTab
            serverOnline={isServerUniversal}
            xdeltaAvailable={Boolean(serverStatus?.xdeltaAvailable)}
            detectedGameId={detected?.levelCapPresetId || (selectedSwitchDump ? 'swsh' : null)}
            detectedGameName={detected?.gameName || selectedSwitchDump?.gameName || null}
          />
        )}

        {activeTab === 'randomizer' && (
          <>
            {/* STEP 1: UNIVERSAL ROM DROPZONE + NINTENDO SWITCH GEN 8 DUMP PICKER */}
            <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold uppercase tracking-wider text-violet-400">
                  Paso 1 · Selecciona tu Juego (Gen 1–7 ROM o Switch Gen 8)
                </div>
                {detected && (
                  <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                    {detected.platform} · Gen {detected.generation || '?'} · {detected.romCode}
                  </span>
                )}
              </div>

              {/* Platform Mode Toggle: Classic ROMs (Gen 1-7) vs Nintendo Switch (Gen 8 SwSh) */}
              <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-950/80 border border-slate-800 p-1">
                <button
                  type="button"
                  onClick={() => setPlatformMode('classic')}
                  className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-extrabold transition-all ${
                    platformMode === 'classic'
                      ? 'bg-violet-500 text-white shadow'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                  }`}
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Gen 1–7 (GB · GBA · NDS · 3DS)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPlatformMode('switch');
                    if (isSwitchEngineReady && switchDumps.length === 0) handleDiscoverSwitchDumps();
                  }}
                  className={`flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-extrabold transition-all ${
                    platformMode === 'switch'
                      ? 'bg-gradient-to-r from-rose-500 to-sky-500 text-white shadow'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                  }`}
                >
                  <Gamepad2 className="h-3.5 w-3.5" />
                  <span>Switch Gen 8 (Espada / Escudo)</span>
                </button>
              </div>

              {platformMode === 'classic' ? (
                <>
                  <label
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const f = e.dataTransfer.files?.[0];
                      if (f) handleLoadRom(f);
                    }}
                    className={`block cursor-pointer rounded-xl border-2 border-dashed p-5 text-center transition-all ${
                      detected && !isSwitchSelected
                        ? 'border-emerald-500/40 bg-emerald-500/5 hover:border-emerald-400/60'
                        : 'border-slate-700 hover:border-violet-400 bg-slate-950/60'
                    }`}
                  >
                    <input
                      type="file"
                      accept=".gb,.gbc,.gba,.nds,.3ds,.cia,.cxi"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleLoadRom(f);
                      }}
                    />
                    {detected && !isSwitchSelected ? (
                      <div className="space-y-2">
                        <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-bold text-emerald-300">
                          <Check className="h-3.5 w-3.5" />
                          {detected.gameName}
                        </div>
                        <div className="text-sm font-semibold text-white break-all">{detected.fileName}</div>
                        <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] text-slate-400">
                          <span>{(detected.sizeBytes / 1024 / 1024).toFixed(1)} MB</span>
                          <span>·</span>
                          <span>Plataforma {detected.platform}</span>
                          {detected.capabilities.hasMegas && (
                            <>
                              <span>·</span>
                              <span className="text-fuchsia-300 font-semibold">Soporta Megaevoluciones</span>
                            </>
                          )}
                          {detected.capabilities.hasTotems && (
                            <>
                              <span>·</span>
                              <span className="text-amber-300 font-semibold">Soporta Pokémon Dominantes</span>
                            </>
                          )}
                        </div>
                        <div className="text-[11px] text-violet-300 pt-1">Toca aquí para cambiar de ROM</div>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-2">
                        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-500/15 text-violet-300">
                          <Upload className="h-6 w-6" />
                        </div>
                        <div className="text-sm sm:text-base font-bold text-slate-100">
                          Toca o arrastra tu ROM (.gb, .gbc, .gba, .nds, .3ds, .cia, .cxi)
                        </div>
                        <div className="text-xs text-slate-400 max-w-lg leading-relaxed">
                          Soporta <strong>Rojo/Azul/Amarillo, Oro/Plata/Cristal, Rubí/Zafiro/Esmeralda/Rojo Fuego</strong>,{' '}
                          <strong>Diamante/Perla/Platino/HeartGold/SoulSilver/Negro/Blanco 1 y 2</strong>, y{' '}
                          <strong>3DS (X/Y, Rubí Omega/Zafiro Alfa, Sol/Luna, Ultrasol/Ultraluna)</strong>.
                        </div>
                      </div>
                    )}
                  </label>

                  {detected?.capabilities.is3ds && (
                    <ToggleRow
                      label="Exportar 3DS en formato LayeredFS (.zip rápido)"
                      hint="Recomendado para Rubí Omega / Ultrasol: en vez de reconstruir un archivo de 3 GB, exporta en segundos la carpeta LayeredFS en .zip lista para Citra / Azahar / Luma3DS."
                      checked={settings.output3dsLayeredFs}
                      onChange={(v) => updateSetting('output3dsLayeredFs', v)}
                      tag="3DS"
                    />
                  )}
                </>
              ) : (
                <div className="space-y-3 rounded-xl border border-sky-500/30 bg-slate-950/70 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-extrabold text-sky-200 flex items-center gap-1.5">
                        <Gamepad2 className="h-4 w-4 text-rose-400" />
                        Pokémon Espada / Escudo (Nintendo Switch v1.3.2 · RomFS + ExLaunch)
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Se lee directo desde tu PC (sin subir 10 GB) y genera un Mod Pack compacto (.zip ~2 MB) con{' '}
                        <strong className="text-emerald-300">caminantes originales + pelea random</strong>, Guía Anti-Spoiler y soporte Multijugador.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={!isSwitchEngineReady || switchDiscoverBusy}
                      onClick={handleDiscoverSwitchDumps}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 hover:bg-sky-500/25 px-3 py-1.5 text-xs font-bold text-sky-200 disabled:opacity-50"
                    >
                      <FolderSearch className="h-3.5 w-3.5" />
                      {switchDiscoverBusy ? 'Buscando...' : 'Buscar Dumps en PC'}
                    </button>
                  </div>

                  {!isSwitchEngineReady && (
                    <InfoCallout>
                      Para randomizar Switch Gen 8 abre la app desde el servidor PC (<code className="font-mono">Iniciar_PokeRandomizer.bat</code>) y asegúrate de haber ejecutado <code className="font-mono">setup.ps1</code>.
                    </InfoCallout>
                  )}

                  {switchDumps.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                        Dumps detectados en tu PC (clic para seleccionar):
                      </div>
                      <div className="grid grid-cols-1 gap-2">
                        {switchDumps.map((d) => {
                          const active = selectedSwitchDump?.id === d.id;
                          return (
                            <button
                              key={d.id}
                              type="button"
                              onClick={() => selectSwitchDump(d)}
                              className={`rounded-xl border p-3 text-left transition-all flex flex-wrap items-center justify-between gap-2 ${
                                active
                                  ? 'border-emerald-400 bg-emerald-500/15 shadow-lg shadow-emerald-500/10'
                                  : 'border-slate-800 bg-slate-900/70 hover:border-sky-400/50'
                              }`}
                            >
                              <div className="min-w-0 space-y-0.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-sm font-extrabold text-white">{d.gameName}</span>
                                  <span className="rounded-full bg-slate-950 border border-slate-700 px-2 py-0.5 text-[10px] font-mono text-sky-300">
                                    {d.titleId}
                                  </span>
                                  {d.isV132 && (
                                    <span className="rounded-full bg-emerald-500/20 border border-emerald-500/40 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                                      v1.3.2 ExLaunch OK
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] font-mono text-slate-400 truncate">{d.rootPath}</div>
                              </div>
                              {active && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2.5 py-1 text-[11px] font-extrabold text-slate-950">
                                  <Check className="h-3.5 w-3.5" /> Activo
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Manual folder path input */}
                  <div className="flex flex-col sm:flex-row gap-2 pt-1">
                    <input
                      type="text"
                      value={switchPathInput}
                      onChange={(e) => setSwitchPathInput(e.target.value)}
                      placeholder="Ruta de tu carpeta dump (ej: D:\...\01008db008c2c000)"
                      className="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-mono text-slate-100 outline-none focus:border-sky-400"
                    />
                    <button
                      type="button"
                      disabled={!isSwitchEngineReady || switchDiscoverBusy || !switchPathInput.trim()}
                      onClick={handleInspectSwitchPath}
                      className="rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-40 px-4 py-2 text-xs font-extrabold text-slate-950"
                    >
                      Validar Carpeta
                    </button>
                  </div>
                </div>
              )}

              {detected && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-violet-500/25 bg-violet-500/5 px-3 py-2 text-xs">
                  <span className="text-slate-300">
                    🧩 ¿Quieres ver mods compatibles o cómo instalar el mod de <strong className="text-white">{detected.gameName}</strong>?
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveTab('patcher')}
                    className="rounded-lg border border-violet-400/50 bg-violet-500/20 hover:bg-violet-500/30 px-2.5 py-1 text-[11px] font-bold text-violet-100"
                  >
                    Ver Mods para este juego →
                  </button>
                </div>
              )}

              {romError && (
                <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200 flex items-start gap-2">
                  <ShieldAlert className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{romError}</span>
                </div>
              )}
            </section>

            {/* STEP 2: SERVER-FIRST SESSION MODE & MULTIPLAYER LOBBY */}
            <SessionLobbyPanel
              serverOnline={Boolean(serverStatus?.online)}
              lanBaseUrl={serverStatus?.lanUrls?.[0] || ''}
              vpnUrls={serverStatus?.vpnUrls || []}
              publicUrl={serverStatus?.publicUrl || null}
              tunnelProvider={serverStatus?.tunnelProvider || activeRoom?.tunnelProvider || null}
              tunnelBusy={tunnelBusy}
              onToggleTunnel={handleToggleTunnel}
              sessionMode={sessionMode}
              setSessionMode={setSessionMode}
              playerCount={playerCount}
              setPlayerCount={setPlayerCount}
              dualByTeams={dualByTeams}
              setDualByTeams={setDualByTeams}
              distinctSeeds={distinctSeeds}
              setDistinctSeeds={setDistinctSeeds}
              playerNames={playerNames}
              setPlayerNames={setPlayerNames}
              teamNames={teamNames}
              setTeamNames={setTeamNames}
              baseSeed={settings.seed}
              activeRoom={activeRoom}
              myPlayerName={myPlayerName}
              setMyPlayerName={setMyPlayerName}
              onCreateRoom={async () => {
                await handleCreateLobbyRoom();
              }}
              onJoinRoom={handleJoinLobbyRoom}
              onClaimPlayerName={handleClaimPlayerName}
              onLeaveRoom={handleLeaveLobbyRoom}
              onOpenTracker={() => setActiveTab('tracker')}
            />

            {/* STEP 3: PRESETS & SEED / DUALOCKE CODE */}
            <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-bold uppercase tracking-wider text-violet-400">
                  Paso 3 · Presets de 1 Clic y Semilla Base
                </div>
                {preset === 'custom' && (
                  <span className="rounded-full bg-amber-500/15 border border-amber-500/30 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
                    Personalizado
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {UNIVERSAL_PRESETS.map((p) => {
                  const active = preset === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => applyPreset(p.id)}
                      className={`rounded-xl border p-3.5 text-left transition-all ${
                        active
                          ? 'border-violet-400 bg-violet-500/15 shadow-lg shadow-violet-500/10'
                          : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-white">{p.name}</span>
                        <span className={`h-2.5 w-2.5 rounded-full bg-gradient-to-r ${p.accent}`} />
                      </div>
                      <p className="text-xs text-slate-400 mt-1 leading-relaxed">{p.tagline}</p>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-1">
                <div className="sm:col-span-7 flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950/80 px-3 py-2">
                  <span className="text-[11px] font-bold text-slate-500 uppercase">Seed</span>
                  <input
                    type="text"
                    value={settings.seed}
                    onChange={(e) => setSettings((prev) => ({ ...prev, seed: e.target.value }))}
                    placeholder="Semilla reproducible..."
                    className="w-full bg-transparent text-sm font-mono font-semibold text-violet-200 outline-none"
                  />
                  <button
                    type="button"
                    title="Nueva semilla aleatoria"
                    onClick={() => setSettings((prev) => ({ ...prev, seed: generateRandomSeed() }))}
                    className="rounded-lg bg-slate-800 hover:bg-slate-700 p-1.5 text-slate-300"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="sm:col-span-5 flex gap-2">
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="flex-1 flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 px-3 py-2 text-xs font-bold text-slate-200"
                  >
                    {copiedCode ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedCode ? '¡Copiado!' : 'Copiar PRS2'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCodeModalOpen((v) => !v)}
                    className="flex items-center justify-center gap-1.5 rounded-xl border border-violet-500/40 bg-violet-500/15 hover:bg-violet-500/25 px-3 py-2 text-xs font-bold text-violet-200"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    <span>Pegar</span>
                  </button>
                </div>
              </div>

              {codeModalOpen && (
                <div className="rounded-xl border border-violet-500/30 bg-slate-950/90 p-3 space-y-2">
                  <div className="text-xs font-semibold text-slate-300">
                    Pega el código <span className="font-mono text-violet-300">PRS2-...</span> de tu amigo para jugar
                    con los mismos ajustes y semilla:
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={importCode}
                      onChange={(e) => setImportCode(e.target.value)}
                      placeholder="PRS2-..."
                      className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-mono text-slate-100 outline-none focus:border-violet-400"
                    />
                    <button
                      type="button"
                      onClick={handleImportCode}
                      className="rounded-lg bg-violet-500 hover:bg-violet-400 px-4 py-2 text-xs font-bold text-white"
                    >
                      Cargar
                    </button>
                  </div>
                  {codeFeedback && <div className="text-xs text-emerald-300">{codeFeedback}</div>}
                </div>
              )}
            </section>

            {/* STEP 3: ALL UNIVERSAL MODULES WITH CRYSTAL-CLEAR EXPLANATIONS */}
            <div className="space-y-3">
              <div className="px-1 text-xs font-bold uppercase tracking-wider text-violet-400">
                Paso 3 · Personalización Completa (cada opción incluye explicación)
              </div>

              {/* 1. STARTERS */}
              <SectionCard
                icon={<Flame className="h-4 w-4" />}
                title="Iniciales (Starters)"
                subtitle="Elección de 3 etapas, triángulo elemental o selección manual"
                badge={settings.startersMode === 'unchanged' ? 'Original' : 'Activo'}
                defaultOpen={true}
              >
                <SegmentedSelect
                  label="Modo de iniciales"
                  value={settings.startersMode}
                  onChange={(v) => updateSetting('startersMode', v)}
                  options={[
                    { value: 'random_2evos', label: 'Básicos con 2 Evoluciones', desc: 'Solo líneas completas de 3 etapas (ej. Charmander, Ralts, Bagon)' },
                    { value: 'random_basic', label: 'Cualquier Pokémon Básico', desc: 'Cualquier primera etapa (tenga 0, 1 o 2 evoluciones)' },
                    { value: 'random_any', label: 'Completamente Aleatorio', desc: 'Cualquier Pokémon disponible en el juego' },
                    { value: 'custom', label: 'Elegir Manualmente', desc: 'Selecciona tú mismo los 3 iniciales exactos' },
                    { value: 'unchanged', label: 'Sin Cambios', desc: 'Mantiene los 3 iniciales originales del juego' },
                  ]}
                />
                {settings.startersMode === 'custom' && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {([0, 1, 2] as const).map((slot) => (
                      <PokemonPicker
                        key={slot}
                        slotLabel={`Inicial #${slot + 1}`}
                        value={settings.customStarters[slot]}
                        onChange={(id) => {
                          const next = [...settings.customStarters] as [number, number, number];
                          next[slot] = id;
                          updateSetting('customStarters', next);
                        }}
                      />
                    ))}
                  </div>
                )}
                {settings.startersMode !== 'unchanged' && settings.startersMode !== 'custom' && (
                  <>
                    <SegmentedSelect
                      label="Restricción de tipos en los iniciales"
                      value={settings.startersTypeMod}
                      onChange={(v) => updateSetting('startersTypeMod', v)}
                      options={[
                        { value: 'none', label: 'Sin Restricción', desc: 'Cualquier combinación de tipos' },
                        { value: 'fire_water_grass', label: 'Planta / Fuego / Agua', desc: 'Mantiene los 3 tipos clásicos en sus casillas' },
                        { value: 'triangle', label: 'Cualquier Triángulo Elemental', desc: 'Ej: Lucha / Siniestro / Psíquico o Hielo / Tierra / Fuego' },
                        { value: 'unique', label: 'Tipos Únicos', desc: 'Ningún inicial comparte tipo con los otros dos' },
                      ]}
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <ToggleRow
                        label="Prohibir Legendarios en iniciales"
                        checked={settings.startersNoLegendaries}
                        onChange={(v) => updateSetting('startersNoLegendaries', v)}
                      />
                      <ToggleRow
                        label="Solo iniciales de un único tipo"
                        hint="Evita dobles tipos que rompan el triángulo elemental."
                        checked={settings.startersNoDualTypes}
                        onChange={(v) => updateSetting('startersNoDualTypes', v)}
                      />
                      <ToggleRow
                        label="Randomizar objeto equipado inicial"
                        hint="Cada inicial trae un objeto aleatorio equipado."
                        checked={settings.startersRandomHeldItems}
                        onChange={(v) => updateSetting('startersRandomHeldItems', v)}
                      />
                    </div>
                  </>
                )}
              </SectionCard>

              {/* 2. WILD ENCOUNTERS */}
              <SectionCard
                icon={<Trees className="h-4 w-4" />}
                title="Pokémon Salvajes (Rutas, Cuevas, Surf, Hierba y Caminantes)"
                subtitle="Progresivos por fuerza, Atrápalos a Todos y caminantes ocultos en Switch"
                badge={settings.wildMode === 'unchanged' && (!isSwitchSelected || settings.swshOverworldMode === 'unchanged') ? 'Original' : 'Activo'}
                defaultOpen={true}
              >
                {(isSwitchSelected || platformMode === 'switch') && (
                  <div className="rounded-xl border border-sky-500/35 bg-sky-500/10 p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-sky-200">
                        Switch Gen 8 · Pokémon Caminantes en el Mapa (Overworld vs Combate)
                      </span>
                      <span className="rounded-full bg-emerald-500/20 border border-emerald-500/40 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                        ExLaunch v1.3.2
                      </span>
                    </div>
                    <SegmentedSelect
                      label="¿Cómo quieres que funcionen los Pokémon que caminan en Ruta 1 / Área Silvestre?"
                      hint={SWSH_OVERWORLD_LABELS[settings.swshOverworldMode]?.detail}
                      value={settings.swshOverworldMode}
                      onChange={(v) => updateSetting('swshOverworldMode', v)}
                      options={[
                        {
                          value: 'hidden_zone',
                          label: 'Caminantes Originales · Pelea Random (Zona)',
                          desc: 'Recomendado: ves a Wooloo en Ruta 1, pero al tocarlo peleas contra un Pokémon random fijo por zona.',
                        },
                        {
                          value: 'hidden_random',
                          label: 'Caminantes Originales · Pelea 100% Random',
                          desc: 'Ves los modelos originales caminando y cada pelea tira un Pokémon totalmente al azar.',
                        },
                        {
                          value: 'hidden_global',
                          label: 'Caminantes Originales · Pelea 1:1 Global',
                          desc: 'Ves los originales caminando y cada especie siempre sale como la misma especie random.',
                        },
                        {
                          value: 'discovery',
                          label: 'Modo Descubrimiento (Se revela al pelear)',
                          desc: 'Se ven originales hasta tu primera pelea en la zona; después camina el Pokémon random revelado.',
                        },
                        {
                          value: 'visible_zone',
                          label: 'Caminantes y Pelea Random (Zona)',
                          desc: 'El modelo 3D que camina en el mapa también cambia al Pokémon random.',
                        },
                        {
                          value: 'visible_random',
                          label: 'Caminantes y Pelea 100% Random',
                          desc: 'Tanto el modelo visible como la pelea cambian al azar en cada aparición.',
                        },
                        {
                          value: 'unchanged',
                          label: 'Sin Cambios (Vanilla)',
                          desc: 'Caminantes y peleas originales del juego.',
                        },
                      ]}
                    />
                  </div>
                )}

                <SegmentedSelect
                  label={isSwitchSelected ? 'Encuentros ocultos en hierba (!)' : 'Modo de distribución salvaje'}
                  value={settings.wildMode}
                  onChange={(v) => updateSetting('wildMode', v)}
                  options={[
                    { value: 'area_1to1', label: '1-a-1 por Zona / Ruta', desc: 'Reemplaza cada especie de la ruta por otra fija (ideal Nuzlocke)' },
                    { value: 'map_1to1', label: '1-a-1 por Mapa', desc: 'Consistente dentro de todo el mapa (incluye pisos de cuevas)' },
                    { value: 'global_1to1', label: '1-a-1 Global en todo el juego', desc: 'Cada especie se cambia siempre por la misma en toda la región' },
                    { value: 'random_all', label: 'Aleatorio Total por Casilla', desc: 'Máxima variedad posible en cada hierba y cueva' },
                    { value: 'unchanged', label: 'Sin Cambios', desc: 'Mantiene los encuentros originales del juego' },
                  ]}
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <ToggleRow
                    label="Pokémon Progresivos (Fuerza Similar / BST)"
                    hint="Reemplaza cada Pokémon salvaje por otro de poder similar según el avance de la aventura."
                    checked={settings.wildSimilarStrength}
                    onChange={(v) => updateSetting('wildSimilarStrength', v)}
                    disabled={settings.wildMode === 'unchanged'}
                  />
                  <ToggleRow
                    label="Modo Atrápalos a Todos"
                    hint="Asegura que aparezcan todas las especies del juego antes de repetir."
                    checked={settings.wildCatchEmAll}
                    onChange={(v) => updateSetting('wildCatchEmAll', v)}
                    disabled={settings.wildMode === 'unchanged'}
                  />
                  <ToggleRow
                    label="Prohibir Legendarios salvajes"
                    checked={settings.wildNoLegendaries}
                    onChange={(v) => updateSetting('wildNoLegendaries', v)}
                    disabled={settings.wildMode === 'unchanged'}
                  />
                  <ToggleRow
                    label="Encuentros por Hora del Día"
                    hint="Mañana, Día y Noche tienen encuentros distintos si el juego lo soporta."
                    checked={settings.wildUseTimeOfDay}
                    onChange={(v) => updateSetting('wildUseTimeOfDay', v)}
                    disabled={settings.wildMode === 'unchanged'}
                  />
                  <ToggleRow
                    label="Randomizar objetos equipados salvajes"
                    checked={settings.wildRandomHeldItems}
                    onChange={(v) => updateSetting('wildRandomHeldItems', v)}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <SliderRow
                    label="Escalar Niveles Salvajes (paso 1%)"
                    hint="Ajusta de 1 en 1 el porcentaje de nivel de los salvajes."
                    value={settings.wildLevelModifierPct}
                    min={-50}
                    max={100}
                    step={1}
                    formatValue={(v) => `${v > 0 ? '+' : ''}${v}%`}
                    onChange={(v) => updateSetting('wildLevelModifierPct', v)}
                  />
                  <SliderRow
                    label="Tasa Mínima de Captura"
                    hint="Sube la facilidad de captura para no perder legendarios o raros en Ruta 1 (0 = original, 4 = muy fácil)."
                    value={settings.wildMinCatchRate}
                    min={0}
                    max={4}
                    step={1}
                    formatValue={(v) => (v === 0 ? 'Original' : `Nivel ${v}/4`)}
                    onChange={(v) => updateSetting('wildMinCatchRate', v)}
                  />
                </div>
              </SectionCard>

              {/* 3. TRAINERS & BOSSES */}
              <SectionCard
                icon={<Swords className="h-4 w-4" />}
                title="Entrenadores, Líderes, Alto Mando y Rival"
                subtitle="Jefes con +1 a +5 Pokémon (tope automático 6), Megas y niveles de 1 en 1"
                badge={settings.trainersMode === 'unchanged' && settings.trainersLevelModifierPct === 0 ? 'Original' : 'Activo'}
                defaultOpen={true}
              >
                <SegmentedSelect
                  label="Equipos de entrenadores"
                  value={settings.trainersMode}
                  onChange={(v) => updateSetting('trainersMode', v)}
                  options={[
                    { value: 'type_themed_bosses', label: 'Gimnasios y Alto Mando Temáticos', desc: 'Cada Líder y Alto Mando recibe un tipo random coherente' },
                    { value: 'type_themed_all', label: 'Todos los Entrenadores Temáticos', desc: 'Cada entrenador usa un único tipo aleatorio' },
                    { value: 'keep_themes', label: 'Mantener Temática Original', desc: 'Respeta los tipos originales de cada gimnasio/clase con especies random' },
                    { value: 'random_all', label: 'Aleatorio Total', desc: 'Equipos completamente impredecibles' },
                    { value: 'unchanged', label: 'Sin Cambios', desc: 'Equipos originales (igual puedes añadir Pokémon o escalar niveles)' },
                  ]}
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <ToggleRow
                    label="Fuerza Similar (Pokémon Progresivos)"
                    hint="Mantiene la curva de poder justa durante toda la historia."
                    checked={settings.trainersSimilarStrength}
                    onChange={(v) => updateSetting('trainersSimilarStrength', v)}
                    disabled={settings.trainersMode === 'unchanged'}
                  />
                  <ToggleRow
                    label="Rival mantiene y evoluciona su inicial"
                    checked={settings.trainersRivalCarriesStarter}
                    onChange={(v) => updateSetting('trainersRivalCarriesStarter', v)}
                  />
                  <ToggleRow
                    label="Evitar Pokémon repetidos en un equipo"
                    checked={settings.trainersAvoidDuplicates}
                    onChange={(v) => updateSetting('trainersAvoidDuplicates', v)}
                    disabled={settings.trainersMode === 'unchanged'}
                  />
                  <ToggleRow
                    label="Prohibir Legendarios en entrenadores"
                    checked={settings.trainersNoLegendaries}
                    onChange={(v) => updateSetting('trainersNoLegendaries', v)}
                    disabled={settings.trainersMode === 'unchanged'}
                  />
                  <ToggleRow
                    label="Mejores movesets en Jefes"
                    hint="Los Líderes, Alto Mando y Campeón escogen mejores ataques."
                    checked={settings.trainersBetterBossMovesets}
                    onChange={(v) => updateSetting('trainersBetterBossMovesets', v)}
                  />
                  <ToggleRow
                    label="Objetos competitivos en Jefes"
                    hint="Equipa bayas y objetos útiles a Líderes, Alto Mando y Rivales."
                    checked={settings.trainersRandomHeldItemsBosses}
                    onChange={(v) => updateSetting('trainersRandomHeldItemsBosses', v)}
                  />
                  <ToggleRow
                    label="Bloquear Superguarda en entrenadores tempranos"
                    hint="Evita quedarte atascado en combates iniciales si permites Wonder Guard."
                    checked={settings.trainersBlockEarlyWonderGuard}
                    onChange={(v) => updateSetting('trainersBlockEarlyWonderGuard', v)}
                  />
                  <ToggleRow
                    label="Randomizar Megaevoluciones de Jefes"
                    hint="En Gen 6 y 7, los jefes con Mega reciben otra Megaevolución aleatoria con su Megapiedra."
                    checked={settings.trainersSwapMegas}
                    onChange={(v) => updateSetting('trainersSwapMegas', v)}
                    tag="Gen 6–7"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <SliderRow
                    label="Escalar Niveles de Entrenadores (paso 1%)"
                    hint="Sube o baja de 1 en 1 el % de nivel (actualiza automáticamente la pestaña Level Caps)."
                    value={settings.trainersLevelModifierPct}
                    min={-50}
                    max={100}
                    step={1}
                    formatValue={(v) => `${v > 0 ? '+' : ''}${v}%`}
                    onChange={(v) => updateSetting('trainersLevelModifierPct', v)}
                  />
                  <SliderRow
                    label="Pokémon Extra en Jefes (Tope máximo 6)"
                    hint="Si un Campeón tiene 5 y pones +2, queda en 6 (nunca 7). Aplica a Líderes, Alto Mando y Campeón."
                    value={settings.trainersBossExtraPokemon}
                    min={0}
                    max={5}
                    step={1}
                    formatValue={(v) => (v === 0 ? 'Original' : `+${v} (máx 6)`)}
                    onChange={(v) => updateSetting('trainersBossExtraPokemon', v)}
                  />
                  <SliderRow
                    label="Pokémon Extra en Rivales / Comandantes"
                    hint="Añade Pokémon a combates importantes (tope automático 6)."
                    value={settings.trainersImportantExtraPokemon}
                    min={0}
                    max={5}
                    step={1}
                    formatValue={(v) => (v === 0 ? 'Original' : `+${v} (máx 6)`)}
                    onChange={(v) => updateSetting('trainersImportantExtraPokemon', v)}
                  />
                  <SliderRow
                    label="Forzar Evolución Final desde Nivel"
                    hint="Evoluciona al máximo a los Pokémon de entrenadores a partir de este nivel (0 = desactivado)."
                    value={settings.trainersForceFullyEvolvedAt}
                    min={0}
                    max={60}
                    step={1}
                    formatValue={(v) => (v === 0 ? 'Off' : `Nv. ${v}+`)}
                    onChange={(v) => updateSetting('trainersForceFullyEvolvedAt', v)}
                  />
                </div>

                <SegmentedSelect
                  label="Estilo de Combate"
                  value={settings.trainersBattleStyle}
                  onChange={(v) => updateSetting('trainersBattleStyle', v)}
                  options={[
                    { value: 'unchanged', label: 'Original', desc: 'Combates individuales/dobles originales' },
                    { value: 'all_doubles', label: 'Todos Combates Dobles', desc: 'Convierte entrenadores a formato VGC 2v2' },
                    { value: 'random_styles', label: 'Estilos Aleatorios', desc: 'Mezcla individuales, dobles (y triples/rotatorios en Gen 5–6)' },
                  ]}
                />
              </SectionCard>

              {/* 4. ATTRIBUTES, ABILITIES, MEGAS & EVOLUTIONS */}
              <SectionCard
                icon={<Wand2 className="h-4 w-4" />}
                title="Stats, Tipos, Habilidades, Megas y Evoluciones"
                subtitle="Solo Superguarda baneada, pseudolegendarios a Nv. 40 y Megas random"
                badge="Personalizable"
                defaultOpen={false}
              >
                <div className="space-y-2.5">
                  <SegmentedSelect
                    label="Stats Base"
                    value={settings.statsMode}
                    onChange={(v) => updateSetting('statsMode', v)}
                    options={[
                      { value: 'unchanged', label: 'Sin Cambios' },
                      { value: 'shuffle', label: 'Barajar Stats', desc: 'Intercambia entre sí HP/Atk/Def/SpA/SpD/Spe del mismo Pokémon' },
                      { value: 'random', label: 'Aleatorio (mismo BST)', desc: 'Redistribuye los 6 stats manteniendo el poder total' },
                    ]}
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <ToggleRow
                      label="Actualizar Stats Base a la última Gen"
                      hint="Aplica las mejoras de stats que Game Freak hizo en generaciones posteriores."
                      checked={settings.updateBaseStatsToLatest}
                      onChange={(v) => updateSetting('updateBaseStatsToLatest', v)}
                    />
                    <ToggleRow
                      label="Stats siguen la evolución y Megas"
                      checked={settings.statsFollowEvolutions}
                      onChange={(v) => {
                        updateSetting('statsFollowEvolutions', v);
                        updateSetting('statsFollowMegas', v);
                      }}
                      disabled={settings.statsMode === 'unchanged'}
                    />
                  </div>
                </div>

                <div className="border-t border-slate-800 pt-3 space-y-2.5">
                  <SegmentedSelect
                    label="Tipos de Pokémon"
                    value={settings.typesMode}
                    onChange={(v) => updateSetting('typesMode', v)}
                    options={[
                      { value: 'unchanged', label: 'Sin Cambios' },
                      { value: 'random_follow_evos', label: 'Aleatorio (sigue evoluciones)', desc: 'Coherente a lo largo de toda la línea evolutiva' },
                      { value: 'random_all', label: 'Completamente Aleatorio', desc: 'Cada Pokémon recibe tipos al azar independientes' },
                    ]}
                  />
                </div>

                {/* ABILITIES — Wonder Guard ONLY separated from Truant/Slow Start! */}
                <div className="border-t border-slate-800 pt-3 space-y-2.5">
                  <InfoCallout>
                    <strong>Control fino de Habilidades:</strong> Puedes banear <strong>únicamente Superguarda (Wonder Guard)</strong> dejando <em>Ausente (Truant)</em> e <em>Inicio Lento (Slow Start)</em> activos en el pool aleatorio si quieres el caos real.
                  </InfoCallout>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <ToggleRow
                      label="Randomizar Habilidades"
                      checked={settings.abilitiesMode === 'random'}
                      onChange={(v) => updateSetting('abilitiesMode', v ? 'random' : 'unchanged')}
                    />
                    <ToggleRow
                      label="Banear ÚNICAMENTE Superguarda (Wonder Guard)"
                      hint="Evita que cualquier Pokémon salga invencible con Wonder Guard."
                      checked={settings.banWonderGuard}
                      onChange={(v) => updateSetting('banWonderGuard', v)}
                      disabled={settings.abilitiesMode === 'unchanged'}
                    />
                    <ToggleRow
                      label="Banear Ausente / Inicio Lento (Truant / Slow Start)"
                      hint="Desactivado por defecto para que solo se banee Superguarda."
                      checked={settings.banNegativeAbilities}
                      onChange={(v) => updateSetting('banNegativeAbilities', v)}
                      disabled={settings.abilitiesMode === 'unchanged'}
                    />
                    <ToggleRow
                      label="Banear Habilidades Trampa (Sombra Trampa / Trampa Arena)"
                      checked={settings.banTrappingAbilities}
                      onChange={(v) => updateSetting('banTrappingAbilities', v)}
                      disabled={settings.abilitiesMode === 'unchanged'}
                    />
                    <ToggleRow
                      label="Habilidades siguen cadena evolutiva"
                      checked={settings.abilitiesFollowEvolutions}
                      onChange={(v) => updateSetting('abilitiesFollowEvolutions', v)}
                      disabled={settings.abilitiesMode === 'unchanged'}
                    />
                    <ToggleRow
                      label="Megas conservan habilidad de forma base"
                      hint="Déjalo DESACTIVADO para que las Megaevoluciones tengan su propia habilidad completamente al azar."
                      checked={settings.abilitiesFollowMegas}
                      onChange={(v) => updateSetting('abilitiesFollowMegas', v)}
                      disabled={settings.abilitiesMode === 'unchanged'}
                      tag="Gen 6–7"
                    />
                  </div>
                </div>

                {/* EVOLUTIONS */}
                <div className="border-t border-slate-800 pt-3 space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <ToggleRow
                      label="Eliminar Evoluciones Imposibles"
                      hint="Convierte evoluciones por intercambio, intercambio con objeto y lugares especiales a nivel/objeto."
                      checked={settings.evosRemoveImpossible}
                      onChange={(v) => updateSetting('evosRemoveImpossible', v)}
                    />
                    <ToggleRow
                      label="Facilitar Evoluciones Tardías (Pseudos, etc.)"
                      hint="Baja el nivel de evoluciones tardías (como Dragonite, Tyranitar, Garchomp, Hydreigon) para usarlos antes de la Liga, y reduce amistad requerida."
                      checked={settings.evosMakeEasier}
                      onChange={(v) => updateSetting('evosMakeEasier', v)}
                    />
                    <ToggleRow
                      label="Eliminar requisitos de Día / Noche"
                      hint="Convierte evoluciones por hora del día a piedras o nivel normal."
                      checked={settings.evosRemoveTimeBased}
                      onChange={(v) => updateSetting('evosRemoveTimeBased', v)}
                    />
                    <ToggleRow
                      label="Estimar niveles inteligentes de evolución"
                      hint="Calcula un nivel justo según el poder del Pokémon evolucionado."
                      checked={settings.evosEstimateLevels}
                      onChange={(v) => updateSetting('evosEstimateLevels', v)}
                      disabled={!settings.evosRemoveImpossible}
                    />
                  </div>
                  {settings.evosMakeEasier && (
                    <SliderRow
                      label="Nivel Máximo para Evoluciones Finales (3 etapas / Pseudolegendarios)"
                      hint="Por defecto Nv. 40 (igual que Universal Randomizer). Las de 2 etapas escalan automáticamente ~Nv. 30."
                      value={settings.evosEasierMaxLevel}
                      min={25}
                      max={55}
                      step={1}
                      formatValue={(v) => `Máx Nv. ${v}`}
                      onChange={(v) => updateSetting('evosEasierMaxLevel', v)}
                    />
                  )}
                  <SegmentedSelect
                    label="Randomizar Evoluciones"
                    value={settings.evosRandomMode}
                    onChange={(v) => updateSetting('evosRandomMode', v)}
                    options={[
                      { value: 'unchanged', label: 'Sin Cambios' },
                      { value: 'random', label: 'Evoluciones Aleatorias', desc: 'Cada especie evoluciona a otra especie distinta' },
                      { value: 'random_every_level', label: 'Evolución en CADA Nivel', desc: 'Caos extremo: tu Pokémon evoluciona cada vez que sube 1 nivel' },
                    ]}
                  />
                  {settings.evosRandomMode !== 'unchanged' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <ToggleRow
                        label="Evoluciones Progresivas (siempre sube BST)"
                        hint="Garantiza que la evolución siempre sea más fuerte que la preevolución."
                        checked={settings.evosForceGrowth}
                        onChange={(v) => updateSetting('evosForceGrowth', v)}
                      />
                      <ToggleRow
                        label="Fuerza Similar al evolucionar"
                        checked={settings.evosSimilarStrength}
                        onChange={(v) => updateSetting('evosSimilarStrength', v)}
                      />
                      <ToggleRow
                        label="Compartir al menos un tipo"
                        checked={settings.evosSameTyping}
                        onChange={(v) => updateSetting('evosSameTyping', v)}
                      />
                      <ToggleRow
                        label="Limitar a máximo 3 etapas"
                        checked={settings.evosMaxThreeStages}
                        onChange={(v) => updateSetting('evosMaxThreeStages', v)}
                      />
                    </div>
                  )}
                </div>
              </SectionCard>

              {/* 5. MOVES, LEARNSETS, TMs, HMs & TUTORS */}
              <SectionCard
                icon={<Zap className="h-4 w-4" />}
                title="Movimientos, MTs, MOs y Tutores"
                subtitle="Chupavidas 80 BP, ataques progresivos y compatibilidad 100% aleatoria explicada"
                badge="Activo"
                defaultOpen={false}
              >
                <ToggleRow
                  label="Actualizar Movimientos a la última Generación"
                  hint="Aplica todos los cambios modernos de potencia/precisión/PP (ej: Chupavidas pasa de 20 a 80 de potencia, Gigadrenado a 75, Puño Drenaje a 75, etc.)."
                  checked={settings.updateMovesToLatest}
                  onChange={(v) => updateSetting('updateMovesToLatest', v)}
                />

                <SegmentedSelect
                  label="Movimientos aprendidos por nivel (Learnsets)"
                  value={settings.learnsetsMode}
                  onChange={(v) => updateSetting('learnsetsMode', v)}
                  options={[
                    { value: 'prefer_same_type', label: 'Aleatorio (Preferir STAB)', desc: 'Favorece movimientos del mismo tipo del Pokémon (~50% STAB)' },
                    { value: 'completely_random', label: '100% Aleatorio Completo', desc: 'Cualquier ataque del juego sin filtro de tipo' },
                    { value: 'metronome_only', label: 'Solo Metrónomo', desc: 'Todos los Pokémon solo aprenden Metrónomo' },
                    { value: 'unchanged', label: 'Sin Cambios', desc: 'Learnsets originales' },
                  ]}
                />

                {settings.learnsetsMode !== 'unchanged' && settings.learnsetsMode !== 'metronome_only' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <ToggleRow
                      label="Movimientos Progresivos (ordenados por potencia)"
                      hint="Ordena los ataques dañinos de menor a mayor potencia a medida que subes de nivel."
                      checked={settings.learnsetsReorderByPower}
                      onChange={(v) => updateSetting('learnsetsReorderByPower', v)}
                    />
                    <ToggleRow
                      label="Empezar con 4 movimientos al Nv. 1"
                      checked={settings.learnsetsStartWith4Moves}
                      onChange={(v) => updateSetting('learnsetsStartWith4Moves', v)}
                    />
                    <ToggleRow
                      label="Garantizar buen porcentaje de ataques dañinos"
                      hint="Evita quedar con 4 ataques de estado que no hacen daño."
                      checked={settings.learnsetsForceGoodDamaging}
                      onChange={(v) => updateSetting('learnsetsForceGoodDamaging', v)}
                    />
                    <ToggleRow
                      label="Bloquear ataques rotos en niveles bajos"
                      hint="Evita Furia Dragón y Bomba Sónica en los primeros niveles."
                      checked={settings.learnsetsBlockBrokenEarly}
                      onChange={(v) => updateSetting('learnsetsBlockBrokenEarly', v)}
                    />
                  </div>
                )}

                <div className="border-t border-slate-800 pt-3 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <ToggleRow
                      label="Randomizar movimientos dentro de las MTs"
                      checked={settings.tmsMode === 'random'}
                      onChange={(v) => updateSetting('tmsMode', v ? 'random' : 'unchanged')}
                    />
                    <ToggleRow
                      label="Compatibilidad 100% en todas las MOs (HMs)"
                      hint="Cualquier Pokémon puede aprender Corte, Vuelo, Surf, Fuerza, Cascada, etc."
                      checked={settings.hmFullCompat}
                      onChange={(v) => updateSetting('hmFullCompat', v)}
                    />
                  </div>

                  <SegmentedSelect
                    label="Compatibilidad de MTs (¿quién puede aprender cada MT?)"
                    hint="Explicación exacta de cada modo para que elijas sin dudas:"
                    value={settings.tmCompatMode}
                    onChange={(v) => updateSetting('tmCompatMode', v)}
                    options={[
                      {
                        value: 'prefer_same_type',
                        label: 'Preferir Mismo Tipo (Balanceado)',
                        desc: '90% de aprender si la MT coincide con su tipo, ~25% si es de otro tipo.',
                      },
                      {
                        value: 'completely_random',
                        label: '100% Aleatorio Completo',
                        desc: 'Moneda al aire pura (50% / 50%) para cada Pokémon y MT sin importar el tipo.',
                      },
                      {
                        value: 'full',
                        label: 'Compatibilidad Total (Todos aprenden todo)',
                        desc: 'El 100% de los Pokémon pueden aprender absolutamente todas las MTs.',
                      },
                      {
                        value: 'unchanged',
                        label: 'Original',
                        desc: 'Conserva la compatibilidad original del juego.',
                      },
                    ]}
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <ToggleRow
                      label="Randomizar Tutores de Movimiento"
                      hint="Cambia los ataques que enseñan los tutores de movimiento del juego."
                      checked={settings.tutorsMode === 'random'}
                      onChange={(v) => updateSetting('tutorsMode', v ? 'random' : 'unchanged')}
                    />
                    <ToggleRow
                      label="Compatibilidad sigue la evolución (MTs y Tutores)"
                      hint="Si la preevolución aprende una MT/Tutor, su evolución también."
                      checked={settings.tmsFollowEvolutions}
                      onChange={(v) => {
                        updateSetting('tmsFollowEvolutions', v);
                        updateSetting('tutorFollowEvolutions', v);
                      }}
                    />
                  </div>

                  <SegmentedSelect
                    label="Compatibilidad de Tutores de Movimiento"
                    hint="También puedes randomizar qué Pokémon pueden aprender cada ataque de Tutor:"
                    value={settings.tutorCompatMode}
                    onChange={(v) => updateSetting('tutorCompatMode', v)}
                    options={[
                      {
                        value: 'prefer_same_type',
                        label: 'Preferir Mismo Tipo',
                        desc: '90% si coincide con el tipo del Pokémon, ~25% si es otro tipo.',
                      },
                      {
                        value: 'completely_random',
                        label: '100% Aleatorio Completo',
                        desc: '50% / 50% totalmente al azar sin restricción de tipo.',
                      },
                      {
                        value: 'full',
                        label: 'Compatibilidad Total (100%)',
                        desc: 'Cualquier Pokémon aprende todos los tutores.',
                      },
                      {
                        value: 'unchanged',
                        label: 'Original',
                        desc: 'Compatibilidad de tutores original.',
                      },
                    ]}
                  />

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
                    <ToggleRow label="Potencia" checked={settings.movesRandomPower} onChange={(v) => updateSetting('movesRandomPower', v)} />
                    <ToggleRow label="Precisión" checked={settings.movesRandomAccuracy} onChange={(v) => updateSetting('movesRandomAccuracy', v)} />
                    <ToggleRow label="Tipo" checked={settings.movesRandomTypes} onChange={(v) => updateSetting('movesRandomTypes', v)} />
                    <ToggleRow label="Fís/Esp" checked={settings.movesRandomCategory} onChange={(v) => updateSetting('movesRandomCategory', v)} />
                    <ToggleRow label="PP" checked={settings.movesRandomPP} onChange={(v) => updateSetting('movesRandomPP', v)} />
                  </div>
                </div>
              </SectionCard>

              {/* 6. SHOPS (RARE CANDY 10₽ & 100% RANDOM SECONDARY CLERK) & ITEMS */}
              <SectionCard
                icon={<ShoppingBag className="h-4 w-4" />}
                title="Tiendas (Poké Marts), Objetos del Suelo y Recogida"
                subtitle="Carameloraro extra a 10₽ en tiendas + segundo vendedor 100% aleatorio"
                badge={settings.shopsAddCheapRareCandies || settings.shopsSecondaryMode !== 'unchanged' ? 'Activo' : 'Original'}
                defaultOpen={true}
              >
                <ToggleRow
                  label="Añadir Carameloraro a 10₽ en las tiendas (objeto extra)"
                  hint="Agrega Carameloraro al catálogo de las tiendas principales a precio simbólico de 10₽ (ideal para subir hasta el Level Cap sin grindear horas)."
                  checked={settings.shopsAddCheapRareCandies}
                  onChange={(v) => updateSetting('shopsAddCheapRareCandies', v)}
                  tag="UPR-FVX"
                />

                <SegmentedSelect
                  label="Segundo Vendedor / Tiendas Especiales"
                  hint="Mantiene intacto el vendedor principal (Poké Balls, Pociones, etc.) y randomiza el inventario de los segundos vendedores y tiendas especiales."
                  value={settings.shopsSecondaryMode}
                  onChange={(v) => updateSetting('shopsSecondaryMode', v)}
                  options={[
                    { value: 'random_100', label: '100% Aleatorio Completo', desc: 'Cualquier objeto del juego (incluye piedras, objetos equipables, bayas, megapiedras...)' },
                    { value: 'shuffle', label: 'Barajar Existentes', desc: 'Redistribuye los objetos especiales entre distintas ciudades' },
                    { value: 'unchanged', label: 'Sin Cambios', desc: 'Tiendas secundarias originales' },
                  ]}
                />

                {settings.shopsSecondaryMode === 'random_100' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <ToggleRow
                      label="Garantizar objetos de evolución en tiendas"
                      hint="Asegura que piedras y objetos de evolución aparezcan a la venta."
                      checked={settings.shopsGuaranteeEvoItems}
                      onChange={(v) => updateSetting('shopsGuaranteeEvoItems', v)}
                    />
                    <ToggleRow
                      label="Balancear precios de objetos"
                      hint="Ajusta precios de objetos raros / Megapiedras para que sean comprables."
                      checked={settings.shopsBalancePrices}
                      onChange={(v) => updateSetting('shopsBalancePrices', v)}
                    />
                    <ToggleRow
                      label="No repetir objetos de tienda básica"
                      hint="Evita que el segundo vendedor venda Pociones o Poké Balls normales."
                      checked={settings.shopsBanRegularItems}
                      onChange={(v) => updateSetting('shopsBanRegularItems', v)}
                    />
                    <ToggleRow
                      label="Prohibir objetos rotos en tiendas (Master Ball / Ceniza Sagrada)"
                      checked={settings.shopsBanOPItems}
                      onChange={(v) => updateSetting('shopsBanOPItems', v)}
                    />
                  </div>
                )}

                <div className="border-t border-slate-800 pt-3 space-y-2.5">
                  <SegmentedSelect
                    label="Objetos del Suelo (Poké Balls y Ocultos)"
                    value={settings.fieldItemsMode}
                    onChange={(v) => updateSetting('fieldItemsMode', v)}
                    options={[
                      { value: 'random', label: 'Aleatorio Total', desc: 'Cualquier objeto válido (mantiene MTs en lugares de MTs)' },
                      { value: 'random_even', label: 'Aleatorio Equitativo', desc: 'Distribuye todos los objetos sin repetir demasiado' },
                      { value: 'shuffle', label: 'Barajar Existentes', desc: 'Intercambia los objetos originales de lugar' },
                      { value: 'unchanged', label: 'Sin Cambios' },
                    ]}
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <ToggleRow
                      label="Evitar objetos inútiles en el suelo"
                      hint="Excluye objetos basura o sin función de combate."
                      checked={settings.fieldItemsBanBad}
                      onChange={(v) => updateSetting('fieldItemsBanBad', v)}
                      disabled={settings.fieldItemsMode === 'unchanged'}
                    />
                    <ToggleRow
                      label="Randomizar habilidad Recogida (Pickup)"
                      checked={settings.pickupItemsMode === 'random'}
                      onChange={(v) => updateSetting('pickupItemsMode', v ? 'random' : 'unchanged')}
                    />
                  </div>
                </div>
              </SectionCard>

              {/* 7. STATIC POKEMON, NPC GIFTS, TRADES & TOTEMS */}
              <SectionCard
                icon={<Backpack className="h-4 w-4" />}
                title="Estáticos, Regalos de NPC, Intercambios y Dominantes"
                subtitle="Legendarios fijos, huevos/regalos de NPCs, intercambios y Totems de Alola"
                badge={settings.staticsMode !== 'unchanged' || settings.inGameTradesMode !== 'unchanged' ? 'Activo' : 'Original'}
                defaultOpen={false}
              >
                <SegmentedSelect
                  label="Pokémon Estáticos y Regalos de NPC (Huevos, Fósiles, Legendarios, Regalos)"
                  value={settings.staticsMode}
                  onChange={(v) => updateSetting('staticsMode', v)}
                  options={[
                    { value: 'swap_matching', label: 'Legendario ↔ Legendario / Normal ↔ Normal', desc: 'Mantiene legendarios en encuentros legendarios y normales en regalos de NPC' },
                    { value: 'similar_strength', label: 'Fuerza Similar (BST)', desc: 'Cambia cada estático/regalo por otro de poder parecido' },
                    { value: 'completely_random', label: '100% Aleatorio', desc: 'Cualquier Pokémon en cualquier estático o regalo de NPC' },
                    { value: 'unchanged', label: 'Sin Cambios' },
                  ]}
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <ToggleRow
                    label="Cambiar estáticos Mega por otras Megas"
                    checked={settings.staticsSwapMegas}
                    onChange={(v) => updateSetting('staticsSwapMegas', v)}
                    tag="Gen 6–7"
                  />
                  <SliderRow
                    label="Escalar Niveles de Estáticos (paso 1%)"
                    value={settings.staticsLevelModifierPct}
                    min={-50}
                    max={100}
                    step={1}
                    formatValue={(v) => `${v > 0 ? '+' : ''}${v}%`}
                    onChange={(v) => updateSetting('staticsLevelModifierPct', v)}
                  />
                </div>

                <div className="border-t border-slate-800 pt-3 space-y-2.5">
                  <SegmentedSelect
                    label="Intercambios con NPCs dentro del juego"
                    hint={
                      settings.inGameTradesMode === 'wonder_trade'
                        ? 'En Nintendo Switch (Espada/Escudo) limpia el requisito de especie, forma, género y naturaleza en field_trade.bin para que el NPC acepte CUALQUIER Pokémon y te entregue uno random. En Gen 1–7 aplica "Solo el Pokémon Recibido" porque los scripts clásicos exigen una especie fija.'
                        : undefined
                    }
                    value={settings.inGameTradesMode}
                    onChange={(v) => updateSetting('inGameTradesMode', v)}
                    options={[
                      {
                        value: 'wonder_trade',
                        label: 'Intercambio Prodigioso (Das Cualquiera · Switch)',
                        desc: 'El NPC acepta cualquier Pokémon que quieras dar y te entrega un Pokémon aleatorio',
                      },
                      { value: 'randomize_both', label: 'Randomizar Pedido y Recibido', desc: 'Cambia tanto el Pokémon que te piden como el que te entregan' },
                      { value: 'randomize_given', label: 'Solo el Pokémon Recibido', desc: 'Piden el original, te entregan uno aleatorio' },
                      { value: 'unchanged', label: 'Sin Cambios' },
                    ]}
                  />
                  {settings.inGameTradesMode !== 'unchanged' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <ToggleRow
                        label="Randomizar objetos en intercambios"
                        checked={settings.tradesRandomItems}
                        onChange={(v) => updateSetting('tradesRandomItems', v)}
                      />
                      <ToggleRow
                        label="Randomizar IVs en intercambios"
                        checked={settings.tradesRandomIVs}
                        onChange={(v) => updateSetting('tradesRandomIVs', v)}
                      />
                    </div>
                  )}
                </div>

                {(!caps || caps.hasTotems) && (
                  <div className="border-t border-slate-800 pt-3 space-y-2.5">
                    <SegmentedSelect
                      label="Pokémon Dominantes (Totems — Gen 7 Sol/Luna/USUM)"
                      value={settings.totemsMode}
                      onChange={(v) => updateSetting('totemsMode', v)}
                      options={[
                        { value: 'similar_strength', label: 'Fuerza Similar' },
                        { value: 'random', label: 'Aleatorio Total' },
                        { value: 'unchanged', label: 'Sin Cambios' },
                      ]}
                    />
                    <SliderRow
                      label="Escalar Niveles de Dominantes (paso 1%)"
                      value={settings.totemsLevelModifierPct}
                      min={-50}
                      max={100}
                      step={1}
                      formatValue={(v) => `${v > 0 ? '+' : ''}${v}%`}
                      onChange={(v) => updateSetting('totemsLevelModifierPct', v)}
                    />
                  </div>
                )}
              </SectionCard>

              {/* 8. MISC TWEAKS & QoL (UPR-FVX + SWITCH EXLAUNCH SUITE) */}
              <SectionCard
                icon={<SlidersHorizontal className="h-4 w-4" />}
                title="Misceláneos y Calidad de Vida (QoL)"
                subtitle={
                  isSwitchSelected
                    ? 'ExLaunch Switch (Área Silvestre sin tope, Shinies visibles, Bici Rotom, Repartir Exp, Ryujinx)'
                    : 'MTs infinitas, MOs olvidables, textos instantáneos, tutorial de captura, Sin EVs...'
                }
                badge="Recomendado"
                defaultOpen={true}
              >
                {(isSwitchSelected || platformMode === 'switch') && (
                  <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-3.5 space-y-3 mb-2">
                    <div className="text-xs font-extrabold text-rose-200 flex items-center gap-1.5">
                      <Gamepad2 className="h-4 w-4 text-rose-400" />
                      Ajustes Exclusivos Nintendo Switch (Espada / Escudo v1.3.2 · ExLaunch)
                    </div>
                    <SegmentedSelect
                      label="Emulador / Consola Destino (compilación de subsdk9 / main.npdm)"
                      value={settings.swshEmulatorTarget}
                      onChange={(v) => updateSetting('swshEmulatorTarget', v)}
                      options={[
                        { value: 'ryujinx', label: 'Ryujinx (PC · Recomendado)', desc: 'Usa subsdk9 y main.npdm optimizados para Ryujinx.' },
                        { value: 'eden_yuzu_switch', label: 'Eden / Yuzu / Switch (Atmosphère)', desc: 'Usa compilación estable compatible con Switch real y forks Yuzu.' },
                      ]}
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <ToggleRow
                        label="Quitar bloqueo de nivel en Área Silvestre"
                        hint="Te permite capturar Pokémon de cualquier nivel en el Área Silvestre sin necesitar medallas."
                        checked={settings.swshUncapWildAreaLevel}
                        onChange={(v) => updateSetting('swshUncapWildAreaLevel', v)}
                        tag="Switch"
                      />
                      <ToggleRow
                        label="Shinies visibles en el mapa (Overworld Shiny)"
                        hint="Los Pokémon variocolor brillan y muestran sus colores reales caminando en el mapa."
                        checked={settings.swshOverworldShiny}
                        onChange={(v) => updateSetting('swshOverworldShiny', v)}
                        tag="Switch"
                      />
                      <ToggleRow
                        label="Bici Rotom desbloqueada desde el inicio"
                        hint="Agiliza recorridos en rutas y Área Silvestre desde el minuto 1."
                        checked={settings.swshEarlyBike}
                        onChange={(v) => updateSetting('swshEarlyBike', v)}
                        tag="Switch"
                      />
                      <ToggleRow
                        label="Desactivar Repartir Exp automático"
                        hint="Solo el Pokémon que combate gana EXP (modo clásico / Hardcore Locke)."
                        checked={settings.swshDisableExpShare}
                        onChange={(v) => updateSetting('swshDisableExpShare', v)}
                        tag="Hardcore"
                      />
                      <ToggleRow
                        label="Level Cap nativo bloqueando EXP en juego"
                        hint="ExLaunch detiene la ganancia de experiencia al alcanzar el nivel del próximo Líder de Gimnasio."
                        checked={settings.swshInGameLevelCap}
                        onChange={(v) => updateSetting('swshInGameLevelCap', v)}
                        tag="Hardcore"
                      />
                      <ToggleRow
                        label="Permitir Dinamax en más entrenadores"
                        checked={settings.swshAllowDynamaxAll}
                        onChange={(v) => updateSetting('swshAllowDynamaxAll', v)}
                        tag="Switch"
                      />
                      <ToggleRow
                        label="Randomizar objetos ocultos del suelo (destellos)"
                        checked={settings.swshRandomizeHiddenItems}
                        onChange={(v) => updateSetting('swshRandomizeHiddenItems', v)}
                        tag="Switch"
                      />
                      <ToggleRow
                        label="Randomizar Discos Técnicos (TRs)"
                        checked={settings.swshRandomizeTRs}
                        onChange={(v) => updateSetting('swshRandomizeTRs', v)}
                        tag="Switch"
                      />
                      {serverStatus?.ryujinxAvailable && (
                        <ToggleRow
                          label="Instalar automáticamente en Ryujinx al terminar"
                          hint="Además de darte el .zip, copia el mod y config.toml directo en %APPDATA%\\Ryujinx."
                          checked={settings.swshAutoInstallRyujinx}
                          onChange={(v) => updateSetting('swshAutoInstallRyujinx', v)}
                          tag="1-Clic"
                        />
                      )}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <ToggleRow
                    label="Textos Instantáneos (Fastest Text)"
                    hint="Elimina la espera lenta al pasar diálogos automáticamente."
                    checked={settings.tweakFastestText}
                    onChange={(v) => updateSetting('tweakFastestText', v)}
                  />
                  <ToggleRow
                    label="MTs Infinitas (Reutilizables)"
                    hint="En Gen 1–4 las MTs ya no se rompen al usarlas, igual que en Gen 5+."
                    checked={settings.tweakReusableTMs}
                    onChange={(v) => updateSetting('tweakReusableTMs', v)}
                    tag="Gen 1–4"
                  />
                  <ToggleRow
                    label="MOs Olvidables (sin Quita-Movimientos)"
                    hint="Puedes sobrescribir Corte, Surf, Fuerza, etc. como cualquier movimiento normal."
                    checked={settings.tweakForgettableHMs}
                    onChange={(v) => updateSetting('tweakForgettableHMs', v)}
                  />
                  <ToggleRow
                    label="Randomizar Tutorial de Captura"
                    hint="Cambia el Pokémon del tutorial inicial para darle un toque divertido."
                    checked={settings.tweakRandomizeCatchingTutorial}
                    onChange={(v) => updateSetting('tweakRandomizeCatchingTutorial', v)}
                  />
                  <ToggleRow
                    label="Correr en Interiores"
                    hint="Permite usar las Deportivas dentro de edificios y cuevas."
                    checked={settings.tweakRunningShoesIndoors}
                    onChange={(v) => updateSetting('tweakRunningShoesIndoors', v)}
                  />
                  <ToggleRow
                    label="Correr desde el inicio (sin Deportivas)"
                    checked={settings.tweakRunWithoutShoes}
                    onChange={(v) => updateSetting('tweakRunWithoutShoes', v)}
                  />
                  <ToggleRow
                    label="Barras de HP y EXP más rápidas"
                    hint="Acelera la caída de barra de vida (crucial en Gen 4)."
                    checked={settings.tweakFasterHpExpBars}
                    onChange={(v) => updateSetting('tweakFasterHpExpBars', v)}
                  />
                  <ToggleRow
                    label="Eclosión Rápida de Huevos"
                    hint="Reduce drásticamente los pasos para abrir huevos."
                    checked={settings.tweakFastEggHatching}
                    onChange={(v) => updateSetting('tweakFastEggHatching', v)}
                  />
                  <ToggleRow
                    label="Quitar música/pitido de vida baja"
                    checked={settings.tweakDisableLowHpMusic}
                    onChange={(v) => updateSetting('tweakDisableLowHpMusic', v)}
                  />
                  <ToggleRow
                    label="Pokédex Nacional desde el inicio"
                    checked={settings.tweakNationalDexAtStart}
                    onChange={(v) => updateSetting('tweakNationalDexAtStart', v)}
                  />
                  <ToggleRow
                    label="Sin Ganancia de EVs (Modo Hardcore Nuzlocke)"
                    hint="Ningún Pokémon gana EVs en combate: estrategia pura sin ventaja por farmear."
                    checked={settings.tweakNoEvYields}
                    onChange={(v) => updateSetting('tweakNoEvYields', v)}
                    tag="Hardcore"
                  />
                  <ToggleRow
                    label="Actualizar Tabla de Tipos a Gen 6+"
                    hint="Ej: Acero deja de resistir Fantasma y Siniestro."
                    checked={settings.tweakUpdateTypeEffectiveness}
                    onChange={(v) => updateSetting('tweakUpdateTypeEffectiveness', v)}
                  />
                  <ToggleRow
                    label="Experiencia escalada estilo Gen 5"
                    hint="En juegos antiguos, ganar EXP contra rivales más fuertes da más EXP."
                    checked={settings.tweakBwExpPatch}
                    onChange={(v) => updateSetting('tweakBwExpPatch', v)}
                  />
                  <ToggleRow
                    label="Mundo Distorsión Rápido"
                    hint="Acelera animaciones en el Mundo Distorsión (si aplica al juego)."
                    checked={settings.tweakFastDistortionWorld}
                    onChange={(v) => updateSetting('tweakFastDistortionWorld', v)}
                  />
                </div>
              </SectionCard>

              {/* 9. FUN VISUAL & CHAOS EXTRAS (PALETTES & TYPE CHART) */}
              <SectionCard
                icon={<Palette className="h-4 w-4" />}
                title="Extras Divertidos (Paletas de Colores y Tabla de Tipos)"
                subtitle="Colores aleatorios en sprites y tabla de efectividades inversa/random"
                badge={settings.palettesMode !== 'unchanged' || settings.typeEffectivenessMode !== 'unchanged' ? 'Activo' : 'Opcional'}
                defaultOpen={false}
              >
                <SegmentedSelect
                  label="Tabla de Efectividad de Tipos"
                  value={settings.typeEffectivenessMode}
                  onChange={(v) => updateSetting('typeEffectivenessMode', v)}
                  options={[
                    { value: 'unchanged', label: 'Original', desc: 'Tabla clásica de Pokémon' },
                    { value: 'inverse', label: 'Batalla Inversa', desc: 'Lo supereficaz pasa a poco eficaz y viceversa' },
                    { value: 'random_balanced', label: 'Aleatoria Balanceada', desc: 'Nueva tabla de tipos equilibrada' },
                    { value: 'random', label: 'Aleatoria Caótica', desc: 'Efectividades e inmunidades totalmente al azar' },
                  ]}
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <ToggleRow
                    label="Randomizar Paletas de Colores de Pokémon"
                    hint="Cambia los colores visuales de los sprites (soportado en Gen 1–5)."
                    checked={settings.palettesMode === 'random'}
                    onChange={(v) => updateSetting('palettesMode', v ? 'random' : 'unchanged')}
                    tag="Gen 1–5"
                  />
                  <ToggleRow
                    label="Colores según el Tipo del Pokémon"
                    checked={settings.palettesFollowTypes}
                    onChange={(v) => updateSetting('palettesFollowTypes', v)}
                    disabled={settings.palettesMode === 'unchanged'}
                  />
                </div>
              </SectionCard>
            </div>

            {/* RESULT PANEL */}
            {output && (
              <section className="rounded-2xl border border-emerald-500/40 bg-gradient-to-b from-emerald-500/15 to-slate-900/90 p-5 space-y-4 shadow-2xl">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                      ¡Randomización Completada en {(output.elapsedMs / 1000).toFixed(2)}s!
                    </div>
                    <h2 className="text-lg font-extrabold text-white mt-0.5 break-all">
                      {output.suggestedFileName}
                    </h2>
                  </div>
                  <span className="rounded-lg bg-slate-950/80 border border-emerald-500/30 px-3 py-1 text-xs font-mono text-emerald-300">
                    Seed: {output.seed}
                  </span>
                </div>

                {output.starters.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {output.starters.map((name, idx) => (
                      <div key={idx} className="rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2.5">
                        <div className="text-[11px] text-slate-400">Inicial #{idx + 1}</div>
                        <div className="text-sm font-bold text-white">{name}</div>
                      </div>
                    ))}
                  </div>
                )}

                {output.appliedTweaks.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {output.appliedTweaks.map((tw, i) => (
                      <span
                        key={i}
                        className="rounded-full bg-violet-500/15 border border-violet-500/30 px-2.5 py-0.5 text-[11px] font-semibold text-violet-200"
                      >
                        ✓ {tw}
                      </span>
                    ))}
                  </div>
                )}

                {output.ryujinxInstalledPath && (
                  <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3.5 py-2.5 text-xs text-emerald-100">
                    <strong>✓ Instalado automáticamente en Ryujinx:</strong>{' '}
                    <span className="font-mono break-all">{output.ryujinxInstalledPath}</span> (con{' '}
                    <span className="font-mono">sdcard/config/swsh-mods-exl/config.toml</span>). ¡Ya puedes abrir el juego!
                  </div>
                )}

                {/_LayeredFS\.zip$/i.test(output.suggestedFileName) && (
                  <div className="rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-3.5 py-2.5 text-xs text-cyan-100 space-y-1">
                    <div className="font-bold">Cómo instalar este Mod 3DS (.zip) en Citra / Azahar (NO reemplaza tu ROM):</div>
                    <div>1) Abre Citra/Azahar con tu ROM base de 3DS.</div>
                    <div>2) Haz clic derecho sobre el juego → <strong>"Abrir ubicación de mods"</strong>.</div>
                    <div>3) Descomprime este <code className="font-mono">.zip</code> ahí dentro (debe quedar la carpeta <code className="font-mono">romfs/</code> adentro) y abre el juego normal.</div>
                  </div>
                )}

                {output.isSwitchMod && !output.ryujinxInstalledPath && (
                  <div className="rounded-xl border border-sky-500/35 bg-sky-500/10 px-3.5 py-2.5 text-xs text-sky-100 space-y-1">
                    <div className="font-bold">Cómo instalar este Mod Pack en Ryujinx (2 pasos):</div>
                    <div>
                      1) Descomprime el <code className="font-mono">.zip</code> y copia la carpeta del mod (con <code className="font-mono">romfs</code> y <code className="font-mono">exefs</code>) dentro de <strong>Clic derecho en el juego → Abrir directorio de mods</strong>.
                    </div>
                    <div>
                      2) Copia <code className="font-mono">sdcard/config/swsh-mods-exl/config.toml</code> en <code className="font-mono">%APPDATA%\Ryujinx\sdcard\config\swsh-mods-exl\</code> (activa los caminantes originales con combate random).
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (output.downloadUrl) window.location.href = output.downloadUrl;
                      else if (output.localRomBytes) {
                        downloadLocal(output.localRomBytes, output.suggestedFileName, 'application/octet-stream');
                      }
                    }}
                    className="flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-3 text-sm font-extrabold text-slate-950 shadow-lg transition-colors"
                  >
                    <Download className="h-4 w-4" />
                    {output.isSwitchMod
                      ? `Descargar Mod Pack Switch (${(output.sizeBytes / 1024 / 1024).toFixed(1)} MB)`
                      : `Descargar ROM (${(output.sizeBytes / 1024 / 1024).toFixed(1)} MB)`}
                  </button>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadAntiSpoilerGuide}
                      className="flex-1 flex items-center justify-center gap-1.5 rounded-xl border border-sky-500/50 bg-sky-500/15 hover:bg-sky-500/25 px-3 py-3 text-xs font-bold text-sky-200"
                    >
                      <BookOpen className="h-4 w-4" />
                      Guía Anti-Spoiler
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (output.logUrl) window.location.href = output.logUrl;
                        else
                          downloadLocal(
                            output.spoilerText,
                            `${output.suggestedFileName}_SPOILER.txt`,
                            'text/plain;charset=utf-8'
                          );
                      }}
                      className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 hover:bg-slate-800 px-3 py-3 text-xs font-bold text-slate-200"
                    >
                      <FileText className="h-4 w-4" />
                      Log .txt
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('caps')}
                      className="rounded-xl border border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 px-3 py-3 text-xs font-bold text-amber-200"
                    >
                      Caps ({output.levelCaps.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowSpoiler((s) => !s)}
                      className="rounded-xl border border-violet-500/40 bg-violet-500/15 hover:bg-violet-500/25 px-3 py-3 text-xs font-bold text-violet-200"
                    >
                      {showSpoiler ? 'Ocultar' : 'Spoiler'}
                    </button>
                  </div>
                </div>

                {showSpoiler && (
                  <pre className="max-h-72 overflow-auto rounded-xl border border-slate-800 bg-slate-950 p-3 text-[11px] font-mono text-slate-300 whitespace-pre-wrap">
                    {output.spoilerText}
                  </pre>
                )}
              </section>
            )}
          </>
        )}
      </main>

      {/* STICKY BOTTOM ACTION BAR */}
      {activeTab === 'randomizer' && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-800/90 bg-[#090d16]/95 backdrop-blur-lg">
          <div className="mx-auto max-w-4xl px-4 py-3 flex items-center gap-3">
            {busy ? (
              <div className="w-full space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-violet-300 truncate">{progress.msg}</span>
                  <span className="font-mono font-bold text-slate-300">{progress.pct}%</span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-violet-500 to-fuchsia-500 transition-all duration-300"
                    style={{ width: `${progress.pct}%` }}
                  />
                </div>
              </div>
            ) : (
              <>
                <div className="hidden sm:block min-w-0 flex-1">
                  <div className="text-xs font-bold text-slate-200 truncate">
                    {detected ? detected.gameName : 'Carga una ROM (Gen 1–7) o selecciona un Dump Switch (Gen 8)'}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    Seed: <span className="font-mono text-violet-300">{settings.seed}</span> ·{' '}
                    {isSwitchSelected
                      ? 'Motor Switch Gen 8 + ExLaunch v1.3.2'
                      : isServerUniversal
                        ? 'Motor UPR-FVX Gen 1–7'
                        : 'Modo Offline DS'}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!canRunNow}
                  onClick={handleRandomize}
                  className="w-full sm:w-auto flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 via-fuchsia-600 to-indigo-600 px-6 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-violet-600/30 disabled:opacity-40 disabled:cursor-not-allowed hover:brightness-110 active:scale-[0.99] transition-all"
                >
                  <Dices className="h-4 w-4" />
                  <span>
                    {!canRunNow
                      ? platformMode === 'switch'
                        ? 'Selecciona un Dump Switch arriba'
                        : 'Selecciona una ROM compatible arriba'
                      : (isSwitchSelected ? isSwitchEngineReady : isServerUniversal) &&
                          (Boolean(activeRoom) || sessionMode !== 'solo')
                        ? `Generar Packs para Toda la Sala (${activeRoom ? activeRoom.run.players.length : playerCount}P)`
                        : isSwitchSelected
                          ? 'Randomizar Switch (Mod Pack .zip)'
                          : 'Randomizar ROM Ahora'}
                  </span>
                </button>
              </>
            )}
          </div>
        </div>
      )}
      <HelpCenterModal
        open={helpOpen}
        activeTab={activeTab}
        onClose={() => setHelpOpen(false)}
      />
    </div>
  );
}
