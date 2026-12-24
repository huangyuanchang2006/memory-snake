// Pass the local review directory explicitly. The application never loads it.
import {createRequire} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {access} from 'node:fs/promises';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(new URL('../breathwork/package.json',import.meta.url))('playwright');
const browser=await chromium.launch({channel:'chrome'});
try{
 const page=await browser.newPage();
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto(pathToFileURL(resolve(process.argv[2],'index.html')).href);
 for(const width of [1366,360,390]){
  await page.setViewportSize({width,height:width===360?800:844});
  await page.locator('button').nth(width===390?1:0).click();
  const n=await page.evaluate(async()=>{await Promise.all([...document.images].map(img=>img.decode()));return document.images.length});
  assert.equal(n,27);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.waitForFunction(()=>document.querySelector('video').duration>0,null,{timeout:4500});
  const duration=await page.locator('video').evaluate(el=>el.duration);
  assert(duration>=60&&duration<=90);
  const links=await page.locator('a').evaluateAll(nodes=>nodes.map(a=>a.href));
  for(const href of links)if(href.startsWith('file:'))await access(fileURLToPath(href));
  await page.locator('#speed').selectOption('.5');
  await page.locator('#repeat').check();
  assert(await page.locator('video').evaluate(v=>v.loop && v.playbackRate===0.5));
  await page.locator('#speed').selectOption('1');
  await page.locator('#repeat').uncheck();
  assert(await page.locator('video').evaluate(v=>!v.loop && v.playbackRate===1));
  console.log('PASS',width,duration,n);
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close()}
