// Pokémon Save File (.sav / .dsv / main) Binary Parser for Gen 3–8 -> Pokémon Showdown
// Supports:
//   - Gen 3 (GBA 128 KB): Ruby, Sapphire, Emerald, FireRed, LeafGreen
//   - Gen 4 (NDS 512 KB .sav / .dsv): Diamond, Pearl, Platinum, Renegade Platinum, HeartGold, SoulSilver, Sacred Gold
//   - Gen 5 (NDS 512 KB .sav / .dsv): Black, White, Black 2, White 2, Boundless Black 2
//   - Gen 6 (3DS main): X, Y, Omega Ruby, Alpha Sapphire
//   - Gen 7 (3DS main): Sun, Moon, Ultra Sun, Ultra Moon
//   - Gen 8 (Switch main · SwishCrypto SCBlock): Pokémon Sword & Shield (base / IoA / CT)

import {
  gen3SpeciesToNational,
  getAbilityName,
  getItemName,
  getMoveName,
  getSpeciesName,
} from './dexData';
import { NATURES, ShowdownMon } from './showdown';

export interface ParsedSaveMon extends ShowdownMon {
  curHp?: number;
  maxHp?: number;
  fainted?: boolean;
}

export interface ParsedSaveResult {
  generation: number;
  gameLabel: string;
  party: ParsedSaveMon[];
  warnings: string[];
}

// Official 24 lexicographic block orders (Gen 3-7): physical slot -> logical block (0=A, 1=B, 2=C, 3=D)
// Matches PKHeX & Bulbapedia: 0=ABCD, 1=ABDC, 2=ACBD, 3=ACDB, 4=ADBC, 5=ADCB, ..., 23=DCBA
const BLOCK_POSITIONS: readonly [number, number, number, number][] = [
  [0, 1, 2, 3], [0, 1, 3, 2], [0, 2, 1, 3], [0, 2, 3, 1], [0, 3, 1, 2], [0, 3, 2, 1],
  [1, 0, 2, 3], [1, 0, 3, 2], [1, 2, 0, 3], [1, 2, 3, 0], [1, 3, 0, 2], [1, 3, 2, 0],
  [2, 0, 1, 3], [2, 0, 3, 1], [2, 1, 0, 3], [2, 1, 3, 0], [2, 3, 0, 1], [2, 3, 1, 0],
  [3, 0, 1, 2], [3, 0, 2, 1], [3, 1, 0, 2], [3, 1, 2, 0], [3, 2, 0, 1], [3, 2, 1, 0],
];

const G3_SUB_ORDER = BLOCK_POSITIONS;

function u16(buf: Uint8Array, off: number): number {
  return (buf[off] | (buf[off + 1] << 8)) >>> 0;
}

function u32(buf: Uint8Array, off: number): number {
  return (buf[off] | (buf[off + 1] << 8) | (buf[off + 2] << 16) | (buf[off + 3] << 24)) >>> 0;
}

function w16(buf: Uint8Array, off: number, val: number): void {
  buf[off] = val & 0xff;
  buf[off + 1] = (val >>> 8) & 0xff;
}

function lcrngNext(seed: number): number {
  return (Math.imul(seed >>> 0, 0x41c64e6d) + 0x6073) >>> 0;
}

function cryptWords(buf: Uint8Array, start: number, end: number, initSeed: number): void {
  let seed = initSeed >>> 0;
  for (let off = start; off + 1 < end; off += 2) {
    seed = lcrngNext(seed);
    const word = u16(buf, off) ^ ((seed >>> 16) & 0xffff);
    w16(buf, off, word);
  }
}

function unshuffleBlocks(buf: Uint8Array, dataStart: number, blockSize: number, sv: number): void {
  const order = BLOCK_POSITIONS[sv % 24];
  const copy = buf.slice(dataStart, dataStart + blockSize * 4);
  for (let phys = 0; phys < 4; phys++) {
    const logical = order[phys];
    buf.set(
      copy.subarray(phys * blockSize, (phys + 1) * blockSize),
      dataStart + logical * blockSize
    );
  }
}

function shuffleBlocks(buf: Uint8Array, dataStart: number, blockSize: number, sv: number): void {
  const order = BLOCK_POSITIONS[sv % 24];
  const copy = buf.slice(dataStart, dataStart + blockSize * 4);
  for (let phys = 0; phys < 4; phys++) {
    const logical = order[phys];
    buf.set(
      copy.subarray(logical * blockSize, (logical + 1) * blockSize),
      dataStart + phys * blockSize
    );
  }
}

function decodeUtf16Nickname(buf: Uint8Array, off: number, maxChars: number): string {
  let out = '';
  for (let i = 0; i < maxChars; i++) {
    const code = u16(buf, off + i * 2);
    if (code === 0x0000 || code === 0xffff) break;
    if (code >= 0x20 && code <= 0x024f) out += String.fromCharCode(code);
  }
  return out.trim();
}

function isShiny(pid: number, tid: number, sid: number, threshold = 8): boolean {
  const pLow = pid & 0xffff;
  const pHigh = (pid >>> 16) & 0xffff;
  return (tid ^ sid ^ pLow ^ pHigh) < threshold;
}

function unpackIvs(ivWord: number): { hp: number; atk: number; def: number; spe: number; spa: number; spd: number; isEgg: boolean; isNicknamed: boolean } {
  return {
    hp: ivWord & 31,
    atk: (ivWord >>> 5) & 31,
    def: (ivWord >>> 10) & 31,
    spe: (ivWord >>> 15) & 31,
    spa: (ivWord >>> 20) & 31,
    spd: (ivWord >>> 25) & 31,
    isEgg: ((ivWord >>> 30) & 1) === 1,
    isNicknamed: ((ivWord >>> 31) & 1) === 1,
  };
}

function makeMon(params: {
  speciesId: number;
  nickname: string;
  itemId: number;
  abilityId: number;
  level: number;
  natureIdx: number;
  shiny: boolean;
  evs: { hp: number; atk: number; def: number; spa: number; spd: number; spe: number };
  ivs: { hp: number; atk: number; def: number; spa: number; spd: number; spe: number };
  moveIds: number[];
  gen: number;
  curHp?: number;
  maxHp?: number;
}): ParsedSaveMon | null {
  const species = getSpeciesName(params.speciesId);
  if (!species) return null;
  const cleanNick =
    params.nickname && params.nickname.toLowerCase() !== species.toLowerCase()
      ? params.nickname
      : '';
  const moves: [string, string, string, string] = [
    getMoveName(params.moveIds[0] || 0),
    getMoveName(params.moveIds[1] || 0),
    getMoveName(params.moveIds[2] || 0),
    getMoveName(params.moveIds[3] || 0),
  ];
  const maxHp = params.maxHp && params.maxHp > 0 && params.maxHp <= 999 ? params.maxHp : undefined;
  const curHp =
    maxHp !== undefined && params.curHp !== undefined && params.curHp <= maxHp
      ? params.curHp
      : undefined;
  return {
    id: Math.random().toString(36).slice(2, 9),
    species,
    nickname: cleanNick,
    item: getItemName(params.itemId, params.gen),
    ability: getAbilityName(params.abilityId),
    level: Math.max(1, Math.min(100, params.level || 50)),
    nature: NATURES[params.natureIdx % 25] || 'Hardy',
    shiny: params.shiny,
    evs: params.evs,
    ivs: params.ivs,
    moves,
    curHp,
    maxHp,
    fainted: maxHp !== undefined && curHp === 0,
  };
}

// =========================================================================
// GEN 3 (GBA 128 KB: Ruby, Sapphire, Emerald, FireRed, LeafGreen)
// =========================================================================
function decodePk3(raw: Uint8Array): ParsedSaveMon | null {
  if (raw.length < 100) return null;
  const pid = u32(raw, 0x00);
  const otid = u32(raw, 0x04);
  if (pid === 0 && otid === 0) return null;

  const key = (pid ^ otid) >>> 0;
  const sub = new Uint8Array(48);
  let calcSum = 0;
  for (let i = 0; i < 48; i += 4) {
    const dec = (u32(raw, 0x20 + i) ^ key) >>> 0;
    sub[i] = dec & 0xff;
    sub[i + 1] = (dec >>> 8) & 0xff;
    sub[i + 2] = (dec >>> 16) & 0xff;
    sub[i + 3] = (dec >>> 24) & 0xff;
    calcSum = (calcSum + (dec & 0xffff) + ((dec >>> 16) & 0xffff)) & 0xffff;
  }
  const storedSum = u16(raw, 0x1c);
  if (calcSum !== storedSum) return null;

  // Unshuffle 4 x 12-byte substructures (G=0, A=1, E=2, M=3)
  const physToLogical = G3_SUB_ORDER[pid % 24];
  const blocks: Uint8Array[] = [new Uint8Array(12), new Uint8Array(12), new Uint8Array(12), new Uint8Array(12)];
  for (let phys = 0; phys < 4; phys++) {
    blocks[physToLogical[phys]] = sub.subarray(phys * 12, (phys + 1) * 12);
  }

  const growth = blocks[0];
  const attacks = blocks[1];
  const evBlock = blocks[2];
  const misc = blocks[3];

  const internalSpecies = u16(growth, 0x00);
  const natSpecies = gen3SpeciesToNational(internalSpecies);
  if (natSpecies <= 0 || natSpecies > 386) return null;

  const itemId = u16(growth, 0x02);
  const moveIds = [u16(attacks, 0x00), u16(attacks, 0x02), u16(attacks, 0x04), u16(attacks, 0x06)];
  const evs = {
    hp: evBlock[0],
    atk: evBlock[1],
    def: evBlock[2],
    spe: evBlock[3],
    spa: evBlock[4],
    spd: evBlock[5],
  };
  const ivWord = u32(misc, 0x04);
  const ivs = unpackIvs(ivWord);
  if (ivs.isEgg) return null;

  const level = raw[0x54] || 50;
  const curHp = u16(raw, 0x56);
  const maxHp = u16(raw, 0x58);
  const tid = otid & 0xffff;
  const sid = (otid >>> 16) & 0xffff;

  return makeMon({
    speciesId: natSpecies,
    nickname: '',
    itemId,
    abilityId: 0, // Gen 3 stores only ability slot bit (0/1); Showdown/Spoiler autofill can complete if randomized
    level,
    natureIdx: pid % 25,
    shiny: isShiny(pid, tid, sid, 8),
    evs,
    ivs: { hp: ivs.hp, atk: ivs.atk, def: ivs.def, spa: ivs.spa, spd: ivs.spd, spe: ivs.spe },
    moveIds,
    gen: 3,
    curHp,
    maxHp,
  });
}

function tryParseGen3(bytes: Uint8Array): ParsedSaveResult | null {
  if (bytes.length !== 0x20000 && bytes.length !== 0x20010) return null;

  const inspectSlot = (slotBase: number) => {
    const sections = new Map<number, number>();
    let saveIndex = -1;
    for (let i = 0; i < 14; i++) {
      const off = slotBase + i * 0x1000;
      const secId = u16(bytes, off + 0xff4);
      const sig = u32(bytes, off + 0xff8);
      const idx = u32(bytes, off + 0xffc);
      if (sig === 0x08012025 && secId < 14) {
        sections.set(secId, off);
        if (idx > saveIndex) saveIndex = idx;
      }
    }
    return { sections, saveIndex };
  };

  const slotA = inspectSlot(0x00000);
  const slotB = inspectSlot(0x0e000);
  const best = slotB.sections.size >= 2 && slotB.saveIndex > slotA.saveIndex ? slotB : slotA;
  if (!best.sections.has(0) || !best.sections.has(1)) return null;

  const sec0 = best.sections.get(0)!;
  const sec1 = best.sections.get(1)!;
  const gameCode = u32(bytes, sec0 + 0x0ac);
  const isFRLG = gameCode === 1;
  const gameLabel =
    gameCode === 0 ? 'Gen 3 — Ruby / Sapphire (.sav)' : isFRLG ? 'Gen 3 — FireRed / LeafGreen (.sav)' : 'Gen 3 — Emerald (.sav)';

  const countOff = sec1 + (isFRLG ? 0x0034 : 0x0234);
  const partyOff = sec1 + (isFRLG ? 0x0038 : 0x0238);
  const count = Math.min(6, bytes[countOff]);

  const party: ShowdownMon[] = [];
  for (let i = 0; i < count; i++) {
    const mon = decodePk3(bytes.subarray(partyOff + i * 100, partyOff + (i + 1) * 100));
    if (mon) party.push(mon);
  }

  return {
    generation: 3,
    gameLabel,
    party,
    warnings: [
      'En Gen 3 (.sav GBA) el archivo guarda el slot de habilidad (0 o 1) pero no el ID directo; si tu ROM tiene habilidades randomizadas, pulsa "Autocompletar del Log" en cada Pokémon.',
    ],
  };
}

// =========================================================================
// GEN 4 (NDS 512 KB: Diamond, Pearl, Platinum, HeartGold, SoulSilver)
// =========================================================================
function verifyPk45Checksum(dec: Uint8Array): boolean {
  let sum = 0;
  for (let i = 0x08; i < 0x88; i += 2) {
    sum = (sum + u16(dec, i)) & 0xffff;
  }
  return sum === u16(dec, 0x06);
}

function decodePk4(raw: Uint8Array): ParsedSaveMon | null {
  if (raw.length < 236) return null;
  const pid = u32(raw, 0x00);
  const checksum = u16(raw, 0x06);
  if (pid === 0 && checksum === 0) return null;

  const dec = raw.slice(0, 236);
  cryptWords(dec, 0x08, 0x88, checksum);
  if (!verifyPk45Checksum(dec)) return null;

  const sv = ((pid >>> 13) & 31) % 24;
  unshuffleBlocks(dec, 0x08, 32, sv);
  cryptWords(dec, 0x88, 0xec, pid);

  const speciesId = u16(dec, 0x08);
  if (speciesId <= 0 || speciesId > 1025) return null;

  const itemId = u16(dec, 0x0a);
  const tid = u16(dec, 0x0c);
  const sid = u16(dec, 0x0e);
  const abilityId = dec[0x15];
  const evs = {
    hp: dec[0x18],
    atk: dec[0x19],
    def: dec[0x1a],
    spe: dec[0x1b],
    spa: dec[0x1c],
    spd: dec[0x1d],
  };
  const moveIds = [u16(dec, 0x28), u16(dec, 0x2a), u16(dec, 0x2c), u16(dec, 0x2e)];
  const ivs = unpackIvs(u32(dec, 0x38));
  if (ivs.isEgg) return null;

  const level = dec[0x8c] || 50;
  const curHp = u16(dec, 0x8e);
  const maxHp = u16(dec, 0x90);

  return makeMon({
    speciesId,
    nickname: '',
    itemId,
    abilityId,
    level,
    natureIdx: pid % 25,
    shiny: isShiny(pid, tid, sid, 8),
    evs,
    ivs: { hp: ivs.hp, atk: ivs.atk, def: ivs.def, spa: ivs.spa, spd: ivs.spd, spe: ivs.spe },
    moveIds,
    gen: 4,
    curHp,
    maxHp,
  });
}

function tryParseGen4(bytes: Uint8Array): ParsedSaveResult | null {
  if (bytes.length < 0x80000) return null;

  const variants: { label: string; blockSize: number; countOff: number; partyOff: number }[] = [
    { label: 'Gen 4 — Platinum / Renegade Platinum (.sav)', blockSize: 0xcf2c, countOff: 0x9c, partyOff: 0xa0 },
    { label: 'Gen 4 — HeartGold / SoulSilver / Sacred Gold (.sav)', blockSize: 0xf628, countOff: 0x94, partyOff: 0x98 },
    { label: 'Gen 4 — Diamond / Pearl (.sav)', blockSize: 0xc100, countOff: 0x94, partyOff: 0x98 },
  ];

  let best: { label: string; party: ShowdownMon[]; saveCount: number } | null = null;

  for (const v of variants) {
    for (const slotBase of [0x00000, 0x40000]) {
      const footerOff = slotBase + v.blockSize - 0x14;
      if (footerOff + 0x14 > bytes.length) continue;
      // Footer: 0x00 generalSaveCount, 0x04 saveCount, 0x08 blockSize
      const storedSize = u32(bytes, footerOff + 0x08);
      if (storedSize !== v.blockSize) continue;

      const saveCount = u32(bytes, footerOff + 0x00);
      const count = bytes[slotBase + v.countOff];
      if (count < 1 || count > 6) continue;

      const party: ShowdownMon[] = [];
      for (let i = 0; i < count; i++) {
        const off = slotBase + v.partyOff + i * 236;
        const mon = decodePk4(bytes.subarray(off, off + 236));
        if (mon) party.push(mon);
      }

      if (party.length > 0 && (!best || saveCount > best.saveCount)) {
        best = { label: v.label, party, saveCount };
      }
    }
  }

  if (!best) return null;
  return {
    generation: 4,
    gameLabel: best.label,
    party: best.party,
    warnings: [],
  };
}

// =========================================================================
// GEN 5 (NDS 512 KB: Black, White, Black 2, White 2, Boundless Black 2)
// =========================================================================
function decodePk5(raw: Uint8Array): ParsedSaveMon | null {
  if (raw.length < 220) return null;
  const pid = u32(raw, 0x00);
  const checksum = u16(raw, 0x06);
  if (pid === 0 && checksum === 0) return null;

  const dec = raw.slice(0, 220);
  cryptWords(dec, 0x08, 0x88, checksum);
  if (!verifyPk45Checksum(dec)) return null;

  const sv = ((pid >>> 13) & 31) % 24;
  unshuffleBlocks(dec, 0x08, 32, sv);
  cryptWords(dec, 0x88, 0xdc, pid);

  const speciesId = u16(dec, 0x08);
  if (speciesId <= 0 || speciesId > 1025) return null;

  const itemId = u16(dec, 0x0a);
  const tid = u16(dec, 0x0c);
  const sid = u16(dec, 0x0e);
  const abilityId = dec[0x15];
  const evs = {
    hp: dec[0x18],
    atk: dec[0x19],
    def: dec[0x1a],
    spe: dec[0x1b],
    spa: dec[0x1c],
    spd: dec[0x1d],
  };
  const moveIds = [u16(dec, 0x28), u16(dec, 0x2a), u16(dec, 0x2c), u16(dec, 0x2e)];
  const ivs = unpackIvs(u32(dec, 0x38));
  if (ivs.isEgg) return null;

  const natureIdx = dec[0x41];
  const nickname = ivs.isNicknamed ? decodeUtf16Nickname(dec, 0x48, 11) : '';
  const level = dec[0x8c] || 50;
  const curHp = u16(dec, 0x8e);
  const maxHp = u16(dec, 0x90);

  return makeMon({
    speciesId,
    nickname,
    itemId,
    abilityId,
    level,
    natureIdx,
    shiny: isShiny(pid, tid, sid, 8),
    evs,
    ivs: { hp: ivs.hp, atk: ivs.atk, def: ivs.def, spa: ivs.spa, spd: ivs.spd, spe: ivs.spe },
    moveIds,
    gen: 5,
    curHp,
    maxHp,
  });
}

function tryParseGen5(bytes: Uint8Array): ParsedSaveResult | null {
  if (bytes.length < 0x80000) return null;

  const candidates: { label: string; slotOffset: number; partyBlockOff: number }[] = [
    { label: 'Gen 5 — Black 2 / White 2 / Boundless Black 2 (.sav)', slotOffset: 0x26000, partyBlockOff: 0x18e00 },
    { label: 'Gen 5 — Black / White (.sav)', slotOffset: 0x24000, partyBlockOff: 0x18e00 },
  ];

  for (const c of candidates) {
    // Check slot 0 and slot 1; pick the slot with valid party mons (prefer higher checksum/slot 0 when both valid)
    const found: { party: ShowdownMon[]; slot: number }[] = [];
    for (const sIdx of [0, 1]) {
      const base = sIdx * c.slotOffset + c.partyBlockOff;
      if (base + 0x534 > bytes.length) continue;
      const count = bytes[base + 4];
      if (count < 1 || count > 6) continue;
      const party: ShowdownMon[] = [];
      for (let i = 0; i < count; i++) {
        const off = base + 8 + i * 220;
        const mon = decodePk5(bytes.subarray(off, off + 220));
        if (mon) party.push(mon);
      }
      if (party.length > 0) found.push({ party, slot: sIdx });
    }
    if (found.length > 0) {
      return {
        generation: 5,
        gameLabel: c.label,
        party: found[0].party,
        warnings: [],
      };
    }
  }
  return null;
}

// =========================================================================
// GEN 6 & GEN 7 (3DS `main` saves: XY, ORAS, SM, USUM)
// =========================================================================
function decodePk67(raw: Uint8Array, gen: 6 | 7): ParsedSaveMon | null {
  if (raw.length < 260) return null;
  const ec = u32(raw, 0x00);
  const checksum = u16(raw, 0x06);
  if (ec === 0 && checksum === 0) return null;

  const dec = raw.slice(0, 260);
  cryptWords(dec, 0x08, 0xe8, ec);

  let sum = 0;
  for (let i = 0x08; i < 0xe8; i += 2) sum = (sum + u16(dec, i)) & 0xffff;
  if (sum !== checksum) return null;

  const sv = ((ec >>> 13) & 31) % 24;
  unshuffleBlocks(dec, 0x08, 56, sv);
  cryptWords(dec, 0xe8, 0x104, ec);

  const speciesId = u16(dec, 0x08);
  if (speciesId <= 0 || speciesId > 1025) return null;

  const itemId = u16(dec, 0x0a);
  const tid = u16(dec, 0x0c);
  const sid = u16(dec, 0x0e);
  const abilityId = dec[0x14];
  const pid = u32(dec, 0x18);
  const natureIdx = dec[0x1c];
  const evs = {
    hp: dec[0x1e],
    atk: dec[0x1f],
    def: dec[0x20],
    spe: dec[0x21],
    spa: dec[0x22],
    spd: dec[0x23],
  };
  const moveIds = [u16(dec, 0x5a), u16(dec, 0x5c), u16(dec, 0x5e), u16(dec, 0x60)];
  const ivs = unpackIvs(u32(dec, 0x74));
  if (ivs.isEgg) return null;

  const nickname = ivs.isNicknamed ? decodeUtf16Nickname(dec, 0x40, 12) : '';
  const level = dec[0xec] || 50;
  const curHp = u16(dec, 0xf0);
  const maxHp = u16(dec, 0xf2);

  return makeMon({
    speciesId,
    nickname,
    itemId,
    abilityId,
    level,
    natureIdx,
    shiny: isShiny(pid, tid, sid, 16),
    evs,
    ivs: { hp: ivs.hp, atk: ivs.atk, def: ivs.def, spa: ivs.spa, spd: ivs.spd, spe: ivs.spe },
    moveIds,
    gen,
    curHp,
    maxHp,
  });
}

function tryParseGen67(bytes: Uint8Array): ParsedSaveResult | null {
  const layouts: { size: number; gen: 6 | 7; label: string; partyOff: number; countOff: number }[] = [
    { size: 0x65600, gen: 6, label: 'Gen 6 — Pokémon X / Y (3DS main)', partyOff: 0x14200, countOff: 0x14818 },
    { size: 0x76000, gen: 6, label: 'Gen 6 — Omega Ruby / Alpha Sapphire (3DS main)', partyOff: 0x14200, countOff: 0x14818 },
    { size: 0x6be00, gen: 7, label: 'Gen 7 — Pokémon Sun / Moon (3DS main)', partyOff: 0x01400, countOff: 0x01a18 },
    { size: 0x6cc00, gen: 7, label: 'Gen 7 — Ultra Sun / Ultra Moon (3DS main)', partyOff: 0x01600, countOff: 0x01c18 },
  ];

  const layout = layouts.find((l) => l.size === bytes.length);
  if (!layout) return null;

  const count = Math.min(6, bytes[layout.countOff]);
  const party: ShowdownMon[] = [];
  for (let i = 0; i < count; i++) {
    const off = layout.partyOff + i * 260;
    const mon = decodePk67(bytes.subarray(off, off + 260), layout.gen);
    if (mon) party.push(mon);
  }

  return {
    generation: layout.gen,
    gameLabel: layout.label,
    party,
    warnings: [],
  };
}

// =========================================================================
// GEN 8 (Nintendo Switch — Pokémon Sword & Shield SwishCrypto SCBlock + PK8)
// =========================================================================
const SWISH_STATIC_XORPAD: readonly number[] = [
  0xa0, 0x92, 0xd1, 0x06, 0x07, 0xdb, 0x32, 0xa1, 0xae, 0x01, 0xf5, 0xc5, 0x1e, 0x84, 0x4f, 0xe3,
  0x53, 0xca, 0x37, 0xf4, 0xa7, 0xb0, 0x4d, 0xa0, 0x18, 0xb7, 0xc2, 0x97, 0xda, 0x5f, 0x53, 0x2b,
  0x75, 0xfa, 0x48, 0x16, 0xf8, 0xd4, 0x8a, 0x6f, 0x61, 0x05, 0xf4, 0xe2, 0xfd, 0x04, 0xb5, 0xa3,
  0x0f, 0xfc, 0x44, 0x92, 0xcb, 0x32, 0xe6, 0x1b, 0xb9, 0xb1, 0x2e, 0x01, 0xb0, 0x56, 0x53, 0x36,
  0xd2, 0xd1, 0x50, 0x3d, 0xde, 0x5b, 0x2e, 0x0e, 0x52, 0xfd, 0xdf, 0x2f, 0x7b, 0xca, 0x63, 0x50,
  0xa4, 0x67, 0x5d, 0x23, 0x17, 0xc0, 0x52, 0xe1, 0xa6, 0x30, 0x7c, 0x2b, 0xb6, 0x70, 0x36, 0x5b,
  0x2a, 0x27, 0x69, 0x33, 0xf5, 0x63, 0x7b, 0x36, 0x3f, 0x26, 0x9b, 0xa3, 0xed, 0x7a, 0x53, 0x00,
  0xa4, 0x48, 0xb3, 0x50, 0x9e, 0x14, 0xa0, 0x52, 0xde, 0x7e, 0x10, 0x2b, 0x1b, 0x77, 0x6e,
]; // length 0x7F (127)

function popcount32(x: number): number {
  let v = x >>> 0;
  v = v - ((v >>> 1) & 0x55555555);
  v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
  return (Math.imul((v + (v >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24) & 0xff;
}

class SCXorShift32 {
  private state: number;
  private counter = 0;

  constructor(seed: number) {
    let st = seed >>> 0;
    const pc = popcount32(st);
    for (let i = 0; i < pc; i++) {
      st = SCXorShift32.advance(st);
    }
    this.state = st;
  }

  private static advance(s: number): number {
    let st = s >>> 0;
    st = (st ^ ((st << 2) >>> 0)) >>> 0;
    st = (st ^ (st >>> 15)) >>> 0;
    st = (st ^ ((st << 13) >>> 0)) >>> 0;
    return st;
  }

  next(): number {
    const c = this.counter;
    const result = (this.state >>> (c << 3)) & 0xff;
    if (c === 3) {
      this.state = SCXorShift32.advance(this.state);
      this.counter = 0;
    } else {
      this.counter = c + 1;
    }
    return result;
  }

  next32(): number {
    return (this.next() | (this.next() << 8) | (this.next() << 16) | (this.next() << 24)) >>> 0;
  }
}

function scTypeSize(typeCode: number): number {
  switch (typeCode) {
    case 3: // Bool3
    case 8: // Byte
    case 12: // SByte
      return 1;
    case 9: // UInt16
    case 13: // Int16
      return 2;
    case 10: // UInt32
    case 14: // Int32
    case 16: // Single
      return 4;
    case 11: // UInt64
    case 15: // Int64
    case 17: // Double
      return 8;
    default:
      return -1;
  }
}

function decodePk8(rawSlot: Uint8Array): ParsedSaveMon | null {
  if (rawSlot.length < 0x158) return null;
  const buf = rawSlot.slice(0, 0x158);
  const ec = u32(buf, 0x00);
  const checksum = u16(buf, 0x06);
  if (ec === 0 && checksum === 0) return null;

  const sv = ((ec >>> 13) & 31) % 24;
  cryptWords(buf, 0x08, 0x148, ec);
  unshuffleBlocks(buf, 0x08, 0x50, sv);
  cryptWords(buf, 0x148, 0x158, ec);

  let calc = 0;
  for (let i = 0x08; i < 0x148; i += 2) calc = (calc + u16(buf, i)) & 0xffff;
  if (calc !== checksum) return null;

  const speciesId = u16(buf, 0x08);
  if (speciesId === 0 || speciesId > 1025) return null;

  const itemId = u16(buf, 0x0a);
  const tid = u16(buf, 0x0c);
  const sid = u16(buf, 0x0e);
  const abilityId = u16(buf, 0x14);
  const pid = u32(buf, 0x1c);
  const baseNature = buf[0x20];
  const statNature = buf[0x21];
  const natureIdx = statNature < 25 ? statNature : baseNature;

  const evs = {
    hp: buf[0x26],
    atk: buf[0x27],
    def: buf[0x28],
    spe: buf[0x29],
    spa: buf[0x2a],
    spd: buf[0x2b],
  };

  const nickname = decodeUtf16Nickname(buf, 0x58, 12);
  const moveIds = [u16(buf, 0x72), u16(buf, 0x74), u16(buf, 0x76), u16(buf, 0x78)];
  const curHp = u16(buf, 0x8a);
  const ivs = unpackIvs(u32(buf, 0x8c));
  if (ivs.isEgg) return null;

  const level = buf[0x148];
  const maxHp = u16(buf, 0x14a);
  if (level < 1 || level > 100) return null;

  return makeMon({
    speciesId,
    nickname: ivs.isNicknamed ? nickname : '',
    itemId,
    abilityId,
    level,
    natureIdx,
    shiny: isShiny(pid, tid, sid, 16),
    evs,
    ivs,
    moveIds,
    gen: 8,
    curHp,
    maxHp,
  });
}

function tryParseGen8SwSh(bytes: Uint8Array): ParsedSaveResult | null {
  // SwSh saves are ~1.48 MB - 1.7 MB (base 0x1716B3, IoA 0x180B19, CT 0x18764A = 1,603,146 bytes)
  if (bytes.length < 0x100000 || bytes.length > 0x240000) return null;

  const dataLen = bytes.length - 0x20; // trailing 32-byte SHA-256 hash
  const dec = new Uint8Array(dataLen);
  const padLen = SWISH_STATIC_XORPAD.length; // 127
  for (let i = 0; i < dataLen; i++) {
    dec[i] = bytes[i] ^ SWISH_STATIC_XORPAD[i % padLen];
  }

  const K_PARTY = 0x2985fe5d;
  const K_MY_STATUS = 0xf25c070e;

  let partyBytes: Uint8Array | null = null;
  let gameVersionByte = 0;

  let off = 0;
  let blockCount = 0;
  while (off + 5 <= dataLen) {
    const key = u32(dec, off);
    off += 4;
    const xk = new SCXorShift32(key);
    const type = dec[off++] ^ xk.next();

    if (type === 1 || type === 2 || type === 3) {
      // Bool1 / Bool2 / Bool3 (empty)
      blockCount++;
      continue;
    }

    if (type === 4) {
      // Object
      if (off + 4 > dataLen) return null;
      const numBytes = (u32(dec, off) ^ xk.next32()) | 0;
      off += 4;
      if (numBytes < 0 || off + numBytes > dataLen) return null;
      if (key === K_PARTY || key === K_MY_STATUS) {
        const arr = new Uint8Array(numBytes);
        for (let i = 0; i < numBytes; i++) {
          arr[i] = dec[off + i] ^ xk.next();
        }
        if (key === K_PARTY) partyBytes = arr;
        else if (key === K_MY_STATUS && arr.length > 5) gameVersionByte = arr[0x04];
      }
      off += numBytes;
      blockCount++;
      continue;
    }

    if (type === 5) {
      // Array
      if (off + 5 > dataLen) return null;
      const numEntries = (u32(dec, off) ^ xk.next32()) | 0;
      off += 4;
      const subType = dec[off++] ^ xk.next();
      const elemSize = scTypeSize(subType);
      if (elemSize <= 0 || numEntries < 0) return null;
      const numBytes = numEntries * elemSize;
      if (off + numBytes > dataLen) return null;
      off += numBytes;
      blockCount++;
      continue;
    }

    const sz = scTypeSize(type);
    if (sz <= 0 || off + sz > dataLen) return null;
    off += sz;
    blockCount++;
  }

  if (!partyBytes || blockCount < 50 || partyBytes.length < 0x158 * 6) return null;

  const party: ParsedSaveMon[] = [];
  for (let i = 0; i < 6; i++) {
    const mon = decodePk8(partyBytes.subarray(i * 0x158, (i + 1) * 0x158));
    if (mon) party.push(mon);
  }

  const gameLabel =
    gameVersionByte === 44
      ? 'Gen 8 · Pokémon Espada (Switch)'
      : gameVersionByte === 45
        ? 'Gen 8 · Pokémon Escudo (Switch)'
        : 'Gen 8 · Pokémon Espada / Escudo (Switch)';

  return {
    generation: 8,
    gameLabel,
    party,
    warnings: [],
  };
}

/**
 * Main entry point: strips DeSmuME .dsv footer if present, auto-detects Gen 3–8 save format,
 * and returns the live 6-Pokémon party ready for Pokémon Showdown or Locke Tracker.
 */
export function parsePokemonSaveFile(rawBytes: Uint8Array): ParsedSaveResult {
  // Strip DeSmuME .dsv footer (trailing 122 bytes after 512 KB raw save)
  let bytes = rawBytes;
  if (bytes.length > 0x80000 && bytes.length <= 0x80100) {
    bytes = bytes.subarray(0, 0x80000);
  }

  // 0) Gen 8 Switch SwSh `main` save (SwishCrypto SCBlock)
  const g8 = tryParseGen8SwSh(bytes);
  if (g8) return g8;

  // 1) Gen 6 / Gen 7 exact 3DS `main` sizes
  const g67 = tryParseGen67(bytes);
  if (g67) return g67;

  // 2) Gen 3 exact GBA 128 KB save
  const g3 = tryParseGen3(bytes);
  if (g3) return g3;

  // 3) Gen 4 NDS 512 KB save (Platinum / HGSS / DP)
  const g4 = tryParseGen4(bytes);
  if (g4) return g4;

  // 4) Gen 5 NDS 512 KB save (BW / B2W2 / Boundless Black 2)
  const g5 = tryParseGen5(bytes);
  if (g5) return g5;

  throw new Error(
    `No se pudo reconocer esta partida guardada (${rawBytes.length.toLocaleString()} bytes). ` +
      'Formatos soportados: GBA Gen 3 (.sav 128 KB), NDS Gen 4/5 (.sav/.dsv 512 KB de melonDS/DeSmuME/Lemuroid), 3DS Gen 6/7 (archivo "main" de Citra/Azahar) y Switch Gen 8 Espada/Escudo (archivo "main" de Ryujinx/JKSV).'
  );
}

// =========================================================================
// Test-only binary encoders for verifying real encrypted Gen 3-7 round-trips
// =========================================================================
export function buildTestPk4(spec: {
  pid: number;
  speciesId: number;
  itemId: number;
  abilityId: number;
  level: number;
  moveIds: [number, number, number, number];
  evs: [number, number, number, number, number, number]; // hp, atk, def, spe, spa, spd
  ivs: [number, number, number, number, number, number]; // hp, atk, def, spe, spa, spd
  curHp?: number;
  maxHp?: number;
}): Uint8Array {
  const buf = new Uint8Array(236);
  const dv = new DataView(buf.buffer);
  dv.setUint32(0x00, spec.pid >>> 0, true);
  dv.setUint16(0x08, spec.speciesId, true);
  dv.setUint16(0x0a, spec.itemId, true);
  buf[0x15] = spec.abilityId;
  for (let i = 0; i < 6; i++) buf[0x18 + i] = spec.evs[i];
  for (let i = 0; i < 4; i++) dv.setUint16(0x28 + i * 2, spec.moveIds[i], true);
  const ivWord =
    (spec.ivs[0] & 31) |
    ((spec.ivs[1] & 31) << 5) |
    ((spec.ivs[2] & 31) << 10) |
    ((spec.ivs[3] & 31) << 15) |
    ((spec.ivs[4] & 31) << 20) |
    ((spec.ivs[5] & 31) << 25);
  dv.setUint32(0x38, ivWord >>> 0, true);
  buf[0x8c] = spec.level;
  if (spec.curHp !== undefined) dv.setUint16(0x8e, spec.curHp, true);
  if (spec.maxHp !== undefined) dv.setUint16(0x90, spec.maxHp, true);

  let sum = 0;
  for (let i = 0x08; i < 0x88; i += 2) sum = (sum + u16(buf, i)) & 0xffff;
  dv.setUint16(0x06, sum, true);

  const sv = ((spec.pid >>> 13) & 31) % 24;
  shuffleBlocks(buf, 0x08, 32, sv);
  cryptWords(buf, 0x08, 0x88, sum);
  cryptWords(buf, 0x88, 0xec, spec.pid);
  return buf;
}

export function buildTestPk5(spec: {
  pid: number;
  speciesId: number;
  itemId: number;
  abilityId: number;
  natureIdx: number;
  level: number;
  moveIds: [number, number, number, number];
  evs: [number, number, number, number, number, number];
  ivs: [number, number, number, number, number, number];
  curHp?: number;
  maxHp?: number;
}): Uint8Array {
  const buf = new Uint8Array(220);
  const dv = new DataView(buf.buffer);
  dv.setUint32(0x00, spec.pid >>> 0, true);
  dv.setUint16(0x08, spec.speciesId, true);
  dv.setUint16(0x0a, spec.itemId, true);
  buf[0x15] = spec.abilityId;
  for (let i = 0; i < 6; i++) buf[0x18 + i] = spec.evs[i];
  for (let i = 0; i < 4; i++) dv.setUint16(0x28 + i * 2, spec.moveIds[i], true);
  const ivWord =
    (spec.ivs[0] & 31) |
    ((spec.ivs[1] & 31) << 5) |
    ((spec.ivs[2] & 31) << 10) |
    ((spec.ivs[3] & 31) << 15) |
    ((spec.ivs[4] & 31) << 20) |
    ((spec.ivs[5] & 31) << 25);
  dv.setUint32(0x38, ivWord >>> 0, true);
  buf[0x41] = spec.natureIdx;
  buf[0x8c] = spec.level;
  if (spec.curHp !== undefined) dv.setUint16(0x8e, spec.curHp, true);
  if (spec.maxHp !== undefined) dv.setUint16(0x90, spec.maxHp, true);

  let sum = 0;
  for (let i = 0x08; i < 0x88; i += 2) sum = (sum + u16(buf, i)) & 0xffff;
  dv.setUint16(0x06, sum, true);

  const sv = ((spec.pid >>> 13) & 31) % 24;
  shuffleBlocks(buf, 0x08, 32, sv);
  cryptWords(buf, 0x08, 0x88, sum);
  cryptWords(buf, 0x88, 0xdc, spec.pid);
  return buf;
}

export function buildTestPk67(spec: {
  ec: number;
  pid: number;
  speciesId: number;
  itemId: number;
  abilityId: number;
  natureIdx: number;
  level: number;
  moveIds: [number, number, number, number];
  evs: [number, number, number, number, number, number];
  ivs: [number, number, number, number, number, number];
  curHp?: number;
  maxHp?: number;
}): Uint8Array {
  const buf = new Uint8Array(260);
  const dv = new DataView(buf.buffer);
  dv.setUint32(0x00, spec.ec >>> 0, true);
  dv.setUint16(0x08, spec.speciesId, true);
  dv.setUint16(0x0a, spec.itemId, true);
  buf[0x14] = spec.abilityId;
  dv.setUint32(0x18, spec.pid >>> 0, true);
  buf[0x1c] = spec.natureIdx;
  for (let i = 0; i < 6; i++) buf[0x1e + i] = spec.evs[i];
  for (let i = 0; i < 4; i++) dv.setUint16(0x5a + i * 2, spec.moveIds[i], true);
  const ivWord =
    (spec.ivs[0] & 31) |
    ((spec.ivs[1] & 31) << 5) |
    ((spec.ivs[2] & 31) << 10) |
    ((spec.ivs[3] & 31) << 15) |
    ((spec.ivs[4] & 31) << 20) |
    ((spec.ivs[5] & 31) << 25);
  dv.setUint32(0x74, ivWord >>> 0, true);
  buf[0xec] = spec.level;
  if (spec.curHp !== undefined) dv.setUint16(0xf0, spec.curHp, true);
  if (spec.maxHp !== undefined) dv.setUint16(0xf2, spec.maxHp, true);

  let sum = 0;
  for (let i = 0x08; i < 0xe8; i += 2) sum = (sum + u16(buf, i)) & 0xffff;
  dv.setUint16(0x06, sum, true);

  const sv = ((spec.ec >>> 13) & 31) % 24;
  shuffleBlocks(buf, 0x08, 56, sv);
  cryptWords(buf, 0x08, 0xe8, spec.ec);
  cryptWords(buf, 0xe8, 0x104, spec.ec);
  return buf;
}
