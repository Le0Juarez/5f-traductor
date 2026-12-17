// Run with Playwright installed and the app served locally:
// node scripts/test-mobile-cues.cjs http://localhost:4321
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

async function run() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  try {
    const page = await browser.newPage({ viewport:{width:390,height:844}, isMobile:true, hasTouch:true });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(8000);
    await page.goto(process.argv[2] || 'http://localhost:4321');
    const voice=page.locator('#initial-voice');
    const language=page.locator('#initial-language');
    assert.equal(await language.inputValue(),'auto');
    await language.selectOption('es');
    await voice.selectOption('tiny');
    assert.equal(await page.locator('#ctl-quality').inputValue(),'tiny');
    assert.ok(await page.locator('#lite-preview').isChecked());
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
    await page.reload();
    assert.equal(await voice.inputValue(),'tiny');
    await voice.selectOption('base');
    await page.locator('#try-sample').tap();
    const tap = name => page.getByRole('button',{name,exact:true}).tap();
    const focus = async text => {
      await page.locator('#studio textarea:focus').waitFor();
      assert.equal(await page.locator('#studio textarea:focus').inputValue(),text);
    };
    const clip = (track,index) => page.locator('#tl-track'+track+' .cc-tl-clip').nth(index);
    await clip(1,1).tap();
    await focus('moves mountains');
    await tap('Siguiente ›');
    await focus('Do not fear');
    await tap('‹ Anterior');
    await focus('moves mountains');
    await tap('Cancelar cambios');
    await clip(2,1).tap();
    await focus('mueve montañas');
    await tap('Cancelar cambios');
    const find = async () => {
      await page.locator('.cc-rail [data-panel="subs"]').tap();
      await tap('Buscar y reemplazar');
      await tap('Español');
    };
    const query = page.getByPlaceholder('Buscar texto');
    const replacement = page.getByPlaceholder('Reemplazar por');
    await find();
    await query.fill('MONTAÑAS');
    await page.getByLabel('Distinguir mayúsculas').check();
    assert.equal(await page.locator('.find-nav output').innerText(),'Sin coincidencias');
    await page.getByLabel('Distinguir mayúsculas').uncheck();
    await replacement.fill('montes $&');
    assert.equal(await page.locator('.find-after').innerText(),'→ mueve montes $&');
    await tap('Reemplazar');
    await tap('Deshacer');
    assert.equal(await page.locator('.find-example mark').innerText(),'montañas');
    await tap('Reemplazar');
    await tap('Cancelar cambios');
    await find();
    await query.fill('montañas');
    assert.equal(await page.locator('.find-example mark').innerText(),'montañas');
    await query.fill('.');
    assert.equal(await page.locator('.find-nav output').innerText(),'Sin coincidencias');
    await query.fill('o');
    await replacement.fill('X');
    await tap('Resultado siguiente');
    await tap('Resultado anterior');
    page.once('dialog',dialog=>dialog.accept());
    await tap('Todas');
    await tap('Inglés');
    await query.fill('moves');
    assert.equal(await page.locator('.find-example').first().textContent(),'moves mountains');
    await tap('Aplicar cambios');
    await find();
    await query.fill('X');
    assert.equal(await page.locator('.find-example').first().textContent(),'mueve mXntañas');
    await tap('Cancelar cambios');
    await clip(2,1).tap();
    await focus('mueve mXntañas');
    await page.locator('#studio textarea:focus').fill('Cambio');
    await tap('Cancelar cambios');
    await clip(2,1).tap();
    await focus('mueve mXntañas');
    await page.locator('#studio textarea:focus').fill('Texto guardado');
    await tap('Aplicar cambios');
    await clip(2,1).tap();
    await focus('Texto guardado');
    await tap('Cancelar cambios');
    for (const [width,height] of [[320,640],[360,740],[390,844],[412,915],[1366,768]]) {
      await page.setViewportSize({width,height});
      await page.evaluate(() => new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
      if(width<1024) assert.equal(await page.locator('.cap-edit,.cap2-edit').count(),0);
      else await page.locator('.cap2-edit').first().waitFor({state:'attached'});
    }
    assert.deepEqual(errors,[]);
    console.log('OK · edición táctil, navegación, cancelar, guardar y anchos de pantalla');
  } finally {
    await browser.close();
  }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
