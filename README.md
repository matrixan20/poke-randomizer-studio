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

## Funcionalidades actuales (v2.3 — Suite Completa Gen 1 a Gen 7)

1. **Randomizer Universal (Gen 1–7) + Guía Anti-Spoiler HTML:**
   * Auto-detección de ROM (`.gb`, `.gbc`, `.gba`, `.nds`, `.3ds`, `.cia`, `.cxi`), presets de 1 clic y código **`PRS2-...`** compartible por WhatsApp.
   * Escalado de niveles paso **`1%`** (`-50%` a `+100%`), baneo independiente de **Superguarda (*Wonder Guard*)**, **evoluciones facilitadas** (pseudolegendarios a Nv. 40), **Carameloraro a 10₽** en tienda principal + segundo vendedor 100% aleatorio, jefes hasta `+5` (tope estricto 6), Megas (Gen 6–7), MTs infinitas, MOs olvidables, ataques/stats actualizados (*Chupavidas* 80 BP), salida **3DS LayeredFS `.zip`** y **Spoiler Log `.txt`**.
   * **📘 Guía de Partida Anti-Spoiler (`Guia_<Juego>_<Semilla>.html`):** archivo web 100% offline con **buscador instantáneo de evoluciones modificadas**, Level Caps interactivos (con aviso sutil **`🧬 Tiene Mega`** solo si el jefe lleva Mega, sin spoilear su tipo), reglas/QoL y zona de spoilers protegida.
2. **Modos de Juego y Centro Locke (Solo · Dualocke · SoulLink · SoulDual 2v2):**
   * **4 modalidades reales:** **Solo (1P)**, **Dualocke Competitivo (2–4P Todos contra Todos)**, **SoulLink Cooperativo (2–4P unidos)** y **SoulDual 2v2 (4P: Equipo A vs Equipo B, con muerte en cadena solo dentro de cada pareja)**.
   * **Links de Invitación por Jugador (`?room=SL-XXXX&player=...`):** comparten exactamente las **mismas reglas** (`PRS2-...`) y asignan automáticamente una **semilla propia** a cada jugador, conectándolos directo a la **Sala Co-op en Vivo (SSE)** con alerta **"🚨 ¡Me comí un Trainer! (Esperar)"** y check-in *Listo*.
   * **🛡️ Analizador de Debilidades y Cobertura (18 tipos):** debilidades `×4`/`×2`, inmunidades por habilidad, cobertura ofensiva y **tipos randomizados** automáticos desde el Spoiler Log.
   * **⚔️ Marcador de Duals + Replays de Showdown (`.html`/log) + 🎡 Ruleta de Recompensas/Castigos.**
   * **🏆 Salón de la Fama PNG HD (1600px) + 🕊️ Memorial de Caídos "In Memoriam" PNG.**
3. **📘 PokeInfo (100% Offline):**
   * **Calculadora exacta de Probabilidad de Captura (Gen 3–7)** con ratios reales para los 1.025 Pokémon, slider de HP%, estados, 11 Poké Balls, turno, noche/cueva y soporte del *Min Catch Rate* del randomizer.
   * **Mini-Pokédex Rápida:** stats base con barras, BST y tabla defensiva de cualquier Pokémon (con detección de cambios del Spoiler Log).
4. **Level Caps:** extrae los caps exactos (`{LVLC}`) del Spoiler Log de tu ROM (o los recalcula por juego con tu `%` de entrenadores) + validador antitrampas para tu equipo de 6.
5. **Exportador a Pokémon Showdown + Importador de `.sav` / `.dsv` / `main`:** arrastra tu partida guardada real (GBA Gen 3, NDS Gen 4/5 melonDS/DeSmuME/Lemuroid, 3DS Gen 6/7 Citra/Azahar) para leer tu equipo vivo con IVs, EVs, naturaleza, habilidad, objeto y ataques + análisis de cobertura en vivo.
6. **Mods y Parcheador:** parcheador nativo **`.xdelta` (`xdelta3`) + `.bps` + `.ips`** + catálogo curado de mods (Gen 3–7).

## Roadmap — Fase 2 (en preparación)

* **Gen 8 Switch (Pokémon Espada / Escudo):** integración con motor FlatBuffers / `pkNX` leyendo directo desde tu carpeta `romfs`/`exefs` local y generando mods **LayeredFS `.zip`** livianos (para Ryujinx, Eden/Sudachi/Citron y Atmosphère) + su `.txt` y Guía Anti-Spoiler HTML.

## Aviso Legal

Este repositorio no incluye ni distribuye ROMs comerciales ni archivos con derechos de autor de Nintendo / Game Freak / The Pokémon Company. Usa únicamente backups legales de tus propios juegos.
