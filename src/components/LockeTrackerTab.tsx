import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Heart,
  Link2,
  Plus,
  ShieldCheck,
  Skull,
  Swords,
  Trash2,
  Upload,
} from 'lucide-react';
import { LOCKE_GAME_PRESETS } from '../core/universal/lockeRoutes';
import { parsePokemonSaveFile } from '../core/universal/saveParser';
import { ShowdownMon, createEmptyMon } from '../core/universal/showdown';
import { InfoCallout } from './Controls';

export type EncounterStatus = 'pending' | 'team' | 'box' | 'dead' | 'missed' | 'dupes';

export interface RouteEncounter {
  id: string;
  route: string;
  status: EncounterStatus;
  species: string;
  nickname: string;
  level: number;
  partnerSpecies: string; // For Dualocke / SoulLink
}

export interface LockeRun {
  id: string;
  name: string;
  gameId: string;
  dualocke: boolean;
  seed: string;
  createdAt: string;
  encounters: RouteEncounter[];
}

const STORAGE_KEY = 'prs2_locke_runs_v1';

const STATUS_META: Record<
  EncounterStatus,
  { label: string; color: string; short: string }
> = {
  pending: { label: 'Pendiente', color: 'border-slate-700 bg-slate-900 text-slate-400', short: 'Pendiente' },
  team: { label: 'En Equipo', color: 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200', short: 'Equipo' },
  box: { label: 'En PC', color: 'border-sky-500/50 bg-sky-500/15 text-sky-200', short: 'PC' },
  dead: { label: 'Caído 💀', color: 'border-rose-500/60 bg-rose-500/15 text-rose-200', short: 'Caído' },
  missed: { label: 'Fallado', color: 'border-amber-500/40 bg-amber-500/10 text-amber-200', short: 'Fallado' },
  dupes: { label: 'Dupes', color: 'border-violet-500/40 bg-violet-500/10 text-violet-200', short: 'Dupes' },
};

function makeRunFromPreset(presetId: string, name: string, dualocke: boolean, seed: string): LockeRun {
  const preset = LOCKE_GAME_PRESETS.find((g) => g.id === presetId) || LOCKE_GAME_PRESETS[0];
  return {
    id: Math.random().toString(36).slice(2, 10),
    name: name.trim() || `${dualocke ? 'Dualocke' : 'Locke'} — ${preset.name.split('(')[0].trim()}`,
    gameId: preset.id,
    dualocke,
    seed,
    createdAt: new Date().toLocaleDateString('es-CL'),
    encounters: preset.routes.map((route, i) => ({
      id: `r_${i}_${Math.random().toString(36).slice(2, 6)}`,
      route,
      status: 'pending',
      species: '',
      nickname: '',
      level: 5,
      partnerSpecies: '',
    })),
  };
}

function loadRuns(defaultSeed: string): LockeRun[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LockeRun[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore corrupted storage
  }
  return [makeRunFromPreset('platinum', 'Mi Locke Principal', false, defaultSeed)];
}

export function LockeTrackerTab({
  activeCaps,
  currentSeed,
  onSendTeamToShowdown,
}: {
  activeCaps: { leader: string; cap: number }[];
  currentSeed: string;
  onSendTeamToShowdown: (team: ShowdownMon[]) => void;
}) {
  const [runs, setRuns] = useState<LockeRun[]>(() => loadRuns(currentSeed));
  const [activeRunId, setActiveRunId] = useState<string>(() => runs[0]?.id || '');
  const [filter, setFilter] = useState<'all' | EncounterStatus>('all');
  const [search, setSearch] = useState('');
  const [customRoute, setCustomRoute] = useState('');
  const [newGameId, setNewGameId] = useState('platinum');
  const [newRunDual, setNewRunDual] = useState(false);
  const [capIdx, setCapIdx] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(runs));
    } catch {
      // ignore quota errors
    }
  }, [runs]);

  const activeRun = useMemo(
    () => runs.find((r) => r.id === activeRunId) || runs[0],
    [runs, activeRunId]
  );

  const currentCap = activeCaps[Math.min(capIdx, Math.max(0, activeCaps.length - 1))] || null;

  const updateRun = (updater: (r: LockeRun) => LockeRun) => {
    setRuns((prev) => prev.map((r) => (r.id === activeRun.id ? updater(r) : r)));
  };

  const updateEncounter = (encId: string, patch: Partial<RouteEncounter>) => {
    updateRun((r) => ({
      ...r,
      encounters: r.encounters.map((e) => (e.id === encId ? { ...e, ...patch } : e)),
    }));
  };

  const stats = useMemo(() => {
    const list = activeRun?.encounters || [];
    const team = list.filter((e) => e.status === 'team');
    const box = list.filter((e) => e.status === 'box');
    const dead = list.filter((e) => e.status === 'dead');
    const pending = list.filter((e) => e.status === 'pending');
    const overCap = currentCap ? team.filter((e) => e.level > currentCap.cap) : [];
    return { team, box, dead, pending, overCap };
  }, [activeRun, currentCap]);

  const visibleEncounters = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (activeRun?.encounters || []).filter((e) => {
      if (filter !== 'all' && e.status !== filter) return false;
      if (!q) return true;
      return (
        e.route.toLowerCase().includes(q) ||
        e.species.toLowerCase().includes(q) ||
        e.nickname.toLowerCase().includes(q) ||
        e.partnerSpecies.toLowerCase().includes(q)
      );
    });
  }, [activeRun, filter, search]);

  const handleCreateRun = () => {
    const next = makeRunFromPreset(newGameId, '', newRunDual, currentSeed);
    setRuns((prev) => [next, ...prev]);
    setActiveRunId(next.id);
    setFeedback(`Nueva partida "${next.name}" creada.`);
    setTimeout(() => setFeedback(null), 2500);
  };

  const handleAddCustomRoute = () => {
    const name = customRoute.trim();
    if (!name) return;
    updateRun((r) => ({
      ...r,
      encounters: [
        ...r.encounters,
        {
          id: `custom_${Date.now()}`,
          route: name,
          status: 'pending',
          species: '',
          nickname: '',
          level: 5,
          partnerSpecies: '',
        },
      ],
    }));
    setCustomRoute('');
  };

  const handleImportSavIntoTracker = async (file: File) => {
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const parsed = parsePokemonSaveFile(bytes);
      if (parsed.party.length === 0) {
        setFeedback('No se encontraron Pokémon activos en el equipo de ese .sav.');
        return;
      }
      updateRun((r) => {
        const nextEncs = r.encounters.map((e) => ({ ...e }));
        for (const mon of parsed.party) {
          // Try to match existing encounter by species or nickname
          const existing = nextEncs.find(
            (e) =>
              (e.species && e.species.toLowerCase() === mon.species.toLowerCase()) ||
              (mon.nickname && e.nickname && e.nickname.toLowerCase() === mon.nickname.toLowerCase())
          );
          if (existing) {
            existing.status = 'team';
            existing.level = mon.level;
            if (!existing.species) existing.species = mon.species;
            if (!existing.nickname && mon.nickname) existing.nickname = mon.nickname;
          } else {
            const firstPending = nextEncs.find((e) => e.status === 'pending');
            if (firstPending) {
              firstPending.status = 'team';
              firstPending.species = mon.species;
              firstPending.nickname = mon.nickname;
              firstPending.level = mon.level;
            } else {
              nextEncs.push({
                id: `sav_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                route: `Importado (${parsed.gameLabel.split('—')[0].trim()})`,
                status: 'team',
                species: mon.species,
                nickname: mon.nickname,
                level: mon.level,
                partnerSpecies: '',
              });
            }
          }
        }
        return { ...r, encounters: nextEncs };
      });
      setFeedback(`¡Sincronizados ${parsed.party.length} Pokémon desde ${parsed.gameLabel}!`);
      setTimeout(() => setFeedback(null), 3500);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Error leyendo el archivo .sav');
    }
  };

  const handleSendToShowdown = () => {
    const mons = stats.team.slice(0, 6).map((e) => {
      const m = createEmptyMon(e.species || 'Pikachu', e.level || 50);
      m.nickname = e.nickname || '';
      return m;
    });
    if (mons.length === 0) {
      setFeedback('Marca al menos 1 Pokémon como "En Equipo" para enviarlo a Showdown.');
      setTimeout(() => setFeedback(null), 2500);
      return;
    }
    onSendTeamToShowdown(mons);
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(activeRun, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `LockeTracker_${activeRun.name.replace(/[^a-zA-Z0-9_-]/g, '_')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text()) as LockeRun;
      if (!parsed || !Array.isArray(parsed.encounters)) throw new Error('Archivo JSON inválido.');
      parsed.id = Math.random().toString(36).slice(2, 10);
      setRuns((prev) => [parsed, ...prev]);
      setActiveRunId(parsed.id);
      setFeedback(`Partida "${parsed.name}" importada.`);
      setTimeout(() => setFeedback(null), 2500);
    } catch (e) {
      setFeedback(e instanceof Error ? e.message : 'No se pudo importar el respaldo.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 sm:p-5 space-y-4">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300 border border-emerald-500/25">
              <Heart className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Tracker de Locke / Dualocke</h2>
              <p className="text-xs text-slate-400">
                Registra capturas por ruta, vivos, PC, caídos 💀 y alertas en vivo contra tu Level Cap. Se guarda automáticamente en tu dispositivo.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 px-3 py-2 text-xs font-bold text-emerald-200">
              <Upload className="h-3.5 w-3.5" />
              <span>Sincronizar .sav</span>
              <input
                type="file"
                accept=".sav,.dsv,*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleImportSavIntoTracker(f);
                  e.target.value = '';
                }}
              />
            </label>
            <button
              type="button"
              onClick={handleSendToShowdown}
              className="inline-flex items-center gap-1.5 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 px-3 py-2 text-xs font-bold text-white"
            >
              <Swords className="h-3.5 w-3.5" />
              <span>Equipo → Showdown</span>
            </button>
          </div>
        </div>

        {/* Run Selector & New Run Bar */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3">
          <div className="space-y-2">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Partida activa
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={activeRun.id}
                onChange={(e) => setActiveRunId(e.target.value)}
                className="flex-1 min-w-[180px] rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs font-semibold text-white outline-none"
              >
                {runs.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.dualocke ? 'Dualocke' : 'Locke'})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => updateRun((r) => ({ ...r, dualocke: !r.dualocke }))}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-2 text-xs font-bold ${
                  activeRun.dualocke
                    ? 'border-fuchsia-500/60 bg-fuchsia-500/15 text-fuchsia-200'
                    : 'border-slate-700 bg-slate-900 text-slate-400'
                }`}
                title="Activa columna de Pokémon vinculado del amigo (Dualocke / SoulLink)"
              >
                <Link2 className="h-3.5 w-3.5" />
                <span>Dualocke</span>
              </button>
              <button
                type="button"
                onClick={handleExportJson}
                className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-slate-300 hover:text-white"
                title="Exportar respaldo JSON"
              >
                <Download className="h-3.5 w-3.5" />
              </button>
              <label
                className="cursor-pointer rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-slate-300 hover:text-white"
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
              {runs.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    const rest = runs.filter((r) => r.id !== activeRun.id);
                    setRuns(rest);
                    setActiveRunId(rest[0]?.id || '');
                  }}
                  className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2 text-rose-300 hover:bg-rose-500/20"
                  title="Eliminar partida"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Crear nueva partida con rutas precargadas
            </label>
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
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={newRunDual}
                  onChange={(e) => setNewRunDual(e.target.checked)}
                />
                <span>Dual</span>
              </label>
              <button
                type="button"
                onClick={handleCreateRun}
                className="inline-flex items-center gap-1 rounded-lg bg-violet-600 hover:bg-violet-500 px-3 py-2 text-xs font-bold text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Nueva</span>
              </button>
            </div>
          </div>
        </div>

        {feedback && <InfoCallout tone="success">{feedback}</InfoCallout>}

        {/* KPI Summary + Active Level Cap Validator */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
            <div className="text-[11px] text-emerald-300 font-bold uppercase">Equipo Vivo</div>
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
              <div className="text-xs text-slate-400 mt-1">Sin caps cargados</div>
            )}
          </div>
        </div>

        {/* Automatic Level Cap Anti-Cheat Banner */}
        {currentCap && stats.team.length > 0 && (
          stats.overCap.length > 0 ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/50 bg-rose-500/15 p-3 text-xs text-rose-100">
              <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
              <div>
                <strong>¡Alerta de Level Cap ({currentCap.leader} — máx. Nv. {currentCap.cap})!</strong>{' '}
                Tienes {stats.overCap.length} Pokémon del equipo sobre el límite:{' '}
                <span className="font-bold">
                  {stats.overCap.map((m) => `${m.nickname || m.species || m.route} (Nv. ${m.level})`).join(', ')}
                </span>
                . Cámbialos al PC antes de entrar al combate.
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
              <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>
                Equipo legal para <strong>{currentCap.leader}</strong> (todos ≤ Nv. {currentCap.cap}).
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
            {(['all', 'pending', 'team', 'box', 'dead', 'missed'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setFilter(st)}
                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold border ${
                  filter === st
                    ? 'border-violet-400 bg-violet-500/25 text-white'
                    : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
                }`}
              >
                {st === 'all' ? 'Todas' : STATUS_META[st].short}
              </button>
            ))}
          </div>
        </div>

        {/* Route Encounter List */}
        <div className="space-y-2 max-h-[520px] overflow-auto pr-1">
          {visibleEncounters.map((enc) => {
            const isOverCap = currentCap && enc.status === 'team' && enc.level > currentCap.cap;
            return (
              <div
                key={enc.id}
                className={`grid grid-cols-1 sm:grid-cols-12 gap-2 items-center rounded-xl border p-2.5 ${
                  isOverCap
                    ? 'border-rose-500/60 bg-rose-950/25'
                    : 'border-slate-800 bg-slate-950/65'
                }`}
              >
                <div className="sm:col-span-3 flex items-center gap-1.5">
                  {enc.status === 'team' && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />}
                  {enc.status === 'dead' && <Skull className="h-3.5 w-3.5 text-rose-400 shrink-0" />}
                  <span className="text-xs font-bold text-slate-200 truncate" title={enc.route}>
                    {enc.route}
                  </span>
                </div>

                <div className="sm:col-span-2">
                  <select
                    value={enc.status}
                    onChange={(e) => updateEncounter(enc.id, { status: e.target.value as EncounterStatus })}
                    className={`w-full rounded-lg border px-2 py-1.5 text-[11px] font-bold outline-none ${STATUS_META[enc.status].color}`}
                  >
                    {(Object.keys(STATUS_META) as EncounterStatus[]).map((k) => (
                      <option key={k} value={k} className="bg-slate-950 text-slate-100">
                        {STATUS_META[k].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className={activeRun.dualocke ? 'sm:col-span-2' : 'sm:col-span-3'}>
                  <input
                    value={enc.species}
                    onChange={(e) => updateEncounter(enc.id, { species: e.target.value })}
                    placeholder="Pokémon (ej. Garchomp)"
                    className="w-full rounded-lg border border-slate-800 bg-slate-900 px-2 py-1.5 text-xs text-white outline-none focus:border-violet-400"
                  />
                </div>

                <div className="sm:col-span-2">
                  <input
                    value={enc.nickname}
                    onChange={(e) => updateEncounter(enc.id, { nickname: e.target.value })}
                    placeholder="Mote"
                    className="w-full rounded-lg border border-slate-800 bg-slate-900 px-2 py-1.5 text-xs text-slate-200 outline-none focus:border-violet-400"
                  />
                </div>

                {activeRun.dualocke && (
                  <div className="sm:col-span-2">
                    <input
                      value={enc.partnerSpecies}
                      onChange={(e) => updateEncounter(enc.id, { partnerSpecies: e.target.value })}
                      placeholder="Vínculo amigo"
                      className="w-full rounded-lg border border-fuchsia-500/30 bg-slate-900 px-2 py-1.5 text-xs text-fuchsia-200 outline-none focus:border-fuchsia-400"
                    />
                  </div>
                )}

                <div className={activeRun.dualocke ? 'sm:col-span-1' : 'sm:col-span-2 flex items-center gap-1'}>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={enc.level}
                    onChange={(e) =>
                      updateEncounter(enc.id, {
                        level: Math.max(1, Math.min(100, Number(e.target.value) || 1)),
                      })
                    }
                    className={`w-full rounded-lg border px-2 py-1.5 text-xs font-bold text-center outline-none ${
                      isOverCap
                        ? 'border-rose-500 bg-rose-950/60 text-rose-200'
                        : 'border-slate-800 bg-slate-900 text-amber-200'
                    }`}
                    title="Nivel actual"
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Add custom route */}
        <div className="flex gap-2 pt-2 border-t border-slate-800">
          <input
            value={customRoute}
            onChange={(e) => setCustomRoute(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleAddCustomRoute()}
            placeholder="Añadir ruta o regalo extra (ej. Huevo Togepi, Fósil)..."
            className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-violet-400"
          />
          <button
            type="button"
            onClick={handleAddCustomRoute}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 hover:border-violet-400 px-3 py-2 text-xs font-bold text-slate-200"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Añadir Ruta</span>
          </button>
        </div>
      </div>
    </div>
  );
}
