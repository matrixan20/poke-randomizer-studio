# PokéRandomizer Studio — Contexto Técnico, Decisiones y Bugs Resueltos

> Documento de traspaso para continuar el desarrollo en otro PC / nuevo chat con todo el contexto real de producción y pruebas hechas hasta el commit `78c0718` (2026-12-31).

---

## 1. Estado actual del proyecto

- **Repo:** `https://github.com/matrixan20/poke-randomizer-studio` (rama `main`)
- **Motores integrados:**
  - **Gen 1–7 (GB/GBC/GBA/NDS/3DS):** UPR-FVX v1.6.4 ejecutado vía `scripts/UprCliRunner.class` (Java 17 reflection launcher sobre el JRE 25 embebido de UPR-FVX).
  - **Gen 8 Switch (Pokémon Espada/Escudo v1.3.2 + ExLaunch):** `engine/swsh-engine` (`CustomSwShRandomizer.ps1` + `src/core/universal/swshEncoder.ts` + `server/swshRunner.ts`).
    - Modo de encuentros preferido por el usuario: **Pokémon caminantes vanilla (`visible_mode = "vanilla"`) y Pokémon de combate random (`battle_mode = "zone"`)**.
    - **Intercambio Prodigioso (`inGameTradesMode: 'wonder_trade'`):** parchea los 23 intercambios NPC en `field_trade.bin` de SwSh para aceptar cualquier Pokémon (`RequiredSpecies = 0`, `RequiredForm = 0xFF`, `RequiredNature = 25`, `RequiredGender = 0`) a cambio de uno aleatorio.
  - **Modo Portable sin instalar Node/Python:** `scripts/build-server.mjs` → `dist-server/server.mjs` (~144 KB, cero `node_modules`), `setup.ps1` auto-descarga Node/Python portables y `scripts/build-portable.ps1` genera el `.zip` todo-en-uno.
  - **Salas Multijugador en Tiempo Real (Solo / Dualocke / SoulLink / SoulDual 2v2):** persistidas en disco (`engine/rooms/`), Packs por jugador (ROM/LayeredFS/Switch Mod + Guía Anti-Spoiler HTML + Spoiler `.txt`), Auto-Sync en vivo de `.sav`/`.dsv`/`main` (Gen 3–8 incluyendo `SwishCrypto` + `SCBlock` + `PK8` de Ryujinx) y Túnel Público 1-clic.

---

## 2. Reglas del usuario ya implementadas (NO romper en futuros cambios)

1. **Rutas vs Eventos / Estáticos / Regalos (`src/core/universal/lockeRoutes.ts`, `soullink.ts`, `LockeTrackerTab.tsx`):**
   - Los Pokémon de evento/regalo/estáticos **NO cuentan como Pokémon de ruta**:
     - En Hoenn (`oras` y `emerald`): **`Inicial (Villa Raíz)`** (`kind: 'event'`) está **separado** de **`Ruta 101`** (`kind: 'route'`).
     - Incluidos como **`🎁 Evento / Estático`** separados: **Pikachu Coqueta**, **Fósil (Ciudad Férrica)**, **Huevo Wynaut**, **Isla del Sur (Lati@s)**, **Castform**, **Kecleon Estático (Ruta 120)**, **Electrode Estáticos**, **Groudon/Kyogre**, **Beldum**, además de todas las rutas de Hoenn (`101–134`).
   - `syncLivePartyIntoRun` asigna el primer Pokémon al hueco `Inicial` y las capturas normales solo a huecos `route` (nunca pisa eventos ni rutas marcadas como `missed`).
   - Partidas ya iniciadas se actualizan en 1 clic con el botón **`+ XX Rutas/Eventos`** (`syncPresetRoutesIntoRun`) sin perder capturas.

2. **Regla Shiny en SoulLink (`soullink.ts`, `LockeTrackerTab.tsx`):**
   - **1er encuentro de ruta es Shiny:** cuenta como el Pokémon normal de esa ruta (vinculado normal).
   - **2do+ encuentro es Shiny:** el usuario prefiere la **Opción 1 (Reemplazo de Vínculo por acuerdo)**: el jugador cambia su Pokémon en un vínculo vivo por el Shiny y activa el botón **`✨`** de su casilla (borde dorado, mantiene el vínculo 6v6 y la muerte en cadena).
   - También existe el botón `+ ✨ Shiny Comodín` (sin vínculo) para modos Solo/Dual si se abre manualmente una tarjeta dorada vacía antes de sincronizar.

3. **Ruta fallada (`❌ Falló` / `status: 'missed'`):**
   - Si el primer Pokémon de ruta muere o escapa, el botón **`❌ Falló`** cierra la ruta sin Pokémon (`❌ Ruta perdida (sin Pokémon)`).
   - `syncLivePartyIntoRun` salta automáticamente las rutas `missed`.

4. **Host único con ROM:**
   - Solo el Host sube/randomiza la ROM en la sala; los demás descargan su pack directo del enlace.
   - En Gen 1–5 descargan la ROM completa; en 3DS, con `LayeredFS` activado descargan un `.zip` liviano (~22–35 MB, requiere ROM base en Citra/Azahar) y con `LayeredFS` desactivado descargan el `.cxi` completo (solo necesitan emulador).

---

## 3. Bugs reales descubiertos y cómo se resolvieron (CRITICAL)

### A. UPR-FVX v1.6.4 CLI fallaba con TODAS las ROMs de 3DS (`.3ds`/`.cia`/`.cxi`)
- **Síntoma original:** `"Formato o ROM no reconocida por UPR-FVX"` al randomizar *Pokémon Alpha Sapphire (USA) (Rev 2).3ds* (aunque la ROM estaba 100% desencriptada `NoCrypto = True`).
- **3 bugs upstream encontrados en `UPR-FVX.jar`:**
  1. `CliRandomizer.romOpener` nunca llama a `setExtraMemoryAvailable(true)` en modo CLI → fallaba siempre con `EXTRA_MEMORY_NOT_AVAILABLE` incluso con `-Xmx4608M`.
  2. `CliRandomizer.performDirectRandomization` descartaba `GameRandomizer$Results` → si había una excepción interna, imprimía `"Randomized successfully!"` con código de salida `0`, sin carpeta de salida y un `.log` vacío de 3 bytes (solo BOM UTF-8).
  3. En Gen 6 ORAS, `Gen6RomHandler.getFieldItemIds()` lee `240` objetos (`0xB64 + 240*12 = 5796` bytes) pero `setFieldItemIds()` itera hasta `AMX.decData.length` (`7788` bytes) → `NoSuchElementException`.
- **Solución implementada:**
  - `scripts/UprCliRunner.java` compilado a `scripts/UprCliRunner.class` (**bytecode Java 17 con reflexión pura**, NO cambiar a ejecución directa `.java` porque el JRE 25 embebido de UPR-FVX no trae el módulo `jdk.compiler`).
  - Activa `setExtraMemoryAvailable(true)`, valida `wasSaveSuccessful()`/`getException()` y detecta el desfase de longitud AMX en Gen 6 antes de mutar la ROM para omitir de forma segura solo `FieldItemsMod` en esa revisión.
  - Verificado E2E en ROMs reales: **Alpha Sapphire (Rev 2) `.3ds`** (19 s, 35.3 MB LayeredFS, 3.69 MB log), **Ultra Sun `.3ds`** (38 s, 521 MB LayeredFS, 5.54 MB log) y **HeartGold `.nds`** (20 s, 126 MB ROM).
  - `zipDirectory()` en `server/index.ts` cambiado a `.NET ZipFile::CreateFromDirectory(..., Fastest)` (evita el límite de 2 GB y lentitud de `Compress-Archive`).

### B. Servidor oculto antiguo seguía respondiendo en puerto `4173`
- **Causa:** `scripts/launch-desktop.ps1` lanza Node con `-WindowStyle Hidden` y si el puerto `4173` ya está escuchando, reutiliza el proceso viejo.
- **Regla para desarrollo:** Tras editar `server/index.ts`, siempre compilar (`npm run build:server`) y reiniciar el proceso Node que escucha en el puerto `4173`. Cambios solo en `src/` (frontend) bastan con `npm run build` + `F5` en el navegador (sin cortar el túnel).

### C. Túneles públicos (`trycloudflare.com`, `localhost.run`, `Serveo`)
- **Problemas reales observados:**
  1. `trycloudflare.com` a veces demora en propagar DNS o devuelve `NXDOMAIN` en `kevin.ns.cloudflare.com` aunque `cloudflared` muestre `readyConnections: 1`.
  2. **Serveo (`*.serveousercontent.com`)** dispara alerta de sitio peligroso en Chrome/Edge (Safe Browsing / SmartScreen por reputación del dominio compartido) y **corta descargas grandes (~10–22 MB)** a los ~12 segundos (`other side closed`).
  3. `a.pinggy.io` no funcionó en la red del usuario (`127.199.0.1`).
- **Solución implementada en `server/index.ts`:**
  - `startOnlineTunnel()` prueba en orden estricto **sin alertas primero**:
    1. **Cloudflare** (`*.trycloudflare.com`, espera hasta ~20 s de propagación DNS con `fetch` real a `/api/status`).
    2. **`localhost.run`** (`*.lhr.life` vía `ssh.exe` nativo de Windows, espera ~15 s para warmup TLS).
    3. **Serveo** (`*.serveousercontent.com`, solo último recurso).
  - `/api/download/` ahora soporta **`Accept-Ranges: bytes` + `206 Partial Content`** para reanudar descargas.
  - Para descargas grandes sin alertas ni límites con amigos, la alternativa recomendada es **Radmin VPN / Tailscale** apuntando a `http://<IP-VPN>:4173`.

### D. Auto-Sync de partidas 3DS (`main` sin extensión en `AppData`)
- **Problemas reales observados:**
  1. El selector de archivos con `accept=".sav,.dsv,*"` y `showOpenFilePicker({ types: ... })` ocultaba el archivo `main` (sin extensión) en Windows → **resuelto** quitando los filtros restrictivos en `LiveSaveSyncPanel.tsx`, `LockeTrackerTab.tsx` y `ShowdownTab.tsx`.
  2. Chrome/Edge bloquea `showOpenFilePicker()` dentro de `C:\Users\...\AppData\...` (*"contiene archivos del sistema"*):
     - **Host:** usar **"Detectar Emulador (PC)"** (vigilante del servidor Node, sin bloqueo de Chrome). Se corrigió `maxDepth` de `6` → **`10`** en `discoverEmulatorSaves()` (`server/index.ts`) porque la ruta real de Citra/Azahar (`sdmc/Nintendo 3DS/.../title/00040000/<tid>/data/00000001/main`) tiene profundidad 9.
     - **Amigos en Chrome remoto:** usar **"Leer .sav ahora"** (sí permite abrir `main` en `AppData`) o mover la carpeta SDMC personalizada de Citra fuera de `AppData` (ej. `C:\CitraSD`) para tener Auto-Sync automático en vivo desde Chrome.

### E. Optimización de Citra en este PC (RTX 3060)
- `qt-config.ini` en el PC principal fue ajustado a **Vulkan**, **Async Shader Compilation ON**, **4x Nativa**, **Filtro de texturas: Ninguno** y **Modo 3D: Apagado** (respaldo en `qt-config.ini.bak`).

### F. Mejoras v2.7 (Conexiones, Usabilidad 3DS, Auto-nombre, Cantidad de Pokémon de Líderes y Mods por Juego)
- **Conexiones más estables (`server/index.ts`):**
  - `cloudflared` prioriza `--protocol http2` (TCP 443) antes de QUIC UDP para evitar cortes de routers/ISP.
  - Heartbeat SSE cada 20 s (`: ping\n\n` + `X-Accel-Buffering: no`) para evitar cortes en túneles.
  - Auto-detección de interfaces VPN (`Radmin VPN 26.x`, `Tailscale 100.64+`, `ZeroTier`, `Hamachi`) expuestas en `/api/status` (`vpnUrls`) con botón de 1 clic para descargas rápidas sin cortes.
- **Auto-nombre al conectarse (`POST /api/coop/:code/join-player`):**
  - Un solo link universal (`/?room=SL-XXXX`): cada amigo escribe su propio nombre y reclama un cupo libre al entrar.
- **Modos/Locke limpio (`LockeTrackerTab.tsx`):**
  - Eliminada la partida fantasma de Platino al abrir vacío; estado inicial limpio (Crear o Unirse).
  - Formulario "Nueva partida" colapsado por defecto detrás del botón `+ Nueva partida`.
  - Interfaz separada según la modalidad elegida (`Solo` sin Duals ni Co-op; `Dualocke` sin alertas de SoulLink; `SoulLink` sin Duals; `SoulDual 2v2` completo con Canal Privado).
- **Cantidad de Pokémon de Líderes (`levelCaps.ts`, `LevelCapsTab.tsx`, `guideGenerator.ts`):**
  - Cada líder/jefe muestra su cantidad de Pokémon ajustada por `trainersBossExtraPokemon` (tope estricto 6) tanto en la pestaña Level Caps como en la Guía Anti-Spoiler HTML.
- **Mods por juego verificados + guía clara de 3DS (`mods.ts`, `PatcherTab.tsx`, `SessionLobbyPanel.tsx`, `App.tsx`):**
  - Catálogo ampliado a **20 mods oficiales auditados (Gen 3–8)** con fuentes verificadas (`sourceLabel` + enlaces HTTP verificados; corregidos 3 IDs rotos de foros antiguos y 2 enlaces genéricos), incluyendo Sin Bordes + 60 FPS 3DS, Rutile Ruby/Star Sapphire, Rising Ruby, Eternal X/Wilting Y, Supernova Sun/Penumbra Moon, Photonic Sun, Divine Sword/Blessed Shield, Switch 60 FPS (`theboy181`), Renegade Platinum, Following Renegade ES, Sacred Gold, Boundless Black 2, Blaze Black 2 Redux, Radical Red, Emerald Imperium, Unbound, Inclement Emerald y Modern Emerald.
- **Calculadora de Captura completa (`catchCalculator.ts`, `typeData.ts`, `PokeInfoTab.tsx`):**
  - Incluye las **21 Poké Balls con ratio distinto** (Poké, Super, Ultra, Master, Veloz, Ocaso, Turno, Malla, Nido, Buceo, Acopio, Nivel, Cebo, Rápida, Peso, Luna, Amor, Ensueño, Ente, Safari y Competi), pesos oficiales (`weightKg`) para los 1.219 Pokémon/formas, detección automática de Velocidad Base ≥ 100, familia Piedra Lunar y Ultraentes, fórmulas separadas para Gen 3–4 / Gen 5–6 / Gen 7 / Gen 8–9 y `%` en vivo en cada botón.
- **Privacidad Real Anti-Spoiler en Dualocke y SoulDual 2v2 (`soullink.ts`, `server/index.ts`, `LockeTrackerTab.tsx`, `SessionLobbyPanel.tsx`, `App.tsx`):**
  - Filtrado **en el servidor (REST + SSE por cliente)** y en la UI: en **Dualocke (FFA)** cada jugador solo recibe/ve su propio equipo, `.sav` en vivo, alertas de 0 PS, capturas, caídos, notas de muerte, Shinies Comodín, debilidades, seed, Guía y `.txt`. En **SoulDual 2v2**, cada pareja ve a su compañero SoulLink y nunca al equipo rival.
  - `POST /api/coop/:code/state` fusiona por ámbito (`mergeScopedRunUpdate` con `actorPlayerId`) para que editar tus rutas jamás borre los datos ocultos del rival.
  - En **Salón de la Fama** existe el botón *"Fin de partida: Revelar todos para Tarjeta Final"* (`?revealAll=1`) para generar la tarjeta grupal completa recién al terminar la aventura.

---

## 4. Comandos útiles de verificación

```powershell
# Compilar frontend (dist/) + servidor standalone (dist-server/server.mjs)
npm run build

# Solo servidor standalone
npm run build:server

# Suite de pruebas del motor (Gen 1-8, saves, Locke Tracker, Wonder Trade)
npm run test:engine

# Si modificas scripts/UprCliRunner.java, recompilar con JDK 17 (--release 17)
javac --release 17 scripts/UprCliRunner.java

# Empaquetar ZIP portable todo-en-uno
npm run build:portable
```
