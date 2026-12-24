// SNACK_URL=http://127.0.0.1:4369 node tests/regression/apple-storage.mjs [output-dir]
// Uses only disposable contexts, synthetic localStorage, and a stubbed health response.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
const {chromium} = createRequire(new URL('../breathwork/package.json', import.meta.url))('playwright');
const origin = new URL(process.env.SNACK_URL || 'http://127.0.0.1:4369');
assert(['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname));
const key = 'memory-snake-world-v1';
const t = Date.now();
const ids = ['left-bed-1','left-bed-3','left-bed-4','left-bed-5','left-bed-7','right-bed-1','right-bed-2','right-bed-3','right-bed-4'];
const slots = [...ids,'window-fern','shelf-orchid','shelf-primrose'].map((slotId,i)=>({
  slotId, status:i<3 || i===9?'ready':'growing', rarity:i===9?'rare':'normal',
  cropType:i===9?'luminous_fern':i===10?'rain_orchid':i===11?'evening_primrose':'strawberry',
  harvestedAt:t-(i===6?3601:1800)*1000, growDurationSec:3600,
}));
const seed = {
  entries:[{ id:'sample-1',stageId:'sample-stage',source:'text',createdAt:new Date(t).toISOString(),
    rawText:'合成记录',cleanedText:'合成记录',fruitType:'happy_apple',reply:'示例' }],
  stages:[{ id:'sample-stage', index:1,startedAt:new Date(t).toISOString(), premiumScrollUnlocked:true, unlockedOrderNo:'synthetic-scroll' }],
  activeStageId:'sample-stage', snakeName:'测试',onboardingDone:true,currentScene:'yard',
  unlockedScenes:['greenhouse'],sceneOrderNos:{greenhouse:'synthetic-greenhouse'},
  garden:{slots,dewLeaves:35,totalHarvested:23},
  shop:{consumables:{honey_pine_nuts:2}, ownedDurables:['warm_lantern'],placedDurables:['warm_lantern']},
};
const browser = await chromium.launch({channel:'chrome'});
const results = [];
try {
  for (const noLocks of [false,true]) {
    const context = await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true, serviceWorkers:'block'});
    context.setDefaultTimeout(7000);
    await context.route('**/*', route=>{
      const url = new URL(route.request().url());
      if(url.origin!==origin.origin)return route.abort();
      if(url.pathname==='/api/health')return route.fulfill({json:{ok:true,aiMode:'fallback'}});
      return url.pathname.startsWith('/api/') ? route.abort() : route.continue();
    });
    await context.addInitScript(({key,seed,noLocks})=>{
      if(window!==top)return;
      if(noLocks)Object.defineProperty(navigator,'locks',{value:undefined});
      if(localStorage.getItem(key)===null)localStorage.setItem(key,JSON.stringify(seed));
      // Simulate a suspended tab. It cannot rely on storage events to prevent double-spending.
      window.addEventListener('storage',event=>event.stopImmediatePropagation(),true);
    },{key,seed,noLocks});
    const [a,b]=await Promise.all([context.newPage(),context.newPage()]);
    const get=()=>a.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
    const errors=[];
    for(const p of [a,b])p.on('pageerror',e=>errors.push(e.message));
    await Promise.all([a.goto(origin.href),b.goto(origin.href)]);
    const ripe=p=>p.locator('button[aria-label^="采收"]');
    for(const p of [a,b])await ripe(p).first().waitFor();
    await a.waitForFunction(key=>JSON.parse(localStorage.getItem(key)).garden.appleTree?.apples.length===4,key);
    const before=await get();
    assert.equal(before.garden.dewLeaves,35);
    assert.equal(before.garden.totalHarvested,23);
    assert.equal(before.garden.slots.find(s=>s.slotId==='window-fern').rarity,'rare');
    await Promise.all([a,b].map(p=>ripe(p).first().evaluate(el=>el.click())));
    await a.waitForFunction(key=>JSON.parse(localStorage.getItem(key)).garden.totalHarvested===24,key);
    const shop=p=>p.getByRole('button',{name:/打开山丘小铺/});
    await Promise.all([a,b].map(p=>shop(p).tap()));
    const snack=p=>p.getByRole('button',{name:/换取烤苹果片/});
    for(const p of [a,b])await snack(p).waitFor();
    await Promise.all([a,b].map(p=>snack(p).evaluate(el=>{el.click();el.click()})));
    await a.waitForFunction(key=>JSON.parse(localStorage.getItem(key)).shop.consumables.baked_apple_chips===1,key);
    await a.waitForTimeout(450);
    await a.reload();
    await ripe(a).first().waitFor();
    const after=await get();
    assert.deepEqual(after.entries, seed.entries);
    assert.equal(after.stages[0].unlockedOrderNo,'synthetic-scroll');
    assert.equal(after.stages[0].premiumScrollUnlocked,true);
    assert.deepEqual(after.sceneOrderNos,seed.sceneOrderNos);
    assert.deepEqual(after.shop.placedDurables,seed.shop.placedDurables);
    assert.deepEqual(after.shop.consumables,{honey_pine_nuts:2,baked_apple_chips:1});
    assert.equal(after.garden.appleTree.apples.length,3);
    assert.equal(after.garden.totalHarvested,24);
    assert.equal(after.garden.dewLeaves,31);
    assert.deepEqual(errors,[]);
    results.push({locking:noLocks?'IndexedDB':'Web Locks',initialRipe:4,finalRipe:3,initialBalance:35,finalBalance:31,harvested:1,bought:1,unchangedJournal:true,retainedPurchases:true});
    await context.close();
  }
}finally{await browser.close()}
if(process.argv[2]){
  await mkdir(process.argv[2],{recursive:true});
  await writeFile(resolve(process.argv[2],'apple-storage.json'), JSON.stringify({synthetic:true,results},null,2));
}
console.log(results);
