// Fast cross-generation Pokémon ROM Header Detector (Gen 1 GB/GBC, Gen 3 GBA, Gen 4-5 NDS, Gen 6-7 3DS)

export interface DetectedRom {
  fileName: string;
  sizeBytes: number;
  platform: 'GB' | 'GBC' | 'GBA' | 'NDS' | '3DS' | 'SWITCH' | 'UNKNOWN';
  generation: number; // 1..8, 0 if unknown
  gameName: string;
  romCode: string;
  levelCapPresetId: string | null;
  switchInfo?: {
    gameVersion: 'Sword' | 'Shield';
    titleId: string;
    buildId: string;
    isV132: boolean;
    sourceRomfs: string;
    sourceExefs: string;
    hasExefs: boolean;
  };
  capabilities: {
    hasAbilities: boolean;
    hasMegas: boolean;
    hasMoveTutors: boolean;
    hasShops: boolean;
    hasTotems: boolean;
    hasReusableTmTweak: boolean; // Gen 1-4 TMs are single-use originally
    hasForgettableHms: boolean;
    hasOfflineBrowserEngine: boolean;
    is3ds: boolean;
    isSwitch?: boolean;
  };
}

function readAscii(buf: Uint8Array, off: number, len: number): string {
  if (off + len > buf.length) return '';
  let s = '';
  for (let i = 0; i < len; i++) {
    const c = buf[off + i];
    if (c === 0) break;
    if (c >= 32 && c <= 126) s += String.fromCharCode(c);
  }
  return s.trim();
}

const NDS_CODES: Record<string, { name: string; gen: number; cap: string; tutors: boolean }> = {
  ADA: { name: 'Pokémon Diamante', gen: 4, cap: 'platinum', tutors: false },
  APA: { name: 'Pokémon Perla', gen: 4, cap: 'platinum', tutors: false },
  CPU: { name: 'Pokémon Platino', gen: 4, cap: 'platinum', tutors: true },
  IPK: { name: 'Pokémon HeartGold', gen: 4, cap: 'hgss', tutors: true },
  IPG: { name: 'Pokémon SoulSilver', gen: 4, cap: 'hgss', tutors: true },
  IRB: { name: 'Pokémon Negro', gen: 5, cap: 'bw2', tutors: false },
  IRA: { name: 'Pokémon Blanco', gen: 5, cap: 'bw2', tutors: false },
  IRE: { name: 'Pokémon Negro 2', gen: 5, cap: 'bw2', tutors: true },
  IRD: { name: 'Pokémon Blanco 2', gen: 5, cap: 'bw2', tutors: true },
};

const GBA_CODES: Record<string, { name: string; cap: string; tutors: boolean }> = {
  AXV: { name: 'Pokémon Rubí (GBA)', cap: 'emerald', tutors: false },
  AXP: { name: 'Pokémon Zafiro (GBA)', cap: 'emerald', tutors: false },
  BPE: { name: 'Pokémon Esmeralda (GBA)', cap: 'emerald', tutors: true },
  BPR: { name: 'Pokémon Rojo Fuego (GBA)', cap: 'emerald', tutors: true },
  BPG: { name: 'Pokémon Verde Hoja (GBA)', cap: 'emerald', tutors: true },
};

export function detectRomFromHeader(
  headerBytes: Uint8Array,
  fileName: string,
  totalSizeBytes: number
): DetectedRom {
  const lower = fileName.toLowerCase();

  // 3DS (.3ds, .cia, .cxi)
  if (lower.endsWith('.3ds') || lower.endsWith('.cia') || lower.endsWith('.cxi')) {
    let gameName = 'Juego Pokémon 3DS';
    let gen = 6;
    let cap: string | null = 'oras';
    const textHint = lower;
    if (textHint.includes('ultra') && (textHint.includes('sun') || textHint.includes('sol'))) {
      gameName = 'Pokémon Ultrasol (3DS)'; gen = 7; cap = 'usum';
    } else if (textHint.includes('ultra') && (textHint.includes('moon') || textHint.includes('luna'))) {
      gameName = 'Pokémon Ultraluna (3DS)'; gen = 7; cap = 'usum';
    } else if (textHint.includes('sun') || textHint.includes('sol')) {
      gameName = 'Pokémon Sol (3DS)'; gen = 7; cap = 'usum';
    } else if (textHint.includes('moon') || textHint.includes('luna')) {
      gameName = 'Pokémon Luna (3DS)'; gen = 7; cap = 'usum';
    } else if (textHint.includes('omega') || textHint.includes('rubi') || textHint.includes('ruby')) {
      gameName = 'Pokémon Rubí Omega (3DS)'; gen = 6; cap = 'oras';
    } else if (textHint.includes('alpha') || textHint.includes('zafiro') || textHint.includes('sapphire')) {
      gameName = 'Pokémon Zafiro Alfa (3DS)'; gen = 6; cap = 'oras';
    } else if (textHint.includes('pokemon x') || textHint.includes(' x ') || textHint.includes('_x')) {
      gameName = 'Pokémon X (3DS)'; gen = 6; cap = null;
    } else if (textHint.includes('pokemon y') || textHint.includes(' y ') || textHint.includes('_y')) {
      gameName = 'Pokémon Y (3DS)'; gen = 6; cap = null;
    }

    return {
      fileName,
      sizeBytes: totalSizeBytes,
      platform: '3DS',
      generation: gen,
      gameName,
      romCode: '3DS',
      levelCapPresetId: cap,
      capabilities: {
        hasAbilities: true,
        hasMegas: true,
        hasMoveTutors: true,
        hasShops: true,
        hasTotems: gen === 7,
        hasReusableTmTweak: false, // Gen 5+ already infinite TMs!
        hasForgettableHms: gen === 6,
        hasOfflineBrowserEngine: false,
        is3ds: true,
      },
    };
  }

  // Nintendo DS (.nds)
  if (lower.endsWith('.nds') && headerBytes.length >= 0x20) {
    const code4 = readAscii(headerBytes, 0x0c, 4);
    const prefix3 = code4.slice(0, 3);
    const match = NDS_CODES[prefix3];
    const gen = match?.gen ?? 4;
    const isRenegade = lower.includes('renegade');
    const isSacred = lower.includes('sacred') || lower.includes('storm');
    const gameName = isRenegade
      ? 'Pokémon Following Renegade Platinum (NDS)'
      : isSacred
      ? 'Pokémon Sacred Gold / Storm Silver (NDS)'
      : match
      ? `${match.name} (${code4})`
      : `ROM Nintendo DS (${code4 || 'NDS'})`;

    return {
      fileName,
      sizeBytes: totalSizeBytes,
      platform: 'NDS',
      generation: gen,
      gameName,
      romCode: code4 || 'NDS',
      levelCapPresetId: isRenegade ? 'renegade_platinum' : match?.cap ?? 'platinum',
      capabilities: {
        hasAbilities: true,
        hasMegas: false,
        hasMoveTutors: match?.tutors ?? true,
        hasShops: true,
        hasTotems: false,
        hasReusableTmTweak: gen <= 4,
        hasForgettableHms: true,
        hasOfflineBrowserEngine: prefix3 === 'CPU', // Platinum offline engine
        is3ds: false,
      },
    };
  }

  // Game Boy Advance (.gba)
  if (lower.endsWith('.gba') && headerBytes.length >= 0xb4) {
    const code4 = readAscii(headerBytes, 0xac, 4);
    const match = GBA_CODES[code4.slice(0, 3)];
    return {
      fileName,
      sizeBytes: totalSizeBytes,
      platform: 'GBA',
      generation: 3,
      gameName: match ? `${match.name} (${code4})` : `ROM Game Boy Advance (${code4 || 'GBA'})`,
      romCode: code4 || 'GBA',
      levelCapPresetId: match?.cap ?? 'emerald',
      capabilities: {
        hasAbilities: true,
        hasMegas: false,
        hasMoveTutors: match?.tutors ?? true,
        hasShops: true,
        hasTotems: false,
        hasReusableTmTweak: true,
        hasForgettableHms: true,
        hasOfflineBrowserEngine: false,
        is3ds: false,
      },
    };
  }

  // Game Boy / Color (.gb / .gbc)
  if ((lower.endsWith('.gb') || lower.endsWith('.gbc')) && headerBytes.length >= 0x150) {
    const title = readAscii(headerBytes, 0x134, 15);
    const isGbc = lower.endsWith('.gbc') || title.includes('GOLD') || title.includes('SILVER') || title.includes('CRYSTAL');
    const gen = isGbc ? 2 : 1;
    return {
      fileName,
      sizeBytes: totalSizeBytes,
      platform: isGbc ? 'GBC' : 'GB',
      generation: gen,
      gameName: title ? `${title} (Gen ${gen})` : `ROM Game Boy (Gen ${gen})`,
      romCode: isGbc ? 'GBC' : 'GB',
      levelCapPresetId: null,
      capabilities: {
        hasAbilities: false,
        hasMegas: false,
        hasMoveTutors: gen === 2,
        hasShops: true,
        hasTotems: false,
        hasReusableTmTweak: true,
        hasForgettableHms: true,
        hasOfflineBrowserEngine: false,
        is3ds: false,
      },
    };
  }

  return {
    fileName,
    sizeBytes: totalSizeBytes,
    platform: 'UNKNOWN',
    generation: 0,
    gameName: fileName,
    romCode: '???',
    levelCapPresetId: null,
    capabilities: {
      hasAbilities: true,
      hasMegas: false,
      hasMoveTutors: true,
      hasShops: true,
      hasTotems: false,
      hasReusableTmTweak: true,
      hasForgettableHms: true,
      hasOfflineBrowserEngine: false,
      is3ds: false,
    },
  };
}
