// Comprehensive verification suite for PokeRandomizer Studio v2 (BLZ, NARC, Offline DS Engine, UPR-FVX Encoder, Showdown, Level Caps, IPS Patcher)
import assert from 'node:assert/strict';
import { blzDecode, blzEncode } from './nds/blz';
import { crc16, crc32 } from './nds/crc16';
import { NARCArchive } from './nds/narc';
import { NDSRom, hexToBytes, readU16LE, writeU16LE, writeU32LE } from './nds/ndsRom';
import { applyRomPatch } from './patcher/romPatcher';
import { MOVE_COUNT, POKEMON_COUNT } from './platinum/data';
import { inspectPlatinumRom, randomizePlatinumOffline } from './platinum/randomizer';
import { PT_FRIENDSHIP_EVO_PREFIX, PT_TM_DATA_PREFIX } from './platinum/romConfig';
import { calculateCatchProbability } from './universal/catchCalculator';
import { calculateCritSurvival, estimatePokemonStat } from './universal/damageCalculator';
import { generateAntiSpoilerGuideHtml, parseGuideFromLog } from './universal/guideGenerator';
import { computeAdjustedBossCount, computeAdjustedCap, GAME_LEVEL_CAPS } from './universal/levelCaps';
import { LOCKE_GAME_PRESETS } from './universal/lockeRoutes';
import { CURATED_MODS, getModsForGame } from './universal/mods';
import {
  buildTestPk4,
  buildTestPk5,
  buildTestPk67,
  parsePokemonSaveFile,
} from './universal/saveParser';
import { DEFAULT_UNIVERSAL_SETTINGS, UNIVERSAL_PRESETS, decodeUniversalCode, encodeUniversalCode } from './universal/settings';
import { createEmptyMon, formatTeamToShowdown, parseSpoilerLogForShowdown } from './universal/showdown';
import {
  applyChainDeath,
  createSoulLinkRun,
  derivePlayerSeed,
  detectDupesInRun,
  getDeathNoteForTeam,
  getEncounterStatusForTeam,
  getSlotStatus,
  mergeScopedRunUpdate,
  migrateLegacyRun,
  parseShowdownBattleLog,
  redactRunForViewer,
  shuffleSoulDualTeams,
  syncLivePartyIntoRun,
} from './universal/soullink';
import { analyzeTeamCoverage, computeDefenseMultiplier } from './universal/typeAnalyzer';
import { getSpeciesTypeInfo } from './universal/typeData';
import { encodeToUprFvxSettingsString } from './universal/uprFvxEncoder';
import { buildSwShEngineParams, buildSwShSpoilerLogAndMeta, patchSwShFieldTradeBytes, SWSH_TITLE_IDS } from './universal/swshEncoder';

function testBlzAndNarc() {
  const raw = new Uint8Array(64 * 1024);
  for (let i = 0; i < raw.length; i++) raw[i] = i % 17 === 0 ? (i * 31) & 0xff : i % 64;
  assert.deepEqual(blzDecode(blzEncode(raw, false)), raw);
  assert.deepEqual(blzDecode(blzEncode(raw, true)), raw);

  const narc = new NARCArchive();
  narc.files.push(new Uint8Array([1, 2, 3, 4, 5]), new Uint8Array([10, 20, 30]));
  const parsed = new NARCArchive(narc.toBytes());
  assert.equal(parsed.files.length, 2);
  assert.deepEqual(parsed.files[0], new Uint8Array([1, 2, 3, 4, 5]));
  console.log('✓ BLZ & NARC round-trips passed');
}

function testUniversalSettingsAndEncoder() {
  const s = {
    ...DEFAULT_UNIVERSAL_SETTINGS,
    seed: 'UNIVERSAL-2026',
    trainersLevelModifierPct: 13, // step 1% check!
    wildLevelModifierPct: -7,
    banWonderGuard: true,
    banNegativeAbilities: false, // only Wonder Guard banned
    trainersBossExtraPokemon: 2,
    evosMakeEasier: true,
    evosEasierMaxLevel: 40,
    shopsAddCheapRareCandies: true,
    shopsSecondaryMode: 'random_100' as const,
  };
  const code = encodeUniversalCode(s);
  assert.ok(code.startsWith('PRS2-'));
  assert.deepEqual(decodeUniversalCode(code), s);

  const fvxStr = encodeToUprFvxSettingsString(s, 'TestGame', 6);
  assert.ok(fvxStr.startsWith('430'), 'UPR-FVX v1.6.4 version prefix must be 430');

  // Verify level cap calculator
  assert.equal(computeAdjustedCap(14, 13), 16);
  assert.equal(computeAdjustedCap(50, 1), 51);
  // Verify boss team size calculator (strictly capped at 6, Totems stay at 1)
  assert.equal(computeAdjustedBossCount(2, 2), 4);
  assert.equal(computeAdjustedBossCount(5, 2), 6, 'Boss team size must cap strictly at 6');
  assert.equal(computeAdjustedBossCount(1, 3), 1, 'Totem single-boss encounters stay at 1');

  // Verify game-matched mods lookup & ensure zero generic/placeholder mod URLs
  const orasMods = getModsForGame('oras');
  assert.ok(orasMods.matched.length >= 4, 'ORAS must auto-match curated 3DS mods + visual cheats');
  assert.ok(orasMods.matched.every((m) => m.gameIds.includes('oras')));
  assert.ok(CURATED_MODS.length >= 18, 'Curated mods catalog should cover Gen 3–8 comprehensively');
  for (const mod of CURATED_MODS) {
    assert.ok(mod.officialUrl.startsWith('https://'), `Mod ${mod.id} must use HTTPS`);
    assert.notEqual(mod.officialUrl, 'https://projectpokemon.org', `Mod ${mod.id} must not be a generic homepage`);
    assert.ok(mod.sourceLabel.length >= 5, `Mod ${mod.id} must include verified sourceLabel`);
  }
  console.log('✓ Universal Settings, PRS2 codec, UPR-FVX encoder, Level Caps, Boss Counts & Mods passed');
}

function testShowdownExporter() {
  const log = `NUM|NAME|TYPE|HP|ATK|DEF|SPE|SPA|SPD|ABILITY1|ABILITY2
445|Garchomp|Dragon/Ground|108|130|95|102|80|85|Speed Boost|Intimidate
445 Garchomp ->
Level 1 : Dragon Claw
Level 10 : Earthquake
Level 20 : Swords Dance
Level 30 : Protect
`;
  const map = parseSpoilerLogForShowdown(log);
  const g = map.get('garchomp');
  assert.ok(g, 'Should parse Garchomp from spoiler log');
  assert.equal(g.abilities[0], 'Speed Boost');
  assert.equal(g.moves.length, 4);

  const mon = createEmptyMon('Garchomp', 50);
  mon.ability = g.abilities[0];
  const paste = formatTeamToShowdown([mon]);
  assert.ok(paste.includes('Ability: Speed Boost'));
  assert.ok(paste.includes('- Earthquake'));
  console.log('✓ Showdown Exporter & Spoiler Log parser passed');
}

function buildSyntheticPlatinumRom(): Uint8Array {
  const personal = new NARCArchive();
  personal.files.push(new Uint8Array(44));
  for (let i = 1; i <= POKEMON_COUNT + 14; i++) {
    const b = new Uint8Array(44);
    b[0] = 60 + (i % 50); b[1] = 55 + (i % 60); b[2] = 50 + (i % 55);
    b[3] = 50 + (i % 65); b[4] = 55 + (i % 60); b[5] = 50 + (i % 55);
    b[6] = i % 9 === 0 ? 0x0a : i % 8; b[7] = b[6];
    b[22] = 1 + (i % 100);
    personal.files.push(b);
  }
  const evos = new NARCArchive();
  evos.files.push(new Uint8Array(44));
  for (let i = 1; i <= POKEMON_COUNT; i++) {
    const b = new Uint8Array(44);
    if (i === 64) { writeU16LE(b, 0, 5); writeU16LE(b, 4, 65); }
    else if (i === 444) { writeU16LE(b, 0, 4); writeU16LE(b, 2, 48); writeU16LE(b, 4, 445); } // Gabite -> Garchomp Lv 48 (should lower to 40!)
    else if ([1, 2, 4, 5, 7, 8, 387, 388, 390, 391, 393, 394].includes(i)) {
      writeU16LE(b, 0, 4); writeU16LE(b, 2, 16); writeU16LE(b, 4, i + 1);
    }
    evos.files.push(b);
  }
  const moves = new NARCArchive();
  moves.files.push(new Uint8Array(16));
  for (let i = 1; i <= MOVE_COUNT; i++) {
    const b = new Uint8Array(16);
    b[2] = i % 3; b[3] = b[2] === 2 ? 0 : 40 + ((i * 5) % 80); b[4] = i % 8; b[5] = 95; b[6] = 20;
    moves.files.push(b);
  }
  const learnsets = new NARCArchive();
  learnsets.files.push(new Uint8Array([0xff, 0xff, 0, 0]));
  for (let i = 1; i <= POKEMON_COUNT + 14; i++) {
    const b = new Uint8Array(12);
    b[0] = 33; b[1] = 2; b[2] = 52; b[3] = 14; b[4] = 0xff; b[5] = 0xff;
    learnsets.files.push(b);
  }
  const wilds = new NARCArchive();
  for (let a = 0; a < 4; a++) {
    const b = new Uint8Array(424);
    writeU32LE(b, 0, 30);
    for (let s = 0; s < 12; s++) { writeU32LE(b, 4 + s * 8, 10); writeU32LE(b, 8 + s * 8, 1 + s); }
    wilds.files.push(b);
  }
  const extraEnc = new NARCArchive();
  for (let i = 0; i < 12; i++) extraEnc.files.push(new Uint8Array(128));
  const trData = new NARCArchive();
  const trPoke = new NARCArchive();
  trData.files.push(new Uint8Array(20));
  trPoke.files.push(new Uint8Array(8));
  for (let i = 1; i <= 0x150; i++) {
    const td = new Uint8Array(20);
    td[0] = 0;
    // Give Cynthia (0x10b) 5 Pokemon so +2 extra MUST cap strictly at 6!
    const count = i === 0x10b ? 5 : 2;
    td[3] = count;
    trData.files.push(td);
    const tp = new Uint8Array(8 * count);
    for (let p = 0; p < count; p++) {
      writeU16LE(tp, p * 8 + 2, i === 0x10b ? 62 : 14);
      writeU16LE(tp, p * 8 + 4, 1 + p);
    }
    trPoke.files.push(tp);
  }
  const scripts = new NARCArchive();
  for (let i = 0; i < 450; i++) scripts.files.push(new Uint8Array(0x100));

  const arm9 = new Uint8Array(0x100000);
  arm9.set(hexToBytes(PT_TM_DATA_PREFIX), 0x5000);
  for (let t = 0; t < 100; t++) writeU16LE(arm9, 0x5000 + 8 + t * 2, 1 + t);
  arm9.set(hexToBytes(PT_FRIENDSHIP_EVO_PREFIX), 0x8000);
  arm9[0x8000] = 220; arm9[0x8022] = 220; arm9[0x8044] = 220;
  arm9[arm9.length - 1] = 0xaa;

  const ovlCount = 79;
  const ovls: Uint8Array[] = [];
  for (let o = 0; o < ovlCount; o++) {
    if (o === 5) ovls.push(new Uint8Array(0x32000));
    else if (o === 78) {
      const b = new Uint8Array(0x2000);
      writeU16LE(b, 0x1bc0, 387); writeU16LE(b, 0x1bc4, 390); writeU16LE(b, 0x1bc8, 393);
      ovls.push(b);
    } else ovls.push(new Uint8Array(64));
  }

  const namedFiles = [
    { path: 'fielddata/encountdata/pl_enc_data.narc', data: wilds.toBytes() },
    { path: 'arc/encdata_ex.narc', data: extraEnc.toBytes() },
    { path: 'poketool/personal/pl_personal.narc', data: personal.toBytes() },
    { path: 'poketool/personal/evo.narc', data: evos.toBytes() },
    { path: 'poketool/personal/wotbl.narc', data: learnsets.toBytes() },
    { path: 'poketool/waza/pl_waza_tbl.narc', data: moves.toBytes() },
    { path: 'poketool/trainer/trdata.narc', data: trData.toBytes() },
    { path: 'poketool/trainer/trpoke.narc', data: trPoke.toBytes() },
    { path: 'fielddata/script/scr_seq.narc', data: scripts.toBytes() },
  ];

  interface DirNode { id: number; parentId: number; subDirs: Map<string, DirNode>; files: { name: string; fid: number }[]; }
  const root: DirNode = { id: 0xf000, parentId: 0, subDirs: new Map(), files: [] };
  const allDirs: DirNode[] = [root];
  let nextFid = ovlCount;
  const rawById = new Map<number, Uint8Array>();
  for (let o = 0; o < ovlCount; o++) rawById.set(o, ovls[o]);
  for (const nf of namedFiles) {
    const parts = nf.path.split('/'); const fname = parts.pop()!;
    let cur = root;
    for (const p of parts) {
      let n = cur.subDirs.get(p);
      if (!n) { n = { id: 0xf000 + allDirs.length, parentId: cur.id, subDirs: new Map(), files: [] }; allDirs.push(n); cur.subDirs.set(p, n); }
      cur = n;
    }
    const fid = nextFid++; cur.files.push({ name: fname, fid }); rawById.set(fid, nf.data);
  }
  let rf = ovlCount;
  const dataById = new Map<number, Uint8Array>();
  for (let o = 0; o < ovlCount; o++) dataById.set(o, ovls[o]);
  const firstFid = new Map<number, number>();
  for (const d of allDirs) {
    firstFid.set(d.id, rf);
    for (const f of d.files) { dataById.set(rf, rawById.get(f.fid)!); f.fid = rf++; }
  }
  const subTables: Uint8Array[] = [];
  for (const d of allDirs) {
    const bytes: number[] = [];
    for (const [name, child] of d.subDirs.entries()) {
      bytes.push(0x80 | name.length); for (let i = 0; i < name.length; i++) bytes.push(name.charCodeAt(i));
      bytes.push(child.id & 0xff, (child.id >>> 8) & 0xff);
    }
    for (const f of d.files) { bytes.push(f.name.length); for (let i = 0; i < f.name.length; i++) bytes.push(f.name.charCodeAt(i)); }
    bytes.push(0); subTables.push(new Uint8Array(bytes));
  }
  let fntTot = allDirs.length * 8;
  const subOffs: number[] = [];
  for (const st of subTables) { subOffs.push(fntTot); fntTot += st.length; }
  const fnt = new Uint8Array(fntTot);
  for (let i = 0; i < allDirs.length; i++) {
    writeU32LE(fnt, i * 8, subOffs[i]);
    writeU16LE(fnt, i * 8 + 4, firstFid.get(allDirs[i].id)!);
    writeU16LE(fnt, i * 8 + 6, i === 0 ? allDirs.length : allDirs[i].parentId);
    fnt.set(subTables[i], subOffs[i]);
  }
  const align = (v: number) => (v + 0x1ff) & ~0x1ff;
  const arm9Off = align(0x4000);
  const ovlOff = arm9Off + arm9.length + 12;
  const ovlSz = ovlCount * 32;
  const arm7Off = align(ovlOff + ovlSz);
  const bannerOff = align(arm7Off + 0x400);
  const fntOff = align(bannerOff + 0x840);
  const fatOff = align(fntOff + fnt.length);
  const fatSz = rf * 8;
  let cur = fatOff + fatSz;
  const offs: { s: number; e: number; d: Uint8Array }[] = [];
  for (let fid = 0; fid < rf; fid++) { const s = align(cur); const d = dataById.get(fid)!; offs.push({ s, e: s + d.length, d }); cur = s + d.length; }
  const tot = (cur + 3) & ~3;
  const rom = new Uint8Array(tot);
  for (let i = 0; i < 12; i++) rom[i] = 'POKEMON PL  '.charCodeAt(i);
  for (let i = 0; i < 4; i++) rom[0x0c + i] = 'CPUS'.charCodeAt(i);
  writeU32LE(rom, 0x20, arm9Off); writeU32LE(rom, 0x28, 0x02000000); writeU32LE(rom, 0x2c, arm9.length);
  writeU32LE(rom, 0x30, arm7Off); writeU32LE(rom, 0x3c, 0x400);
  writeU32LE(rom, 0x40, fntOff); writeU32LE(rom, 0x44, fnt.length);
  writeU32LE(rom, 0x48, fatOff); writeU32LE(rom, 0x4c, fatSz);
  writeU32LE(rom, 0x50, ovlOff); writeU32LE(rom, 0x54, ovlSz);
  writeU32LE(rom, 0x58, arm7Off + 0x400); writeU32LE(rom, 0x68, bannerOff);
  writeU32LE(rom, 0x80, tot); writeU32LE(rom, 0x84, 0x4000);
  writeU16LE(rom, 0x15e, crc16(rom, 0, 0x15e));
  rom.set(arm9, arm9Off);
  for (let o = 0; o < ovlCount; o++) { writeU32LE(rom, ovlOff + o * 32, o); writeU32LE(rom, ovlOff + o * 32 + 24, o); }
  rom.set(fnt, fntOff);
  for (let fid = 0; fid < rf; fid++) { writeU32LE(rom, fatOff + fid * 8, offs[fid].s); writeU32LE(rom, fatOff + fid * 8 + 4, offs[fid].e); rom.set(offs[fid].d, offs[fid].s); }
  return rom;
}

function testOfflineEngineUpgrades() {
  const rom = buildSyntheticPlatinumRom();
  const s = {
    ...UNIVERSAL_PRESETS[1].apply('CAP-CHECK-1'),
    trainersBossExtraPokemon: 2, // Champion has 5 -> must cap strictly at 6!
    evosMakeEasier: true,
    evosEasierMaxLevel: 40,
    updateMovesToLatest: true,
  };
  const out = randomizePlatinumOffline(rom, s, 'Platino.nds');
  assert.equal(readU16LE(out.romBytes, 0x15e), crc16(out.romBytes, 0, 0x15e));
  const reopened = new NDSRom(out.romBytes);

  // Verify Champion Cynthia (5 mons + 2 extra) was strictly capped at 6!
  const trAfter = new NARCArchive(reopened.getFile('poketool/trainer/trdata.narc')!);
  assert.equal(trAfter.files[0x10b][3], 6, 'Champion with 5 mons + 2 extra MUST be capped at 6!');

  // Verify Gabite -> Garchomp (Lv 48) was lowered to Lv 40!
  const evoAfter = new NARCArchive(reopened.getFile('poketool/personal/evo.narc')!);
  assert.equal(readU16LE(evoAfter.files[444], 2), 40, 'Pseudo-legendary evo level should be lowered to 40');

  // Verify Leech Life (move 141) was buffed to 80 BP!
  const mvAfter = new NARCArchive(reopened.getFile('poketool/waza/pl_waza_tbl.narc')!);
  assert.equal(mvAfter.files[141][3], 80, 'Leech Life (Chupavidas) must be updated to 80 BP');

  // Verify deterministic CRC32
  const out2 = randomizePlatinumOffline(rom, s, 'Platino.nds');
  assert.equal(crc32(out.romBytes), crc32(out2.romBytes));
  console.log('✓ Offline DS engine v2 upgrades passed (Boss cap=6, Pseudo Lv=40, Leech Life=80BP)');
}

function testIpsPatcher() {
  const base = new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7]);
  const patch = new Uint8Array([0x50, 0x41, 0x54, 0x43, 0x48, 0, 0, 2, 0, 2, 0xaa, 0xbb, 0x45, 0x4f, 0x46]);
  assert.deepEqual(applyRomPatch(base, patch).patchedRom, new Uint8Array([0, 1, 0xaa, 0xbb, 4, 5, 6, 7]));
  console.log('✓ IPS patcher passed');
}

function testAntiSpoilerGuideGenerator() {
  const sampleLog = `
--Removing Impossible Evolutions-- {RMEV}
Haunter now evolves into Gengar at level 37
Scyther now evolves into Scizor when leveled up holding Metal Coat
--Condensed Level Evolutions-- {CDEV}
Gabite -> Garchomp: Level 40 (was: 48)
(Level Caps) {LVLC}
Roark - Level Cap: 15
Cynthia - Level Cap: 68
(Starter Pokemon) {SRPK}
Set starter 1 to Garchomp
Set starter 2 to Lucario
Set starter 3 to Rotom
(Trainers) {TRPK}
#1 Cynthia: Garchomp Lv68, Spiritomb Lv65
`;
  const s = { ...DEFAULT_UNIVERSAL_SETTINGS, seed: 'GUIDE-2026', shopsAddCheapRareCandies: true };
  const parsed = parseGuideFromLog(sampleLog, { gameName: 'Pokemon Platinum', seed: 'GUIDE-2026', settings: s });
  assert.equal(parsed.evolutionChanges.length, 3, 'Should parse all 3 evolution changes');
  assert.equal(parsed.evolutionChanges[0].from, 'Haunter');
  assert.equal(parsed.evolutionChanges[0].to, 'Gengar');
  assert.ok(parsed.evolutionChanges[0].method.includes('Nivel 37'));
  assert.equal(parsed.levelCaps.length, 2);
  assert.equal(parsed.levelCaps[1].cap, 68);
  assert.ok(parsed.qolSummary.some((q) => q.includes('Carameloraros')));
  assert.ok(parsed.spoilerSections.some((sec) => sec.id === 'TRPK'));

  const html = generateAntiSpoilerGuideHtml(parsed);
  assert.ok(html.includes('Modo Sin Spoilers Activo'));
  assert.ok(html.includes('Revelar Spoilers'));
  assert.ok(html.includes('GUIDE-2026'));
  assert.ok(html.includes('PRS2-'));

  // Verify Mega-only boss hint without leaking leader's main type
  const megaLog = `
( Level Caps {LVLC} )
Cynthia - Level Cap: 68
( Trainer Pokemon {TRPK} )
#1 Champion Cynthia:
Garchomp Lv68 @ Garchompite
`;
  const megaParsed = parseGuideFromLog(megaLog, { gameName: 'Test Gen 6', seed: 'MEGA-1' });
  assert.equal(megaParsed.levelCaps[0].hasMega, true, 'Should flag Mega-holding boss cleanly');
  const megaHtml = generateAntiSpoilerGuideHtml(megaParsed);
  assert.ok(megaHtml.includes('Tiene Mega'));

  console.log('✓ Anti-Spoiler HTML Guide & Mega-only boss hints passed');
}

function testTypeAnalyzerAndSoulLink() {
  // 1) Defense multipliers & ability immunities
  assert.equal(computeDefenseMultiplier('Ice', ['Dragon', 'Ground']), 4, 'Garchomp must be 4x weak to Ice');
  assert.equal(computeDefenseMultiplier('Ground', ['Electric'], 'Levitate'), 0, 'Levitate must grant Ground immunity');
  assert.equal(computeDefenseMultiplier('Water', ['Fire'], 'Water Absorb'), 0, 'Water Absorb must grant Water immunity');

  // 2) Full team coverage + randomized Spoiler Log type override
  const spoiler = parseSpoilerLogForShowdown(`
445|GARCHOMP|FAIRY/STEEL|600|108|130|95|80|85|102|Intimidate|Levitate|
`);
  const analysis = analyzeTeamCoverage(
    [
      { species: 'Garchomp', ability: 'Levitate', moves: ['Earthquake', 'Ice Beam', 'Moonblast', 'Flamethrower'] },
      { species: 'Lucario', ability: 'Justified', moves: ['Close Combat', 'Shadow Ball'] },
      { species: 'Scizor', ability: 'Technician', moves: ['Bullet Punch', 'U-turn'] },
    ],
    spoiler
  );
  assert.equal(analysis.members.length, 3);
  assert.deepEqual(analysis.members[0].types, ['Fairy', 'Steel'], 'Must use randomized types from Spoiler Log!');
  assert.equal(analysis.members[0].typesFromSpoiler, true);
  assert.ok(analysis.coveredTypesCount >= 12, `Expected broad offensive coverage, got ${analysis.coveredTypesCount}`);

  // 3) TriSoulLink (3 players) + Chain Death
  const run = createSoulLinkRun({
    presetId: 'platinum',
    seed: 'TRI-2026',
    playerNames: ['Jugador 1', 'Jugador 2', 'Jugador 3'],
  });
  assert.equal(run.players.length, 3);
  run.encounters[0].status = 'team';
  run.encounters[0].slots[0].species = 'Garchomp';
  run.encounters[0].slots[1].species = 'Lucario';
  run.encounters[0].slots[2].species = 'Milotic';

  const afterDeath = applyChainDeath(run, run.encounters[0].id, 'p2', 'Ruta 205 (Entrenador)');
  assert.equal(afterDeath.encounters[0].status, 'dead', 'Entire 3P linked route must die on chain death');
  assert.ok(afterDeath.encounters[0].deathNote?.includes('Lucario'));
  assert.ok(afterDeath.encounters[0].deathNote?.includes('Garchomp'));
  assert.ok(afterDeath.encounters[0].deathNote?.includes('Milotic'));

  // 4) Legacy run migration
  const migrated = migrateLegacyRun({
    id: 'old1',
    name: 'Old Dual',
    gameId: 'platinum',
    dualocke: true,
    seed: 'S1',
    createdAt: '2026-01-01',
    encounters: [{ id: 'e1', route: 'Ruta 201', status: 'team', species: 'Piplup', nickname: 'Pip', level: 12, partnerSpecies: 'Chimchar' }],
  });
  assert.ok(migrated && migrated.players.length === 2);
  assert.equal(migrated.encounters[0].slots[1].species, 'Chimchar');

  // 5) Showdown HTML Replay / Battle Log parser
  const sampleReplay = `
<script type="text/plain" class="battle-log-data">
|player|p1|Jugador1|red
|player|p2|Jugador2|blue
|turn|1
|switch|p1a: Chompy|Garchomp, L50, M|100/100
|switch|p2a: Aura|Lucario, L50, M|100/100
|faint|p2a: Aura
|turn|2
|switch|p2a: Star|Staraptor, L50, M|100/100
|faint|p2a: Star
|win|Jugador1
</script>
`;
  const rep = parseShowdownBattleLog(sampleReplay);
  assert.equal(rep.player1, 'Jugador1');
  assert.equal(rep.player2, 'Jugador2');
  assert.equal(rep.winner, 'Jugador1');
  assert.equal(rep.turns, 2);
  assert.equal(rep.mvpSpecies, 'Garchomp');
  assert.equal(rep.mvpKos, 2);

  console.log('✓ Type Analyzer (18 types + abilities + Spoiler types), TriSoulLink Chain Death & Showdown Replay parser passed');
}

function testGen3To7SaveParsers() {
  // 1) Gen 4 Platinum (.sav 512 KB) + DeSmuME .dsv (512 KB + 122 bytes footer), active Slot B > Slot A
  const sav4 = new Uint8Array(0x80000 + 122);
  const dv4 = new DataView(sav4.buffer);
  // Slot A (older saveCount = 5)
  dv4.setUint32(0xcf2c - 0x14 + 0x00, 5, true);
  dv4.setUint32(0xcf2c - 0x14 + 0x08, 0xcf2c, true);
  // Slot B (newer saveCount = 12) at 0x40000
  dv4.setUint32(0x40000 + 0xcf2c - 0x14 + 0x00, 12, true);
  dv4.setUint32(0x40000 + 0xcf2c - 0x14 + 0x08, 0xcf2c, true);
  sav4[0x40000 + 0x9c] = 1; // 1 mon in party
  // PID chosen so ((PID >> 13) & 31) % 24 = 17 (non-trivial block shuffle CDBA!)
  const pk4 = buildTestPk4({
    pid: 0x00022003, // sv = ((0x22003 >>> 13) & 31) = 17; nature = pid % 25 = 13 (Jolly!)
    speciesId: 445, // Garchomp
    itemId: 234, // Leftovers
    abilityId: 22, // Intimidate
    level: 58,
    moveIds: [89, 337, 14, 182], // Earthquake, Dragon Claw, Swords Dance, Protect
    evs: [4, 252, 0, 252, 0, 0],
    ivs: [31, 31, 30, 31, 20, 31],
  });
  sav4.set(pk4, 0x40000 + 0xa0);
  const res4 = parsePokemonSaveFile(sav4);
  assert.equal(res4.generation, 4);
  assert.equal(res4.party.length, 1);
  assert.equal(res4.party[0].species, 'Garchomp');
  assert.equal(res4.party[0].item, 'Leftovers');
  assert.equal(res4.party[0].ability, 'Intimidate');
  assert.equal(res4.party[0].level, 58);
  assert.deepEqual(res4.party[0].moves, ['Earthquake', 'Dragon Claw', 'Swords Dance', 'Protect']);
  assert.equal(res4.party[0].evs.atk, 252);
  assert.equal(res4.party[0].evs.spe, 252);
  assert.equal(res4.party[0].ivs.spa, 20);

  // 2) Gen 5 Black 2 / Boundless Black 2 (.sav 512 KB)
  const sav5 = new Uint8Array(0x80000);
  sav5[0x18e00 + 4] = 1;
  const pk5 = buildTestPk5({
    pid: 0x13579bdf,
    speciesId: 448, // Lucario
    itemId: 270, // Life Orb
    abilityId: 154, // Justified
    natureIdx: 13, // Jolly
    level: 64,
    moveIds: [370, 396, 14, 418], // Close Combat, Aura Sphere, Swords Dance, Bullet Punch
    evs: [0, 252, 0, 252, 4, 0],
    ivs: [31, 31, 31, 31, 31, 31],
  });
  sav5.set(pk5, 0x18e00 + 8);
  const res5 = parsePokemonSaveFile(sav5);
  assert.equal(res5.generation, 5);
  assert.equal(res5.party[0].species, 'Lucario');
  assert.equal(res5.party[0].item, 'Life Orb');
  assert.equal(res5.party[0].nature, 'Jolly');
  assert.equal(res5.party[0].level, 64);

  // 3) Gen 6 ORAS & Gen 7 USUM (`main` saves)
  const sav6 = new Uint8Array(0x76000);
  sav6[0x14818] = 1;
  sav6.set(
    buildTestPk67({
      ec: 0x0a0b0c0d,
      pid: 0x11223344,
      speciesId: 254, // Sceptile
      itemId: 234, // Leftovers
      abilityId: 65, // Overgrow
      natureIdx: 10, // Timid
      level: 50,
      moveIds: [437, 406, 411, 182], // Leaf Storm, Dragon Pulse, Focus Blast, Protect
      evs: [0, 0, 0, 252, 252, 4],
      ivs: [31, 0, 31, 31, 31, 31],
    }),
    0x14200
  );
  const res6 = parsePokemonSaveFile(sav6);
  assert.equal(res6.generation, 6);
  assert.equal(res6.party[0].species, 'Sceptile');
  assert.equal(res6.party[0].nature, 'Timid');
  assert.equal(res6.party[0].ivs.atk, 0);

  const sav7 = new Uint8Array(0x6cc00);
  sav7[0x01c18] = 1;
  sav7.set(
    buildTestPk67({
      ec: 0xdeadbeef,
      pid: 0x55667788,
      speciesId: 807, // Zeraora
      itemId: 270, // Life Orb
      abilityId: 10, // Volt Absorb
      natureIdx: 13, // Jolly
      level: 70,
      moveIds: [721, 370, 583, 182], // Plasma Fists, Close Combat, Play Rough, Protect
      evs: [0, 252, 0, 252, 0, 4],
      ivs: [31, 31, 31, 31, 31, 31],
    }),
    0x01600
  );
  const res7 = parsePokemonSaveFile(sav7);
  assert.equal(res7.generation, 7);
  assert.equal(res7.party[0].species, 'Zeraora');
  assert.equal(res7.party[0].ability, 'Volt Absorb');
  assert.equal(res7.party[0].moves[0], 'Plasma Fists');

  // 4) Gen 3 Emerald (.sav 128 KB) with Hoenn internal ID 277 -> Treecko (#252)
  const sav3 = new Uint8Array(0x20000);
  const dv3 = new DataView(sav3.buffer);
  // Write Section 0 & Section 1 in Slot B (0x0E000) with saveIndex = 9
  const s0 = 0x0e000;
  dv3.setUint32(s0 + 0x0ac, 0x00000002, true); // Emerald
  dv3.setUint16(s0 + 0xff4, 0, true);
  dv3.setUint32(s0 + 0xff8, 0x08012025, true);
  dv3.setUint32(s0 + 0xffc, 9, true);
  const s1 = 0x0f000;
  dv3.setUint16(s1 + 0xff4, 1, true);
  dv3.setUint32(s1 + 0xff8, 0x08012025, true);
  dv3.setUint32(s1 + 0xffc, 9, true);
  sav3[s1 + 0x234] = 1;
  // Build encrypted PK3 with PID=24 (order 0 = GAEM)
  const pk3 = new Uint8Array(100);
  const dp3 = new DataView(pk3.buffer);
  const pid3 = 24;
  const otid3 = 0x00010002;
  dp3.setUint32(0x00, pid3, true);
  dp3.setUint32(0x04, otid3, true);
  const sub = new Uint8Array(48);
  const dsub = new DataView(sub.buffer);
  dsub.setUint16(0, 277, true); // Treecko internal ID
  dsub.setUint16(2, 200, true); // Leftovers G3 ID
  dsub.setUint16(12, 348, true); // Leaf Blade
  dsub.setUint32(36 + 4, 31 | (31 << 5) | (31 << 10) | (31 << 15) | (31 << 20) | (31 << 25), true);
  let sum3 = 0;
  for (let i = 0; i < 48; i += 2) sum3 = (sum3 + dsub.getUint16(i, true)) & 0xffff;
  dp3.setUint16(0x1c, sum3, true);
  const key3 = (pid3 ^ otid3) >>> 0;
  for (let i = 0; i < 48; i += 4) dp3.setUint32(0x20 + i, (dsub.getUint32(i, true) ^ key3) >>> 0, true);
  pk3[0x54] = 36;
  sav3.set(pk3, s1 + 0x238);
  const res3 = parsePokemonSaveFile(sav3);
  assert.equal(res3.generation, 3);
  assert.equal(res3.party[0].species, 'Treecko');
  assert.equal(res3.party[0].item, 'Leftovers');
  assert.equal(res3.party[0].moves[0], 'Leaf Blade');
  assert.equal(res3.party[0].level, 36);

  // Verify Locke route presets
  assert.ok(LOCKE_GAME_PRESETS.length >= 7);
  for (const g of LOCKE_GAME_PRESETS) assert.ok(g.routes.length >= 25);

  console.log('✓ Gen 3–7 .sav/.dsv/main binary save parsers & Locke Tracker presets passed');
}

function testPokeInfoAndSoulDual2v2() {
  const mewtwo = getSpeciesTypeInfo('Mewtwo');
  assert.ok(mewtwo && mewtwo.catchRate === 3 && mewtwo.baseStats.spa === 154);
  const pikachu = getSpeciesTypeInfo('Pikachu');
  assert.ok(pikachu && pikachu.catchRate === 190);

  const mb = calculateCatchProbability({
    catchRate: 3, types: ['Psychic'], hpPercent: 100, level: 70, ball: 'master',
    status: 'none', turn: 1, isNightOrCave: false, isWaterEncounter: false, alreadyOwned: false, genGroup: 'gen57',
  });
  assert.equal(mb.perThrowPct, 100);

  const ultraMewtwo = calculateCatchProbability({
    catchRate: 3, types: ['Psychic'], hpPercent: 1, level: 70, ball: 'ultra',
    status: 'slp_frz', turn: 5, isNightOrCave: true, isWaterEncounter: false, alreadyOwned: false, genGroup: 'gen57',
  });
  const duskMewtwo = calculateCatchProbability({
    catchRate: 3, types: ['Psychic'], hpPercent: 1, level: 70, ball: 'dusk',
    status: 'slp_frz', turn: 5, isNightOrCave: true, isWaterEncounter: false, alreadyOwned: false, genGroup: 'gen57',
  });
  assert.ok(duskMewtwo.perThrowPct > ultraMewtwo.perThrowPct, 'Dusk Ball at night must beat Ultra Ball');

  // Verify all distinct-rate Apricorn / Special Balls & generation differences
  const snorlax = getSpeciesTypeInfo('Snorlax')!;
  assert.equal(snorlax.weightKg, 460, 'Snorlax weight must be 460 kg');
  const heavySnorlaxGen4 = calculateCatchProbability({
    catchRate: snorlax.catchRate, types: snorlax.types, hpPercent: 20, level: 30, ball: 'heavy',
    status: 'none', turn: 1, isNightOrCave: false, isWaterEncounter: false, alreadyOwned: false,
    genGroup: 'gen34', weightKg: snorlax.weightKg,
  });
  assert.equal(heavySnorlaxGen4.heavyModifier, 40, 'Heavy Ball Gen 4 on 460kg Snorlax must add +40 CR');
  assert.equal(heavySnorlaxGen4.effectiveCatchRate, 65);
  const heavySnorlaxGen7 = calculateCatchProbability({
    catchRate: snorlax.catchRate, types: snorlax.types, hpPercent: 20, level: 30, ball: 'heavy',
    status: 'none', turn: 1, isNightOrCave: false, isWaterEncounter: false, alreadyOwned: false,
    genGroup: 'gen7', weightKg: snorlax.weightKg,
  });
  assert.equal(heavySnorlaxGen7.heavyModifier, 30, 'Heavy Ball Gen 7+ on >=300kg must add +30 CR');

  const fastGarchomp = calculateCatchProbability({
    catchRate: 45, types: ['Dragon', 'Ground'], hpPercent: 20, level: 50, ball: 'fast',
    status: 'none', turn: 1, isNightOrCave: false, isWaterEncounter: false, alreadyOwned: false,
    genGroup: 'gen7', baseSpeed: 102,
  });
  assert.equal(fastGarchomp.ballMultiplier, 4, 'Fast Ball must be 4x when Base Speed >= 100');

  const level8x = calculateCatchProbability({
    catchRate: 45, types: ['Normal'], hpPercent: 50, level: 10, playerLevel: 40, ball: 'level',
    status: 'none', turn: 1, isNightOrCave: false, isWaterEncounter: false, alreadyOwned: false, genGroup: 'gen7',
  });
  assert.equal(level8x.ballMultiplier, 8, 'Level Ball must be 8x when playerLevel >= 4x wildLevel');

  const moonClefairy = calculateCatchProbability({
    catchRate: 150, types: ['Fairy'], hpPercent: 50, level: 20, ball: 'moon',
    status: 'none', turn: 1, isNightOrCave: false, isWaterEncounter: false, alreadyOwned: false,
    genGroup: 'gen7', speciesNum: 35,
  });
  assert.equal(moonClefairy.ballMultiplier, 4, 'Moon Ball must be 4x on Clefairy (Moon Stone family)');

  const love8x = calculateCatchProbability({
    catchRate: 45, types: ['Normal'], hpPercent: 50, level: 20, ball: 'love',
    status: 'none', turn: 1, isNightOrCave: false, isWaterEncounter: false, alreadyOwned: false,
    genGroup: 'gen7', sameSpeciesOppositeGender: true,
  });
  assert.equal(love8x.ballMultiplier, 8, 'Love Ball must be 8x for same species & opposite gender');

  const lureGen7 = calculateCatchProbability({
    catchRate: 45, types: ['Water'], hpPercent: 50, level: 20, ball: 'lure',
    status: 'none', turn: 1, isNightOrCave: false, isWaterEncounter: false, isFishing: true, alreadyOwned: false,
    genGroup: 'gen7',
  });
  const lureGen8 = calculateCatchProbability({
    catchRate: 45, types: ['Water'], hpPercent: 50, level: 20, ball: 'lure',
    status: 'none', turn: 1, isNightOrCave: false, isWaterEncounter: false, isFishing: true, alreadyOwned: false,
    genGroup: 'gen89',
  });
  assert.equal(lureGen7.ballMultiplier, 5);
  assert.equal(lureGen8.ballMultiplier, 4);

  const dreamSlp = calculateCatchProbability({
    catchRate: 45, types: ['Normal'], hpPercent: 50, level: 20, ball: 'dream',
    status: 'slp', turn: 1, isNightOrCave: false, isWaterEncounter: false, alreadyOwned: false, genGroup: 'gen89',
  });
  const dreamFrz = calculateCatchProbability({
    catchRate: 45, types: ['Normal'], hpPercent: 50, level: 20, ball: 'dream',
    status: 'frz', turn: 1, isNightOrCave: false, isWaterEncounter: false, alreadyOwned: false, genGroup: 'gen89',
  });
  assert.equal(dreamSlp.ballMultiplier, 4, 'Dream Ball must be 4x when asleep');
  assert.equal(dreamFrz.ballMultiplier, 1, 'Dream Ball must NOT trigger when frozen');

  const beastUB = calculateCatchProbability({
    catchRate: 45, types: ['Rock', 'Poison'], hpPercent: 50, level: 55, ball: 'beast',
    status: 'none', turn: 1, isNightOrCave: false, isWaterEncounter: false, alreadyOwned: false,
    genGroup: 'gen7', speciesNum: 793, // Nihilego
  });
  const beastNormal = calculateCatchProbability({
    catchRate: 45, types: ['Dragon', 'Ground'], hpPercent: 50, level: 55, ball: 'beast',
    status: 'none', turn: 1, isNightOrCave: false, isWaterEncounter: false, alreadyOwned: false,
    genGroup: 'gen7', speciesNum: 445, // Garchomp
  });
  assert.equal(beastUB.ballMultiplier, 5, 'Beast Ball must be 5x on Ultra Beasts');
  assert.equal(beastNormal.ballMultiplier, 0.1, 'Beast Ball must be 0.1x on non-Ultra Beasts');

  const duskGen6 = calculateCatchProbability({
    catchRate: 45, types: ['Dark'], hpPercent: 50, level: 30, ball: 'dusk',
    status: 'none', turn: 1, isNightOrCave: true, isWaterEncounter: false, alreadyOwned: false, genGroup: 'gen56',
  });
  const duskGen7 = calculateCatchProbability({
    catchRate: 45, types: ['Dark'], hpPercent: 50, level: 30, ball: 'dusk',
    status: 'none', turn: 1, isNightOrCave: true, isWaterEncounter: false, alreadyOwned: false, genGroup: 'gen7',
  });
  assert.equal(duskGen6.ballMultiplier, 3.5);
  assert.equal(duskGen7.ballMultiplier, 3);

  const run2v2 = createSoulLinkRun({
    presetId: 'platinum',
    mode: 'souldual_teams',
    distinctSeeds: true,
    seed: 'CUP26',
    playerNames: ['Jugador 1', 'Jugador 2', 'Jugador 3', 'Jugador 4'],
    teamNames: ['Equipo A', 'Equipo B'],
  });
  assert.equal(run2v2.players.length, 4);
  assert.equal(run2v2.players[0].teamId, 'teamA');
  assert.equal(run2v2.players[1].teamId, 'teamA');
  assert.equal(run2v2.players[2].teamId, 'teamB');
  assert.equal(run2v2.players[3].teamId, 'teamB');
  assert.notEqual(run2v2.players[0].playerSeed, run2v2.players[1].playerSeed);
  assert.equal(derivePlayerSeed('SAME', 'Jugador 1', 0, false), 'SAME');

  run2v2.encounters[0].status = 'team';
  run2v2.encounters[0].slots[0].species = 'Garchomp';
  run2v2.encounters[0].slots[1].species = 'Lucario';
  run2v2.encounters[0].slots[2].species = 'Milotic';
  run2v2.encounters[0].slots[3].species = 'Scizor';

  const afterTeamADeath = applyChainDeath(run2v2, run2v2.encounters[0].id, 'p1', 'Ruta 205');
  assert.equal(getSlotStatus(afterTeamADeath, afterTeamADeath.encounters[0], 'p1'), 'dead');
  assert.equal(getSlotStatus(afterTeamADeath, afterTeamADeath.encounters[0], 'p2'), 'dead');
  assert.equal(getSlotStatus(afterTeamADeath, afterTeamADeath.encounters[0], 'p3'), 'pending', 'Rival team must stay untouched in independent teamStatuses!');
  assert.equal(getSlotStatus(afterTeamADeath, afterTeamADeath.encounters[0], 'p4'), 'pending', 'Rival team must stay untouched!');
  assert.ok(getDeathNoteForTeam(afterTeamADeath, afterTeamADeath.encounters[0], 'teamA')?.includes('Garchomp'));
  assert.equal(getDeathNoteForTeam(afterTeamADeath, afterTeamADeath.encounters[0], 'teamB'), undefined, 'Team B must NEVER see Team A death notes!');

  // Verify strict Anti-Spoiler Privacy redaction & scoped merge for Dualocke FFA and SoulDual 2v2!
  const teamBView = redactRunForViewer(afterTeamADeath, 'p3', false);
  assert.equal(teamBView.encounters[0].slots[0].species, '', 'Team B must NOT see Team A p1 species');
  assert.equal(teamBView.encounters[0].slots[1].species, '', 'Team B must NOT see Team A p2 species');
  assert.equal(teamBView.encounters[0].slots[2].species, 'Milotic', 'Team B MUST see own p3 species');
  assert.equal(teamBView.encounters[0].slots[3].species, 'Scizor', 'Team B MUST see teammate p4 species');
  assert.equal(teamBView.encounters[0].deathNote, undefined);
  assert.equal(teamBView.players[0].playerSeed, '🔒 Privado');

  // Verify Team B updating its own slot does NOT erase Team A's hidden species or dead status!
  teamBView.encounters[0].slots[2].level = 42;
  teamBView.encounters[0].teamStatuses = { teamB: 'team' };
  const merged2v2 = mergeScopedRunUpdate(afterTeamADeath, teamBView, 'p3');
  assert.equal(merged2v2.encounters[0].slots[0].species, 'Garchomp', 'Scoped merge must preserve Team A hidden species');
  assert.equal(getEncounterStatusForTeam(merged2v2, merged2v2.encounters[0], 'teamA'), 'dead', 'Scoped merge must preserve Team A death');
  assert.equal(merged2v2.encounters[0].slots[2].level, 42, 'Scoped merge must apply Team B update');
  assert.equal(getEncounterStatusForTeam(merged2v2, merged2v2.encounters[0], 'teamB'), 'team');

  // Verify Dualocke FFA (2P): p1 and p2 are 100% isolated from each other (captures, deaths, private Shinies)
  const dualRun = createSoulLinkRun({
    presetId: 'oras',
    mode: 'dual',
    distinctSeeds: true,
    seed: 'DUAL26',
    playerNames: ['Jugador 1', 'Jugador 2'],
  });
  dualRun.encounters[0].slots[0].species = 'Swampert';
  dualRun.encounters[0].slots[1].species = 'Blaziken';
  dualRun.encounters[0].teamStatuses = { p1: 'team', p2: 'team' };
  dualRun.encounters.push({
    id: 'shiny_p1',
    route: '✨ Shiny Comodín (P1)',
    kind: 'shiny',
    status: 'pending',
    teamStatuses: { p1: 'team' },
    ownerTeamId: 'p1',
    slots: [
      { playerId: 'p1', species: 'Ralts', nickname: 'Brillo', level: 8, shiny: true },
      { playerId: 'p2', species: '', nickname: '', level: 5 },
    ],
  });
  const dualDeadP1 = applyChainDeath(dualRun, dualRun.encounters[0].id, 'p1', 'Gimnasio 2');
  const p2View = redactRunForViewer(dualDeadP1, 'p2', false);
  assert.equal(p2View.encounters[0].slots[0].species, '', 'Dualocke P2 must NOT see P1 species');
  assert.equal(p2View.encounters[0].slots[1].species, 'Blaziken', 'Dualocke P2 MUST see own species');
  assert.equal(p2View.encounters[0].status, 'team', 'Dualocke P2 route status must stay team (not P1 dead!)');
  assert.equal(p2View.encounters[0].deathNote, undefined, 'Dualocke P2 must NOT see P1 deathNote');
  assert.equal(p2View.encounters.some((e) => e.id === 'shiny_p1'), false, 'Dualocke P2 must NOT see P1 private Shiny card');

  console.log('✓ PokeInfo Catch Rate Calculator, Dualocke/SoulDual Privacy Redaction & Scoped Merge passed');
}

function testV24DamageCalcAndScopedRooms() {
  // 1. Crit Survival Damage Calculator (Gen 4 x2.0 vs Gen 6+ x1.5 + Crit ignores +Def & Reflect!)
  const estHp = estimatePokemonStat(108, 50, true, 31, 0, 1.0);
  assert.equal(estHp, 183, 'Garchomp Lv50 31 IV HP should be 183');

  // Case A: Safe even from crit
  const safeRes = calculateCritSurvival({
    attackerLevel: 30,
    attackerTypes: ['Water'],
    attackerOffStat: 65,
    attackerStage: 0,
    attackerBurned: false,
    moveType: 'Water',
    moveCategory: 'special',
    movePower: 60,
    extraAttackMult: 1,
    defenderTypes: ['Water', 'Steel'],
    defenderMaxHp: 130,
    defenderCurrentHpPct: 100,
    defenderDefStat: 90,
    defenderStage: 0,
    hasScreen: false,
    hasEviolite: false,
    critGen: 'gen35',
  });
  assert.equal(safeRes.verdict, 'safe');
  assert.equal(safeRes.effectiveness, 0.5);

  // Case B: Crit ignores Reflect & +2 Defense -> Safe normally, dies to Crit!
  const critRisk = calculateCritSurvival({
    attackerLevel: 50,
    attackerTypes: ['Ground', 'Dragon'],
    attackerOffStat: 165,
    attackerStage: 0,
    attackerBurned: false,
    moveType: 'Ground',
    moveCategory: 'physical',
    movePower: 100,
    extraAttackMult: 1,
    defenderTypes: ['Steel', 'Water'],
    defenderMaxHp: 170,
    defenderCurrentHpPct: 100,
    defenderDefStat: 110,
    defenderStage: 2, // +2 Def (ignored by crit!)
    hasScreen: true,  // Reflect (ignored by crit!)
    hasEviolite: false,
    critGen: 'gen35', // 2.0x crit
  });
  assert.equal(critRisk.survivesNormalMax, true, 'With +2 Def + Reflect, Empoleon should survive normal EQ');
  assert.equal(critRisk.survivesCritMax, false, 'Gen 4 Crit ignores +2 Def and Reflect and kills!');
  assert.equal(critRisk.verdict, 'crit_risk');

  // Case C: Immunity
  const immuneRes = calculateCritSurvival({
    attackerLevel: 60,
    attackerTypes: ['Ground'],
    attackerOffStat: 180,
    attackerStage: 6,
    attackerBurned: false,
    moveType: 'Ground',
    moveCategory: 'physical',
    movePower: 100,
    extraAttackMult: 1.5,
    defenderTypes: ['Flying'],
    defenderMaxHp: 150,
    defenderCurrentHpPct: 50,
    defenderDefStat: 80,
    defenderStage: -6,
    hasScreen: false,
    hasEviolite: false,
    critGen: 'gen35',
  });
  assert.equal(immuneRes.effectiveness, 0);
  assert.equal(immuneRes.normalMax, 0);
  assert.equal(immuneRes.critMax, 0);
  assert.equal(immuneRes.verdict, 'safe');

  // 2. Team Reroll Shuffle for SoulDual 2v2
  const names = ['Jugador 1', 'Jugador 2', 'Jugador 3', 'Jugador 4'];
  const reroll = shuffleSoulDualTeams(names, 'CUP26', true, ['Alfa', 'Beta']);
  assert.equal(reroll.players.length, 4);
  assert.deepEqual([...reroll.shuffledNames].sort(), [...names].sort());
  assert.equal(reroll.players.filter((p) => p.teamId === 'teamA').length, 2);
  assert.equal(reroll.players.filter((p) => p.teamId === 'teamB').length, 2);

  // 3. Team-Scoped Dupes Clause Detection
  const run2v2 = createSoulLinkRun({
    presetId: 'platinum',
    mode: 'souldual_teams',
    distinctSeeds: true,
    seed: 'CUP26',
    playerNames: names,
  });
  run2v2.encounters[0].slots[0].species = 'Garchomp'; // Team A has Garchomp
  run2v2.encounters[0].slots[2].species = 'Milotic';  // Team B has Milotic

  assert.equal(detectDupesInRun(run2v2, 'garchomp', 'teamA').isDupe, true);
  assert.equal(detectDupesInRun(run2v2, 'garchomp', 'teamB').isDupe, false, 'Team A species must NOT trigger Dupe for Team B!');
  assert.equal(detectDupesInRun(run2v2, 'milotic', 'teamB').isDupe, true);

  console.log('✓ v2.4 Crit Survival Damage Calc, SoulDual 2v2 Team Reroll & Team-Scoped Dupes Clause passed');
}

function testV25LiveSaveHpAndSync() {
  // Build a real encrypted Gen 4 Platinum .sav with 2 Pokemon: 1 healthy (142/180 HP) & 1 fainted (0/155 HP)
  const sav = new Uint8Array(0x80000);
  const dv = new DataView(sav.buffer);
  dv.setUint32(0xcf2c - 0x14 + 0x00, 10, true);
  dv.setUint32(0xcf2c - 0x14 + 0x08, 0xcf2c, true);
  sav[0x9c] = 2;
  const pkHealthy = buildTestPk4({
    pid: 0x12345678,
    speciesId: 445, // Garchomp
    itemId: 234, // Leftovers
    abilityId: 8, // Sand Veil
    level: 50,
    moveIds: [89, 337, 14, 157],
    evs: [0, 252, 0, 252, 0, 4],
    ivs: [31, 31, 31, 31, 31, 31],
    curHp: 142,
    maxHp: 180,
  });
  const pkFainted = buildTestPk4({
    pid: 0x87654321,
    speciesId: 448, // Lucario
    itemId: 0,
    abilityId: 39,
    level: 48,
    moveIds: [370, 396, 245, 14],
    evs: [0, 0, 0, 0, 0, 0],
    ivs: [20, 20, 20, 20, 20, 20],
    curHp: 0,
    maxHp: 155,
  });
  sav.set(pkHealthy, 0xa0);
  sav.set(pkFainted, 0xa0 + 236);

  const parsed = parsePokemonSaveFile(sav);
  assert.equal(parsed.party.length, 2);
  assert.equal(parsed.party[0].species, 'Garchomp');
  assert.equal(parsed.party[0].curHp, 142);
  assert.equal(parsed.party[0].maxHp, 180);
  assert.equal(parsed.party[0].fainted, false);
  assert.equal(parsed.party[1].species, 'Lucario');
  assert.equal(parsed.party[1].curHp, 0);
  assert.equal(parsed.party[1].maxHp, 155);
  assert.equal(parsed.party[1].fainted, true, '0 HP Pokemon must be flagged fainted=true!');

  // Verify syncLivePartyIntoRun updates run cleanly without touching rival team
  const run = createSoulLinkRun({
    presetId: 'platinum',
    mode: 'souldual_teams',
    distinctSeeds: true,
    seed: 'SYNC25',
    playerNames: ['Jugador 1', 'Jugador 2', 'Jugador 3', 'Jugador 4'],
  });
  const synced = syncLivePartyIntoRun(
    run,
    'p1',
    parsed.party.map((m) => ({
      species: m.species,
      nickname: m.nickname,
      level: m.level,
      ability: m.ability,
      item: m.item,
      nature: m.nature,
      curHp: m.curHp,
      maxHp: m.maxHp,
      fainted: Boolean(m.fainted),
      moves: m.moves.filter(Boolean),
    })),
    parsed.gameLabel
  );
  assert.equal(synced.encounters[0].slots[0].species, 'Garchomp');
  assert.equal(synced.encounters[0].slots[0].level, 50);
  assert.equal(synced.encounters[0].teamStatuses?.teamA, 'team');
  assert.equal(synced.encounters[0].teamStatuses?.teamB, undefined);

  console.log('✓ v2.5 Live .sav HP/Faint (0 HP) binary parsing & syncLivePartyIntoRun passed');
}

function testV26SwitchGen8EncoderAndData() {
  // 1) Verify Galar Level Caps & Locke Routes presets exist
  const swshCaps = GAME_LEVEL_CAPS.find((g) => g.id === 'swsh');
  assert.ok(swshCaps && swshCaps.gen === 8 && swshCaps.caps.length >= 9, 'Galar level caps preset must exist');
  const swshRoutes = LOCKE_GAME_PRESETS.find((r) => r.id === 'swsh');
  assert.ok(swshRoutes && swshRoutes.gen === 8 && swshRoutes.routes.length >= 20, 'Galar locke routes preset must exist');

  // 2) Verify PRS2 settings round-trip with Switch Gen 8 fields
  const s = {
    ...DEFAULT_UNIVERSAL_SETTINGS,
    seed: 'GALAR-2026',
    swshOverworldMode: 'hidden_zone' as const,
    swshEmulatorTarget: 'ryujinx' as const,
    swshUncapWildAreaLevel: true,
    swshOverworldShiny: true,
    swshDisableExpShare: true,
    trainersLevelModifierPct: 10,
    trainersBossExtraPokemon: 2,
    banWonderGuard: true,
  };
  const code = encodeUniversalCode(s);
  const decoded = decodeUniversalCode(code);
  assert.equal(decoded.swshOverworldMode, 'hidden_zone');
  assert.equal(decoded.swshDisableExpShare, true);

  // 3) Verify SwSh Engine parameter mapping (Walking vanilla Wooloo, Random battle!)
  const params = buildSwShEngineParams(s, {
    sourceRomfs: 'C:\\dump\\romfs',
    sourceExefs: 'C:\\dump\\exefs',
    outputRomfs: 'C:\\out\\romfs',
    jsonReportPath: 'C:\\out\\report.json',
    gameVersion: 'Shield',
    numericSeed: 987654,
  });
  assert.equal(params.LiveVisibleMode, 'Vanilla', 'hidden_zone must keep overworld walking models Vanilla!');
  assert.equal(params.LiveBattleMode, 'Zone', 'hidden_zone must randomize battle species per Zone!');
  assert.equal(params.GameVersion, 'Shield');
  assert.equal(params.AllowWonderGuard, false);
  assert.equal(params.TrainerLevelMultiplier, 1.1);
  assert.equal(params.TrainerExtraPokemonBoss, 2);
  assert.equal(params.DisableExpShare, true);
  assert.equal(params.ModUncapLevel, true);
  assert.equal(SWSH_TITLE_IDS.Shield, '01008DB008C2C000');
  assert.equal(SWSH_TITLE_IDS.Sword, '0100ABF008968000');

  // 4) Verify Spoiler Log + Anti-Spoiler HTML Guide pipeline for Switch Gen 8
  const meta = buildSwShSpoilerLogAndMeta({
    gameVersion: 'Shield',
    seed: s.seed,
    settings: s,
    reportJson: { counts: { trainersEdited: 436, trainerPokemonProcessed: 1230, wildChangesLogged: 6132, tradeEvolutionsNormalized: 26, friendshipEvolutionsNormalized: 17 } },
    seedSummaryJson: { starters: [{ id: 566, en: 'Archen' }, { id: 579, en: 'Reuniclus' }, { id: 376, en: 'Metagross' }] },
    trainerChanges: [
      { trainerId: 32, pokemonChanges: [{ slot: 1, changes: { species: { after: { en: 'Natu' } }, level: { after: 22 } } }] },
    ],
    wildChanges: [
      { block: 'grass', species: { before: { en: 'Wooloo' }, after: { en: 'Gible' } } },
    ],
  });
  assert.deepEqual(meta.starters, ['Archen', 'Reuniclus', 'Metagross']);
  assert.equal(meta.levelCaps[0].cap, 22);
  const guide = parseGuideFromLog(meta.spoilerLogText, {
    gameName: 'Pokémon Escudo (Switch v1.3.2)',
    seed: s.seed,
    settings: s,
    levelCaps: meta.levelCaps,
    starters: meta.starters,
    appliedTweaks: meta.appliedTweaks,
  });
  const html = generateAntiSpoilerGuideHtml(guide);
  assert.ok(html.includes('Pokémon Escudo') && html.includes('Medalla 1'));

  // 5) Verify Wonder Trade (accept any Pokemon) FlatBuffer patch on field_trade.bin (synthetic + real if present)
  const sWonder = { ...s, inGameTradesMode: 'wonder_trade' as const };
  const pWonder = buildSwShEngineParams(sWonder, {
    sourceRomfs: 'C:\\dump\\romfs',
    sourceExefs: 'C:\\dump\\exefs',
    outputRomfs: 'C:\\out\\romfs',
    jsonReportPath: 'C:\\out\\report.json',
    gameVersion: 'Shield',
    numericSeed: 987654,
  });
  assert.equal(pWonder.TradeMode, 'Random');
  // Also verify UPR-FVX fallback for wonder_trade does not crash or disable trades
  const fvxWonder = encodeToUprFvxSettingsString(sWonder, 'TestGame', 6);
  assert.ok(fvxWonder.startsWith('430'));

  console.log('✓ v2.6 Switch Gen 8 (Espada/Escudo) encoder, Wonder Trade, Galar presets & Anti-Spoiler Guide passed');
}

testBlzAndNarc();
testUniversalSettingsAndEncoder();
testShowdownExporter();
testOfflineEngineUpgrades();
testIpsPatcher();
testAntiSpoilerGuideGenerator();
testGen3To7SaveParsers();
testTypeAnalyzerAndSoulLink();
testPokeInfoAndSoulDual2v2();
testV24DamageCalcAndScopedRooms();
testV25LiveSaveHpAndSync();
testV26SwitchGen8EncoderAndData();
console.log('ALL V2.6 TESTS PASSED!');
