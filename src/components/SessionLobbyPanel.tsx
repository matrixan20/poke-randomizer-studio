import { useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  Dices,
  Download,
  FileText,
  Globe,
  Heart,
  Link2,
  Loader2,
  Radio,
  RefreshCw,
  Shield,
  Swords,
  User,
  Users,
} from 'lucide-react';
import {
  PlayerPackInfo,
  RUN_MODE_META,
  RunMode,
  SoulLinkRun,
  shuffleSoulDualTeams,
} from '../core/universal/soullink';

export interface ActiveRoomSnapshot {
  code: string;
  run: SoulLinkRun;
  settingsCode: string;
  gameName: string;
  packs: Record<string, PlayerPackInfo>;
  packGenStatus?: { active: boolean; current: number; total: number; message: string } | null;
  onlineCount: number;
  publicUrl?: string | null;
}

export function SessionLobbyPanel({
  serverOnline,
  lanBaseUrl,
  publicUrl,
  tunnelBusy,
  onToggleTunnel,
  sessionMode,
  setSessionMode,
  playerCount,
  setPlayerCount,
  dualByTeams,
  setDualByTeams,
  distinctSeeds,
  setDistinctSeeds,
  playerNames,
  setPlayerNames,
  teamNames,
  setTeamNames,
  baseSeed,
  activeRoom,
  myPlayerName,
  setMyPlayerName,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onOpenTracker,
}: {
  serverOnline: boolean;
  lanBaseUrl: string;
  publicUrl: string | null;
  tunnelBusy: boolean;
  onToggleTunnel: () => void;
  sessionMode: 'solo' | 'dual' | 'soullink';
  setSessionMode: (m: 'solo' | 'dual' | 'soullink') => void;
  playerCount: 2 | 3 | 4;
  setPlayerCount: (n: 2 | 3 | 4) => void;
  dualByTeams: boolean;
  setDualByTeams: (v: boolean) => void;
  distinctSeeds: boolean;
  setDistinctSeeds: (v: boolean) => void;
  playerNames: string[];
  setPlayerNames: (names: string[]) => void;
  teamNames: [string, string];
  setTeamNames: (t: [string, string]) => void;
  baseSeed: string;
  activeRoom: ActiveRoomSnapshot | null;
  myPlayerName: string;
  setMyPlayerName: (n: string) => void;
  onCreateRoom: () => Promise<void>;
  onJoinRoom: (code: string, playerName: string) => Promise<void>;
  onLeaveRoom: () => void;
  onOpenTracker: () => void;
}) {
  const [joinCode, setJoinCode] = useState('');
  const [joinName, setJoinName] = useState(myPlayerName || '');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const effectiveRunMode: RunMode =
    sessionMode === 'solo'
      ? 'solo'
      : sessionMode === 'soullink'
        ? 'soullink'
        : playerCount === 4 && dualByTeams
          ? 'souldual_teams'
          : 'dual';

  const shareOrigin = publicUrl || lanBaseUrl || window.location.origin;

  const handleRerollTeams = () => {
    const res = shuffleSoulDualTeams(playerNames, baseSeed, distinctSeeds, teamNames);
    setPlayerNames(res.shuffledNames);
  };

  const copyLink = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore
    }
  };

  const packsList = activeRoom ? Object.values(activeRoom.packs || {}) : [];
  const matchedMyPack =
    activeRoom && myPlayerName
      ? packsList.find((p) => p.playerName.toLowerCase() === myPlayerName.toLowerCase()) || null
      : null;

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-bold uppercase tracking-wider text-violet-400">
            Paso 2 · Modalidad de Partida &amp; Servidor Central
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Elige si jugarás Solo, Dualocke o SoulLink desde el inicio. En multijugador el servidor reparte las ROMs, Guías y logs a cada jugador y mantiene la sala viva.
          </p>
        </div>

        {activeRoom && (
          <div className="flex items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 border border-emerald-500/40 px-3 py-1 text-xs font-extrabold text-emerald-200">
              <Radio className="h-3.5 w-3.5 animate-pulse" />
              Sala {activeRoom.code} · {activeRoom.onlineCount || 1} online
            </span>
            <button
              type="button"
              onClick={onLeaveRoom}
              className="rounded-lg border border-slate-700 bg-slate-950 hover:bg-slate-800 px-2 py-1 text-[11px] font-bold text-slate-400"
            >
              Salir
            </button>
          </div>
        )}
      </div>

      {/* MODE SELECTOR (3 clear cards) */}
      {!activeRoom && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {(
            [
              {
                id: 'solo',
                title: 'Solo Locke',
                badge: '1 Jugador',
                desc: 'Randomizer directo para ti solo, con Guía Anti-Spoiler y Level Caps.',
                icon: <User className="h-4 w-4" />,
              },
              {
                id: 'dual',
                title: 'Dualocke',
                badge: '2–4P · FFA o 2v2',
                desc: 'Competitivo con Duals y ruleta. Con 4P puedes jugar Todos vs Todos o SoulDual por equipos.',
                icon: <Swords className="h-4 w-4" />,
              },
              {
                id: 'soullink',
                title: 'SoulLink',
                badge: '2–4P · Cooperativo',
                desc: 'Grupo unido con muertes en cadena, combate "a la par" y capturas sincronizadas.',
                icon: <Link2 className="h-4 w-4" />,
              },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setSessionMode(m.id)}
              className={`rounded-xl border p-3 text-left transition-all space-y-1 ${
                sessionMode === m.id
                  ? 'border-violet-400 bg-violet-500/15 shadow-lg shadow-violet-500/10'
                  : 'border-slate-800 bg-slate-950/70 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-white">
                  <span className="text-violet-300">{m.icon}</span>
                  {m.title}
                </span>
                <span className="rounded-full bg-slate-900 border border-slate-700 px-2 py-0.5 text-[10px] font-bold text-slate-300">
                  {m.badge}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">{m.desc}</p>
            </button>
          ))}
        </div>
      )}

      {/* MULTIPLAYER LOBBY CONFIG (before creating room) */}
      {!activeRoom && sessionMode !== 'solo' && (
        <div className="rounded-xl border border-violet-500/30 bg-slate-950/80 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-violet-300" />
              <span className="text-xs font-extrabold text-white">
                Configuración de Sala ({RUN_MODE_META[effectiveRunMode].label})
              </span>
            </div>

            {/* Player count selector */}
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-slate-400 font-semibold">Jugadores:</span>
              {([2, 3, 4] as const).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setPlayerCount(n)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-bold border ${
                    playerCount === n
                      ? 'border-violet-400 bg-violet-500/25 text-white'
                      : 'border-slate-700 bg-slate-900 text-slate-400'
                  }`}
                >
                  {n}P
                </button>
              ))}
            </div>
          </div>

          {/* 4P Dualocke: FFA vs 2v2 Teams + Reroll! */}
          {sessionMode === 'dual' && playerCount === 4 && (
            <div className="rounded-xl border border-fuchsia-500/30 bg-fuchsia-500/10 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-fuchsia-200">
                  ¿4 Jugadores en Dualocke: Todos contra Todos o Por Equipos (SoulDual 2v2)?
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setDualByTeams(false)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border ${
                      !dualByTeams
                        ? 'border-amber-400 bg-amber-500/25 text-white'
                        : 'border-slate-700 bg-slate-900 text-slate-400'
                    }`}
                  >
                    Todos vs Todos
                  </button>
                  <button
                    type="button"
                    onClick={() => setDualByTeams(true)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border ${
                      dualByTeams
                        ? 'border-fuchsia-400 bg-fuchsia-500/30 text-white'
                        : 'border-slate-700 bg-slate-900 text-slate-400'
                    }`}
                  >
                    Por Equipos 2v2 (SoulDual)
                  </button>
                </div>
              </div>

              {dualByTeams && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="rounded-lg border border-violet-500/40 bg-slate-950/80 p-2.5 space-y-1.5">
                      <input
                        value={teamNames[0]}
                        onChange={(e) => setTeamNames([e.target.value, teamNames[1]])}
                        className="w-full bg-transparent text-xs font-extrabold text-violet-300 outline-none border-b border-slate-800 pb-1"
                      />
                      <div className="text-xs text-white font-semibold">
                        🔗 {playerNames[0] || 'Jugador 1'} + {playerNames[1] || 'Jugador 2'}
                      </div>
                    </div>
                    <div className="rounded-lg border border-amber-500/40 bg-slate-950/80 p-2.5 space-y-1.5">
                      <input
                        value={teamNames[1]}
                        onChange={(e) => setTeamNames([teamNames[0], e.target.value])}
                        className="w-full bg-transparent text-xs font-extrabold text-amber-300 outline-none border-b border-slate-800 pb-1"
                      />
                      <div className="text-xs text-white font-semibold">
                        🔗 {playerNames[2] || 'Jugador 3'} + {playerNames[3] || 'Jugador 4'}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-300 inline-flex items-center gap-1">
                      <Shield className="h-3.5 w-3.5 text-fuchsia-300 shrink-0" />
                      1 solo servidor central con 2 canales privados (Equipo A y Equipo B aislados) + Dual global.
                    </span>
                    <button
                      type="button"
                      onClick={handleRerollTeams}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-fuchsia-600 hover:bg-fuchsia-500 px-3 py-1.5 text-xs font-extrabold text-white shadow"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Reroll Equipos al Azar
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {/* Player Name Inputs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {Array.from({ length: playerCount }).map((_, idx) => (
              <div key={idx} className="space-y-0.5">
                <label className="text-[10px] font-bold uppercase text-slate-400">
                  Jugador {idx + 1}
                  {effectiveRunMode === 'souldual_teams'
                    ? idx < 2
                      ? ` · ${teamNames[0]}`
                      : ` · ${teamNames[1]}`
                    : ''}
                </label>
                <input
                  value={playerNames[idx] || ''}
                  onChange={(e) => {
                    const copy = [...playerNames];
                    copy[idx] = e.target.value;
                    setPlayerNames(copy);
                  }}
                  placeholder={`Jugador ${idx + 1}`}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-white outline-none focus:border-violet-400"
                />
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-800">
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={distinctSeeds}
                onChange={(e) => setDistinctSeeds(e.target.checked)}
              />
              <span>
                <strong>Semilla única por jugador</strong> (mismas reglas del Randomizer, ROM diferente para cada uno)
              </span>
            </label>

            {serverOnline ? (
              <button
                type="button"
                disabled={creating}
                onClick={async () => {
                  setCreating(true);
                  try {
                    await onCreateRoom();
                  } finally {
                    setCreating(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2 text-xs font-extrabold text-slate-950 shadow disabled:opacity-50"
              >
                {creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Radio className="h-3.5 w-3.5" />}
                <span>Crear Sala de Partida</span>
              </button>
            ) : (
              <span className="text-[11px] text-amber-300 font-semibold">
                Abre Iniciar_PokeRandomizer.bat en tu PC para hospedar la Sala Multijugador.
              </span>
            )}
          </div>
        </div>
      )}

      {/* QUICK JOIN EXISTING ROOM (when not yet inside a room and server is online) */}
      {!activeRoom && serverOnline && (
        <div className="flex flex-wrap items-center gap-2 text-xs pt-1 border-t border-slate-800/80">
          <span className="text-slate-400 font-semibold">¿Ya tienen sala creada?</span>
          <input
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            placeholder="Código SL-XXXX"
            className="w-32 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-mono uppercase text-white outline-none focus:border-violet-400"
          />
          <input
            value={joinName}
            onChange={(e) => setJoinName(e.target.value)}
            placeholder="Tu nombre"
            className="w-32 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white outline-none focus:border-violet-400"
          />
          <button
            type="button"
            disabled={!joinCode.trim()}
            onClick={() => onJoinRoom(joinCode.trim(), joinName.trim())}
            className="rounded-lg border border-violet-500/40 bg-violet-500/15 hover:bg-violet-500/25 px-3 py-1.5 text-xs font-bold text-violet-200 disabled:opacity-40"
          >
            Unirme a Sala
          </button>
        </div>
      )}

      {/* ACTIVE ROOM PANEL: Online Tunnel + Invite Links + Per-Player Pack Downloads! */}
      {activeRoom && (
        <div className="rounded-xl border border-emerald-500/35 bg-slate-950/90 p-4 space-y-3.5">
          {/* Top row: Mode info + 1-click Online Mode Tunnel + Go to Tracker */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-extrabold text-white">
                {activeRoom.run.name} ·{' '}
                <span className="text-violet-300">{RUN_MODE_META[activeRoom.run.mode].label}</span>
              </div>
              <div className="text-[11px] text-slate-400">
                {activeRoom.run.distinctSeeds
                  ? 'Mismas reglas del Randomizer · Semilla individual por jugador'
                  : 'Mismas reglas + Misma semilla para todos'}
                {activeRoom.gameName ? ` · Juego: ${activeRoom.gameName}` : ''}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {serverOnline && (
                <button
                  type="button"
                  disabled={tunnelBusy}
                  onClick={onToggleTunnel}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-all ${
                    publicUrl
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                      : 'border-cyan-500/40 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25'
                  }`}
                >
                  {tunnelBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Globe className="h-3.5 w-3.5" />
                  )}
                  <span>{publicUrl ? 'Online Activo (Apagar)' : 'Activar Modo Online (Internet)'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onOpenTracker}
                className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 px-3 py-1.5 text-xs font-extrabold text-white"
              >
                <Heart className="h-3.5 w-3.5" />
                <span>Abrir Sala en Vivo</span>
              </button>
            </div>
          </div>

          {publicUrl && (
            <div className="rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-3 py-2 text-[11px] text-cyan-100 flex flex-wrap items-center justify-between gap-2">
              <span>
                🌐 <strong>Túnel Público Activo:</strong> tus amigos desde otras casas pueden entrar directo con los links de abajo (sin abrir puertos).
              </span>
              <span className="font-mono text-white select-all">{publicUrl}</span>
            </div>
          )}

          {/* Live Pack Generation Progress (visible to ALL connected friends via SSE!) */}
          {activeRoom.packGenStatus?.active && (
            <div className="rounded-xl border border-violet-500/40 bg-violet-500/15 p-3 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold text-violet-200">
                <span className="inline-flex items-center gap-1.5">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  {activeRoom.packGenStatus.message}
                </span>
                <span className="font-mono">
                  {activeRoom.packGenStatus.current}/{activeRoom.packGenStatus.total}
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-900 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-violet-500 to-fuchsia-500 transition-all"
                  style={{
                    width: `${Math.round(
                      (activeRoom.packGenStatus.current / Math.max(1, activeRoom.packGenStatus.total)) * 100
                    )}%`,
                  }}
                />
              </div>
            </div>
          )}

          {/* Highlighted Personal Pack if current user matches a player! */}
          {matchedMyPack && (
            <div className="rounded-xl border-2 border-emerald-400/60 bg-emerald-500/10 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-black uppercase text-emerald-300">
                    📦 Tu Pack Personal Listo — {matchedMyPack.playerName}
                    {activeRoom.run.mode === 'souldual_teams' ? ` (${matchedMyPack.teamName})` : ''}
                  </div>
                  <div className="text-[11px] text-slate-300 font-mono">
                    Seed: {matchedMyPack.seed} · {(matchedMyPack.sizeBytes / 1024 / 1024).toFixed(1)} MB
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <a
                    href={matchedMyPack.romUrl}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3 py-1.5 text-xs font-extrabold text-slate-950"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Mi ROM
                  </a>
                  {matchedMyPack.guideUrl && (
                    <a
                      href={matchedMyPack.guideUrl}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/50 bg-sky-500/15 hover:bg-sky-500/25 px-3 py-1.5 text-xs font-bold text-sky-200"
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                      Mi Guía HTML
                    </a>
                  )}
                  {matchedMyPack.logUrl && (
                    <a
                      href={matchedMyPack.logUrl}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-200"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      Mi .txt
                    </a>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Player Cards: Invite Links + Individual Pack Downloads */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {activeRoom.run.players.map((p) => {
              const pack = activeRoom.packs?.[p.id];
              const inviteUrl = `${shareOrigin}/?room=${encodeURIComponent(activeRoom.code)}&player=${encodeURIComponent(p.name)}`;
              const isMe = myPlayerName.toLowerCase() === p.name.toLowerCase();
              return (
                <div
                  key={p.id}
                  className={`rounded-xl border p-3 space-y-2 ${
                    isMe ? 'border-violet-400/60 bg-violet-500/10' : 'border-slate-800 bg-slate-900/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: p.color }}
                      />
                      <span className="text-xs font-extrabold text-white truncate">{p.name}</span>
                      {activeRoom.run.mode === 'souldual_teams' && (
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-fuchsia-300">
                          {p.teamName}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      {!isMe && (
                        <button
                          type="button"
                          onClick={() => setMyPlayerName(p.name)}
                          className="rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 text-[10px] font-bold text-slate-300 hover:text-white"
                        >
                          Soy yo
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => copyLink(p.id, inviteUrl)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 hover:border-violet-400 px-2 py-1 text-[10px] font-bold text-violet-200"
                      >
                        {copiedId === p.id ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                        {copiedId === p.id ? 'Copiado' : 'Link'}
                      </button>
                    </div>
                  </div>

                  <div className="text-[10px] font-mono text-slate-400 truncate">
                    Seed: {p.playerSeed || activeRoom.run.seed}
                  </div>

                  {pack ? (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <a
                        href={pack.romUrl}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 border border-emerald-500/40 hover:bg-emerald-500/30 px-2.5 py-1 text-[11px] font-bold text-emerald-200"
                      >
                        <Download className="h-3 w-3" />
                        ROM ({(pack.sizeBytes / 1024 / 1024).toFixed(0)} MB)
                      </a>
                      {pack.guideUrl && (
                        <a
                          href={pack.guideUrl}
                          className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-500/15 hover:bg-sky-500/25 px-2 py-1 text-[11px] font-bold text-sky-200"
                        >
                          <BookOpen className="h-3 w-3" />
                          Guía
                        </a>
                      )}
                      {pack.logUrl && (
                        <a
                          href={pack.logUrl}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 hover:bg-slate-800 px-2 py-1 text-[11px] font-bold text-slate-300"
                        >
                          <FileText className="h-3 w-3" />
                          .txt
                        </a>
                      )}
                    </div>
                  ) : (
                    <div className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                      <Dices className="h-3 w-3" />
                      <span>Configura las reglas abajo y pulsa "Generar Packs de la Sala"</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
