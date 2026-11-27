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

        # ── Panel-only exhibits: 1440 x 1080, the #side-panel element alone ──
        await panel_shots(page, js, theme)


# Each exhibit starts from a fresh load (no session note), mouse parked, no
# hover label or tip. Framing is checked, never improvised: a shot that can't
# be framed as described prints FRAMING and is still saved for a look.
FIT = """(sel) => {
  const s=document.getElementById('panel-scroll').getBoundingClientRect();
  const pin=document.querySelector('.triage-sections'); const top=Math.max(s.top, pin?pin.getBoundingClientRect().bottom:0);
  // The pinned pills are measured against the scroll area, everything else against the pills
  return [...document.querySelectorAll(sel)].every(e=>{const r=e.getBoundingClientRect(), t=e===pin?s.top:top; return r.height>0&&r.top>=t-0.5&&r.bottom<=s.bottom+0.5});
}"""
# Scroll #panel-scroll so el's top sits pad px below the top of the scroll area
# (below the pinned section pills when they're there).
SCROLL_TO = """([sel, pad]) => {
  const sc=document.getElementById('panel-scroll'), el=typeof sel==='string'?document.querySelector(sel):sel;
  const pin=document.querySelector('.triage-sections');
  const top=Math.max(sc.getBoundingClientRect().top, pin?pin.getBoundingClientRect().bottom:0);
  sc.scrollTop+=el.getBoundingClientRect().top-top-pad;
}"""


async def panel_shots(page, js, theme):
    notes = []

    def name_for(what):
        return f'panel-{what}-dark-1440.png' if theme == 'dark' else f'panel-{what}-1440.png'

    async def fresh():
        return await page(1440, 1080)

    async def shot(pg, what, must):
        await pg.mouse.move(1, 1)
        await pg.evaluate("typeof hideTip==='function'&&hideTip()")
        await pg.wait_for_timeout(300)
        ok = all([await pg.evaluate(FIT, sel) for sel in must])
        await (await pg.query_selector('#side-panel')).screenshot(path=str(OUT / name_for(what)))
        print('shot', name_for(what), '' if ok else ' FRAMING: not all of ' + ', '.join(must) + ' in view')
        await pg.close()

    card_parts = ['#panel-body .card-selected .item-title', '#panel-body .card-selected .detail-text:not(.signals .detail-text)',
                  '#panel-body .card-selected .impact-hero', '#panel-body .card-selected .score-row']

    async def card(what, pick, extra=()):
        pg = await fresh()
        if pick == 'banner':
            await pg.click('#alert-banner')
            await pg.wait_for_timeout(700)
        else:
            await js(pg, f"selectCluster({pick})")
        # At the top if it all fits; otherwise the card's top at the top of the panel
        if not all([await pg.evaluate(FIT, s) for s in card_parts]):
            await pg.evaluate(SCROLL_TO, ['#panel-body .card-selected', 16])
            await pg.wait_for_timeout(200)
        await shot(pg, what, card_parts + list(extra))

    SPEAKER = "D.find(i=>/speaker labels/i.test(i.title))"
    await card('card-speaker-labels', SPEAKER)
    await card('card-crm-sync', CRM)
    await card('card-recommended', 'banner', ['#panel-body .card-selected .alert-eyebrow'])

    # Follow-up Email Drafts, signals open: summary, original signals, the AI row and its reason
    pg = await fresh()
    await js(pg, "selectCluster(D.find(i=>/follow-up email/i.test(i.title)))")
    await js(pg, "document.querySelector('#panel-body .card-selected .signals .disclosure-toggle').click()", 600)
    await pg.evaluate(SCROLL_TO, ['#panel-body .card-selected .signals .disclosure-toggle', 16])
    await shot(pg, 'signals-ai-matched', ['.card-selected .signal-summary', '.card-selected [data-source=original]', '.card-selected .ai-match'])

    # CRM Sync, How This Was Scored at the top
    pg = await fresh()
    await js(pg, f"selectCluster({CRM})")
    await pg.evaluate(SCROLL_TO, ['#panel-body .card-selected .scored', 16])
    gap = await pg.evaluate("document.querySelector('.card-selected .scored').getBoundingClientRect().top-document.getElementById('panel-scroll').getBoundingClientRect().top")
    if gap > 24:
        # The card fits the panel whole, so the panel can't scroll the section up
        print(f'FRAMING: {name_for("effort-meters")} not shot: How This Was Scored stops {gap:.0f}px below the panel top (the card fits, nothing to scroll)')
        await pg.close()
    else:
        await shot(pg, 'effort-meters', ['.card-selected .scored-label', '.card-selected .score-row'])

    # Triage, Omitted by AI: the near-miss card whole, below the pinned pills
    pg = await fresh()
    await pg.click('#unprioritized-btn')
    await pg.wait_for_timeout(700)
    await pg.click('[data-section=omitted]')
    await pg.wait_for_timeout(500)
    found = await pg.evaluate("""() => { const c=[...document.querySelectorAll('.card-omitted')].find(c=>/capture in-room and remote attendees evenly/i.test(c.textContent));
      if(!c) return false; c.id='near-miss'; return true; }""")
    if found:
        await pg.evaluate(SCROLL_TO, ['#near-miss', 12])
        await shot(pg, 'triage-omitted-near-miss', ['#near-miss'])
    else:
        print('FRAMING: no omitted card "Capture in-room and remote attendees evenly"')
        await pg.close()

    # Triage, Emerging Themes, at the top
    pg = await fresh()
    await pg.click('#unprioritized-btn')
    await pg.wait_for_timeout(700)
    await shot(pg, 'triage-emerging', ['.triage-sections'])

    # The first emerging theme promoted: its done line and Undo
    pg = await fresh()
    await pg.click('#unprioritized-btn')
    await pg.wait_for_timeout(700)
    title = await pg.evaluate("TRIAGE.themes[0].title")
    await pg.click('.triage-list [data-action=promote-theme]')
    await pg.wait_for_timeout(600)
    await shot(pg, 'triage-theme-promoted', ['.triage-list .card-done', '.triage-list [data-action=undo]'])
    print('promoted theme:', title)

asyncio.run(main())
