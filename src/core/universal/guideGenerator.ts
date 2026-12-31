// Anti-Spoiler Interactive HTML Guide Generator (works 100% offline in PC & mobile browsers)
// Parses UPR-FVX v1.6.4 logs and PokeRandomizer Studio Offline DS logs into:
//   1) Spoiler-Free Zone: Evolution changes search, Rules/Seed/PRS2 code, Exact Level Caps, QoL & Move updates
//   2) Locked Spoiler Zone (requires explicit confirmation): Starters, Wild Encounters, Trainers, Stats/Abilities, Movesets, TMs, Shops, Statics

import { UniversalSettings, encodeUniversalCode } from './settings';

export interface EvolutionChangeEntry {
  from: string;
  to: string;
  method: string;
  raw: string;
}

export interface MoveChangeEntry {
  name: string;
  detail: string;
}

export interface GuideSpoilerSection {
  id: string;
  title: string;
  count: number;
  content: string;
}

export interface ParsedGuideData {
  gameName: string;
  seed: string;
  shareCode: string;
  generatedAt: string;
  starters: string[];
  levelCaps: { leader: string; cap: number; hasMega?: boolean; pokemonCount?: number }[];
  appliedTweaks: string[];
  overviewLines: string[];
  evolutionChanges: EvolutionChangeEntry[];
  moveChanges: MoveChangeEntry[];
  qolSummary: string[];
  spoilerSections: GuideSpoilerSection[];
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function translateEvoMethod(raw: string): string {
  return raw
    .replace(/now evolves into/gi, 'ahora evoluciona a')
    .replace(/Level-up,\s*lvl\.\s*(\d+)\+/gi, 'Subir de nivel al Nv. $1')
    .replace(/Level-up,\s*holding\s+([^(]+)/gi, 'Subir de nivel llevando $1')
    .replace(/Level-up,\s*knowing\s+([^(]+)/gi, 'Subir de nivel conociendo $1')
    .replace(/Level-up,\s*high friendship/gi, 'Subir de nivel con amistad alta')
    .replace(/Level-up,\s*in\s+([^(]+)/gi, 'Subir de nivel en $1')
    .replace(/Use\s+([^(]+)/gi, 'Usar $1')
    .replace(/Trade,\s*holding\s+([^(]+)/gi, 'Intercambio llevando $1')
    .replace(/\bTrade\b/gi, 'Intercambio')
    .replace(/\(estimated evo lvl\.\s*(\d+)\)/gi, '(aprox. Nv. $1)')
    .replace(/at level (\d+)/gi, 'al Nivel $1')
    .replace(/Level (\d+)/gi, 'Nivel $1')
    .replace(/when leveled up holding/gi, 'subiendo de nivel llevando')
    .replace(/by using (?:a |an )?/gi, 'usando ')
    .replace(/at high friendship/gi, 'por alta amistad')
    .replace(/with max beauty/gi, 'por belleza máxima')
    .replace(/during the day/gi, 'de día')
    .replace(/during the night/gi, 'de noche')
    .replace(/knowing/gi, 'conociendo')
    .replace(/\(was:/gi, '(antes:')
    .trim();
}

function titleCaseMon(s: string): string {
  const t = s.trim();
  if (!t) return '';
  if (t === t.toUpperCase() && t.length > 1) {
    return t.charAt(0) + t.slice(1).toLowerCase();
  }
  return t;
}

export function parseGuideFromLog(
  logText: string,
  meta: {
    gameName: string;
    seed: string;
    settings?: UniversalSettings;
    levelCaps?: { leader: string; cap: number }[];
    starters?: string[];
    appliedTweaks?: string[];
  }
): ParsedGuideData {
  const lines = logText.split(/\r?\n/);
  const starters: string[] = [...(meta.starters || [])];
  const levelCaps: { leader: string; cap: number }[] = [...(meta.levelCaps || [])];
  const appliedTweaks: string[] = [...(meta.appliedTweaks || [])];
  const overviewLines: string[] = [];
  const evolutionChanges: EvolutionChangeEntry[] = [];
  const moveChanges: MoveChangeEntry[] = [];

  const sectionBuckets = new Map<string, { title: string; lines: string[] }>();

  const SECTION_MAP: Record<string, string> = {
    SRPK: 'Iniciales',
    PKST: 'Stats, Tipos y Habilidades',
    PKBS: 'Stats, Tipos y Habilidades',
    PKEV: 'Todas las Evoluciones',
    PKMV: 'Movimientos por Nivel',
    WDPK: 'Rutas y Encuentros Salvajes',
    TRPK: 'Entrenadores y Jefes',
    STPK: 'Estáticos, Legendarios y Regalos',
    SHMS: 'Tiendas (Marts)',
    TMMV: 'Movimientos en MTs',
    TMCB: 'Compatibilidad de MTs',
    TMCM: 'Compatibilidad de MTs',
    MTMV: 'Movimientos de Tutores',
    MTCB: 'Compatibilidad de Tutores',
    MTCM: 'Compatibilidad de Tutores',
    IGTR: 'Intercambios con NPCs',
    PUMS: 'Objetos de Recogida (Pickup)',
    TPEF: 'Tabla de Efectividad de Tipos',
    FITM: 'Objetos en el Suelo',
  };

  let curTag = '';
  let curPlainHeading = '';
  let inTweaks = false;

  for (const rawLine of lines) {
    const line = rawLine.trim();

    // Detect UPR-FVX tagged section headers like "--Removing Impossible Evolutions-- {RMEV}" or "(Star...) {SRPK}"
    const tagMatch = line.match(/\{([A-Z0-9]{4})\}/);
    if (tagMatch && (line.startsWith('--') || line.startsWith('(') || line.startsWith('=='))) {
      curTag = tagMatch[1];
      curPlainHeading = line;
      inTweaks = false;
      continue;
    }

    // Detect plain section headers (both UPR-FVX & Offline DS log)
    if (
      (line.startsWith('--') && line.endsWith('--') && line.length > 6) ||
      (line.startsWith('===') && line.endsWith('===') && line.length > 8)
    ) {
      curPlainHeading = line.replace(/^[-=\s]+|[-=\s]+$/g, '');
      curTag = '';
      inTweaks = false;
      continue;
    }

    if (line.startsWith('=====')) {
      curTag = '';
      curPlainHeading = '';
      inTweaks = false;
      continue;
    }

    const headingLower = curPlainHeading.toLowerCase();

    // 1) Overview & Tweaks
    if (curTag === 'OVRD' || headingLower.includes('resumen') || headingLower.includes('overview')) {
      if (line.startsWith('The following Misc. Tweaks')) {
        inTweaks = true;
        continue;
      }
      if (inTweaks) {
        if (!line) inTweaks = false;
        else if (!appliedTweaks.includes(line)) appliedTweaks.push(line);
      } else if (line && line.includes(':') && !line.startsWith('Randomizer')) {
        overviewLines.push(line);
      }
      continue;
    }

    // 2) Level Caps
    if (curTag === 'LVLC' || headingLower.includes('level cap')) {
      const m = line.match(/^(.+?)\s*[-:]\s*(?:Level Cap:\s*|Nv\.\s*)(\d+)/i);
      if (m && !levelCaps.some((c) => c.leader === m[1].trim())) {
        levelCaps.push({ leader: m[1].trim(), cap: Number(m[2]) });
      }
      continue;
    }

    // 3) Starters
    if (curTag === 'SRPK' || headingLower.includes('iniciales') || headingLower.includes('starter')) {
      const m = line.match(/^(?:Set starter \d+ to|Inicial \d+:)\s*(.+)$/i);
      if (m && !starters.includes(m[1].trim())) starters.push(m[1].trim());
    }

    // 4) Evolution changes (SAFE / SPOILER-FREE!)
    const isEvoSection =
      curTag === 'PKEI' ||
      curTag === 'RMEV' ||
      curTag === 'CDEV' ||
      curTag === 'EVOL' ||
      headingLower.includes('evolution improvement') ||
      headingLower.includes('impossible evolution') ||
      headingLower.includes('condensed level evolution') ||
      headingLower.includes('evoluci');

    if (isEvoSection && line && !line.startsWith('---') && !line.startsWith('FROM') && !line.startsWith('POKEMON')) {
      // Format 0 (Real UPR-FVX v1.6.4 {PKEI} pipe-delimited 4-column table):
      // KADABRA | ALAKAZAM | Trade (estimated evo lvl. 38) | Level-up, lvl. 38+
      if (line.includes('|')) {
        const cols = line.split('|').map((c) => c.trim());
        if (cols.length >= 4 && cols[0] && cols[1] && cols[3] && !/^(old|from|pokemon|species)$/i.test(cols[0])) {
          evolutionChanges.push({
            from: titleCaseMon(cols[0]),
            to: titleCaseMon(cols[1]),
            method: `${translateEvoMethod(cols[3])} (antes: ${translateEvoMethod(cols[2])})`,
            raw: line,
          });
          continue;
        }
      }
      // Format A: "Haunter now evolves into Gengar at level 37"
      const mNow = line.match(/^([A-Za-z0-9'\-.\s♀♂]+?)\s+now evolves into\s+([A-Za-z0-9'\-.\s♀♂]+?)\s+(.+)$/i);
      if (mNow) {
        evolutionChanges.push({
          from: titleCaseMon(mNow[1]),
          to: titleCaseMon(mNow[2]),
          method: translateEvoMethod(mNow[3].trim()),
          raw: line,
        });
        continue;
      }
      // Format B: "Gabite -> Garchomp: Nivel 40 (antes 48)" or "Haunter -> Gengar at Level 37"
      const mArrow = line.match(/^([A-Za-z0-9'\-.\s♀♂]+?)\s*(?:->|→)\s*([A-Za-z0-9'\-.\s♀♂]+?)(?:\s*[:(]\s*|\s+)(.+)$/);
      if (mArrow) {
        evolutionChanges.push({
          from: titleCaseMon(mArrow[1]),
          to: titleCaseMon(mArrow[2]),
          method: translateEvoMethod(mArrow[3].replace(/\)$/, '').trim()),
          raw: line,
        });
        continue;
      }
    }

    // 5) Updated moves / move buffs (SAFE / SPOILER-FREE!)
    const isMoveUpdateSection =
      curTag === 'MVEU' ||
      curTag === 'MVUP' ||
      headingLower.includes('move update') ||
      headingLower.includes('updated move') ||
      headingLower.includes('actualizacion de movimientos') ||
      headingLower.includes('movimientos actualizados');
    if (isMoveUpdateSection && line && !line.startsWith('---')) {
      if (line.includes(':')) {
        const idx = line.indexOf(':');
        moveChanges.push({
          name: titleCaseMon(line.slice(0, idx)),
          detail: line.slice(idx + 1).trim(),
        });
        continue;
      } else if (line.includes('|')) {
        const cols = line.split('|').map((c) => c.trim());
        if (cols.length >= 2 && cols[0] && !/^(move|name|num)$/i.test(cols[0])) {
          moveChanges.push({
            name: titleCaseMon(cols[0]),
            detail: cols.slice(1).filter(Boolean).join(' · '),
          });
          continue;
        }
      }
    }

    // 6) Spoiler sections
    let bucketKey = '';
    let bucketTitle = '';
    if (curTag && SECTION_MAP[curTag]) {
      bucketKey = curTag;
      bucketTitle = SECTION_MAP[curTag];
    } else if (headingLower.includes('entrenador') || headingLower.includes('trainer')) {
      bucketKey = 'TRPK';
      bucketTitle = SECTION_MAP.TRPK;
    } else if (headingLower.includes('ruta') || headingLower.includes('wild') || headingLower.includes('salvaje')) {
      bucketKey = 'WDPK';
      bucketTitle = SECTION_MAP.WDPK;
    } else if (headingLower.includes('tienda') || headingLower.includes('shop') || headingLower.includes('mart')) {
      bucketKey = 'SHMS';
      bucketTitle = SECTION_MAP.SHMS;
    } else if (headingLower.includes('static') || headingLower.includes('estatic') || headingLower.includes('regalo')) {
      bucketKey = 'STPK';
      bucketTitle = SECTION_MAP.STPK;
    } else if (headingLower.includes('base stat') || headingLower.includes('habilidad')) {
      bucketKey = 'PKBS';
      bucketTitle = SECTION_MAP.PKBS;
    } else if (headingLower.includes('moveset') || headingLower.includes('movimientos por nivel')) {
      bucketKey = 'PKMV';
      bucketTitle = SECTION_MAP.PKMV;
    } else if (headingLower.includes('tm compat') || headingLower.includes('mt')) {
      bucketKey = 'TMCM';
      bucketTitle = SECTION_MAP.TMCM;
    } else if (headingLower.includes('tutor')) {
      bucketKey = 'MTCM';
      bucketTitle = SECTION_MAP.MTCM;
    }

    if (bucketKey && line) {
      let b = sectionBuckets.get(bucketKey);
      if (!b) {
        b = { title: bucketTitle, lines: [] };
        sectionBuckets.set(bucketKey, b);
      }
      b.lines.push(rawLine);
    }
  }

  // Build QoL summary from settings if provided
  const qolSummary: string[] = [];
  const s = meta.settings;
  if (s) {
    if (s.shopsAddCheapRareCandies) qolSummary.push('Carameloraros a 10₽ añadidos en la tienda principal');
    if (s.shopsSecondaryMode === 'random_100') qolSummary.push('Segundo vendedor / tiendas especiales 100% aleatorios');
    if (s.tweakReusableTMs) qolSummary.push('MTs infinitas (reutilizables)');
    if (s.tweakForgettableHMs) qolSummary.push('MOs olvidables normalmente');
    if (s.updateMovesToLatest) qolSummary.push('Movimientos actualizados a última generación (ej. Chupavidas 80 BP)');
    if (s.updateBaseStatsToLatest) qolSummary.push('Estadísticas base actualizadas a última generación');
    if (s.evosMakeEasier) qolSummary.push(`Evoluciones facilitadas (pseudolegendarios tope Nv. ${s.evosEasierMaxLevel})`);
    if (s.evosRemoveImpossible) qolSummary.push('Evoluciones por intercambio / imposibles eliminadas');
    if (s.banWonderGuard) qolSummary.push('Habilidad Superguarda (Wonder Guard) baneada');
    if (s.trainersBossExtraPokemon > 0) qolSummary.push(`Jefes con +${s.trainersBossExtraPokemon} Pokémon extra (tope estricto 6)`);
    if (s.trainersLevelModifierPct !== 0) {
      const sign = s.trainersLevelModifierPct > 0 ? '+' : '';
      qolSummary.push(`Nivel de entrenadores: ${sign}${s.trainersLevelModifierPct}%`);
    }
    if (s.wildLevelModifierPct !== 0) {
      const sign = s.wildLevelModifierPct > 0 ? '+' : '';
      qolSummary.push(`Nivel de Pokémon salvajes: ${sign}${s.wildLevelModifierPct}%`);
    }
    if (s.learnsetsReorderByPower) qolSummary.push('Movimientos progresivos (ordenados por potencia)');
    if (s.evosForceGrowth) qolSummary.push('Pokémon progresivos (evoluciones siempre aumentan BST)');
    if (s.tweakFastestText) qolSummary.push('Textos instantáneos');
    if (s.tweakRunningShoesIndoors) qolSummary.push('Correr en interiores activado');
    if (s.tweakNoEvYields) qolSummary.push('Sin ganancia de EVs (modo Hardcore Locke)');
    if (s.tweakRandomizeCatchingTutorial) qolSummary.push('Tutorial de captura randomizado');
    if (s.abilitiesMode === 'random' && !s.abilitiesFollowMegas) qolSummary.push('Habilidades de Mega Evoluciones aleatorias independientes');
  }

  // Subtle Mega-only & Boss Team Size hints (NEVER spoils trainer's main type or species!)
  const trainerLines = sectionBuckets.get('TRPK')?.lines || [];
  if (trainerLines.length > 0 && levelCaps.length > 0) {
    const megaRegex = /@\s*[A-Za-z]+(?:ite(?:\s+[XY])?|Red Orb|Blue Orb)\b|\(Mega\)/i;
    for (let i = 0; i < trainerLines.length; i++) {
      const line = trainerLines[i];
      const lowerLine = line.toLowerCase();
      // Extract actual boss team size from UPR-FVX trainer summary lines (e.g. "#12 (Leader Roxanne) - Lv14 ..., Lv14 ...")
      const lvMatches = line.match(/\bLv\.?\s*\d+/gi);
      if (lvMatches && lvMatches.length >= 1 && lvMatches.length <= 6) {
        for (const cap of levelCaps) {
          const leaderTokens = cap.leader
            .split(/[()—/-]+/)
            .map((t) => t.trim().toLowerCase())
            .filter((t) => t.length >= 3);
          if (leaderTokens.some((tok) => lowerLine.includes(tok))) {
            const capObj = cap as { leader: string; cap: number; hasMega?: boolean; pokemonCount?: number };
            if (!capObj.pokemonCount || lvMatches.length > capObj.pokemonCount) {
              capObj.pokemonCount = lvMatches.length;
            }
          }
        }
      }
      if (!megaRegex.test(line)) continue;
      // Look backward up to 8 lines for the trainer header matching one of our level cap leaders
      const ctxWindow = trainerLines.slice(Math.max(0, i - 8), i + 1).join(' ').toLowerCase();
      for (const cap of levelCaps) {
        const leaderToken = cap.leader.split(/[(—-]/)[0].trim().toLowerCase();
        if (leaderToken.length >= 3 && ctxWindow.includes(leaderToken)) {
          (cap as { leader: string; cap: number; hasMega?: boolean }).hasMega = true;
        }
      }
    }
  }

  // Fallback: if no specific spoiler sections matched, include full log as a single spoiler section
  const spoilerSections: GuideSpoilerSection[] = [];
  if (starters.length > 0 && !sectionBuckets.has('SRPK')) {
    spoilerSections.push({
      id: 'SRPK',
      title: 'Iniciales',
      count: starters.length,
      content: starters.map((st, i) => `Inicial #${i + 1}: ${st}`).join('\n'),
    });
  }
  for (const [id, b] of sectionBuckets.entries()) {
    spoilerSections.push({
      id,
      title: b.title,
      count: b.lines.length,
      content: b.lines.join('\n'),
    });
  }
  if (spoilerSections.length === 0 && logText.trim()) {
    spoilerSections.push({
      id: 'FULL',
      title: 'Log Completo',
      count: lines.length,
      content: logText,
    });
  }

  return {
    gameName: meta.gameName,
    seed: meta.seed,
    shareCode: meta.settings ? encodeUniversalCode(meta.settings) : '',
    generatedAt: new Date().toLocaleString('es-CL'),
    starters,
    levelCaps,
    appliedTweaks,
    overviewLines,
    evolutionChanges,
    moveChanges,
    qolSummary,
    spoilerSections,
  };
}

/**
 * Generates a self-contained single-file HTML Guide that works 100% offline on PC and Android/iOS.
 */
export function generateAntiSpoilerGuideHtml(data: ParsedGuideData): string {
  const safeJson = JSON.stringify(data).replace(/</g, '\\u003c');
  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Guía Anti-Spoiler — ${escapeHtml(data.gameName)} (${escapeHtml(data.seed)})</title>
<style>
  :root {
    --bg: #020617;
    --card: #0f172a;
    --card2: #1e293b;
    --border: #334155;
    --text: #f1f5f9;
    --muted: #94a3b8;
    --accent: #8b5cf6;
    --emerald: #10b981;
    --amber: #f59e0b;
    --rose: #f43f5e;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
    background: var(--bg); color: var(--text); line-height: 1.5; padding: 16px;
  }
  .wrap { max-width: 1020px; margin: 0 auto; display: flex; flex-direction: column; gap: 16px; }
  .hero {
    background: linear-gradient(135deg, rgba(139,92,246,.22), rgba(16,185,129,.12));
    border: 1px solid rgba(139,92,246,.4); border-radius: 18px; padding: 20px;
  }
  .hero h1 { margin: 0 0 6px; font-size: 1.4rem; }
  .badges { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
  .badge {
    font-size: 12px; font-weight: 700; padding: 4px 10px; border-radius: 999px;
    background: rgba(15,23,42,.85); border: 1px solid var(--border); color: #e2e8f0;
  }
  .badge.safe { border-color: rgba(16,185,129,.5); color: #6ee7b7; }
  .badge.code { font-family: ui-monospace, monospace; cursor: pointer; border-color: rgba(139,92,246,.5); color: #ddd6fe; }
  .card {
    background: var(--card); border: 1px solid #1e293b; border-radius: 16px; padding: 18px;
  }
  .card h2 { margin: 0 0 6px; font-size: 1.05rem; display: flex; align-items: center; gap: 8px; }
  .sub { margin: 0 0 12px; font-size: 13px; color: var(--muted); }
  .search {
    width: 100%; padding: 11px 14px; border-radius: 12px; border: 1px solid var(--border);
    background: var(--bg); color: var(--text); font-size: 14px; outline: none;
  }
  .search:focus { border-color: var(--accent); }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 10px; margin-top: 12px; }
  .evo-item {
    background: rgba(2,6,23,.7); border: 1px solid #1e293b; border-radius: 12px; padding: 10px 12px;
  }
  .evo-title { font-weight: 700; font-size: 13px; color: #f8fafc; }
  .evo-arrow { color: var(--emerald); margin: 0 4px; }
  .evo-method { font-size: 12px; color: #cbd5e1; margin-top: 3px; }
  .pill-list { display: flex; flex-wrap: wrap; gap: 8px; }
  .pill {
    font-size: 12px; padding: 6px 10px; border-radius: 10px;
    background: rgba(16,185,129,.12); border: 1px solid rgba(16,185,129,.3); color: #a7f3d0;
  }
  .cap-row {
    display: flex; align-items: center; justify-content: space-between;
    padding: 9px 12px; border-radius: 10px; border: 1px solid #1e293b; background: rgba(2,6,23,.65);
    cursor: pointer; user-select: none;
  }
  .cap-row.done { opacity: .55; text-decoration: line-through; }
  .cap-lv { font-weight: 800; color: #fcd34d; font-size: 13px; }
  .spoiler-lock {
    text-align: center; padding: 28px 16px; border: 1px dashed rgba(244,63,94,.45);
    border-radius: 14px; background: rgba(244,63,94,.06);
  }
  .btn {
    border: none; border-radius: 11px; padding: 10px 16px; font-weight: 700; font-size: 13px;
    cursor: pointer; color: #fff; background: var(--rose);
  }
  .btn.sec { background: var(--card2); border: 1px solid var(--border); color: var(--text); }
  .tabs { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
  .tab {
    padding: 7px 12px; border-radius: 9px; border: 1px solid var(--border);
    background: var(--bg); color: var(--muted); font-size: 12px; font-weight: 700; cursor: pointer;
  }
  .tab.active { background: var(--accent); border-color: var(--accent); color: #fff; }
  pre {
    margin: 10px 0 0; padding: 14px; border-radius: 12px; background: #020617;
    border: 1px solid #1e293b; color: #cbd5e1; font-size: 12px; overflow: auto; max-height: 460px;
    white-space: pre-wrap; word-break: break-word;
  }
  .muted { color: var(--muted); font-size: 13px; }
</style>
</head>
<body>
<div class="wrap">
  <div class="hero">
    <h1>📘 Guía de Partida Anti-Spoiler — ${escapeHtml(data.gameName)}</h1>
    <div class="muted">Generada por PokeRandomizer Studio v2 · ${escapeHtml(data.generatedAt)} · 100% Offline</div>
    <div class="badges">
      <span class="badge safe">🛡️ Modo Sin Spoilers Activo</span>
      <span class="badge">🎲 Semilla: ${escapeHtml(data.seed)}</span>
      ${data.shareCode ? `<span class="badge code" id="copyCodeBtn" title="Clic para copiar código de Dualocke">📋 ${escapeHtml(data.shareCode)}</span>` : ''}
    </div>
  </div>

  <!-- 1. BUSCADOR DE EVOLUCIONES (SIN SPOILERS) -->
  <div class="card">
    <h2>🧬 Buscador de Evoluciones Modificadas (Sin Spoilers)</h2>
    <p class="sub">Escribe el nombre de tu Pokémon (ej. Gabite, Haunter, Kadabra, Scyther, Eevee) para ver cómo y a qué nivel evoluciona sin arruinarte sorpresas de entrenadores ni rutas.</p>
    <input id="evoSearch" class="search" type="search" placeholder="Buscar Pokémon por nombre..." />
    <div id="evoCount" class="muted" style="margin-top:8px;"></div>
    <div id="evoGrid" class="grid"></div>
  </div>

  <!-- 2. LEVEL CAPS -->
  <div class="card">
    <h2>🏆 Level Caps de esta Partida (clic para tachar los superados)</h2>
    <p class="sub">Niveles máximos exactos de cada Líder / Jefe ya ajustados con tu porcentaje de dificultad.</p>
    <div id="capsGrid" class="grid"></div>
  </div>

  <!-- 3. REGLAS Y CALIDAD DE VIDA -->
  <div class="card">
    <h2>⚙️ Reglas Activas y Calidad de Vida</h2>
    <div id="qolList" class="pill-list"></div>
    <div id="movesWrap" style="margin-top:14px;"></div>
  </div>

  <!-- 4. ZONA DE SPOILERS PROTEGIDA -->
  <div class="card">
    <h2>🔒 Zona de Spoilers (Rutas, Jefes, Habilidades, Tiendas)</h2>
    <p class="sub">Oculta por defecto para que no te comas ningún spoiler por accidente durante tu Locke.</p>
    <div id="spoilerLock" class="spoiler-lock">
      <p style="margin:0 0 12px; font-weight:600;">¿Seguro que quieres ver los spoilers de esta semilla?</p>
      <button class="btn" id="unlockBtn">⚠️ Revelar Spoilers</button>
    </div>
    <div id="spoilerArea" style="display:none;">
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:10px; flex-wrap:wrap;">
        <div class="tabs" id="spoilerTabs"></div>
        <button class="btn sec" id="relockBtn">🔒 Ocultar de nuevo</button>
      </div>
      <input id="spoilerSearch" class="search" type="search" placeholder="Filtrar líneas dentro de esta sección (ej. Ruta 201, Cynthia, Pikachu)..." />
      <pre id="spoilerPre"></pre>
    </div>
  </div>
</div>

<script>
const DATA = ${safeJson};

const copyBtn = document.getElementById('copyCodeBtn');
if (copyBtn) {
  copyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(DATA.shareCode);
      const prev = copyBtn.textContent;
      copyBtn.textContent = '✅ ¡Código copiado!';
      setTimeout(() => (copyBtn.textContent = prev), 1600);
    } catch {}
  });
}

// 1. Evolutions search
const evoSearch = document.getElementById('evoSearch');
const evoGrid = document.getElementById('evoGrid');
const evoCount = document.getElementById('evoCount');
function renderEvos(q) {
  const term = (q || '').trim().toLowerCase();
  const list = DATA.evolutionChanges.filter(e =>
    !term || e.from.toLowerCase().includes(term) || e.to.toLowerCase().includes(term) || e.method.toLowerCase().includes(term)
  );
  evoCount.textContent = DATA.evolutionChanges.length === 0
    ? 'Esta partida no modificó evoluciones (se mantienen las originales del juego).'
    : \`Mostrando \${Math.min(list.length, 60)} de \${list.length} cambios de evolución.\`;
  evoGrid.innerHTML = list.slice(0, 60).map(e => \`
    <div class="evo-item">
      <div class="evo-title">\${e.from}<span class="evo-arrow">→</span>\${e.to}</div>
      <div class="evo-method">\${e.method}</div>
    </div>\`).join('');
}
evoSearch.addEventListener('input', e => renderEvos(e.target.value));
renderEvos('');

// 2. Level Caps with localStorage checkboxes
const capsKey = 'prs_guide_caps_' + DATA.seed;
let doneCaps = {};
try { doneCaps = JSON.parse(localStorage.getItem(capsKey) || '{}'); } catch {}
const capsGrid = document.getElementById('capsGrid');
function renderCaps() {
  if (!DATA.levelCaps.length) {
    capsGrid.innerHTML = '<div class="muted">No se extrajeron Level Caps automáticos en este log.</div>';
    return;
  }
  capsGrid.innerHTML = DATA.levelCaps.map((c, i) => \`
    <div class="cap-row \${doneCaps[i] ? 'done' : ''}" data-idx="\${i}">
      <span>\${doneCaps[i] ? '✅' : '⬜'} \${c.leader} \${c.hasMega ? '<span style="margin-left:6px;font-size:11px;padding:2px 7px;border-radius:999px;background:rgba(217,70,239,.2);border:1px solid rgba(217,70,239,.45);color:#f0abfc;">🧬 Tiene Mega</span>' : ''}</span>
      <span style="display:flex;align-items:center;gap:6px;">
        \${c.pokemonCount ? '<span style="font-size:11px;font-weight:700;padding:2px 7px;border-radius:999px;background:rgba(56,189,248,.16);border:1px solid rgba(56,189,248,.35);color:#bae6fd;">' + c.pokemonCount + ' Pokémon</span>' : ''}
        <span class="cap-lv">Nv. \${c.cap}</span>
      </span>
    </div>\`).join('');
  capsGrid.querySelectorAll('.cap-row').forEach(el => {
    el.addEventListener('click', () => {
      const i = el.getAttribute('data-idx');
      doneCaps[i] = !doneCaps[i];
      try { localStorage.setItem(capsKey, JSON.stringify(doneCaps)); } catch {}
      renderCaps();
    });
  });
}
renderCaps();

// 3. QoL & Updated moves
const qolAll = [...DATA.qolSummary, ...DATA.appliedTweaks.filter(t => !DATA.qolSummary.includes(t))];
document.getElementById('qolList').innerHTML = qolAll.length
  ? qolAll.map(t => \`<span class="pill">✓ \${t}</span>\`).join('')
  : '<span class="muted">Sin cambios adicionales registrados.</span>';

if (DATA.moveChanges.length) {
  document.getElementById('movesWrap').innerHTML =
    '<h3 style="margin:0 0 8px;font-size:13px;color:#cbd5e1;">⚡ Movimientos Actualizados (' + DATA.moveChanges.length + ')</h3>' +
    '<div class="grid">' +
    DATA.moveChanges.slice(0, 40).map(m => \`<div class="evo-item"><div class="evo-title">\${m.name}</div><div class="evo-method">\${m.detail}</div></div>\`).join('') +
    '</div>';
}

// 4. Spoiler zone
let activeIdx = 0;
const lockEl = document.getElementById('spoilerLock');
const areaEl = document.getElementById('spoilerArea');
const tabsEl = document.getElementById('spoilerTabs');
const searchEl = document.getElementById('spoilerSearch');
const preEl = document.getElementById('spoilerPre');

function renderSpoiler() {
  const sec = DATA.spoilerSections[activeIdx];
  if (!sec) { preEl.textContent = 'Sin datos.'; return; }
  const q = (searchEl.value || '').trim().toLowerCase();
  if (!q) {
    preEl.textContent = sec.content.slice(0, 120000);
    return;
  }
  const lines = sec.content.split(/\\r?\\n/);
  const matched = lines.filter(l => l.toLowerCase().includes(q));
  preEl.textContent = matched.length ? matched.slice(0, 1500).join('\\n') : '(Sin coincidencias para "' + q + '")';
}

function renderTabs() {
  tabsEl.innerHTML = DATA.spoilerSections.map((s, i) =>
    \`<button class="tab \${i === activeIdx ? 'active' : ''}" data-i="\${i}">\${s.title} (\${s.count})</button>\`
  ).join('');
  tabsEl.querySelectorAll('.tab').forEach(btn => {
    btn.addEventListener('click', () => {
      activeIdx = Number(btn.getAttribute('data-i'));
      renderTabs();
      renderSpoiler();
    });
  });
}

document.getElementById('unlockBtn').addEventListener('click', () => {
  lockEl.style.display = 'none';
  areaEl.style.display = 'block';
  renderTabs();
  renderSpoiler();
});
document.getElementById('relockBtn').addEventListener('click', () => {
  areaEl.style.display = 'none';
  lockEl.style.display = 'block';
});
searchEl.addEventListener('input', renderSpoiler);
</script>
</body>
</html>`;
}
