"""Dot positions, sizes and the recommendation at 1440 and 390, as JSON.

Used by run_checks.sh: `--before` saves a baseline, a plain run compares to it,
so every round can confirm the ranking didn't move.
Usage: python3 -I tools/snapshot_positions.py <site root> <out.json>
"""
import sys, pathlib, mimetypes, asyncio, json
from playwright.async_api import async_playwright


async def run(root, out):
    ROOT = pathlib.Path(root)
    res, errors = {}, []
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for w in (1440, 390):
            pg = await b.new_page(viewport={'width': w, 'height': 900})

            async def h(route):
                path = route.request.url.split('demo.local', 1)[1].split('?')[0] or '/index.html'
                if path == '/':
                    path = '/index.html'
                f = ROOT / path.lstrip('/')
                if f.exists():
                    await route.fulfill(body=f.read_bytes(), content_type=mimetypes.guess_type(str(f))[0] or 'text/plain')
                else:
                    await route.fulfill(status=404, body='')

            pg.on('pageerror', lambda e: errors.append(str(e)))
            await pg.route('http://demo.local/**', h)
            await pg.goto('http://demo.local/')
            await pg.wait_for_timeout(1500)
            res[w] = await pg.evaluate("""({
              items: D.map(i => [i.id, i.x, i.y, i.accounts, !!i._recommended]),
              dots: [...document.querySelectorAll('.dot')].map(d => [d.id, d.style.left, d.style.top, d.style.width]),
              banner: document.querySelector('#alert-banner .alert-title')?.textContent
            })""")
            await pg.close()
        await b.close()
    pathlib.Path(out).parent.mkdir(parents=True, exist_ok=True)
    json.dump(res, open(out, 'w'), indent=0)
    if errors:
        print('page errors:', errors[:3])
        sys.exit(1)
    if not all(res[w]['items'] for w in res):
        print('snapshot empty: the map did not load')
        sys.exit(1)


asyncio.run(run(sys.argv[1], sys.argv[2]))
