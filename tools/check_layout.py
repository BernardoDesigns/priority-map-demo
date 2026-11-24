import sys, pathlib, mimetypes, asyncio, itertools, math
from playwright.async_api import async_playwright
ROOT=pathlib.Path(sys.argv[1]); OUT=pathlib.Path(sys.argv[2])
JS="""(()=>{const ds=[...document.querySelectorAll('.dot')].map(d=>{const r=d.getBoundingClientRect();return {t:d.dataset.title.slice(0,24),x:r.x+r.width/2,y:r.y+r.height/2,r:r.width/2,op:d.style.opacity,rec:d.style.boxShadow!==''}});
let worst=1e9,pair=null;for(let i=0;i<ds.length;i++)for(let j=i+1;j<ds.length;j++){const a=ds[i],b=ds[j];const g=Math.hypot(a.x-b.x,a.y-b.y)-a.r-b.r;if(g<worst){worst=g;pair=[a.t,b.t]}}
const pill=[...document.querySelectorAll('.fbtn[data-s]')].filter(b=>b.style.background&&b.style.background!=='transparent').map(b=>b.dataset.s);
const main=document.querySelector('.main').getBoundingClientRect();
return {minGap:Math.round(worst*10)/10,pair,activePill:pill,panelOpen:document.getElementById('side-panel').classList.contains('open'),dimmed:ds.filter(d=>d.op==='0.09').length,mainLeft:Math.round(main.left),mainRight:Math.round(main.right),scrollW:document.documentElement.scrollWidth}})()"""
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    for w,h in [(1440,900),(1280,800),(1024,768),(390,844)]:
      pg=await b.new_page(viewport={'width':w,'height':h})
      errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
      async def hd(route):
        path=route.request.url.split('demo.local',1)[1].split('?')[0]
        if path in('','/'):path='/index.html'
        f=ROOT/path.lstrip('/')
        await (route.fulfill(body=f.read_bytes(),content_type=mimetypes.guess_type(str(f))[0] or 'text/plain') if f.exists() else route.fulfill(status=404,body=''))
      await pg.route('http://demo.local/**',hd); await pg.goto('http://demo.local/'); await pg.wait_for_timeout(1500)
      print(w,'load ',await pg.evaluate(JS), errs)
      await pg.screenshot(path=str(OUT/f'default_{w}.png'))
      await pg.keyboard.press('Escape'); await pg.wait_for_timeout(700)
      print(w,'close',await pg.evaluate(JS))
      if w==1440: await pg.screenshot(path=str(OUT/'closed_1440.png'))
      await pg.close()
    await b.close()
asyncio.run(main())
