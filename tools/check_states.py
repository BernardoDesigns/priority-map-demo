import sys, json, pathlib, mimetypes, asyncio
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
    const dims=!el.classList.contains('alert-dim')&&getComputedStyle(el).opacity==='1';  // never dims
    const bi=el.querySelector('.alert-icon'), num=document.querySelector('#panel-body .card .item-num'), sh=e=>getComputedStyle(e).boxShadow;
    const rings=bi.classList.contains('dot-ring')===(item===rec)&&/6px/.test(sh(bi))
      &&[d,num].every(e=>/2px/.test(sh(e))&&/6px/.test(sh(e))===(item===rec));
    // Chosen directly (no surface picked): only this dot is lit and no pill fills
    const lit=[...document.querySelectorAll('.dot:not(.dot-dim)')].map(e=>e.id);
    const alone=lit.length===1&&lit[0]==='d'+item.id&&!document.querySelector('.fbtn[data-s].fbtn-filled');
    res.push([item.title.slice(0,22), Math.round(out*10)/10, fixed&&dims&&rings&&alone]);
  }
  closePanel(); await new Promise(r=>setTimeout(r,450));
  // Quadrant labels stay clear: no dot, at rest or at its largest (1.3x with ring
  // and halo), comes within 6px of a label's box
  const sc=document.getElementById('scatter').getBoundingClientRect(), ql=[...document.querySelectorAll('#scatter .ql')].map(e=>e.getBoundingClientRect());
  D.forEach(i=>{ const r=document.getElementById('d'+i.id).getBoundingClientRect(), cx=r.left+r.width/2, cy=r.top+r.height/2, big=(dotSize(i)/2+6)*1.3;
    ql.forEach((L,k)=>{ const d=Math.hypot(cx-Math.max(L.left,Math.min(L.right,cx)), cy-Math.max(L.top,Math.min(L.bottom,cy)));
      if(d<big+6-0.5) res.push([i.title.slice(0,22)+' covers label '+k, Math.round(d*10)/10, false]); }); });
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
# Panel dots match the matrix: every panel and banner copy of a cluster dot has
# its matrix dot's diameter at rest, theme dots use dotSize(), every dot column
# is the same width (the triage list's among themselves), and an overrule
# resizes the copies with the matrix dot.
DOTS_JS=r"""async () => {
  const bad=[], ok=(name,v)=>{ if(!v) bad.push(name) }, wait=ms=>new Promise(r=>setTimeout(r,ms));
  const $=q=>document.querySelector(q), $$=q=>[...document.querySelectorAll(q)];
  const same=(where)=>$$('[data-dot]').filter(e=>e.dataset.dot).forEach(e=>{ const m=document.getElementById('d'+e.dataset.dot);
    ok(where+' dot '+e.dataset.dot+' '+e.offsetWidth+' vs '+(m&&m.offsetWidth),!!m&&e.offsetWidth===m.offsetWidth&&e.offsetHeight===m.offsetHeight); });
  const cols=(where,scope='')=>{ const w=$$((scope?scope+' ':'')+'.dot-col').map(c=>c.getBoundingClientRect().width); ok(where+' columns '+[...new Set(w)],w.every(x=>Math.abs(x-w[0])<0.5)); pins(where); };
  // Every dot pinned top left: GLOW in from the column's left and top, its top level
  // with the first text line (the eyebrow where there is one, else the title)
  const pins=(where)=>$$('.dot-col').filter(c=>c.offsetParent).forEach((c,k)=>{ const d=c.firstElementChild.getBoundingClientRect(), cr=c.getBoundingClientRect();
    const txt=c.nextElementSibling.firstElementChild.getBoundingClientRect();
    ok(where+' pin '+k+' left '+(d.left-cr.left)+' top '+(d.top-cr.top),Math.abs(d.left-cr.left-GLOW)<0.5&&Math.abs(d.top-cr.top-GLOW)<0.5);
    ok(where+' pin '+k+' level '+(d.top-txt.top),Math.abs(d.top-txt.top)<0.5); });
  same('banner'); pins('banner');
  for (const item of D) { selectCluster(item); await wait(250); same('card '+item.id); cols('card '+item.id);
    const t=$$('.card .item-title').map(e=>Math.round(e.getBoundingClientRect().left)); ok('titles line up '+item.id,new Set(t).size===1); }
  closePanel(); await wait(300);
  $('#unprioritized-btn').click(); await wait(400);
  $$('.triage-list .card').forEach((card,k)=>{ const d=card.querySelector('.item-num'), th=TRIAGE.themes[k];
    if(d&&th&&!th.decision) ok('theme dot '+k,d.offsetWidth===dotSize({accounts:th.accounts.length})); });
  cols('triage','.triage-list');  // triage has its own column, sized to its list
  // Overrule into a cluster: its copies resize with the matrix dot
  $('[data-section=omitted]').click(); await wait(250);
  const btn=$('.triage-list [data-action=accept]'), it=D.find(i=>i.id===+btn.dataset.cluster), was=dotSize(it);
  btn.click(); await wait(300); selectCluster(it); await wait(300);
  same('after overrule'); ok('overrule card dot '+was+'->'+dotSize(it),$('.card-selected .item-num').offsetWidth===dotSize(it));
  closePanel(); await wait(300); $('#unprioritized-btn').click(); await wait(300); $('[data-section=omitted]').click(); await wait(250);
  $('.triage-list [data-action=undo]').click(); await wait(300); same('after undo');
  closePanel(); await wait(400);
  // A direct click shows only what you chose: one card, ringed, one dot lit, and
  // See All when the surface has more. See All matches a pill-first pick exactly.
  const view=()=>({active, sel:selected&&selected.id, lit:$$('.dot:not(.dot-dim)').map(e=>e.id).join(),
    pills:$$('.fbtn[data-s].fbtn-filled').map(b=>b.dataset.s).join(), cards:$$('#panel-body .card .item-title').map(e=>e.textContent).join('|'),
    ringed:$$('#panel-body .card .item-num.dot-ring').length, first:$('#panel-body .card')?.classList.contains('card-selected'), count:$('#panel-count').textContent});
  for (const item of D) {
    const n=D.filter(i=>i.s===item.s).length;
    selectCluster(item); await wait(200);
    const v=view(), sa=$('[data-action=see-all]');
    ok('direct one card '+item.id,v.cards===item.title&&v.ringed===1&&v.first&&v.lit==='d'+item.id&&!v.pills&&v.active===null);
    ok('see all '+item.id,n>1?!!sa&&sa.textContent==='See All '+categoryLabel(item.s)+' ('+n+')'&&sa.classList.contains('remove-btn'):!sa);
    if(!sa){ closePanel(); await wait(200); continue; }
    sa.click(); await wait(200); const a=JSON.stringify(view());
    closePanel(); await wait(200); $('.fbtn[data-s='+item.s+']').click(); await wait(200); selectCluster(item); await wait(200);
    const b=JSON.stringify(view()); ok('see all = pill first '+item.id+' '+a+' vs '+b,a===b&&!$('[data-action=see-all]'));
    closePanel(); await wait(200);
  }
  return bad;
}"""
# One number format: no score or confidence prints as 0.xx or "/10" on any
# cluster card, triage card (both sections) or search result.
NUM_JS=r"""async () => {
  const bad=[], wait=ms=>new Promise(r=>setTimeout(r,ms)), $=q=>document.querySelector(q);
  const scan=(where)=>{ const t=$('#panel-body').textContent, m=t.match(/(^|[^\d.])0\.\d+|\/10\b/);
    if(m) bad.push(where+': '+t.slice(Math.max(0,m.index-30),m.index+12).replace(/\s+/g,' ')); };
  for (const item of D) { selectCluster(item); await wait(250); scan('card '+item.id); }
  closePanel(); await wait(300);
  $('#unprioritized-btn').click(); await wait(400); scan('triage themes');
  $('[data-section=omitted]').click(); await wait(250); scan('triage omitted');
  closePanel(); await wait(300);
  openSearchPanel(); await wait(300); renderSearchResults(''); await wait(200); scan('search, all');
  for (const q of ['a','e','sync','audit']) { renderSearchResults(q); await wait(150); scan('search '+q); }
  closePanel(); await wait(400);
  return bad;
}"""
# AI-matched records in descending confidence (ties: accounts, then title).
# Meters: every cluster card's meters share one rhythm (label row, label to bar,
# bar to the next label), every meter has an info button named for it whose
# described text is the map's, the tip stays inside the panel, one opens at a
# time, and Escape closes the tip without closing the panel.
# The light / dark switch is Bernardo's Figma SVG verbatim (frames Light 1:100 and
# Dark 1:102): rendered 34 x 19 at 1x, the viewBox, rect and both path d strings
# exactly as given, #959595 everywhere (no pure black or white), only the light
# moon in light mode and only the dark moon in dark, the same box in both modes, a
# hit area of at least 44 x 44. Flush with the banner's right edge, level with the
# title's first line (centered on the one-line title at 768 and up), clear of the
# title (also beside the open panel); aria-checked, data-theme and the saved choice
# agree after each toggle.
SWITCH_SPEC = {
  'viewBox': '0 0 34 19',
  'rect': {'x': '0.5', 'y': '0.5', 'width': '33', 'height': '18', 'rx': '9'},
  'light': 'M8.49013 3C8.46086 3.00005 8.43165 3.00266 8.40283 3.0078C6.81071 3.29059 5.37954 4.15251 4.38498 5.42753C3.39042 6.70254 2.90282 8.30048 3.0161 9.91355C3.12938 11.5266 3.83552 13.0407 4.99852 14.1642C6.16152 15.2877 7.69911 15.9412 9.31513 15.9986C9.39718 16.0016 9.47923 15.9986 9.56058 15.9986C10.61 15.9992 11.6441 15.7471 12.5755 15.2636C13.5069 14.7801 14.3082 14.0794 14.9116 13.2208C14.9605 13.1469 14.9891 13.0613 14.9944 12.9728C14.9997 12.8842 14.9816 12.7958 14.9419 12.7165C14.9022 12.6372 14.8423 12.5698 14.7682 12.521C14.6941 12.4722 14.6085 12.4438 14.5199 12.4387C13.521 12.351 12.5556 12.0349 11.6984 11.5146C10.8412 10.9944 10.1151 10.284 9.57617 9.43837C9.03728 8.59274 8.70006 7.63452 8.59057 6.63777C8.48108 5.64102 8.60226 4.63245 8.94473 3.69C8.97387 3.6146 8.98457 3.53332 8.97594 3.45295C8.96731 3.37257 8.93961 3.29542 8.89514 3.22792C8.85066 3.16042 8.79071 3.10452 8.72026 3.06487C8.64981 3.02523 8.57091 3.00299 8.49013 3Z',
  'dark': 'M6.75124 2.7068C6.52202 3.68541 6.49083 4.69999 6.65951 5.69083C6.82819 6.68168 7.19332 7.62878 7.73344 8.47643C8.27355 9.32407 8.97774 10.0551 9.80456 10.6266C10.6314 11.1981 11.5642 11.5984 12.548 11.8041C12.0307 12.3392 11.4112 12.765 10.7262 13.0561C10.0413 13.3472 9.3048 13.4977 8.56054 13.4987C8.49129 13.4987 8.42144 13.5013 8.35164 13.4987C7.05597 13.4529 5.81729 12.9547 4.85072 12.0906C3.88416 11.2265 3.25079 10.0512 3.06061 8.76875C2.87042 7.48629 3.13545 6.17773 3.80965 5.07034C4.48385 3.96295 5.52464 3.12669 6.75124 2.7068V2.7068ZM7.48999 1.5C7.46072 1.50005 7.43151 1.50266 7.40269 1.5078C5.81057 1.79059 4.3794 2.65251 3.38483 3.92753C2.39027 5.20254 1.90267 6.80048 2.01595 8.41355C2.12923 10.0266 2.83538 11.5407 3.99838 12.6642C5.16138 13.7877 6.69897 14.4412 8.31499 14.4986C8.39704 14.5016 8.47909 14.4986 8.56044 14.4986C9.60985 14.4992 10.644 14.2471 11.5754 13.7636C12.5067 13.2801 13.308 12.5794 13.9114 11.7208C13.9604 11.6469 13.9889 11.5613 13.9942 11.4728C13.9995 11.3842 13.9814 11.2958 13.9417 11.2165C13.902 11.1372 13.8421 11.0698 13.768 11.021C13.694 10.9722 13.6083 10.9438 13.5198 10.9387C12.5209 10.851 11.5555 10.5349 10.6983 10.0146C9.84104 9.49439 9.11492 8.784 8.57603 7.93837C8.03714 7.09274 7.69991 6.13452 7.59042 5.13777C7.48094 4.14102 7.60211 3.13245 7.94459 2.19C7.97373 2.1146 7.98442 2.03332 7.9758 1.95295C7.96717 1.87257 7.93947 1.79542 7.89499 1.72792C7.85052 1.66042 7.79056 1.60452 7.72012 1.56487C7.64967 1.52523 7.57077 1.50299 7.48999 1.5V1.5Z',
}
THEME_JS=r"""async () => {
  const SPEC=__SWITCH_SPEC__;
  const bad=[], ok=(n,v)=>{ if(!v) bad.push(n) }, wait=ms=>new Promise(r=>setTimeout(r,ms));
  const sw=document.getElementById('theme-switch'), html=document.documentElement, svg=sw.querySelector('svg');
  const rect=svg.querySelector('rect'), light=svg.querySelector('.moon-light'), darkWrap=svg.querySelector('.moon-dark'), darkG=darkWrap&&darkWrap.querySelector('g'), dark=darkG&&darkG.querySelector('path');
  // The moon travels on the panel's pace and curve
  const panelT=getComputedStyle(document.getElementById('side-panel')), moonT=getComputedStyle(light);
  ok('moon on the panel timing '+moonT.transitionDuration+' '+moonT.transitionTimingFunction,moonT.transitionDuration.split(',')[0].trim()===panelT.transitionDuration.split(',')[0].trim()&&moonT.transitionTimingFunction.split(', ')[0]===panelT.transitionTimingFunction.split(', ')[0]);
  // Verbatim SVG
  ok('viewBox '+svg.getAttribute('viewBox'),svg.getAttribute('viewBox')===SPEC.viewBox);
  Object.entries(SPEC.rect).forEach(([a,v])=>ok('rect '+a,rect.getAttribute(a)===v));
  ok('light moon d',light&&light.getAttribute('d')===SPEC.light);
  ok('dark moon d',dark&&dark.getAttribute('d')===SPEC.dark);
  ok('dark moon at translate(16 1)',darkG&&darkG.getAttribute('transform')==='translate(16 1)');
  ok('three shapes only',svg.querySelectorAll('rect,path').length===3);
  const geo=(where)=>{ const s=svg.getBoundingClientRect(), h=sw.getBoundingClientRect(), b=document.getElementById('alert-banner').getBoundingClientRect(), t=document.querySelector('.hero-title'), tr=t.getBoundingClientRect();
    const lh=parseFloat(getComputedStyle(t).lineHeight), right=Math.max(...[...t.querySelectorAll('.hero-phrase')].map(e=>e.getBoundingClientRect().right));
    ok(where+' svg 34x19 '+s.width+'x'+s.height,Math.abs(s.width-34)<0.01&&Math.abs(s.height-19)<0.01);
    ok(where+' hit area >= 44 '+h.width+'x'+h.height,h.width>=44&&h.height>=44);
    ok(where+' flush right',Math.abs(b.right-s.right)<0.5);
    ok(where+' level with line one',Math.abs((s.top+s.bottom)/2-(tr.top+lh/2))<0.6);
    ok(where+' clear of title '+(s.left-right),s.left-right>=8); };
  const start=html.dataset.theme;
  geo('closed'); selectCluster(D[0]); await wait(500); geo('panel open'); closePanel(); await wait(450);
  ok('role and label',sw.getAttribute('role')==='switch'&&sw.getAttribute('aria-label')==='Dark Mode'&&sw.tagName==='BUTTON');
  const shown=el=>{ const g=el.closest('.moon-light,.moon-dark'), cs=getComputedStyle(g); return cs.opacity==='1'&&(cs.transform==='none'||cs.transform==='matrix(1, 0, 0, 1, 0, 0)') };
  const pure=c=>/^rgba?\((0, 0, 0|255, 255, 255)(, 1)?\)$/.test(c);
  const boxes={};
  for (let k=0;k<2;k++) {
    sw.click(); await wait(450);
    const t=html.dataset.theme;
    let saved=null; try{ saved=localStorage.getItem('theme') }catch(e){}
    ok('toggle '+k,k===0?t!==start:t===start);
    ok('aria matches '+t,sw.getAttribute('aria-checked')===String(t==='dark'));
    ok('saved '+t,saved===t);
    ok('only the '+t+' moon shows',t==='dark'?(shown(dark)&&!shown(light)):(shown(light)&&!shown(dark)));
    const cols=[getComputedStyle(rect).stroke,getComputedStyle(light).fill,getComputedStyle(dark).fill];
    ok('#959595 everywhere '+t+' '+cols,cols.every(c=>c==='rgb(149, 149, 149)'&&!pure(c)));
    ok('track fills like the close button '+t,getComputedStyle(rect).fill===getComputedStyle(document.getElementById('panel-close')).backgroundColor&&['rgba(0, 0, 0, 0)','transparent'].includes(getComputedStyle(sw).backgroundColor));
    const r=svg.getBoundingClientRect(); boxes[t]=[r.left,r.top,r.width,r.height];
  }
  ok('same box in both modes '+boxes.light+' / '+boxes.dark,boxes.light.every((v,i)=>Math.abs(v-boxes.dark[i])<0.01));
  // Green is the title's alone, in both modes; the banner wears the recommendation's surface color
  const rgb=h=>{const e=document.createElement('i');e.style.color=h;document.body.appendChild(e);const c=getComputedStyle(e).color;e.remove();return c};
  const GREEN='rgb(29, 158, 117)', PROPS=['color','backgroundColor','borderTopColor','borderRightColor','borderBottomColor','borderLeftColor','outlineColor'];
  const greens=()=>[...document.querySelectorAll('body *')].filter(e=>e.getClientRects().length&&!e.closest('.hero-accent')&&getComputedStyle(e).visibility!=='hidden')
    .filter(e=>{const s=getComputedStyle(e);return PROPS.some(p=>s[p]===GREEN&&(p==='color'||p==='backgroundColor'||parseFloat(s[p.replace('Color','Width')])>0))}).map(e=>e.className||e.tagName);
  const rec=D.find(i=>i._recommended);
  for (let k=0;k<2;k++) {
    const t=html.dataset.theme, title=getComputedStyle(document.querySelector('.hero-accent')).color, banner=getComputedStyle(document.getElementById('alert-banner')).borderTopColor;
    ok('title green '+t,title===GREEN);
    ok('banner border = surface '+t+' '+banner,banner===rgb(SURF[rec.s].c));
    for (const view of ['first',  'rec']) {
      if(view==='rec'){ selectCluster(rec); await wait(450);
        const c=document.querySelector('#panel-body .card-selected');
        ok('recommendation card bordered in its surface '+t,!!c&&c.classList.contains('card-recommended')&&!!c.querySelector('.alert-eyebrow')&&getComputedStyle(c).borderTopColor===rgb(SURF[rec.s].c)); }
      const g=greens(); ok('green only on the title '+t+' '+view+' '+g.slice(0,3),!g.length);
    }
    closePanel(); await wait(450);
    sw.click(); await wait(100);
  }
  ok('back to start',html.dataset.theme===start);
  try{ localStorage.removeItem('theme') }catch(e){}
  return bad;
}""".replace('__SWITCH_SPEC__', json.dumps(SWITCH_SPEC))
METER_JS=r"""async () => {
  const bad=[], ok=(name,v)=>{ if(!v) bad.push(name) }, wait=ms=>new Promise(r=>setTimeout(r,ms));
  const $=q=>document.querySelector(q), $$=q=>[...document.querySelectorAll(q)];
  // Customer Signal Sources says two things: who is asking, in their own words,
  // and that a second pass added more accounts. Returns a fingerprint
  // (summary | added-by-you header) for before / after comparisons.
  const sources=(card,item,tag)=>{
    const src=accountSources(item), sig=card.querySelector('.signals .disclosure-inner');
    const t=card.querySelector('.signal-summary')?.textContent||'';
    // Dec 1 wording, written out here rather than reusing accountSummary():
    // "12 Accounts Total: 5 Direct Matches + 7 Correlated", every part only when
    // it has accounts, "+ N Added by You" after an overrule or a promote.
    const parts=[src.counts[0]&&src.counts[0]+(src.counts[0]===1?' Direct Match':' Direct Matches'),
      src.counts[1]&&src.counts[1]+' Correlated', src.counts[2]&&src.counts[2]+' Added by You'].filter(Boolean);
    const want=src.total?src.total+(src.total===1?' Account':' Accounts')+' Total: '+parts.join(' + '):'';
    ok('summary line '+item.id+tag+' "'+t+'"',t===want);
    const cnt=k=>+(card.querySelector('.score-row[data-key='+k+'] .detail-strong')?.textContent||0), asking=cnt('customers')+cnt('prospects');
    ok('accounts add up '+item.id+tag,src.total===item.accounts&&src.counts.reduce((a,b)=>a+b,0)===src.total&&(!item.bars.length||asking===item.accounts));
    // No account twice: every chip in the sources is a different account
    const chips=[...card.querySelectorAll('.signals .signal-customer')].map(c=>c.textContent);
    ok('no chip twice '+item.id+tag+' '+chips.filter((c,k)=>chips.indexOf(c)!==k),new Set(chips).size===chips.length&&chips.length===src.total);
    // The original signals first, nothing above them but the summary line, no label
    const kids=[...sig.children].filter(e=>!e.classList.contains('signal-summary'));
    if(src.counts[0]) ok('original first '+item.id+tag,kids[0]?.dataset.source==='original'&&!kids[0].querySelector('.detail-label'));
    // The only section label left is "Added by You", and only when there is one
    const heads=[...sig.querySelectorAll('.detail-label')].map(e=>e.textContent);
    ok('labels '+item.id+tag+' '+heads,heads.join()===(src.counts[2]?'Added by You · '+src.counts[2]+' Account'+(src.counts[2]===1?'':'s'):''));
    // Two pills, Direct Matches and Correlated, and the summary line, nothing else
    ok('one term '+item.id+tag,!/starting cluster|matched in ·|second read|first-pass|match score|a first pass scores/i.test(card.textContent)&&!sig.querySelector('.ai-note, .second-read, .match-score'));
    // "Hand" nowhere in the section's own words (customer quotes are theirs)
    const own=[...card.querySelectorAll('.signals .disclosure-toggle, .signals .signal-summary, .signals .detail-label, .signals .tag')].map(e=>e.textContent).join(' ');
    ok('no hand in sources '+item.id+tag,!/hand|by a person/i.test(own));
    return t+'|'+heads.join();
  };
  const near=(a,b)=>Math.abs(a-b)<0.6;
  // The 55 / 45 split lives in the README, never in the UI
  Object.entries(METER_INFO).forEach(([k,t])=>ok('no weights in info '+k,!/\d+\s*%|up to half/i.test(t)));
  for (const item of D) {
    selectCluster(item); await wait(450);
    const card=$('.card-selected'); if(!card){ ok('card '+item.id,false); continue; }
    const r=e=>e.getBoundingClientRect();
    // The hero: "Potential Impact", the score out of 10 with one decimal, the only gradient
    const hero=card.querySelector('.impact-hero');
    ok('hero '+item.id,!!hero&&hero.querySelector('.impact-label').textContent==='Potential Impact'&&hero.querySelector('.impact-score').textContent===formatScore(item.impactScore)&&hero.querySelector('.impact-of').textContent==='out of 10');
    ok('hero fill '+item.id,hero?.querySelector('.score-fill').style.getPropertyValue('--filled')===Math.round(item.impactScore*10)+'%');
    ok('no old heading '+item.id,!/Potential Impact:/.test(card.textContent));
    const grads=[...card.querySelectorAll('.score-fill')].filter(f=>getComputedStyle(f).backgroundImage.includes('gradient'));
    ok('one gradient '+item.id,grads.length===1&&hero?.contains(grads[0]));
    // How This Was Scored: always open, a plain label (no toggle), between the hero and the signals
    const sc=card.querySelector('.scored'), lb=sc?.querySelector('.scored-label');
    ok('scored open '+item.id,!!lb&&lb.textContent==='How This Was Scored'&&!sc.querySelector('button.disclosure-toggle, [aria-expanded]')&&getComputedStyle(sc).visibility==='visible'&&r(sc.querySelector('.score-rows')).height>0);
    if(!sc) continue;
    ok('order '+item.id,!!(hero.compareDocumentPosition(sc)&4)&&!!(sc.compareDocumentPosition(card.querySelector('.signals .disclosure-toggle'))&4));
    if(item.joined.length) ok('note under hero '+item.id,!!hero.querySelector('.impact-note'));
    const rows=[...sc.querySelectorAll('.score-row')];
    ok('six meters '+item.id,rows.length===(item.bars.length?6:1));
    if(item.bars.length) ok('meter order '+item.id,rows.map(x=>x.dataset.key).join()==='mission_fit,effort,customers,prospects,severity,recency');
    // One number each, and together they make the accounts asking
    if(item.bars.length){ const n=k=>+card.querySelector('.score-row[data-key='+k+'] .detail-strong').textContent;
      ok('customers + prospects '+item.id,/^\d+$/.test(card.querySelector('.score-row[data-key=customers] .detail-strong').textContent)&&n('customers')+n('prospects')===item.accounts); }
    // Engineering Effort right under Mission Fit, no divider; a single promoted request has effort alone
    ok('effort under mission fit '+item.id,rows[item.bars.length?1:0].dataset.key==='effort'&&(!item.bars.length||rows[0].dataset.key==='mission_fit')&&!card.querySelector('.score-divider'));
    const heads=rows.map(x=>r(x.querySelector('.score-head'))), tracks=rows.map(x=>r(x.querySelector('.score-track')));
    const line=Math.min(...heads.map(h=>h.height));
    heads.forEach((h,k)=>{ ok('head height '+item.id+'/'+k,near(h.height/line,Math.round(h.height/line)));  // a long value may wrap on phones, a whole line at a time
      ok('label to bar '+item.id+'/'+k,near(tracks[k].top-h.bottom,tracks[0].top-heads[0].bottom));
      // The divider before effort adds its own gap and hairline, nothing else
      if(k) ok('bar to label '+item.id+'/'+k,near(h.top-tracks[k-1].bottom,heads[1].top-tracks[0].bottom)); });
    const pr=r($('#side-panel'));
    // AI-matched: highest confidence first, then more accounts, then the title
    const am=[...card.querySelectorAll('.ai-match')].map(x=>[+x.dataset.confidence,+x.dataset.accounts,x.querySelector('.suggest-title').textContent]);
    ok('ai-matched order '+item.id,am.every((m,k)=>!k||am[k-1][0]>m[0]||am[k-1][0]===m[0]&&(am[k-1][1]>m[1]||am[k-1][1]===m[1]&&am[k-1][2].localeCompare(m[2])<=0)));
    ok('ai-matched shown '+item.id,am.length===new Set(item.aiMatches.map(m=>m.subject)).size);
    sources(card,item,'');
    if(am.length){
      const sec=card.querySelector('.ai-matches');
      // Each row: the pill and title, then the accounts' words, then the reason as plain text, last
      [...sec.querySelectorAll('.ai-match')].forEach((row,k)=>{
        const g=item.aiMatches.find(m=>toTitleCase(m.subject)===row.querySelector('.suggest-title').textContent);
        const last=row.lastElementChild;
        ok('ai row '+item.id+'/'+k,row.querySelector('.tag-correlated')?.textContent==='Correlated'&&!!g&&last.classList.contains('detail-text')&&!last.querySelector('.signal-customer, b, strong, .detail-strong')&&!!last.textContent.trim());
      });
      ok('no confidence words in matched rows '+item.id,!/model is|confirmed in review/i.test(sec.textContent));
    }
    for (const row of rows) {
      const key=row.dataset.key, b=row.querySelector('.info-btn'), name=row.querySelector('.score-label > span').textContent;
      const tip=b&&document.getElementById(b.getAttribute('aria-describedby'));
      ok('info '+item.id+' '+key,!!b&&b.tagName==='BUTTON'&&b.getAttribute('aria-label')==='About '+name&&!!tip&&tip.textContent===METER_INFO[key]&&tip.getAttribute('role')==='tooltip');
      if(!tip) continue;
      // Scores read out of 10 with one decimal and fill to that number
      if(['mission_fit','severity','recency','effort'].includes(key)){ const v=row.querySelector('.detail-strong').textContent, m=v.match(/^(\d{1,2}\.\d)( · |$)/);
        ok('score format '+item.id+' '+key,!!m&&!v.includes('/10'));
        if(key==='mission_fit') ok('mission fit is just the score '+item.id,/^\d{1,2}\.\d$/.test(v));
        if(m) ok('score fill '+item.id+' '+key,row.querySelector('.score-fill').style.getPropertyValue('--filled')===Math.round(+m[1]*10)+'%'); }
      const lc=getComputedStyle(row.querySelector('.score-label > span')).color;
      ok('icon color '+key,getComputedStyle(b).color===lc);
      showTip(b); await wait(30);
      const t=r(tip);
      ok('tip inside panel '+item.id+' '+key,t.left>=pr.left-0.5&&t.right<=pr.right+0.5&&t.top>=pr.top-0.5&&t.bottom<=pr.bottom+0.5&&getComputedStyle(tip).visibility==='visible');
      ok('one open '+key,$$('.info-tip.open').length===1);
      // The tip spans the meter: the bar track's left and right edges
      const tk=r(row.querySelector('.score-track'));
      ok('tip spans track '+item.id+' '+key,Math.abs(t.left-tk.left)<=1&&Math.abs(t.right-tk.right)<=1);
      ok('tip above or below '+item.id+' '+key,t.bottom<=r(b).top+0.5||t.top>=r(b).bottom-0.5);
    }
    document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
    await wait(30);
    ok('escape closes tip '+item.id,$$('.info-tip.open').length===0&&$('#side-panel').classList.contains('open'));
  }
  // An overrule adds "Added by You" and the counts recount with it; Undo takes both back
  for (const r of TRIAGE.omitted.filter(r=>suggestedCluster(r)).slice(0,3)) {
    const it=suggestedCluster(r).item;
    selectCluster(it); await wait(350);
    const t0=sources($('.card-selected'),it,' before overrule'), n0=it.accounts;
    joinCluster(r,it); selectCluster(it); await wait(350);
    const t1=sources($('.card-selected'),it,' after overrule'), gained=it.accounts-n0;
    ok('added by you '+it.id+' '+t1,gained?t1.endsWith('|Added by You · '+gained+' Account'+(gained===1?'':'s')):!/Added by You/.test(t1));
    undoDecision(r); selectCluster(it); await wait(350);
    const t2=sources($('.card-selected'),it,' after undo');
    ok('undo restores summary '+it.id,t2===t0&&it.accounts===n0);
  }
  closePanel(); await wait(400);
  return bad;
}"""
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
  // Customers and prospects asking add up to the accounts asking, live
  const split=(i,where)=>{ const k=accountKinds(i.nids);
    ok('accounts split '+where+' '+i.id+' '+k.customers+'+'+k.prospects,k.customers+k.prospects===i.accounts); };
  D.forEach(i=>split(i,'at load'));
  $('#unprioritized-btn').click(); await wait(500); counts('open',N,O);
  ok('opens on themes',$('[data-section=themes]').getAttribute('aria-pressed')==='true');
  ok('grouped',O===new Set(TRIAGE.omitted.map(g=>g.subject)).size&&TRIAGE.omitted.every(g=>g.records.length===g.notion_ids.length));
  // Promote button and header dot in the surface color, on every theme
  // Pill colors live in the CSS per mode (--surface, --ink): a card's pill matches its surface's unfilled filter pill
  const surfRgb=s=>{const e=document.createElement('i');e.style.color=SURF[s].c;document.body.appendChild(e);const c=cs(e).color;e.remove();return c};
  const samePill=(b,s)=>{const p=cs($('.fbtn[data-s='+s+']')),q=cs(b);return q.color===p.color&&q.borderTopColor===p.borderTopColor};
  $$('.triage-list .card').forEach((card,k)=>{ const s=TRIAGE.themes[k].surface, b=card.querySelector('[data-action=promote-theme]');
    ok('promote color '+k,samePill(b,s)&&cs(card.querySelector('.item-num')).backgroundColor===surfRgb(s));
    // The cluster card's signals body, open: original signals, one chip per account, no section labels
    const o=card.querySelector('[data-source=original]'), chips=[...card.querySelectorAll('.signal-customer')].map(x=>x.textContent);
    ok('theme signals '+k,!!o&&!o.querySelector('.detail-label')&&new Set(chips).size===chips.length&&chips.length>0&&!/starting cluster|matched in ·|second read|first-pass/i.test(card.textContent)); });
  // Promote, then Undo in the panel
  $('[data-action=promote-theme]').click(); await wait(300); counts('promote',N-1,O);
  let m=D[D.length-1], d=document.getElementById('d'+m.id);
  ok('theme dot',!d.classList.contains('dot-manual')&&cs(d).opacity==='1'&&cs(d).borderTopWidth==='0px'&&cs(d).backgroundColor===surfRgb(m.s));
  ok('theme hover label',d.getAttribute('aria-label')===dotName(m)&&!/Effort/.test(d.querySelector('.dot-label').textContent));
  selectCluster(m); await wait(300);
  const em=$$('#panel-body .card').find(c=>c.querySelector('.item-title')?.textContent===m.title)?.querySelector('.score-row[data-key=effort]');
  ok('theme effort meter',!!em&&em.querySelector('.score-label > span').textContent==='Engineering Effort'&&/^\\d{1,2}\\.\\d$/.test(em.querySelector('.detail-strong').textContent));
  closePanel(); $('#unprioritized-btn').click(); await wait(400);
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
  // Overrule is the Promote pill, in the surface of the cluster it would join
  $$('.card-omitted [data-action=accept]').forEach((b,k)=>{ const tgt=D.find(i=>i.id===+b.dataset.cluster);
    ok('overrule pill '+k,b.tagName==='BUTTON'&&b.classList.contains('fbtn')&&b.classList.contains('fbtn-surface')&&samePill(b,tgt.s)); });
  for(let k=0;k<O;k++){ const at=()=>$$('.triage-list .card')[k];
    const it=D.find(i=>i.id===+at().querySelector('[data-action=accept]').dataset.cluster), was=it.accounts;
    at().querySelector('[data-action=accept]').click(); await wait(120); counts('overrule '+k,N,O-1); ok('overrule adds '+k,it.accounts>=was&&TRIAGE.omitted[k].notion_ids.every(x=>it.nids.includes(x)));
    split(it,'after overrule '+k);
    at().querySelector('[data-action=undo]').click(); await wait(120); counts('undo overrule '+k,N,O);
    split(it,'after undo '+k); ok('undo restores accounts '+k,it.accounts===was); }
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
# State walk: from every starting state, each triage decision a person can make, then Undo
# and close, all with real clicks and typing. Every step checks the map state rules.
INV="""() => {
  const bad=[], ok=(n,v)=>{ if(!v) bad.push(n) }, $=q=>document.querySelector(q), $$=q=>[...document.querySelectorAll(q)];
  const open=$('#side-panel').classList.contains('open'), dot=i=>document.getElementById('d'+i.id);
  ok('selected in D',!selected||D.includes(selected));
  const rings=$$('.dot.dot-ring');
  ok('one ring, the selected',rings.length===(selected?1:0)&&(!selected||rings[0]===dot(selected)));
  ok('selected not dimmed',!selected||!dot(selected).classList.contains('dot-dim'));
  // Dimming follows the view: no filter lights all (or only the cluster chosen directly), a surface exactly its dots, triage exactly what this session touched
  const want=D.filter(i=>!active?(!selected||i===selected):(active==='__unprioritized__'?!!i._record||i.joined.length>0:i.s===active)).map(i=>i.id).sort((a,b)=>a-b);
  const lit=D.filter(i=>!dot(i).classList.contains('dot-dim')).map(i=>i.id).sort((a,b)=>a-b);
  ok('lit set '+JSON.stringify(lit)+' want '+JSON.stringify(want),JSON.stringify(lit)===JSON.stringify(want));
  ok('filled pill is active',JSON.stringify($$('.fbtn[data-s].fbtn-filled').map(b=>b.dataset.s))===JSON.stringify(SK.includes(active)?[active]:[]));
  const tri=active==='__unprioritized__';
  ok('triage pill is active',$('#unprioritized-btn').classList.contains('fbtn-active')===tri);
  ok('triage active only in triage',tri===(open&&panelMode==='unprioritized'));
  if(open&&panelMode==='search'){
    ok('search: no selection or filter',!selected&&!active);
    const q=$('#search-input').value.trim().toLowerCase(), labels=$$('#search-results .search-group-label').map(e=>e.textContent);
    SK.forEach(s=>ok('search group '+s,D.some(i=>i.s===s&&(!q||searchableTextForItem(i).includes(q)))===labels.includes(categoryLabel(s))));
  }
  if(!open){
    ok('closed: no filter or selection',!active&&!selected);
    ok('closed: nothing dimmed',!$$('.dot-dim').length);
    ok('closed: search inputs empty',!$('#search-input').value&&!$('#toolbar-search-input').value);
  }
  ok('banner full strength',getComputedStyle($('#alert-banner')).opacity==='1');
  // No person grouped the starting clusters: the words never reach the UI
  ok('no grouped by hand or by a person in the UI',!/grouped by hand|hand-grouped|by a person/i.test(document.body.textContent));
  ok('no pillar in the UI',!/pillar/i.test(document.body.textContent));
  ok('no Search Issues in the UI',!/search issues/i.test(document.body.textContent+' '+[...document.querySelectorAll('[placeholder]')].map(e=>e.placeholder).join(' ')));  // Exactly one bordered card, the selected cluster's, in its surface color; none on first load, in search or in triage
  const rgb=h=>{const e=document.createElement('i');e.style.color=h;document.body.appendChild(e);const c=getComputedStyle(e).color;e.remove();return c};
  // Widths are compared to the banner's: Chrome snaps 1.5px to device pixels
  const bw=getComputedStyle($('#alert-banner')).borderTopWidth;
  const cards=$$('#panel-body .card'), wear=c=>getComputedStyle(c).borderTopColor===rgb(c.style.getPropertyValue('--surface')||'#000')&&getComputedStyle(c).borderTopWidth===bw;
  const worn=open?cards.filter(wear):[], want1=open&&panelMode==='category'&&!!selected;
  ok('bordered cards '+worn.length,worn.length===(want1?1:0)&&cards.filter(c=>c.classList.contains('card-selected')).length===(want1?1:0));
  if(want1&&worn[0]) ok('bordered card is the selected one in its surface',worn[0].dataset.cluster===String(selected.id)&&getComputedStyle(worn[0]).borderTopColor===rgb(SURF[selected.s].c));
  const recCard=cards.find(c=>c.classList.contains('card-recommended'));
  if(recCard&&!(selected&&selected._recommended)) ok('recommendation card unbordered while another is selected',!wear(recCard)&&!!recCard.querySelector('.alert-eyebrow'));
  const rec=D.find(i=>i._recommended);
  ok('banner border = its surface',getComputedStyle($('#alert-banner')).borderTopColor===rgb(SURF[rec.s].c)&&parseFloat(bw)>=1);
  $$('.fbtn[data-s]').forEach(b=>ok('pill count '+b.dataset.s,b.textContent.endsWith('('+D.filter(i=>i.s===b.dataset.s).length+')')));
  const n=TRIAGE.themes.filter(r=>!r.decision).length;
  ok('triage pill count',$('#unprioritized-btn').textContent===(n?'Triage ('+n+')':'Triage: Clear'));
  return bad;
}"""
SNAP="JSON.stringify([D.map(i=>[i.id,i.s,i.accounts,i.nids.length,i.joined.length]),Object.values(TRIAGE).flat().filter(r=>r.decision).length])"
async def walk(pg,w):
  phone=w<=640; bad=[]; n=0
  first=await pg.evaluate(SNAP)
  is_open=lambda: pg.evaluate("document.getElementById('side-panel').classList.contains('open')")
  async def check(tag):
    nonlocal n; n+=1
    for f in await pg.evaluate(INV): bad.append(f'{tag}: {f}')
  async def open_search():
    if phone and await is_open() and not await pg.is_visible('#search-input'):
      await pg.click('#panel-close'); await pg.wait_for_timeout(300)
    if not await is_open():
      await pg.click('#toolbar-search-input' if phone else '#search-btn'); await pg.wait_for_timeout(400)
  async def search(q):
    await open_search()
    await pg.fill('#search-input',''); await pg.locator('#search-input').press_sequentially(q[:24]); await pg.wait_for_timeout(300)
  async def triage(section):
    if await pg.evaluate("panelMode")!='unprioritized' or not await is_open():
      if phone and await is_open(): await pg.click('#panel-close'); await pg.wait_for_timeout(300)
      await pg.click('#unprioritized-btn'); await pg.wait_for_timeout(400)
    await pg.click(f'[data-section={section}]'); await pg.wait_for_timeout(250)
  card=lambda key: f'#panel-body .card[data-key="{key}"]'
  theme=await pg.evaluate("[TRIAGE.themes[1].key,TRIAGE.themes[1].title]")
  single=await pg.evaluate("[TRIAGE.singles[0].key,TRIAGE.singles[0].subject]")
  omit=await pg.evaluate("[TRIAGE.omitted[0].key,TRIAGE.omitted[0].subject]")
  other=await pg.evaluate("D.find(i=>!i._recommended&&i.s!==D.find(r=>r._recommended).s).id")
  async def pick(sel,key): await pg.select_option(card(key)+' .promote-select',await pg.evaluate("SK[2]"))
  starts={
    'nothing':[],
    'surface list':[('#hfilters .fbtn[data-s]',)],
    'cluster':[(f'#d{other}',)],
    'recommendation':[('#alert-banner .alert-title',)],
    'triage themes':[('#unprioritized-btn',)],
    'triage omitted':[('#unprioritized-btn',),('[data-section=omitted]',)],
    'search':[('#toolbar-search-input' if phone else '#search-btn',)],
  }
  actions={
    'promote theme from search':(lambda: search(theme[1]),theme[0],'[data-action=promote-theme]'),
    'promote single from search':(lambda: search(single[1]),single[0],None),
    'overrule from search':(lambda: search(omit[1]),omit[0],'[data-action=accept]'),
    'promote from triage':(lambda: triage('themes'),theme[0],'[data-action=promote-theme]'),
    'overrule from triage':(lambda: triage('omitted'),omit[0],'[data-action=accept]'),
  }
  for sname,clicks in starts.items():
    for aname,(get_there,key,btn) in actions.items():
      tag=f'{w} {sname} > {aname}'
      try:
        for (sel,) in clicks: await pg.click(sel); await pg.wait_for_timeout(350)
        await check(tag+' / start')
        await get_there(); await check(tag+' / there')
        if btn: await pg.click(card(key)+' '+btn)
        else: await pick(None,key)
        await pg.wait_for_timeout(350); await check(tag+' / decided')
        await pg.click(card(key)+' [data-action=undo]'); await pg.wait_for_timeout(350); await check(tag+' / undo')
        await pg.click('#panel-close'); await pg.wait_for_timeout(400); await check(tag+' / close')
        if await pg.evaluate(SNAP)!=first: bad.append(tag+': not back to first load')
      except Exception as e:
        bad.append(f'{tag}: {str(e).splitlines()[0]}')
      if any(b.startswith(tag) for b in bad):  # start the next one clean
        await pg.reload(); await pg.wait_for_timeout(1500)
  # Three themes from three surfaces (two from search, one from triage), then every surface
  # pill and one selected cluster per surface: the lit set is exactly that surface's dots.
  try:
    picks=await pg.evaluate("(()=>{const seen=new Set();return TRIAGE.themes.filter(r=>!seen.has(r.surface)&&seen.add(r.surface)).slice(0,3).map(r=>[r.key,r.title])})()")
    for k,(key,title) in enumerate(picks):
      if k<2: await search(title)
      else: await triage('themes')
      await pg.click(card(key)+' [data-action=promote-theme]'); await pg.wait_for_timeout(350); await check(f'{w} three surfaces / promote {k}')
    promoted=await pg.evaluate("Object.fromEntries(D.filter(i=>i._record).map(i=>[i.s,i.id]))")
    for s_ in await pg.evaluate("SK"):
      if await is_open(): await pg.click('#panel-close'); await pg.wait_for_timeout(350)
      await pg.click(f'#hfilters .fbtn[data-s="{s_}"]'); await pg.wait_for_timeout(350); await check(f'{w} three surfaces / pill {s_}')
      if phone: await pg.click('#panel-close'); await pg.wait_for_timeout(350)
      i=promoted.get(s_) or await pg.evaluate(f"D.find(i=>i.s==='{s_}').id")
      await pg.click(f'#d{i}'); await pg.wait_for_timeout(350); await check(f'{w} three surfaces / select {s_}')
      # Inside a chosen surface the surface stays lit and its pill filled; on phones the pill
      # was closed first, so this was a direct click: only the dot is lit
      if await pg.evaluate("active")!=(None if phone else s_): bad.append(f'{w} select {s_}: active {await pg.evaluate("active")}')
      if not phone:
        o=await pg.evaluate(f"D.find(i=>i.s!=='{s_}').id")
        await pg.click(f'#d{o}', force=True); await pg.wait_for_timeout(350); await check(f'{w} three surfaces / other surface from {s_}')
        if await pg.evaluate(f"active===null&&selected.id==={o}&&document.querySelectorAll('.dot:not(.dot-dim)').length===1")!=True: bad.append(f'{w} other surface from {s_}: filter not dropped')
    await triage('themes')
    for key,_ in picks: await pg.click(card(key)+' [data-action=undo]'); await pg.wait_for_timeout(300)
    await check(f'{w} three surfaces / undo'); await pg.click('#panel-close'); await pg.wait_for_timeout(400); await check(f'{w} three surfaces / close')
    if await pg.evaluate(SNAP)!=first: bad.append(f'{w} three surfaces: not back to first load')
  except Exception as e:
    bad.append(f'{w} three surfaces: {str(e).splitlines()[0]}')
  return f'{n} steps, {len(starts)*len(actions)+1} walks: '+('True' if not bad else 'FAIL '+str(bad[:8]))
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
      print(w,'min clearance px:',worst,'| banner fixed and never dims, halo only on it, ring on the selected, only the chosen dot lit:',allmatch,'|',res[-1],errs)
      if w>=1024: print(w,await dimmed(pg),errs)
      db=await pg.evaluate(DOTS_JS); print(w,'panel dots match the matrix, columns, titles, overrule:',not db,db[:4],errs)
      nb=await pg.evaluate(NUM_JS); print(w,'one number format on cards, triage and search:',not nb,nb[:4],errs)
      mb=await pg.evaluate(METER_JS); print(w,'meters even, info on every meter, tip inside the panel, Escape:',not mb,mb[:6],errs)
      tb=await pg.evaluate(THEME_JS); print(w,'theme switch is the Figma SVG, size, place, moons, toggle:',not tb,tb[:6],errs)
      bad=await pg.evaluate(TRIAGE_JS)+await pills(pg)
      print(w,'triage counts, promoted looks, section pills:',not bad,bad[:6],errs)
      if w in (1440,390): pg.set_default_timeout(5000); print(w,'state walk:',await walk(pg,w),errs)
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
