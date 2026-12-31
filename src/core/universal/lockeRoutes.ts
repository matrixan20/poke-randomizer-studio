// Curated Route & Event/Static/Gift Lists for Nuzlocke / Dualocke / SoulLink Tracking across Gen 3–8

export type EncounterKind = 'route' | 'event' | 'shiny';

export interface LockeGamePreset {
  id: string;
  name: string;
  gen: number;
  routes: string[];
}

const EVENT_ROUTE_PATTERN =
  /^(inicial|evento\s*[·:-]|regalo|estático|estatico|fósil|fosil|huevo|intercambio)/i;

export function isShinyEncounter(routeName: string, kind?: EncounterKind): boolean {
  if (kind === 'shiny') return true;
  if (kind === 'route' || kind === 'event') return false;
  return /^(✨|shiny\b)/i.test((routeName || '').trim());
}

/**
 * Returns true if an encounter represents a Starter, Gift, Static, Fossil, Egg, or Story Event
 * (which under standard Nuzlocke/SoulLink rules does NOT consume the wild encounter of a route).
 */
export function isEventEncounter(routeName: string, kind?: EncounterKind): boolean {
  if (kind === 'event') return true;
  if (kind === 'route' || kind === 'shiny') return false;
  const clean = (routeName || '').trim();
  if (EVENT_ROUTE_PATTERN.test(clean)) return true;
  if (/\((regalo|estático|estatico|evento|fósil|fosil|huevo|lati@s|intercambio)\)/i.test(clean)) {
    return true;
  }
  return false;
}

export const LOCKE_GAME_PRESETS: readonly LockeGamePreset[] = [
  {
    id: 'platinum',
    name: 'Platino / Renegade Platinum (Sinnoh)',
    gen: 4,
    routes: [
      'Inicial (Lago Veraz)', 'Ruta 201', 'Lago Veraz', 'Ruta 202', 'Ruta 203',
      'Puerta Pirita', 'Mina Pirita', 'Evento · Fósil (Museo Minero)', 'Ruta 204', 'Senda Desolada',
      'Ruta 205 (Sur)', 'Valle Eólico', 'Evento · Drifloon (Valle Eólico)', 'Bosque Vetusto',
      'Vieja Mansión', 'Evento · Rotom (Vieja Mansión)', 'Ruta 211 (Oeste)', 'Ruta 206',
      'Cueva Extravío', 'Ruta 207', 'Monte Corona', 'Ruta 208',
      'Evento · Eevee / Huevo Togepi (Ciudad Corazón)', 'Ruta 209', 'Evento · Spiritomb (Torre Sagrada)',
      'Torre Perdida', 'Ruta 210 (Sur)', 'Ruta 215', 'Ciudad Rocavelo', 'Evento · Porygon (Ciudad Rocavelo)',
      'Ruta 214', 'Ruta 213', 'Gran Pantano', 'Ruta 212', 'Jardín Trofeo',
      'Ruta 210 (Norte)', 'Ruta 218', 'Isla Hierro', 'Evento · Huevo Riolu (Isla Hierro)',
      'Ruta 211 (Este)', 'Ruta 216', 'Ruta 217', 'Lago Agudeza', 'Lago Valor',
      'Evento · Giratina (Mundo Distorsión)', 'Ruta 222', 'Ruta 223', 'Calle Victoria',
    ],
  },
  {
    id: 'hgss',
    name: 'HeartGold / SoulSilver / Sacred Gold (Johto)',
    gen: 4,
    routes: [
      'Inicial (Pueblo Primavera)', 'Ruta 29', 'Ruta 46', 'Ruta 30', 'Ruta 31',
      'Evento · Huevo Togepi (Ciudad Malva)', 'Cueva Oscura', 'Torre Bellsprout', 'Ruta 32',
      'Ruinas Alfa', 'Cueva Unión', 'Evento · Lapras (Cueva Unión)', 'Ruta 33', 'Pozo Slowpoke',
      'Encinar', 'Ruta 34', 'Evento · Eevee (Ciudad Trigal)', 'Ruta 35', 'Parque Nacional',
      'Ruta 36', 'Evento · Sudowoodo Estático (Ruta 36)', 'Ruta 37', 'Torre Quemada',
      'Ruta 38', 'Ruta 39', 'Ruta 40', 'Ruta 41', 'Ciudad Orquídea', 'Evento · Shuckle (Ciudad Orquídea)',
      'Ruta 42', 'Monte Mortero', 'Evento · Tyrogue (Monte Mortero)', 'Ruta 43', 'Lago de la Furia',
      'Evento · Gyarados Rojo (Lago de la Furia)', 'Ruta 44', 'Ruta Helada', 'Guarida Dragón',
      'Evento · Dratini (Guarida Dragón)', 'Evento · Ho-Oh / Lugia', 'Ruta 45', 'Ruta 27',
      'Cataratas Tohjo', 'Ruta 26', 'Calle Victoria',
    ],
  },
  {
    id: 'b2w2',
    name: 'Black 2 / White 2 / Boundless Black 2 (Teselia)',
    gen: 5,
    routes: [
      'Inicial (Ciudad Engobe)', 'Ruta 19', 'Ruta 20', 'Rancho Ocre', 'Polígono Hormigón',
      'Cloacas Porcelana', 'Jardín Porcelana', 'Evento · Eevee (Ciudad Porcelana)', 'Ruta 4',
      'Zona Desierto', 'Castillo Ancestral', 'Evento · Volcarona (Castillo Ancestral)', 'Ruta 16',
      'Bosque Perdidos', 'Ruta 5', 'Puente Fayenza', 'Evento · Zorua de N (Ciudad Fayenza)',
      'Ruta 6', 'Evento · Deerling (Centro Estacional)', 'Cueva Electrorroca', 'Cueva Loza',
      'Ruta 7', 'Torre Celestial', 'Montaña Reversia', 'Cueva Costera', 'Bahía Arenisca',
      'Ruta 13', 'Evento · Cobalion Estático (Ruta 13)', 'Ruta 12', 'Pueblo Ladrillo', 'Ruta 11',
      'Evento · Virizion Estático (Ruta 11)', 'Ruta 9', 'Ruta 21', 'Ruta 22',
      'Evento · Terrakion Estático (Ruta 22)', 'Boquete Gigante', 'Ruta 23', 'Calle Victoria',
    ],
  },
  {
    id: 'emerald',
    name: 'Esmeralda / Rubí / Zafiro (Hoenn)',
    gen: 3,
    routes: [
      'Inicial (Villa Raíz)', 'Ruta 101', 'Ruta 103', 'Ruta 102', 'Ciudad Petalia',
      'Ruta 104', 'Bosque Petalia', 'Ruta 116', 'Túnel Fervegal', 'Ruta 106', 'Cueva Granito',
      'Ruta 109', 'Ruta 110', 'Ruta 117', 'Ruta 111', 'Evento · Fósil (Ciudad Férrica)',
      'Ruta 112', 'Senda Ígnea', 'Ruta 113', 'Ruta 114', 'Cascada Meteoro', 'Desfiladero',
      'Evento · Huevo Wynaut (Pueblo Lavacalda)', 'Ruta 115', 'Ruta 118', 'Ruta 119',
      'Evento · Castform (Instituto Meteorológico)', 'Ruta 120', 'Evento · Kecleon Estático (Ruta 120)',
      'Ruta 121', 'Zona Safari', 'Ruta 122', 'Monte Pírico', 'Ruta 123', 'Ciudad Calagua',
      'Ruta 124', 'Ruta 125', 'Cueva Cardumen', 'Ruta 126', 'Ruta 127', 'Ruta 128',
      'Evento · Legendario (Pilar Celeste / Cueva Ancestral)', 'Calle Victoria', 'Evento · Beldum (Casa de Máximo)',
    ],
  },
  {
    id: 'frlg',
    name: 'Rojo Fuego / Verde Hoja (Kanto)',
    gen: 3,
    routes: [
      'Inicial (Pueblo Paleta)', 'Ruta 1', 'Ruta 22', 'Ruta 2', 'Bosque Verde',
      'Ruta 3', 'Evento · Magikarp (Centro Pokémon Ruta 4)', 'Mt. Moon', 'Ruta 4', 'Ruta 24', 'Ruta 25',
      'Ruta 5', 'Ruta 6', 'Cueva Diglett', 'Ruta 11', 'Ruta 9', 'Ruta 10', 'Túnel Roca',
      'Torre Pokémon', 'Ruta 8', 'Ruta 7', 'Evento · Eevee (Ciudad Azulona)',
      'Evento · Hitmonlee / Hitmonchan (Dojo Azafrán)', 'Evento · Lapras (Silph S.A.)',
      'Evento · Snorlax Estático (Ruta 12 / 16)', 'Ruta 16', 'Ruta 17', 'Ruta 18',
      'Zona Safari', 'Ruta 12', 'Ruta 13', 'Ruta 14', 'Ruta 15', 'Evento · Fósil (Isla Canela)',
      'Islas Espuma', 'Mansión Pokémon', 'Central Energía', 'Ruta 23', 'Calle Victoria',
    ],
  },
  {
    id: 'oras',
    name: 'Rubí Omega / Zafiro Alfa (3DS Hoenn)',
    gen: 6,
    routes: [
      'Inicial (Villa Raíz)', 'Ruta 101', 'Ruta 103', 'Ruta 102', 'Ciudad Petalia',
      'Ruta 104', 'Bosque Petalia', 'Ruta 116', 'Túnel Fervegal', 'Pueblo Azuliza',
      'Ruta 106', 'Cueva Granito', 'Ruta 107', 'Ruta 108', 'Ruta 109', 'Ciudad Portual',
      'Evento · Pikachu Coqueta (Concurso)', 'Ruta 110', 'Ruta 117', 'Ruta 111',
      'Evento · Fósil (Ciudad Férrica)', 'Ruta 112', 'Senda Ígnea', 'Ruta 113', 'Ruta 114',
      'Cascada Meteoro', 'Desfiladero', 'Evento · Huevo Wynaut (Pueblo Lavacalda)',
      'Ruta 115', 'Ruta 118', 'Evento · Isla del Sur (Lati@s)', 'Ruta 119',
      'Evento · Castform (Instituto Meteorológico)', 'Ruta 120', 'Evento · Kecleon Estático (Ruta 120)',
      'Ruta 121', 'Zona Safari', 'Ruta 122', 'Monte Pírico', 'Ruta 123', 'Ciudad Calagua',
      'Evento · Electrode Estáticos (Guarida Magma/Aqua)', 'Ruta 124', 'Ruta 125', 'Cueva Cardumen',
      'Ruta 126', 'Ruta 127', 'Ruta 128', 'Evento · Groudon / Kyogre (Cueva Ancestral)',
      'Ruta 129', 'Ruta 130', 'Ruta 131', 'Pilar Celeste', 'Ruta 132', 'Ruta 133', 'Ruta 134',
      'Calle Victoria', 'Evento · Beldum (Casa de Máximo)',
    ],
  },
  {
    id: 'usum',
    name: 'Ultrasol / Ultraluna (3DS Alola)',
    gen: 7,
    routes: [
      'Inicial (Pueblo Lilii)', 'Ruta 1', 'Escuela Entrenadores', 'Ciudad Hauoli', 'Ruta 2',
      'Cueva Sotobosque', 'Ruta 3', 'Jardines de Melemele', 'Colina Dequilate', 'Ruta 4',
      'Rancho Ohana', 'Evento · Huevo Eevee (Rancho Ohana)', 'Ruta 5', 'Colina Saltagua',
      'Ruta 6', 'Ruta 7', 'Área Volcánica Wela', 'Ruta 8', 'Evento · Fósil (Ruta 8)',
      'Jungla Umbría', 'Túnel Diglett', 'Ruta 9', 'Colina del Recuerdo', 'Parque de Malíe',
      'Ruta 10', 'Monte Hokulani', 'Ruta 11', 'Ruta 12', 'Monte Rubor', 'Ruta 13',
      'Desierto de Haina', 'Ruta 14', 'Supermercado Ultraganga', 'Ruta 15', 'Jardines de Ula-Ula',
      'Ruta 16', 'Ruta 17', 'Evento · Aerodactyl (Aldea Marina)', 'Prado de Poni',
      'Antiguo Paso de Poni', 'Cañón de Poni', 'Evento · Solgaleo / Lunala / Poipole', 'Monte Lanakila',
    ],
  },
  {
    id: 'swsh',
    name: 'Espada / Escudo (Switch · Galar)',
    gen: 8,
    routes: [
      'Inicial (Pueblo Yarda)', 'Bosque Oniria', 'Ruta 1', 'Ruta 2',
      'Área Silvestre · Pradera Radiante', 'Área Silvestre · Arboleda Claroscuro',
      'Área Silvestre · Colina del Héroe', 'Área Silvestre · Lago Axew (Oeste)',
      'Área Silvestre · Lago Axew (Este)', 'Área Silvestre · Ojo de Axew',
      'Área Silvestre · Ribera de Pistón', 'Área Silvestre · Valle Entrepuentes',
      'Área Silvestre · Prado Reverberación', 'Área Silvestre · Silla del Gigante',
      'Área Silvestre · Lago Milotic (Sur)', 'Área Silvestre · Lago Milotic (Norte)',
      'Ruta 3', 'Mina de Galar', 'Ruta 4', 'Ruta 5', 'Evento · Toxel (Guardería Ruta 5)',
      'Mina de Galar Nº 2', 'Afueras de Pistón', 'Área Silvestre · Gorro del Gigante',
      'Área Silvestre · Cuenca Polvorienta', 'Área Silvestre · Espejo del Gigante',
      'Área Silvestre · Cornisa de Artejo', 'Área Silvestre · Lago del Enfado',
      'Ruta 6', 'Evento · Fósil (Ruta 6)', 'Bosque Lumirinto', 'Ruta 7', 'Ruta 8',
      'Ruta 9', 'Evento · Eternatus (Torre de Artejo)', 'Ruta 10',
    ],
  },
];
