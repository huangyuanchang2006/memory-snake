// Use an empty, disposable context. No fixture account, AI response, real payment or microphone.
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {existsSync} from 'node:fs';
import assert from 'node:assert/strict';
const localTools=fileURLToPath(new URL('../../../experiments/baseline/.tools',import.meta.url));
if(existsSync(localTools))process.env.PLAYWRIGHT_BROWSERS_PATH=localTools;
const {chromium}=createRequire(new URL('../breathwork/package.json',import.meta.url))('playwright');
const base=new URL(process.env.SNACK_URL||'http://127.0.0.1:4288');
assert.equal(base.hostname,'127.0.0.1');
const out=resolve(process.argv[2]);await mkdir(out,{recursive:true});
const film=process.argv.includes('--film');
const browser=await chromium.launch({channel:'chrome'});
const stats=[];
try{
for(const [width,height] of film?[[390,844]]:[[360,800],[390,844],[1366,900]]){
 const mobile=width<500,viewport={width,height};
 const ctx=await browser.newContext({viewport,hasTouch:mobile,isMobile:mobile,deviceScaleFactor:1,recordVideo:film?{dir:out,size:viewport}:undefined});
 const p=await ctx.newPage();p.setDefaultTimeout(5200);
 const errors=[],sources=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('response',r=>{if(r.url().endsWith('/api/respond'))sources.push(r.status())});
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===base.origin?r.continue():r.abort());
 const pause=ms=>p.waitForTimeout(film?ms:Math.min(410,ms));
 const shot=async name=>{await p.waitForTimeout(300);await p.screenshot({path:resolve(out,name+'-'+width+'.png')})};
 const button=name=>p.getByRole('button',{name,exact:typeof name==='string'}).first();
 const click=async name=>{console.log(width,String(name));const b=button(name);await (mobile?b.tap():b.click())};
 const state=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('memory-snake-world-v1')));
 const count=async()=> (await state()).garden.appleTree.apples.length;
 const tab=async name=>{await p.getByRole('tab',{name}).click();await pause(1100)};
 try{
 const start=Date.now();
 await p.goto(base.href);await button('跳过起名，说一句').waitFor();await shot('first');
 await pause(1500);await click('跳过起名，说一句');
 const msg='今天终于把那份报告写完了。';
 await p.locator('textarea').pressSequentially(msg,{delay:film?155:30});
 await pause(850);const sent=Date.now();
 await click('说给它听');await button('收起回应').waitFor();
 const appeared=Date.now();const world=await state();
 assert.equal(world.entries.length,1);assert.equal(world.entries[0].rawText,msg);
 assert.equal(await count(),6);assert.equal(world.garden.appleTree.apples.at(-1).fruitType,world.entries[0].fruitType);
 await shot('response');await pause(2700);await click('收起回应');await pause(900);await shot('home');
 const timing=await p.evaluate(()=>({loaded:performance.getEntriesByType('navigation')[0].loadEventEnd,resources:performance.getEntriesByType('resource').filter(r=>r.name.includes('/art/')).map(r=>[new URL(r.name).pathname,r.transferSize]),fcp:performance.getEntriesByName('first-contentful-paint')[0]?.startTime}));
 await tab('小院');
 await p.getByRole('group',{name:/^苹果树，/}).locator('img').evaluateAll(imgs=>Promise.all(imgs.map(i=>i.decode())));
 await shot('tree');await pause(1800);
 for(let i=0;i<5;i++){
   await click(/^采收/);await pause(1300);
   assert.equal((await state()).garden.dewLeaves,i+1);
 }
 await shot('picked');await click(/打开山丘小铺/);await pause(1200);
 await click(/换取烤苹果片/);await shot('bought');await pause(1500);
 assert.equal((await state()).garden.dewLeaves,0);
 assert.equal((await state()).shop.consumables.baked_apple_chips,1);
 await click(/^递给/);await pause(2700);assert.equal((await state()).shop.consumables.baked_apple_chips??0,0);
 await tab('洞屋');
 await click(/打开极简呼吸/);await pause(1000);await click('盒子呼吸 · 4-4-4-4');await pause(1000);await click('1 分钟');
 await p.waitForTimeout(5800);await shot('rest');await click('暂停');await click('到这里就好');
 await p.getByText(/屋顶的树上熟了/).waitFor();await shot('rest-end');
 assert.equal(await count(),2);assert.equal((await state()).entries.length,1);
 const restArt=()=>p.locator('dialog canvas').evaluate(el=>el.toDataURL());
 // Compare idle to idle. The end gesture runs for 1050 ms, even without a save.
 await p.waitForTimeout(1150);
 const beforeSave=await restArt();
 await pause(1600);await button('把这次练习存入日记').evaluate(el=>{el.click();el.click()});
 await p.getByText('已存入日记').waitFor();await pause(900);
 assert.equal(beforeSave===await restArt(),true,'Saving a calm entry must not recolor the resting pet');
 assert.equal(await count(),2);assert.equal((await state()).entries.length,2);
 await click('回去');await click('收起回应');await pause(700);
 for(const msg of ['午后坐在阳台晒太阳。','下班的路上有点累。','窗外的晚风很舒服。']){
  await click(/写一句/);await p.locator('textarea').pressSequentially(msg,{delay:film?85:2});await pause(400);
  await click('送给小蛇');
  if((await state()).entries.length<5 && !msg.includes('晚风')){await button('收起回应').waitFor();await pause(1050);await click('收起回应');await pause(450)}
 }
 await p.getByText(/阶段蜕皮完成/).waitFor();await shot('molt');await pause(2300);
 await click('翻开纪念册');await shot('album');await pause(2400);
 await click(/免费轻分享卡/);await pause(1250);
 await click(/精装回忆画卷/);await p.getByText(/样张试阅/).waitFor();await shot('preview');await pause(3500);
 const after=await state();assert.equal(after.entries.length,5);assert.equal(after.stages.length,2);assert.equal(await count(),5);
 assert.equal(after.stages[0].premiumScrollUnlocked,false);
 assert.equal(await p.locator('[data-molt]').getAttribute('data-molt'),after.stages[0].dominantFruit);
 assert.deepEqual(errors,[]);
 assert.deepEqual(sources,[200,200,200,200]);
 assert(!timing.resources.some(([file])=>file.includes('apple-hill') || file.includes('B3.webp') || file.includes('pear.webp')));
 stats.push({width,height,firstMs:appeared-start,submitToVisibleMs:appeared-sent,timing,sources,apples:await count(),entries:after.entries.length,errors});
 const video=p.video();await ctx.close();
 if(video){
   execFileSync('ffmpeg',['-loglevel','error','-y','-i',await video.path(),'-an','-c:v','libx264','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart',resolve(out,'apple.mp4')]);await video.delete();
 }
 }catch(e){await shot('failure');console.error(await p.locator('body').ariaSnapshot());throw e}
}
}finally{await browser.close();await writeFile(resolve(out,film?'film.json':'journey.json'),JSON.stringify(stats,null,2))}
