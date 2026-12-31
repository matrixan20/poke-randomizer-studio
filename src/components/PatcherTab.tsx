import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  FileCode2,
  FolderOpen,
  Layers,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import { applyRomPatch } from '../core/patcher/romPatcher';
import { CURATED_MODS, ModEntry, getModsForGame } from '../core/universal/mods';
import { InfoCallout } from './Controls';

const GAME_FILTER_PILLS: { id: string; label: string }[] = [
  { id: 'auto', label: '🎯 Mi juego cargado' },
  { id: 'all', label: 'Todos' },
  { id: 'oras', label: '3DS · ORAS' },
  { id: 'xy', label: '3DS · X/Y' },
  { id: 'usum', label: '3DS · USUM' },
  { id: 'swsh', label: 'Switch · SwSh' },
  { id: 'platinum', label: 'NDS · Platino' },
  { id: 'hgss', label: 'NDS · HGSS' },
  { id: 'bw2', label: 'NDS · BW2' },
  { id: 'emerald', label: 'GBA' },
];

export function PatcherTab({
  serverOnline,
  xdeltaAvailable,
  detectedGameId,
  detectedGameName,
}: {
  serverOnline: boolean;
  xdeltaAvailable: boolean;
  detectedGameId?: string | null;
  detectedGameName?: string | null;
}) {
  const [romFile, setRomFile] = useState<File | null>(null);
  const [patchFile, setPatchFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gameFilter, setGameFilter] = useState<string>('auto');
  const [result, setResult] = useState<{
    format: string;
    fileName: string;
    warnings: string[];
    downloadUrl?: string;
    localBytes?: Uint8Array;
  } | null>(null);

  const effectiveFilter = gameFilter === 'auto' ? detectedGameId || 'all' : gameFilter;
  const { matched, others } = useMemo(() => {
    if (effectiveFilter === 'all') return { matched: CURATED_MODS, others: [] as ModEntry[] };
    return getModsForGame(effectiveFilter);
  }, [effectiveFilter]);

  const handleApply = async () => {
    if (!romFile || !patchFile) return;
    setError(null);
    setResult(null);
    setBusy(true);

    try {
      const isXdelta = /\.(xdelta|vcdiff)$/i.test(patchFile.name);
      if (isXdelta) {
        if (!serverOnline || !xdeltaAvailable) {
          throw new Error(
            'Los parches .xdelta necesitan el Servidor Universal en tu PC (abre PokeRandomizer Studio desde el Escritorio). En modo offline solo funcionan .bps y .ips.'
          );
        }
        const r1 = await fetch('/api/patch/rom', {
          method: 'POST',
          headers: { 'X-Filename': encodeURIComponent(romFile.name) },
          body: romFile,
        });
        const j1 = await r1.json();
        if (!r1.ok) throw new Error(j1.error || 'Error subiendo ROM base');

        const r2 = await fetch(`/api/patch/apply/${j1.uploadId}`, {
          method: 'POST',
          headers: { 'X-Filename': encodeURIComponent(patchFile.name) },
          body: patchFile,
        });
        const j2 = await r2.json();
        if (!r2.ok) throw new Error(j2.error || 'Error aplicando parche xdelta');

        setResult({
          format: j2.format,
          fileName: j2.fileName,
          warnings: j2.warnings || [],
          downloadUrl: j2.downloadUrl,
        });
      } else {
        const romBytes = new Uint8Array(await romFile.arrayBuffer());
        const patchBytes = new Uint8Array(await patchFile.arrayBuffer());
        const res = applyRomPatch(romBytes, patchBytes);
        const ext = romFile.name.includes('.') ? romFile.name.slice(romFile.name.lastIndexOf('.')) : '.rom';
        const patchBase = patchFile.name.replace(/\.(bps|ips)$/i, '') || 'patched';
        setResult({
          format: res.format,
          fileName: `${patchBase}${ext}`,
          warnings: res.warnings,
          localBytes: res.patchedRom,
        });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al aplicar el parche');
    } finally {
      setBusy(false);
    }
  };

  const handleDownload = () => {
    if (!result) return;
    if (result.downloadUrl) {
      window.location.href = result.downloadUrl;
      return;
    }
    if (result.localBytes) {
      const blob = new Blob([result.localBytes.buffer as ArrayBuffer], { type: 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = result.fileName;
      a.click();
      URL.revokeObjectURL(url);
    }
  };

  return (
    <div className="space-y-5">
      {/* 3DS QUICK GUIDE (so nobody ever wonders what to do with the .zip!) */}
      <div className="rounded-2xl border border-cyan-500/35 bg-cyan-500/10 p-4 space-y-2">
        <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-cyan-200">
          <FolderOpen className="h-4 w-4 text-cyan-300 shrink-0" />
          <span>¿Cómo se ponen los mods de 3DS (Zafiro Alfa / Rubí Omega / Ultrasol) en Citra / Azahar?</span>
        </div>
        <ol className="text-xs text-slate-200 space-y-1 list-decimal list-inside leading-relaxed">
          <li>
            <strong>Si solo randomizaste en el Paso 1 (LayeredFS `.zip`):</strong> NO necesitas bajar ningún otro mod. Abre Citra/Azahar con tu ROM base → clic derecho sobre el juego → <strong>"Abrir ubicación de mods"</strong> → descomprime ahí el `.zip` que descargaste (debe quedar la carpeta <code className="text-cyan-200">romfs/</code> adentro) y abre el juego normal.
          </li>
          <li>
            <strong>Si generaste `.cxi` completo (LayeredFS desactivado):</strong> solo abre ese `.cxi` directo en Citra/Azahar sin tocar ninguna carpeta de mods.
          </li>
          <li>
            <strong>Si además quieres poner un mod extra (ej. Sin Bordes / 60 FPS / hack de expansión):</strong> mira los compatibles con tu juego aquí abajo.
          </li>
        </ol>
      </div>

      {/* AUTO-MATCHED CURATED MODS HUB */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300 border border-violet-500/20">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                Mods Disponibles {detectedGameName && gameFilter === 'auto' ? `para ${detectedGameName}` : '(Gen 3 a Gen 8)'}
              </h2>
              <p className="text-xs text-slate-400">
                Reconoce automáticamente el juego que cargaste en el Paso 1 y te muestra sus mods compatibles con enlace oficial y pasos exactos.
              </p>
            </div>
          </div>
        </div>

        {/* Game filter pills */}
        <div className="flex flex-wrap gap-1.5">
          {GAME_FILTER_PILLS.map((pill) => {
            const disabled = pill.id === 'auto' && !detectedGameId;
            const active = gameFilter === pill.id || (pill.id === 'all' && gameFilter === 'auto' && !detectedGameId);
            return (
              <button
                key={pill.id}
                type="button"
                disabled={disabled}
                onClick={() => setGameFilter(pill.id)}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-all disabled:opacity-40 ${
                  active
                    ? 'border-violet-400 bg-violet-500/25 text-white'
                    : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-slate-200'
                }`}
              >
                {pill.id === 'auto' && detectedGameName ? `🎯 ${detectedGameName}` : pill.label}
              </button>
            );
          })}
        </div>

        {matched.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {matched.map((mod) => (
              <ModCard key={mod.id} mod={mod} highlighted={Boolean(detectedGameId && mod.gameIds.includes(detectedGameId))} />
            ))}
          </div>
        ) : (
          <InfoCallout>
            No hay mods específicos registrados para ese filtro todavía. Pulsa <strong>"Todos"</strong> arriba para ver el catálogo completo.
          </InfoCallout>
        )}

        {others.length > 0 && effectiveFilter !== 'all' && (
          <details className="rounded-xl border border-slate-800 bg-slate-950/50 p-3">
            <summary className="cursor-pointer text-xs font-bold text-slate-400 hover:text-slate-200">
              Ver otros mods de otras generaciones ({others.length})
            </summary>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
              {others.map((mod) => (
                <ModCard key={mod.id} mod={mod} highlighted={false} />
              ))}
            </div>
          </details>
        )}
      </div>

      {/* UNIVERSAL PATCHER (.XDELTA / .BPS / .IPS) */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 sm:p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-300 border border-cyan-500/20">
            <Layers className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-100">
              Parcheador de Archivos ({serverOnline && xdeltaAvailable ? '.XDELTA + .BPS + .IPS' : '.BPS + .IPS'})
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
              Úsalo cuando un mod venga en formato parche (<code>.xdelta</code>, <code>.bps</code> o <code>.ips</code>) para aplicarlo sobre tu ROM base limpia.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="cursor-pointer rounded-xl border border-dashed border-slate-700 hover:border-cyan-400 bg-slate-950/60 p-4 flex flex-col items-center justify-center text-center gap-2 transition-colors">
            <Upload className="h-5 w-5 text-cyan-400" />
            <span className="text-sm font-semibold text-slate-200 break-all">
              {romFile ? romFile.name : '1. Cargar ROM Base (.nds / .gba / .3ds)'}
            </span>
            <span className="text-[11px] text-slate-500">
              {romFile ? `${(romFile.size / 1024 / 1024).toFixed(2)} MB` : 'Toca para seleccionar tu ROM limpia'}
            </span>
            <input
              type="file"
              accept=".nds,.gba,.gbc,.gb,.3ds,.cia,.cxi"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                setRomFile(f);
                setResult(null);
                setError(null);
              }}
            />
          </label>

          <label className="cursor-pointer rounded-xl border border-dashed border-slate-700 hover:border-violet-400 bg-slate-950/60 p-4 flex flex-col items-center justify-center text-center gap-2 transition-colors">
            <FileCode2 className="h-5 w-5 text-violet-400" />
            <span className="text-sm font-semibold text-slate-200 break-all">
              {patchFile ? patchFile.name : '2. Cargar Parche (.xdelta / .bps / .ips)'}
            </span>
            <span className="text-[11px] text-slate-500">
              {patchFile
                ? `${(patchFile.size / 1024 / 1024).toFixed(2)} MB`
                : serverOnline && xdeltaAvailable
                ? 'Soporta .xdelta (xdelta3 nativo), .bps y .ips'
                : 'En modo offline soporta .bps y .ips'}
            </span>
            <input
              type="file"
              accept=".xdelta,.vcdiff,.bps,.ips"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                setPatchFile(f);
                setResult(null);
                setError(null);
              }}
            />
          </label>
        </div>

        <button
          type="button"
          disabled={!romFile || !patchFile || busy}
          onClick={handleApply}
          className="w-full rounded-xl bg-gradient-to-r from-cyan-500 to-violet-500 px-4 py-3 text-sm font-bold text-white shadow-lg disabled:opacity-40 disabled:cursor-not-allowed hover:brightness-110 transition-all"
        >
          {busy ? 'Aplicando parche...' : 'Aplicar Parche'}
        </button>

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200 flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        {result && (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 space-y-3">
            <div className="flex items-center gap-2 text-emerald-300 font-bold text-sm">
              <CheckCircle2 className="h-5 w-5" />
              <span>¡Parche {result.format} aplicado! Archivo: {result.fileName}</span>
            </div>
            {result.warnings.length > 0 && (
              <div className="space-y-1 text-xs text-amber-300">
                {result.warnings.map((w, i) => (
                  <div key={i}>⚠ {w}</div>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={handleDownload}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold py-2.5 text-sm transition-colors"
            >
              <Download className="h-4 w-4" />
              Descargar ROM Parcheada
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function ModCard({ mod, highlighted }: { mod: ModEntry; highlighted: boolean }) {
  return (
    <div
      className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 ${
        highlighted
          ? 'border-violet-400/50 bg-violet-500/10'
          : 'border-slate-800 bg-slate-950/70'
      }`}
    >
      <div className="space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-[11px] font-bold text-cyan-300">
              {mod.gen} · {mod.format}
            </div>
            <h3 className="text-sm font-bold text-white">{mod.name}</h3>
            <div className="text-[11px] text-slate-400">Base: {mod.baseGame}</div>
          </div>
          <span
            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold border ${
              mod.randomizerCompatible === 'Completa'
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                : mod.randomizerCompatible === 'Parcial'
                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
                  : 'border-sky-500/40 bg-sky-500/15 text-sky-200'
            }`}
          >
            {mod.randomizerCompatible}
          </span>
        </div>

        <div className="flex flex-wrap gap-1">
          {mod.features.map((f, i) => (
            <span
              key={i}
              className="rounded-md bg-slate-900 border border-slate-800 px-2 py-0.5 text-[10px] text-slate-300"
            >
              {f}
            </span>
          ))}
        </div>

        <div className="rounded-lg border border-slate-800/90 bg-slate-950/80 p-2.5 space-y-1 text-[11px] text-slate-300">
          <div className="font-bold text-slate-200">Cómo instalarlo:</div>
          {mod.installSteps.map((s, i) => (
            <div key={i}>• {s}</div>
          ))}
          <div className="text-cyan-300 pt-1">💡 {mod.withRandomizerNote}</div>
        </div>
      </div>

      <a
        href={mod.officialUrl}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center justify-between gap-2 rounded-lg border border-violet-500/40 bg-violet-500/15 hover:bg-violet-500/25 px-3 py-2 text-xs font-bold text-violet-100 transition-colors"
      >
        <span className="inline-flex items-center gap-1.5 min-w-0">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-300 shrink-0" />
          <span className="truncate">{mod.sourceLabel}</span>
        </span>
        <ExternalLink className="h-3.5 w-3.5 shrink-0" />
      </a>
    </div>
  );
}
