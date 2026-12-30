import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  FileCode2,
  Layers,
  Sparkles,
  Upload,
} from 'lucide-react';
import { applyRomPatch } from '../core/patcher/romPatcher';
import { CURATED_MODS } from '../core/universal/mods';
import { InfoCallout } from './Controls';

export function PatcherTab({ serverOnline, xdeltaAvailable }: { serverOnline: boolean; xdeltaAvailable: boolean }) {
  const [romFile, setRomFile] = useState<File | null>(null);
  const [patchFile, setPatchFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    format: string;
    fileName: string;
    warnings: string[];
    downloadUrl?: string;
    localBytes?: Uint8Array;
  } | null>(null);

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
            'Los parches .xdelta necesitan el Servidor Universal en tu PC (haz doble clic en Iniciar_PokeRandomizer_Universal.bat). En modo offline solo funcionan .bps y .ips.'
          );
        }
        // Step 1: stream base ROM
        const r1 = await fetch('/api/patch/rom', {
          method: 'POST',
          headers: { 'X-Filename': encodeURIComponent(romFile.name) },
          body: romFile,
        });
        const j1 = await r1.json();
        if (!r1.ok) throw new Error(j1.error || 'Error subiendo ROM base');

        // Step 2: stream xdelta patch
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
        // Pure browser offline BPS / IPS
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
      {/* Universal Patcher */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 sm:p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-300 border border-cyan-500/20">
            <Layers className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-100">
              Parcheador Universal de Mods ({serverOnline && xdeltaAvailable ? '.XDELTA + .BPS + .IPS' : '.BPS + .IPS'})
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
              Aplica mods de mejora (Pokémon que te siguen, Tipo Hada, expansión de Pokémon/ataques/mentas) a tu ROM
              base y luego pásala por la pestaña <strong>Randomizer</strong>.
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

      {/* Curated Mods Hub */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 sm:p-5 space-y-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-violet-300 border border-violet-500/20">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">Hub de Mods Compatibles (Gen 3 a Gen 7)</h2>
            <p className="text-xs text-slate-400">
              Mods hechos por la comunidad para añadir Pokémon que te siguen, Tipo Hada, expansiones de Pokédex, Mentas y mejoras QoL.
            </p>
          </div>
        </div>

        <InfoCallout>
          Funciones de motor como <strong>Pokémon que te siguen</strong>, <strong>Mentas/Cápsulas Habilidad</strong> o{' '}
          <strong>añadir los 1,025 Pokémon nuevos</strong> dependen del código de cada juego. El mejor flujo es parchear
          primero tu ROM con uno de estos mods oficiales y luego randomizarla aquí.
        </InfoCallout>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {CURATED_MODS.map((mod) => (
            <div
              key={mod.id}
              className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-bold text-cyan-300">{mod.gen}</div>
                    <h3 className="text-sm font-bold text-white">{mod.name}</h3>
                    <div className="text-[11px] text-slate-500">Base: {mod.baseGame}</div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold border ${
                      mod.randomizerCompatible === 'Completa'
                        ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                        : 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                    }`}
                  >
                    {mod.randomizerCompatible}
                  </span>
                </div>
                <ul className="space-y-1 text-xs text-slate-300">
                  {mod.features.map((f, i) => (
                    <li key={i} className="flex items-center gap-1.5">
                      <span className="h-1.5 w-1.5 rounded-full bg-violet-400 shrink-0" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <a
                href={mod.officialUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 hover:border-violet-400 px-3 py-1.5 text-xs font-bold text-slate-200 transition-colors"
              >
                <span>Ver página oficial ({mod.format})</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
