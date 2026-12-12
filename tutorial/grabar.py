"""Graba el tutorial de Leo Edición sincronizado con la voz (9 frases, tiempos de vidIQ)."""
import asyncio, time, json
from playwright.async_api import async_playwright

LINES = [0, 7.549, 14.393, 25.078, 34.247, 41.718, 47.438, 55.144, 62.616]
END = 67.87 + 2.0
CALLOUTS = [
    ("", "Leo Edición", "Subtítulos en español e inglés · gratis · en tu navegador"),
    ("1", "Cargá tu video", "Arrastralo o tocá para elegirlo — no se sube a internet"),
    ("2", "Transcribir y traducir", "Whisper escribe todo · ⭐ Traducir gratis agrega el inglés"),
    ("3", "Corregí y ajustá", "Tocá una línea para editar · arrastrá en la línea de tiempo"),
    ("4", "Estilo", "Letra, tamaño y colores · español amarillo, inglés blanco"),
    ("5", "Medios", "Música, imágenes o videos encima, y cortes"),
    ("6", "Calidad y exportar", "Elegí resolución y peso · Quemar subtítulos"),
    ("7", "Prédicas largas", "Dividir en partes (3, 5, 10 min…) o para WhatsApp"),
    ("8", "Mis configuraciones", "Guardá todo y cargalo de un toque · leo-edicion.vercel.app"),
]

OVERLAY = r"""
document.addEventListener("DOMContentLoaded", () => {
  const css = document.createElement('style');
  css.textContent = `
    #tut-cursor{position:fixed;z-index:99999;width:22px;height:22px;border-radius:50%;background:rgba(249,115,22,.35);border:2px solid #fff;
      box-shadow:0 0 0 2px #f97316,0 2px 10px #0008;pointer-events:none;transform:translate(-50%,-50%);transition:transform .08s}
    #tut-cursor.click{transform:translate(-50%,-50%) scale(.6)}
    #tut-call{position:fixed;z-index:99998;left:24px;bottom:22px;max-width:560px;background:rgba(10,10,14,.88);border:1px solid #f97316;
      border-radius:16px;padding:14px 18px;color:#fff;font-family:system-ui,sans-serif;box-shadow:0 10px 30px #000a;
      opacity:0;transform:translateY(12px);transition:all .35s}
    #tut-call.on{opacity:1;transform:none}
    #tut-call .n{display:inline-flex;width:30px;height:30px;border-radius:50%;background:linear-gradient(90deg,#f97316,#ef4444);
      align-items:center;justify-content:center;font-weight:800;margin-right:10px;font-size:16px}
    #tut-call .t{font-size:24px;font-weight:800;vertical-align:middle}
    #tut-call .s{font-size:15px;color:#e5e7eb;margin-top:6px}`;
  document.head.appendChild(css);
  const c = document.createElement('div'); c.id = 'tut-cursor'; document.body.appendChild(c);
  const b = document.createElement('div'); b.id = 'tut-call'; document.body.appendChild(b);
  addEventListener('mousemove', e => { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; }, true);
  addEventListener('mousedown', () => c.classList.add('click'), true);
  addEventListener('mouseup', () => c.classList.remove('click'), true);
  window.tutCall = (n, t, s) => {
    b.classList.remove('on');
    setTimeout(() => { b.innerHTML = (n ? `<span class="n">${n}</span>` : '') + `<span class="t">${t}</span><div class="s">${s}</div>`; b.classList.add('on'); }, 250);
  };
});
"""

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 1280, 'height': 720}, record_video_dir='/tmp/tut/rec',
                                  record_video_size={'width': 1280, 'height': 720})
        await ctx.add_init_script(OVERLAY)
        pg = await ctx.new_page()
        t_ctx = time.monotonic()
        await pg.goto('http://localhost:4321/', wait_until='networkidle')
        await pg.wait_for_timeout(800)
        t0 = time.monotonic()
        lead = t0 - t_ctx

        async def until(sec):
            d = t0 + sec - time.monotonic()
            if d > 0: await asyncio.sleep(d)

        async def move_to(sel, steps=18, click=False, dx=0.5, dy=0.5):
            loc = pg.locator(sel).first
            await loc.scroll_into_view_if_needed()
            bb = await loc.bounding_box()
            if not bb: return
            await pg.mouse.move(bb['x'] + bb['width'] * dx, bb['y'] + bb['height'] * dy, steps=steps)
            if click:
                await pg.mouse.down(); await pg.wait_for_timeout(90); await pg.mouse.up()

        async def call(i):
            await pg.evaluate('([n,t,s]) => window.tutCall(n,t,s)', list(CALLOUTS[i]))

        # 0 · portada
        await pg.mouse.move(640, 360)
        await call(0)
        await pg.wait_for_timeout(2500)
        await pg.mouse.wheel(0, 260); await pg.wait_for_timeout(1200)
        await until(LINES[1])
        # 1 · cargar
        await call(1)
        await move_to('.dropzone', steps=25)
        await pg.wait_for_timeout(1800)
        await move_to('#try-sample', steps=20, click=True)
        await pg.wait_for_selector('#stage-editor:not(.hidden)')
        await pg.wait_for_timeout(600)
        await pg.evaluate("document.querySelector('.cc-topbar').scrollIntoView({block:'start'}); window.scrollBy(0,-64)")
        await until(LINES[2])
        # 2 · transcribir y traducir
        await call(2)
        await move_to('.cc-details summary', click=True)
        await pg.wait_for_timeout(2200)
        await move_to('#ctl-quality', steps=12)
        await pg.wait_for_timeout(1500)
        await move_to('.cc-details summary', click=True)
        await pg.wait_for_timeout(500)
        await move_to('#local-tr-btn', click=True)
        await until(LINES[3])
        # 3 · corregir
        await call(3)
        await move_to('#captions-list textarea', click=True)
        await pg.keyboard.press('End')
        await pg.keyboard.type(' 🙌', delay=120)
        await pg.wait_for_timeout(800)
        clip = pg.locator('.cc-tl-clip.t1').nth(1)
        bb = await clip.bounding_box()
        if bb:
            await pg.mouse.move(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2, steps=20)
            await pg.mouse.down()
            await pg.mouse.move(bb['x'] + bb['width'] / 2 + 30, bb['y'] + bb['height'] / 2, steps=15)
            await pg.mouse.up()
        await pg.wait_for_timeout(700)
        await pg.evaluate("document.getElementById('hidden-video').currentTime=5.5")
        await move_to('#tl-split', click=True)
        await until(LINES[4])
        # 4 · estilo
        await call(4)
        await move_to('#preset-select', steps=15)
        await pg.select_option('#preset-select', 'ys-bilingue-clasico')
        await pg.wait_for_timeout(1500)
        await move_to('#ctl-size', steps=15)
        bb = await pg.locator('#ctl-size').bounding_box()
        if bb:
            await pg.mouse.down(); await pg.mouse.move(bb['x'] + bb['width'] * 0.62, bb['y'] + bb['height'] / 2, steps=15); await pg.mouse.up()
        await until(LINES[5])
        # 5 · medios
        await call(5)
        await move_to('.cc-rail-btn[data-panel="media"]', click=True)
        await pg.wait_for_timeout(900)
        await move_to('#md-ov-add', steps=15)
        await pg.evaluate("document.getElementById('hidden-video').currentTime=1")
        await pg.set_input_files('#md-ov-file', '/tmp/tut/logo.png')
        await pg.wait_for_timeout(1500)
        await move_to('#md-music-add', steps=15)
        await until(LINES[6])
        # 6 · calidad y exportar
        await call(6)
        await move_to('.cc-rail-btn[data-panel="export"]', click=True)
        await pg.wait_for_timeout(700)
        await move_to('#q-res', click=False)
        await pg.select_option('#q-res', '720')
        await pg.wait_for_timeout(1500)
        await move_to('#q-peso')
        await pg.wait_for_timeout(1200)
        await move_to('#burn-btn', steps=20)
        await until(LINES[7])
        # 7 · partes y WhatsApp
        await call(7)
        await move_to('#parts-box', steps=20)
        await pg.wait_for_timeout(600)
        await move_to('[data-parts-min="5"]', click=True)
        await pg.wait_for_timeout(1400)
        await move_to('#wa-split-btn', steps=20)
        await until(LINES[8])
        # 8 · configuraciones
        await call(8)
        await pg.evaluate("document.querySelector('.cc-topbar').scrollIntoView({block:'start'}); window.scrollBy(0,-64)")
        await move_to('#cfg-select', steps=25)
        await until(END)
        await ctx.close()
        await b.close()
        json.dump({'lead': lead}, open('/tmp/tut/lead.json', 'w'))
        print('lead', round(lead, 2))

asyncio.run(main())
