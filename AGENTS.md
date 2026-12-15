# Leo Edición — guía para agentes (ChatGPT/Codex, Claude, etc.)

App web gratis para traducir prédicas (5F Church, Apóstol Kathryn Krick, Profeta GeorDavie) con
subtítulos quemados: español en AMARILLO arriba e inglés en BLANCO abajo, en UN solo video.
Dueño: Leo. Respuestas y textos de la app en español rioplatense (voseo).

## Reglas fijas
- Todo GRATIS: nada de APIs pagas, tarjetas ni claves nuevas. El video nunca sale del equipo del usuario.
- Pensada primero para CELULAR (Chrome Android) y después computadora.
- Un push a `main` se publica solo en Vercel: https://leo-edicion.vercel.app
- No pongas secretos en el código. El único secreto (BLOB_READ_WRITE_TOKEN) vive en Vercel.

## Dónde está cada cosa
- `src/components/Editor/ToolApp.astro` — editor estilo CapCut (línea de tiempo, paneles, exportar, celular en `@media (max-width: 1023px)`).
- `src/lib/editor/fastBurner.ts` — exporta el video (WebCodecs + mp4-muxer), cortes, música, capas, dividir en partes.
- `src/lib/editor/whisper.ts` — transcripción (Transformers.js, Whisper).
- `src/lib/editor/neuralTranslate.ts` — traductor gratis Opus-MT en el navegador (`device: 'wasm'` es OBLIGATORIO: sin eso no arranca en Chrome).
- `src/lib/editor/translateLocal.ts` — orden: Opus-MT → Chrome Translator → Motor Biblia; versículos siempre de RV1909/KJV.
- `src/lib/editor/glossary.ts` — palabras de iglesia (unción=anointing, liberación=deliverance, desatar=loose, echar fuera=cast out, GeorDavie, Kathryn Krick…) y voseo→tú antes de traducir.
- `src/lib/editor/bibleEngine.ts`, `bibleContext.ts` — Motor Biblia propio y correcciones de transcripción.
- `api/aprender.ts` — guarda en Vercel Blob (privado) los subtítulos que corrigen los usuarios; el agente diario entrena con eso.
- `.github/workflows/` — `agente-motor.yml` (entrena a diario), `probar-navegador.yml` (prueba el traductor en Chromium), `probar-neural.yml` (mide calidad), `build.yml`.

## Antes de publicar
1. `node scripts/test-bible.mjs` (tests del motor).
2. `npx astro build` (no `npm run build`: su paso con PowerShell falla en Linux).
3. Si tocaste traducción: `node scripts/eval-motor.mjs --json` y, con internet a Hugging Face,
   `--neural`. No publiques si baja. Referencia 13/12/2026: Opus-MT ES→EN 77.4, EN→ES 73.3, términos 90%/90%.
4. Mirá la app en 390×844 (celular): nada puede salirse de la pantalla (si algo se sale, la barra de abajo desaparece).

Un control automático revisa la app cada hora y arregla errores chicos: hacé `git pull` antes de empezar.
