import sys, pathlib, mimetypes, asyncio
from playwright.async_api import async_playwright
ROOT=pathlib.Path(sys.argv[1]); OUT=pathlib.Path(sys.argv[2])
MEASURE="""async () => {
  const plot=document.getElementById('scatter').getBoundingClientRect();
  const res=[]; 
  for (const item of D) {
    selectCluster(item);
    await new Promise(r=>setTimeout(r,450));
    const d=document.getElementById('d'+item.id), r=d.getBoundingClientRect();
    const pr=document.getElementById('scatter').getBoundingClientRect();
    const ring=6*1.3;
    const out=Math.min(r.left-ring-pr.left, pr.right-(r.right+ring), r.top-ring-pr.top, pr.bottom-(r.bottom+ring));
    const rec=D.find(i=>i._recommended), el=document.getElementById('alert-banner');
    const fixed=document.querySelector('.alert-title').textContent===rec.title;
    const dims=el.classList.contains('alert-dim')===(item!==rec);
    const bi=el.querySelector('.alert-icon'), num=document.querySelector('#panel-body .card .item-num'), sh=e=>getComputedStyle(e).boxShadow;
    const rings=bi.classList.contains('dot-ring')===(item===rec)&&/6px/.test(sh(bi))
      &&[d,num].every(e=>/2px/.test(sh(e))&&/6px/.test(sh(e))===(item===rec));
    res.push([item.title.slice(0,22), Math.round(out*10)/10, fixed&&dims&&rings]);
  }
  closePanel(); await new Promise(r=>setTimeout(r,450));
  const el=document.getElementById('alert-banner');
  res.push(['after close', document.querySelector('.alert-eyebrow').textContent.slice(0,30), 'dimmed: '+el.classList.contains('alert-dim'), 'ringed: '+el.querySelector('.alert-icon').classList.contains('dot-ring')]);
  return res;
}"""
# Every dimmed dot, with nothing open, with each surface's pill filled, and in triage:
# it lights up with its label under the pointer, and a real click selects it.
async def dimmed(pg,w):
  bad=[]; n=0
  modes=[('rest',"closePanel()")]
  if w>=1024: modes+=[(s,f"closePanel();setSurface(null);document.querySelector('.fbtn[data-s={s}]').click()") for s in await pg.evaluate("SK")]+[('triage',"closePanel();document.getElementById('unprioritized-btn').click()")]
  for name,js in modes:
    await pg.evaluate(js); await pg.wait_for_timeout(800)
    for i in await pg.evaluate("[...document.querySelectorAll('.dot-dim')].map(d=>+d.id.slice(1))"):
      await pg.evaluate(js); await pg.wait_for_timeout(700); n+=1
      x,y=await pg.evaluate(f"(()=>{{const e=document.getElementById('d{i}');e.scrollIntoView({{block:'center'}});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]}})()")
      await pg.mouse.move(5,5); await pg.mouse.move(x,y); await pg.wait_for_timeout(350)
      lit=await pg.evaluate(f"(()=>{{const e=document.getElementById('d{i}');return [getComputedStyle(e).opacity,getComputedStyle(e).cursor,getComputedStyle(e.querySelector('.dot-label')).opacity].join()}})()")
      await pg.mouse.click(x,y); await pg.wait_for_timeout(120)
      sel=await pg.evaluate("selected&&selected.id")
      if lit!='1,pointer,1' or sel!=i: bad.append((name,i,lit,sel))
  await pg.mouse.move(5,5); await pg.evaluate("closePanel()"); await pg.wait_for_timeout(500)
  return f'{n} dimmed hovers and clicks: '+('True' if not bad else 'FAIL '+str(bad[:6]))
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch()
    for w,h in [(1440,900),(1280,800),(1024,768),(390,844)]:
      pg=await b.new_page(viewport={'width':w,'height':h},color_scheme='dark')
      errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
      async def hd(route):
        path=route.request.url.split('demo.local',1)[1].split('?')[0]
        if path in('','/'):path='/index.html'
        f=ROOT/path.lstrip('/')
        await (route.fulfill(body=f.read_bytes(),content_type=mimetypes.guess_type(str(f))[0] or 'text/plain') if f.exists() else route.fulfill(status=404,body=''))
      await pg.route('http://demo.local/**',hd); await pg.goto('http://demo.local/'); await pg.wait_for_timeout(1500)
      res=await pg.evaluate(MEASURE)
      worst=min(r[1] for r in res[:-1]); allmatch=all(r[2] for r in res[:-1])
      print(w,'min clearance px:',worst,'| banner fixed, dims off the recommendation, halo only on it, ring on the selected:',allmatch,'|',res[-1],errs)
      print(w,await dimmed(pg,w),errs)
      if w==1440:
        await pg.evaluate("selectCluster(D.find(i=>i.title.startsWith('Action Items')))"); await pg.wait_for_timeout(600)
        await pg.screenshot(path=str(OUT/'selected_top.png'))
        await pg.evaluate("closePanel();setSurface(null)"); await pg.wait_for_timeout(500) # whole map lit, so every dot can be hovered
        for name,cond in [('tip_top',"Action Items"),('tip_right',"SSO and"),('tip_left',"Calendar")]:
          el=await pg.evaluate_handle(f"document.getElementById('d'+D.find(i=>i.title.startsWith('{cond}')).id)")
          await el.hover(); await pg.wait_for_timeout(300)
          box=await pg.evaluate("(()=>{const r=document.getElementById('scatter').getBoundingClientRect();return [r.x,r.y,r.width,r.height]})()")
          await pg.screenshot(path=str(OUT/f'{name}.png'),clip={'x':box[0]-30,'y':box[1]-30,'width':box[2]+60,'height':box[3]+60})
      await pg.close()
    await b.close()
asyncio.run(main())
