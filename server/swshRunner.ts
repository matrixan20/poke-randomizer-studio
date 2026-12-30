// Nintendo Switch Gen 8 (Pokémon Espada / Escudo v1.3.2 + ExLaunch) Server Runner & Dump Detector
// Discovers local Sword/Shield dumps, runs the SwSh randomizer headlessly, enforces exact
// Shield/Sword TitleID & Ryujinx/Switch ExLaunch payloads, packages clean .zip Mod Packs,
// optionally installs directly into Ryujinx, and produces Anti-Spoiler HTML Guides + Spoiler Logs.

import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { hashSeed } from '../src/core/platinum/rng';
import { generateAntiSpoilerGuideHtml, parseGuideFromLog } from '../src/core/universal/guideGenerator';
import { UniversalSettings } from '../src/core/universal/settings';
import {
  SWSH_BUILD_IDS_132,
  SWSH_TITLE_IDS,
  SwShGameVersion,
  buildSwShEngineParams,
  buildSwShSpoilerLogAndMeta,
  buildSwitchInstallReadme,
  patchSwShFieldTradeBytes,
} from '../src/core/universal/swshEncoder';

const execFileAsync = promisify(execFile);

export interface DetectedSwitchDump {
  id: string;
  rootPath: string;
  sourceRomfs: string;
  sourceExefs: string;
  gameVersion: SwShGameVersion;
  gameName: string;
  titleId: string;
  buildId: string;
  isV132: boolean;
  hasExefs: boolean;
  valid: boolean;
  missingFiles: string[];
}

export interface SwShRandomizeResult {
  jobId: string;
  suggestedFileName: string;
  sizeBytes: number;
  elapsedMs: number;
  downloadUrl: string;
  logUrl: string | null;
  guideUrl: string;
  evolutionChangesCount: number;
  seed: string;
  starters: string[];
  levelCaps: { leader: string; cap: number }[];
  appliedTweaks: string[];
  overviewLines: string[];
  spoilerPreview: string;
  consoleOut: string;
  ryujinxInstalledPath?: string | null;
  switchModName: string;
  titleId: string;
  gameVersion: SwShGameVersion;
  romPath: string;
  romFileName: string;
  logPath: string;
  logFileName: string;
  guidePath: string;
  guideFileName: string;
}

function readNsoBuildId(mainPath: string): string {
  try {
    const fd = fs.openSync(mainPath, 'r');
    const buf = Buffer.alloc(0x60);
    fs.readSync(fd, buf, 0, 0x60, 0);
    fs.closeSync(fd);
    if (buf.subarray(0, 4).toString('ascii') !== 'NSO0') return '';
    // Build ID is up to 32 bytes at 0x40..0x5F; trim trailing 00 bytes to 20-byte SHA1 (40 hex chars)
    const rawHex = buf.subarray(0x40, 0x60).toString('hex').toUpperCase();
    return rawHex.replace(/(00)+$/, '');
  } catch {
    return '';
  }
}

function readNpdmTitleId(npdmPath: string): string {
  try {
    const buf = fs.readFileSync(npdmPath);
    const aciIdx = buf.indexOf(Buffer.from('ACI0', 'ascii'));
    if (aciIdx < 0 || aciIdx + 0x18 > buf.length) return '';
    const lo = buf.readUInt32LE(aciIdx + 0x10);
    const hi = buf.readUInt32LE(aciIdx + 0x14);
    const hex = hi.toString(16).padStart(8, '0') + lo.toString(16).padStart(8, '0');
    return hex.toUpperCase();
  } catch {
    return '';
  }
}

function findDirCaseInsensitive(parent: string, targetLower: string): string | null {
  try {
    const entries = fs.readdirSync(parent, { withFileTypes: true });
    for (const e of entries) {
      if (e.isDirectory() && e.name.toLowerCase() === targetLower) {
        return path.join(parent, e.name);
      }
    }
  } catch {
    // ignore
  }
  return null;
}

/**
 * Inspects a user-supplied or auto-discovered folder to validate a Pokémon Sword/Shield RomFS+ExeFS dump.
 * Supports:
 *   - <folder>/romfs + <folder>/exefs
 *   - <folder>/Romfs + <folder>/main (flat ExeFS like Ryujinx dump)
 *   - <folder> directly being the romfs folder (if bin/pml exists inside it)
 */
export function inspectSwitchDump(folderPath: string): DetectedSwitchDump | null {
  const abs = path.resolve(folderPath);
  if (!fs.existsSync(abs) || !fs.statSync(abs).isDirectory()) return null;

  let sourceRomfs = '';
  let sourceExefs = '';

  const romfsSub = findDirCaseInsensitive(abs, 'romfs');
  if (romfsSub && fs.existsSync(path.join(romfsSub, 'bin', 'pml'))) {
    sourceRomfs = romfsSub;
  } else if (fs.existsSync(path.join(abs, 'bin', 'pml'))) {
    sourceRomfs = abs;
  } else {
    return null;
  }

  const parentOfRomfs = sourceRomfs === abs ? path.dirname(abs) : abs;
  const exefsSub = findDirCaseInsensitive(parentOfRomfs, 'exefs');
  if (exefsSub && fs.existsSync(path.join(exefsSub, 'main'))) {
    sourceExefs = exefsSub;
  } else if (fs.existsSync(path.join(parentOfRomfs, 'main'))) {
    sourceExefs = parentOfRomfs;
  }

  const requiredFiles = [
    path.join('bin', 'pml', 'personal', 'personal_total.bin'),
    path.join('bin', 'pml', 'waza_oboe', 'wazaoboe_total.bin'),
    path.join('bin', 'archive', 'field', 'resident', 'data_table.gfpak'),
    path.join('bin', 'script_event_data', 'add_poke.bin'),
    path.join('bin', 'trainer', 'trainer_poke'),
  ];
  const missingFiles = requiredFiles.filter((rel) => !fs.existsSync(path.join(sourceRomfs, rel)));

  const hasExefs = Boolean(sourceExefs && fs.existsSync(path.join(sourceExefs, 'main')));
  const buildId = hasExefs ? readNsoBuildId(path.join(sourceExefs, 'main')) : '';
  const npdmTitleId =
    hasExefs && fs.existsSync(path.join(sourceExefs, 'main.npdm'))
      ? readNpdmTitleId(path.join(sourceExefs, 'main.npdm'))
      : '';

  // Determine Sword vs Shield with high confidence: BuildID -> NPDM TitleID -> path hint
  let gameVersion: SwShGameVersion = 'Sword';
  const lowerPath = abs.toLowerCase();
  if (buildId.startsWith(SWSH_BUILD_IDS_132.Shield.slice(0, 16))) {
    gameVersion = 'Shield';
  } else if (buildId.startsWith(SWSH_BUILD_IDS_132.Sword.slice(0, 16))) {
    gameVersion = 'Sword';
  } else if (npdmTitleId === SWSH_TITLE_IDS.Shield) {
    gameVersion = 'Shield';
  } else if (npdmTitleId === SWSH_TITLE_IDS.Sword) {
    gameVersion = 'Sword';
  } else if (lowerPath.includes('01008db008c2c000') || lowerPath.includes('shield') || lowerPath.includes('escudo')) {
    gameVersion = 'Shield';
  }

  const titleId = SWSH_TITLE_IDS[gameVersion];
  const isV132 =
    buildId.startsWith(SWSH_BUILD_IDS_132.Shield.slice(0, 16)) ||
    buildId.startsWith(SWSH_BUILD_IDS_132.Sword.slice(0, 16));

  const gameName =
    gameVersion === 'Shield'
      ? `Pokémon Escudo (Switch${isV132 ? ' v1.3.2' : ''})`
      : `Pokémon Espada (Switch${isV132 ? ' v1.3.2' : ''})`;

  return {
    id: crypto.createHash('sha1').update(sourceRomfs.toLowerCase()).digest('hex').slice(0, 10),
    rootPath: parentOfRomfs,
    sourceRomfs,
    sourceExefs,
    gameVersion,
    gameName,
    titleId,
    buildId,
    isV132,
    hasExefs,
    valid: missingFiles.length === 0,
    missingFiles,
  };
}

export function discoverSwitchDumps(workspaceRoot: string): DetectedSwitchDump[] {
  const home = os.homedir();
  const searchRoots = [
    path.resolve(workspaceRoot, '..'),
    path.join(home, 'Desktop'),
    path.join(home, 'Downloads'),
    path.join(home, 'Documents'),
  ];

  const found: DetectedSwitchDump[] = [];
  const seenRomfs = new Set<string>();

  const walk = (dir: string, depth: number, maxDepth: number) => {
    if (depth > maxDepth || !fs.existsSync(dir)) return;
    // Check if this dir itself is a dump root
    const hit = inspectSwitchDump(dir);
    if (hit && hit.valid) {
      const key = path.resolve(hit.sourceRomfs).toLowerCase();
      if (!seenRomfs.has(key)) {
        seenRomfs.add(key);
        found.push(hit);
      }
      return; // don't recurse into RomFS internals (thousands of files)
    }

    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of entries) {
      if (!ent.isDirectory()) continue;
      if (/^(node_modules|\.git|dist|engine|bin|system_resource|shader|texture|windows|program files)/i.test(ent.name)) {
        continue;
      }
      walk(path.join(dir, ent.name), depth + 1, maxDepth);
    }
  };

  for (const r of searchRoots) walk(r, 0, 4);
  return found;
}

export function getRyujinxPaths(): {
  baseDir: string;
  available: boolean;
  modsContentsDir: string;
  sdmcDir: string;
} {
  const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  const baseDir = path.join(appData, 'Ryujinx');
  return {
    baseDir,
    available: fs.existsSync(baseDir),
    modsContentsDir: path.join(baseDir, 'mods', 'contents'),
    sdmcDir: path.join(baseDir, 'sdcard'),
  };
}

function copyDirRecursive(src: string, dest: string): void {
  fs.mkdirSync(dest, { recursive: true });
  for (const ent of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, ent.name);
    const d = path.join(dest, ent.name);
    if (ent.isDirectory()) {
      copyDirRecursive(s, d);
    } else if (ent.isFile()) {
      fs.copyFileSync(s, d);
    }
  }
}

async function zipDirectoryFast(srcDir: string, zipOutPath: string): Promise<void> {
  const sevenZip = 'C:\\Program Files\\7-Zip\\7z.exe';
  if (fs.existsSync(sevenZip)) {
    await execFileAsync(sevenZip, ['a', '-tzip', '-mx=3', zipOutPath, path.join(srcDir, '*')], {
      maxBuffer: 20 * 1024 * 1024,
    });
  } else {
    await execFileAsync(
      'powershell.exe',
      [
        '-NoProfile',
        '-Command',
        `Compress-Archive -Path '${srcDir.replace(/'/g, "''")}\\*' -DestinationPath '${zipOutPath.replace(/'/g, "''")}' -Force`,
      ],
      { maxBuffer: 20 * 1024 * 1024 }
    );
  }
}

function safeReadJson<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function runSwShRandomizeForSeed(params: {
  swshEngineDir: string;
  tmpRoot: string;
  dump: DetectedSwitchDump;
  settings: UniversalSettings;
  playerTag?: string;
  allowAutoInstallRyujinx?: boolean;
}): Promise<SwShRandomizeResult> {
  const t0 = Date.now();
  const { swshEngineDir, tmpRoot, dump, settings, playerTag, allowAutoInstallRyujinx } = params;
  const scriptPath = path.join(swshEngineDir, 'CustomSwShRandomizer.ps1');
  if (!fs.existsSync(scriptPath)) {
    throw new Error(
      'No se encontró el motor Switch Gen 8 en engine/swsh-engine/. Ejecuta setup.ps1 para instalarlo.'
    );
  }

  const jobId = crypto.randomBytes(6).toString('hex');
  const jobDir = path.join(tmpRoot, `swsh_${jobId}`);
  const workDir = path.join(jobDir, 'work');
  const outRomfs = path.join(workDir, 'romfs');
  const jsonReportPath = path.join(workDir, 'report.json');
  fs.mkdirSync(workDir, { recursive: true });

  const safeSeed = (settings.seed || 'SEED').replace(/[^a-zA-Z0-9_-]/g, '');
  const cleanTag = playerTag ? `_${playerTag.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 14)}` : '';
  const gameSlug = dump.gameVersion === 'Shield' ? 'PokemonEscudo' : 'PokemonEspada';
  const modName = `${gameSlug}${cleanTag}_RAND_${safeSeed}`;
  const titleId = SWSH_TITLE_IDS[dump.gameVersion];

  const numericSeed = Math.abs(hashSeed(settings.seed || String(Date.now()))) % 2147483000 || 123456;
  const engineParams = buildSwShEngineParams(settings, {
    sourceRomfs: dump.sourceRomfs,
    sourceExefs: dump.sourceExefs || '',
    outputRomfs: outRomfs,
    jsonReportPath,
    gameVersion: dump.gameVersion,
    numericSeed,
  });

  // Write params JSON + tiny launcher script so PowerShell splats booleans/strings cleanly with zero escaping issues
  const paramsJsonPath = path.join(jobDir, 'params.json');
  const runnerPs1Path = path.join(jobDir, 'run_swsh.ps1');
  fs.writeFileSync(paramsJsonPath, JSON.stringify(engineParams, null, 2), 'utf8');
  fs.writeFileSync(
    runnerPs1Path,
    [
      `$ErrorActionPreference = 'Stop'`,
      `$raw = Get-Content -LiteralPath '${paramsJsonPath.replace(/'/g, "''")}' -Raw -Encoding UTF8 | ConvertFrom-Json`,
      `$splat = @{}`,
      `foreach ($prop in $raw.PSObject.Properties) { $splat[$prop.Name] = $prop.Value }`,
      `& '${scriptPath.replace(/'/g, "''")}' @splat`,
    ].join('\r\n'),
    'utf8'
  );

  let stdout = '';
  let stderr = '';
  try {
    const portablePyDir = path.resolve(swshEngineDir, '..', 'python');
    const envWithPortablePy = { ...process.env };
    if (fs.existsSync(path.join(portablePyDir, 'python.exe'))) {
      envWithPortablePy.PATH = `${portablePyDir};${process.env.PATH || ''}`;
    }
    const resExec = await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', runnerPs1Path],
      {
        cwd: swshEngineDir,
        env: envWithPortablePy,
        maxBuffer: 32 * 1024 * 1024,
        timeout: 12 * 60 * 1000,
      }
    );
    stdout = resExec.stdout;
    stderr = resExec.stderr;
  } catch (execErr: unknown) {
    const e = execErr as { stdout?: string; stderr?: string; message?: string };
    const rawErr = `${e.stderr || ''}\n${e.stdout || ''}`.trim();
    const err = new Error(
      'El motor Switch Gen 8 falló al randomizar el dump. Verifica que sea un dump limpio v1.3.2 de Espada o Escudo.'
    ) as Error & { detail?: string; status?: number };
    err.detail = rawErr.slice(-1500);
    err.status = 422;
    throw err;
  }

  // Post-patch bin/script_event_data/field_trade.bin for Wonder Trade (accept ANY Pokémon!) or Given-Only mode
  if (settings.inGameTradesMode === 'wonder_trade' || settings.inGameTradesMode === 'randomize_given') {
    const outTradePath = path.join(outRomfs, 'bin', 'script_event_data', 'field_trade.bin');
    const srcTradePath = path.join(dump.sourceRomfs, 'bin', 'script_event_data', 'field_trade.bin');
    if (fs.existsSync(outTradePath)) {
      const currentBytes = new Uint8Array(fs.readFileSync(outTradePath));
      const origBytes = fs.existsSync(srcTradePath) ? new Uint8Array(fs.readFileSync(srcTradePath)) : undefined;
      const { patched } = patchSwShFieldTradeBytes(currentBytes, settings.inGameTradesMode, origBytes);
      fs.writeFileSync(outTradePath, patched);
    }
  }

  // CRITICAL: Enforce exact Shield (01008DB008C2C000) vs Sword (0100ABF008968000) ExLaunch binaries
  // AND matching emulator target (Ryujinx vs Eden/Yuzu/Switch) regardless of folder naming!
  const exlaunchSrcDir = path.join(swshEngineDir, 'assets', 'exlaunch', titleId);
  const workExefsDir = path.join(workDir, 'exefs');
  const isRyujinxTarget = settings.swshEmulatorTarget !== 'eden_yuzu_switch';
  const subsdkSrc = path.join(exlaunchSrcDir, isRyujinxTarget ? 'subsdk9_ryujinx' : 'subsdk9_stable');
  const npdmSrc = path.join(exlaunchSrcDir, isRyujinxTarget ? 'main.npdm_ryujinx' : 'main.npdm_stable');

  if (fs.existsSync(subsdkSrc) && fs.existsSync(npdmSrc)) {
    fs.mkdirSync(workExefsDir, { recursive: true });
    fs.copyFileSync(subsdkSrc, path.join(workExefsDir, 'subsdk9'));
    fs.copyFileSync(npdmSrc, path.join(workExefsDir, 'main.npdm'));
  }

  // Assemble clean distributable Mod Pack folder structure for zipping
  const stageDir = path.join(jobDir, 'pack');
  const modDir = path.join(stageDir, modName);
  fs.mkdirSync(modDir, { recursive: true });
  if (fs.existsSync(outRomfs)) copyDirRecursive(outRomfs, path.join(modDir, 'romfs'));
  if (fs.existsSync(workExefsDir)) copyDirRecursive(workExefsDir, path.join(modDir, 'exefs'));

  const sdmcConfigSrc = path.join(workDir, 'sdmc', 'config', 'swsh-mods-exl', 'config.toml');
  if (fs.existsSync(sdmcConfigSrc)) {
    const stageConfigDir = path.join(stageDir, 'sdcard', 'config', 'swsh-mods-exl');
    fs.mkdirSync(stageConfigDir, { recursive: true });
    fs.copyFileSync(sdmcConfigSrc, path.join(stageConfigDir, 'config.toml'));
  }

  fs.writeFileSync(
    path.join(stageDir, 'LEEME_INSTALACION_SWITCH.txt'),
    buildSwitchInstallReadme({
      gameVersion: dump.gameVersion,
      modName,
      seed: settings.seed,
      settings,
    }),
    'utf8'
  );

  // Optional 1-click direct install to Ryujinx on Host PC (Solo mode)
  let ryujinxInstalledPath: string | null = null;
  if (allowAutoInstallRyujinx && settings.swshAutoInstallRyujinx) {
    const ryu = getRyujinxPaths();
    if (ryu.available) {
      const targetModDir = path.join(ryu.modsContentsDir, titleId, modName);
      if (fs.existsSync(targetModDir)) fs.rmSync(targetModDir, { recursive: true, force: true });
      copyDirRecursive(modDir, targetModDir);
      if (fs.existsSync(sdmcConfigSrc)) {
        const targetCfgDir = path.join(ryu.sdmcDir, 'config', 'swsh-mods-exl');
        fs.mkdirSync(targetCfgDir, { recursive: true });
        fs.copyFileSync(sdmcConfigSrc, path.join(targetCfgDir, 'config.toml'));
      }
      ryujinxInstalledPath = targetModDir;
    }
  }

  // Zip Mod Pack
  const zipFileName = `${modName}_SwitchMod.zip`;
  const zipPath = path.join(jobDir, zipFileName);
  await zipDirectoryFast(stageDir, zipPath);

  // Parse JSON reports -> Spanish Spoiler Log + Anti-Spoiler HTML Guide
  const reportsDir = path.join(workDir, 'reports');
  const reportJson = safeReadJson<Record<string, unknown> | null>(jsonReportPath, null);
  const seedSummaryJson = safeReadJson<Record<string, unknown> | null>(
    path.join(reportsDir, 'seed-summary.json'),
    null
  );
  const rawTrainerJson = safeReadJson<unknown>(path.join(reportsDir, 'trainer-changes.json'), []);
  const trainerChanges = Array.isArray(rawTrainerJson)
    ? rawTrainerJson
    : ((rawTrainerJson as { changes?: unknown[]; trainers?: unknown[] })?.changes ||
        (rawTrainerJson as { trainers?: unknown[] })?.trainers ||
        []);
  const rawWildJson = safeReadJson<unknown>(path.join(reportsDir, 'wild-changes.json'), []);
  const wildChanges = Array.isArray(rawWildJson)
    ? rawWildJson
    : ((rawWildJson as { changes?: unknown[] })?.changes || []);

  const meta = buildSwShSpoilerLogAndMeta({
    gameVersion: dump.gameVersion,
    seed: settings.seed,
    settings,
    reportJson,
    seedSummaryJson,
    trainerChanges: trainerChanges as Parameters<typeof buildSwShSpoilerLogAndMeta>[0]['trainerChanges'],
    wildChanges: wildChanges as Parameters<typeof buildSwShSpoilerLogAndMeta>[0]['wildChanges'],
  });

  const logFileName = `${modName}_SPOILER.txt`;
  const logPath = path.join(jobDir, logFileName);
  fs.writeFileSync(logPath, meta.spoilerLogText, 'utf8');

  const guideData = parseGuideFromLog(meta.spoilerLogText, {
    gameName: `${dump.gameName}${playerTag ? ` (${playerTag})` : ''}`,
    seed: settings.seed,
    settings,
    levelCaps: meta.levelCaps,
    starters: meta.starters,
    appliedTweaks: meta.appliedTweaks,
  });
  const guideHtml = generateAntiSpoilerGuideHtml(guideData);
  const guideFileName = `Guia_${modName}.html`;
  const guidePath = path.join(jobDir, guideFileName);
  fs.writeFileSync(guidePath, guideHtml, 'utf8');

  // Cleanup heavy temporary uncompressed work/stage folders to keep disk lean
  try {
    fs.rmSync(workDir, { recursive: true, force: true });
    fs.rmSync(stageDir, { recursive: true, force: true });
  } catch {
    // ignore cleanup warnings
  }

  const sizeBytes = fs.existsSync(zipPath) ? fs.statSync(zipPath).size : 0;
  return {
    jobId,
    suggestedFileName: zipFileName,
    sizeBytes,
    elapsedMs: Date.now() - t0,
    downloadUrl: `/api/download/${jobId}/rom`,
    logUrl: `/api/download/${jobId}/log`,
    guideUrl: `/api/download/${jobId}/guide`,
    evolutionChangesCount: guideData.evolutionChanges.length,
    seed: settings.seed,
    starters: meta.starters,
    levelCaps: meta.levelCaps,
    appliedTweaks: meta.appliedTweaks,
    overviewLines: meta.overviewLines,
    spoilerPreview: meta.spoilerLogText.slice(0, 60000),
    consoleOut: (stdout + '\n' + stderr).trim().slice(-1200),
    ryujinxInstalledPath,
    switchModName: modName,
    titleId,
    gameVersion: dump.gameVersion,
    romPath: zipPath,
    romFileName: zipFileName,
    logPath,
    logFileName,
    guidePath,
    guideFileName,
  };
}
