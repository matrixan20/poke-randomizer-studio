// PokeRandomizer Studio v2 — Universal Gen 1-7 Local & LAN Wi-Fi Server
// Powers GB, GBC, GBA, NDS (Pt/HGSS/BW2) & 3DS (XY/ORAS/SM/USUM) via bundled UPR-FVX v1.6.4 + Java 25,
// plus native xdelta3 / BPS / IPS ROM patching with streaming file uploads (supports up to 4.5GB 3DS ROMs).

import { execFile } from 'node:child_process';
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
import { UniversalSettings } from '../src/core/universal/settings';
import { CoopCombatAlert, SoulLinkRun } from '../src/core/universal/soullink';
import { encodeToUprFvxSettingsString } from '../src/core/universal/uprFvxEncoder';

const execFileAsync = promisify(execFile);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT, 'dist');
const ENGINE_DIR = path.join(ROOT, 'engine');
const UPR_DIR = path.join(ENGINE_DIR, 'upr-fvx');
const JAVA_BIN = path.join(UPR_DIR, 'java', 'bin', 'java.exe');
const UPR_JAR = path.join(UPR_DIR, 'UPR-FVX.jar');
const XDELTA_BIN = path.join(ENGINE_DIR, 'tools', 'xdelta3.exe');
const TMP_ROOT = path.join(ENGINE_DIR, 'jobs');

fs.mkdirSync(TMP_ROOT, { recursive: true });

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
  createdAt: number;
}

const jobs = new Map<string, JobRecord>();
const patchUploads = new Map<string, { romPath: string; romName: string; createdAt: number }>();

// Real-time SoulLink / Dualocke / TriSoulLink / 2v2 Co-op Rooms (SSE — zero extra dependencies)
interface CoopRoom {
  code: string;
  run: SoulLinkRun;
  settingsCode: string; // Shared PRS2-... rules code for all players!
  combatAlert: CoopCombatAlert | null;
  clients: Set<http.ServerResponse>;
  updatedAt: number;
}
const coopRooms = new Map<string, CoopRoom>();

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
  const payload = `data: ${JSON.stringify({
    code: room.code,
    run: room.run,
    settingsCode: room.settingsCode,
    combatAlert: room.combatAlert,
    onlineCount: room.clients.size,
    updatedAt: room.updatedAt,
  })}\n\n`;
  for (const client of room.clients) {
    try {
      client.write(payload);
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
    await execFileAsync(
      'powershell.exe',
      [
        '-NoProfile',
        '-Command',
        `Compress-Archive -Path '${srcDir}\\*' -DestinationPath '${zipOutPath}' -Force`,
      ],
      { maxBuffer: 10 * 1024 * 1024 }
    );
  }
}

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

    // 1. Engine Status
    if (pathname === '/api/status' && req.method === 'GET') {
      return sendJson(res, 200, {
        online: true,
        engine: 'Universal Pokémon Randomizer FVX v1.6.4 (Gen 1–7)',
        javaAvailable: fs.existsSync(JAVA_BIN) && fs.existsSync(UPR_JAR),
        xdeltaAvailable: fs.existsSync(XDELTA_BIN),
        lanUrls: getLanUrls(),
        port: PORT,
      });
    }

    // 2. Universal Randomize (Gen 1-7 streaming upload -> UPR-FVX CLI)
    if (pathname === '/api/randomize' && req.method === 'POST') {
      const t0 = Date.now();
      const origName = sanitizeFileName(decodeURIComponent(String(req.headers['x-filename'] || 'game.nds')));
      const settingsB64 = String(req.headers['x-settings-b64'] || '');
      const targetGen = Number(req.headers['x-target-gen'] || '7') || 7;
      if (!settingsB64) {
        return sendJson(res, 400, { error: 'Falta cabecera X-Settings-B64 con la configuración.' });
      }

      const settings = JSON.parse(Buffer.from(settingsB64, 'base64').toString('utf8')) as UniversalSettings;
      const jobId = crypto.randomBytes(6).toString('hex');
      const jobDir = path.join(TMP_ROOT, jobId);
      fs.mkdirSync(jobDir, { recursive: true });

      const inPath = path.join(jobDir, origName);
      const uploadedBytes = await streamReqToFile(req, inPath);
      if (uploadedBytes < 1024) {
        return sendJson(res, 400, { error: 'El archivo ROM subido está vacío o incompleto.' });
      }

      const is3ds = /\.(3ds|cia|cxi)$/i.test(origName);
      const saveAsLayeredFs = is3ds && settings.output3dsLayeredFs;
      const ext = path.extname(origName) || '.nds';
      const baseNoExt = origName.slice(0, origName.length - ext.length);
      const safeSeed = (settings.seed || 'SEED').replace(/[^a-zA-Z0-9_-]/g, '');

      const outBasePath = saveAsLayeredFs
        ? path.join(jobDir, `${baseNoExt}_RAND_${safeSeed}_LayeredFS`)
        : path.join(jobDir, `${baseNoExt}_RAND_${safeSeed}${ext}`);

      const uprSettingsStr = encodeToUprFvxSettingsString(settings, baseNoExt, targetGen);
      const numericSeed = String(hashSeed(settings.seed || String(Date.now())));

      const args = [
        is3ds ? '-Xmx4096M' : '-Xmx2048M',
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
        if (rawErr.includes('formeNumber')) {
          friendly =
            'Esta ROM hack modificó índices de formas internas que UPR-FVX no reconoce (ej. Sacred Gold hack español). Prueba con la ROM base limpia (HeartGold/SoulSilver/Platino/Rubí Omega) o usa el modo Offline para Platino/Renegade Platinum.';
        } else if (rawErr.includes('Could not load') || rawErr.includes('NOT_SUPPORTED')) {
          friendly =
            'Formato o ROM no reconocida por UPR-FVX. Verifica que sea un juego de Gen 1–7 (.gb, .gbc, .gba, .nds, .3ds, .cia, .cxi) desencriptado.';
        } else if (rawErr.includes('encrypted') || rawErr.includes('Encrypted')) {
          friendly = 'Esta ROM de 3DS está encriptada. Necesitas una ROM desencriptada (para Citra/Azahar).';
        }
        return sendJson(res, 422, { error: friendly, detail: rawErr.slice(0, 1200) });
      }

      // Locate actual output file (UPR-FVX may adjust extension, e.g. .cxi)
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
          .filter((f) => f.startsWith(`${baseNoExt}_RAND_${safeSeed}`) && !f.endsWith('.log'));
        if (candidates.length > 0) {
          finalRomPath = path.join(jobDir, candidates[0]);
          finalFileName = candidates[0];
        }
      }

      // Locate log file & build Anti-Spoiler HTML Guide
      const logCandidates = fs.readdirSync(jobDir).filter((f) => f.endsWith('.log'));
      const logPath = logCandidates.length > 0 ? path.join(jobDir, logCandidates[0]) : undefined;
      const logText = logPath ? fs.readFileSync(logPath, 'utf8') : '';
      const parsed = parseUprLog(logText);

      const guideData = parseGuideFromLog(logText, {
        gameName: baseNoExt,
        seed: settings.seed,
        settings,
        levelCaps: parsed.levelCaps,
        starters: parsed.starters,
        appliedTweaks: parsed.appliedTweaks,
      });
      const guideHtml = generateAntiSpoilerGuideHtml(guideData);
      const guideFileName = `Guia_${baseNoExt}_RAND_${safeSeed}.html`;
      const guidePath = path.join(jobDir, guideFileName);
      fs.writeFileSync(guidePath, guideHtml, 'utf8');

      // Clean up original input file to save disk space
      try { fs.unlinkSync(inPath); } catch { /* ignore */ }

      const sizeBytes = fs.existsSync(finalRomPath) ? fs.statSync(finalRomPath).size : 0;
      jobs.set(jobId, {
        id: jobId,
        romPath: finalRomPath,
        romFileName: finalFileName,
        logPath,
        logFileName: `${baseNoExt}_RAND_${safeSeed}_SPOILER.txt`,
        guidePath,
        guideFileName,
        createdAt: Date.now(),
      });

      return sendJson(res, 200, {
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
      });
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

    // 5. Downloads (ROM, Spoiler Log, Patched ROM)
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
      res.writeHead(200, {
        'Content-Type': contentType,
        'Content-Length': stat.size,
        'Content-Disposition': `attachment; filename="${fileName}"`,
        'Access-Control-Allow-Origin': '*',
      });
      fs.createReadStream(filePath).pipe(res);
      return;
    }

    // 5.5 Real-Time SoulLink / Dualocke / TriSoulLink / 2v2 Co-op Rooms (SSE)
    if (pathname === '/api/coop/rooms' && req.method === 'POST') {
      const body = await readJsonBody<{ run: SoulLinkRun; settingsCode?: string }>(req);
      if (!body?.run) return sendJson(res, 400, { error: 'Falta el objeto run para crear la sala.' });
      const code = `SL-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
      const room: CoopRoom = {
        code,
        run: body.run,
        settingsCode: body.settingsCode || '',
        combatAlert: null,
        clients: new Set(),
        updatedAt: Date.now(),
      };
      coopRooms.set(code, room);
      return sendJson(res, 200, { code, run: room.run, settingsCode: room.settingsCode, combatAlert: null });
    }

    if (pathname.startsWith('/api/coop/') && req.method === 'GET' && !pathname.endsWith('/stream')) {
      const code = pathname.split('/')[3]?.toUpperCase();
      const room = coopRooms.get(code || '');
      if (!room) return sendJson(res, 404, { error: `Sala ${code} no encontrada.` });
      return sendJson(res, 200, {
        code: room.code,
        run: room.run,
        settingsCode: room.settingsCode,
        combatAlert: room.combatAlert,
        onlineCount: room.clients.size,
      });
    }

    if (pathname.startsWith('/api/coop/') && req.method === 'GET' && pathname.endsWith('/stream')) {
      const code = pathname.split('/')[3]?.toUpperCase();
      const room = coopRooms.get(code || '');
      if (!room) {
        return sendJson(res, 404, { error: `Sala ${code} no encontrada.` });
      }
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
        'Access-Control-Allow-Origin': '*',
      });
      room.clients.add(res);
      broadcastCoopRoom(room);
      req.on('close', () => {
        room.clients.delete(res);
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

      if (action === 'state') {
        const body = await readJsonBody<{ run: SoulLinkRun }>(req);
        if (body?.run) {
          room.run = body.run;
          room.updatedAt = Date.now();
          broadcastCoopRoom(room);
        }
        return sendJson(res, 200, { ok: true, code, updatedAt: room.updatedAt });
      }

      if (action === 'combat-alert') {
        const body = await readJsonBody<{
          triggeredBy: string;
          routeOrBoss: string;
          kind: 'route_trainer' | 'gym_boss' | 'duel';
          clear?: boolean;
        }>(req);
        if (body.clear) {
          room.combatAlert = null;
        } else {
          room.combatAlert = {
            id: crypto.randomBytes(4).toString('hex'),
            triggeredBy: body.triggeredBy || 'Compañero',
            routeOrBoss: body.routeOrBoss || 'Entrenador en ruta',
            kind: body.kind || 'route_trainer',
            createdAt: Date.now(),
            readyPlayers: [body.triggeredBy || 'Compañero'],
            active: true,
          };
        }
        room.updatedAt = Date.now();
        broadcastCoopRoom(room);
        return sendJson(res, 200, { ok: true, combatAlert: room.combatAlert });
      }

      if (action === 'ready') {
        const body = await readJsonBody<{ playerName: string }>(req);
        if (room.combatAlert && body?.playerName) {
          if (!room.combatAlert.readyPlayers.includes(body.playerName)) {
            room.combatAlert.readyPlayers.push(body.playerName);
          }
          room.updatedAt = Date.now();
          broadcastCoopRoom(room);
        }
        return sendJson(res, 200, { ok: true, combatAlert: room.combatAlert });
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

// Cleanup old temp jobs every 30 min
setInterval(() => {
  const cutoff = Date.now() - 2 * 60 * 60 * 1000;
  for (const [id, job] of jobs.entries()) {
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
  console.log('   POKERANDOMIZER STUDIO v2 — SERVIDOR UNIVERSAL (GEN 1 A GEN 7)');
  console.log('====================================================================');
  console.log(`   PC (Local) : http://localhost:${PORT}`);
  for (const u of getLanUrls()) {
    console.log(`   Celular WiFi: ${u}`);
  }
  console.log(`   Motor UPR  : ${fs.existsSync(UPR_JAR) ? 'UPR-FVX v1.6.4 LISTO' : 'NO ENCONTRADO'}`);
  console.log(`   Parcheador : ${fs.existsSync(XDELTA_BIN) ? 'xdelta3 + BPS + IPS LISTO' : 'BPS + IPS'}`);
  console.log('====================================================================');
  console.log('   Mantén esta ventana abierta mientras uses el Randomizer.');
  console.log('');
});
