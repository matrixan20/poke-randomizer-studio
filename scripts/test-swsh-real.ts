// End-to-end integration test against the real local Pokémon Shield v1.3.2 dump & Ryujinx save
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { discoverSwitchDumps, inspectSwitchDump, runSwShRandomizeForSeed } from '../server/swshRunner';
import { parsePokemonSaveFile } from '../src/core/universal/saveParser';
import { DEFAULT_UNIVERSAL_SETTINGS } from '../src/core/universal/settings';

const ROOT = path.resolve(process.cwd());
const SWSH_ENGINE_DIR = path.join(ROOT, 'engine', 'swsh-engine');
const TMP_TEST_DIR = path.join(ROOT, 'engine', 'test_out', 'swsh_e2e');

function sha256File(p: string): string {
  return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
}

async function main() {
  console.log('=== [1/3] Auto-discovering Switch Sword/Shield dumps on PC ===');
  const dumps = discoverSwitchDumps(ROOT);
  assert.ok(dumps.length >= 1, 'Expected at least 1 Switch dump discovered on PC');
  const shield = dumps.find((d) => d.gameVersion === 'Shield') || dumps[0];
  console.log(`  Found: ${shield.gameName} | TitleID=${shield.titleId} | v1.3.2=${shield.isV132} | Path=${shield.rootPath}`);
  assert.equal(shield.gameVersion, 'Shield');
  assert.equal(shield.titleId, '01008DB008C2C000');
  assert.equal(shield.isV132, true);
  assert.equal(shield.valid, true);

  const inspected = inspectSwitchDump(shield.rootPath);
  assert.ok(inspected && inspected.valid && inspected.titleId === '01008DB008C2C000');

  console.log('\n=== [2/3] Testing Real Ryujinx Gen 8 SwSh Save File (SwishCrypto SCBlock + PK8) ===');
  const ryuSavePath = path.join(process.env.APPDATA || '', 'Ryujinx', 'bis', 'user', 'save', '0000000000000003', '0', 'main');
  if (fs.existsSync(ryuSavePath)) {
    const parsed = parsePokemonSaveFile(new Uint8Array(fs.readFileSync(ryuSavePath)));
    assert.equal(parsed.generation, 8);
    assert.ok(parsed.party.length > 0, 'Expected non-empty party from Ryujinx SwSh save');
    console.log(
      `  ✓ Parsed ${parsed.gameLabel}: ${parsed.party.map((m) => `${m.species} Lv.${m.level} (${m.curHp}/${m.maxHp} HP)`).join(', ')}`
    );
  } else {
    console.log('  (Skipped: Ryujinx save path not present)');
  }

  console.log('\n=== [3/3] Running Full Switch Randomizer Pipeline (Walking Vanilla + Random Battle) ===');
  if (fs.existsSync(TMP_TEST_DIR)) fs.rmSync(TMP_TEST_DIR, { recursive: true, force: true });
  fs.mkdirSync(TMP_TEST_DIR, { recursive: true });

  const settings = {
    ...DEFAULT_UNIVERSAL_SETTINGS,
    seed: 'E2E-SHIELD-2026',
    swshOverworldMode: 'hidden_zone' as const,
    swshEmulatorTarget: 'ryujinx' as const,
    swshAutoInstallRyujinx: false,
    trainersLevelModifierPct: 5,
    trainersBossExtraPokemon: 1,
    banWonderGuard: true,
    evosRemoveImpossible: true,
  };

  const res = await runSwShRandomizeForSeed({
    swshEngineDir: SWSH_ENGINE_DIR,
    tmpRoot: TMP_TEST_DIR,
    dump: shield,
    settings,
    allowAutoInstallRyujinx: false,
  });

  console.log(`  ✓ Completed in ${(res.elapsedMs / 1000).toFixed(1)}s | Zip: ${res.romFileName} (${(res.sizeBytes / 1024 / 1024).toFixed(2)} MB)`);
  console.log(`  ✓ Starters: ${res.starters.join(', ')}`);
  console.log(`  ✓ Galar Caps: ${res.levelCaps.map((c) => `${c.leader}=${c.cap}`).join(' | ')}`);

  assert.ok(fs.existsSync(res.romPath) && res.sizeBytes > 100_000, 'Output .zip must exist and be >100 KB');
  assert.ok(fs.existsSync(res.logPath), 'Spoiler log .txt must exist');
  assert.ok(fs.existsSync(res.guidePath), 'Anti-Spoiler HTML guide must exist');
  assert.equal(res.starters.length, 3, 'Must report 3 randomized starters');
  assert.equal(res.levelCaps.length, 9, 'Must report 9 Galar Gym/Champion level caps');

  // Unzip and verify exact Shield TitleID ExLaunch binaries + config.toml!
  const verifyDir = path.join(TMP_TEST_DIR, 'unzipped');
  execFileSync('powershell.exe', [
    '-NoProfile',
    '-Command',
    `Expand-Archive -Path '${res.romPath.replace(/'/g, "''")}' -DestinationPath '${verifyDir.replace(/'/g, "''")}' -Force`,
  ]);

  const modSubsdk = path.join(verifyDir, res.switchModName, 'exefs', 'subsdk9');
  const modNpdm = path.join(verifyDir, res.switchModName, 'exefs', 'main.npdm');
  const modConfig = path.join(verifyDir, 'sdcard', 'config', 'swsh-mods-exl', 'config.toml');
  const modReadme = path.join(verifyDir, 'LEEME_INSTALACION_SWITCH.txt');

  assert.ok(fs.existsSync(modSubsdk), 'exefs/subsdk9 missing in zip');
  assert.ok(fs.existsSync(modNpdm), 'exefs/main.npdm missing in zip');
  assert.ok(fs.existsSync(modConfig), 'sdcard/config/swsh-mods-exl/config.toml missing in zip');
  assert.ok(fs.existsSync(modReadme), 'LEEME_INSTALACION_SWITCH.txt missing in zip');

  // Verify byte-exact match against Shield (01008DB008C2C000) Ryujinx ExLaunch payloads!
  const expectedSubsdk = path.join(SWSH_ENGINE_DIR, 'assets', 'exlaunch', '01008DB008C2C000', 'subsdk9_ryujinx');
  const expectedNpdm = path.join(SWSH_ENGINE_DIR, 'assets', 'exlaunch', '01008DB008C2C000', 'main.npdm_ryujinx');
  assert.equal(sha256File(modSubsdk), sha256File(expectedSubsdk), 'subsdk9 MUST match Shield (01008DB008C2C000) Ryujinx build!');
  assert.equal(sha256File(modNpdm), sha256File(expectedNpdm), 'main.npdm MUST match Shield (01008DB008C2C000) Ryujinx build!');

  // Verify config.toml enforces Walking Vanilla + Random Battle!
  const cfgText = fs.readFileSync(modConfig, 'utf8');
  assert.ok(/visible_mode\s*=\s*"vanilla"/i.test(cfgText), 'config.toml must have visible_mode = "vanilla"');
  assert.ok(/battle_mode\s*=\s*"zone"/i.test(cfgText), 'config.toml must have battle_mode = "zone"');

  console.log('  ✓ Verified Shield (01008DB008C2C000) ExLaunch subsdk9 & main.npdm SHA-256 exact match!');
  console.log('  ✓ Verified config.toml: visible_mode = "vanilla" & battle_mode = "zone"!');
  console.log('\nALL REAL SWITCH SHIELD v1.3.2 END-TO-END TESTS PASSED!');
}

main().catch((err) => {
  console.error('E2E TEST FAILED:', err);
  process.exit(1);
});
