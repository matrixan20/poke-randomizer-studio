import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Shield, Sparkles, Swords } from 'lucide-react';
import { ParsedSpoilerEntry } from '../core/universal/showdown';
import {
  TYPE_COLORS,
  TYPE_ES,
  TeamMemberInput,
  analyzeTeamCoverage,
} from '../core/universal/typeAnalyzer';

export function TeamCoveragePanel({
  title = 'Analizador de Debilidades y Cobertura de Equipo',
  team,
  spoilerMap,
}: {
  title?: string;
  team: TeamMemberInput[];
  spoilerMap?: Map<string, ParsedSpoilerEntry>;
}) {
  const [inverse, setInverse] = useState(false);

  const analysis = useMemo(
    () => analyzeTeamCoverage(team, spoilerMap, inverse),
    [team, spoilerMap, inverse]
  );

  const hasMoves = team.some((m) => (m.moves || []).some((mv) => mv.trim().length > 0));
  const usesSpoilerTypes = analysis.members.some((m) => m.typesFromSpoiler);

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
            <Shield className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">{title}</h3>
            <p className="text-[11px] text-slate-400">
              {analysis.members.length > 0
                ? `Analizando ${analysis.members.length} Pokémon${usesSpoilerTypes ? ' (usando tipos randomizados del Spoiler Log)' : ' (tipos base + inmunidades por habilidad)'}`
                : 'Añade al menos 1 Pokémon en tu equipo para ver debilidades y cobertura.'}
            </p>
          </div>
        </div>

        <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={inverse}
            onChange={(e) => setInverse(e.target.checked)}
          />
          <span>Batalla Inversa</span>
        </label>
      </div>

      {analysis.members.length > 0 && (
        <>
          {/* Member type badges */}
          <div className="flex flex-wrap gap-1.5">
            {analysis.members.map((m, i) => (
              <div
                key={`${m.species}_${i}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1 text-[11px]"
              >
                <span className="font-bold text-white">{m.nickname || m.species}</span>
                {m.types.map((t) => (
                  <span
                    key={t}
                    style={{ backgroundColor: TYPE_COLORS[t] }}
                    className="rounded px-1.5 py-0.5 text-[10px] font-extrabold text-slate-950"
                  >
                    {TYPE_ES[t]}
                  </span>
                ))}
                {m.ability && <span className="text-[10px] text-slate-400">({m.ability})</span>}
              </div>
            ))}
          </div>

          {/* Alerts */}
          {analysis.alerts.length > 0 && (
            <div className="space-y-1.5">
              {analysis.alerts.map((a, idx) => (
                <div
                  key={idx}
                  className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs ${
                    a.tone === 'danger'
                      ? 'border-rose-500/45 bg-rose-500/15 text-rose-100'
                      : a.tone === 'warn'
                        ? 'border-amber-500/40 bg-amber-500/10 text-amber-100'
                        : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-100'
                  }`}
                >
                  {a.tone === 'good' ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle
                      className={`h-4 w-4 shrink-0 mt-0.5 ${
                        a.tone === 'danger' ? 'text-rose-400' : 'text-amber-400'
                      }`}
                    />
                  )}
                  <span>{a.text}</span>
                </div>
              ))}
            </div>
          )}

          {/* 18-type matrix grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-1.5">
            {analysis.rows.map((r) => {
              const totalWeak = r.weak4 + r.weak2;
              const totalDef = r.resist + r.immune;
              const isDanger = totalWeak >= 3 && totalDef === 0;
              const isSolid = totalDef >= 2 && totalWeak === 0;
              return (
                <div
                  key={r.type}
                  className={`rounded-lg border p-2 text-[11px] space-y-1 ${
                    isDanger
                      ? 'border-rose-500/60 bg-rose-950/35'
                      : isSolid
                        ? 'border-emerald-500/35 bg-emerald-950/20'
                        : 'border-slate-800 bg-slate-900/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      style={{ backgroundColor: TYPE_COLORS[r.type] }}
                      className="rounded px-1.5 py-0.5 text-[10px] font-extrabold text-slate-950"
                    >
                      {r.labelEs}
                    </span>
                    {hasMoves && (
                      <span
                        title="Pokémon de tu equipo que pegan súper eficaz a este tipo"
                        className={`inline-flex items-center gap-0.5 text-[10px] font-bold ${
                          r.offensiveHits > 0 ? 'text-cyan-300' : 'text-slate-600'
                        }`}
                      >
                        <Swords className="h-2.5 w-2.5" />
                        {r.offensiveHits}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-mono">
                    <span className={totalWeak > 0 ? 'text-rose-300 font-bold' : 'text-slate-500'}>
                      Déb: {totalWeak}
                      {r.weak4 > 0 ? ` (${r.weak4}×4)` : ''}
                    </span>
                    <span className={totalDef > 0 ? 'text-emerald-300 font-bold' : 'text-slate-500'}>
                      Res: {totalDef}
                      {r.immune > 0 ? ` (${r.immune} inm)` : ''}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {hasMoves && (
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <Sparkles className="h-3.5 w-3.5 text-cyan-400" />
              <span>
                El ícono <strong className="text-cyan-300">⚔️ N</strong> muestra cuántos de tus Pokémon tienen un movimiento súper eficaz contra ese tipo ({analysis.coveredTypesCount}/18 cubiertos).
              </span>
            </div>
          )}
        </>
      )}
    </div>
  );
}
