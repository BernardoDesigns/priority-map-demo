import sys, pathlib, mimetypes, asyncio, itertools, math
from playwright.async_api import async_playwright
ROOT=pathlib.Path(sys.argv[1]); OUT=pathlib.Path(sys.argv[2])
JS="""(()=>{const ds=[...document.querySelectorAll('.dot')].map(d=>{const r=d.getBoundingClientRect();return {t:d.dataset.title.slice(0,24),x:r.x+r.width/2,y:r.y+r.height/2,r:r.width/2,dim:d.classList.contains('dot-dim'),rec:d.style.boxShadow!==''}});
let worst=1e9,pair=null;for(let i=0;i<ds.length;i++)for(let j=i+1;j<ds.length;j++){const a=ds[i],b=ds[j];const g=Math.hypot(a.x-b.x,a.y-b.y)-a.r-b.r;if(g<worst){worst=g;pair=[a.t,b.t]}}
const pill=[...document.querySelectorAll('.fbtn-filled')].map(b=>b.dataset.s);
const main=document.querySelector('.main').getBoundingClientRect();
return {minGap:Math.round(worst*10)/10,pair,activePill:pill,panelOpen:document.getElementById('side-panel').classList.contains('open'),dimmed:ds.filter(d=>d.dim).length,mainLeft:Math.round(main.left),mainRight:Math.round(main.right),scrollW:document.documentElement.scrollWidth}})()"""
# The state on first load, and again after anything closes: nothing open or selected,
# the recommendation's two dots wearing the halo and no ring, every other dot plain, no surface pill filled and no dot dimmed.
REST="""(()=>{const rec=D.find(i=>i._recommended),b=document.getElementById('alert-banner'),s=e=>getComputedStyle(e).boxShadow,bd=b.querySelector('.alert-icon'),md=document.getElementById('d'+rec.id),halo=e=>e.classList.contains('dot-halo')&&!e.classList.contains('dot-ring')&&/6px/.test(s(e));
return {nothingOpen:!document.getElementById('side-panel').classList.contains('open')&&!selected&&!document.querySelector('.dot-selected'),
bannerDotHalo:halo(bd),matrixDotHalo:halo(md)&&s(md)===s(bd),othersPlain:D.every(i=>i===rec||s(document.getElementById('d'+i.id))==='none'),bannerFull:!b.classList.contains('alert-dim')&&getComputedStyle(b).opacity==='1',
wholeMapLit:active===null&&!document.querySelector('.fbtn-filled')&&!document.querySelector('.dot-dim')&&D.every(i=>getComputedStyle(document.getElementById('d'+i.id)).opacity==='1')}})()"""
# The recommendation selected: its card open, the same ring and halo on the banner, the matrix and the card.
OPEN="""(()=>{const rec=D.find(i=>i._recommended),b=document.getElementById('alert-banner'),s=e=>getComputedStyle(e).boxShadow,bd=b.querySelector('.alert-icon'),md=document.getElementById('d'+rec.id),card=document.querySelector('#panel-body .card');
return {cardOpen:document.getElementById('side-panel').classList.contains('open')&&card.querySelector('.item-title').textContent===rec.title,
ringAndHalo:s(bd)===s(md)&&s(bd)===s(card.querySelector('.item-num'))&&/2px.*6px/.test(s(bd))&&bd.classList.contains('dot-ring'),bannerFull:!b.classList.contains('alert-dim'),
itsSurface:active===rec.s&&[...document.querySelectorAll('.fbtn-filled')].map(x=>x.dataset.s).join()===rec.s&&D.every(i=>document.getElementById('d'+i.id).classList.contains('dot-dim')===(i.s!==rec.s)),cardGreen:getComputedStyle(card).borderColor===getComputedStyle(b).borderColor,eyebrow:card.querySelector('.alert-eyebrow').textContent==='Recommended Priority',noPill:![...card.querySelectorAll('.card-top .tag')].some(t=>/recommended/i.test(t.textContent))}})()"""
def ok(r): return True if all(r.values()) else 'FAIL '+', '.join(k for k,v in r.items() if not v)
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
      print(w,'load ',await pg.evaluate(JS),'| first load:',ok(await pg.evaluate(REST)),errs)
      await pg.screenshot(path=str(OUT/f'default_{w}.png'))
      for name,sel in [('banner','.alert-desc'),('banner dot','.alert-icon'),('matrix dot','#d'+str(await pg.evaluate("D.find(i=>i._recommended).id")))]:
        await pg.click(sel); await pg.wait_for_timeout(800)
        print(w,'open ',await pg.evaluate(JS) if name=='banner' else '','| from the',name+':',ok(await pg.evaluate(OPEN)))
        if w==1440 and name=='banner': await pg.screenshot(path=str(OUT/'open_1440.png'))
        # Phones have no empty chart space to click: the panel covers it
        how={'banner':'escape','banner dot':'close button','matrix dot':'empty space' if w>=1024 else 'close button'}[name]
        if how=='escape': await pg.keyboard.press('Escape')
        elif how=='close button': await pg.click('#panel-close')
        else:
          box=await (await pg.query_selector('#scatter')).bounding_box(); await pg.mouse.click(box['x']+box['width']*.85,box['y']+box['height']*.85)
        await pg.wait_for_timeout(700); await pg.mouse.move(5,5); await pg.wait_for_timeout(300)
        print(w,'close',await pg.evaluate(JS) if name=='banner' else '','| by '+how+', back to first load:',ok(await pg.evaluate(REST)))
      print(w,'page errors:',errs)
      await pg.close()
    await b.close()
asyncio.run(main())
