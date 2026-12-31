import { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  Copy,
  Dices,
  Download,
  FileText,
  FolderOpen,
  Globe,
  Heart,
  Link2,
  Loader2,
  Radio,
  RefreshCw,
  Shield,
  Swords,
  User,
  UserCheck,
  Users,
  Zap,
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
  tunnelProvider?: string | null;
}

export function SessionLobbyPanel({
  serverOnline,
  lanBaseUrl,
  vpnUrls,
  publicUrl,
  tunnelProvider,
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
  onClaimPlayerName,
  onLeaveRoom,
  onOpenTracker,
}: {
  serverOnline: boolean;
  lanBaseUrl: string;
  vpnUrls?: { label: string; url: string }[];
  publicUrl: string | null;
  tunnelProvider?: string | null;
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
  onClaimPlayerName: (name: string, playerId?: string) => Promise<void>;
  onLeaveRoom: () => void;
  onOpenTracker: () => void;
}) {
  const [joinCode, setJoinCode] = useState('');
  const [joinName, setJoinName] = useState('');
  const [claimNameInput, setClaimNameInput] = useState('');
  const [claimSlotId, setClaimSlotId] = useState('');
  const [claiming, setClaiming] = useState(false);
  const [showCustomOtherNames, setShowCustomOtherNames] = useState(false);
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

  const primaryVpn = vpnUrls && vpnUrls.length > 0 ? vpnUrls[0] : null;
  const shareOrigin = publicUrl || primaryVpn?.url || lanBaseUrl || window.location.origin;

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
      ? packsList.find((p) => p.playerName.toLowerCase() === myPlayerName.toLowerCase() && Boolean(p.romUrl)) || null
      : null;
  const isPrivateDualRoom =
    activeRoom?.run.mode === 'dual' || activeRoom?.run.mode === 'souldual_teams';
  const myPlayerObj = activeRoom && myPlayerName
    ? activeRoom.run.players.find((p) => p.name.toLowerCase() === myPlayerName.toLowerCase()) || null
    : null;

  const hasLayeredFs3dsPack = packsList.some((p) => /_LayeredFS\.zip$/i.test(p.romFileName || ''));
  const needsSelfName =
    Boolean(activeRoom) &&
    (!myPlayerName ||
      /^(jugador\s*\d+|cupo libre)$/i.test(myPlayerName.trim()) ||
      !activeRoom?.run.players.some((p) => p.name.toLowerCase() === myPlayerName.toLowerCase()));

  const universalRoomUrl = activeRoom
    ? `${shareOrigin}/?room=${encodeURIComponent(activeRoom.code)}`
    : '';

  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-bold uppercase tracking-wider text-violet-400">
            Paso 2 · Modalidad de Partida &amp; Servidor Central
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Elige Solo, Dualocke o SoulLink. En multijugador creas la sala, compartes 1 link y cada amigo pone su nombre al entrar.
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

            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-slate-400 font-semibold">Cupos:</span>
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
                      1 servidor central con canales privados por equipo + Dual global.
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

          {/* Simplified Host Name + Optional Pre-fill of other players (friends name themselves on join!) */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-end gap-2">
              <div className="flex-1 min-w-[180px] space-y-0.5">
                <label className="text-[10px] font-bold uppercase text-violet-300">
                  Tu nombre (Host · Jugador 1)
                </label>
                <input
                  value={playerNames[0] || ''}
                  onChange={(e) => {
                    const copy = [...playerNames];
                    copy[0] = e.target.value;
                    setPlayerNames(copy);
                  }}
                  placeholder="Tu nombre..."
                  className="w-full rounded-lg border border-violet-500/40 bg-slate-900 px-3 py-1.5 text-xs font-bold text-white outline-none focus:border-violet-400"
                />
              </div>
              <button
                type="button"
                onClick={() => setShowCustomOtherNames((v) => !v)}
                className="rounded-lg border border-slate-700 bg-slate-900 hover:border-slate-500 px-2.5 py-1.5 text-[11px] font-bold text-slate-300"
              >
                {showCustomOtherNames ? 'Ocultar otros nombres' : 'Editar otros nombres (opcional)'}
              </button>
            </div>
            <div className="text-[11px] text-slate-400">
              No hace falta escribir los nombres de tus amigos: cada uno pondrá su propio nombre al abrir el link de la sala.
            </div>

            {showCustomOtherNames && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                {Array.from({ length: playerCount - 1 }).map((_, i) => {
                  const idx = i + 1;
                  return (
                    <div key={idx} className="space-y-0.5">
                      <label className="text-[10px] font-bold uppercase text-slate-400">
                        Cupo {idx + 1}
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
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-800">
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={distinctSeeds}
                onChange={(e) => setDistinctSeeds(e.target.checked)}
              />
              <span>
                <strong>Semilla única por jugador</strong> (mismas reglas, ROM diferente para cada uno)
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
                Abre PokeRandomizer Studio en tu PC para hospedar la Sala Multijugador.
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
            className="w-36 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white outline-none focus:border-violet-400"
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

      {/* ACTIVE ROOM PANEL */}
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

          {/* 1-CLICK UNIVERSAL INVITE LINK + CONNECTION QUALITY / VPN BAR */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-extrabold text-emerald-300 flex items-center gap-1.5">
                  <Link2 className="h-3.5 w-3.5 shrink-0" />
                  <span>Link único para invitar amigos (cada uno pone su nombre al entrar):</span>
                </div>
                <div className="text-xs font-mono text-white truncate select-all mt-0.5">
                  {universalRoomUrl}
                </div>
              </div>
              <button
                type="button"
                onClick={() => copyLink('room_universal', universalRoomUrl)}
                className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3.5 py-2 text-xs font-extrabold text-slate-950 shadow"
              >
                {copiedId === 'room_universal' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedId === 'room_universal' ? '¡Copiado!' : 'Copiar Link de Sala'}</span>
              </button>
            </div>

            {/* Connection quality chips: Public Tunnel + Detected Gaming VPN (Radmin/Tailscale) */}
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              {publicUrl && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-bold ${
                    tunnelProvider === 'Serveo'
                      ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
                      : 'border-cyan-500/40 bg-cyan-500/15 text-cyan-200'
                  }`}
                >
                  <Globe className="h-3 w-3" />
                  Túnel: {tunnelProvider || 'Online'}
                </span>
              )}
              {vpnUrls &&
                vpnUrls.map((v) => {
                  const vpnRoomUrl = `${v.url}/?room=${encodeURIComponent(activeRoom.code)}`;
                  return (
                    <button
                      key={v.url}
                      type="button"
                      onClick={() => copyLink(`vpn_${v.url}`, vpnRoomUrl)}
                      className="inline-flex items-center gap-1 rounded-full border border-emerald-400/50 bg-emerald-500/15 hover:bg-emerald-500/25 px-2.5 py-0.5 font-bold text-emerald-200"
                      title="Copiar link directo vía VPN (máxima velocidad y cero cortes para 3DS/Switch)"
                    >
                      <Zap className="h-3 w-3" />
                      {copiedId === `vpn_${v.url}` ? `¡Link ${v.label} copiado!` : `Copiar Link ${v.label} (Rápido)`}
                    </button>
                  );
                })}
            </div>

            {publicUrl && tunnelProvider === 'Serveo' && (
              <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200 flex items-start gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-300" />
                <span>
                  Se activó el respaldo <strong>Serveo</strong> porque Cloudflare/localhost.run no respondieron en tu red. Para descargas grandes de 3DS/Switch sin cortes, recomendamos abrir <strong>Radmin VPN</strong> o <strong>Tailscale</strong> (la app lo detecta sola arriba).
                </span>
              </div>
            )}
          </div>

          {/* SELF-NAMING WELCOME CARD (shown automatically when a friend joins via /?room=SL-XXXX!) */}
          {needsSelfName && (
            <div className="rounded-xl border-2 border-violet-400/70 bg-violet-500/15 p-3.5 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-extrabold text-white">
                <UserCheck className="h-4 w-4 text-violet-300 shrink-0" />
                <span>👋 ¡Entraste a la Sala {activeRoom.code}! Escribe tu nombre para ocupar tu cupo:</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  value={claimNameInput}
                  onChange={(e) => setClaimNameInput(e.target.value)}
                  placeholder="Tu nombre (ej. Alex)"
                  className="flex-1 min-w-[160px] rounded-lg border border-violet-400/50 bg-slate-950 px-3 py-2 text-xs font-bold text-white outline-none focus:border-violet-300"
                />
                <select
                  value={claimSlotId}
                  onChange={(e) => setClaimSlotId(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-slate-200 outline-none"
                >
                  <option value="">Cupo automático (primer libre)</option>
                  {activeRoom.run.players.map((p) => (
                    <option key={p.id} value={p.id}>
                      Ocupar: {p.name}
                      {activeRoom.run.mode === 'souldual_teams' ? ` (${p.teamName})` : ''}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!claimNameInput.trim() || claiming}
                  onClick={async () => {
                    setClaiming(true);
                    try {
                      await onClaimPlayerName(claimNameInput.trim(), claimSlotId || undefined);
                      setClaimNameInput('');
                    } finally {
                      setClaiming(false);
                    }
                  }}
                  className="rounded-lg bg-violet-500 hover:bg-violet-400 px-4 py-2 text-xs font-extrabold text-white disabled:opacity-40"
                >
                  {claiming ? 'Guardando...' : 'Confirmar mi nombre'}
                </button>
              </div>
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
                    {/_LayeredFS\.zip$/i.test(matchedMyPack.romFileName) ? 'Mi Mod 3DS (.zip)' : 'Mi ROM'}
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

          {/* Crystal-clear 3DS LayeredFS install reminder when a 3DS pack is generated */}
          {hasLayeredFs3dsPack && (
            <div className="rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-3 py-2 text-[11px] text-cyan-100 flex items-start gap-2">
              <FolderOpen className="h-4 w-4 text-cyan-300 shrink-0 mt-0.5" />
              <div>
                <strong>Cómo poner tu Mod 3DS (.zip) en Citra / Azahar:</strong> NO reemplaza tu ROM base. Haz clic derecho sobre el juego en Citra/Azahar → <strong>"Abrir ubicación de mods"</strong> → descomprime el <code>.zip</code> ahí dentro (debe quedar la carpeta <code>romfs/</code> adentro) y abre el juego normal.
              </div>
            </div>
          )}

          {/* Privacy notice in Dualocke / SoulDual 2v2 */}
          {isPrivateDualRoom && (
            <div className="rounded-lg border border-fuchsia-500/35 bg-fuchsia-500/10 px-3 py-2 text-[11px] text-fuchsia-100 flex items-start gap-2">
              <Shield className="h-4 w-4 text-fuchsia-300 shrink-0 mt-0.5" />
              <div>
                <strong>🔒 Privacidad Dual activa (sorpresa de combate):</strong>{' '}
                {activeRoom.run.mode === 'souldual_teams'
                  ? 'Cada pareja solo ve su propio equipo, caídos, Guía y .txt; el equipo rival permanece oculto hasta el Dual.'
                  : 'Cada jugador solo ve su propia ROM/Guía/.txt, su equipo en vivo y sus caídos; el rival permanece 100% secreto.'}
              </div>
            </div>
          )}

          {/* Player Cards: Invite Links + Individual Pack Downloads */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {activeRoom.run.players.map((p) => {
              const pack = activeRoom.packs?.[p.id];
              const inviteUrl = `${shareOrigin}/?room=${encodeURIComponent(activeRoom.code)}&player=${encodeURIComponent(p.name)}`;
              const isMe = myPlayerName.toLowerCase() === p.name.toLowerCase();
              const isSameTeam =
                !isPrivateDualRoom ||
                isMe ||
                (activeRoom.run.mode === 'souldual_teams' && myPlayerObj && p.teamId === myPlayerObj.teamId);
              const isRivalRedacted = Boolean(isPrivateDualRoom && !isSameTeam);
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
                      {!isMe && (!isPrivateDualRoom || !myPlayerObj) && (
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
                        title="Copiar link directo pre-asignado a este cupo"
                      >
                        {copiedId === p.id ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                        {copiedId === p.id ? 'Copiado' : 'Link'}
                      </button>
                    </div>
                  </div>

                  <div className="text-[10px] font-mono text-slate-400 truncate">
                    Seed: {isRivalRedacted ? '🔒 Privado (rival)' : p.playerSeed || activeRoom.run.seed}
                  </div>

                  {pack ? (
                    pack.romUrl && !isRivalRedacted ? (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <a
                          href={pack.romUrl}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 border border-emerald-500/40 hover:bg-emerald-500/30 px-2.5 py-1 text-[11px] font-bold text-emerald-200"
                        >
                          <Download className="h-3 w-3" />
                          {/_LayeredFS\.zip$/i.test(pack.romFileName) ? 'Mod 3DS' : 'ROM'} ({(pack.sizeBytes / 1024 / 1024).toFixed(0)} MB)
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
                      <div className="text-[11px] text-fuchsia-300/90 inline-flex items-center gap-1 pt-0.5 font-semibold">
                        <Shield className="h-3 w-3 shrink-0" />
                        <span>Pack listo · 🔒 Solo visible para {p.name}</span>
                      </div>
                    )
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
