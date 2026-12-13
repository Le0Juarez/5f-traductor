// Abre la app publicada en Chromium y traduce con el mismo traductor neuronal que usa la app
// (Transformers.js + Xenova/opus-mt, q8, modelos desde Hugging Face).
import { chromium } from 'playwright';
const URL = process.env.APP_URL || 'https://leo-edicion.vercel.app/';
const VER = process.env.TJS_VER;
const b = await chromium.launch();
const p = await b.newPage();
p.on('console', m => console.log('[consola]', m.text().slice(0, 200)));
await p.goto(URL, { waitUntil: 'load' });
console.log('App abierta:', await p.title());
const r = await p.evaluate(async (ver) => {
  const t0 = performance.now();
  const { pipeline, env } = await import(`https://cdn.jsdelivr.net/npm/@huggingface/transformers@${ver}`);
  env.allowLocalModels = false; env.useBrowserCache = true;
  const out = {};
  for (const dtype of ['q8', 'int8', 'uint8', 'fp16', 'q4', 'fp32'])
  for (const [k, s] of [['es-en', 'Te desato de todo espíritu de depresión, en el nombre de Jesús.'], ['en-es', 'I loose you from every spirit of fear and cast it out.']]) {
    const t1 = performance.now();
    try {
      const t = await pipeline('translation', `Xenova/opus-mt-${k}`, { dtype });
      out[dtype + ' ' + k] = (await t(s))[0].translation_text + ` (${Math.round((performance.now() - t1) / 1000)} s)`;
    } catch (e) { out[dtype + ' ' + k] = 'ERROR ' + String(e).slice(0, 120); }
  }
  out.segundos = Math.round((performance.now() - t0) / 1000);
  return out;
}, VER);
console.log('RESULTADO', JSON.stringify(r));
await b.close();
