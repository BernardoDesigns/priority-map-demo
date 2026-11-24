import sys, pathlib, mimetypes, asyncio
from playwright.async_api import async_playwright
async def run(root):
    ROOT=pathlib.Path(root)
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await b.new_page(viewport={'width':390,'height':844})
        async def h(route):
            path=route.request.url.split('demo.local',1)[1].split('?')[0] or '/index.html'
            if path=='/': path='/index.html'
            f=ROOT/path.lstrip('/')
            await (route.fulfill(body=f.read_bytes(),content_type=mimetypes.guess_type(str(f))[0] or 'text/plain') if f.exists() else route.fulfill(status=404,body=''))
        await pg.route('http://demo.local/**',h); await pg.goto('http://demo.local/'); await pg.wait_for_timeout(1200)
        print(root, await pg.evaluate("""(()=>{const w=document.documentElement.clientWidth;return [document.documentElement.scrollWidth, [...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>w+1).slice(0,6).map(e=>e.className+':'+Math.round(e.getBoundingClientRect().right))]})()"""))
        await b.close()
for r in sys.argv[1:]: asyncio.run(run(r))
