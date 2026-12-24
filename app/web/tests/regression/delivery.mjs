// Disposable local world only. Payment query is mocked; no orders are created.
// SNACK_URL=http://127.0.0.1:4369 node tests/regression/delivery.mjs <evidence-dir>
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const {chromium}=createRequire(new URL('../breathwork/package.json',import.meta.url))('playwright');
const base=new URL(process.env.SNACK_URL || 'http://127.0.0.1:4369');
assert(['127.0.0.1','localhost','[::1]'].includes(base.hostname) && ['http:','https:'].includes(base.protocol));
const out=resolve(process.argv[2]);
await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome'});
const context=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true,isMobile:true,hasTouch:true,serviceWorkers:'block'});
context.setDefaultTimeout(9500);
const key='memory-snake-world-v1',stageId='synthetic-delivery',trade='SS9999999123';
const entries=['happy_apple','amber_pinecone','evening_wind','calm_dew'].map((fruitType,i)=>({
  id:'sample-'+i,stageId,fruitType,createdAt:'2026-12-'+(20+i)+'T10:00:00Z',
  rawText:'合成原文 '+i,cleanedText:['吃了一块热乎的面包。','明天有些事要忙。','下班有一点累。','傍晚在窗边听风。'][i],
  reply:'我在这里。',source:'text',isSyntheticDemo:true,
}));
const seed={onboardingDone:true,currentScene:'attic',snakeName:'小青',entries,
  activeStageId:stageId,stages:[{id:stageId,index:1,startedAt:entries[0].createdAt,premiumScrollUnlocked:false}]};
const errors=[],downloads=[],requests=[];
await context.addInitScript(({key,seed})=>{
  if(window===top && !localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(seed));
},{key,seed});
await context.route('**/*',route=>{
  const url=new URL(route.request().url());
  if(url.origin!==base.origin)return route.abort();
  if(!url.pathname.startsWith('/api/'))return route.continue();
  requests.push(url.pathname);
  if(url.pathname==='/api/health')return route.fulfill({json:{ok:true,aiMode:'fallback',payMode:'unconfigured'}});
  if(url.pathname==='/api/respond')return route.fulfill({json:{mode:'fallback',reply:'小小的暖意，留在这里。',cleanedText:'阳光落在窗台上。',isCrisis:false,fruitType:'calm_dew'}});
  if(url.pathname==='/api/pay/query/'+trade)return route.fulfill({json:{
    order:{outTradeNo:trade,status:'PAID',totalAmount:'9.90',stageId,sku:'stage_keepsake_scroll'},
    tradeStatus:'TRADE_SUCCESS',unlocked:true,
  }});
  errors.push(url.pathname);return route.abort();
});
const page=await context.newPage();
page.on('pageerror',e=>errors.push(e.message));
const saved=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
const click=(name,root=page)=>root.getByRole('button',{name,exact:typeof name==='string'}).first().click();
const panel=page.getByRole('dialog',{name:'分享卡与精装回忆画卷导出'});
const capture=async name=>{
  await page.waitForTimeout(350);
  await page.screenshot({path:resolve(out,name+'.png')});
};
async function download(button,suffix,root=page){
  const [file]=await Promise.all([page.waitForEvent('download',{timeout:18000}),click(button,root)]);
  assert.equal(await file.failure(),null);
  const name=file.suggestedFilename();
  assert(name.endsWith(suffix),name);
  const bytes=await readFile(await file.path());
  await writeFile(resolve(out,name),bytes);
  const item={name,bytes:bytes.length};
  if(suffix.endsWith('.png')){
    assert.equal(bytes.subarray(1,4).toString(),'PNG');
    item.width=bytes.readUInt32BE(16);item.height=bytes.readUInt32BE(20);
    assert(item.width>=500 && item.height>300 && bytes.length>10000);
    const colored=await page.evaluate(async data=>{
      const img=new Image();img.src='data:image/png;base64,'+data;
      await img.decode();
      const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
      const c=canvas.getContext('2d');c.drawImage(img,0,0,64,64);
      return new Set(new Uint32Array(c.getImageData(0,0,64,64).data.buffer)).size;
    },bytes.toString('base64'));
    assert(colored>70);
  }
  downloads.push(item);
  return bytes.toString();
}
async function png(suffix,privateCopy=false){
  const text=await panel.innerText();
  assert(!text.includes('合成原文'));
  for(const row of entries)assert.equal(text.includes(row.cleanedText),privateCopy,row.cleanedText);
  assert(text.includes('【合成示例】'));
  await download('导出高清 PNG',suffix+'.png',panel);
}
try {
  await page.goto(base.href);
  await click(/写一句/);
  await page.locator('textarea').fill('阳光落在窗台上。');
  await click('送给小蛇');
  await page.getByText(/阶段蜕皮完成/).waitFor();
  const world=await saved();
  assert.equal(world.entries.length,5);
  assert.equal(world.stages.length,2);
  assert.equal(world.stages[0].dominantFruit,'calm_dew');
  assert.equal(world.stages[0].fruitCounts.calm_dew,2);
  assert(world.stages[0].completedAt);
  assert(!world.stages[0].premiumScrollUnlocked);
  await capture('molt');
  await click('翻开纪念册');
  await page.getByText(entries[0].cleanedText).waitFor();
  await capture('album');
  const md=await download('免费导出 Markdown','.md');
  for(const word of ['合成原文 0','富士苹果','金冠苹果','深红蛇果','青苹果'])assert(md.includes(word),word);
  const backup=JSON.parse(await download('免费导出 JSON','.json'));
  assert.deepEqual(backup.entries,world.entries);
  await click(/免费轻分享卡/);
  await panel.waitFor();
  await png('share-card');
  await click(/精装回忆画卷/,panel);
  await panel.getByText(/样张试阅/).waitFor();
  assert.equal(await panel.getByRole('button',{name:'导出高清 PNG'}).count(),0);
  await capture('locked-scroll');
  await page.goto(new URL('/payment/result?out_trade_no='+trade,base).href);
  await page.getByText(/已核验付款成功/).first().waitFor();
  await page.reload();
  await page.getByText(/已核验付款成功/).first().waitFor();
  const paid=await saved();
  assert.equal(paid.stages[0].unlockedOrderNo,trade);
  assert.equal(paid.stages[0].premiumScrollUnlocked,true);
  assert.equal(paid.stages[1].premiumScrollUnlocked,false);
  await click(/立即查看并导出/);
  await panel.waitFor();
  await png('scroll-deprivatized');
  await click('含文字私藏版',panel);
  await png('scroll-private',true);
  await click(/3 套定制明信片/,panel);
  await png('postcard-attic');
  await click('手账拼贴风',panel);await png('postcard-journal');
  await click('极简色卡风',panel);await png('postcard-swatch');
  assert.deepEqual((await saved()).entries,world.entries);
  assert.deepEqual(errors,[]);
  assert.equal(requests.filter(path=>path==='/api/respond').length,1);
  assert(downloads.length===8);
  const result={synthetic:true,simulatedPaymentOnly:true,downloads,errors};
  await writeFile(resolve(out,'delivery-results.json'),JSON.stringify(result,null,2));console.log(result);
} catch(err){
  console.error(errors,await page.locator('body').ariaSnapshot());
  await capture('failed');throw err;
}finally{await browser.close()}
