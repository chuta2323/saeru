/** @file @brief Verify real v1.0.0 sessions and service worker upgrades on the same origin. */
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {chromium,webkit} from 'playwright';
import {placementHistory} from '../session.mjs';
import {validSnapshot} from '../chain.mjs';
import {create as createMerge} from '../merge.mjs';
import {VERSION} from '../game-ui.mjs';

const BASELINE=process.env.SAERU_BASELINE_DIR;
const baselineVersion=process.env.SAERU_BASELINE_VERSION??'1.0.0';
const PORT=8766,ORIGIN='http://127.0.0.1:'+PORT+'/',URL=ORIGIN+'app/';
const NEW_CACHE='saeru-v'+VERSION;
const KEY='saeru.session.v1';
assert.ok(BASELINE,'Set SAERU_BASELINE_DIR to a v1.0.0 checkout');
let server;
/** @brief Serve the specified version at the same origin. @param [in] directory Web root */
async function start(directory) {
  // Python's Last-Modified granularity can treat different checkout contents
  // as identical. Serve unconditional responses for the version-switch test.
  const script=`from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
class Handler(SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path == '/':
            self.send_response(200)
            self.end_headers()
            return
        if not self.path.startswith('/app/'):
            self.send_error(404)
            return
        self.path = self.path[4:]
        if 'If-Modified-Since' in self.headers:
            del self.headers['If-Modified-Since']
        super().do_GET()
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()
ThreadingHTTPServer(('127.0.0.1', ${PORT}), Handler).serve_forever()`;
  server=spawn(process.platform==='win32'?'python':'python3',['-c',script],{cwd:directory,stdio:'ignore'});
  for (let i=0;i<50;i++) {
    try {
      if ((await fetch(URL)).ok) return;
    } catch {}
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  throw new Error('Local server unavailable');
}
/** @brief Stop the active origin. */
async function stop() {
  if (server) {
    const child=server;server=null;
    if (child.exitCode===null&&child.signalCode===null) {
      const exited=once(child,'exit');child.kill();await exited;
    }
  }

}
/** @brief Wait for a controlled page. @param [in] page Playwright page */
async function controlled(page) {
  await page.evaluate(async()=>{
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise(resolve=>{
        navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true});
        if (navigator.serviceWorker.controller) resolve();
      });
    }
  });
}
/** @brief Poll a resolved asynchronous browser condition with a bounded deadline.
 * @param [in] page Playwright page
 * @param [in] predicate Browser-side async predicate
 * @param [in] arg Predicate input
 * @param [in] description Failure context
 */
async function waitResolved(page,predicate,arg,description) {
  const deadline=Date.now()+30000;
  do {
    if (await page.evaluate(predicate,arg)) return;
    await new Promise(resolve=>setTimeout(resolve,100));
  } while (Date.now()<deadline);
  throw new Error('Timed out: '+description);
}
/** @brief Read persisted state. @param [in] page Playwright page @return Session */
async function session(page) {
  return page.evaluate(key=>JSON.parse(localStorage.getItem(key)),KEY);
}
/** @brief Assert a saved snapshot after the UI mounts. @param [in] page Playwright page @param [in] expected Expected session */
async function restored(page,expected) {
  await page.locator('#undo').waitFor();
  await page.waitForFunction(({key,expected})=>JSON.stringify(JSON.parse(localStorage.getItem(key)))===JSON.stringify(expected),{key:KEY,expected});
  assert.deepEqual(await session(page),expected);
}
const games=[['chain','index.html'],['route','route.html'],['mine','mine.html']];
if (baselineVersion==='1.3.9') games.push(['lines','lines.html'],['merge','merge.html']);
for (const engine of [chromium,webkit]) {
  const browser=await engine.launch({headless:true});
  try {
    for (const [game,path] of games) {
      const context=await browser.newContext({viewport:{width:1280,height:900},reducedMotion:'reduce'});
      try {
        await start(BASELINE);
        let page=await context.newPage();
        await page.goto(URL+path);await controlled(page);
        await page.locator('#undo').waitFor();
        assert.ok((await page.locator('footer').textContent()).startsWith('v'+baselineVersion+' · '));
        if (game==='chain'||game==='lines') {
          await page.locator('[data-action="drop"]').click();
        } else if (game==='route') {
          await page.locator('.route-cell').nth(0).click();
          await page.locator('.route-cell').nth(1).click();
          await page.locator('#confirm').click();
        } else if (game==='merge') {
          await page.locator('.research-cell').first().click();
          await page.locator('#confirm').click();
        } else {
          await page.locator('.mine-cell').first().click({button:'right'});
        }
        await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key))?.state.turns===1,KEY);
        const committed=await session(page);
        await page.locator('#undo').click();
        await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key))?.future.length===1,KEY);
        const before=await session(page);
        const migrate=s=>{if(game!=='chain'||baselineVersion!=='1.0.0') return s; const {turnStart,past,future}=placementHistory(s,validSnapshot);return {state:s.state,past,future,turnStart,game:s.game};};
        const migratedBefore=game==='merge'?{state:createMerge(before.state.seed),past:[],future:[],game}:migrate(before),migratedCommitted=migrate(committed);
        assert.equal(before.game,game);
        await stop();await start(process.cwd());
        await page.evaluate(async()=>{
          const reg=await navigator.serviceWorker.getRegistration();
          await reg.update();
        });
        await waitResolved(page,async()=>{
          const reg=await navigator.serviceWorker.getRegistration();
          return reg?.waiting?.state==='installed';
        },undefined,'new worker installed');
        // Observe activation from a same-origin page outside the app scope.
        // It does not keep the old worker alive or trigger app registration.
        const probe=await context.newPage();
        await probe.goto(ORIGIN);
        assert.equal(await probe.evaluate(()=>navigator.serviceWorker.controller),null);
        assert.ok((await (await fetch(URL+'sw.js',{cache:'no-store'})).text()).includes("CACHE_PREFIX+'"+VERSION+"'"));
        await page.close();
        await waitResolved(probe,async({url,cacheName,version})=>{
          const reg=await navigator.serviceWorker.getRegistration(url);
          const keys=await caches.keys();
          if (reg?.active?.state!=='activated'||reg.waiting||reg.installing||keys.some(key=>key.startsWith('saeru-v')&&key!==cacheName)||!keys.includes(cacheName)) return false;
          const cache=await caches.open(cacheName);
          const asset=await cache.match(new URL('game-ui.mjs',url));
          return !!asset&&(await asset.text()).includes('VERSION="'+version+'"');
        },{url:URL,cacheName:NEW_CACHE,version:VERSION},'new worker activated with new cached assets');
        assert.deepEqual(await session(probe),before);
        await probe.close();
        page=await context.newPage();
        await page.goto(URL);
        if (game!=='chain') {
          await page.waitForURL(URL+path);
        }
        await controlled(page);
        await page.waitForFunction(version=>document.querySelector('footer')?.textContent.startsWith('v'+version+' · '),VERSION);
        assert.ok((await page.locator('footer').textContent()).startsWith('v'+VERSION+' · '));
        await restored(page,migratedBefore);
        await stop();
        assert.equal(await fetch(URL).then(()=>true,()=>false),false);
        await page.reload();
        await restored(page,migratedBefore);
        if (game==='merge') {
          assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('saeru.merge.grid.archive.v1'))),before);
          await page.keyboard.press('k');
          await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key))?.state.turns===1,KEY);
          const physical=await session(page);
          await page.locator('#undo').click();
          await page.locator('#redo').click();
          await restored(page,physical);
        } else {
          await page.locator('#redo').click();
          await restored(page,migratedCommitted);
          await page.locator('#undo').click();
          await restored(page,migratedBefore);
        }
        console.log('v'+baselineVersion+' upgrade and offline history passed: '+engine.name()+' '+game);
      } finally {
        await context.close();await stop();
      }
    }
  } finally {
    await browser.close();
  }
}
