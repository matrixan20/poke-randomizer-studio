import { useMemo, useState } from 'react';
import { Check, Copy, Download, Plus, Swords, Trash2, Upload } from 'lucide-react';
import {
  NATURES,
  ShowdownMon,
  createEmptyMon,
  formatTeamToShowdown,
  parseSpoilerLogForShowdown,
} from '../core/universal/showdown';
import { InfoCallout } from './Controls';

export function ShowdownTab({
  lastSpoilerText,
  lastStarters,
}: {
  lastSpoilerText: string;
  lastStarters: string[];
}) {
  const [team, setTeam] = useState<ShowdownMon[]>(() => [
    createEmptyMon(lastStarters[0] || 'Lucario', 50),
    createEmptyMon(lastStarters[1] || 'Garchomp', 50),
  ]);
  const [customLog, setCustomLog] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const activeLog = customLog || lastSpoilerText;
  const spoilerMap = useMemo(() => parseSpoilerLogForShowdown(activeLog), [activeLog]);

  const pasteOutput = useMemo(() => formatTeamToShowdown(team), [team]);

  const updateMon = (id: string, patch: Partial<ShowdownMon>) => {
    setTeam((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  };

  const autofillFromSpoiler = (mon: ShowdownMon) => {
    const entry = spoilerMap.get(mon.species.trim().toLowerCase());
    if (!entry) return;
    const moves: [string, string, string, string] = [
      entry.moves[0] || mon.moves[0],
      entry.moves[1] || mon.moves[1],
      entry.moves[2] || mon.moves[2],
      entry.moves[3] || mon.moves[3],
    ];
    updateMon(mon.id, {
      species: entry.species,
      ability: entry.abilities[0] || mon.ability,
      moves,
    });
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(pasteOutput);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    const blob = new Blob([pasteOutput], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Equipo_Showdown_Dual.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-fuchsia-500/15 text-fuchsia-300 border border-fuchsia-500/25">
              <Swords className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Exportador a Pokémon Showdown (Duals &amp; Versus)</h2>
              <p className="text-xs text-slate-400">
                Arma tu equipo (hasta 6 Pokémon) con tus habilidades/movimientos randomizados y pégalo directo en Showdown.
              </p>
            </div>
          </div>

          <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 hover:border-violet-400 px-3 py-2 text-xs font-bold text-slate-200">
            <Upload className="h-3.5 w-3.5 text-violet-400" />
            <span>Cargar Spoiler Log (.txt/.log)</span>
            <input
              type="file"
              accept=".txt,.log"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                setCustomLog(await f.text());
              }}
            />
          </label>
        </div>

        <InfoCallout>
          {spoilerMap.size > 0 ? (
            <>
              <strong>Spoiler Log conectado ({spoilerMap.size} Pokémon leídos):</strong> escribe el nombre de cualquier
              Pokémon de tu equipo y pulsa <strong>"Autocompletar del Log"</strong> para rellenar su habilidad y ataques
              randomizados automáticamente.
            </>
          ) : (
            <>
              Puedes editar manualmente cualquier Pokémon o cargar un archivo <strong>Spoiler Log</strong> de tu partida
              randomizada para importar habilidades y movimientos automáticamente.
            </>
          )}
        </InfoCallout>

        {/* Team editor cards */}
        <div className="space-y-3">
          {team.map((mon, idx) => {
            const hasSpoiler = spoilerMap.has(mon.species.trim().toLowerCase());
            return (
              <div
                key={mon.id}
                className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-violet-300">
                    Pokémon #{idx + 1}
                  </span>
                  <div className="flex items-center gap-2">
                    {hasSpoiler && (
                      <button
                        type="button"
                        onClick={() => autofillFromSpoiler(mon)}
                        className="rounded-lg bg-violet-500/20 border border-violet-500/40 px-2.5 py-1 text-[11px] font-bold text-violet-200 hover:bg-violet-500/30"
                      >
                        Autocompletar del Log
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setTeam((t) => t.filter((x) => x.id !== mon.id))}
                      className="rounded-lg p-1.5 text-slate-400 hover:text-rose-400 hover:bg-rose-500/10"
                      title="Quitar Pokémon"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div>
                    <label className="text-[10px] text-slate-400 uppercase font-bold">Especie (EN)</label>
                    <input
                      value={mon.species}
                      onChange={(e) => updateMon(mon.id, { species: e.target.value })}
                      className="w-full mt-0.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white outline-none focus:border-violet-400"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400 uppercase font-bold">Objeto</label>
                    <input
                      value={mon.item}
                      onChange={(e) => updateMon(mon.id, { item: e.target.value })}
                      placeholder="Leftovers, Life Orb..."
                      className="w-full mt-0.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white outline-none focus:border-violet-400"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400 uppercase font-bold">Habilidad</label>
                    <input
                      value={mon.ability}
                      onChange={(e) => updateMon(mon.id, { ability: e.target.value })}
                      className="w-full mt-0.5 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white outline-none focus:border-violet-400"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <div>
                      <label className="text-[10px] text-slate-400 uppercase font-bold">Nivel</label>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={mon.level}
                        onChange={(e) => updateMon(mon.id, { level: Math.max(1, Math.min(100, Number(e.target.value) || 50)) })}
                        className="w-full mt-0.5 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-white outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400 uppercase font-bold">Naturaleza</label>
                      <select
                        value={mon.nature}
                        onChange={(e) => updateMon(mon.id, { nature: e.target.value })}
                        className="w-full mt-0.5 rounded-lg border border-slate-700 bg-slate-900 px-1.5 py-1.5 text-xs text-white outline-none"
                      >
                        {NATURES.map((n) => (
                          <option key={n} value={n}>{n}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[0, 1, 2, 3].map((mIdx) => (
                    <input
                      key={mIdx}
                      value={mon.moves[mIdx]}
                      placeholder={`Movimiento ${mIdx + 1}`}
                      onChange={(e) => {
                        const next = [...mon.moves] as [string, string, string, string];
                        next[mIdx] = e.target.value;
                        updateMon(mon.id, { moves: next });
                      }}
                      className="rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-violet-400"
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {team.length < 6 && (
          <button
            type="button"
            onClick={() => setTeam((t) => [...t, createEmptyMon('Rotom', 50)])}
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-700 hover:border-violet-400 py-2.5 text-xs font-bold text-slate-300 hover:text-white transition-colors"
          >
            <Plus className="h-4 w-4" />
            Añadir Pokémon al Equipo ({team.length}/6)
          </button>
        )}

        {/* Showdown output preview */}
        <div className="space-y-2 pt-2 border-t border-slate-800">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Formato Showdown listo para pegar (Teambuilder → Import/Export)
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="flex items-center gap-1.5 rounded-lg bg-violet-500 hover:bg-violet-400 px-3 py-1.5 text-xs font-bold text-white"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? '¡Copiado!' : 'Copiar'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-200"
              >
                <Download className="h-3.5 w-3.5" />
                <span>.txt</span>
              </button>
            </div>
          </div>
          <pre className="max-h-64 overflow-auto rounded-xl border border-slate-800 bg-slate-950 p-3.5 text-xs font-mono text-emerald-200 whitespace-pre-wrap">
            {pasteOutput || '// Añade al menos un Pokémon arriba'}
          </pre>
        </div>
      </div>
    </div>
  );
}
