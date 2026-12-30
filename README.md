# PokeRandomizer Studio v2.6 — Servidor Central Multijugador & Universal (Gen 1–8 · Switch)

Aplicación web moderna en español para **Desktop y Celular**, conectada a **Universal Pokémon Randomizer FVX v1.6.4** (Gen 1–7: GB, GBC, GBA, NDS, 3DS) y al motor **Nintendo Switch Gen 8 (Pokémon Espada y Escudo v1.3.2 + ExLaunch)**, con **Servidor Multijugador desde el inicio**, **Caminantes Originales con Combate Random en Switch**, **Auto-Sync de `.sav` / `main` en vivo** (incluyendo Ryujinx), **Modo Online en 1 clic**, **PokeInfo** y un modo **100% offline en un solo archivo HTML** para DS.

## Instalación en un PC nuevo (Windows · Cero instalaciones)

**No necesitas instalar Node.js, Java ni Python manualmente.**

* **Modo Paquete Portable Todo-en-Uno (recomendado para compartir):**
  1. En tu PC ejecuta `npm run build:portable` para generar `release\PokeRandomizer-Studio-v2.6-Portable.zip` (ya trae adentro Node.js portable, Python 3 portable, Java 25 portable + UPR-FVX, motor Switch Gen 8 + ExLaunch, `xdelta3.exe` y el servidor precompilado **sin `node_modules`**).
  2. En cualquier otro PC Windows, solo descomprime el `.zip` y haz **doble clic en `Iniciar_PokeRandomizer.bat`**.
* **Modo desde GitHub (`git clone` / `.zip` del repo):**
  1. Descomprime la carpeta y haz **doble clic en `Iniciar_PokeRandomizer.bat`** (o ejecuta `powershell -ExecutionPolicy Bypass -File .\setup.ps1`).
  2. Si el PC no tiene Node.js ni Python instalados, `setup.ps1` descarga automáticamente las versiones portables oficiales dentro de `engine/` (sin instaladores ni permisos de administrador), instala UPR-FVX v1.6.4 + Java 25 portable, el motor Switch Gen 8 y `xdelta3.exe`, crea el acceso directo en el Escritorio y abre la app en ventana nativa.
  3. Si algún día mueves la carpeta, ejecuta `Crear_Acceso_Directo.bat` para actualizar el acceso directo.

## Cómo usarlo

* **PC local:** abre `http://localhost:4173` (se abre solo al iniciar `Iniciar_PokeRandomizer.bat`).
* **Celular en la misma red Wi-Fi:** abre la IP LAN (`http://192.168.x.x:4173`) mostrada arriba.
* **Amigos en otras casas (Internet):** crea una sala en Paso 2 y pulsa **`🌐 Activar Modo Online (Internet)`** para generar un túnel HTTPS público (`trycloudflare.com`) sin tocar el router.
* **Modo Offline sin PC (archivo único HTML):**
  ```powershell
  npm run build:single
  ```
  Genera `dist-single/index.html`, listo para abrir en cualquier navegador sin servidor.

## Funcionalidades principales (v2.5)

1. **Lobby Multijugador y Servidor Central desde el inicio (Paso 2):**
   * **4 modalidades:** **Solo (1P)**, **Dualocke Competitivo (2–4P Todos vs Todos)**, **SoulLink Cooperativo (2–4P)** y **SoulDual 2v2 (4P: Equipo A vs Equipo B con Reroll de equipos al azar y Canales Privados Anti-Espía dentro de 1 solo servidor)**.
   * **Generador de Packs para Toda la Sala:** el Host carga la ROM base una sola vez y el servidor genera automáticamente la **ROM randomizada + Guía Anti-Spoiler `.html` + Spoiler Log `.txt`** para cada jugador con las mismas reglas y su semilla individual, descargables desde su link personal (`?room=SL-XXXX&player=...`).
   * **Persistencia en disco:** las salas se guardan automáticamente en `engine/rooms/`.
2. **Auto-Sync de `.sav` / `.dsv` / `main` en Vivo (melonDS, mGBA, DeSmuME, Azahar/Citra):**
   * Cada jugador (Host o amigo desde su navegador Chrome/Edge) vincula su archivo de guardado una sola vez y al guardar en el juego se actualizan automáticamente su equipo, barras reales de **PS (`curHp / maxHp`)**, alertas de **Level Cap** y detección automática de Pokémon en **`0 PS`** con botón de 1 clic para Muerte en Cadena.
   * Incluye auto-detector de carpetas de saves en el PC del Host.
3. **Randomizer Universal (Gen 1–7) + Guía Anti-Spoiler HTML:**
   * Soporta `.gb`, `.gbc`, `.gba`, `.nds`, `.3ds`, `.cia`, `.cxi`, presets de 1 clic y códigos compartibles **`PRS2-...`**.
   * Escalado de niveles paso `1%`, baneo independiente de *Wonder Guard*, evoluciones facilitadas (pseudolegendarios a Nv. 40), Carameloraros a 10₽ + segunda tienda 100% aleatoria, jefes con Pokémon extra (tope estricto 6), Megas (Gen 6–7), MTs infinitas, MOs olvidables, salida **3DS LayeredFS `.zip`** y **Guía Anti-Spoiler HTML** con buscador de evoluciones y aviso sutil `🧬 Tiene Mega`.
4. **Centro Locke, Debilidades, Duals y Salón de la Fama:**
   * **Check-in "Primera Captura de Ruta"** en vivo con detector automático de **Cláusula Dupes**.
   * **Alerta "🚨 ¡Me comí un Trainer!"** (a la par) y **Muerte en Cadena** aislada por equipo en 2v2.
   * **Analizador de Debilidades (18 tipos + inmunidades por habilidad + tipos randomizados)**.
   * **Marcador de Duals** con importador de Replays `.html` de Pokémon Showdown (Ganador + MVP) y **Ruleta personalizable**.
   * **Tarjetas PNG HD:** Salón de la Fama + Memorial de Caídos (*In Memoriam*).
5. **PokeInfo (100% Offline · 1.025 Pokémon Gen 1–9):**
   * **Calculadora exacta de Probabilidad de Captura** + Mini-Pokédex con stats base y debilidades.
   * **Calculadora `"¿Sobrevivo al Crítico?"`** con semáforo Locke (🟢 Seguro / 🟡 Riesgo de Crítico / 🔴 Peligro Letal), soporte Gen 3–5 (`×2.0`) vs Gen 6+ (`×1.5`) e ignorado automático de boosts defensivos/pantallas en críticos.
6. **Showdown, Level Caps, Parcheador y Centro de Ayuda (`❓ Ayuda`):**
   * Exportador de equipos desde `.sav` a Pokémon Showdown, parcheador nativo **`.xdelta` / `.bps` / `.ips`** y **Manual Interactivo buscable** accesible desde cualquier pestaña.

## Aviso Legal

Este repositorio no incluye ni distribuye ROMs comerciales ni archivos con derechos de autor de Nintendo / Game Freak / The Pokémon Company. Usa únicamente backups legales de tus propios juegos.
