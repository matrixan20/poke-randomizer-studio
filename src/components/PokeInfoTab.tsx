import { useMemo, useState } from 'react';
import { BookOpen, Disc, Search, Shield, Sparkles, Swords } from 'lucide-react';
import {
  BALL_CATALOG,
  BallId,
  CatchGenGroup,
  StatusCondition,
  calculateCatchProbability,
  isMoonStoneFamily,
  isUltraBeast,
} from '../core/universal/catchCalculator';
import {
  CritGenMode,
  MoveCategory,
  calculateCritSurvival,
  estimatePokemonStat,
} from '../core/universal/damageCalculator';
import { parseSpoilerLogForShowdown } from '../core/universal/showdown';
import {
  TYPE_COLORS,
  TYPE_ES,
  computeDefenseMultiplier,
} from '../core/universal/typeAnalyzer';
import {
  PokemonType,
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
  const [subMode, setSubMode] = useState<'catch' | 'crit'>('catch');
  const [query, setQuery] = useState('Garchomp');
  const [selected, setSelected] = useState<SpeciesEntryInfo>(
    () => getSpeciesTypeInfo('Garchomp') || searchSpeciesCatalog('', 1)[0]
  );

  // "¿Sobrevivo al Crítico?" Locke Damage Calculator inputs
  const [atkQuery, setAtkQuery] = useState('Garchomp');
  const [attacker, setAttacker] = useState<SpeciesEntryInfo>(
    () => getSpeciesTypeInfo('Garchomp') || searchSpeciesCatalog('', 1)[0]
  );
  const [defQuery, setDefQuery] = useState('Empoleon');
  const [defender, setDefender] = useState<SpeciesEntryInfo>(
    () => getSpeciesTypeInfo('Empoleon') || searchSpeciesCatalog('', 1)[0]
  );
  const [atkLevel, setAtkLevel] = useState(50);
  const [defLevel, setDefLevel] = useState(50);
  const [moveType, setMoveType] = useState<PokemonType>('Ground');
  const [moveCategory, setMoveCategory] = useState<MoveCategory>('physical');
  const [movePower, setMovePower] = useState(100);
  const [atkStage, setAtkStage] = useState(0);
  const [defStage, setDefStage] = useState(0);
  const [defHpPct, setDefHpPct] = useState(100);
  const [atkBurned, setAtkBurned] = useState(false);
  const [hasScreen, setHasScreen] = useState(false);
  const [hasEviolite, setHasEviolite] = useState(false);
  const [extraAtkMult, setExtraAtkMult] = useState(1.0);
  const [critGen, setCritGen] = useState<CritGenMode>('gen35');
  const [customDefHp, setCustomDefHp] = useState<string>('');
  const [customDefStat, setCustomDefStat] = useState<string>('');

  // Catch calculator inputs
  const [hpPct, setHpPct] = useState(20);
  const [level, setLevel] = useState(30);
  const [playerLevel, setPlayerLevel] = useState(35);
  const [ball, setBall] = useState<BallId>('ultra');
  const [status, setStatus] = useState<StatusCondition>('par_brn_psn');
  const [turn, setTurn] = useState(1);
  const [isNightOrCave, setIsNightOrCave] = useState(false);
  const [isWaterEncounter, setIsWaterEncounter] = useState(false);
  const [isFishing, setIsFishing] = useState(false);
  const [alreadyOwned, setAlreadyOwned] = useState(false);
  const [sameSpeciesOppositeGender, setSameSpeciesOppositeGender] = useState(false);
  const [genGroup, setGenGroup] = useState<CatchGenGroup>('gen7');
  const [useMinCatchOverride, setUseMinCatchOverride] = useState(minCatchRateSetting > 0);

  const spoilerMap = useMemo(
    () => parseSpoilerLogForShowdown(lastSpoilerText || ''),
    [lastSpoilerText]
  );

  const results = useMemo(() => searchSpeciesCatalog(query, 12), [query]);
  const atkResults = useMemo(() => searchSpeciesCatalog(atkQuery, 6), [atkQuery]);
  const defResults = useMemo(() => searchSpeciesCatalog(defQuery, 6), [defQuery]);

  // Estimate stats automatically (or use exact stats typed by user!)
  const estAtkStat = useMemo(
    () =>
      estimatePokemonStat(
        moveCategory === 'physical' ? attacker.baseStats.atk : attacker.baseStats.spa,
        atkLevel,
        false,
        24,
        0,
        1.1
      ),
    [attacker, moveCategory, atkLevel]
  );
  const estDefHp = useMemo(
    () => estimatePokemonStat(defender.baseStats.hp, defLevel, true, 15, 0, 1.0),
    [defender, defLevel]
  );
  const estDefStat = useMemo(
    () =>
      estimatePokemonStat(
        moveCategory === 'physical' ? defender.baseStats.def : defender.baseStats.spd,
        defLevel,
        false,
        15,
        0,
        1.0
      ),
    [defender, moveCategory, defLevel]
  );

  const effectiveDefHp = Number(customDefHp) > 0 ? Number(customDefHp) : estDefHp;
  const effectiveDefStat = Number(customDefStat) > 0 ? Number(customDefStat) : estDefStat;

  const critRes = useMemo(
    () =>
      calculateCritSurvival({
        attackerLevel: atkLevel,
        attackerTypes: attacker.types,
        attackerOffStat: estAtkStat,
        attackerStage: atkStage,
        attackerBurned: atkBurned,
        moveType,
        moveCategory,
        movePower,
        extraAttackMult: extraAtkMult,
        defenderTypes: defender.types,
        defenderMaxHp: effectiveDefHp,
        defenderCurrentHpPct: defHpPct,
        defenderDefStat: effectiveDefStat,
        defenderStage: defStage,
        hasScreen,
        hasEviolite,
        critGen,
      }),
    [
      atkLevel,
      attacker.types,
      estAtkStat,
      atkStage,
      atkBurned,
      moveType,
      moveCategory,
      movePower,
      extraAtkMult,
      defender.types,
      effectiveDefHp,
      defHpPct,
      effectiveDefStat,
      defStage,
      hasScreen,
      hasEviolite,
      critGen,
    ]
  );

  // Map Randomizer minCatchRate level (1..4) to approximate UPR minimum catch rate floor
  const minCatchFloor = useMinCatchOverride
    ? [0, 75, 125, 175, 255][Math.min(4, Math.max(0, minCatchRateSetting))] || 0
    : 0;

  const baseCatchInput = useMemo(
    () => ({
      catchRate: selected.catchRate,
      types: selected.types,
      hpPercent: hpPct,
      level,
      playerLevel,
      status,
      turn,
      isNightOrCave,
      isWaterEncounter,
      isFishing,
      alreadyOwned,
      sameSpeciesOppositeGender,
      genGroup,
      minCatchRateOverride: minCatchFloor,
      speciesNum: selected.num,
      baseSpeed: selected.baseStats.spe,
      weightKg: selected.weightKg,
    }),
    [
      selected,
      hpPct,
      level,
      playerLevel,
      status,
      turn,
      isNightOrCave,
      isWaterEncounter,
      isFishing,
      alreadyOwned,
      sameSpeciesOppositeGender,
      genGroup,
      minCatchFloor,
    ]
  );

  const catchRes = useMemo(
    () => calculateCatchProbability({ ...baseCatchInput, ball }),
    [baseCatchInput, ball]
  );

  const allBallPreview = useMemo(() => {
    const map = new Map<BallId, { pct: number; label: string }>();
    for (const b of BALL_CATALOG) {
      const r = calculateCatchProbability({ ...baseCatchInput, ball: b.id });
      map.set(b.id, { pct: r.perThrowPct, label: r.ballEffectLabel });
    }
    return map;
  }, [baseCatchInput]);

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
              <h2 className="text-base font-bold text-white">PokeInfo · Captura, Pokédex &amp; Calc "¿Sobrevivo al Crítico?"</h2>
              <p className="text-xs text-slate-400">
                100% offline para los 1.025 Pokémon (Gen 1–9): ratios exactos de captura, stats base y simulador de supervivencia ante críticos.
              </p>
            </div>
          </div>

          <div className="flex gap-1.5 rounded-xl bg-slate-950 border border-slate-800 p-1">
            <button
              type="button"
              onClick={() => setSubMode('catch')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
                subMode === 'catch'
                  ? 'bg-cyan-500 text-slate-950 shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Disc className="h-3.5 w-3.5" />
              Captura &amp; Dex
            </button>
            <button
              type="button"
              onClick={() => setSubMode('crit')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
                subMode === 'crit'
                  ? 'bg-rose-500 text-white shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Swords className="h-3.5 w-3.5" />
              ¿Sobrevivo al Crítico?
            </button>
          </div>
        </div>

        {subMode === 'crit' && (
          <div className="space-y-4">
            {/* BIG TRAFFIC-LIGHT SURVIVAL VERDICT BANNER */}
            <div
              className={`rounded-2xl border-2 p-4 space-y-2 ${
                critRes.verdict === 'safe'
                  ? 'border-emerald-400/70 bg-emerald-500/15'
                  : critRes.verdict === 'crit_risk'
                    ? 'border-amber-400/70 bg-amber-500/15'
                    : 'border-rose-500/70 bg-rose-500/15'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div
                    className={`text-xs font-black uppercase tracking-wider ${
                      critRes.verdict === 'safe'
                        ? 'text-emerald-300'
                        : critRes.verdict === 'crit_risk'
                          ? 'text-amber-300'
                          : 'text-rose-300'
                    }`}
                  >
                    {critRes.verdict === 'safe' ? '🟢 VEREDICTO LOCKE' : critRes.verdict === 'crit_risk' ? '🟡 ALERTA DE CRÍTICO' : '🔴 PELIGRO DE MUERTE'}
                  </div>
                  <div className="text-base sm:text-lg font-black text-white">{critRes.verdictLabel}</div>
                  <p className="text-xs text-slate-200 mt-0.5">{critRes.verdictDetail}</p>
                </div>

                <div className="flex flex-wrap gap-2 text-center">
                  <div className="rounded-xl bg-slate-950/80 border border-slate-800 px-3 py-2 min-w-[115px]">
                    <div className="text-[10px] font-bold uppercase text-slate-400">Golpe Normal</div>
                    <div className="text-sm font-black text-white">
                      {critRes.normalMinPct}% – {critRes.normalMaxPct}%
                    </div>
                    <div className="text-[10px] font-mono text-slate-400">
                      {critRes.normalMin}–{critRes.normalMax} / {critRes.currentHp} PS
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-950/80 border border-rose-500/40 px-3 py-2 min-w-[115px]">
                    <div className="text-[10px] font-bold uppercase text-rose-300">
                      Crítico ({critGen === 'gen35' ? '×2.0' : '×1.5'})
                    </div>
                    <div className="text-sm font-black text-rose-200">
                      {critRes.critMinPct}% – {critRes.critMaxPct}%
                    </div>
                    <div className="text-[10px] font-mono text-slate-400">
                      {critRes.critMin}–{critRes.critMax} / {critRes.currentHp} PS
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 text-[11px] font-bold text-slate-300 pt-1">
                <span className="rounded bg-slate-950/70 px-2 py-0.5">
                  Efectividad: ×{critRes.effectiveness}
                </span>
                {critRes.isStab && (
                  <span className="rounded bg-violet-500/25 px-2 py-0.5 text-violet-200">STAB ×1.5</span>
                )}
                <span className="rounded bg-slate-950/70 px-2 py-0.5 text-slate-400">
                  El Crítico ignora tus +Def/+DefEsp y Reflejo/Pantalla Luz automáticamente
                </span>
              </div>
            </div>

            {/* ATTACKER vs DEFENDER GRID */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* ATTACKER (RIVAL) */}
              <div className="rounded-2xl border border-rose-500/30 bg-slate-950/75 p-4 space-y-3">
                <div className="text-xs font-extrabold uppercase tracking-wider text-rose-300">
                  ⚔️ Rival Atacante ({attacker.name} · Est. {moveCategory === 'physical' ? 'Atk' : 'AtEsp'} {estAtkStat})
                </div>
                <input
                  value={atkQuery}
                  onChange={(e) => setAtkQuery(e.target.value)}
                  placeholder="Buscar rival (ej. Garchomp, Gyarados, Alakazam)..."
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white outline-none focus:border-rose-400"
                />
                <div className="flex flex-wrap gap-1">
                  {atkResults.map((sp) => (
                    <button
                      key={sp.key}
                      type="button"
                      onClick={() => {
                        setAttacker(sp);
                        setAtkQuery(sp.name);
                        setMoveType(sp.types[0]);
                      }}
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                        attacker.key === sp.key
                          ? 'border-rose-400 bg-rose-500/25 text-white'
                          : 'border-slate-800 bg-slate-900 text-slate-300'
                      }`}
                    >
                      {sp.name}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase">Nivel Rival</label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={atkLevel}
                      onChange={(e) => setAtkLevel(Math.max(1, Math.min(100, Number(e.target.value) || 1)))}
                      className="w-full mt-0.5 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 font-bold text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase">Tipo Ataque</label>
                    <select
                      value={moveType}
                      onChange={(e) => setMoveType(e.target.value as PokemonType)}
                      className="w-full mt-0.5 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-white"
                    >
                      {TYPE_LIST.map((t) => (
                        <option key={t} value={t}>
                          {TYPE_ES[t]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase">Categoría</label>
                    <select
                      value={moveCategory}
                      onChange={(e) => setMoveCategory(e.target.value as MoveCategory)}
                      className="w-full mt-0.5 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-white"
                    >
                      <option value="physical">Físico</option>
                      <option value="special">Especial</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase">Potencia</label>
                    <input
                      type="number"
                      min={10}
                      max={250}
                      step={5}
                      value={movePower}
                      onChange={(e) => setMovePower(Math.max(1, Number(e.target.value) || 40))}
                      className="w-full mt-0.5 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 font-bold text-amber-200"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase">Boost Rival</label>
                    <select
                      value={atkStage}
                      onChange={(e) => setAtkStage(Number(e.target.value))}
                      className="w-full mt-0.5 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-white"
                    >
                      {[-6, -4, -2, -1, 0, 1, 2, 3, 4, 6].map((s) => (
                        <option key={s} value={s}>
                          {s > 0 ? `+${s}` : s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase">Item / Clima</label>
                    <select
                      value={extraAtkMult}
                      onChange={(e) => setExtraAtkMult(Number(e.target.value))}
                      className="w-full mt-0.5 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-white"
                    >
                      <option value={1}>Normal (×1.0)</option>
                      <option value={1.2}>Objeto Tipo (×1.2)</option>
                      <option value={1.3}>Vidasfera (×1.3)</option>
                      <option value={1.5}>Cinta/Gafas/Clima (×1.5)</option>
                      <option value={2}>Potencia / Clima+Item (×2.0)</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase">Regla Crítico</label>
                    <select
                      value={critGen}
                      onChange={(e) => setCritGen(e.target.value as CritGenMode)}
                      className="w-full mt-0.5 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-white"
                    >
                      <option value="gen35">Gen 3–5 (×2.0)</option>
                      <option value="gen6plus">Gen 6–9 (×1.5)</option>
                    </select>
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input type="checkbox" checked={atkBurned} onChange={(e) => setAtkBurned(e.target.checked)} />
                  <span>Rival quemado (reduce ataques físicos a la mitad)</span>
                </label>
              </div>

              {/* DEFENDER (YOUR POKEMON) */}
              <div className="rounded-2xl border border-emerald-500/30 bg-slate-950/75 p-4 space-y-3">
                <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                  🛡️ Tu Pokémon ({defender.name} · PS {effectiveDefHp} · {moveCategory === 'physical' ? 'Def' : 'DefEsp'} {effectiveDefStat})
                </div>
                <input
                  value={defQuery}
                  onChange={(e) => setDefQuery(e.target.value)}
                  placeholder="Buscar tu Pokémon (ej. Empoleon, Snorlax, Togekiss)..."
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white outline-none focus:border-emerald-400"
                />
                <div className="flex flex-wrap gap-1">
                  {defResults.map((sp) => (
                    <button
                      key={sp.key}
                      type="button"
                      onClick={() => {
                        setDefender(sp);
                        setDefQuery(sp.name);
                        setCustomDefHp('');
                        setCustomDefStat('');
                      }}
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                        defender.key === sp.key
                          ? 'border-emerald-400 bg-emerald-500/25 text-white'
                          : 'border-slate-800 bg-slate-900 text-slate-300'
                      }`}
                    >
                      {sp.name}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase">Tu Nivel</label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={defLevel}
                      onChange={(e) => setDefLevel(Math.max(1, Math.min(100, Number(e.target.value) || 1)))}
                      className="w-full mt-0.5 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 font-bold text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase">PS Máx (Opcional)</label>
                    <input
                      type="number"
                      value={customDefHp}
                      onChange={(e) => setCustomDefHp(e.target.value)}
                      placeholder={`Est. ${estDefHp}`}
                      className="w-full mt-0.5 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase">
                      {moveCategory === 'physical' ? 'Def Exacta' : 'DefEsp Exacta'}
                    </label>
                    <input
                      type="number"
                      value={customDefStat}
                      onChange={(e) => setCustomDefStat(e.target.value)}
                      placeholder={`Est. ${estDefStat}`}
                      className="w-full mt-0.5 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase">Tu Boost Def</label>
                    <select
                      value={defStage}
                      onChange={(e) => setDefStage(Number(e.target.value))}
                      className="w-full mt-0.5 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-white"
                    >
                      {[-6, -4, -2, -1, 0, 1, 2, 3, 4, 6].map((s) => (
                        <option key={s} value={s}>
                          {s > 0 ? `+${s}` : s}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-300">
                      Tu Vida Actual: {defHpPct}% ({critRes.currentHp} / {effectiveDefHp} PS)
                    </span>
                    <div className="flex gap-1">
                      {[100, 75, 50, 25].map((v) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => setDefHpPct(v)}
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold border ${
                            defHpPct === v
                              ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                              : 'border-slate-700 bg-slate-900 text-slate-400'
                          }`}
                        >
                          {v}%
                        </button>
                      ))}
                    </div>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={100}
                    value={defHpPct}
                    onChange={(e) => setDefHpPct(Number(e.target.value))}
                    className="w-full accent-emerald-500"
                  />
                </div>

                <div className="flex flex-wrap gap-3 text-xs text-slate-300">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={hasScreen} onChange={(e) => setHasScreen(e.target.checked)} />
                    <span>Reflejo / Pantalla Luz</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={hasEviolite} onChange={(e) => setHasEviolite(e.target.checked)} />
                    <span>Mineral Evol. (×1.5 Def)</span>
                  </label>
                </div>
              </div>
            </div>
          </div>
        )}

        {subMode === 'catch' && (
          <>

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
                  Efecto Ball {catchRes.ballEffectLabel} · Estado ×{catchRes.statusMultiplier}
                  {ball === 'heavy' && (
                    <span className="text-amber-300"> · Peso: {selected.weightKg} kg</span>
                  )}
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

            {/* Ball selector (all 21 distinct-rate Poké Balls with live %) */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                <span className="font-bold text-slate-300">
                  Tipo de Poké Ball ({BALL_CATALOG.length} con ratio distinto)
                </span>
                <span className="text-[10px] text-slate-400">
                  Honor, Lujo, Amigo, Sana y Gloria usan ×1.0 (igual que Poké Ball)
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {BALL_CATALOG.map((b) => {
                  const preview = allBallPreview.get(b.id);
                  const isBoosted =
                    b.id !== 'poke' &&
                    b.id !== 'master' &&
                    preview &&
                    preview.label !== '×1' &&
                    !preview.label.startsWith('-');
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setBall(b.id)}
                      className={`rounded-lg border px-2.5 py-1.5 text-left transition-all ${
                        ball === b.id
                          ? 'border-violet-400 bg-violet-500/20 text-white'
                          : isBoosted
                            ? 'border-emerald-500/35 bg-slate-900/90 text-slate-200 hover:border-emerald-400/60'
                            : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 text-xs font-bold">
                        <span className="flex items-center gap-1.5 min-w-0">
                          <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: b.color }} />
                          <span className="truncate">{b.name}</span>
                        </span>
                        {preview && (
                          <span
                            className={`text-[10px] font-mono shrink-0 ${
                              b.id === 'beast' && preview.label === '×0.1'
                                ? 'text-rose-400'
                                : isBoosted
                                  ? 'text-emerald-300'
                                  : 'text-slate-400'
                            }`}
                          >
                            {preview.pct}%
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-1 text-[10px] text-slate-400">
                        <span className="truncate">{b.hint}</span>
                        {preview && (
                          <span className="font-mono text-[9px] text-slate-300 shrink-0">{preview.label}</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Status + Turn/Levels + Generation */}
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
                  <option value="slp">Dormido (×2.0 / ×2.5 · Ensueño ×4)</option>
                  <option value="frz">Congelado (×2.0 / ×2.5)</option>
                </select>
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-400">Turno / Nv Salvaje / Tu Nv</label>
                <div className="grid grid-cols-3 gap-1 mt-0.5">
                  <input
                    type="number"
                    min={1}
                    max={40}
                    value={turn}
                    onChange={(e) => setTurn(Math.max(1, Number(e.target.value) || 1))}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-1.5 py-1.5 text-xs text-white"
                    title="Turno actual (Veloz / Turno Ball)"
                  />
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={level}
                    onChange={(e) => setLevel(Math.max(1, Math.min(100, Number(e.target.value) || 1)))}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-1.5 py-1.5 text-xs text-white"
                    title="Nivel salvaje (Nido / Nivel Ball)"
                  />
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={playerLevel}
                    onChange={(e) => setPlayerLevel(Math.max(1, Math.min(100, Number(e.target.value) || 1)))}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-1.5 py-1.5 text-xs text-amber-200"
                    title="Nivel de tu Pokémon activo (Nivel Ball)"
                  />
                </div>
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-400">Fórmula Generación</label>
                <select
                  value={genGroup}
                  onChange={(e) => setGenGroup(e.target.value as CatchGenGroup)}
                  className="w-full mt-0.5 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-white"
                >
                  <option value="gen34">Gen 3–4 (GBA / Platino / HGSS)</option>
                  <option value="gen56">Gen 5–6 (BW2 / XY / ORAS)</option>
                  <option value="gen7">Gen 7 (Sol / Luna / USUM)</option>
                  <option value="gen89">Gen 8–9 (Espada / Escudo / SV)</option>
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
                <span>Surf / Buceo (Buceo)</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={isFishing} onChange={(e) => setIsFishing(e.target.checked)} />
                <span>Pescando (Cebo / Buceo)</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={alreadyOwned} onChange={(e) => setAlreadyOwned(e.target.checked)} />
                <span>Ya capturado (Acopio)</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sameSpeciesOppositeGender}
                  onChange={(e) => setSameSpeciesOppositeGender(e.target.checked)}
                />
                <span>Misma especie y género opuesto (Amor)</span>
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

            {/* Automatic Species Traits that affect Special Balls */}
            <div className="flex flex-wrap gap-1.5 pt-1 text-[11px]">
              <span className="rounded-md bg-slate-900 border border-slate-800 px-2 py-0.5 text-slate-300">
                ⚖️ Peso: <strong className="text-white">{selected.weightKg} kg</strong> (Peso Ball)
              </span>
              <span
                className={`rounded-md border px-2 py-0.5 ${
                  selected.baseStats.spe >= 100
                    ? 'bg-orange-500/15 border-orange-500/40 text-orange-200'
                    : 'bg-slate-900 border-slate-800 text-slate-400'
                }`}
              >
                ⚡ Vel. Base: <strong>{selected.baseStats.spe}</strong>{' '}
                {selected.baseStats.spe >= 100 ? '(Rápida Ball ×4 activa)' : '(Rápida Ball < 100)'}
              </span>
              {isMoonStoneFamily(selected.num) && (
                <span className="rounded-md bg-indigo-500/20 border border-indigo-400/40 px-2 py-0.5 text-indigo-200 font-bold">
                  🌙 Familia Piedra Lunar (Luna Ball ×4)
                </span>
              )}
              {isUltraBeast(selected.num) && (
                <span className="rounded-md bg-blue-500/20 border border-blue-400/40 px-2 py-0.5 text-blue-200 font-bold">
                  🌌 Ultraente (Ente Ball ×5)
                </span>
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
          </>
        )}
      </div>
    </div>
  );
}
