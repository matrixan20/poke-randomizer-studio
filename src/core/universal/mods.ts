// Curated catalog of compatible enhancement / QoL / Following / Expansion mods across Gen 3-7

export interface ModEntry {
  id: string;
  name: string;
  gen: string;
  baseGame: string;
  format: '.xdelta' | '.bps' | '.ips' | 'LayeredFS';
  features: string[];
  randomizerCompatible: 'Completa' | 'Parcial' | 'Trae Randomizer propio';
  officialUrl: string;
}

export const CURATED_MODS: ModEntry[] = [
  {
    id: 'following-renegade-platinum',
    name: 'Following Renegade Platinum (Español)',
    gen: 'Gen 4 · NDS',
    baseGame: 'Pokémon Platinum (USA 3541)',
    format: '.xdelta',
    features: ['Pokémon te siguen fuera de la Poké Ball', '493 Pokémon capturables', 'Tipo Hada', '60 FPS / QoL', 'Traducción completa al Español'],
    randomizerCompatible: 'Completa',
    officialUrl: 'https://github.com/christt105/PokemonFollowingRenegadePlatinumTranslation/releases',
  },
  {
    id: 'sacred-gold-storm-silver',
    name: 'Sacred Gold & Storm Silver (Drayano)',
    gen: 'Gen 4 · NDS',
    baseGame: 'Pokémon HeartGold / SoulSilver',
    format: '.xdelta',
    features: ['Pokémon te siguen (nativo HGSS)', '493 Pokémon', 'Jefes mejorados', 'Sin evoluciones por intercambio'],
    randomizerCompatible: 'Completa',
    officialUrl: 'https://projectpokemon.org',
  },
  {
    id: 'boundless-black-2',
    name: 'Pokémon Boundless Black 2',
    gen: 'Gen 5 · NDS',
    baseGame: 'Pokémon Black 2 (USA)',
    format: '.xdelta',
    features: ['Todos los 1,025 Pokémon (Gen 1–9)', 'Megaevoluciones', 'Johto como 2da región', 'Mentas y objetos modernos'],
    randomizerCompatible: 'Parcial',
    officialUrl: 'https://brockprojects.net/pokemon/boundless-black-2',
  },
  {
    id: 'blaze-black-2-redux',
    name: 'Blaze Black 2 / Volt White 2 Redux',
    gen: 'Gen 5 · NDS',
    baseGame: 'Pokémon Black 2 / White 2 (USA)',
    format: '.xdelta',
    features: ['Tipo Hada', '649 Pokémon balanceados', 'Modo Desafío desbloqueado', 'Mejoras QoL'],
    randomizerCompatible: 'Completa',
    officialUrl: 'https://projectpokemon.org',
  },
  {
    id: 'rising-ruby',
    name: 'Rising Ruby & Sinking Sapphire (Drayano)',
    gen: 'Gen 6 · 3DS',
    baseGame: 'Pokémon Omega Ruby / Alpha Sapphire',
    format: 'LayeredFS',
    features: ['721 Pokémon capturables', 'Más Megaevoluciones en jefes', 'Dificultad y curvas mejoradas'],
    randomizerCompatible: 'Completa',
    officialUrl: 'https://projectpokemon.org',
  },
  {
    id: 'photonic-sun',
    name: 'Photonic Sun & Prismatic Moon',
    gen: 'Gen 7 · 3DS',
    baseGame: 'Pokémon Ultra Sun / Ultra Moon',
    format: 'LayeredFS',
    features: ['807 Pokémon capturables', 'Jefes con Megas y Cristales Z', 'Objetos modernos y tiendas mejoradas'],
    randomizerCompatible: 'Completa',
    officialUrl: 'https://projectpokemon.org',
  },
  {
    id: 'radical-red',
    name: 'Pokémon Radical Red (GBA)',
    gen: 'Gen 3 · GBA',
    baseGame: 'Pokémon FireRed (USA 1.0)',
    format: '.bps',
    features: ['Gen 1–9 + Megas + Dinamax', 'Level Caps antitrampas nativos', 'Mentas, Cápsulas Habilidad y Recuerda-Movimientos portátil', 'Randomizer propio'],
    randomizerCompatible: 'Trae Randomizer propio',
    officialUrl: 'https://patch.radicalred.net/',
  },
  {
    id: 'unbound',
    name: 'Pokémon Unbound (GBA)',
    gen: 'Gen 3 · GBA',
    baseGame: 'Pokémon FireRed (USA 1.0)',
    format: '.ups' as '.bps',
    features: ['Historia original', 'Gen 1–8 + Megas', 'Level Caps opcionales', 'Sistema de misiones y dificultades'],
    randomizerCompatible: 'Trae Randomizer propio',
    officialUrl: 'https://www.pokecommunity.com/threads/pokemon-unbound-completed.382178/',
  },
];
