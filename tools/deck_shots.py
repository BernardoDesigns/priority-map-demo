"""The deck screenshot set, shot from disk (no server), in both themes, 2x.

    .venv/bin/python -I tools/deck_shots.py . docs/shots [light|dark|both]

Each shot is named for what it shows. Light keeps the plain names; dark adds
-dark before the width (default-recommendation-dark-1440.png). The theme is
set through the saved choice, the same way the switch sets it. Prints one line
per shot and any page errors. Rerun it whenever the UI changes and Bernardo
approves the new look.
"""
import sys, pathlib, mimetypes, asyncio
from playwright.async_api import async_playwright

ROOT = pathlib.Path(sys.argv[1]).resolve()
OUT = pathlib.Path(sys.argv[2]).resolve()
OUT.mkdir(parents=True, exist_ok=True)
WHICH = sys.argv[3] if len(sys.argv) > 3 else 'both'
THEMES = ('light', 'dark') if WHICH == 'both' else (WHICH,)

REC = "D.find(i=>i._recommended)"
OTHER = "D.find(i=>!i._recommended&&D.filter(j=>j.s===i.s).length>1)"
CRM = "D.find(i=>/crm/i.test(i.title))"


async def main():
    errors = []
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for theme in THEMES:
            await shoot(b, theme, errors)
        await b.close()
    print('page errors:', errors or 'none')
    sys.exit(1 if errors else 0)


async def shoot(b, theme, errors):
        async def page(w, h):
            pg = await b.new_page(viewport={'width': w, 'height': h}, device_scale_factor=2, color_scheme=theme)
            await pg.add_init_script(f"try{{localStorage.setItem('theme','{theme}')}}catch(e){{}}")
            pg.on('pageerror', lambda e: errors.append(str(e)))

            async def route(r):
                path = r.request.url.split('demo.local', 1)[1].split('?')[0]
                if path in ('', '/'):
                    path = '/index.html'
                f = ROOT / path.lstrip('/')
                if f.exists():
                    await r.fulfill(body=f.read_bytes(), content_type=mimetypes.guess_type(str(f))[0] or 'text/plain')
                else:
                    await r.fulfill(status=404, body='')

            await pg.route('http://demo.local/**', route)
            await pg.goto('http://demo.local/')
            await pg.wait_for_timeout(1200)
            return pg

        async def shot(pg, name, full=False):
            if theme == 'dark':
                stem, width = name[:-4].rsplit('-', 1)
                name = f'{stem}-dark-{width}.png'
            await pg.mouse.move(1, 1)
            await pg.wait_for_timeout(250)
            await pg.screenshot(path=str(OUT / name), full_page=full)
            print('shot', name)

        async def js(pg, code, ms=700):
            await pg.evaluate(code)
            await pg.wait_for_timeout(ms)

        # ── 1440 desktop ──
        pg = await page(1440, 900)
        await shot(pg, 'default-recommendation-1440.png')
        await js(pg, f"selectCluster({REC})")
        await shot(pg, 'card-recommended-1440.png')
        await js(pg, "closePanel()")
        await js(pg, f"selectCluster({OTHER})")
        await shot(pg, 'card-direct-pick-1440.png')
        await pg.click('[data-action=see-all]')
        await pg.wait_for_timeout(600)
        await shot(pg, 'surface-see-all-1440.png')
        await js(pg, "closePanel()")
        await js(pg, f"selectCluster({OTHER})")
        await js(pg, "document.querySelector('#panel-body .card .score-row').scrollIntoView({block:'center'})", 300)
        await shot(pg, 'score-sources-1440.png')
        await js(pg, "showTip(document.querySelector('#panel-body .card .score-row[data-key=mission_fit] .info-btn'))", 300)
        await shot(pg, 'meter-info-1440.png')
        await js(pg, "hideTip()", 100)
        await js(pg, "closePanel()")
        await js(pg, f"selectCluster({CRM})")
        await js(pg, "document.querySelector('#panel-body .card .score-row[data-key=effort]').scrollIntoView({block:'center'})", 300)
        await shot(pg, 'card-effort-meter-1440.png')
        await js(pg, "closePanel()")
        await js(pg, f"selectCluster({REC})")
        await js(pg, "document.querySelector('#panel-body .card .signals .disclosure-toggle').click()", 500)
        await js(pg, "(document.querySelector('#panel-body .card .ai-match')||document.querySelector('#panel-body .card .signals .disclosure-toggle')).scrollIntoView({block:'center'})", 300)
        await shot(pg, 'ai-matched-1440.png')
        await js(pg, "closePanel()")
        # Search
        await pg.click('#search-btn')
        await pg.wait_for_timeout(500)
        await pg.fill('#search-input', 'export')
        await pg.wait_for_timeout(500)
        await shot(pg, 'search-1440.png')
        await js(pg, "closePanel()")
        # Triage
        await pg.click('#unprioritized-btn')
        await pg.wait_for_timeout(700)
        await shot(pg, 'triage-emerging-themes-1440.png')
        await pg.click('.triage-list [data-action=promote-theme]')
        await pg.wait_for_timeout(600)
        await shot(pg, 'triage-theme-promoted-1440.png')
        await pg.click('.triage-list [data-action=undo]')
        await pg.wait_for_timeout(400)
        await pg.click('[data-section=omitted]')
        await pg.wait_for_timeout(500)
        await shot(pg, 'triage-omitted-1440.png')
        target = await pg.evaluate("+document.querySelector('.triage-list [data-action=accept]').dataset.cluster")
        await pg.click('.triage-list [data-action=accept]')
        await pg.wait_for_timeout(600)
        await shot(pg, 'triage-overruled-1440.png')
        await js(pg, f"selectCluster(D.find(i=>i.id==={target}))")
        await js(pg, "document.querySelector('#panel-body .card .signals .disclosure-toggle').click()", 500)
        await shot(pg, 'joined-card-1440.png')
        await js(pg, "closePanel()")
        await js(pg, "window.scrollTo(0, document.body.scrollHeight)", 300)
        await shot(pg, 'page-bottom-1440.png')
        await pg.close()

        # ── 390 phone ──
        pg = await page(390, 844)
        await shot(pg, 'default-390.png', full=True)
        await js(pg, f"selectCluster({OTHER})")
        await shot(pg, 'score-sources-390.png')
        await js(pg, "closePanel()")
        await pg.click('#unprioritized-btn')
        await pg.wait_for_timeout(700)
        await shot(pg, 'triage-emerging-themes-390.png')
        await pg.click('[data-section=omitted]')
        await pg.wait_for_timeout(500)
        await shot(pg, 'triage-omitted-390.png')
        await pg.close()

asyncio.run(main())
