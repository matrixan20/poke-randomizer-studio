import { useMemo, useState } from 'react';
import { CheckCircle2, ShieldAlert, Trophy } from 'lucide-react';
import { GAME_LEVEL_CAPS, computeAdjustedCap } from '../core/universal/levelCaps';
import { InfoCallout } from './Controls';

export function LevelCapsTab({
  trainerLevelModifierPct,
  liveRomCaps,
  defaultGameId,
}: {
  trainerLevelModifierPct: number;
  liveRomCaps: { leader: string; cap: number }[];
  defaultGameId: string | null;
}) {
  const [selectedGame, setSelectedGame] = useState<string>(defaultGameId || 'platinum');
  const [completed, setCompleted] = useState<Record<string, boolean>>({});
  const [partyLevels, setPartyLevels] = useState<number[]>([14, 14, 13, 12, 12, 11]);

  const useLive = liveRomCaps.length > 0;
  const preset = useMemo(
    () => GAME_LEVEL_CAPS.find((g) => g.id === selectedGame) || GAME_LEVEL_CAPS[0],
    [selectedGame]
  );

  const rows = useMemo(() => {
    if (useLive) {
      return liveRomCaps.map((c, idx) => ({
        id: `live_${idx}`,
        label: `Jefe #${idx + 1}`,
        leader: c.leader,
        cap: c.cap,
      }));
    }
    return preset.caps.map((c) => ({
      id: c.id,
      label: c.label,
      leader: c.leader,
      cap: computeAdjustedCap(c.baseCap, trainerLevelModifierPct),
    }));
  }, [useLive, liveRomCaps, preset, trainerLevelModifierPct]);

  const nextBoss = rows.find((r) => !completed[r.id]) ?? rows[rows.length - 1];
  const violatingSlots = partyLevels
    .map((lv, idx) => ({ slot: idx + 1, lv }))
    .filter((x) => nextBoss && x.lv > nextBoss.cap);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 sm:p-5 space-y-4">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300 border border-amber-500/25">
              <Trophy className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Level Caps &amp; Validador Antitrampas Nuzlocke</h2>
              <p className="text-xs text-slate-400">
                {useLive
                  ? 'Mostrando los Level Caps EXACTOS extraídos de tu última ROM randomizada.'
                  : `Ajustados automáticamente a tu escalado de entrenadores (${trainerLevelModifierPct >= 0 ? '+' : ''}${trainerLevelModifierPct}%).`}
              </p>
            </div>
          </div>

          {!useLive && (
            <select
              value={selectedGame}
              onChange={(e) => {
                setSelectedGame(e.target.value);
                setCompleted({});
              }}
              className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-100 outline-none focus:border-violet-400"
            >
              {GAME_LEVEL_CAPS.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <InfoCallout>
          <strong>Nota técnica:</strong> Bloquear un combate dentro del código ASM de la ROM cambia en cada juego y no existe de forma universal en Gen 1–7. Este validador te calcula los <strong>Level Caps exactos</strong> (incluso cuando cambias el % de nivel) y verifica al instante si tu equipo cumple la regla antes de entrar al Gimnasio.
        </InfoCallout>

        {/* Party level anti-cheat checker */}
        {nextBoss && (
          <div
            className={`rounded-xl border p-4 space-y-3 ${
              violatingSlots.length > 0
                ? 'border-rose-500/50 bg-rose-500/10'
                : 'border-emerald-500/40 bg-emerald-500/10'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                  Próximo Desafío: {nextBoss.leader}
                </div>
                <div className="text-lg font-extrabold text-white">
                  Tope Máximo Permitido: <span className="text-amber-300">Nv. {nextBoss.cap}</span>
                </div>
              </div>
              {violatingSlots.length > 0 ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/20 border border-rose-400/40 px-3 py-1 text-xs font-bold text-rose-200">
                  <ShieldAlert className="h-4 w-4" />
                  BLOQUEADO ({violatingSlots.length} sobre el cap)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-3 py-1 text-xs font-bold text-emerald-200">
                  <CheckCircle2 className="h-4 w-4" />
                  EQUIPO APTO PARA COMBATIR
                </span>
              )}
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {partyLevels.map((lv, idx) => {
                const over = lv > nextBoss.cap;
                return (
                  <div
                    key={idx}
                    className={`rounded-xl border p-2 text-center ${
                      over ? 'border-rose-500 bg-rose-950/60' : 'border-slate-700 bg-slate-950/70'
                    }`}
                  >
                    <div className="text-[10px] text-slate-400">Slot {idx + 1}</div>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={lv}
                      onChange={(e) => {
                        const next = [...partyLevels];
                        next[idx] = Math.max(1, Math.min(100, Number(e.target.value) || 1));
                        setPartyLevels(next);
                      }}
                      className={`w-full mt-1 bg-transparent text-center text-base font-extrabold outline-none ${
                        over ? 'text-rose-300' : 'text-white'
                      }`}
                    />
                    <div className={`text-[10px] font-bold ${over ? 'text-rose-400' : 'text-emerald-400'}`}>
                      {over ? `+${lv - nextBoss.cap} EXCESO` : 'OK'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Full Gym/E4 Table */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {rows.map((row) => {
            const done = !!completed[row.id];
            return (
              <button
                key={row.id}
                type="button"
                onClick={() => setCompleted((prev) => ({ ...prev, [row.id]: !prev[row.id] }))}
                className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left transition-all ${
                  done
                    ? 'border-emerald-500/40 bg-emerald-500/10 opacity-70'
                    : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-[11px] text-slate-400">{row.label}</div>
                  <div className={`text-sm font-bold truncate ${done ? 'line-through text-slate-400' : 'text-white'}`}>
                    {row.leader}
                  </div>
                </div>
                <span className="shrink-0 rounded-lg bg-amber-500/15 border border-amber-500/30 px-2.5 py-1 text-xs font-extrabold text-amber-200 tabular-nums">
                  Cap Nv. {row.cap}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
