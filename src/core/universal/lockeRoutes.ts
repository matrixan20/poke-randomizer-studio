// Curated Route Lists for Nuzlocke / Dualocke Tracking across Gen 3–7

export interface LockeGamePreset {
  id: string;
  name: string;
  gen: number;
  routes: string[];
}

export const LOCKE_GAME_PRESETS: readonly LockeGamePreset[] = [
  {
    id: 'platinum',
    name: 'Platino / Renegade Platinum (Sinnoh)',
    gen: 4,
    routes: [
      'Inicial (Lago Veraz)', 'Ruta 201', 'Lago Veraz', 'Ruta 202', 'Ruta 203',
      'Puerta Pirita', 'Mina Pirita', 'Ruta 204', 'Senda Desolada', 'Ruta 205 (Sur)',
      'Valle Eólico', 'Bosque Vetusto', 'Vieja Mansión', 'Ruta 211 (Oeste)', 'Ruta 206',
      'Cueva Extravío', 'Ruta 207', 'Monte Corona', 'Ruta 208', 'Ciudad Corazón (Regalo)',
      'Ruta 209', 'Torre Perdida', 'Ruta 210 (Sur)', 'Ruta 215', 'Ciudad Rocavelo',
      'Ruta 214', 'Ruta 213', 'Gran Pantano', 'Ruta 212', 'Jardín Trofeo',
      'Ruta 210 (Norte)', 'Ruta 218', 'Isla Hierro', 'Ruta 211 (Este)', 'Ruta 216',
      'Ruta 217', 'Lago Agudeza', 'Lago Valor', 'Ruta 222', 'Ruta 223', 'Calle Victoria',
    ],
  },
  {
    id: 'hgss',
    name: 'HeartGold / SoulSilver / Sacred Gold (Johto)',
    gen: 4,
    routes: [
      'Inicial (Pueblo Primavera)', 'Ruta 29', 'Ruta 46', 'Ruta 30', 'Ruta 31',
      'Cueva Oscura', 'Torre Bellsprout', 'Ruta 32', 'Ruinas Alfa', 'Cueva Unión',
      'Ruta 33', 'Pozo Slowpoke', 'Encinar', 'Ruta 34', 'Ruta 35', 'Parque Nacional',
      'Ruta 36', 'Ruta 37', 'Torre Quemada', 'Ruta 38', 'Ruta 39', 'Ruta 40', 'Ruta 41',
      'Ciudad Orquídea', 'Ruta 42', 'Monte Mortero', 'Ruta 43', 'Lago de la Furia',
      'Ruta 44', 'Ruta Helada', 'Guarida Dragón', 'Ruta 45', 'Ruta 27', 'Cataratas Tohjo',
      'Ruta 26', 'Calle Victoria',
    ],
  },
  {
    id: 'b2w2',
    name: 'Black 2 / White 2 / Boundless Black 2 (Teselia)',
    gen: 5,
    routes: [
      'Inicial (Ciudad Engobe)', 'Ruta 19', 'Ruta 20', 'Rancho Ocre', 'Polígono Hormigón',
      'Cloacas Porcelana', 'Jardín Porcelana', 'Ruta 4', 'Zona Desierto', 'Castillo Ancestral',
      'Ruta 16', 'Bosque Perdidos', 'Ruta 5', 'Puente Fayenza', 'Ruta 6', 'Cueva Electrorroca',
      'Cueva Loza', 'Ruta 7', 'Torre Celestial', 'Montaña Reversia', 'Cueva Costera',
      'Bahía Arenisca', 'Ruta 13', 'Ruta 12', 'Pueblo Ladrillo', 'Ruta 11', 'Ruta 9',
      'Ruta 21', 'Ruta 22', 'Boquete Gigante', 'Ruta 23', 'Calle Victoria',
    ],
  },
  {
    id: 'emerald',
    name: 'Esmeralda / Rubí / Zafiro (Hoenn)',
    gen: 3,
    routes: [
      'Inicial (Ruta 101)', 'Ruta 102', 'Ruta 103', 'Ruta 104', 'Bosque Petalia',
      'Ruta 116', 'Túnel Fervegal', 'Cueva Granito', 'Ruta 106', 'Ruta 109', 'Ruta 110',
      'Ruta 117', 'Ruta 111', 'Ruta 112', 'Senda Ígnea', 'Ruta 113', 'Ruta 114',
      'Cascada Meteoro', 'Desfiladero', 'Ruta 118', 'Ruta 119', 'Instituto Meteorológico',
      'Ruta 120', 'Ruta 121', 'Zona Safari', 'Monte Pírico', 'Ruta 122', 'Ruta 123',
      'Cueva Cardumen', 'Ruta 124', 'Ruta 125', 'Ruta 126', 'Ruta 127', 'Ruta 128',
      'Calle Victoria',
    ],
  },
  {
    id: 'frlg',
    name: 'Rojo Fuego / Verde Hoja (Kanto)',
    gen: 3,
    routes: [
      'Inicial (Pueblo Paleta)', 'Ruta 1', 'Ruta 22', 'Ruta 2', 'Bosque Verde',
      'Ruta 3', 'Mt. Moon', 'Ruta 4', 'Ruta 24', 'Ruta 25', 'Ruta 5', 'Ruta 6',
      'Cueva Diglett', 'Ruta 11', 'Ruta 9', 'Ruta 10', 'Túnel Roca', 'Torre Pokémon',
      'Ruta 8', 'Ruta 7', 'Ciudad Azulona (Regalo)', 'Ruta 16', 'Ruta 17', 'Ruta 18',
      'Zona Safari', 'Ruta 12', 'Ruta 13', 'Ruta 14', 'Ruta 15', 'Silph S.A.',
      'Islas Espuma', 'Mansión Pokémon', 'Central Energía', 'Ruta 23', 'Calle Victoria',
    ],
  },
  {
    id: 'oras',
    name: 'Rubí Omega / Zafiro Alfa (3DS Hoenn)',
    gen: 6,
    routes: [
      'Inicial (Ruta 101)', 'Ruta 102', 'Ruta 103', 'Ruta 104', 'Bosque Petalia',
      'Ruta 116', 'Túnel Fervegal', 'Cueva Granito', 'Ruta 110', 'Ruta 117', 'Ruta 111',
      'Ruta 112', 'Senda Ígnea', 'Ruta 113', 'Ruta 114', 'Cascada Meteoro', 'Ruta 118',
      'Isla del Sur (Lati@s)', 'Ruta 119', 'Ruta 120', 'Ruta 121', 'Zona Safari',
      'Monte Pírico', 'Cueva Cardumen', 'Ruta 124', 'Ruta 128', 'Calle Victoria',
    ],
  },
  {
    id: 'usum',
    name: 'Ultrasol / Ultraluna (3DS Alola)',
    gen: 7,
    routes: [
      'Inicial (Pueblo Lilii)', 'Ruta 1', 'Escuela Entrenadores', 'Ciudad Hauoli', 'Ruta 2',
      'Cueva Sotobosque', 'Ruta 3', 'Jardines de Melemele', 'Colina Dequilate', 'Ruta 4',
      'Rancho Ohana', 'Ruta 5', 'Colina Saltagua', 'Ruta 6', 'Ruta 7', 'Área Volcánica Wela',
      'Ruta 8', 'Jungla Umbría', 'Túnel Diglett', 'Ruta 9', 'Colina del Recuerdo',
      'Parque de Malíe', 'Ruta 10', 'Monte Hokulani', 'Ruta 11', 'Ruta 12', 'Monte Rubor',
      'Ruta 13', 'Desierto de Haina', 'Ruta 14', 'Supermercado Ultraganga', 'Ruta 15',
      'Ruta 16', 'Jardines de Ula-Ula', 'Ruta 17', 'Prado de Poni', 'Antiguo Paso de Poni',
      'Cañón de Poni', 'Monte Lanakila',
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
      'Ruta 3', 'Mina de Galar', 'Ruta 4', 'Ruta 5', 'Mina de Galar Nº 2',
      'Afueras de Pistón', 'Área Silvestre · Gorro del Gigante',
      'Área Silvestre · Cuenca Polvorienta', 'Área Silvestre · Espejo del Gigante',
      'Área Silvestre · Cornisa de Artejo', 'Área Silvestre · Lago del Enfado',
      'Ruta 6', 'Bosque Lumirinto', 'Ruta 7', 'Ruta 8', 'Ruta 9', 'Ruta 10',
    ],
  },
];
