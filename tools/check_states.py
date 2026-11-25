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
# Every dimmed dot, with each surface's pill filled, and in triage (dots only dim with a
# panel open, and on phones the panel covers the chart, so desktop widths only):
# it lights up with its label under the pointer, and a real click selects it.
async def dimmed(pg):
  bad=[]; n=0
  modes=[(s,f"closePanel();document.querySelector('.fbtn[data-s={s}]').click()") for s in await pg.evaluate("SK")]+[('triage',"closePanel();document.getElementById('unprioritized-btn').click()")]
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
# Triage: two sections in order, the pill and the section pills agree after every promote,
# overrule and undo (from the panel, the card's Remove, and search), a promoted theme is a
# normal cluster, a single request stays estimated, the active section is always filled.
TRIAGE_JS="""async () => {
  const bad=[], ok=(name,v)=>{ if(!v) bad.push(name) }, wait=ms=>new Promise(r=>setTimeout(r,ms));
  const $=q=>document.querySelector(q), $$=q=>[...document.querySelectorAll(q)], cs=e=>getComputedStyle(e);
  const pill=()=>$('#unprioritized-btn').textContent, N=TRIAGE.themes.length, O=TRIAGE.omitted.length;
  const label=(t,n)=>t+(n?' ('+n+')':'');
  const counts=(where,themes,omitted)=>{
    ok(where+' pill',pill()===(themes?'Triage ('+themes+')':'Triage: Clear'));
    const s=$$('.triage-sections [data-section]').map(b=>b.textContent).join('|');
    if(s) ok(where+' sections',s===label('Emerging Themes',themes)+'|'+label('Omitted by AI',omitted)); };
  const go=async k=>{ $('[data-section='+k+']').click(); await wait(250) };
  const snap=()=>JSON.stringify(D.map(i=>[i.id,i.accounts,i.nids.length,i.joined.length]));
  const before=snap();
  $('#unprioritized-btn').click(); await wait(500); counts('open',N,O);
  ok('opens on themes',$('[data-section=themes]').getAttribute('aria-pressed')==='true');
  ok('grouped',O===new Set(TRIAGE.omitted.map(g=>g.subject)).size&&TRIAGE.omitted.every(g=>g.records.length===g.notion_ids.length));
  // Promote button and header dot in the surface color, on every theme
  $$('.triage-list .card').forEach((card,k)=>{ const c=$('.fbtn[data-s='+TRIAGE.themes[k].surface+']').style.borderColor, b=card.querySelector('[data-action=promote-theme]');
    ok('promote color '+k,b.style.color===c&&b.style.borderColor===c&&cs(card.querySelector('.item-num')).backgroundColor===c); });
  // Promote, then Undo in the panel
  $('[data-action=promote-theme]').click(); await wait(300); counts('promote',N-1,O);
  let m=D[D.length-1], d=document.getElementById('d'+m.id);
  ok('theme dot',!d.classList.contains('dot-manual')&&cs(d).opacity==='1'&&cs(d).borderTopWidth==='0px'&&cs(d).backgroundColor===$('.fbtn[data-s='+m.s+']').style.borderColor);
  ok('theme hover line',/Effort Confidence: 0.1 · Low/.test(d.getAttribute('aria-label')));
  ok('theme impact',m.impactScore===m._record.impact_score);
  ok('theme done line',/On the map under [A-Za-z]+[.]/.test($('.card-done').innerText)&&!/estimated/i.test($('.card-done').innerText));
  $('[data-action=undo]').click(); await wait(300); counts('undo promote',N,O);
  // Promote, then Remove from its card on the map
  $('[data-action=promote-theme]').click(); await wait(200); m=D[D.length-1]; selectCluster(m); await wait(300);
  const card=$('.card-selected'); ok('theme card',!!card&&cs(card).borderTopStyle==='solid'&&!card.querySelector('.tag-manual'));
  counts('theme selected',N-1,O); card?.querySelector('[data-action=remove]').click(); await wait(400); counts('remove from card',N,O);
  // Overrule every omitted request and undo it: the pill never moves
  $('#unprioritized-btn').click(); await wait(400); await go('omitted');
  ok('one reason label',$$('.card-omitted').length===O&&$$('.card-omitted').every(c=>c.innerText.includes('Why the AI Left It Out')&&c.querySelectorAll('button').length===1));
  for(let k=0;k<O;k++){ const at=()=>$$('.triage-list .card')[k];
    const it=D.find(i=>i.id===+at().querySelector('[data-action=accept]').dataset.cluster), was=it.accounts;
    at().querySelector('[data-action=accept]').click(); await wait(120); counts('overrule '+k,N,O-1); ok('overrule adds '+k,it.accounts>=was&&TRIAGE.omitted[k].notion_ids.every(x=>it.nids.includes(x)));
    at().querySelector('[data-action=undo]').click(); await wait(120); counts('undo overrule '+k,N,O); }
  // Promote everything, then take it all back
  await go('themes'); for(let k=0;k<N;k++){ $('[data-action=promote-theme]').click(); await wait(60); counts('promote '+k,N-1-k,O); }
  ok('clear',pill()==='Triage: Clear'&&$('#panel-count').textContent==='Every theme is on the map'); await wait(600);
  const ds=$$('.dot').map(e=>{const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2,r.width/2]}); let gap=1e9;
  ds.forEach((a,i)=>ds.slice(i+1).forEach(b=>gap=Math.min(gap,Math.hypot(a[0]-b[0],a[1]-b[1])-a[2]-b[2]))); ok('gap all promoted '+gap,gap>=8);
  for(let k=0;k<N;k++){ $('[data-action=undo]').click(); await wait(60); counts('undo '+k,k+1,O); }
  // From search: themes move the pill, a single request doesn't and stays estimated
  closePanel(); await wait(300); openSearchPanel(); await wait(300);
  ok('search groups',$$('.search-group-label').map(e=>e.textContent).slice(-3).join()==='Emerging Themes,Omitted by AI,Single Requests');
  $('[data-action=promote-theme]').click(); await wait(200); counts('promote from search',N-1,O); $('[data-action=undo]').click(); await wait(200); counts('undo from search',N,O);
  const sel=$('.promote-select'); sel.value=SK[0]; sel.dispatchEvent(new Event('change')); await wait(300); counts('single',N,O);
  m=D[D.length-1]; d=document.getElementById('d'+m.id); ok('single dashed',d.classList.contains('dot-manual')&&cs(d).borderTopStyle==='dashed'&&/estimated, needs review/.test($('.card-done').innerText));
  selectCluster(m); await wait(300); ok('single card',cs($('.card-selected')).borderTopStyle==='dashed'&&!!$('.card-selected .tag-manual'));
  removeFromPriority(m); closePanel(); await wait(400); counts('end',N,O); ok('map restored',snap()===before);
  return bad; }"""
# The active section pill looks the same clicked, hovered, and focused by keyboard (ring outside the fill).
async def pills(pg):
  bad=[]; await pg.evaluate("document.getElementById('unprioritized-btn').click()"); await pg.wait_for_timeout(600)
  look="(k=>{const e=document.querySelector('[data-section='+k+']'),s=getComputedStyle(e);return [s.backgroundColor,s.color,s.borderTopColor,e.matches(':focus-visible')&&s.outlineStyle==='solid'].join('|')})"
  fill=await pg.evaluate(look+"('themes')")
  if 'rgba(0, 0, 0, 0)' in fill: bad.append('not filled on open')
  for k in ['omitted','themes']:
    await pg.click(f'[data-section={k}]'); await pg.wait_for_timeout(300)
    if await pg.evaluate(look+f"('{k}')")!=fill: bad.append((k,'click'))
    await pg.mouse.move(5,5); await pg.wait_for_timeout(250)
    if await pg.evaluate(look+f"('{k}')")!=fill: bad.append((k,'moved off'))
  await pg.keyboard.press('Tab'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(300)
  if await pg.evaluate(look+"('omitted')")!=fill.replace('|false','|true'): bad.append('keyboard')
  await pg.evaluate("closePanel()"); await pg.wait_for_timeout(500)
  return bad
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
      if w>=1024: print(w,await dimmed(pg),errs)
      bad=await pg.evaluate(TRIAGE_JS)+await pills(pg)
      print(w,'triage counts, promoted looks, section pills:',not bad,bad[:6],errs)
      if w==1440:
        await pg.evaluate("selectCluster(D.find(i=>i.title.startsWith('Action Items')))"); await pg.wait_for_timeout(600)
        await pg.screenshot(path=str(OUT/'selected_top.png'))
        await pg.evaluate("closePanel()"); await pg.wait_for_timeout(500)
        for name,cond in [('tip_top',"Action Items"),('tip_right',"SSO and"),('tip_left',"Calendar")]:
          el=await pg.evaluate_handle(f"document.getElementById('d'+D.find(i=>i.title.startsWith('{cond}')).id)")
          await el.hover(); await pg.wait_for_timeout(300)
          box=await pg.evaluate("(()=>{const r=document.getElementById('scatter').getBoundingClientRect();return [r.x,r.y,r.width,r.height]})()")
          await pg.screenshot(path=str(OUT/f'{name}.png'),clip={'x':box[0]-30,'y':box[1]-30,'width':box[2]+60,'height':box[3]+60})
      await pg.close()
    await b.close()
asyncio.run(main())
