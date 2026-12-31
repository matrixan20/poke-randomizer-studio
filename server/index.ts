// PokeRandomizer Studio v2.4 — Universal Multiplayer-First Server (Gen 1–7 + LAN + Online Tunnel)
// Powers GB, GBC, GBA, NDS (Pt/HGSS/BW2) & 3DS (XY/ORAS/SM/USUM) via bundled UPR-FVX v1.6.4 + Java 25,
// native xdelta3 / BPS / IPS ROM patching, per-player Multi-Mode Pack Generation (ROM + Guide + Log),
// Scoped Channels for SoulLink / Dualocke / SoulDual 2v2 inside ONE Central Room,
// Live Route First-Catch Check-in, Room Disk Persistence, and 1-Click Cloudflare Online Tunnel.

import { ChildProcess, execFile, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { applyRomPatch } from '../src/core/patcher/romPatcher';
import { hashSeed } from '../src/core/platinum/rng';
import { generateAntiSpoilerGuideHtml, parseGuideFromLog } from '../src/core/universal/guideGenerator';
import { parsePokemonSaveFile } from '../src/core/universal/saveParser';
import { UniversalSettings, encodeUniversalCode } from '../src/core/universal/settings';
import {
  CoopCombatAlert,
  LivePartyMon,
  LivePlayerTelemetry,
  PlayerPackInfo,
  RouteCatchCheckin,
  SoulLinkRun,
  getVisiblePlayerIds,
  isCompetitivePrivateMode,
  mergeScopedRunUpdate,
  redactRunForViewer,
  syncLivePartyIntoRun,
} from '../src/core/universal/soullink';
import { encodeToUprFvxSettingsString } from '../src/core/universal/uprFvxEncoder';
import {
  discoverSwitchDumps,
  getRyujinxPaths,
  inspectSwitchDump,
  runSwShRandomizeForSeed,
} from './swshRunner';

const execFileAsync = promisify(execFile);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT, 'dist');
const SCRIPTS_DIR = path.join(ROOT, 'scripts');
const UPR_CLI_RUNNER_CLASS = path.join(SCRIPTS_DIR, 'UprCliRunner.class');
const ENGINE_DIR = path.join(ROOT, 'engine');
const UPR_DIR = path.join(ENGINE_DIR, 'upr-fvx');
const JAVA_BIN = path.join(UPR_DIR, 'java', 'bin', 'java.exe');
const UPR_JAR = path.join(UPR_DIR, 'UPR-FVX.jar');
const SWSH_ENGINE_DIR = path.join(ENGINE_DIR, 'swsh-engine');
const SWSH_SCRIPT = path.join(SWSH_ENGINE_DIR, 'CustomSwShRandomizer.ps1');
const XDELTA_BIN = path.join(ENGINE_DIR, 'tools', 'xdelta3.exe');
const CLOUDFLARED_BIN = path.join(ENGINE_DIR, 'tools', 'cloudflared.exe');
const TMP_ROOT = path.join(ENGINE_DIR, 'jobs');
const ROOMS_DIR = path.join(ENGINE_DIR, 'rooms');

fs.mkdirSync(TMP_ROOT, { recursive: true });
fs.mkdirSync(ROOMS_DIR, { recursive: true });
fs.mkdirSync(path.join(ENGINE_DIR, 'tools'), { recursive: true });

const PORT = Number(process.env.PORT || 4173);

interface JobRecord {
  id: string;
  romPath?: string;
  romFileName?: string;
  logPath?: string;
  logFileName?: string;
  guidePath?: string;
  guideFileName?: string;
  patchedPath?: string;
  patchedFileName?: string;
  keepLonger?: boolean; // true for room multiplayer packs
  createdAt: number;
}

const jobs = new Map<string, JobRecord>();
const patchUploads = new Map<string, { romPath: string; romName: string; createdAt: number }>();

// 1-Click Cloudflare Quick Tunnel state (zero account, zero router port forwarding!)
let tunnelProc: ChildProcess | null = null;
let publicTunnelUrl: string | null = null;
let publicTunnelProvider: string | null = null;
let tunnelLastError: string | null = null;

interface SaveWatcherHandle {
  playerId: string;
  filePath: string;
  lastMtimeMs: number;
  watcher: fs.FSWatcher | null;
  interval: NodeJS.Timeout;
}

interface CoopSseClient {
  res: http.ServerResponse;
  viewerPlayerId: string | null;
  viewerPlayerName: string | null;
  revealAll: boolean;
}

// Real-time Central Room supporting Solo / Dualocke / SoulLink / SoulDual 2v2 with Scoped Channels!
interface CoopRoom {
  code: string;
  run: SoulLinkRun;
  settingsCode: string; // Shared PRS2-... rules code for all players
  gameName: string;
  packs: Record<string, PlayerPackInfo>; // playerId -> personal ROM + Guide + Log download pack
  packGenStatus?: { active: boolean; current: number; total: number; message: string } | null;
  combatAlertsByScope: Record<string, CoopCombatAlert | null>;
  catchCheckinsByScope: Record<string, RouteCatchCheckin | null>;
  liveTelemetryByPlayer: Record<string, LivePlayerTelemetry>;
  watchedSaves: Record<string, SaveWatcherHandle>;
  clients: Set<CoopSseClient>;
  updatedAt: number;
}

interface PersistedRoomSnapshot {
  code: string;
  run: SoulLinkRun;
  settingsCode: string;
  gameName: string;
  packs: Record<string, PlayerPackInfo>;
  jobRecords: JobRecord[];
  updatedAt: number;
}

const coopRooms = new Map<string, CoopRoom>();

function saveRoomToDisk(room: CoopRoom): void {
  try {
    const relatedJobs: JobRecord[] = [];
    for (const pack of Object.values(room.packs)) {
      const m = pack.romUrl.match(/\/api\/download\/([^/]+)\//);
      if (m && jobs.has(m[1])) {
        relatedJobs.push(jobs.get(m[1])!);
      }
    }
    const snap: PersistedRoomSnapshot = {
      code: room.code,
      run: room.run,
      settingsCode: room.settingsCode,
      gameName: room.gameName,
      packs: room.packs,
      jobRecords: relatedJobs,
      updatedAt: room.updatedAt,
    };
    fs.writeFileSync(path.join(ROOMS_DIR, `${room.code}.json`), JSON.stringify(snap, null, 2), 'utf8');
  } catch {
    // ignore disk persistence failures
  }
}

function loadPersistedRooms(): void {
  try {
    for (const file of fs.readdirSync(ROOMS_DIR)) {
      if (!file.endsWith('.json')) continue;
      const raw = JSON.parse(fs.readFileSync(path.join(ROOMS_DIR, file), 'utf8')) as PersistedRoomSnapshot;
      if (!raw?.code || !raw?.run) continue;
      const validPacks: Record<string, PlayerPackInfo> = {};
      for (const j of raw.jobRecords || []) {
        if (j?.id && j.romPath && fs.existsSync(j.romPath)) {
          jobs.set(j.id, j);
        }
      }
      for (const [pid, pack] of Object.entries(raw.packs || {})) {
        const m = pack.romUrl.match(/\/api\/download\/([^/]+)\//);
        if (m && jobs.has(m[1])) {
          validPacks[pid] = pack;
        }
      }
      coopRooms.set(raw.code.toUpperCase(), {
        code: raw.code.toUpperCase(),
        run: raw.run,
        settingsCode: raw.settingsCode || '',
        gameName: raw.gameName || '',
        packs: validPacks,
        packGenStatus: null,
        combatAlertsByScope: {},
        catchCheckinsByScope: {},
        liveTelemetryByPlayer: {},
        watchedSaves: {},
        clients: new Set(),
        updatedAt: raw.updatedAt || Date.now(),
      });
    }
  } catch {
    // ignore corrupt files
  }
}

loadPersistedRooms();

function getPrimaryCombatAlert(room: CoopRoom): CoopCombatAlert | null {
  if (room.combatAlertsByScope['global']?.active) return room.combatAlertsByScope['global'];
  if (room.combatAlertsByScope['coop']?.active) return room.combatAlertsByScope['coop'];
  for (const a of Object.values(room.combatAlertsByScope)) {
    if (a?.active) return a;
  }
  return null;
}

function resolveViewerPlayerId(
  room: CoopRoom,
  playerIdHint?: string | null,
  playerNameHint?: string | null
): string | null {
  if (playerIdHint) {
    const byId = room.run.players.find((p) => p.id === playerIdHint);
    if (byId) return byId.id;
  }
  if (playerNameHint) {
    const clean = playerNameHint.trim().toLowerCase();
    const byName = room.run.players.find((p) => p.name.trim().toLowerCase() === clean);
    if (byName) return byName.id;
  }
  return null;
}

function serializeRoomPayload(
  room: CoopRoom,
  viewerPlayerId?: string | null,
  revealAll = false
) {
  const privateMode = isCompetitivePrivateMode(room.run.mode) && !revealAll;
  const visibleIds = getVisiblePlayerIds(room.run, viewerPlayerId, revealAll);
  const viewer = viewerPlayerId ? room.run.players.find((p) => p.id === viewerPlayerId) : null;
  const viewerTeamId = viewer?.teamId || null;

  const watchedSavePaths: Record<string, string> = {};
  for (const [pid, w] of Object.entries(room.watchedSaves || {})) {
    if (!privateMode || visibleIds.has(pid)) {
      watchedSavePaths[pid] = w.filePath;
    }
  }

  const filteredTelemetry: Record<string, LivePlayerTelemetry> = {};
  for (const [pid, tel] of Object.entries(room.liveTelemetryByPlayer || {})) {
    if (!privateMode || visibleIds.has(pid)) {
      filteredTelemetry[pid] = tel;
    }
  }

  const filteredAlerts: Record<string, CoopCombatAlert | null> = {};
  for (const [scope, alert] of Object.entries(room.combatAlertsByScope || {})) {
    if (!privateMode || scope === 'global' || (viewerTeamId && scope === viewerTeamId)) {
      filteredAlerts[scope] = alert;
    }
  }

  const filteredCheckins: Record<string, RouteCatchCheckin | null> = {};
  for (const [scope, ck] of Object.entries(room.catchCheckinsByScope || {})) {
    if (!privateMode || scope === 'global' || (viewerTeamId && scope === viewerTeamId)) {
      filteredCheckins[scope] = ck;
    }
  }

  const filteredPacks: Record<string, PlayerPackInfo> = {};
  for (const [pid, pack] of Object.entries(room.packs || {})) {
    if (!privateMode || visibleIds.has(pid)) {
      filteredPacks[pid] = pack;
    } else {
      filteredPacks[pid] = {
        ...pack,
        seed: room.run.distinctSeeds ? '🔒 Privado' : pack.seed,
        romUrl: '',
        guideUrl: null,
        logUrl: null,
        starters: [],
      };
    }
  }

  const primaryAlert =
    filteredAlerts['global']?.active
      ? filteredAlerts['global']
      : (viewerTeamId && filteredAlerts[viewerTeamId]?.active ? filteredAlerts[viewerTeamId] : null) ||
        (!privateMode ? getPrimaryCombatAlert(room) : null);

  return {
    code: room.code,
    run: redactRunForViewer(room.run, viewerPlayerId, revealAll),
    settingsCode: room.settingsCode,
    gameName: room.gameName,
    packs: filteredPacks,
    packGenStatus: room.packGenStatus || null,
    combatAlert: primaryAlert,
    combatAlertsByScope: filteredAlerts,
    catchCheckinsByScope: filteredCheckins,
    liveTelemetryByPlayer: filteredTelemetry,
    watchedSavePaths,
    onlineCount: room.clients.size,
    publicUrl: publicTunnelUrl,
    tunnelProvider: publicTunnelProvider,
    updatedAt: room.updatedAt,
  };
}

// Discover recent Gen 3-8 save files (.sav, .dsv, 3DS/Switch main) in standard PC emulator folders
const VALID_SAVE_SIZES = new Set([0x20000, 0x20010, 0x80000, 0x65600, 0x76000, 0x6be00, 0x6cc00]);
function isLikelyPokemonSaveSize(size: number): boolean {
  if (VALID_SAVE_SIZES.has(size)) return true;
  if (size > 0x80000 && size <= 0x80100) return true; // DeSmuME .dsv
  if (size >= 0x100000 && size <= 0x240000) return true; // Switch Gen 8 SwSh main (~1.53 MB)
  return false;
}

function discoverEmulatorSaves(): { path: string; name: string; emulator: string; sizeBytes: number; mtimeMs: number }[] {
  const home = os.homedir();
  const appData = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');
  const localAppData = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');

  const roots: { dir: string; emulator: string; maxDepth: number }[] = [
    { dir: path.join(appData, 'Ryujinx', 'bis', 'user', 'save'), emulator: 'Ryujinx (Switch)', maxDepth: 4 },
    { dir: path.join(appData, 'melonDS'), emulator: 'melonDS', maxDepth: 3 },
    { dir: path.join(localAppData, 'melonDS'), emulator: 'melonDS', maxDepth: 3 },
    { dir: path.join(appData, 'Azahar', 'sdmc'), emulator: 'Azahar (3DS)', maxDepth: 10 },
    { dir: path.join(appData, 'Citra', 'sdmc'), emulator: 'Citra (3DS)', maxDepth: 10 },
    { dir: path.join(home, 'Documents'), emulator: 'Documentos', maxDepth: 3 },
    { dir: path.join(home, 'Downloads'), emulator: 'Descargas', maxDepth: 2 },
    { dir: path.resolve(ROOT, '..'), emulator: 'Carpeta Scratch', maxDepth: 3 },
  ];

  const found: { path: string; name: string; emulator: string; sizeBytes: number; mtimeMs: number }[] = [];
  const seen = new Set<string>();

  const walk = (dir: string, emulator: string, depth: number, maxDepth: number) => {
    if (depth > maxDepth || !fs.existsSync(dir)) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of entries) {
      if (found.length >= 80) return;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        if (/^(node_modules|\.git|dist|engine|windows|program files)/i.test(ent.name)) continue;
        walk(full, emulator, depth + 1, maxDepth);
      } else if (ent.isFile()) {
        const lower = ent.name.toLowerCase();
        if (!lower.endsWith('.sav') && !lower.endsWith('.dsv') && lower !== 'main') continue;
        try {
          const st = fs.statSync(full);
          if (!isLikelyPokemonSaveSize(st.size)) continue;
          const norm = path.resolve(full).toLowerCase();
          if (seen.has(norm)) continue;
          seen.add(norm);
          found.push({
            path: full,
            name: ent.name,
            emulator,
            sizeBytes: st.size,
            mtimeMs: st.mtimeMs,
          });
        } catch {
          // ignore unreadable file
        }
      }
    }
  };

  for (const r of roots) walk(r.dir, r.emulator, 0, r.maxDepth);
  return found.sort((a, b) => b.mtimeMs - a.mtimeMs).slice(0, 25);
}

function stopSaveWatcher(room: CoopRoom, playerId: string): void {
  const existing = room.watchedSaves[playerId];
  if (!existing) return;
  try { existing.watcher?.close(); } catch { /* ignore */ }
  clearInterval(existing.interval);
  delete room.watchedSaves[playerId];
}

function applySaveFileToRoom(room: CoopRoom, playerId: string, filePath: string): LivePlayerTelemetry {
  const player = room.run.players.find((p) => p.id === playerId) || room.run.players[0];
  const raw = new Uint8Array(fs.readFileSync(filePath));
  const parsed = parsePokemonSaveFile(raw);
  const party: LivePartyMon[] = parsed.party.map((m) => ({
    species: m.species,
    nickname: m.nickname || '',
    level: m.level,
    ability: m.ability || '',
    item: m.item || '',
    nature: m.nature || 'Hardy',
    curHp: m.curHp,
    maxHp: m.maxHp,
    fainted: Boolean(m.fainted),
    shiny: m.shiny,
    moves: m.moves.filter(Boolean),
  }));
  const telemetry: LivePlayerTelemetry = {
    playerId: player.id,
    playerName: player.name,
    teamId: player.teamId,
    gameLabel: parsed.gameLabel,
    fileName: path.basename(filePath),
    party,
    updatedAt: Date.now(),
    source: 'server_watcher',
  };
  room.liveTelemetryByPlayer[player.id] = telemetry;
  room.run = syncLivePartyIntoRun(room.run, player.id, party, parsed.gameLabel);
  room.updatedAt = Date.now();
  saveRoomToDisk(room);
  broadcastCoopRoom(room);
  return telemetry;
}

function readJsonBody<T>(req: http.IncomingMessage): Promise<T> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('error', reject);
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') as T);
      } catch (e) {
        reject(e);
      }
    });
  });
}

function broadcastCoopRoom(room: CoopRoom): void {
  for (const client of room.clients) {
    try {
      const resolvedPid = resolveViewerPlayerId(room, client.viewerPlayerId, client.viewerPlayerName);
      const payload = `data: ${JSON.stringify(serializeRoomPayload(room, resolvedPid, client.revealAll))}\n\n`;
      client.res.write(payload);
    } catch {
      room.clients.delete(client);
    }
  }
}

function getLanUrls(): string[] {
  const urls: string[] = [];
  const ifaces = os.networkInterfaces();
  for (const name of Object.keys(ifaces)) {
    for (const info of ifaces[name] || []) {
      if (info.family === 'IPv4' && !info.internal) {
        urls.push(`http://${info.address}:${PORT}`);
      }
    }
  }
  return urls;
}

/**
 * Detects direct gaming VPN interfaces (Radmin VPN 26.x.x.x, Tailscale 100.64-127.x.x, ZeroTier, Hamachi 25.x.x.x)
 * so players can share ultra-fast, zero-drop direct links for large 3DS/Switch ROM downloads!
 */
function getVpnUrls(): { label: string; url: string }[] {
  const found: { label: string; url: string }[] = [];
  const ifaces = os.networkInterfaces();
  for (const name of Object.keys(ifaces)) {
    const lower = name.toLowerCase();
    for (const info of ifaces[name] || []) {
      if (info.family !== 'IPv4' || info.internal) continue;
      const ip = info.address;
      if (lower.includes('radmin') || ip.startsWith('26.')) {
        found.push({ label: 'Radmin VPN', url: `http://${ip}:${PORT}` });
      } else if (lower.includes('tailscale') || /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(ip)) {
        found.push({ label: 'Tailscale VPN', url: `http://${ip}:${PORT}` });
      } else if (lower.includes('zerotier')) {
        found.push({ label: 'ZeroTier VPN', url: `http://${ip}:${PORT}` });
      } else if (lower.includes('hamachi') || ip.startsWith('25.')) {
        found.push({ label: 'Hamachi VPN', url: `http://${ip}:${PORT}` });
      }
    }
  }
  return found;
}

function sendJson(res: http.ServerResponse, status: number, payload: unknown): void {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  });
  res.end(body);
}

function sanitizeFileName(raw: string): string {
  const base = path.basename(raw || 'rom.nds');
  return base.replace(/[^a-zA-Z0-9._\-\s()]/g, '_').trim() || 'rom.nds';
}

function streamReqToFile(req: http.IncomingMessage, destPath: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const ws = fs.createWriteStream(destPath);
    let total = 0;
    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
    });
    req.on('error', (err) => {
      ws.destroy();
      reject(err);
    });
    ws.on('error', reject);
    ws.on('finish', () => resolve(total));
    req.pipe(ws);
  });
}

function parseUprLog(logText: string): {
  starters: string[];
  levelCaps: { leader: string; cap: number }[];
  appliedTweaks: string[];
  overviewLines: string[];
} {
  const lines = logText.split(/\r?\n/);
  const starters: string[] = [];
  const levelCaps: { leader: string; cap: number }[] = [];
  const appliedTweaks: string[] = [];
  const overviewLines: string[] = [];

  let section = '';
  let inTweaks = false;

  for (const raw of lines) {
    const line = raw.trim();
    if (line.includes('{SRPK}') && line.startsWith('(')) { section = 'SRPK'; continue; }
    if (line.includes('{LVLC}') && line.startsWith('(')) { section = 'LVLC'; continue; }
    if (line.includes('{OVRD}') && line.startsWith('(')) { section = 'OVRD'; continue; }
    if (line.startsWith('=====')) { section = ''; inTweaks = false; continue; }

    if (section === 'SRPK') {
      const m = line.match(/^Set starter \d+ to (.+)$/i);
      if (m) starters.push(m[1].trim());
    } else if (section === 'LVLC') {
      const m = line.match(/^(.+?)\s*-\s*Level Cap:\s*(\d+)/i);
      if (m) levelCaps.push({ leader: m[1].trim(), cap: Number(m[2]) });
    } else if (section === 'OVRD') {
      if (line.startsWith('The following Misc. Tweaks')) {
        inTweaks = true;
        continue;
      }
      if (inTweaks) {
        if (!line) inTweaks = false;
        else appliedTweaks.push(line);
      } else if (line && line.includes(':') && !line.startsWith('Randomizer')) {
        overviewLines.push(line);
      }
    }
  }

  return { starters, levelCaps, appliedTweaks, overviewLines };
}

async function zipDirectory(srcDir: string, zipOutPath: string): Promise<void> {
  const sevenZip = 'C:\\Program Files\\7-Zip\\7z.exe';
  if (fs.existsSync(sevenZip)) {
    await execFileAsync(sevenZip, ['a', '-tzip', '-mx=3', zipOutPath, path.join(srcDir, '*')], {
      maxBuffer: 10 * 1024 * 1024,
    });
  } else {
    if (fs.existsSync(zipOutPath)) {
      fs.rmSync(zipOutPath, { force: true });
    }
    await execFileAsync(
      'powershell.exe',
      [
        '-NoProfile',
        '-Command',
        'Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::CreateFromDirectory($env:ZIP_SRC, $env:ZIP_DST, [System.IO.Compression.CompressionLevel]::Fastest, $false)',
      ],
      {
        maxBuffer: 10 * 1024 * 1024,
        env: { ...process.env, ZIP_SRC: srcDir, ZIP_DST: zipOutPath },
      }
    );
  }
}

interface SingleRandomizeResult {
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
}

/**
 * Core UPR-FVX pipeline shared by Solo (/api/randomize) AND Multiplayer Room Pack Generator!
 */
async function runUprRandomizeForSeed(params: {
  inPath: string;
  origName: string;
  settings: UniversalSettings;
  targetGen: number;
  playerTag?: string;
  keepLonger?: boolean;
}): Promise<SingleRandomizeResult> {
  const t0 = Date.now();
  const { inPath, origName, settings, targetGen, playerTag, keepLonger } = params;
  const jobId = crypto.randomBytes(6).toString('hex');
  const jobDir = path.join(TMP_ROOT, jobId);
  fs.mkdirSync(jobDir, { recursive: true });

  const is3ds = /\.(3ds|cia|cxi)$/i.test(origName);
  const saveAsLayeredFs = is3ds && settings.output3dsLayeredFs;
  const ext = path.extname(origName) || '.nds';
  const baseNoExt = origName.slice(0, origName.length - ext.length);
  const safeSeed = (settings.seed || 'SEED').replace(/[^a-zA-Z0-9_-]/g, '');
  const cleanTag = playerTag ? `_${playerTag.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 14)}` : '';

  const outBasePath = saveAsLayeredFs
    ? path.join(jobDir, `${baseNoExt}${cleanTag}_RAND_${safeSeed}_LayeredFS`)
    : path.join(jobDir, `${baseNoExt}${cleanTag}_RAND_${safeSeed}${ext}`);

  const uprSettingsStr = encodeToUprFvxSettingsString(settings, baseNoExt, targetGen);
  const numericSeed = String(hashSeed(settings.seed || String(Date.now())));

  const useShim = fs.existsSync(UPR_CLI_RUNNER_CLASS);
  const args = useShim
    ? [
        is3ds ? '-Xmx4608M' : '-Xmx2048M',
        '-cp',
        `${UPR_JAR}${path.delimiter}${SCRIPTS_DIR}`,
        'UprCliRunner',
        '-i',
        inPath,
        '-o',
        outBasePath,
        '-S',
        uprSettingsStr,
        '-z',
        numericSeed,
        '-l',
      ]
    : [
        is3ds ? '-Xmx4608M' : '-Xmx2048M',
        '-jar',
        UPR_JAR,
        'cli',
        '-i',
        inPath,
        '-o',
        outBasePath,
        '-S',
        uprSettingsStr,
        '-z',
        numericSeed,
        '-l',
      ];
  if (saveAsLayeredFs) {
    args.push('-d');
  }

  let stdout = '';
  let stderr = '';
  try {
    const resExec = await execFileAsync(JAVA_BIN, args, {
      cwd: UPR_DIR,
      maxBuffer: 20 * 1024 * 1024,
    });
    stdout = resExec.stdout;
    stderr = resExec.stderr;
  } catch (execErr: unknown) {
    const e = execErr as { stdout?: string; stderr?: string; message?: string };
    const rawErr = `${e.stderr || ''}\n${e.stdout || ''}`.trim();
    let friendly = 'UPR-FVX no pudo randomizar esta ROM.';
    if (rawErr.includes('EXTRA_MEMORY_NOT_AVAILABLE')) {
      friendly =
        'Java no pudo reservar suficiente RAM (4.5 GB) para esta ROM de 3DS. Cierra programas pesados e inténtalo de nuevo.';
    } else if (rawErr.includes('formeNumber')) {
      friendly =
        'Esta ROM hack modificó índices de formas internas que UPR-FVX no reconoce (ej. Sacred Gold hack español). Prueba con la ROM base limpia (HeartGold/SoulSilver/Platino/Rubí Omega) o usa el modo Offline para Platino/Renegade Platinum.';
    } else if (rawErr.includes('Could not load') || rawErr.includes('NOT_SUPPORTED')) {
      friendly =
        'Formato o ROM no reconocida por UPR-FVX. Verifica que sea un juego de Gen 1–7 (.gb, .gbc, .gba, .nds, .3ds, .cia, .cxi) desencriptado.';
    } else if (rawErr.includes('encrypted') || rawErr.includes('Encrypted')) {
      friendly = 'Esta ROM de 3DS está encriptada. Necesitas una ROM desencriptada (para Citra/Azahar).';
    }
    const err = new Error(friendly) as Error & { detail?: string; status?: number };
    err.detail = rawErr.slice(0, 1200);
    err.status = 422;
    throw err;
  }

  let finalRomPath = outBasePath;
  let finalFileName = path.basename(outBasePath);

  if (saveAsLayeredFs && fs.existsSync(outBasePath) && fs.statSync(outBasePath).isDirectory()) {
    const zipPath = `${outBasePath}.zip`;
    await zipDirectory(outBasePath, zipPath);
    finalRomPath = zipPath;
    finalFileName = path.basename(zipPath);
  } else if (!fs.existsSync(finalRomPath)) {
    const candidates = fs
      .readdirSync(jobDir)
      .filter((f) => f.startsWith(`${baseNoExt}${cleanTag}_RAND_${safeSeed}`) && !f.endsWith('.log'));
    if (candidates.length > 0) {
      finalRomPath = path.join(jobDir, candidates[0]);
      finalFileName = candidates[0];
    }
  }

  const logCandidates = fs.readdirSync(jobDir).filter((f) => f.endsWith('.log'));
  const logPath = logCandidates.length > 0 ? path.join(jobDir, logCandidates[0]) : undefined;
  const logText = logPath ? fs.readFileSync(logPath, 'utf8') : '';
  const parsed = parseUprLog(logText);

  const guideData = parseGuideFromLog(logText, {
    gameName: `${baseNoExt}${playerTag ? ` (${playerTag})` : ''}`,
    seed: settings.seed,
    settings,
    levelCaps: parsed.levelCaps,
    starters: parsed.starters,
    appliedTweaks: parsed.appliedTweaks,
  });
  const guideHtml = generateAntiSpoilerGuideHtml(guideData);
  const guideFileName = `Guia_${baseNoExt}${cleanTag}_RAND_${safeSeed}.html`;
  const guidePath = path.join(jobDir, guideFileName);
  fs.writeFileSync(guidePath, guideHtml, 'utf8');

  const sizeBytes = fs.existsSync(finalRomPath) ? fs.statSync(finalRomPath).size : 0;
  jobs.set(jobId, {
    id: jobId,
    romPath: finalRomPath,
    romFileName: finalFileName,
    logPath,
    logFileName: `${baseNoExt}${cleanTag}_RAND_${safeSeed}_SPOILER.txt`,
    guidePath,
    guideFileName,
    keepLonger,
    createdAt: Date.now(),
  });

  return {
    jobId,
    suggestedFileName: finalFileName,
    sizeBytes,
    elapsedMs: Date.now() - t0,
    downloadUrl: `/api/download/${jobId}/rom`,
    logUrl: logPath ? `/api/download/${jobId}/log` : null,
    guideUrl: `/api/download/${jobId}/guide`,
    evolutionChangesCount: guideData.evolutionChanges.length,
    seed: settings.seed,
    starters: parsed.starters,
    levelCaps: parsed.levelCaps,
    appliedTweaks: parsed.appliedTweaks,
    overviewLines: parsed.overviewLines,
    spoilerPreview: logText.slice(0, 60000),
    consoleOut: (stdout + '\n' + stderr).trim().slice(0, 1000),
  };
}

// 1-Click Cloudflare Quick Tunnel helper
async function ensureCloudflaredBinary(): Promise<string> {
  if (fs.existsSync(CLOUDFLARED_BIN) && fs.statSync(CLOUDFLARED_BIN).size > 5_000_000) {
    return CLOUDFLARED_BIN;
  }
  const url = 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe';
  await execFileAsync(
    'powershell.exe',
    [
      '-NoProfile',
      '-Command',
      `$ProgressPreference = 'SilentlyContinue'; Invoke-WebRequest -Uri '${url}' -OutFile '${CLOUDFLARED_BIN}' -UseBasicParsing`,
    ],
    { timeout: 90_000, maxBuffer: 5 * 1024 * 1024 }
  );
  if (!fs.existsSync(CLOUDFLARED_BIN)) {
    throw new Error('No se pudo descargar cloudflared.exe automáticamente.');
  }
  return CLOUDFLARED_BIN;
}

function stopOnlineTunnel(): void {
  if (tunnelProc) {
    try {
      tunnelProc.kill();
    } catch {
      // ignore
    }
    tunnelProc = null;
  }
  publicTunnelUrl = null;
  publicTunnelProvider = null;
}

async function verifyTunnelReachable(url: string, attempts = 5, delayMs = 2200, timeoutMs = 6000): Promise<boolean> {
  for (let i = 0; i < attempts; i++) {
    try {
      const resp = await fetch(`${url}/api/status`, {
        signal: AbortSignal.timeout(timeoutMs),
        headers: { 'User-Agent': 'PokeRandomizerStudio/2.6' },
      });
      if (resp.ok) return true;
    } catch {
      // DNS or TLS cert still propagating
    }
    if (i < attempts - 1) {
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  return false;
}

function spawnTunnelProvider(
  exe: string,
  args: string[],
  urlRegex: RegExp,
  timeoutMs: number
): Promise<{ proc: ChildProcess; url: string }> {
  return new Promise((resolve, reject) => {
    const proc = spawn(exe, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        try {
          proc.kill();
        } catch {
          // ignore
        }
        reject(new Error(`Timeout esperando URL pública (${path.basename(exe)})`));
      }
    }, timeoutMs);

    const handleChunk = (chunk: Buffer) => {
      const text = chunk.toString('utf8');
      const match = text.match(urlRegex);
      if (match && !settled) {
        settled = true;
        clearTimeout(timer);
        resolve({ proc, url: match[0] });
      }
    };

    proc.stdout?.on('data', handleChunk);
    proc.stderr?.on('data', handleChunk);
    proc.on('error', (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(err);
      }
    });
    proc.on('exit', (code) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        reject(new Error(`Túnel terminó inesperadamente (código ${code ?? 'null'})`));
      }
    });
  });
}

async function startOnlineTunnel(): Promise<string> {
  if (publicTunnelUrl && tunnelProc && !tunnelProc.killed) {
    return publicTunnelUrl;
  }
  stopOnlineTunnel();
  tunnelLastError = null;

  // Priority order: alert-free & reliable tunnels first (Cloudflare -> localhost.run),
  // and only fall back to Serveo (which browsers may flag and cuts large downloads) as last resort.
  const candidates: {
    name: string;
    verifyAttempts: number;
    verifyDelayMs: number;
    verifyTimeoutMs: number;
    run: () => Promise<{ proc: ChildProcess; url: string }>;
  }[] = [
    {
      name: 'Cloudflare (HTTP/2)',
      verifyAttempts: 8,
      verifyDelayMs: 2200,
      verifyTimeoutMs: 5000,
      run: async () => {
        const bin = await ensureCloudflaredBinary();
        // Force HTTP/2 over TCP 443 — bypasses ISP/router UDP-QUIC 7844 blocks that cause random drops!
        return spawnTunnelProvider(
          bin,
          ['tunnel', '--protocol', 'http2', '--url', `http://127.0.0.1:${PORT}`, '--no-autoupdate'],
          /https:\/\/[a-z0-9-]+\.trycloudflare\.com/i,
          18_000
        );
      },
    },
    {
      name: 'Cloudflare (Auto)',
      verifyAttempts: 6,
      verifyDelayMs: 2200,
      verifyTimeoutMs: 5000,
      run: async () => {
        const bin = await ensureCloudflaredBinary();
        return spawnTunnelProvider(
          bin,
          ['tunnel', '--url', `http://127.0.0.1:${PORT}`, '--no-autoupdate'],
          /https:\/\/[a-z0-9-]+\.trycloudflare\.com/i,
          16_000
        );
      },
    },
    {
      name: 'localhost.run',
      verifyAttempts: 6,
      verifyDelayMs: 2500,
      verifyTimeoutMs: 7000,
      run: () =>
        spawnTunnelProvider(
          'ssh',
          [
            '-o',
            'StrictHostKeyChecking=no',
            '-o',
            'UserKnownHostsFile=NUL',
            '-o',
            'ServerAliveInterval=30',
            '-R',
            `80:127.0.0.1:${PORT}`,
            'nokey@localhost.run',
          ],
          /https:\/\/[a-z0-9.-]+\.lhr\.life/i,
          18_000
        ),
    },
    {
      name: 'Serveo',
      verifyAttempts: 4,
      verifyDelayMs: 2000,
      verifyTimeoutMs: 5000,
      run: () =>
        spawnTunnelProvider(
          'ssh',
          [
            '-o',
            'StrictHostKeyChecking=no',
            '-o',
            'UserKnownHostsFile=NUL',
            '-o',
            'ServerAliveInterval=30',
            '-R',
            `80:127.0.0.1:${PORT}`,
            'serveo.net',
          ],
          /https:\/\/[a-z0-9.-]+\.serveo[a-z0-9.-]*/i,
          16_000
        ),
    },
  ];

  const errors: string[] = [];
  for (const cand of candidates) {
    try {
      const { proc, url } = await cand.run();
      const reachable = await verifyTunnelReachable(
        url,
        cand.verifyAttempts,
        cand.verifyDelayMs,
        cand.verifyTimeoutMs
      );
      if (reachable) {
        tunnelProc = proc;
        publicTunnelUrl = url;
        publicTunnelProvider = cand.name;
        proc.on('exit', () => {
          if (tunnelProc === proc) {
            tunnelProc = null;
            publicTunnelUrl = null;
            publicTunnelProvider = null;
            for (const r of coopRooms.values()) broadcastCoopRoom(r);
          }
        });
        for (const r of coopRooms.values()) broadcastCoopRoom(r);
        return url;
      }
      try {
        proc.kill();
      } catch {
        // ignore
      }
      errors.push(`${cand.name}: DNS/HTTPS no respondió (${url})`);
    } catch (err: unknown) {
      errors.push(`${cand.name}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  tunnelLastError = `No se pudo abrir un túnel público verificable (${errors.join(' | ')})`;
  throw new Error(tunnelLastError);
}

process.on('SIGINT', () => {
  stopOnlineTunnel();
  process.exit(0);
});
process.on('SIGTERM', () => {
  stopOnlineTunnel();
  process.exit(0);
});
process.on('exit', () => stopOnlineTunnel());

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
};

const server = http.createServer(async (req, res) => {
  try {
    const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = urlObj.pathname;

    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      });
      res.end();
      return;
    }

    // 1. Engine & Tunnel Status
    if (pathname === '/api/status' && req.method === 'GET') {
      return sendJson(res, 200, {
        online: true,
        engine: 'UPR-FVX v1.6.4 (Gen 1–7) + Switch Gen 8 (Espada/Escudo v1.3.2)',
        javaAvailable: fs.existsSync(JAVA_BIN) && fs.existsSync(UPR_JAR),
        swshAvailable: fs.existsSync(SWSH_SCRIPT),
        ryujinxAvailable: getRyujinxPaths().available,
        xdeltaAvailable: fs.existsSync(XDELTA_BIN),
        cloudflaredAvailable: fs.existsSync(CLOUDFLARED_BIN),
        tunnelRunning: Boolean(publicTunnelUrl && tunnelProc && !tunnelProc.killed),
        publicUrl: publicTunnelUrl,
        tunnelProvider: publicTunnelProvider,
        tunnelLastError,
        activeRoomsCount: coopRooms.size,
        lanUrls: getLanUrls(),
        vpnUrls: getVpnUrls(),
        port: PORT,
      });
    }

    // 1.7 Nintendo Switch Gen 8 (Sword/Shield v1.3.2) Dump Auto-Discovery, Inspection & Solo Randomization
    if (pathname === '/api/switch/discover' && req.method === 'GET') {
      return sendJson(res, 200, {
        swshAvailable: fs.existsSync(SWSH_SCRIPT),
        ryujinxAvailable: getRyujinxPaths().available,
        dumps: discoverSwitchDumps(ROOT),
      });
    }

    if (pathname === '/api/switch/inspect' && req.method === 'POST') {
      const body = await readJsonBody<{ folderPath: string }>(req);
      if (!body?.folderPath) {
        return sendJson(res, 400, { error: 'Indica la ruta de la carpeta con el dump de Espada o Escudo.' });
      }
      const dump = inspectSwitchDump(body.folderPath);
      if (!dump) {
        return sendJson(res, 422, {
          error:
            'No se encontró una estructura RomFS válida de Pokémon Espada/Escudo en esa carpeta (debe contener Romfs/bin/pml o bin/pml).',
        });
      }
      if (!dump.valid) {
        return sendJson(res, 422, {
          error: `Dump incompleto. Faltan archivos clave: ${dump.missingFiles.join(', ')}`,
          dump,
        });
      }
      return sendJson(res, 200, { dump });
    }

    if (pathname === '/api/switch/randomize' && req.method === 'POST') {
      const body = await readJsonBody<{ folderPath: string; settings: UniversalSettings }>(req);
      if (!body?.folderPath || !body?.settings) {
        return sendJson(res, 400, { error: 'Faltan folderPath y settings para randomizar Switch.' });
      }
      const dump = inspectSwitchDump(body.folderPath);
      if (!dump || !dump.valid) {
        return sendJson(res, 422, {
          error: 'No se encontró un dump válido de Pokémon Espada/Escudo en esa carpeta.',
        });
      }
      try {
        const result = await runSwShRandomizeForSeed({
          swshEngineDir: SWSH_ENGINE_DIR,
          tmpRoot: TMP_ROOT,
          dump,
          settings: body.settings,
          allowAutoInstallRyujinx: true,
        });
        jobs.set(result.jobId, {
          id: result.jobId,
          romPath: result.romPath,
          romFileName: result.romFileName,
          logPath: result.logPath,
          logFileName: result.logFileName,
          guidePath: result.guidePath,
          guideFileName: result.guideFileName,
          createdAt: Date.now(),
        });
        return sendJson(res, 200, result);
      } catch (err: unknown) {
        const e = err as Error & { detail?: string; status?: number };
        return sendJson(res, e.status || 500, { error: e.message, detail: e.detail });
      }
    }

    // 1.5 1-Click Online Tunnel Control (cloudflared)
    if (pathname === '/api/tunnel/start' && req.method === 'POST') {
      try {
        const url = await startOnlineTunnel();
        return sendJson(res, 200, {
          ok: true,
          publicUrl: url,
          tunnelProvider: publicTunnelProvider,
          tunnelRunning: true,
        });
      } catch (err) {
        return sendJson(res, 500, {
          error: err instanceof Error ? err.message : 'No se pudo iniciar el túnel online.',
        });
      }
    }

    if (pathname === '/api/tunnel/stop' && req.method === 'POST') {
      stopOnlineTunnel();
      for (const r of coopRooms.values()) broadcastCoopRoom(r);
      return sendJson(res, 200, { ok: true, publicUrl: null, tunnelRunning: false });
    }

    // 1.6 Auto-discover recent PC emulator saves (.sav, .dsv, 3DS main) for 1-click Auto-Watcher
    if (pathname === '/api/saves/discover' && req.method === 'GET') {
      return sendJson(res, 200, { saves: discoverEmulatorSaves() });
    }

    // 2. Universal Randomize (Solo streaming upload -> UPR-FVX CLI)
    if (pathname === '/api/randomize' && req.method === 'POST') {
      const origName = sanitizeFileName(decodeURIComponent(String(req.headers['x-filename'] || 'game.nds')));
      const settingsB64 = String(req.headers['x-settings-b64'] || '');
      const targetGen = Number(req.headers['x-target-gen'] || '7') || 7;
      if (!settingsB64) {
        return sendJson(res, 400, { error: 'Falta cabecera X-Settings-B64 con la configuración.' });
      }

      const settings = JSON.parse(Buffer.from(settingsB64, 'base64').toString('utf8')) as UniversalSettings;
      const tmpInDir = path.join(TMP_ROOT, `in_${crypto.randomBytes(5).toString('hex')}`);
      fs.mkdirSync(tmpInDir, { recursive: true });
      const inPath = path.join(tmpInDir, origName);

      try {
        const uploadedBytes = await streamReqToFile(req, inPath);
        if (uploadedBytes < 1024) {
          return sendJson(res, 400, { error: 'El archivo ROM subido está vacío o incompleto.' });
        }
        const result = await runUprRandomizeForSeed({ inPath, origName, settings, targetGen });
        return sendJson(res, 200, result);
      } catch (err: unknown) {
        const e = err as Error & { detail?: string; status?: number };
        return sendJson(res, e.status || 500, { error: e.message, detail: e.detail });
      } finally {
        try { fs.rmSync(tmpInDir, { recursive: true, force: true }); } catch { /* ignore */ }
      }
    }

    // 3. Universal Patcher Step 1: upload base ROM
    if (pathname === '/api/patch/rom' && req.method === 'POST') {
      const romName = sanitizeFileName(decodeURIComponent(String(req.headers['x-filename'] || 'base.nds')));
      const uploadId = crypto.randomBytes(6).toString('hex');
      const dir = path.join(TMP_ROOT, `patch_${uploadId}`);
      fs.mkdirSync(dir, { recursive: true });
      const romPath = path.join(dir, romName);
      const size = await streamReqToFile(req, romPath);
      patchUploads.set(uploadId, { romPath, romName, createdAt: Date.now() });
      return sendJson(res, 200, { uploadId, romName, sizeBytes: size });
    }

    // 4. Universal Patcher Step 2: upload patch (.xdelta / .bps / .ips) and apply
    if (pathname.startsWith('/api/patch/apply/') && req.method === 'POST') {
      const uploadId = pathname.split('/').pop() || '';
      const entry = patchUploads.get(uploadId);
      if (!entry || !fs.existsSync(entry.romPath)) {
        return sendJson(res, 404, { error: 'ROM base expirada o no encontrada. Vuelve a seleccionarla.' });
      }
      const patchName = sanitizeFileName(decodeURIComponent(String(req.headers['x-filename'] || 'patch.xdelta')));
      const dir = path.dirname(entry.romPath);
      const patchPath = path.join(dir, patchName);
      await streamReqToFile(req, patchPath);

      const ext = path.extname(entry.romName) || '.nds';
      const patchBase = patchName.replace(/\.(xdelta|vcdiff|bps|ips)$/i, '');
      const outName = `${patchBase}${ext}`;
      const outPath = path.join(dir, outName);

      let format: string;
      let warnings: string[] = [];

      if (/\.(xdelta|vcdiff)$/i.test(patchName)) {
        if (!fs.existsSync(XDELTA_BIN)) {
          return sendJson(res, 500, { error: 'No se encontró xdelta3.exe en engine/tools.' });
        }
        format = 'XDELTA3';
        try {
          await execFileAsync(XDELTA_BIN, ['-d', '-f', '-s', entry.romPath, patchPath, outPath], {
            maxBuffer: 10 * 1024 * 1024,
          });
        } catch (err: unknown) {
          const e = err as { stderr?: string; message?: string };
          return sendJson(res, 422, {
            error: 'El parche .xdelta no coincide con esta ROM base (verifica la región/revisión exacta, ej. USA 3541).',
            detail: (e.stderr || e.message || '').slice(0, 600),
          });
        }
      } else {
        const romBytes = new Uint8Array(fs.readFileSync(entry.romPath));
        const patchBytes = new Uint8Array(fs.readFileSync(patchPath));
        const resPatch = applyRomPatch(romBytes, patchBytes);
        format = resPatch.format;
        warnings = resPatch.warnings;
        fs.writeFileSync(outPath, resPatch.patchedRom);
      }

      const jobId = `p_${uploadId}`;
      jobs.set(jobId, {
        id: jobId,
        patchedPath: outPath,
        patchedFileName: outName,
        createdAt: Date.now(),
      });
      return sendJson(res, 200, {
        jobId,
        format,
        fileName: outName,
        sizeBytes: fs.statSync(outPath).size,
        warnings,
        downloadUrl: `/api/download/${jobId}/patched`,
      });
    }

    // 5. Downloads (ROM, Spoiler Log, Anti-Spoiler Guide, Patched ROM)
    if (pathname.startsWith('/api/download/') && req.method === 'GET') {
      const parts = pathname.split('/');
      const jobId = parts[3];
      const kind = parts[4];
      const job = jobs.get(jobId);
      if (!job) {
        res.writeHead(404);
        res.end('Archivo no encontrado');
        return;
      }
      const filePath =
        kind === 'log'
          ? job.logPath
          : kind === 'guide'
            ? job.guidePath
            : kind === 'patched'
              ? job.patchedPath
              : job.romPath;
      const fileName =
        kind === 'log'
          ? job.logFileName
          : kind === 'guide'
            ? job.guideFileName
            : kind === 'patched'
              ? job.patchedFileName
              : job.romFileName;
      if (!filePath || !fs.existsSync(filePath)) {
        res.writeHead(404);
        res.end('Archivo no disponible');
        return;
      }
      const stat = fs.statSync(filePath);
      const contentType =
        kind === 'log'
          ? 'text/plain; charset=utf-8'
          : kind === 'guide'
            ? 'text/html; charset=utf-8'
            : 'application/octet-stream';
      const rangeHeader = req.headers.range;
      if (rangeHeader && /^bytes=\d*-\d*$/.test(rangeHeader)) {
        const [startStr, endStr] = rangeHeader.replace(/^bytes=/, '').split('-');
        const start = startStr ? Math.min(Number(startStr), stat.size - 1) : 0;
        const end = endStr ? Math.min(Number(endStr), stat.size - 1) : stat.size - 1;
        if (start <= end && start >= 0) {
          res.writeHead(206, {
            'Content-Type': contentType,
            'Content-Length': end - start + 1,
            'Content-Range': `bytes ${start}-${end}/${stat.size}`,
            'Accept-Ranges': 'bytes',
            'Content-Disposition': `attachment; filename="${fileName}"`,
            'Access-Control-Allow-Origin': '*',
          });
          fs.createReadStream(filePath, { start, end }).pipe(res);
          return;
        }
      }
      res.writeHead(200, {
        'Content-Type': contentType,
        'Content-Length': stat.size,
        'Accept-Ranges': 'bytes',
        'Content-Disposition': `attachment; filename="${fileName}"`,
        'Access-Control-Allow-Origin': '*',
      });
      fs.createReadStream(filePath).pipe(res);
      return;
    }

    // 5.5 Real-Time Central Room API (Solo / Dualocke / SoulLink / SoulDual 2v2 with Scoped Channels + Per-Player Packs)
    if (pathname === '/api/coop/rooms' && req.method === 'GET') {
      const list = Array.from(coopRooms.values())
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .map((r) => ({
          code: r.code,
          name: r.run.name,
          mode: r.run.mode,
          gameName: r.gameName,
          players: r.run.players.map((p) => ({ id: p.id, name: p.name, teamId: p.teamId, teamName: p.teamName })),
          packsReadyCount: Object.keys(r.packs).length,
          onlineCount: r.clients.size,
          updatedAt: r.updatedAt,
        }));
      return sendJson(res, 200, { rooms: list });
    }

    if (pathname === '/api/coop/rooms' && req.method === 'POST') {
      const body = await readJsonBody<{ run: SoulLinkRun; settingsCode?: string; gameName?: string }>(req);
      if (!body?.run) return sendJson(res, 400, { error: 'Falta el objeto run para crear la sala.' });
      const code = `SL-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      const room: CoopRoom = {
        code,
        run: body.run,
        settingsCode: body.settingsCode || '',
        gameName: body.gameName || '',
        packs: {},
        packGenStatus: null,
        combatAlertsByScope: {},
        catchCheckinsByScope: {},
        liveTelemetryByPlayer: {},
        watchedSaves: {},
        clients: new Set(),
        updatedAt: Date.now(),
      };
      coopRooms.set(code, room);
      saveRoomToDisk(room);
      return sendJson(res, 200, serializeRoomPayload(room, room.run.players[0]?.id || 'p1'));
    }

    if (pathname.startsWith('/api/coop/') && req.method === 'GET' && !pathname.endsWith('/stream')) {
      const code = pathname.split('/')[3]?.toUpperCase();
      const room = coopRooms.get(code || '');
      if (!room) return sendJson(res, 404, { error: `Sala ${code} no encontrada.` });
      const viewerPid = resolveViewerPlayerId(
        room,
        urlObj.searchParams.get('playerId'),
        urlObj.searchParams.get('player')
      );
      const revealAll = urlObj.searchParams.get('revealAll') === '1';
      return sendJson(res, 200, serializeRoomPayload(room, viewerPid, revealAll));
    }

    if (pathname.startsWith('/api/coop/') && req.method === 'GET' && pathname.endsWith('/stream')) {
      const code = pathname.split('/')[3]?.toUpperCase();
      const room = coopRooms.get(code || '');
      if (!room) {
        return sendJson(res, 404, { error: `Sala ${code} no encontrada.` });
      }
      const sseClient: CoopSseClient = {
        res,
        viewerPlayerId: urlObj.searchParams.get('playerId'),
        viewerPlayerName: urlObj.searchParams.get('player'),
        revealAll: urlObj.searchParams.get('revealAll') === '1',
      };
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
        'Access-Control-Allow-Origin': '*',
      });
      room.clients.add(sseClient);
      broadcastCoopRoom(room);
      // Keep-alive ping every 20s so Cloudflare / localhost.run tunnels never kill idle SSE streams
      const pingTimer = setInterval(() => {
        try {
          res.write(': ping\n\n');
        } catch {
          clearInterval(pingTimer);
          room.clients.delete(sseClient);
        }
      }, 20_000);
      req.on('close', () => {
        clearInterval(pingTimer);
        room.clients.delete(sseClient);
        broadcastCoopRoom(room);
      });
      return;
    }

    if (pathname.startsWith('/api/coop/') && req.method === 'POST') {
      const parts = pathname.split('/');
      const code = parts[3]?.toUpperCase();
      const action = parts[4];
      const room = coopRooms.get(code || '');
      if (!room) return sendJson(res, 404, { error: `Sala ${code} no encontrada.` });

      // Self-Join / Self-Naming: friend enters their OWN name & claims/renames a slot!
      if (action === 'join-player') {
        const body = await readJsonBody<{ name: string; playerId?: string }>(req);
        const cleanName = (body?.name || '').trim().slice(0, 24);
        if (!cleanName) {
          return sendJson(res, 400, { error: 'Escribe tu nombre para unirte a la sala.' });
        }
        const players = room.run.players;
        let targetIdx = -1;
        if (body?.playerId) {
          targetIdx = players.findIndex((p) => p.id === body.playerId);
        }
        if (targetIdx < 0) {
          // 1) Reuse existing slot if name already matches (case-insensitive)
          targetIdx = players.findIndex((p) => p.name.toLowerCase() === cleanName.toLowerCase());
        }
        if (targetIdx < 0) {
          // 2) Claim first generic/open slot ("Jugador 2", "Jugador 3", "Jugador 4", "Cupo libre")
          targetIdx = players.findIndex((p, idx) => idx > 0 && /^(jugador\s*\d+|cupo libre|player\s*\d+)$/i.test(p.name.trim()));
        }
        if (targetIdx < 0 && players.length < 4 && room.run.mode !== 'solo') {
          // 3) Append new player slot up to 4P if room isn't full yet!
          const nextIdx = players.length;
          const colors = ['#8b5cf6', '#10b981', '#f59e0b', '#ec4899'];
          const teamId =
            room.run.mode === 'soullink'
              ? 'coop'
              : room.run.mode === 'souldual_teams'
                ? nextIdx < 2
                  ? 'teamA'
                  : 'teamB'
                : `p${nextIdx + 1}`;
          const teamName =
            room.run.mode === 'soullink'
              ? 'Cooperativo'
              : room.run.mode === 'souldual_teams'
                ? nextIdx < 2
                  ? 'Equipo A'
                  : 'Equipo B'
                : cleanName;
          const tag = cleanName.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
          const newPid = `p${nextIdx + 1}`;
          players.push({
            id: newPid,
            name: cleanName,
            color: colors[nextIdx % colors.length],
            teamId,
            teamName,
            playerSeed: room.run.distinctSeeds
              ? `${(room.run.seed || 'POKE').toUpperCase()}-P${nextIdx + 1}${tag ? `-${tag}` : ''}`
              : room.run.seed,
          });
          for (const enc of room.run.encounters) {
            if (!enc.slots.some((s) => s.playerId === newPid)) {
              enc.slots.push({ playerId: newPid, species: '', nickname: '', level: 5 });
            }
          }
          targetIdx = nextIdx;
        }
        if (targetIdx < 0) {
          targetIdx = Math.min(1, players.length - 1);
        }

        const p = players[targetIdx];
        p.name = cleanName;
        if (room.run.mode === 'dual' || room.run.mode === 'solo') {
          p.teamName = cleanName;
        }
        // Only update derived seed if packs haven't been generated yet for this slot
        if (!room.packs[p.id] && room.run.distinctSeeds) {
          const tag = cleanName.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
          p.playerSeed = `${(room.run.seed || 'POKE').toUpperCase()}-P${targetIdx + 1}${tag ? `-${tag}` : ''}`;
        }
        if (room.packs[p.id]) {
          room.packs[p.id].playerName = cleanName;
        }
        if (room.liveTelemetryByPlayer[p.id]) {
          room.liveTelemetryByPlayer[p.id].playerName = cleanName;
        }

        room.updatedAt = Date.now();
        saveRoomToDisk(room);
        broadcastCoopRoom(room);
        return sendJson(res, 200, {
          ok: true,
          player: p,
          room: serializeRoomPayload(room, p.id),
        });
      }

      // Generate Per-Player Switch Mod Pack (.zip + Anti-Spoiler Guide + Spoiler .txt) inside the Room!
      if (action === 'generate-switch-packs') {
        const body = await readJsonBody<{ folderPath: string; settings: UniversalSettings }>(req);
        if (!body?.folderPath || !body?.settings) {
          return sendJson(res, 400, { error: 'Faltan folderPath y settings para generar packs Switch.' });
        }
        const dump = inspectSwitchDump(body.folderPath);
        if (!dump || !dump.valid) {
          return sendJson(res, 422, { error: 'Dump de Pokémon Espada/Escudo inválido o incompleto.' });
        }
        const baseSettings = body.settings;
        try {
          room.settingsCode = encodeUniversalCode(baseSettings);
          room.gameName = dump.gameName;
          const players = room.run.players;
          const totalSteps = room.run.distinctSeeds ? players.length : 1;
          room.packs = {};

          if (!room.run.distinctSeeds) {
            room.packGenStatus = {
              active: true,
              current: 1,
              total: 1,
              message: `Generando Mod Pack Switch (${baseSettings.seed}) para ${players.length} jugadores...`,
            };
            broadcastCoopRoom(room);

            const resOne = await runSwShRandomizeForSeed({
              swshEngineDir: SWSH_ENGINE_DIR,
              tmpRoot: TMP_ROOT,
              dump,
              settings: baseSettings,
              playerTag: code,
              allowAutoInstallRyujinx: false,
            });
            jobs.set(resOne.jobId, {
              id: resOne.jobId,
              romPath: resOne.romPath,
              romFileName: resOne.romFileName,
              logPath: resOne.logPath,
              logFileName: resOne.logFileName,
              guidePath: resOne.guidePath,
              guideFileName: resOne.guideFileName,
              keepLonger: true,
              createdAt: Date.now(),
            });
            for (const p of players) {
              room.packs[p.id] = {
                playerId: p.id,
                playerName: p.name,
                teamId: p.teamId,
                teamName: p.teamName,
                seed: baseSettings.seed,
                romFileName: resOne.suggestedFileName,
                sizeBytes: resOne.sizeBytes,
                romUrl: resOne.downloadUrl,
                guideUrl: resOne.guideUrl,
                logUrl: resOne.logUrl,
                starters: resOne.starters,
                levelCapsCount: resOne.levelCaps.length,
                generatedAt: Date.now(),
              };
            }
          } else {
            for (let i = 0; i < players.length; i++) {
              const p = players[i];
              const pSeed = p.playerSeed || `${baseSettings.seed}-P${i + 1}`;
              room.packGenStatus = {
                active: true,
                current: i + 1,
                total: totalSteps,
                message: `Generando Mod Pack Switch para ${p.name} (${i + 1}/${totalSteps}) · Seed: ${pSeed}`,
              };
              broadcastCoopRoom(room);

              const pSettings: UniversalSettings = { ...baseSettings, seed: pSeed };
              const resOne = await runSwShRandomizeForSeed({
                swshEngineDir: SWSH_ENGINE_DIR,
                tmpRoot: TMP_ROOT,
                dump,
                settings: pSettings,
                playerTag: p.name,
                allowAutoInstallRyujinx: i === 0 && baseSettings.swshAutoInstallRyujinx,
              });
              jobs.set(resOne.jobId, {
                id: resOne.jobId,
                romPath: resOne.romPath,
                romFileName: resOne.romFileName,
                logPath: resOne.logPath,
                logFileName: resOne.logFileName,
                guidePath: resOne.guidePath,
                guideFileName: resOne.guideFileName,
                keepLonger: true,
                createdAt: Date.now(),
              });
              room.packs[p.id] = {
                playerId: p.id,
                playerName: p.name,
                teamId: p.teamId,
                teamName: p.teamName,
                seed: pSeed,
                romFileName: resOne.suggestedFileName,
                sizeBytes: resOne.sizeBytes,
                romUrl: resOne.downloadUrl,
                guideUrl: resOne.guideUrl,
                logUrl: resOne.logUrl,
                starters: resOne.starters,
                levelCapsCount: resOne.levelCaps.length,
                generatedAt: Date.now(),
              };
            }
          }

          room.packGenStatus = null;
          room.updatedAt = Date.now();
          saveRoomToDisk(room);
          broadcastCoopRoom(room);
          return sendJson(res, 200, serializeRoomPayload(room, room.run.players[0]?.id || 'p1'));
        } catch (err: unknown) {
          room.packGenStatus = null;
          broadcastCoopRoom(room);
          const e = err as Error & { detail?: string; status?: number };
          return sendJson(res, e.status || 500, { error: e.message, detail: e.detail });
        }
      }

      // Generate Per-Player ROM + Anti-Spoiler Guide + Spoiler .txt Packs directly inside the Room!
      if (action === 'generate-packs') {
        const origName = sanitizeFileName(decodeURIComponent(String(req.headers['x-filename'] || 'game.nds')));
        const settingsB64 = String(req.headers['x-settings-b64'] || '');
        const targetGen = Number(req.headers['x-target-gen'] || '7') || 7;
        const gameNameHeader = decodeURIComponent(String(req.headers['x-gamename'] || origName));
        if (!settingsB64) {
          return sendJson(res, 400, { error: 'Falta cabecera X-Settings-B64.' });
        }
        const baseSettings = JSON.parse(Buffer.from(settingsB64, 'base64').toString('utf8')) as UniversalSettings;

        const tmpInDir = path.join(TMP_ROOT, `room_in_${code}_${crypto.randomBytes(4).toString('hex')}`);
        fs.mkdirSync(tmpInDir, { recursive: true });
        const inPath = path.join(tmpInDir, origName);

        try {
          const uploadedBytes = await streamReqToFile(req, inPath);
          if (uploadedBytes < 1024) {
            return sendJson(res, 400, { error: 'El archivo ROM subido está vacío o incompleto.' });
          }

          room.settingsCode = encodeUniversalCode(baseSettings);
          room.gameName = gameNameHeader;
          const players = room.run.players;
          const totalSteps = room.run.distinctSeeds ? players.length : 1;
          room.packs = {};

          if (!room.run.distinctSeeds) {
            room.packGenStatus = {
              active: true,
              current: 1,
              total: 1,
              message: `Generando pack compartido (${baseSettings.seed}) para ${players.length} jugadores...`,
            };
            broadcastCoopRoom(room);

            const resOne = await runUprRandomizeForSeed({
              inPath,
              origName,
              settings: baseSettings,
              targetGen,
              playerTag: code,
              keepLonger: true,
            });
            for (const p of players) {
              room.packs[p.id] = {
                playerId: p.id,
                playerName: p.name,
                teamId: p.teamId,
                teamName: p.teamName,
                seed: baseSettings.seed,
                romFileName: resOne.suggestedFileName,
                sizeBytes: resOne.sizeBytes,
                romUrl: resOne.downloadUrl,
                guideUrl: resOne.guideUrl,
                logUrl: resOne.logUrl,
                starters: resOne.starters,
                levelCapsCount: resOne.levelCaps.length,
                generatedAt: Date.now(),
              };
            }
          } else {
            for (let i = 0; i < players.length; i++) {
              const p = players[i];
              const pSeed = p.playerSeed || `${baseSettings.seed}-P${i + 1}`;
              room.packGenStatus = {
                active: true,
                current: i + 1,
                total: totalSteps,
                message: `Generando ROM + Guía + Log para ${p.name} (${i + 1}/${totalSteps}) · Seed: ${pSeed}`,
              };
              broadcastCoopRoom(room);

              const pSettings: UniversalSettings = { ...baseSettings, seed: pSeed };
              const resOne = await runUprRandomizeForSeed({
                inPath,
                origName,
                settings: pSettings,
                targetGen,
                playerTag: p.name,
                keepLonger: true,
              });
              room.packs[p.id] = {
                playerId: p.id,
                playerName: p.name,
                teamId: p.teamId,
                teamName: p.teamName,
                seed: pSeed,
                romFileName: resOne.suggestedFileName,
                sizeBytes: resOne.sizeBytes,
                romUrl: resOne.downloadUrl,
                guideUrl: resOne.guideUrl,
                logUrl: resOne.logUrl,
                starters: resOne.starters,
                levelCapsCount: resOne.levelCaps.length,
                generatedAt: Date.now(),
              };
            }
          }

          room.packGenStatus = null;
          room.updatedAt = Date.now();
          saveRoomToDisk(room);
          broadcastCoopRoom(room);
          return sendJson(res, 200, serializeRoomPayload(room, room.run.players[0]?.id || 'p1'));
        } catch (err: unknown) {
          room.packGenStatus = null;
          broadcastCoopRoom(room);
          const e = err as Error & { detail?: string; status?: number };
          return sendJson(res, e.status || 500, { error: e.message, detail: e.detail });
        } finally {
          try { fs.rmSync(tmpInDir, { recursive: true, force: true }); } catch { /* ignore */ }
        }
      }

      if (action === 'state') {
        const body = await readJsonBody<{ run: SoulLinkRun; settingsCode?: string; actorPlayerId?: string }>(req);
        if (body?.run) {
          room.run = mergeScopedRunUpdate(room.run, body.run, body.actorPlayerId);
          if (body.settingsCode) room.settingsCode = body.settingsCode;
          room.updatedAt = Date.now();
          saveRoomToDisk(room);
          broadcastCoopRoom(room);
        }
        return sendJson(res, 200, { ok: true, code, updatedAt: room.updatedAt });
      }

      // Scoped Combat Alert (Team A vs Team B isolated in 2v2 SoulDual; Global for Duals; Coop for SoulLink)
      if (action === 'combat-alert') {
        const body = await readJsonBody<{
          triggeredBy?: string;
          routeOrBoss?: string;
          kind?: 'route_trainer' | 'gym_boss' | 'duel';
          targetTeamId?: string;
          clear?: boolean;
        }>(req);
        const scope =
          body.targetTeamId ||
          (body.kind === 'duel' ? 'global' : room.run.mode === 'soullink' ? 'coop' : 'global');
        if (body.clear) {
          if (body.targetTeamId) {
            room.combatAlertsByScope[scope] = null;
          } else {
            room.combatAlertsByScope = {};
          }
        } else {
          room.combatAlertsByScope[scope] = {
            id: crypto.randomBytes(4).toString('hex'),
            triggeredBy: body.triggeredBy || 'Compañero',
            routeOrBoss: body.routeOrBoss || 'Entrenador en ruta',
            kind: body.kind || 'route_trainer',
            targetTeamId: scope,
            createdAt: Date.now(),
            readyPlayers: [body.triggeredBy || 'Compañero'],
            active: true,
          };
        }
        room.updatedAt = Date.now();
        broadcastCoopRoom(room);
        return sendJson(res, 200, {
          ok: true,
          combatAlert: getPrimaryCombatAlert(room),
          combatAlertsByScope: room.combatAlertsByScope,
        });
      }

      if (action === 'ready') {
        const body = await readJsonBody<{ playerName: string; targetTeamId?: string }>(req);
        const targetScope = body.targetTeamId;
        const alert = targetScope ? room.combatAlertsByScope[targetScope] : getPrimaryCombatAlert(room);
        if (alert && body?.playerName) {
          if (!alert.readyPlayers.includes(body.playerName)) {
            alert.readyPlayers.push(body.playerName);
          }
          room.updatedAt = Date.now();
          broadcastCoopRoom(room);
        }
        return sendJson(res, 200, {
          ok: true,
          combatAlert: getPrimaryCombatAlert(room),
          combatAlertsByScope: room.combatAlertsByScope,
        });
      }

      // Live Save Telemetry pushed by ANY player's Browser Auto-Watcher (Chrome/Edge) or manual .sav!
      if (action === 'telemetry') {
        const body = await readJsonBody<{
          playerId: string;
          playerName?: string;
          gameLabel?: string;
          fileName?: string;
          party: LivePartyMon[];
          source?: 'browser_watcher' | 'server_watcher' | 'manual_sav';
          syncRun?: boolean;
        }>(req);
        if (!body?.playerId || !Array.isArray(body.party)) {
          return sendJson(res, 400, { error: 'Faltan playerId y party para telemetría en vivo.' });
        }
        const player = room.run.players.find((p) => p.id === body.playerId) || room.run.players[0];
        const telemetry: LivePlayerTelemetry = {
          playerId: player.id,
          playerName: body.playerName || player.name,
          teamId: player.teamId,
          gameLabel: body.gameLabel || 'Save Gen 3–7',
          fileName: body.fileName,
          party: body.party,
          updatedAt: Date.now(),
          source: body.source || 'browser_watcher',
        };
        room.liveTelemetryByPlayer[player.id] = telemetry;
        if (body.syncRun !== false) {
          room.run = syncLivePartyIntoRun(room.run, player.id, body.party, telemetry.gameLabel);
        }
        room.updatedAt = Date.now();
        saveRoomToDisk(room);
        broadcastCoopRoom(room);
        return sendJson(res, 200, { ok: true, telemetry, run: room.run });
      }

      // Host PC Server-Side Save Auto-Watcher (fs.watch + atomic-save poll for melonDS / mGBA / Azahar)
      if (action === 'watch-save') {
        const body = await readJsonBody<{ playerId: string; filePath: string }>(req);
        if (!body?.playerId || !body?.filePath) {
          return sendJson(res, 400, { error: 'Indica playerId y la ruta del archivo .sav/.dsv/main.' });
        }
        const absPath = path.resolve(body.filePath);
        if (!fs.existsSync(absPath) || !fs.statSync(absPath).isFile()) {
          return sendJson(res, 404, { error: `No se encontró el archivo de guardado: ${absPath}` });
        }
        stopSaveWatcher(room, body.playerId);

        let initialTelemetry: LivePlayerTelemetry;
        try {
          initialTelemetry = applySaveFileToRoom(room, body.playerId, absPath);
        } catch (err) {
          return sendJson(res, 422, {
            error: err instanceof Error ? err.message : 'No se pudo leer ese archivo .sav/.dsv/main.',
          });
        }

        let lastMtimeMs = fs.statSync(absPath).mtimeMs;
        let debounceTimer: NodeJS.Timeout | null = null;
        const triggerReload = () => {
          if (debounceTimer) clearTimeout(debounceTimer);
          debounceTimer = setTimeout(() => {
            try {
              if (!fs.existsSync(absPath)) return;
              const st = fs.statSync(absPath);
              if (st.mtimeMs === lastMtimeMs) return;
              lastMtimeMs = st.mtimeMs;
              applySaveFileToRoom(room, body.playerId, absPath);
            } catch {
              // ignore transient mid-write save locks from emulator; next tick retries cleanly
            }
          }, 350);
        };

        let watcher: fs.FSWatcher | null = null;
        try {
          watcher = fs.watch(path.dirname(absPath), (_ev, fname) => {
            if (!fname || fname.toLowerCase() === path.basename(absPath).toLowerCase()) {
              triggerReload();
            }
          });
        } catch {
          watcher = null;
        }
        const interval = setInterval(triggerReload, 2500);
        room.watchedSaves[body.playerId] = {
          playerId: body.playerId,
          filePath: absPath,
          lastMtimeMs,
          watcher,
          interval,
        };
        broadcastCoopRoom(room);
        return sendJson(res, 200, { ok: true, filePath: absPath, telemetry: initialTelemetry });
      }

      if (action === 'unwatch-save') {
        const body = await readJsonBody<{ playerId: string }>(req);
        if (body?.playerId) {
          stopSaveWatcher(room, body.playerId);
          broadcastCoopRoom(room);
        }
        return sendJson(res, 200, { ok: true });
      }

      // Scoped Route First-Catch Check-in (Simultaneous Reveal + Dupes Check + 1-click Save)
      if (action === 'catch-checkin') {
        const body = await readJsonBody<{
          op: 'start' | 'submit' | 'commit' | 'clear';
          targetTeamId?: string;
          encounterId?: string;
          routeName?: string;
          startedBy?: string;
          playerId?: string;
          playerName?: string;
          species?: string;
          nickname?: string;
          status?: 'pending' | 'caught' | 'missed' | 'dupes';
          finalStatus?: 'team' | 'box' | 'missed' | 'dupes';
        }>(req);

        const scope = body.targetTeamId || (room.run.mode === 'soullink' ? 'coop' : 'global');

        if (body.op === 'clear') {
          room.catchCheckinsByScope[scope] = null;
        } else if (body.op === 'start' && body.encounterId) {
          const scopePlayers =
            scope === 'teamA' || scope === 'teamB'
              ? room.run.players.filter((p) => p.teamId === scope)
              : room.run.players;
          const entries: RouteCatchCheckin['entries'] = {};
          for (const p of scopePlayers) {
            entries[p.id] = {
              playerId: p.id,
              playerName: p.name,
              species: '',
              nickname: '',
              status: 'pending',
            };
          }
          room.catchCheckinsByScope[scope] = {
            id: crypto.randomBytes(4).toString('hex'),
            encounterId: body.encounterId,
            routeName: body.routeName || 'Ruta',
            targetTeamId: scope,
            startedBy: body.startedBy || 'Jugador',
            entries,
            createdAt: Date.now(),
            active: true,
          };
        } else if (body.op === 'submit' && body.playerId) {
          const activeCheck = room.catchCheckinsByScope[scope];
          if (activeCheck) {
            activeCheck.entries[body.playerId] = {
              playerId: body.playerId,
              playerName: body.playerName || activeCheck.entries[body.playerId]?.playerName || body.playerId,
              species: (body.species || '').trim(),
              nickname: (body.nickname || '').trim(),
              status: body.status || 'caught',
            };
          }
        } else if (body.op === 'commit') {
          const activeCheck = room.catchCheckinsByScope[scope];
          if (activeCheck) {
            const finalSt = body.finalStatus || 'team';
            room.run = {
              ...room.run,
              encounters: room.run.encounters.map((enc) => {
                if (enc.id !== activeCheck.encounterId) return enc;
                const nextSlots = enc.slots.map((sl) => {
                  const ent = activeCheck.entries[sl.playerId];
                  if (!ent) return sl;
                  return {
                    ...sl,
                    species: ent.species || sl.species,
                    nickname: ent.nickname || sl.nickname,
                  };
                });
                const nextTeamStatuses = { ...(enc.teamStatuses || {}) };
                if (scope === 'teamA' || scope === 'teamB') {
                  nextTeamStatuses[scope] = finalSt;
                } else {
                  for (const p of room.run.players) nextTeamStatuses[p.teamId] = finalSt;
                }
                return {
                  ...enc,
                  status: scope === 'teamA' || scope === 'teamB' ? enc.status : finalSt,
                  teamStatuses: nextTeamStatuses,
                  slots: nextSlots,
                };
              }),
            };
            room.catchCheckinsByScope[scope] = null;
            saveRoomToDisk(room);
          }
        }

        room.updatedAt = Date.now();
        broadcastCoopRoom(room);
        return sendJson(res, 200, {
          ok: true,
          catchCheckinsByScope: room.catchCheckinsByScope,
          run: room.run,
        });
      }
    }

    // 6. Serve Built Static Frontend (dist/)
    let reqPath = pathname === '/' ? '/index.html' : pathname;
    const safeRel = path.normalize(reqPath).replace(/^(\.\.[/\\])+/, '');
    let fullPath = path.join(DIST_DIR, safeRel);
    if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
      fullPath = path.join(DIST_DIR, 'index.html');
    }
    if (!fs.existsSync(fullPath)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Ejecuta "npm run build" primero para compilar la interfaz web.');
      return;
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    fs.createReadStream(fullPath).pipe(res);
  } catch (err) {
    console.error('[Server Error]', err);
    sendJson(res, 500, { error: err instanceof Error ? err.message : 'Error interno del servidor' });
  }
});

// Cleanup old solo temp jobs every 30 min (keep multiplayer room packs for 24h)
setInterval(() => {
  const soloCutoff = Date.now() - 2 * 60 * 60 * 1000;
  const packCutoff = Date.now() - 24 * 60 * 60 * 1000;
  for (const [id, job] of jobs.entries()) {
    const cutoff = job.keepLonger ? packCutoff : soloCutoff;
    if (job.createdAt < cutoff) {
      jobs.delete(id);
      const dir = job.romPath ? path.dirname(job.romPath) : job.patchedPath ? path.dirname(job.patchedPath) : null;
      if (dir && dir.startsWith(TMP_ROOT)) {
        try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* ignore */ }
      }
    }
  }
}, 30 * 60 * 1000);

server.listen(PORT, '0.0.0.0', () => {
  console.log('');
  console.log('====================================================================');
  console.log('   POKERANDOMIZER STUDIO v2.6 — SERVIDOR CENTRAL (GEN 1–8 SWITCH)');
  console.log('====================================================================');
  console.log(`   PC (Local)  : http://localhost:${PORT}`);
  for (const u of getLanUrls()) {
    console.log(`   Celular WiFi: ${u}`);
  }
  console.log(`   Motor Gen1-7: ${fs.existsSync(UPR_JAR) ? 'UPR-FVX v1.6.4 LISTO' : 'NO ENCONTRADO'}`);
  console.log(`   Motor Switch: ${fs.existsSync(SWSH_SCRIPT) ? 'SwSh v1.3.2 + ExLaunch LISTO' : 'NO ENCONTRADO'}`);
  console.log(`   Parcheador  : ${fs.existsSync(XDELTA_BIN) ? 'xdelta3 + BPS + IPS LISTO' : 'BPS + IPS'}`);
  console.log(`   Salas Activas: ${coopRooms.size}`);
  console.log('====================================================================');
  console.log('   Mantén esta ventana abierta mientras uses el Servidor.');
  console.log('');
});
