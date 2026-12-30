# PokeRandomizer Studio v2 — Universal (Celular & Desktop)

Interfaz web moderna en español (estilo Boundless/CoachDex con explicaciones claras en cada opción) conectada al motor oficial de **Universal Pokémon Randomizer FVX v1.6.4** (Java 25 portable incluido) para **Gen 1 a Gen 7** (GB, GBC, GBA, NDS y 3DS), más un modo **100% offline en un solo archivo HTML** para DS cuando no estás cerca del PC.

## Instalación en un PC nuevo (1 comando)

Requisitos previos: **Node.js 20+** y **Git**.

```powershell
git clone https://github.com/matrixan20/poke-randomizer-studio.git
cd poke-randomizer-studio
powershell -ExecutionPolicy Bypass -File .\setup.ps1
```

`setup.ps1` instala las dependencias de Node, descarga automáticamente **UPR-FVX v1.6.4** (con su Java 25 portable) y **`xdelta3.exe`**, compila el frontend y ejecuta las pruebas del motor.

## Cómo iniciarlo

* **Modo Universal (Gen 1–7 + 3DS + Parcheador `.xdelta`):** haz doble clic en `Iniciar_PokeRandomizer.bat` (o ejecuta `npm run server`).
  * Abre `http://localhost:4173` en tu PC.
  * Para usarlo desde tu celular en la misma red Wi-Fi, abre el enlace LAN (`http://192.168.x.x:4173`) que aparece en la consola y en la barra superior.
* **Compilar modo Offline sin PC (archivo único HTML):**
  ```powershell
  npm run build:single
  ```
  Genera `dist-single/index.html`, que puedes copiar al celular y abrir en Chrome sin servidor ni internet.

## Funcionalidades actuales (v2 — Gen 1 a Gen 7)

1. **Randomizer Universal (Gen 1–7):**
   * Auto-detección de ROM (`.gb`, `.gbc`, `.gba`, `.nds`, `.3ds`, `.cia`, `.cxi`), presets de 1 clic y código **`PRS2-...`** compartible por WhatsApp.
   * Escalado de niveles paso **`1%`** (`-50%` a `+100%`).
   * Baneo independiente de **Superguarda (*Wonder Guard*)** sin tocar *Ausente* ni *Inicio Lento*.
   * **Evoluciones facilitadas** (pseudolegendarios a Nv. 40, quita evoluciones imposibles por intercambio/ubicación/felicidad excesiva).
   * **Tiendas:** agrega **Carameloraro a 10₽** en la tienda principal + segundo vendedor **100% aleatorio**.
   * **Entrenadores Jefes:** `+1` a `+5` Pokémon extra con **tope estricto de 6**.
   * **Megas (Gen 6–7):** habilidades de Mega aleatorias, Megas en entrenadores/estáticos.
   * **Calidad de vida:** MTs infinitas, MOs olvidables, ataques/stats actualizados a última generación (ej. *Chupavidas* 80 BP), textos instantáneos, tutorial de captura aleatorio, Sin EVs, paletas, tabla de tipos, salida **3DS LayeredFS `.zip`** y **Spoiler Log `.txt`**.
2. **Level Caps:** extrae los caps exactos (`{LVLC}`) del Spoiler Log de tu ROM (o los recalcula por juego con tu `%` de entrenadores) + validador antitrampas para tu equipo de 6.
3. **Exportador a Pokémon Showdown:** lee tu Spoiler Log o arma tu equipo de 6 y copia en 1 clic en formato válido para Duals/Showdown.
4. **Mods y Parcheador:** parcheador nativo **`.xdelta` (`xdelta3`) + `.bps` + `.ips`** + catálogo curado de mods (Gen 3–7).

## Roadmap — Fase 2 (en preparación)

* **Gen 8 Switch (Pokémon Espada / Escudo):** integración con motor FlatBuffers / `pkNX` leyendo directo desde tu carpeta `romfs`/`exefs` local y generando mods **LayeredFS `.zip`** livianos (para Ryujinx, Eden/Sudachi/Citron y Atmosphère).
* **Guía de Partida Interactiva Anti-Spoiler (`HTML` + `.txt`):** buscador rápido de evoluciones modificadas, reglas, semilla y Level Caps **sin spoilear** equipos de jefes ni rutas (sección de spoilers bloqueada tras un botón de confirmación).
* **Importador de `.sav` → Pokémon Showdown:** arrastrar la partida guardada para exportar el equipo real (IVs, EVs, naturaleza, habilidad, objeto y ataques) directo a Showdown para Duals.
* **Tracker de Locke / Dualocke:** registro de capturas por ruta, vivos/muertos y alertas contra Level Caps.

## Aviso Legal

Este repositorio no incluye ni distribuye ROMs comerciales ni archivos con derechos de autor de Nintendo / Game Freak / The Pokémon Company. Usa únicamente backups legales de tus propios juegos.
