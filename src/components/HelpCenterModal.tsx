import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BookOpen,
  Dices,
  Heart,
  HelpCircle,
  Layers,
  Search,
  Sparkles,
  Swords,
  Users,
  X,
} from 'lucide-react';

export type HelpSectionId =
  | 'quickstart'
  | 'livesync'
  | 'randomizer'
  | 'locke'
  | 'pokeinfo'
  | 'showdown'
  | 'patcher';

interface HelpItem {
  title: string;
  badge?: string;
  steps?: string[];
  body?: string;
  tip?: string;
  keywords: string;
}

interface HelpChapter {
  id: HelpSectionId;
  label: string;
  shortLabel: string;
  icon: React.ReactNode;
  intro: string;
  items: HelpItem[];
}

const HELP_CHAPTERS: HelpChapter[] = [
  {
    id: 'quickstart',
    label: 'Inicio Rápido y Modos Multijugador',
    shortLabel: 'Inicio y Modos',
    icon: <Users className="h-4 w-4" />,
    intro:
      'PokeRandomizer Studio funciona como un Servidor Central para jugar Solo, Dualocke, SoulLink o SoulDual 2v2 desde el primer paso.',
    items: [
      {
        title: 'Los 4 Modos de Partida (¿cuál elegir?)',
        badge: 'Paso 2',
        steps: [
          '🧍 Solo Locke (1P): randomizer clásico directo para ti, con Guía Anti-Spoiler, Level Caps y Salón de la Fama.',
          '⚔️ Dualocke Competitivo (2–4P Todos vs Todos): cada jugador compite por su cuenta; se enfrentan en combates Dual entre medallas con marcador, MVP y Ruleta. NO hay muerte en cadena.',
          '🔗 SoulLink Cooperativo (2–4P Grupo Unido): todos vinculados por ruta; si a alguien le muere su Pokémon de una ruta, cae todo el vínculo del grupo. Incluye alerta "a la par" cuando alguien se come un entrenador.',
          '🔥 SoulDual 2v2 (4P · Parejas vs Parejas): combina ambos en 1 solo servidor central. Equipo A (P1+P2) y Equipo B (P3+P4) tienen canales privados de SoulLink (muertes en cadena solo dentro de tu pareja) y compiten entre equipos en los Duals. Trae botón "🎲 Reroll Equipos al Azar".',
        ],
        keywords: 'solo dualocke soullink souldual 2v2 equipos reroll modos partida',
      },
      {
        title: 'Flujo completo para jugar con amigos (Paso a paso)',
        badge: 'Servidor Central',
        steps: [
          '1. El Host abre Iniciar_PokeRandomizer.bat en su PC y entra en http://localhost:4173.',
          '2. En Paso 1 carga la ROM base (GB/GBA/NDS/3DS) UNA sola vez.',
          '3. En Paso 2 elige Dualocke o SoulLink (y si son 4P, elige Todos vs Todos o Por Equipos 2v2 + Reroll), escribe los nombres y pulsa "Crear Sala de Partida".',
          '4. Si tus amigos están en otras casas, pulsa "🌐 Activar Modo Online (Internet)" dentro de la sala: se crea una URL pública HTTPS (trycloudflare.com) sin tocar el router. Si están en la misma casa, usa la IP Wi-Fi.',
          '5. Configura las reglas del Randomizer (Paso 3 en adelante) y pulsa "Generar Packs para Toda la Sala". El servidor genera automáticamente la ROM + Guía Anti-Spoiler .html + Log .txt de cada jugador con su semilla individual (y mismas reglas).',
          '6. Copia y envía a cada amigo su botón "Link": al abrirlo, cada uno ve su tarjeta personal para descargar su ROM, su Guía y su .txt, y queda conectado a la misma sala para toda la aventura.',
        ],
        tip: 'Las salas se guardan automáticamente en engine/rooms/ del PC del Host para sobrevivir reinicios.',
        keywords: 'servidor sala crear link amigos online internet cloudflare tunnel packs descargar rom guia',
      },
      {
        title: '¿Cómo funciona el Canal Privado Anti-Espía en SoulDual 2v2?',
        badge: '2v2 Aislado',
        body: 'En vez de levantar 3 servidores distintos, todo ocurre en 1 sola Sala (SL-XXXX) dividida en 3 canales: Canal Global (reglas, packs, Duals, ruleta, Salón de la Fama), Canal Privado Equipo A y Canal Privado Equipo B.',
        steps: [
          'Con "Canal Privado" activado (viene activo por defecto), solo ves los Pokémon, rutas, alertas de entrenador y check-ins de tu propia pareja.',
          'El botón "🚨 ¡Me comí un Trainer!" avisa SOLO a tu pareja de equipo; el botón "⚔️ ¡Alerta de Dual Global!" avisa a los 4 jugadores.',
          'Si muere un Pokémon de Equipo A, la muerte en cadena afecta solo a Equipo A; Equipo B sigue intacto.',
        ],
        keywords: 'canal privado anti espia 2v2 souldual equipo a equipo b separado',
      },
    ],
  },
  {
    id: 'livesync',
    label: 'Auto-Sync de .sav en Vivo (melonDS / mGBA / Azahar)',
    shortLabel: 'Auto-Sync .sav',
    icon: <Activity className="h-4 w-4" />,
    intro:
      'Conecta tu partida guardada para que tu equipo, niveles, PS actuales y bajas a 0 PS se actualicen solos en la Sala cada vez que guardes en el juego.',
    items: [
      {
        title: 'Cómo conectarlo en 10 segundos (Host y Amigos desde su PC)',
        badge: 'Chrome / Edge',
        steps: [
          '1. Entra a la pestaña "Modos/Locke" y asegúrate de tener seleccionado tu nombre en "Jugador activo".',
          '2. En la tarjeta verde "Auto-Sync de Partida en Vivo", pulsa "Conectar mi .sav en Vivo".',
          '3. Selecciona tu archivo de guardado (.sav, .dsv o main) UNA sola vez.',
          '4. ¡Listo! Cada vez que guardes dentro del juego (Guardar normal del menú de Pokémon), en ~2 segundos la sala actualizará tus niveles, barras de PS y alertas de Level Cap automáticamente.',
        ],
        tip: 'El Host además tiene el botón "Buscar saves PC" para vigilar un archivo directamente desde el servidor.',
        keywords: 'auto sync sav dsv main conectar vivo melonds mgba azahar guardar automatico',
      },
      {
        title: '¿Dónde guarda cada emulador tu partida?',
        badge: 'Rutas',
        steps: [
          'melonDS (NDS): guarda un archivo .sav con el mismo nombre que tu ROM en la misma carpeta de la ROM (o en la carpeta de saves configurada en Config → Path Settings).',
          'DeSmuME (NDS): guarda un archivo .dsv en la carpeta Battery/. La app quita el pie .dsv automáticamente.',
          'mGBA / GBA.emu (GBA): guarda un archivo .sav (128 KB) junto a tu ROM .gba.',
          'Azahar / Citra (3DS): haz clic derecho sobre el juego en el emulador → "Abrir ubicación de datos de guardado" y selecciona el archivo llamado "main" (sin extensión).',
          'Ryujinx (Nintendo Switch · Espada/Escudo): clic derecho en el juego → "Abrir directorio de guardado de usuario" y selecciona el archivo "main" (~1.53 MB). El botón "Buscar saves PC" también lo detecta automáticamente.',
        ],
        keywords: 'donde esta el sav melonds desmume mgba azahar citra 3ds ryujinx switch espada escudo main ruta carpeta',
      },
      {
        title: 'Nintendo Switch (Gen 8 · Pokémon Espada / Escudo v1.3.2)',
        badge: 'Fase 2 Switch',
        steps: [
          '1. En Paso 1 elige la pestaña "Switch Gen 8 (Espada / Escudo)" y haz clic en tu dump detectado automáticamente (o pega la carpeta que contiene Romfs + main).',
          '2. En Paso 3 → Pokémon Salvajes, por defecto queda activo "Caminantes Originales · Pelea Random (Zona)": verás los Pokémon originales caminando (ej. Wooloo en Ruta 1), pero al tocarlos y entrar al combate te saldrá el Pokémon randomizado (vía módulo ExLaunch v1.3.2).',
          '3. Pulsa "Randomizar Switch (Mod Pack .zip)" (o "Generar Packs para Toda la Sala" en multijugador). Genera un .zip liviano (~2 MB) con romfs, exefs (subsdk9 + main.npdm del Title ID correcto), sdcard/config/swsh-mods-exl/config.toml y Guía Anti-Spoiler HTML.',
          '4. En Ryujinx: puedes activar "Instalar automáticamente en Ryujinx al terminar", o descomprimir el .zip copiando la carpeta del mod en mods/contents/<TitleID>/ y config.toml en sdcard/config/swsh-mods-exl/.',
        ],
        tip: 'Asegúrate de tener la actualización v1.3.2 instalada en Ryujinx para que funcione el módulo ExLaunch de caminantes ocultos.',
        keywords: 'switch gen 8 espada escudo sword shield ryujinx exlaunch caminantes overworld wooloo romfs exefs mod',
      },
      {
        title: 'Detección automática de 0 PS (Caídos) y Level Caps',
        badge: 'Seguridad Locke',
        body: 'Cada vez que guardas, el lector binario revisa los PS actuales (curHp/maxHp) de los 6 Pokémon de tu equipo. Si detecta uno con 0 PS, muestra una alerta roja en el HUD con botón de 1 clic para aplicar la Muerte en Cadena (nunca borra un vínculo sin tu confirmación). También marca con "⚠️" si algún Pokémon superó el Level Cap activo.',
        keywords: '0 ps hp vida muerto caido alerta muerte en cadena level cap',
      },
    ],
  },
  {
    id: 'randomizer',
    label: 'Glosario del Randomizer (Qué hace cada opción)',
    shortLabel: 'Randomizer',
    icon: <Dices className="h-4 w-4" />,
    intro:
      'Explicación clara de las opciones del motor Universal UPR-FVX (Gen 1–7) y del motor Offline DS para que sepas exactamente qué activa cada botón.',
    items: [
      {
        title: 'Salvajes: 1 a 1 por Área / Mapa / Global vs Aleatorio Total',
        badge: 'Encuentros',
        steps: [
          '1 a 1 por Área: reemplaza cada especie de una zona específica por otra (ej. todos los Bidoof de Ruta 201 pasan a ser Riolu, pero en Ruta 202 pueden ser otra cosa). Ideal para Lockes balanceados.',
          '1 a 1 Global: en todo el juego, cada vez que normalmente saldría Bidoof saldrá siempre la misma especie randomizada.',
          'Aleatorio Total: cada slot de encuentro es totalmente al azar (máximo caos y variedad).',
          'Fuerza Similar (BST): el reemplazo tiene un total de estadísticas base parecido al original para evitar legendarios en Ruta 1.',
        ],
        keywords: 'salvajes 1 a 1 area mapa global aleatorio fuerza similar bst',
      },
      {
        title: 'Evoluciones Fáciles, Progresivas y Sin Imposibles',
        badge: 'Evoluciones',
        steps: [
          'Quitar Evoluciones Imposibles: convierte evoluciones por intercambio (Haunter, Kadabra, Machoke, Scyther, etc.) en evolución por nivel o usando el objeto directamente.',
          'Evoluciones Fáciles (ej. Pseudos Nv. 40): baja el nivel de evoluciones tardías (como Dragonite, Tyranitar, Garchomp, Hydreigon) para que evolucionen alrededor de Nv. 40 (y 2 etapas a Nv. 30) y puedas disfrutarlos antes de la Liga.',
          'Pokémon Progresivos (crecimiento BST): si randomizas evoluciones, garantiza que la evolución siempre tenga más BST que su preevolución.',
          'Movimientos Progresivos: reordena los ataques aprendidos por nivel del más débil al más fuerte para una curva natural.',
        ],
        keywords: 'evoluciones faciles pseudos nivel 40 intercambio amistad progresivos movimientos',
      },
      {
        title: 'MTs, Tutores, Habilidades (Wonder Guard) y Tiendas',
        badge: 'Reglas Clave',
        steps: [
          'MTs Aleatorio Balanceado: da ~50% de compatibilidad con preferencia por el mismo tipo del Pokémon (equilibrado). Si quieres 100% azar sin filtro de tipo, elige "Aleatorio Total"; si quieres que todos aprendan todo, elige "Compatibilidad Total".',
          'Banear solo Wonder Guard: bloquea Superguarda para evitar muros inmortales, dejando activas Ausente e Inicio Lento por defecto.',
          'Carameloraros a 10₽: añade Carameloraros baratos al vendedor principal de las Tiendas Pokémon (ideal para subir al Level Cap sin grindear).',
          'Segunda Tienda 100% Random: randomiza completamente los objetos del segundo dependiente.',
          'Entrenadores Jefes (+1/+2 Pokémon): añade Pokémon extra a Líderes/Alto Mando/Campeón respetando siempre un máximo estricto de 6 Pokémon.',
        ],
        keywords: 'mt tutores compatibilidad balanceado wonder guard ausente inicio lento carameloraro tiendas jefes +1 +2',
      },
      {
        title: 'Guía Anti-Spoiler (.html) vs Spoiler Log (.txt)',
        badge: 'Sin Spoilers',
        body: 'Cada randomización genera dos archivos: el Spoiler Log .txt completo (para consulta total o Showdown) y la Guía de Partida Anti-Spoiler .html, que puedes abrir offline en PC o celular para buscar cómo evolucionan tus Pokémon modificados, revisar tus Level Caps tachables y ver únicamente qué jefes traen Megaevolución ("🧬 Tiene Mega") sin arruinarte sus tipos ni equipos.',
        keywords: 'guia anti spoiler html log txt mega evoluciones',
      },
    ],
  },
  {
    id: 'locke',
    label: 'Centro Locke, Check-in de Captura y Salón de la Fama',
    shortLabel: 'Locke y HoF',
    icon: <Heart className="h-4 w-4" />,
    intro:
      'Herramientas de seguimiento para tus Lockes individuales o grupales con sincronización en vivo.',
    items: [
      {
        title: 'Check-in "Primera Captura de Ruta" + Cláusula Dupes',
        badge: 'Co-op',
        steps: [
          'En cualquier ruta pendiente, pulsa el botón "🎯 Check-in".',
          'Se abre un banner en vivo para tu equipo/canal: cada compañero escribe qué Pokémon le salió, su mote y si fue Capturado, Fallado o Dupes.',
          'La app revisa automáticamente si esa especie ya fue capturada antes en tu equipo y muestra "⚠️ ¡Cláusula Dupes!" si corresponde repetir encuentro.',
          'Al pulsar "Confirmar Vínculo → Equipo" o "→ PC", se guarda para todos al mismo tiempo.',
        ],
        keywords: 'check-in primera captura ruta dupes clausula vinculo',
      },
      {
        title: 'Combate "A la par" (🚨 ¡Me comí un Trainer!) y Muerte en Cadena',
        badge: 'SoulLink',
        steps: [
          'Si alguien entra por accidente a un combate de entrenador o va contra un Líder, pulsa "🚨 ¡Me comí un Trainer!" o "🏆 ¡Combate de Jefe!".',
          'A todos en el canal les salta la alerta para esperar y entrar al combate a la par; cada uno pulsa "✅ Listo".',
          'Si al terminar cayó algún Pokémon, pulsa 💀 en esa ruta (o en la alerta de 0 PS del Auto-Sync) para aplicar Muerte en Cadena automática al vínculo correspondiente.',
        ],
        keywords: 'trainer me comi entrenador a la par listo muerte en cadena',
      },
      {
        title: 'Analizador de Debilidades y Tarjetas HD (Salón de la Fama / Caídos)',
        badge: 'Sub-pestañas',
        steps: [
          'Debilidades: cruza los 18 tipos de tus Pokémon en equipo (incluyendo inmunidades por habilidad como Levitación/Absorbe Agua y tipos randomizados si cargaste el Spoiler Log) para alertar debilidades compartidas ×3 o ×4 y tipos sin cobertura.',
          'Salón de la Fama: genera una tarjeta PNG en alta definición adaptada a tu modalidad (Solo, Dual con marcador, SoulLink o 2v2 por equipos) y también un Memorial de Caídos ("In Memoriam") listo para compartir por WhatsApp/Discord.',
        ],
        keywords: 'debilidades cobertura 18 tipos salon de la fama png memorial caidos in memoriam',
      },
    ],
  },
  {
    id: 'pokeinfo',
    label: 'PokeInfo: Captura y "¿Sobrevivo al Crítico?"',
    shortLabel: 'PokeInfo',
    icon: <BookOpen className="h-4 w-4" />,
    intro:
      'Referencia 100% offline con los 1.025 Pokémon (Gen 1–9), ratios oficiales de captura, estadísticas base y calculadora de supervivencia Locke.',
    items: [
      {
        title: 'Calculadora de Probabilidad de Captura',
        badge: 'Captura & Dex',
        steps: [
          'Busca cualquier Pokémon por nombre o Nº de Pokédex para ver sus stats base, BST y debilidades defensivas.',
          'Ajusta sus PS restantes, estado alterado (Dormido/Congelado da mayor bono), Poké Ball (Veloz, Ocaso, Turno, Buceo, Acopio, Nido, Ultra, etc.) y fórmula Gen 3–4 vs Gen 5–7.',
          'Si activaste "Ratio Mínimo de Captura" en el Randomizer, marca la casilla para simular con el catch rate subido.',
          'Te muestra el % exacto por lanzamiento, probabilidad en 5 y 10 Balls y promedio estimado.',
        ],
        keywords: 'pokeinfo captura probabilidad pokeball ocaso veloz turno catch rate pokedex',
      },
      {
        title: 'Calculadora "¿Sobrevivo al Crítico?" (Semáforo Locke)',
        badge: 'Supervivencia',
        steps: [
          'Elige el Pokémon Rival atacante (nivel, tipo del ataque, Físico/Especial, potencia, boosts, quemadura, objeto/clima) y tu Pokémon defensor (nivel, % de vida actual, boosts, Reflejo/Pantalla Luz, Mineral Evol.).',
          'Si quieres precisión exacta de tu partida, escribe tus PS Máx y Defensa/Def.Esp exactas (si los dejas vacíos, se estiman automáticamente por nivel y stats base).',
          'Elige la regla de crítico de tu juego: Gen 3–5 (×2.0) o Gen 6–9 (×1.5). Los críticos ignoran automáticamente tus +Def/+DefEsp y Reflejo/Pantalla Luz.',
          'Veredicto inmediato: 🟢 SEGURO (aguantas hasta Crit máximo), 🟡 RIESGO DE CRÍTICO (aguantas normal pero el Crit mata), o 🔴 PELIGRO LETAL (cambia o cura).',
        ],
        keywords: 'sobrevivo critico daño damage calc semaforo reflejo pantalla luz eviolite',
      },
    ],
  },
  {
    id: 'showdown',
    label: 'Pokémon Showdown, Duals y Ruleta',
    shortLabel: 'Showdown',
    icon: <Swords className="h-4 w-4" />,
    intro:
      'Pensado para hacer combates Dualocke rápidos y llevar el marcador histórico con MVP automático.',
    items: [
      {
        title: 'Exportar tu equipo a Pokémon Showdown',
        badge: 'Exportador',
        steps: [
          'Puedes importar tu equipo directo desde tu archivo .sav/.dsv/main (en Showdown o en Modos/Locke) o desde el HUD de Auto-Sync en vivo.',
          'Si cargaste tu Spoiler Log .txt, puedes autocompletar habilidades/ataques randomizados.',
          'Pulsa "Copiar formato Showdown" y pégalo en Teambuilder → Import from text en Pokémon Showdown (formato Custom Game o Anything Goes si tienen habilidades/movimientos randomizados).',
        ],
        keywords: 'showdown exportar equipo copiar teambuilder custom game',
      },
      {
        title: 'Registrar Duals con Replay de Showdown + Ruleta de Premios/Castigos',
        badge: 'Duals',
        steps: [
          'En Modos/Locke → sub-pestaña "Duals", puedes arrastrar el archivo Replay .html que descarga Showdown (o pegar el log del combate).',
          'La app detecta automáticamente al Ganador, turnos y el Pokémon MVP (el que hizo más KOs).',
          'Usa la Ruleta personalizable para sortear premios o castigos post-Dual (revivir 1 vínculo, intercambio obligatorio, sin MTs hasta la próxima medalla, etc.).',
        ],
        keywords: 'dual replay html mvp marcador ruleta premio castigo',
      },
    ],
  },
  {
    id: 'patcher',
    label: 'Mods/Parches, 3DS LayeredFS y Solución de Problemas',
    shortLabel: 'Parches y FAQ',
    icon: <Layers className="h-4 w-4" />,
    intro:
      'Cómo aplicar parches tipo Renegade Platinum, cargar mods de 3DS en Azahar/Citra y resolver los errores más comunes.',
    items: [
      {
        title: 'Aplicar parches .xdelta, .bps o .ips (ej. Renegade Platinum)',
        badge: 'Parcheador',
        steps: [
          'Ve a la pestaña "Mods/Parche", sube tu ROM base limpia (ej. Pokémon Platino USA revisión 3541) y luego el archivo de parche (.xdelta, .bps o .ips).',
          'El servidor aplica xdelta3 / BPS / IPS nativamente y te descarga la ROM ya parcheada lista para jugar.',
          'Ojo: los parches .xdelta exigen la región y revisión exacta de la ROM base (si no coincide, avisará el error).',
        ],
        keywords: 'parche xdelta bps ips renegade platinum rom base',
      },
      {
        title: 'Cómo instalar un .zip LayeredFS de 3DS (Rubí Omega / Ultrasol)',
        badge: '3DS',
        steps: [
          'Al randomizar un juego de 3DS, deja activada la opción "Exportar 3DS en formato LayeredFS (.zip rápido)": tarda segundos en vez de reconstruir 3 GB.',
          'En Azahar o Citra, haz clic derecho sobre tu juego de 3DS → "Abrir ubicación de mods".',
          'Descomprime el .zip dentro de esa carpeta (debe quedar la carpeta romfs/ directamente adentro) y abre el juego normalmente.',
        ],
        keywords: '3ds layeredfs zip azahar citra romfs rubi omega ultrasol',
      },
      {
        title: 'Preguntas Frecuentes / Solución de Problemas',
        badge: 'FAQ',
        steps: [
          '¿Por qué UPR-FVX rechaza una hackrom como Sacred Gold o Renegade Platinum? Porque UPR-FVX espera tablas originales de la ROM base limpia; para Platino/Renegade Platinum puedes usar el motor Offline DS o randomizar la ROM base limpia.',
          '¿Cómo abro la app desde mi celular? Con Iniciar_PokeRandomizer.bat abierto en tu PC, entra desde Chrome del celular a la IP Wi-Fi que aparece arriba (o a la URL de Modo Online si estás fuera de casa).',
          '¿Por qué en celular no sale el vigilante automático de .sav? Chrome de Android aún no expone la API de vigilancia de archivos en disco; en celular puedes usar el botón "Leer .sav ahora" o vigilarlo desde el PC.',
        ],
        keywords: 'error problema faq hackrom sacred gold renegade celular android wifi',
      },
    ],
  },
];

function mapTabToHelpSection(activeTab: string): HelpSectionId {
  switch (activeTab) {
    case 'tracker':
      return 'locke';
    case 'pokeinfo':
      return 'pokeinfo';
    case 'showdown':
      return 'showdown';
    case 'patcher':
      return 'patcher';
    case 'caps':
      return 'randomizer';
    default:
      return 'quickstart';
  }
}

export function HelpCenterModal({
  open,
  activeTab,
  onClose,
}: {
  open: boolean;
  activeTab: string;
  onClose: () => void;
}) {
  const [section, setSection] = useState<HelpSectionId>(() => mapTabToHelpSection(activeTab));
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (open) {
      setSection(mapTabToHelpSection(activeTab));
      setQuery('');
    }
  }, [open, activeTab]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const trimmed = query.trim().toLowerCase();

  const searchResults = useMemo(() => {
    if (!trimmed) return null;
    const hits: { chapterLabel: string; item: HelpItem }[] = [];
    for (const ch of HELP_CHAPTERS) {
      for (const item of ch.items) {
        const hay = [
          ch.label,
          item.title,
          item.badge || '',
          item.body || '',
          item.tip || '',
          (item.steps || []).join(' '),
          item.keywords,
        ]
          .join(' ')
          .toLowerCase();
        if (hay.includes(trimmed)) {
          hits.push({ chapterLabel: ch.shortLabel, item });
        }
      }
    }
    return hits;
  }, [trimmed]);

  if (!open) return null;

  const activeChapter = HELP_CHAPTERS.find((c) => c.id === section) || HELP_CHAPTERS[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-3 sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl border border-slate-700/80 bg-[#0b101d] shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-800 px-4 sm:px-5 py-3.5 bg-slate-900/80">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-500/20 border border-violet-500/40 text-violet-300">
              <HelpCircle className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold text-white truncate">
                Manual y Centro de Ayuda — PokeRandomizer Studio
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                Todo explicado paso a paso · Disponible en cualquier momento (pulsa Esc para cerrar)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-700 bg-slate-950 hover:bg-slate-800 p-2 text-slate-300 hover:text-white"
            aria-label="Cerrar ayuda"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Search + Chapter Pills */}
        <div className="border-b border-slate-800/80 px-4 sm:px-5 py-3 space-y-2.5 bg-slate-950/60">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder='Buscar cualquier tema (ej. "melonDS", "2v2", "LayeredFS", "crítico", "dupes", "online", "carameloraro")...'
              className="w-full rounded-xl border border-slate-700 bg-slate-900 pl-9 pr-3 py-2 text-xs sm:text-sm text-white outline-none focus:border-violet-400"
            />
          </div>

          {!trimmed && (
            <div className="flex flex-wrap gap-1.5">
              {HELP_CHAPTERS.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setSection(ch.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-all ${
                    section === ch.id
                      ? 'border-violet-400 bg-violet-500/25 text-white'
                      : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                  }`}
                >
                  {ch.icon}
                  <span>{ch.shortLabel}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-auto p-4 sm:p-5 space-y-3.5">
          {searchResults ? (
            searchResults.length === 0 ? (
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-6 text-center text-xs text-slate-400">
                No se encontraron temas para <strong className="text-white">"{query}"</strong>. Prueba con palabras como{' '}
                <span className="text-violet-300">melonDS</span>, <span className="text-violet-300">2v2</span>,{' '}
                <span className="text-violet-300">crítico</span> o <span className="text-violet-300">MTs</span>.
              </div>
            ) : (
              <>
                <div className="text-xs font-bold text-slate-400">
                  {searchResults.length} resultado{searchResults.length === 1 ? '' : 's'} para "{query}"
                </div>
                {searchResults.map(({ chapterLabel, item }, i) => (
                  <HelpTopicCard key={i} item={item} chapterTag={chapterLabel} />
                ))}
              </>
            )
          ) : (
            <>
              <div className="rounded-xl border border-violet-500/30 bg-violet-500/10 px-3.5 py-2.5 flex items-start gap-2.5">
                <Sparkles className="h-4 w-4 text-violet-300 shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-extrabold text-white">{activeChapter.label}</div>
                  <p className="text-xs text-violet-100/90 mt-0.5">{activeChapter.intro}</p>
                </div>
              </div>

              {activeChapter.items.map((item, idx) => (
                <HelpTopicCard key={idx} item={item} />
              ))}
            </>
          )}
        </div>

        {/* Modal Footer */}
        <div className="border-t border-slate-800 px-4 sm:px-5 py-2.5 bg-slate-900/70 flex items-center justify-between text-[11px] text-slate-400">
          <span>Consejo: puedes abrir esta guía desde cualquier pestaña usando el botón "Ayuda" arriba.</span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-violet-600 hover:bg-violet-500 px-3.5 py-1.5 text-xs font-extrabold text-white"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
}

function HelpTopicCard({ item, chapterTag }: { item: HelpItem; chapterTag?: string }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/65 p-4 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-extrabold text-white">{item.title}</h3>
        <div className="flex items-center gap-1.5">
          {chapterTag && (
            <span className="rounded-full bg-slate-800 border border-slate-700 px-2 py-0.5 text-[10px] font-bold text-slate-300">
              {chapterTag}
            </span>
          )}
          {item.badge && (
            <span className="rounded-full bg-cyan-500/15 border border-cyan-500/35 px-2.5 py-0.5 text-[10px] font-bold text-cyan-200">
              {item.badge}
            </span>
          )}
        </div>
      </div>

      {item.body && <p className="text-xs text-slate-300 leading-relaxed">{item.body}</p>}

      {item.steps && item.steps.length > 0 && (
        <ul className="space-y-1.5 text-xs text-slate-200 leading-relaxed">
          {item.steps.map((st, idx) => (
            <li key={idx} className="flex items-start gap-2">
              <span className="text-violet-400 font-bold select-none">•</span>
              <span>{st}</span>
            </li>
          ))}
        </ul>
      )}

      {item.tip && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-[11px] text-emerald-200">
          💡 <strong>Tip:</strong> {item.tip}
        </div>
      )}
    </div>
  );
}
