// Curated catalog of compatible enhancement / QoL / Visual / Expansion mods across Gen 3–8
// Automatically filtered by the game loaded in Step 1!

export interface ModEntry {
  id: string;
  name: string;
  gen: string;
  gameIds: string[]; // matches DetectedRom.levelCapPresetId ('oras', 'usum', 'platinum', 'hgss', 'bw2', 'emerald', 'swsh', etc.)
  baseGame: string;
  format: '.xdelta' | '.bps' | '.ips' | 'LayeredFS (3DS)' | 'Switch Mod';
  features: string[];
  randomizerCompatible: 'Completa' | 'Parcial' | 'Trae Randomizer propio';
  installSteps: string[];
  withRandomizerNote: string;
  officialUrl: string;
}

export const CURATED_MODS: ModEntry[] = [
  // GEN 6 — 3DS (ORAS)
  {
    id: 'oras-no-outlines-60fps',
    name: 'ORAS — Sin Bordes Negros + 60 FPS (Cheat/Patch Citra & Azahar)',
    gen: 'Gen 6 · 3DS',
    gameIds: ['oras'],
    baseGame: 'Pokémon Rubí Omega / Zafiro Alfa (3DS)',
    format: 'LayeredFS (3DS)',
    features: ['Quita los contornos negros (look HD limpio)', 'FPS desbloqueados en combates y exploración', '100% compatible con cualquier Randomizer'],
    randomizerCompatible: 'Completa',
    installSteps: [
      'En Citra/Azahar haz clic derecho sobre Zafiro Alfa / Rubí Omega → Propiedades → Trucos (Cheats) o Abrir ubicación de mods.',
      'Activa el parche visual/cheat: NO toca datos de Pokémon ni entrenadores, así que convive perfecto con el .zip randomizado.',
    ],
    withRandomizerNote: 'Solo descomprime nuestro .zip randomizado en "Abrir ubicación de mods" y activa este mod visual aparte.',
    officialUrl: 'https://gbatemp.net/threads/release-no-outlines-patch-for-oras.451753/',
  },
  {
    id: 'rising-ruby',
    name: 'Rising Ruby & Sinking Sapphire (Drayano)',
    gen: 'Gen 6 · 3DS',
    gameIds: ['oras'],
    baseGame: 'Pokémon Rubí Omega / Zafiro Alfa (3DS)',
    format: 'LayeredFS (3DS)',
    features: ['721 Pokémon capturables', 'Jefes con equipos completos y más Megaevoluciones', 'Curva de nivel mejorada y objetos útiles desde temprano'],
    randomizerCompatible: 'Parcial',
    installSteps: [
      'Descarga el pack oficial de Drayano (contiene una carpeta romfs/ o .cia reconstruido).',
      'Si quieres jugarlo SIN randomizar: copia su romfs/ en "Abrir ubicación de mods" de Citra/Azahar.',
      'Si quieres randomizarlo en grupo: reconstruye primero el .3ds/.cxi con Rising Ruby y luego cárgalo en el Paso 1 del Randomizer.',
    ],
    withRandomizerNote: 'Si solo quieres randomizar Zafiro Alfa normal en grupo, NO necesitas descargar este mod: basta con el .zip que genera nuestro Randomizer.',
    officialUrl: 'https://projectpokemon.org/home/forums/topic/34517-pok%C3%A9mon-rising-ruby-and-sinking-sapphire/',
  },

  // GEN 7 — 3DS (USUM)
  {
    id: 'photonic-sun',
    name: 'Photonic Sun & Prismatic Moon',
    gen: 'Gen 7 · 3DS',
    gameIds: ['usum'],
    baseGame: 'Pokémon Ultrasol / Ultraluna (3DS)',
    format: 'LayeredFS (3DS)',
    features: ['807 Pokémon capturables', 'Jefes con Megas y Cristales Z', 'Tiendas mejoradas y balance competitivo'],
    randomizerCompatible: 'Parcial',
    installSteps: [
      'Descarga el pack oficial (LayeredFS romfs/).',
      'Para jugarlo directo en Citra/Azahar: clic derecho en el juego → Abrir ubicación de mods → copia romfs/.',
      'Para randomizarlo en grupo: usa primero el .3ds/.cxi parcheado y luego pásalo por Paso 1.',
    ],
    withRandomizerNote: 'Para un Dual/SoulLink randomizado normal de Ultrasol, basta con el .zip LayeredFS que genera nuestro Randomizer.',
    officialUrl: 'https://projectpokemon.org/home/forums/topic/41174-pok%C3%A9mon-photonic-sun-and-prismatic-moon/',
  },

  // GEN 8 — SWITCH (SwSh)
  {
    id: 'swsh-exlaunch-randomizer',
    name: 'ExLaunch Blind Overworld (Incluido Automáticamente)',
    gen: 'Gen 8 · Switch',
    gameIds: ['swsh'],
    baseGame: 'Pokémon Espada / Escudo v1.3.2 (Switch)',
    format: 'Switch Mod',
    features: ['Pokémon caminantes vanilla + combate aleatorio por zona', '23 NPCs de Intercambio Prodigioso', 'Instalación automática en Ryujinx con 1 clic'],
    randomizerCompatible: 'Completa',
    installSteps: [
      'NO tienes que descargar nada extra: ya viene integrado en el motor Gen 8 de esta app.',
      'Solo selecciona tu dump v1.3.2 en Paso 1 y el programa genera el .zip listo para Ryujinx (romfs + exefs).',
    ],
    withRandomizerNote: 'Se empaqueta solo al randomizar Espada/Escudo para toda la sala.',
    officialUrl: 'https://github.com/matrixan20/poke-randomizer-studio',
  },

  // GEN 4 — NDS (Platinum / HGSS)
  {
    id: 'following-renegade-platinum',
    name: 'Following Renegade Platinum (Español)',
    gen: 'Gen 4 · NDS',
    gameIds: ['platinum', 'renegade_platinum'],
    baseGame: 'Pokémon Platino (USA 3541)',
    format: '.xdelta',
    features: ['Pokémon te siguen fuera de la Poké Ball', '493 Pokémon capturables', 'Tipo Hada', '60 FPS / QoL', 'Traducción completa al Español'],
    randomizerCompatible: 'Completa',
    installSteps: [
      'Descarga el archivo .xdelta oficial desde el enlace de abajo.',
      'Sube tu ROM limpia de Platino (USA 3541) + ese .xdelta en el Parcheador de arriba.',
      'Descarga la ROM parcheada y úsala directo en melonDS (o randomízala con el motor Offline DS).',
    ],
    withRandomizerNote: 'UPR-FVX pide Platino USA limpio; para randomizar Following Renegade Platinum usa el modo Offline DS.',
    officialUrl: 'https://github.com/christt105/PokemonFollowingRenegadePlatinumTranslation/releases',
  },
  {
    id: 'sacred-gold-storm-silver',
    name: 'Sacred Gold & Storm Silver (Drayano)',
    gen: 'Gen 4 · NDS',
    gameIds: ['hgss'],
    baseGame: 'Pokémon HeartGold / SoulSilver (USA)',
    format: '.xdelta',
    features: ['Pokémon te siguen (nativo HGSS)', '493 Pokémon', 'Jefes mejorados', 'Sin evoluciones por intercambio'],
    randomizerCompatible: 'Parcial',
    installSteps: [
      'Descarga el parche .xdelta oficial.',
      'Aplícalo sobre HeartGold/SoulSilver USA limpio usando el Parcheador de arriba.',
    ],
    withRandomizerNote: 'Si vas a randomizar HGSS con UPR-FVX en grupo, usa la ROM base limpia de HeartGold/SoulSilver para máxima estabilidad.',
    officialUrl: 'https://projectpokemon.org',
  },

  // GEN 5 — NDS (BW2)
  {
    id: 'boundless-black-2',
    name: 'Pokémon Boundless Black 2',
    gen: 'Gen 5 · NDS',
    gameIds: ['bw2'],
    baseGame: 'Pokémon Black 2 (USA)',
    format: '.xdelta',
    features: ['Todos los 1,025 Pokémon (Gen 1–9)', 'Megaevoluciones', 'Johto como 2da región', 'Mentas y objetos modernos'],
    randomizerCompatible: 'Trae Randomizer propio',
    installSteps: [
      'Descarga el parche .xdelta oficial y aplícalo sobre Black 2 USA en el Parcheador de arriba.',
    ],
    withRandomizerNote: 'Trae su propio randomizer integrado en la ROM.',
    officialUrl: 'https://brockprojects.net/pokemon/boundless-black-2',
  },
  {
    id: 'blaze-black-2-redux',
    name: 'Blaze Black 2 / Volt White 2 Redux',
    gen: 'Gen 5 · NDS',
    gameIds: ['bw2'],
    baseGame: 'Pokémon Black 2 / White 2 (USA)',
    format: '.xdelta',
    features: ['Tipo Hada', '649 Pokémon balanceados', 'Modo Desafío desbloqueado', 'Mejoras QoL'],
    randomizerCompatible: 'Parcial',
    installSteps: [
      'Descarga el parche .xdelta oficial y aplícalo sobre Black 2 / White 2 USA arriba.',
    ],
    withRandomizerNote: 'Para randomizar BW2 con todas las funciones en grupo, usa Black 2 / White 2 USA limpio.',
    officialUrl: 'https://projectpokemon.org',
  },

  // GEN 3 — GBA
  {
    id: 'radical-red',
    name: 'Pokémon Radical Red (GBA)',
    gen: 'Gen 3 · GBA',
    gameIds: ['firered', 'emerald'],
    baseGame: 'Pokémon FireRed (USA 1.0)',
    format: '.bps',
    features: ['Gen 1–9 + Megas + Dinamax', 'Level Caps antitrampas nativos', 'Mentas, Cápsulas Habilidad y Recuerda-Movimientos portátil', 'Randomizer propio'],
    randomizerCompatible: 'Trae Randomizer propio',
    installSteps: [
      'Usa el parcheador oficial o sube tu FireRed USA 1.0 + .bps arriba.',
    ],
    withRandomizerNote: 'Incluye opciones de Randomizer dentro del propio juego al iniciar partida.',
    officialUrl: 'https://patch.radicalred.net/',
  },
  {
    id: 'unbound',
    name: 'Pokémon Unbound (GBA)',
    gen: 'Gen 3 · GBA',
    gameIds: ['firered', 'emerald'],
    baseGame: 'Pokémon FireRed (USA 1.0)',
    format: '.bps',
    features: ['Historia original', 'Gen 1–8 + Megas', 'Level Caps opcionales', 'Sistema de misiones y dificultades'],
    randomizerCompatible: 'Trae Randomizer propio',
    installSteps: [
      'Descarga el parche oficial y aplícalo sobre FireRed USA 1.0.',
    ],
    withRandomizerNote: 'Trae su propio modo Randomizer en las opciones de Nueva Partida.',
    officialUrl: 'https://www.pokecommunity.com/threads/pokemon-unbound-completed.382178/',
  },
];

export function getModsForGame(gameId: string | null | undefined): {
  matched: ModEntry[];
  others: ModEntry[];
} {
  if (!gameId) return { matched: [], others: CURATED_MODS };
  const norm = gameId.toLowerCase();
  const matched = CURATED_MODS.filter((m) => m.gameIds.includes(norm));
  const others = CURATED_MODS.filter((m) => !m.gameIds.includes(norm));
  return { matched, others };
}
