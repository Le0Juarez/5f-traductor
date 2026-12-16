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
    await page.locator('#studio textarea:focus').fill('Cambio');
    await tap('Cancelar cambios');
    await clip(2,1).tap();
    await focus('mueve montañas');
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
