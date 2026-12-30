import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  FolderSearch,
  HardDrive,
  Radio,
  RefreshCw,
  Skull,
  Square,
  Swords,
  Upload,
} from 'lucide-react';
import { parsePokemonSaveFile } from '../core/universal/saveParser';
import { ShowdownMon, createEmptyMon } from '../core/universal/showdown';
import {
  LivePartyMon,
  LivePlayerTelemetry,
  LockePlayer,
  SoulLinkRun,
} from '../core/universal/soullink';

interface DiscoveredSave {
  path: string;
  name: string;
  emulator: string;
  sizeBytes: number;
  mtimeMs: number;
}

interface FileSystemFileHandleLike {
  name: string;
  getFile(): Promise<File>;
}

declare global {
  interface Window {
    showOpenFilePicker?: (opts?: {
      multiple?: boolean;
      types?: { description: string; accept: Record<string, string[]> }[];
    }) => Promise<FileSystemFileHandleLike[]>;
  }
}

export function LiveSaveSyncPanel({
  activeRun,
  activePlayer,
  visiblePlayers,
  currentCap,
  roomCode,
  serverOnline,
  liveTelemetryByPlayer,
  watchedSavePaths,
  onTelemetryParsedLocal,
  onApplyFaintChainDeath,
  onSendPartyToShowdown,
}: {
  activeRun: SoulLinkRun;
  activePlayer: LockePlayer;
  visiblePlayers: LockePlayer[];
  currentCap: { leader: string; cap: number } | null;
  roomCode: string;
  serverOnline: boolean;
  liveTelemetryByPlayer: Record<string, LivePlayerTelemetry>;
  watchedSavePaths: Record<string, string>;
  onTelemetryParsedLocal: (telemetry: LivePlayerTelemetry) => void;
  onApplyFaintChainDeath: (playerId: string, species: string) => void;
  onSendPartyToShowdown: (team: ShowdownMon[]) => void;
}) {
  // Browser-side File System Access API live auto-watcher (works for Host AND friends in Chrome/Edge!)
  const [browserWatching, setBrowserWatching] = useState(false);
  const [browserFileName, setBrowserFileName] = useState('');
  const [lastSyncText, setLastSyncText] = useState('');
  const [syncError, setSyncError] = useState<string | null>(null);
  const fileHandleRef = useRef<FileSystemFileHandleLike | null>(null);
  const lastMtimeRef = useRef<number>(0);
  const pollTimerRef = useRef<number | null>(null);

  // Host PC server-side save discovery & watcher
  const [discovered, setDiscovered] = useState<DiscoveredSave[]>([]);
  const [discoverOpen, setDiscoverOpen] = useState(false);
  const [discoverBusy, setDiscoverBusy] = useState(false);
  const [manualPath, setManualPath] = useState('');

  const supportsFilePicker = typeof window !== 'undefined' && typeof window.showOpenFilePicker === 'function';

  const processSaveFile = async (
    file: File,
    source: 'browser_watcher' | 'manual_sav'
  ): Promise<void> => {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const parsed = parsePokemonSaveFile(bytes);
    if (parsed.party.length === 0) {
      throw new Error('No se encontraron Pokémon activos en el equipo de esa partida.');
    }
    const party: LivePartyMon[] = parsed.party.map((m) => ({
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

    const telemetry: LivePlayerTelemetry = {
      playerId: activePlayer.id,
      playerName: activePlayer.name,
      teamId: activePlayer.teamId,
      gameLabel: parsed.gameLabel,
      fileName: file.name,
      party,
      updatedAt: Date.now(),
      source,
    };

    if (roomCode && serverOnline) {
      const resp = await fetch(`/api/coop/${encodeURIComponent(roomCode)}/telemetry`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerId: activePlayer.id,
          playerName: activePlayer.name,
          gameLabel: parsed.gameLabel,
          fileName: file.name,
          party,
          source,
          syncRun: true,
        }),
      });
      if (!resp.ok) {
        const d = await resp.json().catch(() => ({}));
        throw new Error(d.error || 'Error enviando telemetría al servidor.');
      }
    } else {
      onTelemetryParsedLocal(telemetry);
    }

    setLastSyncText(new Date().toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    setSyncError(null);
  };

  const stopBrowserWatcher = () => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    fileHandleRef.current = null;
    lastMtimeRef.current = 0;
    setBrowserWatching(false);
    setBrowserFileName('');
  };

  useEffect(() => {
    return () => {
      if (pollTimerRef.current !== null) window.clearInterval(pollTimerRef.current);
    };
  }, []);

  const startBrowserWatcher = async () => {
    if (!window.showOpenFilePicker) return;
    setSyncError(null);
    try {
      const [handle] = await window.showOpenFilePicker({
        multiple: false,
        types: [
          {
            description: 'Partida Pokémon (.sav, .dsv, main)',
            accept: { 'application/octet-stream': ['.sav', '.dsv'] },
          },
        ],
      });
      if (!handle) return;
      stopBrowserWatcher();
      fileHandleRef.current = handle;
      setBrowserFileName(handle.name);

      const initialFile = await handle.getFile();
      lastMtimeRef.current = initialFile.lastModified;
      await processSaveFile(initialFile, 'browser_watcher');
      setBrowserWatching(true);

      // Lightweight 2s mtime check: only re-reads & parses when emulator actually saves!
      pollTimerRef.current = window.setInterval(async () => {
        const h = fileHandleRef.current;
        if (!h) return;
        try {
          const f = await h.getFile();
          if (f.lastModified !== lastMtimeRef.current) {
            lastMtimeRef.current = f.lastModified;
            await processSaveFile(f, 'browser_watcher');
          }
        } catch (err) {
          setSyncError(err instanceof Error ? err.message : 'Error releyendo el .sav');
        }
      }, 2000);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setSyncError(err instanceof Error ? err.message : 'No se pudo conectar el archivo .sav.');
    }
  };

  const handleDiscoverSaves = async () => {
    setDiscoverBusy(true);
    setDiscoverOpen(true);
    setSyncError(null);
    try {
      const resp = await fetch('/api/saves/discover');
      const data = await resp.json();
      setDiscovered(data.saves || []);
    } catch {
      setSyncError('No se pudo escanear las carpetas del servidor.');
    } finally {
      setDiscoverBusy(false);
    }
  };

  const handleStartServerWatch = async (filePath: string) => {
    if (!roomCode || !filePath.trim()) return;
    setSyncError(null);
    try {
      const resp = await fetch(`/api/coop/${encodeURIComponent(roomCode)}/watch-save`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerId: activePlayer.id, filePath: filePath.trim() }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'No se pudo vigilar ese archivo');
      setDiscoverOpen(false);
      setLastSyncText(new Date().toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Error activando vigilante del servidor');
    }
  };

  const handleStopServerWatch = async () => {
    if (!roomCode) return;
    await fetch(`/api/coop/${encodeURIComponent(roomCode)}/unwatch-save`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ playerId: activePlayer.id }),
    });
  };

  const myServerWatchedPath = watchedSavePaths[activePlayer.id] || '';
  const visibleTelemetries = visiblePlayers
    .map((p) => ({ player: p, tel: liveTelemetryByPlayer[p.id] }))
    .filter((x): x is { player: LockePlayer; tel: LivePlayerTelemetry } => Boolean(x.tel && x.tel.party.length > 0));

  // Detect any fainted (0 HP) Pokemon across visible players whose route isn't already marked dead
  const faintAlerts: { player: LockePlayer; mon: LivePartyMon }[] = [];
  for (const { player, tel } of visibleTelemetries) {
    for (const mon of tel.party) {
      if (mon.fainted) {
        faintAlerts.push({ player, mon });
      }
    }
  }

  return (
    <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/5 p-3.5 space-y-3">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Activity className={`h-4 w-4 ${browserWatching || myServerWatchedPath ? 'text-emerald-400 animate-pulse' : 'text-emerald-300'}`} />
          <div>
            <div className="text-xs font-extrabold text-white">
              Auto-Sync de Partida en Vivo (.sav / .dsv / 3DS main) — {activePlayer.name}
            </div>
            <div className="text-[11px] text-slate-400">
              Ideal para <strong>melonDS, mGBA y Azahar</strong>: cada vez que guardas en el juego, actualiza tu equipo, niveles, PS y bajas a 0 PS solo.
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {supportsFilePicker ? (
            browserWatching ? (
              <button
                type="button"
                onClick={stopBrowserWatcher}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/50 bg-rose-500/15 hover:bg-rose-500/25 px-2.5 py-1.5 text-xs font-bold text-rose-200"
              >
                <Square className="h-3 w-3 fill-current" />
                Detener ({browserFileName})
              </button>
            ) : (
              <button
                type="button"
                onClick={startBrowserWatcher}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3 py-1.5 text-xs font-extrabold text-slate-950 shadow"
              >
                <Radio className="h-3.5 w-3.5" />
                Conectar mi .sav en Vivo
              </button>
            )
          ) : (
            <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3 py-1.5 text-xs font-extrabold text-slate-950">
              <Upload className="h-3.5 w-3.5" />
              Leer .sav ahora
              <input
                type="file"
                accept=".sav,.dsv,*"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    try {
                      await processSaveFile(f, 'manual_sav');
                    } catch (err) {
                      setSyncError(err instanceof Error ? err.message : 'Error leyendo .sav');
                    }
                  }
                  e.target.value = '';
                }}
              />
            </label>
          )}

          {serverOnline && roomCode && (
            myServerWatchedPath ? (
              <button
                type="button"
                onClick={handleStopServerWatch}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-500/50 bg-amber-500/15 px-2.5 py-1.5 text-xs font-bold text-amber-200"
                title={myServerWatchedPath}
              >
                <HardDrive className="h-3.5 w-3.5" />
                Detener PC Host
              </button>
            ) : (
              <button
                type="button"
                onClick={handleDiscoverSaves}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 hover:border-emerald-400 px-2.5 py-1.5 text-xs font-bold text-slate-200"
              >
                <FolderSearch className="h-3.5 w-3.5 text-emerald-300" />
                Buscar saves PC
              </button>
            )
          )}
        </div>
      </div>

      {/* Active watcher status line */}
      {(browserWatching || myServerWatchedPath) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/35 bg-slate-950/80 px-3 py-1.5 text-[11px] text-emerald-200">
          <span>
            🟢 <strong>Vigilando en vivo:</strong>{' '}
            <span className="font-mono text-white">{browserFileName || myServerWatchedPath}</span>
          </span>
          {lastSyncText && <span className="text-slate-400">Última lectura: {lastSyncText}</span>}
        </div>
      )}

      {syncError && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          {syncError}
        </div>
      )}

      {/* Host PC Discovered Saves Picker */}
      {discoverOpen && serverOnline && roomCode && (
        <div className="rounded-xl border border-slate-800 bg-slate-950/90 p-3 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-emerald-300">
              Saves detectados en este PC (melonDS · Azahar · Descargas)
            </span>
            <button
              type="button"
              onClick={handleDiscoverSaves}
              className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white"
            >
              <RefreshCw className={`h-3 w-3 ${discoverBusy ? 'animate-spin' : ''}`} /> Refrescar
            </button>
          </div>
          {discovered.length > 0 ? (
            <div className="max-h-40 overflow-auto space-y-1">
              {discovered.map((s) => (
                <div
                  key={s.path}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-1.5 text-[11px]"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-white truncate">
                      {s.name}{' '}
                      <span className="text-emerald-300 font-normal">({s.emulator})</span>
                    </div>
                    <div className="text-[10px] font-mono text-slate-400 truncate">{s.path}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleStartServerWatch(s.path)}
                    className="shrink-0 rounded-md bg-emerald-600 hover:bg-emerald-500 px-2.5 py-1 font-bold text-white"
                  >
                    Vigilar
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-[11px] text-slate-400">
              No se encontraron `.sav`/`.dsv` recientes automáticamente. Puedes pegar la ruta abajo o usar "Conectar mi .sav en Vivo".
            </div>
          )}
          <div className="flex gap-1.5 pt-1">
            <input
              value={manualPath}
              onChange={(e) => setManualPath(e.target.value)}
              placeholder="O pega ruta exacta: C:\...\Pokemon_Platinum.sav"
              className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-mono text-white outline-none"
            />
            <button
              type="button"
              disabled={!manualPath.trim()}
              onClick={() => handleStartServerWatch(manualPath)}
              className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1 text-xs font-bold text-white disabled:opacity-40"
            >
              Vigilar ruta
            </button>
          </div>
        </div>
      )}

      {/* AUTOMATIC 0-HP FAINT ALERT BANNER */}
      {faintAlerts.length > 0 && (
        <div className="rounded-xl border-2 border-rose-500/70 bg-rose-500/15 p-3 space-y-2">
          <div className="flex items-center gap-2 text-xs font-black uppercase text-rose-200">
            <Skull className="h-4 w-4 text-rose-400 shrink-0" />
            <span>¡Detectado Pokémon con 0 PS al guardar partida!</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {faintAlerts.map(({ player, mon }, idx) => (
              <div
                key={`${player.id}_${mon.species}_${idx}`}
                className="flex items-center gap-2 rounded-lg border border-rose-500/40 bg-slate-950/80 px-2.5 py-1.5 text-xs"
              >
                <span className="font-bold text-white">
                  💀 {mon.nickname || mon.species} ({player.name}) · 0/{mon.maxHp} PS
                </span>
                <button
                  type="button"
                  onClick={() => onApplyFaintChainDeath(player.id, mon.species)}
                  className="rounded bg-rose-600 hover:bg-rose-500 px-2 py-0.5 text-[11px] font-extrabold text-white"
                >
                  {activeRun.mode === 'soullink' || activeRun.mode === 'souldual_teams'
                    ? 'Aplicar Muerte en Cadena'
                    : 'Marcar Caído'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* LIVE PARTY HUD CARDS (with Real HP Bars + Cap Alerts) */}
      {visibleTelemetries.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
          {visibleTelemetries.map(({ player, tel }) => (
            <div
              key={player.id}
              className="rounded-xl border border-slate-800 bg-slate-950/85 p-3 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: player.color }}
                  />
                  <span className="text-xs font-extrabold text-white truncate">
                    Equipo en Vivo — {player.name}
                  </span>
                  <span className="text-[10px] text-slate-400 truncate">
                    ({new Date(tel.updatedAt).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const sdTeam: ShowdownMon[] = tel.party.slice(0, 6).map((m) => {
                      const sm = createEmptyMon(m.species, m.level);
                      sm.nickname = m.nickname;
                      if (m.ability) sm.ability = m.ability;
                      if (m.item) sm.item = m.item;
                      if (m.nature) sm.nature = m.nature;
                      sm.moves = [m.moves[0] || '', m.moves[1] || '', m.moves[2] || '', m.moves[3] || ''];
                      return sm;
                    });
                    onSendPartyToShowdown(sdTeam);
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-fuchsia-500/40 bg-fuchsia-500/15 hover:bg-fuchsia-500/25 px-2 py-0.5 text-[10px] font-bold text-fuchsia-200"
                >
                  <Swords className="h-3 w-3" /> Showdown
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {tel.party.map((mon, idx) => {
                  const hasHp = mon.maxHp !== undefined && mon.maxHp > 0 && mon.curHp !== undefined;
                  const hpPct = hasHp ? Math.round((mon.curHp! / mon.maxHp!) * 100) : 100;
                  const overCap = currentCap && mon.level > currentCap.cap;
                  const barColor =
                    mon.fainted || hpPct <= 0
                      ? '#f43f5e'
                      : hpPct <= 20
                        ? '#ef4444'
                        : hpPct <= 50
                          ? '#f59e0b'
                          : '#10b981';

                  return (
                    <div
                      key={`${mon.species}_${idx}`}
                      className={`rounded-lg border px-2.5 py-2 space-y-1 ${
                        mon.fainted
                          ? 'border-rose-500/60 bg-rose-950/35'
                          : overCap
                            ? 'border-amber-500/60 bg-amber-950/20'
                            : 'border-slate-800 bg-slate-900/75'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 text-xs">
                        <span className="font-extrabold text-white truncate">
                          {mon.fainted ? '💀 ' : ''}
                          {mon.nickname ? `${mon.nickname} (${mon.species})` : mon.species}
                        </span>
                        <span
                          className={`shrink-0 font-mono text-[11px] font-bold ${
                            overCap ? 'text-rose-300' : 'text-amber-300'
                          }`}
                        >
                          Nv.{mon.level}
                          {overCap ? ' ⚠️' : ''}
                        </span>
                      </div>

                      {hasHp && (
                        <div className="space-y-0.5">
                          <div className="h-1.5 w-full rounded-full bg-slate-950 overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{ width: `${Math.max(0, Math.min(100, hpPct))}%`, backgroundColor: barColor }}
                            />
                          </div>
                          <div className="flex items-center justify-between text-[10px] text-slate-400">
                            <span className="truncate">{mon.ability || mon.item || '—'}</span>
                            <span className={`font-mono font-bold ${mon.fainted ? 'text-rose-300' : 'text-slate-300'}`}>
                              {mon.curHp}/{mon.maxHp} PS
                            </span>
                          </div>
                        </div>
                      )}

                      {overCap && (
                        <div className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-300">
                          <AlertTriangle className="h-3 w-3" /> Sobre Cap ({currentCap.cap})
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
