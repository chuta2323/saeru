/** @file @brief Exercise all six offline games and sample retained browser resources. */
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium} from 'playwright';

const ORIGIN='http://127.0.0.1:8767/';
const GAMES=['mine','lines','chain','route','number','pixel'];
const SAMPLE_MS=60000;

/**
 * @brief Apply one turn and exercise both directions of history through the page controls.
 * @param [in] game Game identifier
 */
function cycle(game) {
  const button=selector=>document.querySelector(selector);
  const cells=document.querySelectorAll('.research-cell,.route-cell,.mine-cell');
  if (game==='mine') {
    cells[0].dispatchEvent(new MouseEvent('contextmenu',{bubbles:true}));
  } else if (game==='chain'||game==='lines') {
    document.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowUp',bubbles:true}));
  } else if (game==='number') {
    document.querySelector('.research-cell:not(.given)').click();
    document.querySelector('#number-pad button').click();
  } else if (game==='pixel') {
    cells[0].click();
  } else {
    cells[0].click();
    if (game==='route') {
      cells[1].click();
    }
    document.dispatchEvent(new KeyboardEvent('keydown',{key:'k',bubbles:true}));
  }
  const turns=()=>button('#turns').textContent;
  if (turns()!=='1') throw new Error(game+' commit');
  for (const [selector,expected] of [['#undo','0'],['#redo','1'],['#undo','0']]) {
    button(selector).click();
    if (turns()!==expected) throw new Error(game+' '+selector);
  }
}

const server=spawn(process.platform==='win32'?'python':'python3',['-m','http.server','8767','--bind','127.0.0.1'],{stdio:'ignore'});
let browser;
try {
  browser=await chromium.launch();
  const clients=[],errors=[];
  for (const game of GAMES) {
    const context=await browser.newContext();
    const page=await context.newPage();
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(ORIGIN+(game==='chain'?'index':game)+'.html');
    await page.evaluate(()=>navigator.serviceWorker.ready);
    await page.reload();
    clients.push({game,page,cdp:await context.newCDPSession(page)});
  }
  const exit=once(server,'exit');
  server.kill();
  await exit;
  assert.equal(await fetch(ORIGIN).then(()=>true,()=>false),false);
  const start=performance.now();
  let completed=0,sample=0;
  while (sample<=5) {
    for (const {game,page} of clients) {
      await page.evaluate(cycle,game);
    }
    completed++;
    if (performance.now()-start>=sample*SAMPLE_MS) {
      for (const client of clients) {
        await client.cdp.send('HeapProfiler.collectGarbage');
        const {usedSize}=await client.cdp.send('Runtime.getHeapUsage');
        const counts=await client.cdp.send('Memory.getDOMCounters');
        console.log(JSON.stringify({sample,completed,game:client.game,usedSize,...counts}));
        if (sample===0) {
          client.initial=counts;
        } else {
          assert.deepEqual(counts,client.initial,client.game+' retained DOM/listeners');
        }
      }
      sample++;
    }
    await delay(100);
  }
  assert.deepEqual(errors,[]);
} finally {
  server.kill();
  await browser?.close();
}
