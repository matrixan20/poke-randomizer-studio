import { useMemo, useState } from 'react';
import { BookOpen, Disc, Search, Shield, Sparkles } from 'lucide-react';
import {
  BALL_CATALOG,
  BallId,
  StatusCondition,
  calculateCatchProbability,
} from '../core/universal/catchCalculator';
import { parseSpoilerLogForShowdown } from '../core/universal/showdown';
import {
  TYPE_COLORS,
  TYPE_ES,
  computeDefenseMultiplier,
} from '../core/universal/typeAnalyzer';
import {
  SpeciesEntryInfo,
  TYPE_LIST,
  getSpeciesTypeInfo,
  searchSpeciesCatalog,
} from '../core/universal/typeData';
import { InfoCallout } from './Controls';

export function PokeInfoTab({
  lastSpoilerText,
  minCatchRateSetting,
}: {
  lastSpoilerText: string;
  minCatchRateSetting: number;
}) {
  const [query, setQuery] = useState('Garchomp');
  const [selected, setSelected] = useState<SpeciesEntryInfo>(
    () => getSpeciesTypeInfo('Garchomp') || searchSpeciesCatalog('', 1)[0]
  );

  // Catch calculator inputs
  const [hpPct, setHpPct] = useState(20);
  const [level, setLevel] = useState(30);
  const [ball, setBall] = useState<BallId>('ultra');
  const [status, setStatus] = useState<StatusCondition>('par_brn_psn');
  const [turn, setTurn] = useState(1);
  const [isNightOrCave, setIsNightOrCave] = useState(false);
  const [isWaterEncounter, setIsWaterEncounter] = useState(false);
  const [alreadyOwned, setAlreadyOwned] = useState(false);
  const [genGroup, setGenGroup] = useState<'gen34' | 'gen57'>('gen57');
  const [useMinCatchOverride, setUseMinCatchOverride] = useState(minCatchRateSetting > 0);

  const spoilerMap = useMemo(
    () => parseSpoilerLogForShowdown(lastSpoilerText || ''),
    [lastSpoilerText]
  );

  const results = useMemo(() => searchSpeciesCatalog(query, 12), [query]);

  // Map Randomizer minCatchRate level (1..4) to approximate UPR minimum catch rate floor
  const minCatchFloor = useMinCatchOverride
    ? [0, 75, 125, 175, 255][Math.min(4, Math.max(0, minCatchRateSetting))] || 0
    : 0;

  const catchRes = useMemo(
    () =>
      calculateCatchProbability({
        catchRate: selected.catchRate,
        types: selected.types,
        hpPercent: hpPct,
        level,
        ball,
        status,
        turn,
        isNightOrCave,
        isWaterEncounter,
        alreadyOwned,
        genGroup,
        minCatchRateOverride: minCatchFloor,
      }),
    [selected, hpPct, level, ball, status, turn, isNightOrCave, isWaterEncounter, alreadyOwned, genGroup, minCatchFloor]
  );

  const spoilerEntry = spoilerMap.get(selected.name.toLowerCase());
  const bst =
    selected.baseStats.hp +
    selected.baseStats.atk +
    selected.baseStats.def +
    selected.baseStats.spa +
    selected.baseStats.spd +
    selected.baseStats.spe;

  const matchups = useMemo(() => {
    const weak4: string[] = [];
    const weak2: string[] = [];
    const resist: string[] = [];
    const immune: string[] = [];
    for (const t of TYPE_LIST) {
      const m = computeDefenseMultiplier(t, selected.types);
      if (m === 0) immune.push(TYPE_ES[t]);
      else if (m >= 4) weak4.push(TYPE_ES[t]);
      else if (m > 1) weak2.push(TYPE_ES[t]);
      else if (m < 1) resist.push(TYPE_ES[t]);
    }
    return { weak4, weak2, resist, immune };
  }, [selected]);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 sm:p-5 space-y-4">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-300 border border-cyan-500/25">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">PokeInfo · Calculadora de Captura &amp; Pokédex Rápida</h2>
              <p className="text-xs text-slate-400">
                100% offline con ratios reales de captura, stats base y debilidades para los 1.025 Pokémon (Gen 1–9).
              </p>
            </div>
          </div>
        </div>

        {/* Species Picker */}
        <div className="space-y-2">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar Pokémon por nombre o Nº Pokédex (ej. Beldum, Mewtwo, Garchomp, 445)..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 pl-9 pr-3 py-2.5 text-sm text-white outline-none focus:border-cyan-400"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {results.map((sp) => (
              <button
                key={sp.key}
                type="button"
                onClick={() => {
                  setSelected(sp);
                  setQuery(sp.name);
                }}
                className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition-all ${
                  selected.key === sp.key
                    ? 'border-cyan-400 bg-cyan-500/20 text-white'
                    : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-600'
                }`}
              >
                #{sp.num} {sp.name}
              </button>
            ))}
          </div>
        </div>

        {/* Selected Pokemon Card + Catch Probability Result */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* LEFT: CATCH CALCULATOR */}
          <div className="lg:col-span-7 rounded-2xl border border-slate-800 bg-slate-950/75 p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Disc className="h-4 w-4 text-rose-400" />
                <h3 className="text-sm font-extrabold text-white">
                  Probabilidad de Captura — {selected.name}
                </h3>
              </div>
              <span className="rounded-full bg-slate-900 border border-slate-700 px-2.5 py-0.5 text-[11px] font-mono text-amber-300">
                Catch Rate: {catchRes.effectiveCatchRate} / 255
              </span>
            </div>

            {/* Big Result Meter */}
            <div className="rounded-xl border border-cyan-500/30 bg-gradient-to-r from-cyan-500/15 via-violet-500/10 to-emerald-500/15 p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[11px] uppercase font-bold text-cyan-300">Por cada Poké Ball</div>
                <div className="text-4xl font-black text-white tracking-tight">
                  {catchRes.perThrowPct}%
                </div>
                <div className="text-[11px] text-slate-300 mt-0.5">
                  Multiplicador Ball ×{catchRes.ballMultiplier} · Estado ×{catchRes.statusMultiplier}
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-slate-950/80 border border-slate-800 px-3 py-2">
                  <div className="text-[10px] text-slate-400 font-bold">En 5 Balls</div>
                  <div className="text-sm font-extrabold text-emerald-300">{catchRes.prob5BallsPct}%</div>
                </div>
                <div className="rounded-lg bg-slate-950/80 border border-slate-800 px-3 py-2">
                  <div className="text-[10px] text-slate-400 font-bold">En 10 Balls</div>
                  <div className="text-sm font-extrabold text-cyan-300">{catchRes.prob10BallsPct}%</div>
                </div>
                <div className="rounded-lg bg-slate-950/80 border border-slate-800 px-3 py-2">
                  <div className="text-[10px] text-slate-400 font-bold">Promedio</div>
                  <div className="text-sm font-extrabold text-amber-300">~{catchRes.avgBalls}</div>
                </div>
              </div>
            </div>

            {/* HP% Slider */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-300">PS (HP) Restante del Pokémon: {hpPct}%</span>
                <div className="flex gap-1">
                  {[100, 50, 20, 1].map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setHpPct(v)}
                      className={`rounded px-2 py-0.5 text-[10px] font-bold border ${
                        hpPct === v
                          ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                          : 'border-slate-700 bg-slate-900 text-slate-400'
                      }`}
                    >
                      {v === 1 ? '1 PS' : `${v}%`}
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="range"
                min={1}
                max={100}
                value={hpPct}
                onChange={(e) => setHpPct(Number(e.target.value))}
                className="w-full accent-emerald-500"
              />
            </div>

            {/* Ball selector */}
            <div className="space-y-1.5">
              <div className="text-xs font-bold text-slate-300">Tipo de Poké Ball</div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {BALL_CATALOG.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setBall(b.id)}
                    className={`rounded-lg border px-2.5 py-1.5 text-left transition-all ${
                      ball === b.id
                        ? 'border-violet-400 bg-violet-500/20 text-white'
                        : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold">
                      <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: b.color }} />
                      <span className="truncate">{b.name}</span>
                    </div>
                    <div className="text-[10px] text-slate-400 truncate">{b.hint}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Status + Turn + Conditions */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-400">Estado Alterado</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as StatusCondition)}
                  className="w-full mt-0.5 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-white"
                >
                  <option value="none">Ninguno (×1.0)</option>
                  <option value="par_brn_psn">Paralizado / Quemado / Veneno (×1.5)</option>
                  <option value="slp_frz">Dormido / Congelado (×2.0 / ×2.5)</option>
                </select>
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-400">Turno / Nivel</label>
                <div className="grid grid-cols-2 gap-1.5 mt-0.5">
                  <input
                    type="number"
                    min={1}
                    max={40}
                    value={turn}
                    onChange={(e) => setTurn(Math.max(1, Number(e.target.value) || 1))}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-white"
                    title="Turno actual (Veloz / Turno Ball)"
                  />
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={level}
                    onChange={(e) => setLevel(Math.max(1, Number(e.target.value) || 1))}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-white"
                    title="Nivel salvaje (Nido Ball)"
                  />
                </div>
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-400">Fórmula Generación</label>
                <select
                  value={genGroup}
                  onChange={(e) => setGenGroup(e.target.value as 'gen34' | 'gen57')}
                  className="w-full mt-0.5 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-white"
                >
                  <option value="gen57">Gen 5–7 (BW2 / 3DS)</option>
                  <option value="gen34">Gen 3–4 (GBA / Platino / HGSS)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-3 text-xs text-slate-300">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={isNightOrCave} onChange={(e) => setIsNightOrCave(e.target.checked)} />
                <span>Noche / Cueva (Ocaso)</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={isWaterEncounter} onChange={(e) => setIsWaterEncounter(e.target.checked)} />
                <span>Surf / Pesca (Buceo)</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={alreadyOwned} onChange={(e) => setAlreadyOwned(e.target.checked)} />
                <span>Ya capturado (Acopio)</span>
              </label>
              {minCatchRateSetting > 0 && (
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-amber-300">
                  <input
                    type="checkbox"
                    checked={useMinCatchOverride}
                    onChange={(e) => setUseMinCatchOverride(e.target.checked)}
                  />
                  <span>Aplicar Min Catch Rate del Randomizer ({minCatchFloor})</span>
                </label>
              )}
            </div>
          </div>

          {/* RIGHT: MINI-POKEDEX STATS & MATCHUPS */}
          <div className="lg:col-span-5 rounded-2xl border border-slate-800 bg-slate-950/75 p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-mono text-slate-400">Pokédex #{selected.num}</div>
                <h3 className="text-lg font-black text-white">{selected.name}</h3>
              </div>
              <div className="flex gap-1.5">
                {selected.types.map((t) => (
                  <span
                    key={t}
                    style={{ backgroundColor: TYPE_COLORS[t] }}
                    className="rounded-lg px-2.5 py-1 text-xs font-extrabold text-slate-950"
                  >
                    {TYPE_ES[t]}
                  </span>
                ))}
              </div>
            </div>

            {spoilerEntry && (
              <InfoCallout tone="success">
                <span className="inline-flex items-center gap-1">
                  <Sparkles className="h-3.5 w-3.5" />
                  <strong>En tu Spoiler Log actual:</strong> Tipos {spoilerEntry.types || 'Originales'} · Habilidades:{' '}
                  {spoilerEntry.abilities.join(' / ') || 'Originales'}
                </span>
              </InfoCallout>
            )}

            {/* Base Stats Bars */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold text-slate-300">
                <span>Estadísticas Base</span>
                <span className="font-mono text-violet-300">BST: {bst}</span>
              </div>
              {(
                [
                  ['PS', selected.baseStats.hp, '#22c55e'],
                  ['Ataque', selected.baseStats.atk, '#f97316'],
                  ['Defensa', selected.baseStats.def, '#eab308'],
                  ['At. Esp', selected.baseStats.spa, '#38bdf8'],
                  ['Def. Esp', selected.baseStats.spd, '#a855f7'],
                  ['Veloc.', selected.baseStats.spe, '#ec4899'],
                ] as const
              ).map(([label, val, col]) => (
                <div key={label} className="grid grid-cols-12 items-center gap-2 text-xs">
                  <span className="col-span-3 text-slate-400 font-semibold">{label}</span>
                  <span className="col-span-2 font-mono font-bold text-white text-right">{val}</span>
                  <div className="col-span-7 h-2 rounded-full bg-slate-900 overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${Math.min(100, (val / 200) * 100)}%`, backgroundColor: col }}
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* Defensive Matchups */}
            <div className="space-y-2 pt-2 border-t border-slate-800 text-xs">
              <div className="flex items-center gap-1.5 font-bold text-slate-300">
                <Shield className="h-3.5 w-3.5 text-cyan-400" />
                <span>Efectividad Defensiva</span>
              </div>
              {matchups.weak4.length > 0 && (
                <div>
                  <span className="text-rose-400 font-extrabold">Débil ×4: </span>
                  <span className="text-rose-200">{matchups.weak4.join(', ')}</span>
                </div>
              )}
              {matchups.weak2.length > 0 && (
                <div>
                  <span className="text-amber-400 font-bold">Débil ×2: </span>
                  <span className="text-slate-200">{matchups.weak2.join(', ')}</span>
                </div>
              )}
              {matchups.resist.length > 0 && (
                <div>
                  <span className="text-emerald-400 font-bold">Resiste: </span>
                  <span className="text-slate-300">{matchups.resist.join(', ')}</span>
                </div>
              )}
              {matchups.immune.length > 0 && (
                <div>
                  <span className="text-cyan-400 font-bold">Inmune (×0): </span>
                  <span className="text-cyan-200">{matchups.immune.join(', ')}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
