// Synthetic, local-only journey. Run with SNACK_URL=http://127.0.0.1:5196 node companionship.mjs /path/to/review
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
const { chromium }=createRequire(new URL('../breathwork/package.json',import.meta.url))('playwright');
const base=new URL(process.env.SNACK_URL||'http://127.0.0.1:5196');
assert(['127.0.0.1','localhost'].includes(base.hostname));
const output=resolve(process.argv[2]);
await mkdir(output,{recursive:true});
const browser=await chromium.launch({channel:'chrome'});
const results=[];
try{
for(const [width,height,room,skin] of [[360,800,'A3','plum'],[390,844,'B3','pear'],[390,844,'A3','plum'],[360,800,'B3','pear'],[1366,900,'A3','plum']]){
  const ctx=await browser.newContext({viewport:{width,height},isMobile:width<500,hasTouch:true,deviceScaleFactor:2,serviceWorkers:'block'});
  const p=await ctx.newPage();
  p.setDefaultTimeout(4900);
  const errors=[];
  let release;
  const firstReply=new Promise(resolve=>{release=resolve});
  p.on('pageerror',e=>errors.push(e.message));
  await ctx.route('**/*',async route=>{
    const u=new URL(route.request().url());if(u.origin!==base.origin)return route.abort();
    if(!u.pathname.startsWith('/api/'))return route.continue();
    if(u.pathname==='/api/health')return route.fulfill({json:{ok:true,aiMode:'fallback',payMode:'unconfigured'}});
    if(u.pathname==='/api/respond'){
      await firstReply;
      return route.fulfill({status:404});
    }
    return route.abort();
  });
  const shot=tag=>p.screenshot({path:resolve(output,[room,skin,width,tag].join('-')+'.png'),scale:'css'});
  const button=name=>p.getByRole('button',{name}).first();
  const tap=async(name,delay=0)=>{await button(name).tap();if(delay)await p.waitForTimeout(delay)};
  const state=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('memory-snake-world-v1')));
  const pose=()=>p.locator('[data-pose]').getAttribute('data-pose');
  const noNarration=async()=>{
    assert.doesNotMatch(await p.locator('main').innerText(),/接住|正在安静听|靠过来|这一刻化作|用动作安静|纯静默模式/);
  };
  try{
    await p.goto(base.href+'?room='+room+'&skin='+skin,{waitUntil:'networkidle'});
    await tap(/先逛逛/,450); await shot('room');
    await tap(/到小床/,170);assert.equal(await pose(),'sleep');await shot('sleep');
    await tap(/轻唤/,390);assert.equal(await pose(),'listening');
    await p.locator('textarea').fill('测试记录，今天有点累。');
    await p.locator('textarea').dispatchEvent('keydown',{key:'Enter',code:'Enter',isComposing:true});
    await p.waitForTimeout(200);
    assert.equal((await state()).entries.length,0);
    await shot('listen');
    await p.evaluate(()=>{
      window.proof=[];
      let lastPose,shown=false;
      const check=()=>{
        const current=document.querySelector('[data-pose]')?.dataset.pose;
        const top=document.querySelector('.storybook-frame').getBoundingClientRect().top;
        if(current!==lastPose)window.proof.push({phase:current,at:performance.now(),top});
        lastPose=current;
        if(!shown&&document.querySelector('[aria-label="收起回应"]')){
          shown=true;
          window.proof.push({phase:'text',at:performance.now(),top});
        }
        if(!shown||current!=='idle')requestAnimationFrame(check);
      };check();
    });
    await Promise.all([p.waitForRequest('**/api/respond'),tap(/送给小蛇/,300)]);
    assert.equal(await pose(),'listening');
    await noNarration();
    assert.equal(await button(/收起回应/).count(),0);
    release();
    await button(/收起回应/).waitFor();
    await p.waitForTimeout(210);
    await noNarration();
    assert.equal((await state()).entries.length,1);
    assert.equal((await state()).garden.appleTree.apples.length,6);
    assert.match(await p.locator('main p[role="status"]').innerText(),/歇/);
    await shot('nod');
    await p.waitForFunction(()=>window.proof.at(-1)?.phase==='idle');
    const proof=await p.evaluate(()=>window.proof);
    assert.deepEqual(proof.map(i=>i.phase),['listening','notice','reply_nod','text','reply_release','idle']);
    assert(proof.find(i=>i.phase==='text').at-proof.find(i=>i.phase==='reply_nod').at>=145,JSON.stringify(proof));
    const restingTops=proof.slice(1).map(frame=>frame.top);
    assert(Math.max(...restingTops)-Math.min(...restingTops)<2,JSON.stringify(proof));
    await tap(/改选苹果/);
    await tap(/^金冠苹果$/);
    await p.locator('[data-pose] [data-fruit="amber_pinecone"]').waitFor();
    const revised=await state();
    assert.equal(revised.entries[0].fruitType,'amber_pinecone');
    assert.equal(revised.garden.appleTree.apples.at(-1).fruitType,'amber_pinecone');
    assert.equal(revised.garden.appleTree.apples.length,6);
    await tap(/收起回应/,300);
    await tap(/推开圆木门/,550);
    await shot('yard');
    await tap(/推开山丘/,450);
    assert.equal((await state()).currentScene,'attic');
    assert.equal(await p.locator('textarea').count(),0);
    await tap(/推开圆木门/,450);
    await tap(/轻唤/,450);
    assert.equal(await pose(),'listening');
    await tap(/^收起$/,450);
    await p.evaluate(()=>{
      const k='memory-snake-world-v1',world=JSON.parse(localStorage.getItem(k));
      world.garden.appleTree.cycleStart-=24*3600000;
      localStorage.setItem(k,JSON.stringify(world));
    });
    await p.reload({waitUntil:'networkidle'});
    await p.waitForTimeout(450);
    const apples=p.getByRole('button',{name:/^采收/});
    assert.equal(await apples.count(),12);
    await shot('full');
    const targets=await apples.evaluateAll(nodes=>nodes.map(b=>{
      const r=b.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
      return {x,y,hit:b.contains(document.elementFromPoint(x,y)),size:[r.width,r.height]};
    }));
    assert(targets.every(x=>x.hit),JSON.stringify(targets));
    for(let i=0;i<12;i++){
      await apples.first().tap();
      await p.waitForFunction(n=>JSON.parse(localStorage.getItem('memory-snake-world-v1')).garden.dewLeaves===n,i+1);
      if(!i){await p.waitForTimeout(250);await shot('pick')}
    }
    assert.equal(await apples.count(),0);
    assert.equal((await state()).entries.length,1);
    await p.waitForTimeout(1400);await shot('empty');
    const scroll=p.locator('[aria-label*="可左右滑动"]');
    await scroll.evaluate(el=>el.scrollLeft=el.scrollWidth);
    await tap(/石拱桥边/,650);await shot('bridge');
    await scroll.evaluate(el=>el.scrollLeft=el.clientWidth*.43);
    await tap(/让小蛇回到门前/,650);
    await tap(/木长椅旁/);
    await tap(/写一句/,500);
    assert.equal(await pose(),'listening');
    const target=await p.locator('[data-pose]').evaluate(b=>b.parentElement.style.left);
    const returned=await p.getByRole('button',{name:/唤小蛇回到圆门前/}).count();
    assert.equal(returned, target==='64%'?1:0);
    await tap(/^收起$/,400);
    await tap(/推开山丘/,420);
    await tap(/地毯边的蜕皮/,330);await tap(/^关闭$/,350);
    await tap(/复古街机玩 Nokia/,350);await tap(/离开机台/,350);
    await p.emulateMedia({reducedMotion:'reduce'});
    await tap(/轻唤/,200);
    await p.locator('textarea').fill('测试，慢一点。');
    await tap(/送给小蛇/);
    await button(/收起回应/).waitFor();
    assert.equal(await pose(),'reply_nod');
    assert.equal((await state()).entries.length,2);
    await noNarration();
    assert.equal(await p.locator('main p[role="status"]:not(.sr-only)').count(),0);
    await p.locator('#thoughtComposer').waitFor({state:'detached'});
    await shot('gesture-only');
    await tap(/收起回应/,350);
    assert.equal(await pose(),'idle');
    const beforeSilent=(await state()).entries;
    assert.match(beforeSilent[0].reply,/歇/);
    assert.equal(beforeSilent[1].reply,'');
    await p.emulateMedia({reducedMotion:'no-preference'});
    await tap(/纯静默/,350);
    assert.equal((await state()).silentMode,true);
    await tap(/轻唤/,230);
    assert.equal(await pose(),'listening');
    await p.locator('textarea').fill('测试，今天有点累。');
    await tap(/送给小蛇/);
    await button(/收起回应/).waitFor();
    const afterSilent=(await state()).entries;
    assert.equal(afterSilent.length,3);
    assert.deepEqual(afterSilent.slice(0,2),beforeSilent);
    assert.equal(afterSilent[2].rawText,'测试，今天有点累。');
    assert.equal(afterSilent[2].reply,'');
    await noNarration();
    assert.equal(await p.locator('main p[role="status"]:not(.sr-only)').count(),0);
    await button(/改选苹果/).waitFor();
    await p.locator('#thoughtComposer').waitFor({state:'detached'});
    await shot('silent');
    await tap(/改选苹果/);
    await p.getByRole('group',{name:'改选这句记录的情绪苹果'}).waitFor();
    await p.getByRole('tab',{name:'小院'}).tap();
    // setScene commits through the cross-tab lock before changing the view.
    await p.getByRole('group',{name:/^苹果树，/}).waitFor();
    assert.equal(await button(/改选苹果/).getAttribute('aria-expanded'),'false');
    assert.equal(await p.getByRole('group',{name:'改选这句记录的情绪苹果'}).count(),0);
    await tap(/收起回应/);
    await tap(/写一句/);
    await p.locator('textarea').fill('测试，今天有点累。');
    await tap(/送给小蛇/);
    await p.locator('[data-pose="reply_nod"]').waitFor();
    await tap(/写一句/);
    await p.locator('textarea').fill('下一句还没发');
    await p.waitForTimeout(910);
    assert.equal(await pose(),'listening');
    assert.equal(await button(/收起回应/).count(),0);
    assert.equal((await state()).entries.length,4);
    await p.locator('textarea').fill('我不想活了');
    await tap(/送给小蛇/);
    await p.getByRole('alert').getByText('免费人工求助热线').waitFor();
    assert.equal(await button(/改选苹果/).count(),0);
    assert.equal((await state()).entries.length,4);
    assert.deepEqual(errors,[]);
    results.push({width,height,room,skin,proof,targets});
    console.log('PASS',room,width,JSON.stringify(proof));
  }catch(e){
    console.error(errors);await shot('failure');throw e;
  }finally{release();await ctx.close()}
}
}finally{await browser.close();await writeFile(resolve(output,'stage.json'),JSON.stringify(results,null,2))}
