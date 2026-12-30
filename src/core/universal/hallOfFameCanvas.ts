// Hall of Fame HD PNG Card Generator (HTML5 Canvas — 100% client-side, zero dependencies)
// Renders distinct celebratory poster layouts for:
//   - Solo Locke (1 Trainer + 6 Champion Pokémon)
//   - Dualocke / SoulLink (2 Trainers VS/Co-op + Linked Pairs + Duel Scoreboard + Series MVP)
//   - TriSoulLink / SquadLink (3-4 Trainers + Scoreboard + Linked Teams)

import { LOCKE_GAME_PRESETS } from './lockeRoutes';
import { RUN_MODE_META, SoulLinkRun, getSlotStatus } from './soullink';
import { TYPE_COLORS, TYPE_ES } from './typeAnalyzer';
import { getSpeciesTypeInfo } from './typeData';

function loadImageWithTimeout(url: string, timeoutMs = 2600): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = setTimeout(() => resolve(null), timeoutMs);
    img.onload = () => {
      clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    img.src = url;
  });
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawPokeballFallback(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, Math.PI, 0);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI);
  ctx.fillStyle = '#e2e8f0';
  ctx.fill();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx - r, cy);
  ctx.lineTo(cx + r, cy);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.28, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export async function renderHallOfFamePng(run: SoulLinkRun, customTitle?: string): Promise<string> {
  const playerCount = run.players.length;
  const W = 1600;
  const H = playerCount === 1 ? 940 : playerCount === 2 ? 1080 : 1180;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No se pudo inicializar Canvas 2D');

  // Background gradient
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#090d16');
  bg.addColorStop(0.5, '#13112b');
  bg.addColorStop(1, '#07141f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle ambient glow circles
  const glow1 = ctx.createRadialGradient(280, 140, 20, 280, 140, 520);
  glow1.addColorStop(0, 'rgba(139,92,246,0.22)');
  glow1.addColorStop(1, 'rgba(139,92,246,0)');
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, W, H);

  const glow2 = ctx.createRadialGradient(W - 260, H - 140, 20, W - 260, H - 140, 520);
  glow2.addColorStop(0, 'rgba(16,185,129,0.18)');
  glow2.addColorStop(1, 'rgba(16,185,129,0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, W, H);

  // Outer gold/violet frame
  roundRect(ctx, 28, 28, W - 56, H - 56, 28);
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.35)';
  ctx.lineWidth = 3;
  ctx.stroke();

  const gamePreset = LOCKE_GAME_PRESETS.find((g) => g.id === run.gameId);
  const gameName = gamePreset ? gamePreset.name : run.gameId;
  const modeTag = `SALÓN DE LA FAMA · ${RUN_MODE_META[run.mode]?.label.toUpperCase() || 'LOCKE'} (${playerCount}P)`;

  // Top Header Banner
  ctx.fillStyle = '#fcd34d';
  ctx.font = '800 20px system-ui, -apple-system, sans-serif';
  ctx.fillText(`🏆  ${modeTag}`, 68, 86);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 44px system-ui, -apple-system, sans-serif';
  ctx.fillText(customTitle?.trim() || run.name, 68, 140);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 20px system-ui, -apple-system, sans-serif';
  const deadCount = run.encounters.filter((e) => e.status === 'dead').length;
  const boxCount = run.encounters.filter((e) => e.status === 'box').length;
  ctx.fillText(
    `${gameName}   ·   Semilla: ${run.seed || 'N/A'}   ·   Medallas: ${run.badgesEarned}   ·   Caídos 💀: ${deadCount}   ·   PC: ${boxCount}`,
    68,
    178
  );

  // Compute duel scoreboard & overall series MVP
  const winsByPlayer = new Map<string, number>();
  const mvpMap = new Map<string, number>();
  for (const p of run.players) winsByPlayer.set(p.id, 0);
  for (const d of run.duels) {
    winsByPlayer.set(d.winnerPlayerId, (winsByPlayer.get(d.winnerPlayerId) || 0) + 1);
    if (d.mvpSpecies) mvpMap.set(d.mvpSpecies, (mvpMap.get(d.mvpSpecies) || 0) + Math.max(1, d.mvpKos));
  }
  let topMvp = '';
  let topMvpScore = 0;
  for (const [sp, sc] of mvpMap.entries()) {
    if (sc > topMvpScore) {
      topMvpScore = sc;
      topMvp = sp;
    }
  }

  // Right-side Duel Scoreboard Pill (for 2+ players)
  if (playerCount >= 2) {
    roundRect(ctx, W - 510, 62, 442, 114, 18);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(217, 70, 239, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#e879f9';
    ctx.font = '800 15px system-ui, sans-serif';
    ctx.fillText(`⚔️ MARCADOR DE COMBATES (${run.duels.length} DUALS)`, W - 486, 94);

    const scoreText = run.players
      .map((p) => `${p.name}: ${winsByPlayer.get(p.id) || 0}`)
      .join('   ·   ');
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 22px system-ui, sans-serif';
    ctx.fillText(scoreText, W - 486, 128);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillText(
      topMvp ? `⭐ MVP Serie: ${topMvp} (${topMvpScore} KOs)` : 'Registra combates Dual para calcular MVP',
      W - 486,
      158
    );
  }

  const teamEncs = run.encounters.filter((e) => e.status === 'team').slice(0, 6);

  // Preload official sprites for every active team slot in parallel
  const spriteCache = new Map<string, HTMLImageElement | null>();
  const uniqueNames = new Set<string>();
  for (const enc of teamEncs) {
    for (const sl of enc.slots) {
      if (sl.species.trim()) uniqueNames.add(sl.species.trim());
    }
  }
  await Promise.all(
    Array.from(uniqueNames).map(async (sp) => {
      const info = getSpeciesTypeInfo(sp);
      if (info && info.num > 0) {
        const url = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${info.num}.png`;
        spriteCache.set(sp, await loadImageWithTimeout(url));
      } else {
        spriteCache.set(sp, null);
      }
    })
  );

  // Helper to draw a single Pokémon tile
  const drawMonCard = (
    x: number,
    y: number,
    w: number,
    h: number,
    species: string,
    nickname: string,
    level: number,
    route: string,
    accent: string,
    compact = false
  ) => {
    roundRect(ctx, x, y, w, h, 18);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Accent strip
    roundRect(ctx, x, y, 7, h, 4);
    ctx.fillStyle = accent;
    ctx.fill();

    const info = getSpeciesTypeInfo(species);
    const img = spriteCache.get(species.trim()) || null;
    const imgSize = compact ? Math.min(82, h - 22) : Math.min(130, h - 34);
    const imgX = x + 22;
    const imgY = y + (h - imgSize) / 2;

    if (img) {
      ctx.drawImage(img, imgX, imgY, imgSize, imgSize);
    } else {
      drawPokeballFallback(ctx, imgX + imgSize / 2, imgY + imgSize / 2, imgSize * 0.36, accent);
    }

    const tx = imgX + imgSize + 18;
    ctx.fillStyle = '#ffffff';
    ctx.font = compact ? '800 22px system-ui, sans-serif' : '800 28px system-ui, sans-serif';
    ctx.fillText(nickname || species || 'Vacío', tx, y + (compact ? 36 : 52));

    ctx.fillStyle = '#cbd5e1';
    ctx.font = compact ? '600 15px system-ui, sans-serif' : '600 18px system-ui, sans-serif';
    const sub = nickname && species ? `${species}  ·  Nv. ${level}` : `Nv. ${level}  ·  ${route}`;
    ctx.fillText(sub, tx, y + (compact ? 60 : 84));

    if (!compact && nickname) {
      ctx.fillStyle = '#94a3b8';
      ctx.font = '500 15px system-ui, sans-serif';
      ctx.fillText(route, tx, y + 110);
    }

    // Type pills
    const types = info?.types || [];
    let px = tx;
    const py = y + h - (compact ? 30 : 44);
    for (const t of types) {
      const label = TYPE_ES[t];
      ctx.font = '700 13px system-ui, sans-serif';
      const tw = ctx.measureText(label).width + 20;
      roundRect(ctx, px, py, tw, 24, 8);
      ctx.fillStyle = TYPE_COLORS[t];
      ctx.fill();
      ctx.fillStyle = '#020617';
      ctx.fillText(label, px + 10, py + 16);
      px += tw + 8;
    }
  };

  // LAYOUT A: SOLO (2 cols x 3 rows big cards)
  if (playerCount === 1) {
    const p1 = run.players[0];
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.fillText(`Entrenador Campeón: ${p1.name}`, 68, 224);

    const startY = 250;
    const cardW = 716;
    const cardH = 190;
    const gap = 24;

    for (let i = 0; i < 6; i++) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const enc = teamEncs[i];
      const slot = enc?.slots[0];
      drawMonCard(
        68 + col * (cardW + gap),
        startY + row * (cardH + gap),
        cardW,
        cardH,
        slot?.species || '—',
        slot?.nickname || '',
        slot?.level || 0,
        enc?.route || `Espacio #${i + 1}`,
        p1.color,
        false
      );
    }
  } else if (playerCount === 2) {
    // LAYOUT B: DUALOCKE / SOULLINK (2 columns connected by glowing chain links!)
    const [p1, p2] = run.players;
    ctx.fillStyle = p1.color;
    ctx.font = '800 24px system-ui, sans-serif';
    ctx.fillText(`● ${p1.name}`, 68, 232);
    ctx.fillStyle = p2.color;
    ctx.fillText(`● ${p2.name}`, 868, 232);

    const startY = 254;
    const cardW = 664;
    const cardH = 112;
    const gapY = 16;

    for (let i = 0; i < 6; i++) {
      const y = startY + i * (cardH + gapY);
      const enc = teamEncs[i];
      const s1 = enc?.slots.find((s) => s.playerId === p1.id);
      const s2 = enc?.slots.find((s) => s.playerId === p2.id);

      drawMonCard(
        68,
        y,
        cardW,
        cardH,
        s1?.species || '—',
        s1?.nickname || '',
        s1?.level || 0,
        enc?.route || `Vínculo #${i + 1}`,
        p1.color,
        true
      );
      drawMonCard(
        868,
        y,
        cardW,
        cardH,
        s2?.species || '—',
        s2?.nickname || '',
        s2?.level || 0,
        enc?.route || `Vínculo #${i + 1}`,
        p2.color,
        true
      );

      // SoulLink glowing chain line between the two linked cards
      const midY = y + cardH / 2;
      ctx.strokeStyle = 'rgba(232, 121, 249, 0.7)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(68 + cardW + 6, midY);
      ctx.lineTo(868 - 6, midY);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(800, midY, 18, 0, Math.PI * 2);
      ctx.fillStyle = '#1e1b4b';
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f0abfc';
      ctx.font = '800 14px system-ui, sans-serif';
      ctx.fillText('🔗', 791, midY + 5);
    }
  } else {
    // LAYOUT C: TRISOULLINK / SQUADLINK (3 or 4 columns!)
    const cols = playerCount;
    const totalW = W - 136;
    const gapX = 18;
    const colW = (totalW - gapX * (cols - 1)) / cols;
    const startY = 258;
    const cardH = 126;
    const gapY = 14;

    run.players.forEach((p, cIdx) => {
      const x = 68 + cIdx * (colW + gapX);
      ctx.fillStyle = p.color;
      ctx.font = '800 22px system-ui, sans-serif';
      ctx.fillText(`● ${p.name}`, x + 4, 236);

      for (let r = 0; r < 6; r++) {
        const enc = teamEncs[r];
        const slot = enc?.slots.find((s) => s.playerId === p.id);
        drawMonCard(
          x,
          startY + r * (cardH + gapY),
          colW,
          cardH,
          slot?.species || '—',
          slot?.nickname || '',
          slot?.level || 0,
          enc?.route || `Vínculo #${r + 1}`,
          p.color,
          true
        );
      }
    });
  }

  // Footer branding
  ctx.fillStyle = '#64748b';
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillText('Generado con PokeRandomizer Studio v2.3 · Universal Gen 1–7', 68, H - 46);
  ctx.fillText(new Date().toLocaleDateString('es-CL'), W - 170, H - 46);

  return canvas.toDataURL('image/png');
}

/**
 * Generates an "In Memoriam — Fallen Cemetery" HD PNG poster celebrating all fallen Pokémon & links.
 */
export async function renderFallenMemorialPng(run: SoulLinkRun): Promise<string> {
  const fallenList: { route: string; species: string; nickname: string; level: number; playerName: string; color: string; note: string }[] = [];
  for (const enc of run.encounters) {
    for (const pl of run.players) {
      const st = getSlotStatus(run, enc, pl.id);
      if (st !== 'dead') continue;
      const sl = enc.slots.find((s) => s.playerId === pl.id);
      if (!sl || (!sl.species.trim() && !sl.nickname.trim())) continue;
      fallenList.push({
        route: enc.route,
        species: sl.species || 'Pokémon',
        nickname: sl.nickname,
        level: sl.level,
        playerName: pl.name,
        color: pl.color,
        note: enc.deathNote || '',
      });
    }
  }

  const W = 1600;
  const rows = Math.max(2, Math.ceil(Math.min(18, fallenList.length) / 3));
  const H = Math.max(760, 260 + rows * 150 + 90);

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No se pudo inicializar Canvas 2D');

  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#09090b');
  bg.addColorStop(0.5, '#18111c');
  bg.addColorStop(1, '#0c0a09');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  roundRect(ctx, 28, 28, W - 56, H - 56, 26);
  ctx.strokeStyle = 'rgba(244, 63, 94, 0.35)';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#fda4af';
  ctx.font = '800 20px system-ui, sans-serif';
  ctx.fillText(`🕊️  IN MEMORIAM · CEMENTERIO DE CAÍDOS (${fallenList.length})`, 68, 86);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 42px system-ui, sans-serif';
  ctx.fillText(run.name, 68, 138);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillText(`En honor a los compañeros que lo dieron todo en la aventura · Semilla: ${run.seed || 'N/A'}`, 68, 174);

  if (fallenList.length === 0) {
    ctx.fillStyle = '#6ee7b7';
    ctx.font = '800 32px system-ui, sans-serif';
    ctx.fillText('✨ ¡Cero bajas registradas hasta ahora! ¡Mucha suerte en la Liga!', 68, 340);
  } else {
    const shown = fallenList.slice(0, 18);
    const cardW = 470;
    const cardH = 126;
    const gapX = 24;
    const gapY = 20;

    shown.forEach((f, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const x = 68 + col * (cardW + gapX);
      const y = 220 + row * (cardH + gapY);

      roundRect(ctx, x, y, cardW, cardH, 16);
      ctx.fillStyle = 'rgba(24, 24, 27, 0.9)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.3)';
      ctx.lineWidth = 2;
      ctx.stroke();

      roundRect(ctx, x, y, 6, cardH, 4);
      ctx.fillStyle = f.color;
      ctx.fill();

      ctx.fillStyle = '#f8fafc';
      ctx.font = '800 22px system-ui, sans-serif';
      ctx.fillText(`💀 ${f.nickname || f.species}`, x + 22, y + 38);

      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 15px system-ui, sans-serif';
      ctx.fillText(`${f.species} · Nv. ${f.level} · ${f.playerName}`, x + 22, y + 66);

      ctx.fillStyle = '#94a3b8';
      ctx.font = '500 14px system-ui, sans-serif';
      ctx.fillText(`Ruta: ${f.route}`, x + 22, y + 92);

      if (f.note) {
        ctx.fillStyle = '#fda4af';
        ctx.font = 'italic 12px system-ui, sans-serif';
        ctx.fillText(f.note.slice(0, 56), x + 22, y + 114);
      }
    });
  }

  ctx.fillStyle = '#64748b';
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillText('PokeRandomizer Studio v2.3 · In Memoriam', 68, H - 46);
  return canvas.toDataURL('image/png');
}
