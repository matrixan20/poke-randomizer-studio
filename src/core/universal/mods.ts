// Curated catalog of verified official enhancement / QoL / Visual / Expansion mods across Gen 3–8
// Every link points directly to the creator's official page, GitHub repo, or official forum thread.
// Automatically filtered by the game loaded in Step 1!

export interface ModEntry {
  id: string;
  name: string;
  gen: string;
  gameIds: string[]; // matches DetectedRom.levelCapPresetId ('oras', 'xy', 'usum', 'platinum', 'hgss', 'bw2', 'emerald', 'swsh', etc.)
  baseGame: string;
  format: '.xdelta' | '.bps' | '.ips' | 'LayeredFS (3DS)' | 'Cheat Citra/Azahar' | 'Switch Mod';
  features: string[];
  randomizerCompatible: 'Completa' | 'Parcial' | 'Trae Randomizer propio';
  installSteps: string[];
  withRandomizerNote: string;
  officialUrl: string;
  sourceLabel: string;
}

export const CURATED_MODS: ModEntry[] = [
  // ============================================================================
  // GEN 6 & 7 — 3DS VISUAL / PERFORMANCE CHEATS (100% COMPATIBLE WITH RANDOMIZER)
  // ============================================================================
  {
    id: '3ds-no-outlines-cheats',
    name: '3DS — Sin Bordes Negros (No Outlines · ORAS / XY / USUM)',
    gen: 'Gen 6–7 · 3DS',
    gameIds: ['oras', 'xy', 'usum'],
    baseGame: 'Rubí Omega / Zafiro Alfa · X / Y · Ultrasol / Ultraluna',
    format: 'Cheat Citra/Azahar',
    features: ['Quita las líneas negras gruesas (look HD muy limpio)', 'NO modifica romfs ni datos de Pokémon', '100% compatible con cualquier Randomizer'],
    randomizerCompatible: 'Completa',
    installSteps: [
      'En Citra/Azahar haz clic derecho en el juego → Propiedades → Trucos (Cheats) → Añadir.',
      'Ejemplo ORAS v1.4: D3000000 00000000 / 0037A140 00000000 / 0037A144 00000000 / D2000000 00000000 (para v1.0 usa 00379EB4 y 00379EB8).',
      'En el repositorio oficial de abajo están todos los códigos verificados para XY, ORAS y USUM según tu versión.',
    ],
    withRandomizerNote: 'Convive perfecto con nuestro .zip LayeredFS randomizado porque actúa solo sobre el renderizado en memoria.',
    officialUrl: 'https://github.com/JourneyOver/CTRPF-AR-CHEAT-CODES',
    sourceLabel: 'GitHub Oficial (CTRPF Database)',
  },
  {
    id: '3ds-60fps-cheats',
    name: '3DS — Parche 60 FPS (Citra / Azahar · ORAS / XY / USUM)',
    gen: 'Gen 6–7 · 3DS',
    gameIds: ['oras', 'xy', 'usum'],
    baseGame: 'Rubí Omega / Zafiro Alfa · X / Y · Ultrasol / Ultraluna',
    format: 'Cheat Citra/Azahar',
    features: ['Desbloquea 60 FPS en exploración y combates', 'Animaciones mucho más fluidas en PC', '100% compatible con cualquier Randomizer'],
    randomizerCompatible: 'Completa',
    installSteps: [
      'Abre el repositorio oficial de abajo y busca el archivo de tu Title ID (ORAS / XY / USUM).',
      'En Citra/Azahar haz clic derecho en el juego → Propiedades → Trucos → pega el código de 60 FPS que corresponda a tu versión (v1.0 / v1.4 / v1.2).',
      'Activa la casilla y juega normal junto con el .zip randomizado.',
    ],
    withRandomizerNote: 'No toca datos del juego: puedes usarlo sin problemas en Dualocke o SoulLink randomizado.',
    officialUrl: 'https://github.com/Reshiban/60FPS-AR-CHEATS-3DS',
    sourceLabel: 'GitHub Oficial (Reshiban)',
  },

  // ============================================================================
  // GEN 6 — 3DS (ORAS / XY)
  // ============================================================================
  {
    id: 'rising-ruby',
    name: 'Rising Ruby & Sinking Sapphire (Drayano)',
    gen: 'Gen 6 · 3DS',
    gameIds: ['oras'],
    baseGame: 'Pokémon Rubí Omega / Zafiro Alfa v1.0 (3DS)',
    format: 'LayeredFS (3DS)',
    features: ['721 Pokémon capturables', 'Jefes con equipos completos y más Megaevoluciones', 'Curva de nivel mejorada y objetos útiles desde temprano'],
    randomizerCompatible: 'Parcial',
    installSteps: [
      'Entra al tema oficial de Drayano en ProjectPokémon (enlace oficial de abajo) para descargar el pack.',
      'Requiere ROM base v1.0 (sin actualización 1.4 instalada en Citra/Azahar).',
      'Para jugarlo SIN randomizar: copia su carpeta romfs/ en "Abrir ubicación de mods". Para randomizarlo, reconstruye el .3ds/.cxi primero y cárgalo en Paso 1.',
    ],
    withRandomizerNote: 'Si solo quieres randomizar Zafiro Alfa / Rubí Omega normal en grupo, NO necesitas este mod: basta con el .zip de nuestro Randomizer.',
    officialUrl: 'https://projectpokemon.org/home/forums/topic/38629-pok%C3%A9mon-rising-ruby-and-sinking-sapphire/',
    sourceLabel: 'ProjectPokémon Oficial (Drayano)',
  },
  {
    id: 'rutile-ruby-star-sapphire',
    name: 'Rutile Ruby & Star Sapphire (Dio Vento)',
    gen: 'Gen 6 · 3DS',
    gameIds: ['oras'],
    baseGame: 'Pokémon Rubí Omega / Zafiro Alfa (3DS)',
    format: 'LayeredFS (3DS)',
    features: ['Modo Desafío completo sin alterar tipos ni stats base', '721 Pokémon + evoluciones por intercambio eliminadas', 'Compatible con actualización v1.4 de ORAS'],
    randomizerCompatible: 'Parcial',
    installSteps: [
      'Descarga la versión oficial (Legit o Leveled) desde la web oficial de Dio Vento abajo.',
      'Descomprime romfs/ dentro de "Abrir ubicación de mods" en Citra/Azahar.',
      'Incluye documentación completa de rutas, líderes y evoluciones.',
    ],
    withRandomizerNote: 'Excelente opción si quieres un Hoenn 3DS difícil y balanceado sin randomizar (o randomizar sobre su .cxi reconstruido).',
    officialUrl: 'https://diovento.wordpress.com/rrss/',
    sourceLabel: 'Web Oficial (Dio Vento)',
  },
  {
    id: 'eternal-x-wilting-y',
    name: 'Eternal X & Wilting Y (Buffel Saft)',
    gen: 'Gen 6 · 3DS',
    gameIds: ['xy'],
    baseGame: 'Pokémon X / Y (3DS)',
    format: 'LayeredFS (3DS)',
    features: ['721 Pokémon capturables', 'Modo Rebalanced e Insanity opcionales', 'Habilidades ocultas y crianza rápida'],
    randomizerCompatible: 'Parcial',
    installSteps: [
      'Descarga el pack oficial desde el hilo de Buffel Saft en PokéCommunity abajo.',
      'Copia la carpeta romfs/ dentro de "Abrir ubicación de mods" en Citra/Azahar.',
    ],
    withRandomizerNote: 'Para randomizar X/Y normal en grupo usa la ROM limpia en el Paso 1.',
    officialUrl: 'https://www.pokecommunity.com/threads/362505/',
    sourceLabel: 'PokéCommunity Oficial (Buffel Saft)',
  },

  // ============================================================================
  // GEN 7 — 3DS (USUM)
  // ============================================================================
  {
    id: 'supernova-sun-penumbra-moon',
    name: 'Supernova Sun & Penumbra Moon (Dio Vento)',
    gen: 'Gen 7 · 3DS',
    gameIds: ['usum'],
    baseGame: 'Pokémon Ultrasol / Ultraluna (3DS)',
    format: 'LayeredFS (3DS)',
    features: ['807 Pokémon capturables en Alola', 'Jefes y Totems rediseñados con Megas y Cristales Z', 'Sin evoluciones por intercambio + guía completa'],
    randomizerCompatible: 'Parcial',
    installSteps: [
      'Descarga el pack oficial (LayeredFS) desde la web de Dio Vento abajo.',
      'En Citra/Azahar: clic derecho en Ultrasol/Ultraluna → Abrir ubicación de mods → pega romfs/.',
    ],
    withRandomizerNote: 'Considerado junto a Photonic Sun el mejor hack de Alola. Para Dual/SoulLink randomizado vanilla basta el .zip de Paso 1.',
    officialUrl: 'https://diovento.wordpress.com/snspum/',
    sourceLabel: 'Web Oficial (Dio Vento)',
  },
  {
    id: 'photonic-sun',
    name: 'Photonic Sun & Prismatic Moon (Buffel Saft)',
    gen: 'Gen 7 · 3DS',
    gameIds: ['usum'],
    baseGame: 'Pokémon Ultrasol / Ultraluna (3DS)',
    format: 'LayeredFS (3DS)',
    features: ['807 Pokémon capturables', 'Versión Standard o Rebalanced (buffs a Pokémon débiles)', 'Tiendas competitivas y movimientos huevo por nivel'],
    randomizerCompatible: 'Parcial',
    installSteps: [
      'Descarga el pack oficial desde el hilo de Buffel Saft en PokéCommunity abajo.',
      'Para jugarlo directo en Citra/Azahar: clic derecho → Abrir ubicación de mods → copia romfs/.',
      'Para randomizarlo en grupo: reconstruye primero el .3ds/.cxi parcheado y luego pásalo por Paso 1.',
    ],
    withRandomizerNote: 'Para un Dual/SoulLink randomizado normal de Ultrasol, basta con el .zip LayeredFS que genera nuestro Randomizer.',
    officialUrl: 'https://www.pokecommunity.com/threads/411743/',
    sourceLabel: 'PokéCommunity Oficial (Buffel Saft)',
  },

  // ============================================================================
  // GEN 8 — SWITCH (SwSh)
  // ============================================================================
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
    sourceLabel: 'Integrado en esta App',
  },
  {
    id: 'divine-sword-blessed-shield',
    name: 'Pokémon Divine Sword & Blessed Shield (Kobazco & Phives)',
    gen: 'Gen 8 · Switch',
    gameIds: ['swsh'],
    baseGame: 'Pokémon Espada / Escudo v1.3.2 (Switch)',
    format: 'Switch Mod',
    features: ['600+ Pokémon capturables sin necesitar DLC', 'Líderes y jefes estilo Drayano muy retadores', 'Caramelos EXP y objetos competitivos en tiendas'],
    randomizerCompatible: 'Parcial',
    installSteps: [
      'Descarga el pack oficial desde el hilo de GBAtemp abajo (v1.1).',
      'En Ryujinx: clic derecho en Espada/Escudo → Abrir directorio de mods → pega la carpeta del mod (romfs).',
      'Actívalo en Administrar Mods antes de iniciar.',
    ],
    withRandomizerNote: 'No mezcles su romfs/ con el .zip randomizado al mismo tiempo porque sobrescriben las mismas tablas de entrenadores y rutas.',
    officialUrl: 'https://gbatemp.net/threads/pokemon-divine-sword-blessed-shield-version-1-1-major-update-exp-candies-return.590250/',
    sourceLabel: 'GBAtemp Oficial (Kobazco)',
  },
  {
    id: 'swsh-60fps-visuals',
    name: 'Switch — 60 FPS & Parches Visuales (theboy181 / GameBanana)',
    gen: 'Gen 8 · Switch',
    gameIds: ['swsh'],
    baseGame: 'Pokémon Espada / Escudo v1.3.2 (Switch)',
    format: 'Switch Mod',
    features: ['Parches pchtxt de 60 FPS y resolución en Ryujinx', 'Catálogo comunitario seguro (Sin Bordes, texturas HD)', 'Compatible con nuestro Randomizer Gen 8'],
    randomizerCompatible: 'Completa',
    installSteps: [
      'Descarga el parche .pchtxt para la versión exacta v1.3.2 desde el repositorio oficial de theboy181 abajo (o busca mods visuales en GameBanana SWSH Hub: gamebanana.com/games/7676).',
      'Coloca la carpeta exefs/ del mod visual dentro de "Abrir directorio de mods" en Ryujinx como carpeta separada.',
    ],
    withRandomizerNote: 'Los parches .pchtxt visuales/FPS no chocan con los archivos romfs ni con nuestro ExLaunch de randomización.',
    officialUrl: 'https://github.com/theboy181/switch-ptchtxt-mods',
    sourceLabel: 'GitHub Oficial (theboy181)',
  },

  // ============================================================================
  // GEN 4 — NDS (PLATINUM / HGSS)
  // ============================================================================
  {
    id: 'renegade-platinum-official',
    name: 'Pokémon Renegade Platinum (Drayano — Oficial)',
    gen: 'Gen 4 · NDS',
    gameIds: ['platinum', 'renegade_platinum'],
    baseGame: 'Pokémon Platino (USA 3541)',
    format: '.xdelta',
    features: ['493 Pokémon capturables + Tipo Hada', 'Parche 60 FPS oficial incluido', 'Jefes de 6 Pokémon y QoL definitivo de Sinnoh'],
    randomizerCompatible: 'Completa',
    installSteps: [
      'Descarga el archivo .xdelta oficial desde el hilo de Drayano en ProjectPokémon abajo.',
      'Aplícalo sobre tu Platino USA (3541) limpio en el Parcheador de abajo.',
    ],
    withRandomizerNote: 'Considerado uno de los mejores hacks de NDS de la historia. Para randomizarlo usa el motor Offline DS.',
    officialUrl: 'https://projectpokemon.org/home/forums/topic/52294-pok%C3%A9mon-renegade-platinum/',
    sourceLabel: 'ProjectPokémon Oficial (Drayano)',
  },
  {
    id: 'following-renegade-platinum',
    name: 'Following Renegade Platinum (Español + Seguidores)',
    gen: 'Gen 4 · NDS',
    gameIds: ['platinum', 'renegade_platinum'],
    baseGame: 'Pokémon Platino (USA 3541)',
    format: '.xdelta',
    features: ['Pokémon te siguen fuera de la Poké Ball', '493 Pokémon + Tipo Hada + 60 FPS', 'Traducción completa al Español'],
    randomizerCompatible: 'Completa',
    installSteps: [
      'Descarga el archivo .xdelta oficial desde GitHub Releases abajo.',
      'Sube tu ROM limpia de Platino (USA 3541) + ese .xdelta en el Parcheador de abajo.',
      'Descarga la ROM parcheada y úsala directo en melonDS (o randomízala con el motor Offline DS).',
    ],
    withRandomizerNote: 'UPR-FVX pide Platino USA limpio; para randomizar Following Renegade Platinum usa el modo Offline DS.',
    officialUrl: 'https://github.com/christt105/PokemonFollowingRenegadePlatinumTranslation/releases',
    sourceLabel: 'GitHub Releases Oficial',
  },
  {
    id: 'sacred-gold-storm-silver',
    name: 'Sacred Gold & Storm Silver (Drayano — Oficial)',
    gen: 'Gen 4 · NDS',
    gameIds: ['hgss'],
    baseGame: 'Pokémon HeartGold / SoulSilver (USA)',
    format: '.xdelta',
    features: ['Pokémon te siguen (nativo HGSS)', '493 Pokémon capturables', 'Jefes mejorados y eventos extra', 'Sin evoluciones por intercambio'],
    randomizerCompatible: 'Parcial',
    installSteps: [
      'Descarga el parche .xdelta oficial desde el hilo de Drayano en GBAtemp abajo.',
      'Aplícalo sobre HeartGold/SoulSilver USA limpio usando el Parcheador de abajo.',
    ],
    withRandomizerNote: 'Si vas a randomizar HGSS con UPR-FVX en grupo, usa la ROM base limpia de HeartGold/SoulSilver para máxima estabilidad.',
    officialUrl: 'https://gbatemp.net/threads/pokemon-sacred-gold-storm-silver.327567/',
    sourceLabel: 'GBAtemp Oficial (Drayano)',
  },

  // ============================================================================
  // GEN 5 — NDS (BW2)
  // ============================================================================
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
      'Descarga el parche .xdelta oficial desde Brock Projects abajo.',
      'Aplícalo sobre Black 2 USA en el Parcheador de abajo.',
    ],
    withRandomizerNote: 'Trae su propio randomizer integrado dentro de la ROM.',
    officialUrl: 'https://brockprojects.net/pokemon/boundless-black-2',
    sourceLabel: 'Web Oficial (Brock Projects)',
  },
  {
    id: 'blaze-black-2-redux',
    name: 'Blaze Black 2 & Volt White 2 Redux (Drayano & AphexCubed)',
    gen: 'Gen 5 · NDS',
    gameIds: ['bw2'],
    baseGame: 'Pokémon Black 2 / White 2 (USA)',
    format: '.xdelta',
    features: ['Tipo Hada en Gen 5', '649 Pokémon balanceados', 'Modo Desafío desbloqueado desde el inicio', 'Mejoras masivas de QoL e historia'],
    randomizerCompatible: 'Parcial',
    installSteps: [
      'Entra al perfil oficial de Drayano (@Drayano60) abajo y abre el enlace fijado de su Google Drive oficial.',
      'Descarga la carpeta "Blaze Black 2 & Volt White 2 Redux" (v1.4.1) y aplica el .xdelta sobre Black 2 / White 2 USA abajo.',
    ],
    withRandomizerNote: 'Para randomizar BW2 con todas las opciones en grupo, usa Black 2 / White 2 USA limpio.',
    officialUrl: 'https://x.com/Drayano60',
    sourceLabel: 'Perfil Oficial Drayano (Google Drive en bio)',
  },

  // ============================================================================
  // GEN 3 — GBA (FIRERED / EMERALD)
  // ============================================================================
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
      'Usa directamente el parcheador web oficial abajo con tu ROM limpia de FireRed USA 1.0 (Squirrels).',
    ],
    withRandomizerNote: 'Incluye opciones de Randomizer (especies, habilidades, learnsets) dentro del propio juego al iniciar partida.',
    officialUrl: 'https://patch.radicalred.net/',
    sourceLabel: 'Parcheador Web Oficial',
  },
  {
    id: 'emerald-imperium',
    name: 'Pokémon Emerald Imperium (GBA)',
    gen: 'Gen 3 · GBA',
    gameIds: ['emerald'],
    baseGame: 'Pokémon Esmeralda (USA)',
    format: '.bps',
    features: ['Estilo Radical Red pero en Hoenn (Esmeralda)', 'Gen 1–9 + Megas + Level Caps nativos', 'Randomizer y modo Minimal Grinding incluidos'],
    randomizerCompatible: 'Trae Randomizer propio',
    installSteps: [
      'Entra al sitio oficial abajo para abrir el parcheador web oficial y la documentación.',
      'Aplícalo sobre tu ROM limpia de Pokémon Emerald (USA).',
    ],
    withRandomizerNote: 'Es el equivalente más popular de Radical Red para Hoenn y trae su propio Randomizer interno.',
    officialUrl: 'https://pokemonemeraldimperium.com/',
    sourceLabel: 'Web Oficial (iriv24)',
  },
  {
    id: 'unbound',
    name: 'Pokémon Unbound (GBA)',
    gen: 'Gen 3 · GBA',
    gameIds: ['firered', 'emerald'],
    baseGame: 'Pokémon FireRed (USA 1.0)',
    format: '.bps',
    features: ['Historia y región completamente originales', 'Gen 1–8 + Megas', 'Level Caps opcionales', 'Sistema de misiones y 4 dificultades'],
    randomizerCompatible: 'Trae Randomizer propio',
    installSteps: [
      'Descarga el parche .ups/.bps oficial desde el hilo de PokéCommunity abajo y aplícalo sobre FireRed USA 1.0.',
    ],
    withRandomizerNote: 'Trae su propio modo Randomizer en las opciones de Nueva Partida.',
    officialUrl: 'https://www.pokecommunity.com/threads/pokemon-unbound-completed.382178/',
    sourceLabel: 'PokéCommunity Oficial (Skeli)',
  },
  {
    id: 'inclement-emerald',
    name: 'Pokémon Inclement Emerald (Buffel Saft)',
    gen: 'Gen 3 · GBA',
    gameIds: ['emerald'],
    baseGame: 'Pokémon Esmeralda (USA)',
    format: '.bps',
    features: ['Gen 1–7 + Megaevoluciones', 'Dificultades Normal / Hard / Challenge', 'Sin MOs obligatorias + QoL moderno'],
    randomizerCompatible: 'Parcial',
    installSteps: [
      'Accede al repositorio oficial de Buffel Saft en GitHub abajo (o su hilo oficial en PokéCommunity #457039).',
    ],
    withRandomizerNote: 'Uno de los hacks de dificultad mejor balanceados de Hoenn para jugar Nuzlocke.',
    officialUrl: 'https://github.com/BuffelSaft/pokeemerald',
    sourceLabel: 'GitHub Oficial (Buffel Saft)',
  },
  {
    id: 'modern-emerald',
    name: 'Pokémon Modern Emerald (Seguidores + QoL)',
    gen: 'Gen 3 · GBA',
    gameIds: ['emerald'],
    baseGame: 'Pokémon Esmeralda (USA)',
    format: '.bps',
    features: ['Pokémon te siguen por todo Hoenn', 'División Físico/Especial + Tipo Hada + Rep. Exp moderno', 'Mantiene fiel la esencia y dificultad de Esmeralda'],
    randomizerCompatible: 'Parcial',
    installSteps: [
      'Descarga el parche .bps oficial desde GitHub Releases abajo.',
      'Aplícalo sobre tu ROM limpia de Pokémon Emerald (USA) en el Parcheador de abajo.',
    ],
    withRandomizerNote: 'Ideal si quieres Esmeralda mejorado con seguidores y QoL moderno sin volverlo extremadamente difícil.',
    officialUrl: 'https://github.com/resetes12/pokeemerald/releases',
    sourceLabel: 'GitHub Releases Oficial',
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
