/** @file @brief Browser smoke tests for all games, history and offline navigation. */
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {chromium,webkit} from 'playwright';
import {VERSION} from '../game-ui.mjs';

const PORT=8765;
const URL='http://127.0.0.1:'+PORT+'/';
let server,browser;

/** @brief Start a local HTTP origin for a test context. */
function startServer() {
  server=spawn(process.platform==='win32'?'python':'python3',['-m','http.server',String(PORT),'--bind','127.0.0.1'],{stdio:'ignore'});
}

/** @brief Stop the actual origin, avoiding engine-specific offline emulation. */
async function stopServer() {
  if(!server) return;
  const child=server;
  server=null;
  if(child.exitCode!==null||child.signalCode!==null) return;
  const exited=once(child,'exit');
  child.kill();
  await exited;
}

/**
 * @brief Wait for the local server before testing.
 */
async function ready() {
  for(let i=0;i<50;i++) {
    try {
      if((await fetch(URL)).ok) return;
    } catch {}
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  throw new Error('Local server unavailable');
}

/**
 * @brief Observe distinct mutated descendants without altering game input.
 * @param [in] page Playwright page
 * @param [in] root Observed DOM container selector
 * @param [in] cell Cell selector, or null to count all mutated targets
 */
async function observeUpdates(page,root,cell=null) {
  await page.evaluate(({root,cell})=>{
    const targets=new Set();
    const record=records=>{
      for (const mutation of records) {
        const element=mutation.target instanceof Element?mutation.target:mutation.target.parentElement;
        const target=cell?element.closest(cell):element;
        if (target) {
          targets.add(target);
        }
      }
    };
    const observer=new MutationObserver(record);
    observer.observe(document.querySelector(root),{childList:true,attributes:true,subtree:true,characterData:true});
    window.finishUpdateObservation=()=>{
      record(observer.takeRecords());
      observer.disconnect();
      return targets.size;
    };
  },{root,cell});
}

/**
 * @brief Assert a visible metric value.
 * @param [in] page Playwright page
 * @param [in] id Element ID
 * @param [in] value Expected number
 */
async function metric(page,id,value) {
  try {
    await page.waitForFunction(({id,value})=>document.getElementById(id)?.textContent===String(value),{id,value},{timeout:10000});
  } catch (error) {
    const actual=await page.locator('#'+id).textContent({timeout:1000}).catch(()=>'<missing>');
    throw new Error(page.url()+' #'+id+': expected '+value+', actual '+actual,{cause:error});
  }
}

/**
 * @brief Verify the compact game heading and silent successful saves.
 * @param [in] page Playwright page
 * @param [in] name Current game display name
 */
async function compactGame(page,name) {
  await page.locator('header .game-tabs a[aria-current="page"]').waitFor();
  await page.locator('#undo').waitFor();
  assert.equal(await page.locator('main h1').count(),0);
  assert.equal(await page.getByRole('region',{name,exact:true}).count(),1);
  assert.equal(await page.locator('header .game-tabs a[aria-current="page"]').getAttribute('aria-label'),name);
  assert.equal(await page.locator('#storage').textContent(),'');
  assert.equal(await page.locator('#storage').evaluate(element=>getComputedStyle(element).position),'absolute');
  const helpLayout=await page.locator('.help-bar').evaluate(element=>({
    alignment:getComputedStyle(element).justifyContent,
    offset:element.firstElementChild.getBoundingClientRect().left-element.getBoundingClientRect().left,
  }));
  assert.ok(['flex-start','flow-start'].includes(helpLayout.alignment));
  assert.ok(Math.abs(helpLayout.offset)<1,'First help button must align with the start of the bar');
  assert.ok(!(await page.locator('.top-bar').textContent()).includes('[object BarProp]'));
  assert.equal(await page.locator('.top-bar .seed-bar #seed').count(),1);
  assert.equal(await page.locator('.top-bar .seed-bar #reset svg').count(),1);
  assert.equal(await page.locator('.game-controls').count(),0);
  assert.equal(await page.locator('.top-bar #level').count(),0);
  assert.equal(await page.locator('.mine-workspace > .board-panel + .mine-settings #level').count(),name==='MINES'?1:0);
  if (name==='MINES') {
    assert.ok(await page.evaluate(()=>document.querySelector('.mine-settings').getBoundingClientRect().top>=document.querySelector('.board-panel').getBoundingClientRect().bottom-1),'MINES difficulty must follow the field');
  }
  assert.deepEqual(await page.locator('.top-bar .seed-bar button').evaluateAll(buttons=>buttons.map(button=>button.id)),['reset','undo','redo']);
  assert.ok(await page.evaluate(()=>{
    const reset=document.querySelector('#reset').getBoundingClientRect(),undo=document.querySelector('#undo').getBoundingClientRect(),redo=document.querySelector('#redo').getBoundingClientRect();
    return undo.left-reset.right>=redo.left-undo.right+3&&Math.abs(reset.top-undo.top)<=1;
  }),'Start and history controls must have a distinct group gap');
  assert.match(await page.locator('#seed').inputValue(),/^[0-9A-F]{8}$/);
  assert.equal(await page.locator('.game-info .metrics').count(),1);
  assert.equal(await page.locator('#status').count(),0);
  assert.equal(await page.locator('#game-notice').count(),1);
  assert.equal(await page.locator('#game-notice[open]').count(),0);
  assert.equal(await page.locator('.game-progress').count(),name==='MINES'||name==='LINES'?0:1);
  if (name==='MERGE') {
    assert.match(await page.locator('#piece').textContent(),/^次の駒 [12]$/);
  } else if (name!=='MINES'&&name!=='LINES') {
    assert.equal(await page.locator('.game-progress').textContent(),'');
  }
  assert.ok((await page.locator('footer').textContent()).startsWith('v'+VERSION+' · '));
}

/**
 * @brief Assert that the game and board fit the mobile viewport without scrolling.
 * @param [in] page Playwright page
 */
async function fitsViewport(page) {
  const fits=await page.evaluate(()=>{
    const root=document.documentElement;
    const board=document.querySelector('#board,#route-board,#mine-board,#research-board');
    const bounds=board.getBoundingClientRect();
    const scroll=board.closest('.mine-scroll');
    return root.scrollWidth<=root.clientWidth+1&&root.scrollHeight<=root.clientHeight+1&&bounds.width>0&&bounds.height>0&&bounds.left>=0&&bounds.right<=root.clientWidth+1&&bounds.bottom<=root.clientHeight+1&&(!scroll||scroll.scrollWidth<=scroll.clientWidth+1&&scroll.scrollHeight<=scroll.clientHeight+1);
  });
  if (!fits) {
    console.error(await page.evaluate(()=>Object.fromEntries(
      ['html','main','.workspace','.board-panel','.lines-field','#board','.lines-previews','.lines-lamps','.game-controls','footer']
        .filter(selector=>document.querySelector(selector)).map(selector=>{
          const element=document.querySelector(selector);
          return [selector,{bounds:element.getBoundingClientRect().toJSON(),scroll:[element.scrollWidth,element.scrollHeight]}];
        }))));
  }
  assert.ok(fits,'Game must fit mobile viewport: '+page.url()+' '+JSON.stringify(page.viewportSize()));
  assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).overscrollBehavior),'none');
  assert.ok(await page.evaluate(()=>{
    const allowsPinch=element=>['manipulation','pan-x pan-y pinch-zoom'].includes(getComputedStyle(element).touchAction);
    const board=document.querySelector('#board,#route-board,#mine-board,#research-board');
    const scroll=board.closest('.mine-scroll');
    return allowsPinch(document.documentElement)&&allowsPinch(document.body)&&
      getComputedStyle(board).touchAction==='none'&&(!scroll||allowsPinch(scroll));
  }),'Disable double-tap zoom without restricting pinch zoom outside the board');
  if (await page.locator('.lines-previews').count()) {
    assert.ok(await page.locator('.lines-previews').evaluate(previews=>{
      const panel=previews.closest('.board-panel').getBoundingClientRect();
      const bounds=previews.getBoundingClientRect();
      const board=document.getElementById('board').getBoundingClientRect();
      return bounds.width>0&&bounds.bottom<=panel.bottom+1&&bounds.right<=panel.right+1&&Math.abs(bounds.top-board.top)<=1&&Math.abs(bounds.bottom-board.bottom)<=1;
    }),'HOLD, NEXT and lamps must fit the mobile board panel');
    assert.ok(await page.locator('.lines-previews').evaluate(panel=>{
      const rows=[...panel.children].map(element=>element.getBoundingClientRect());
      return rows.every((row,i)=>row.height>0&&row.width>0&&(!i||row.top>=rows[i-1].bottom-1));
    }),'HOLD, both NEXT previews and lamps must occupy separate rows');
    assert.ok(await page.locator('.lines-lamp:not(.lines-ren)').evaluateAll(lamps=>lamps.every(lamp=>{const {width,height}=lamp.getBoundingClientRect();return width>0&&Math.abs(width-height)<=1;})),'Non-REN lamps must stay square on mobile');
    assert.ok(await page.locator('.lines-lamps').evaluate(group=>{const bounds=group.getBoundingClientRect(),panel=group.parentElement.getBoundingClientRect();return Math.abs(bounds.width-panel.width)<=1&&Math.abs(bounds.bottom-panel.bottom)<=1;}),'Achievement lamps must fit the mobile sidebar');
  }
  const infoRow=await page.evaluate(()=>{
    const rect=selector=>document.querySelector(selector).getBoundingClientRect();
    const toolbar=rect('.top-bar'),info=rect('.game-info'),metrics=rect('.metrics'),board=rect('.board-panel');
    const progress=document.querySelector('.game-progress');
    const bounds=progress?.getBoundingClientRect();
    const rowFits=progress?.textContent?bounds.left>=metrics.right+2&&Math.abs((metrics.top+metrics.bottom)/2-(bounds.top+bounds.bottom)/2)<=2:Math.abs(info.width-metrics.width)<=1;
    return toolbar.bottom<=info.top+1&&info.bottom<=board.top+1&&rowFits;
  });
  assert.ok(infoRow,'Shared toolbar and information row must precede the board');
  if (page.viewportSize().width<=620) {
    const ordered=await page.evaluate(()=>{
      const rect=selector=>document.querySelector(selector).getBoundingClientRect();
      const board=rect('#board,#route-board,#mine-board,#research-board');
      const info=rect('.game-info'),panel=rect('.board-panel'),session=rect('.session-bar');
      const settings=document.querySelector('.mine-settings')?.getBoundingClientRect();
      return session.bottom<=info.top+1&&info.bottom<=panel.top+1&&board.bottom<=panel.bottom+1&&(!settings||settings.top>=panel.bottom-1&&settings.bottom<=document.querySelector('footer').getBoundingClientRect().top+1);
    });
    assert.ok(ordered,'Mobile session controls and readouts must precede the board');
    if (page.viewportSize().width>=360) {
      const toolbar=await page.evaluate(()=>{
        const help=document.querySelector('.help-bar').getBoundingClientRect();
        const seed=document.querySelector('.seed-bar').getBoundingClientRect();
        return seed.left>=help.right+4&&Math.abs(seed.top-help.top)<=2;
      });
      assert.ok(toolbar,'Help and seed controls must fit on one row');
    }
  }
}

/**
 * @brief Verify every modal, its close methods and game input isolation.
 * @param [in] page Playwright page
 * @param [in] touch Whether the context has touch input
 */
async function helpDialogs(page,touch) {
  const state=await page.evaluate(()=>localStorage.getItem('saeru.session.v1'));
  const activate=locator=>touch?locator.tap():locator.click();
  assert.deepEqual(await page.locator('.help-bar button').evaluateAll(buttons=>buttons.map(button=>button.getAttribute('aria-label'))),['遊び方','操作方法']);
  for (const [index,label] of ['遊び方','操作方法'].entries()) {
    const button=page.getByRole('button',{name:label,exact:true});
    await activate(button);
    const dialog=page.getByRole('dialog',{name:label});
    await dialog.waitFor({state:'visible'});
    assert.equal(await page.locator('dialog[open]').count(),1);
    assert.ok(await dialog.evaluate(element=>element.matches(':modal')));
    assert.ok(await dialog.locator('ul,ol,table').count()>0,'Structured help content');
    if (touch) {
      assert.ok(['manipulation','pan-x pan-y pinch-zoom'].includes(await dialog.evaluate(element=>getComputedStyle(element).touchAction)),'Help must suppress double-tap zoom and retain native scrolling');
      assert.ok(await dialog.evaluate(element=>element.getBoundingClientRect().height<=window.innerHeight),'Help must fit or scroll within the viewport');
    }
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('a');
    await page.keyboard.press('k');
    await page.keyboard.press('Control+z');
    assert.equal(await page.evaluate(()=>localStorage.getItem('saeru.session.v1')),state);
    if (index===0) {
      await activate(dialog.getByRole('button',{name:'閉じる'}));
    } else if (index===1) {
      await page.keyboard.press('Escape');
    } else if (touch) {
      await page.touchscreen.tap(2,2);
    } else {
      await page.mouse.click(2,2);
    }
    await dialog.waitFor({state:'hidden'});
    assert.equal(await button.evaluate(element=>document.activeElement===element),true);
  }
}

/**
 * @brief Verify typical, compact and landscape phone sizes.
 * @param [in] page Playwright page
 */
async function mobileSizes(page) {
  const original=page.viewportSize();
  for (const size of [original,{width:320,height:568},{width:844,height:390}]) {
    await page.setViewportSize(size);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    await fitsViewport(page);
  }
  await page.setViewportSize(original);
}

/** @brief Exercise native Chromium touch swipes and equivalent WebKit pointer gestures.
 * @param [in] page Playwright page
 * @param [in] context Browser context
 * @param [in] engine Browser type
 * @param [in] selector Gesture surface selector
 * @param [in] from Start coordinates
 * @param [in] to End coordinates
 * @param [in] cancel Cancel instead of release
 */
async function swipe(page,context,engine,selector,from,to,cancel=false) {
  if (engine===chromium) {
    const cdp=await context.newCDPSession(page);
    try {
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...from,id:1}]});
      await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...to,id:1}]});
      await cdp.send('Input.dispatchTouchEvent',{type:cancel?'touchCancel':'touchEnd',touchPoints:[]});
    } finally {
      await cdp.detach();
    }
  } else {
    await page.locator(selector).evaluate((surface,{from,to,cancel})=>{
      const target=document.elementFromPoint(from.x,from.y);
      if (surface.matches('.workspace')) {
        const send=(type,point,ended=false)=>{
          const touch={identifier:1,clientX:point.x,clientY:point.y};
          const event=new Event(type,{bubbles:true,cancelable:true});
          Object.defineProperties(event,{touches:{value:ended?[]:[touch]},changedTouches:{value:[touch]}});
          target.dispatchEvent(event);
          if (type==='touchstart'&&!event.defaultPrevented) throw new Error('Workspace must cancel native touch at first contact');
        };
        send('touchstart',from);
        send('touchmove',to);
        send(cancel?'touchcancel':'touchend',to,true);
        return;
      }
      const capture=surface.setPointerCapture,targetCapture=target.setPointerCapture;
      surface.setPointerCapture=()=>{};
      target.setPointerCapture=()=>{};
      const props={pointerId:1,pointerType:'touch',isPrimary:true,button:0,bubbles:true,cancelable:true};
      try {
        target.dispatchEvent(new PointerEvent('pointerdown',{...props,clientX:from.x,clientY:from.y}));
        target.dispatchEvent(new PointerEvent('pointermove',{...props,clientX:to.x,clientY:to.y}));
        target.dispatchEvent(new PointerEvent(cancel?'pointercancel':'pointerup',{...props,clientX:to.x,clientY:to.y}));
      } finally {
        surface.setPointerCapture=capture;
        target.setPointerCapture=targetCapture;
      }
    },{from,to,cancel});
  }
}

/** @brief Return the center of a visible board element. @param [in] locator Board or cell locator @return CSS pixel coordinates */
async function center(locator) {
  const rect=await locator.boundingBox();
  return {x:rect.x+rect.width/2,y:rect.y+rect.height/2};
}

/** @brief Verify live drag, flick, cancellation and HOLD without changing the fixture.
 * @param [in] page Playwright page
 * @param [in] context Browser context
 * @param [in] engine Browser type
 */
async function fallingSwipes(page,context,engine) {
  const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('saeru.session.v1')));
  const before=await read();
  const board=page.locator('#board'),surface=page.locator('.workspace'),from=await center(board);
  const columns=before.game==='lines'?10:6;
  const cell=await board.evaluate((el,n)=>el.clientWidth/n,columns);
  const flick=Math.max(36,cell*1.5);
  assert.equal(await board.evaluate(el=>getComputedStyle(el).touchAction),'none');
  assert.equal(await surface.evaluate(el=>getComputedStyle(el).touchAction),'none');
  assert.deepEqual(await page.locator('.top-bar .seed-bar button:visible').evaluateAll(buttons=>buttons.map(button=>button.id)),['reset','undo','redo']);
  await swipe(page,context,engine,'.workspace',from,{x:from.x,y:from.y+flick},true);
  assert.deepEqual(await read(),before);
  // Verify live movement, hold repeat, and cancellation using controlled touch timing.
  await surface.evaluate(async(el,{from,cell})=>{
    const read=()=>JSON.parse(localStorage.getItem('saeru.session.v1'));
    const send=(type,x,y)=>{
      const touch={identifier:1,clientX:x,clientY:y};
      const event=new Event(type,{bubbles:true,cancelable:true});
      const ended=type==='touchend'||type==='touchcancel';
      Object.defineProperties(event,{touches:{value:ended?[]:[touch]},changedTouches:{value:[touch]}});
      el.dispatchEvent(event);
      if (type!=='touchcancel'&&!event.defaultPrevented) throw new Error('Native touch action was not cancelled: '+type);
    };
    const check=(condition,message)=>{if(!condition)throw new Error(message);};
    try {
      const initial=read();
      send('touchstart',from.x,from.y);
      send('touchmove',from.x+cell*2.1,from.y);
      check(read().state.active.x===initial.state.active.x+2,'Two-cell horizontal drag must move live');
      send('touchmove',from.x+cell*.9,from.y);
      check(read().state.active.x===initial.state.active.x+1,'Reversing drag must move one cell back');
      send('touchcancel',from.x+cell*.9,from.y);
      check(read().state.active.x===initial.state.active.x+1&&read().state.turns===initial.state.turns,'Cancel preserves movement without committing');
      send('touchstart',from.x,from.y);
      await new Promise(resolve=>setTimeout(resolve,150));
      send('touchmove',from.x,from.y+cell*2.1);
      await new Promise(resolve=>setTimeout(resolve,200));
      send('touchend',from.x,from.y+cell*3.1);
      check(read().state.active.y===initial.state.active.y,'Slow down drag must not descend or drop');
      send('touchstart',from.x,from.y);
      await new Promise(resolve=>setTimeout(resolve,480));
      const descended=read().state.active.y;
      check(descended>=initial.state.active.y+2,'Stationary hold must repeatedly descend');
      send('touchend',from.x,from.y);
      await new Promise(resolve=>setTimeout(resolve,220));
      check(read().state.active.y===descended,'Release must stop descent');
      check(read().state.active.r===initial.state.active.r,'Hold release must not rotate');
      send('touchstart',from.x,from.y);
      await new Promise(resolve=>setTimeout(resolve,280));
      send('touchcancel',from.x,from.y);
      const cancelled=read().state.active.y;
      await new Promise(resolve=>setTimeout(resolve,220));
      check(read().state.active.y===cancelled,'Cancellation must stop descent');
      check(read().state.turns===initial.state.turns,'Hold must never commit');
      check(JSON.stringify(read().past)===JSON.stringify(initial.past),'Drag must not record history');
    } finally {
      send('touchcancel',from.x,from.y);
    }
  },{from,cell});
  if (before.game==='lines') {
    await swipe(page,context,engine,'.workspace',from,{x:from.x,y:from.y-flick});
    assert.equal((await read()).state.holdUsed,true);
    assert.equal((await read()).state.turns,before.state.turns);
    assert.equal((await read()).state.held,before.state.active.kind);
  } else {
    const beforeUp=await read();
    await swipe(page,context,engine,'.workspace',from,{x:from.x,y:from.y-flick});
    assert.deepEqual(await read(),beforeUp,'CHAIN has no HOLD action');
  }
  await swipe(page,context,engine,'.workspace',from,{x:from.x,y:from.y+flick});
  await metric(page,'turns',before.state.turns+1);
  await page.locator('#reset').click();
}

/** @brief Check fallback cancellation and click forwarding using deterministic touch sequences.
 * @param [in] page Playwright page
 */
async function doubleTapGuard(page) {
  await page.evaluate(()=>{
    const button=document.createElement('button');
    button.textContent='Test';button.style.cssText='position:fixed;left:16px;top:70px;z-index:9999;width:80px;height:44px';
    document.body.append(button);
    const rect=button.getBoundingClientRect(),x=rect.x+rect.width/2,y=rect.y+rect.height/2;
    const point={identifier:1,clientX:x,clientY:y};
    let clicks=0;
    button.addEventListener('click',()=>{clicks++;});
    const emit=(target,type,touches,changedTouches=[point])=>{
      const event=new Event(type,{bubbles:true,cancelable:true});
      Object.defineProperties(event,{touches:{value:touches},changedTouches:{value:changedTouches}});
      target.dispatchEvent(event);
      return event.defaultPrevented;
    };
    const tap=target=>{
      emit(target,'touchstart',[point]);
      return emit(target,'touchend',[]);
    };
    const reset=()=>emit(button,'touchcancel',[]);
    const check=(condition,message)=>{if(!condition)throw new Error(message);};
    try {
      reset();
      check(!tap(button),'First tap must remain native');
      button.click();
      check(tap(button)&&clicks===2,'Second tap must suppress zoom and forward exactly one click');
      reset();
      button.id='research-board';
      check(!tap(button)&&tap(button)&&clicks===2,'Pointer-handled actions must not get synthetic clicks');
      button.removeAttribute('id');
      reset();
      tap(button);
      emit(button,'touchstart',[point]);
      const moved={...point,clientX:x+40};
      emit(button,'touchmove',[moved],[moved]);
      check(!emit(button,'touchend',[],[moved]),'Swipes must remain outside the double-tap guard');
      reset();
      tap(button);
      emit(button,'touchstart',[point,{...point,identifier:2}]);
      check(!emit(button,'touchend',[]),'Multiple fingers must remain outside the guard');
      reset();
      const input=document.getElementById('seed');
      check(!tap(input)&&!tap(input),'Input editing must remain native');
    } finally {
      reset();button.remove();
    }
  });
}

/** @brief Verify rapid native taps in the main area outside the board.
 * @param [in] page Playwright page
 */
async function rapidChainTaps(page) {
  const rotation=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('saeru.session.v1')).state.active.r);
  const viewportScale=()=>page.evaluate(()=>window.visualViewport.scale);
  const initialScale=await viewportScale();
  const area=await page.locator('.workspace').boundingBox();
  const info=await page.locator('.game-info').boundingBox();
  const left={x:area.x+area.width*.25,y:info.y+info.height*.5};
  const right={x:area.x+area.width*.75,y:info.y+info.height*.5};
  const before=await rotation();
  await page.touchscreen.tap(left.x,left.y);
  assert.equal(await rotation(),(before+3)%4,'Left half must rotate counterclockwise');
  await page.touchscreen.tap(right.x,right.y);
  assert.equal(await rotation(),before,'Right half must rotate clockwise');
  const board=await page.locator('#board').boundingBox();
  const boardPoint={x:board.x+board.width*.75,y:board.y+board.height*.5};
  for (const point of [left,right,boardPoint]) {
    const before=await rotation(),delta=point.x<area.x+area.width/2?3:1;
    await page.touchscreen.tap(point.x,point.y);
    assert.equal(await rotation(),(before+delta)%4,'First tap must rotate once');
    await page.touchscreen.tap(point.x,point.y);
    assert.equal(await rotation(),(before+2)%4,'Each rapid tap must rotate exactly once');
    await page.waitForTimeout(450);
    assert.equal(await viewportScale(),initialScale,'Double tap must not change the visual viewport scale');
  }
  await metric(page,'turns',0);
  await page.locator('#reset').click();
}

/** @brief Verify the common zoom policy on both board and information area.
 * @param [in] page Playwright page
 * @param [in] boardSelector Visible board or first cell
 */
async function sharedZoomPolicy(page,boardSelector) {
  for (const selector of [boardSelector,'.metrics']) {
    const locator=page.locator(selector).first();
    await locator.evaluate(element=>{
      const rect=element.getBoundingClientRect();
      const point={identifier:1,clientX:rect.x+rect.width/2,clientY:rect.y+rect.height/2};
      const target=document.elementFromPoint(point.clientX,point.clientY);
      for (const type of ['touchstart','touchcancel']) {
        const event=new Event(type,{bubbles:true,cancelable:true});
        Object.defineProperties(event,{touches:{value:type==='touchstart'?[point]:[]},changedTouches:{value:[point]}});
        target.dispatchEvent(event);
        if (type==='touchstart'&&!event.defaultPrevented) throw new Error('All game surfaces must cancel native gestures from first contact');
      }
    });
    const point=await center(locator);
    const scale=await page.evaluate(()=>window.visualViewport.scale);
    await page.touchscreen.tap(point.x,point.y);
    await page.touchscreen.tap(point.x,point.y);
    await page.waitForTimeout(450);
    assert.equal(await page.evaluate(()=>window.visualViewport.scale),scale,'Double tap must not change the viewport scale in '+page.url()+' '+selector);
  }
  await page.locator('#reset').click();
  await metric(page,'turns',0);
}

/** @brief Hold the current destination without moving, using touch or mouse.
 * @param [in] page Playwright page
 * @param [in] context Browser context
 * @param [in] engine Browser type
 * @param [in] locator Destination cell
 * @param [in] touch Whether this is a mobile context
 */
async function confirmHold(page,context,engine,locator,touch) {
  const point=await center(locator);
  if (touch&&engine===chromium) {
    const cdp=await context.newCDPSession(page);
    try {
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...point,id:1}]});
      await page.waitForTimeout(520);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    } finally {
      await cdp.detach();
    }
  } else if (touch) {
    await locator.evaluate(async(cell,point)=>{
      const board=cell.closest('#route-board,#research-board'),capture=board.setPointerCapture;
      board.setPointerCapture=()=>{};
      const props={pointerId:1,pointerType:'touch',isPrimary:true,button:0,clientX:point.x,clientY:point.y,bubbles:true,cancelable:true};
      try {
        cell.dispatchEvent(new PointerEvent('pointerdown',props));
        await new Promise(resolve=>setTimeout(resolve,520));
        cell.dispatchEvent(new PointerEvent('pointerup',props));
        board.dispatchEvent(new PointerEvent('lostpointercapture',props));
      } finally {
        board.setPointerCapture=capture;
      }
    },point);
  } else {
    await page.mouse.move(point.x,point.y);
    await page.mouse.down();
    await page.waitForTimeout(520);
    await page.mouse.up();
  }
}

try {
  for(const [engine,viewports] of [[chromium,[{width:1280,height:900},{width:390,height:844}]],[webkit,[{width:390,height:844}]]]) {
    browser=await engine.launch({headless:true});
    for(const viewport of viewports) {
    startServer();
    await ready();
    const context=await browser.newContext({viewport,hasTouch:viewport.width<600,isMobile:viewport.width<600,reducedMotion:'reduce'});
    const page=await context.newPage();
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(URL);
    await page.evaluate(async()=>{
      await navigator.serviceWorker.ready;
      if(!navigator.serviceWorker.controller) {
        await new Promise(resolve=>{
          navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true});
          if(navigator.serviceWorker.controller) resolve();
        });
      }
    });
    const activate=locator=>viewport.width<600?locator.tap():locator.click();
    // Keep the existing CHAIN action fixture deterministic.
    await page.locator('#seed').fill('1');
    await page.locator('#reset').click();
    // Preview tokens use the same palette as the board, with unchanged numeric IDs.
    const palette=['','rgb(240, 107, 107)','rgb(101, 201, 107)','rgb(108, 169, 242)','rgb(245, 214, 91)'];
    await page.locator('#queue .token').first().waitFor();
    const previewColors=await page.locator('#queue .token').evaluateAll(tokens=>tokens.map(token=>({id:Number(token.dataset.color),symbol:token.textContent,color:getComputedStyle(token).backgroundColor,radius:getComputedStyle(token).borderRadius})));
    assert.equal(previewColors.length,4);
    assert.equal(await page.locator('.chain-field .next-panel #queue .pair').count(),2);
    const expectedPreview=await page.evaluate(()=>JSON.parse(localStorage.getItem('saeru.session.v1')).state.queue.slice(0,2).flatMap(pair=>[pair[1],pair[0]]));
    assert.deepEqual(previewColors.map(token=>token.id),expectedPreview);
    for(const token of previewColors) {
      assert.equal(token.color,palette[token.id]);
      assert.equal(token.symbol,['','●','▲','■','◆'][token.id]);
      assert.equal(token.radius,'50%');
    }
    const initialChain=await page.evaluate(()=>JSON.parse(localStorage.getItem('saeru.session.v1')).state);
    await observeUpdates(page,'.game-info');
    await page.keyboard.press('a');
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('saeru.session.v1')).state.active.r),3);
    assert.equal(await page.evaluate(()=>window.finishUpdateObservation()),0,'CHAIN rotation must not rewrite committed metrics');
    await page.keyboard.press('d');
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('saeru.session.v1')).state.active.r),0);
    assert.deepEqual(await page.locator('header .game-tabs a').evaluateAll(links=>links.map(link=>link.getAttribute('aria-label'))),['MINES','LINES','CHAIN','ROUTE','MERGE']);
    await compactGame(page,'CHAIN');
    await helpDialogs(page,viewport.width<600);
    if (viewport.width<600) {
      await mobileSizes(page);
      await fallingSwipes(page,context,engine);
      await doubleTapGuard(page);
      await rapidChainTaps(page);
      await sharedZoomPolicy(page,'#board');
    }
    assert.ok(await page.locator('header').evaluate(header=>header.scrollWidth<=header.clientWidth),'Header must fit the viewport');
    await page.keyboard.press('ArrowUp');
    await metric(page,'turns',1);
    assert.equal(await page.locator('#turns').textContent(),'1');
    await page.locator('#undo').click();
    await metric(page,'turns',0);
    await page.locator('#redo').click();
    await metric(page,'turns',1);
    await page.reload();
    await metric(page,'turns',1);
    await page.keyboard.press('ArrowUp');
    await metric(page,'turns',2);
    await page.locator('#undo').click();
    await metric(page,'turns',1);
    await page.keyboard.down('ArrowDown');
    await page.waitForTimeout(350);
    await page.keyboard.up('ArrowDown');
    const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem('saeru.session.v1')));
    assert.equal(stored.past.length,1,'Movement must not add history');
    assert.deepEqual(stored.past[0],initialChain);
    assert.equal(stored.future.length,1,'Uncommitted movement must preserve redo');
    assert.notDeepEqual(stored.state.active,stored.turnStart.active);
    await page.reload();
    await metric(page,'turns',1);
    assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('saeru.session.v1'))),stored);
    await page.locator('#redo').click();
    await metric(page,'turns',2);
    assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('saeru.session.v1')).state),stored.future[0]);
    await page.locator('#undo').click();
    await metric(page,'turns',1);
    assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('saeru.session.v1')).state),stored.turnStart);
    await page.keyboard.press('ArrowUp');
    await metric(page,'turns',2);
    assert.equal(await page.locator('#redo').isDisabled(),true);
    // A forced two-chain fixture exercises actual visual stages and input locking.
    await page.evaluate(async()=>{
      const {create,HEIGHT,HIDDEN}=await import('./chain.mjs');
      const state=create(1),y=HEIGHT+HIDDEN-1;
      state.board[y][0]=2;state.board[y][1]=2;state.board[y][2]=2;
      state.board[y][3]=1;state.board[y-1][3]=1;state.board[y-2][3]=1;
      state.active={colors:[1,2],x:3,y:1,r:0};
      localStorage.setItem('saeru.session.v1',JSON.stringify({game:'chain',state,past:[],future:[]}));
    });
    await page.reload();
    await page.locator('#queue .token').first().waitFor();
    await page.keyboard.press('ArrowUp');
    await metric(page,'preview','1連鎖');
    assert.match(await page.locator('#board').getAttribute('aria-label'),/1連鎖：消去前/);
    assert.equal(await page.locator('#undo').isDisabled(),true);
    await page.keyboard.press('ArrowUp');
    await metric(page,'preview','2連鎖');
    await metric(page,'turns',1);
    await metric(page,'score',360);
    await metric(page,'preview','');
    await page.locator('#undo').click();
    await metric(page,'turns',0);
    await page.locator('#redo').click();
    await metric(page,'score',360);
    await page.getByRole('link',{name:'ROUTE'}).click();
    await page.locator('.route-cell').first().waitFor({state:'visible'});
    await metric(page,'turns',0);
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('saeru.session.v1')).game),'route');
    assert.equal(await page.locator('.route-cell').first().evaluate(cell=>getComputedStyle(cell).borderRadius),'50%');
    await page.locator('.route-cell').first().focus();
    await compactGame(page,'ROUTE');
    await helpDialogs(page,viewport.width<600);
    if (viewport.width<600) {
      await mobileSizes(page);
      await sharedZoomPolicy(page,'.route-cell');
    }
    await observeUpdates(page,'#route-board','.route-cell');
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.locator('.route-cell').nth(1).getAttribute('tabindex'),'0');
    assert.equal(await page.evaluate(()=>window.finishUpdateObservation()),2,'ROUTE cursor movement updates only the old and new cells');
    await activate(page.locator('.route-cell').nth(0));
    await activate(page.locator('.route-cell').nth(1));
    assert.equal(await page.locator('#undo').isDisabled(),true);
    await activate(page.locator('.metrics'));
    assert.equal(await page.locator('#route-board').getAttribute('data-draft'),null);
    await activate(page.locator('.route-cell').nth(0));
    await activate(page.locator('.route-cell').nth(1));
    await confirmHold(page,context,engine,page.locator('.route-cell.carried'),viewport.width<600);
    await metric(page,'turns',1);
    await activate(page.locator('.route-cell').nth(0));
    await activate(page.locator('.route-cell').nth(1));
    await page.locator('#undo').click();
    await metric(page,'turns',0);
    assert.equal(await page.locator('#route-board').getAttribute('data-confirmable'),null);
    await activate(page.locator('.route-cell').nth(0));
    assert.equal(await page.locator('#redo').isEnabled(),true);
    await page.locator('#redo').click();
    await metric(page,'turns',1);
    assert.equal(await page.locator('#route-board').getAttribute('data-draft'),null);
    await page.locator('#undo').click();
    await metric(page,'turns',0);
    // A known matching route retains separate tiles and only reports an aggregate count.
    if(engine===chromium&&viewport.width<600){
      const session=await context.newCDPSession(page);
      const cells=page.locator('.route-cell');
      await cells.nth(0).scrollIntoViewIfNeeded();
      for(const [type,index] of [['touchStart',0],['touchMove',1],['touchEnd',null]]){
        const rect=index===null?null:await cells.nth(index).boundingBox();
        const touchPoints=rect?[{id:1,x:rect.x+rect.width/2,y:rect.y+rect.height/2}]:[];
        await session.send('Input.dispatchTouchEvent',{type,touchPoints});
      }
      await metric(page,'turns',0);
      await confirmHold(page,context,engine,page.locator('.route-cell.carried'),true);
      await metric(page,'turns',1);
      await page.locator('#undo').click();
      await metric(page,'turns',0);
      await session.detach();
    }
    await page.evaluate(async()=>{
      const {create,WIDTH,HEIGHT}=await import('./route.mjs');
      const state=create(4);
      state.board=Array.from({length:WIDTH*HEIGHT},(_,i)=>1+((i%WIDTH+Math.floor(i/WIDTH)*2)%6));
      state.board[0]=1;
      state.board[1]=1;
      state.board[2]=2;
      state.board[3]=1;
      localStorage.setItem('saeru.session.v1',JSON.stringify({game:'route',state,past:[],future:[]}));
    });
    await page.reload();
    await activate(page.locator('.route-cell').nth(3));
    await activate(page.locator('.route-cell').nth(2));
    assert.match(await page.locator('#preview').textContent(),/^[1-9][0-9]*コンボ候補/);
    assert.equal(await page.locator('.route-cell').count(),35);
    assert.deepEqual(await page.locator('.route-cell').allTextContents().then(values=>values.slice(0,4)),['1','1','1','2']);
    assert.equal(await page.locator('.route-cell.matched').count(),0);
    await confirmHold(page,context,engine,page.locator('.route-cell.carried'),viewport.width<600);
    await metric(page,'turns',1);
    await page.getByRole('link',{name:'MINES'}).click();
    await page.locator('.mine-cell').first().waitFor({state:'visible'});
    await metric(page,'turns',0);
    await compactGame(page,'MINES');
    await helpDialogs(page,viewport.width<600);
    if (viewport.width<600) {
      await mobileSizes(page);
      await sharedZoomPolicy(page,'.mine-cell');
    }
    assert.equal(await page.locator('.mine-cell').first().evaluate(cell=>getComputedStyle(cell).borderRadius),'0px');
    assert.notEqual(await page.locator('.mine-cell').first().evaluate(cell=>getComputedStyle(cell).boxShadow),'none');
    const flagCell=page.locator('.mine-cell').nth(0);
    if (viewport.width<600) {
      const destination=page.locator('.mine-cell').nth(1);
      await swipe(page,context,engine,'#mine-board',await center(flagCell),await center(destination));
      assert.equal(await destination.getAttribute('tabindex'),'0');
      await metric(page,'turns',0);
      assert.equal(await page.locator('#mine-board').getAttribute('data-swipe-cursor'),'');
      // Chromium exercises native touch input; WebKit exercises the same pointer
      // sequence with a real active touch pointer and a controlled test clock.
      if (engine===chromium) {
        const cdp=await context.newCDPSession(page);
        const rect=await flagCell.boundingBox();
        const point={x:rect.x+rect.width/2,y:rect.y+rect.height/2,id:1};
        for (const expected of ['flag','']) {
          await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
          await page.waitForTimeout(650);
          await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
          assert.equal(await flagCell.getAttribute('data-symbol'),expected);
        }
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
        await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...point,x:point.x+18}]});
        await page.waitForTimeout(650);
        await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        await metric(page,'turns',2);
        await cdp.detach();
      } else {
        // WebKit does not expose a native held-touch API through Playwright.
        // Dispatch a pointer sequence with a test-only capture stub.
        await flagCell.evaluate(async cell=>{
          const capture=cell.setPointerCapture;
          cell.setPointerCapture=()=>{};
          const rect=cell.getBoundingClientRect();
          const props={pointerId:1,pointerType:'touch',isPrimary:true,button:0,clientX:rect.x+rect.width/2,clientY:rect.y+rect.height/2,bubbles:true,cancelable:true};
          try {
            for (const expected of ['flag','']) {
              cell.dispatchEvent(new PointerEvent('pointerdown',props));
              await new Promise(resolve=>setTimeout(resolve,650));
              cell.dispatchEvent(new PointerEvent('contextmenu',props));
              cell.dispatchEvent(new PointerEvent('pointerup',props));
              cell.dispatchEvent(new MouseEvent('click',{bubbles:true,detail:1}));
              if (cell.dataset.symbol!==expected) throw new Error('Long press did not toggle exactly once');
            }
            cell.dispatchEvent(new PointerEvent('pointerdown',props));
            cell.dispatchEvent(new PointerEvent('pointercancel',props));
            await new Promise(resolve=>setTimeout(resolve,650));
          } finally {
            cell.setPointerCapture=capture;
          }
        });
        await metric(page,'turns',2);
      }
    } else {
      await flagCell.click({button:'right'});
      assert.equal(await flagCell.getAttribute('data-symbol'),'flag');
      await flagCell.click({button:'right'});
      assert.equal(await flagCell.getAttribute('data-symbol'),'');
      await metric(page,'turns',2);
    }
    assert.equal(await flagCell.evaluate(cell=>cell.classList.contains('open')),false);
    await page.locator('#reset').click();
    await metric(page,'turns',0);
    await activate(page.locator('.mine-cell').first());
    assert.equal(await page.locator('.mine-cell').first().evaluate(cell=>getComputedStyle(cell).boxShadow),'none');
    await metric(page,'turns',1);
    await page.locator('#level').selectOption('normal');
    assert.equal(await page.locator('#mode').count(),0);
    assert.equal(await page.locator('#level').inputValue(),'normal');
    await page.locator('#reset').click();
    assert.equal(await page.locator('.mine-cell').count(),256);
    if (viewport.width<600) {
      await mobileSizes(page);
      await page.locator('#level').selectOption('hard');
      await page.locator('#reset').click();
      assert.equal(await page.locator('.mine-cell').count(),480);
      await mobileSizes(page);
      await page.locator('#level').selectOption('normal');
      await page.locator('#reset').click();
    }
    await page.locator('.mine-cell').first().focus();
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.locator('.mine-cell').nth(1).getAttribute('tabindex'),'0');
    await page.keyboard.press('k');
    await metric(page,'turns',1);
    assert.equal(await page.locator('.mine-cell').nth(1).getAttribute('data-symbol'),'flag');
    assert.equal(await page.locator('.mine-cell').nth(1).locator('svg.mine-symbol').count(),1);
    const lastMine=await page.evaluate(()=>JSON.parse(localStorage.getItem('saeru.session.v1')));
    assert.equal(lastMine.game,'mine');
    await page.goto(URL);
    await page.waitForURL(URL+'mine.html');
    await metric(page,'turns',1);
    assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('saeru.session.v1'))),lastMine);
    assert.equal(await page.locator('.mine-cell').nth(1).getAttribute('data-symbol'),'flag');
    assert.equal(await page.locator('.mine-cell').nth(1).locator('svg.mine-symbol').count(),1);
    await page.getByRole('link',{name:'CHAIN'}).click();
    await page.locator('#queue .token').first().waitFor();
    await metric(page,'turns',0);
    assert.equal(await page.locator('#undo').isDisabled(),true);
    await page.getByRole('link',{name:'MINES'}).click();
    await page.locator('.mine-cell').first().waitFor();
    await metric(page,'turns',0);
    assert.equal(await page.locator('#undo').isDisabled(),true);
    assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage).filter(key=>key.startsWith('saeru.'))),['saeru.session.v1']);
    // A result appears only when an actual action reaches a terminal state.
    for (const outcome of ['lost','won']) {
      const index=await page.evaluate(async outcome=>{
        const {create,reveal}=await import('./mine.mjs');
        const state=create(1);
        reveal(state,0);
        if (outcome==='won') {
          const last=state.opened.findIndex((open,i)=>!open&&!state.mines[i]);
          state.opened=state.mines.map((mine,i)=>!mine&&i!==last);
          localStorage.setItem('saeru.session.v1',JSON.stringify({game:'mine',state,past:[],future:[]}));
          return last;
        }
        localStorage.setItem('saeru.session.v1',JSON.stringify({game:'mine',state,past:[],future:[]}));
        return state.mines.findIndex(Boolean);
      },outcome);
      await page.reload();
      await activate(page.locator('.mine-cell').nth(index));
      const notice=page.locator('#game-notice');
      await notice.waitFor({state:'visible'});
      assert.equal(await notice.locator('h2').textContent(),outcome==='won'?'クリア！':'ゲームオーバー');
      const terminal=await page.evaluate(()=>localStorage.getItem('saeru.session.v1'));
      await page.keyboard.press('Control+z');
      assert.equal(await page.evaluate(()=>localStorage.getItem('saeru.session.v1')),terminal);
      await activate(notice.getByRole('button',{name:'閉じる'}));
      await notice.waitFor({state:'hidden'});
      await page.locator('#undo').click();
      await page.locator('#redo').click();
      assert.equal(await notice.isVisible(),false);
      await page.reload();
      await metric(page,'turns',2);
      assert.equal(await notice.isVisible(),false);
    }
    await page.locator('#reset').click();
    // A failed save must remain visible; a successful retry removes the warning.
    await page.evaluate(()=>{
      const original=Storage.prototype.setItem;
      Storage.prototype.setItem=function(key,value) {
        if (key==='saeru.session.v1') {
          Storage.prototype.setItem=original;
          throw new Error('Simulated storage failure');
        }
        return original.call(this,key,value);
      };
    });
    await page.locator('#reset').click();
    await metric(page,'storage','端末内保存に失敗しました。');
    assert.notEqual(await page.locator('#storage').evaluate(element=>getComputedStyle(element).position),'absolute');
    await page.locator('#reset').click();
    await compactGame(page,'MINES');
    await page.getByRole('link',{name:'LINES'}).click();
    await compactGame(page,'LINES');
    await helpDialogs(page,viewport.width<600);
    if (viewport.width<600) {
      await mobileSizes(page);
      await fallingSwipes(page,context,engine);
      await sharedZoomPolicy(page,'#board');
    }
    assert.equal(await page.locator('.lines-previews > canvas').count(),3);
    assert.equal(await page.locator('.lines-lamp').count(),5);
    assert.deepEqual(await page.locator('.lines-lamp').evaluateAll(nodes=>nodes.map(node=>node.id)),['tetris-lamp','spin-lamp','ren-lamp','b2b-lamp','all-clear-lamp']);
    assert.equal(await page.locator('.metrics #ren').count(),0);
    assert.ok(await page.locator('.lines-lamps').evaluate(group=>{const [a,b,c,d,e]=[...group.children].map(node=>node.getBoundingClientRect());return a.top===b.top&&a.bottom<c.top&&c.bottom<d.top&&d.top===e.top&&c.width>a.width;}),'Achievement lamps must have three rows');
    assert.ok(await page.locator('#lines-next').evaluate(next=>next.getBoundingClientRect().width>80),'Preview should be enlarged in the default viewport');
    assert.ok(await page.locator('.lines-lamp:not(.lines-ren)').evaluateAll(lamps=>lamps.every(lamp=>{const {width,height}=lamp.getBoundingClientRect();return width>0&&Math.abs(width-height)<=1;})),'Non-REN achievement lamps must be squares');
    assert.ok(await page.locator('.lines-lamps').evaluate(group=>{const bounds=group.getBoundingClientRect(),panel=group.parentElement.getBoundingClientRect(),first=group.firstElementChild.getBoundingClientRect(),last=group.lastElementChild.getBoundingClientRect();return Math.abs(bounds.width-panel.width)<=1&&Math.abs(bounds.bottom-panel.bottom)<=1&&Math.abs(first.top-bounds.top)<=1&&Math.abs(last.bottom-bounds.bottom)<=1&&Math.abs(first.left-bounds.left)<=1&&Math.abs(last.right-bounds.right)<=1;}),'Achievement lamps must fill the sidebar without unused margins');
    assert.ok(await page.locator('.lines-ren').evaluate(lamp=>{const {width,height}=lamp.getBoundingClientRect();return width>height;}),'REN must remain horizontal');
    assert.equal(await page.locator('#b2b-lamp svg text').textContent(),'B2B');
    assert.equal(await page.locator('#spin-lamp svg text').count(),0);
    assert.equal((await page.locator('#lines-next').getAttribute('aria-label')).split(' ').length,2);
    assert.equal((await page.locator('#lines-later').getAttribute('aria-label')).split(' ').length,5);
    assert.ok(await page.locator('.lines-previews').evaluate(panel=>{const board=document.getElementById('board').getBoundingClientRect(),bounds=panel.getBoundingClientRect();return Math.abs(bounds.top-board.top)<=1&&Math.abs(bounds.bottom-board.bottom)<=1;}));
    assert.equal(await page.locator('#lines-next').evaluate(next=>next.getBoundingClientRect().bottom<document.getElementById('lines-later').getBoundingClientRect().top&&document.getElementById('lines-later').getBoundingClientRect().bottom<document.querySelector('.lines-lamps').getBoundingClientRect().top),true);
    assert.ok(await page.locator('#lines-held').evaluate(held=>held.getBoundingClientRect().bottom<document.getElementById('lines-next').getBoundingClientRect().top));
    const readLines=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('saeru.session.v1')));
    const initialLines=await readLines();
    await page.keyboard.press('ArrowRight');
    assert.notDeepEqual((await readLines()).state.active,initialLines.state.active);
    await page.keyboard.press('ArrowDown');
    assert.equal((await readLines()).past.length,0);
    assert.equal(await page.locator('#undo').isDisabled(),true);
    const beforeHold=await readLines();
    await page.keyboard.press('h');
    assert.deepEqual(await readLines(),beforeHold);
    await page.keyboard.press('w');
    assert.equal((await readLines()).state.holdUsed,true);
    const heldOnce=await readLines();
    await page.keyboard.press('w');
    assert.deepEqual(await readLines(),heldOnce,'Second HOLD in the same turn must be ignored');
    assert.equal((await readLines()).past.length,0);
    assert.equal(await page.locator('#undo').isDisabled(),true);
    const draft=await readLines();
    await page.reload();
    assert.deepEqual(await readLines(),draft);
    await page.keyboard.press('ArrowUp');
    await metric(page,'turns',1);
    const placedLines=await readLines();
    assert.deepEqual(placedLines.past,[initialLines.state]);
    assert.deepEqual(placedLines.turnStart,placedLines.state);
    const locked=placedLines.state.board.flat().filter(Boolean);
    assert.equal(locked.length,4);
    assert.equal(new Set(locked).size,1);
    assert.ok(locked[0]>=2&&locked[0]<=8);
    await page.goto(URL);
    await page.waitForURL(URL+'lines.html');
    await metric(page,'turns',1);
    assert.deepEqual(await readLines(),placedLines);
    await page.keyboard.press('ArrowLeft');
    await activate(page.locator('#undo'));
    await metric(page,'turns',0);
    assert.deepEqual((await readLines()).state,initialLines.state);
    assert.equal((await readLines()).state.holdUsed,false);
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.locator('#redo').isEnabled(),true);
    await activate(page.locator('#redo'));
    await metric(page,'turns',1);
    assert.deepEqual((await readLines()).state,placedLines.state);
    await activate(page.locator('#undo'));
    await page.keyboard.press('w');
    await page.keyboard.press('ArrowUp');
    assert.equal(await page.locator('#redo').isDisabled(),true);
    assert.equal((await readLines()).past.length,1);
    // Convert existing action histories, including a partially moved active piece.
    await page.evaluate(async()=>{
      const {create,move,place}=await import('./lines.mjs');
      const state=create(42),first=structuredClone(state);
      move(state,1,0);
      const moved=structuredClone(state);
      place(state);
      const next=structuredClone(state);
      move(state,-1,0);
      localStorage.setItem('saeru.session.v1',JSON.stringify({game:'lines',state,past:[first,moved,next],future:[]}));
    });
    await page.reload();
    const migratedLines=await readLines();
    assert.equal(migratedLines.past.length,1);
    assert.equal(migratedLines.turnStart.turns,1);
    assert.notDeepEqual(migratedLines.state.active,migratedLines.turnStart.active);
    await activate(page.locator('#undo'));
    assert.deepEqual((await readLines()).state,migratedLines.past[0]);
    await activate(page.locator('#redo'));
    assert.deepEqual((await readLines()).state,migratedLines.turnStart);
    // Restore a deterministic spin fixture and verify display and reversible record.
    await page.evaluate(async()=>{
      const {create}=await import('./lines.mjs');
      const state=create(42),bottom=state.board.length-1;
      state.active={kind:2,r:0,x:3,y:bottom-2};
      for (const [x,y] of [[3,bottom-2],[5,bottom-2],[3,bottom]]) {
        state.board[y][x]=1;
      }
      state.board[bottom].fill(1,0,4);
      state.board[bottom].fill(1,5);
      state.combo=1;state.backToBack=1;
      localStorage.setItem('saeru.session.v1',JSON.stringify({game:'lines',state,past:[],future:[]}));
    });
    await page.reload();
    await page.keyboard.press('d');
    await page.keyboard.press('ArrowUp');
    await metric(page,'ren',1);
    assert.equal(await page.locator('#ren-lamp').getAttribute('data-lit'),'true');
    assert.equal(await page.locator('#tetris-lamp').getAttribute('data-lit'),'false');
    assert.equal(await page.locator('#spin-lamp').getAttribute('data-lit'),'true');
    assert.equal(await page.locator('#spin-lamp').getAttribute('aria-label'),'T-SPIN 成立');
    assert.equal(await page.locator('#b2b-lamp').getAttribute('data-lit'),'true');
    assert.equal(await page.locator('#all-clear-lamp').getAttribute('data-lit'),'false');
    await activate(page.locator('#undo'));
    await metric(page,'ren',0);
    assert.equal(await page.locator('#ren-lamp').getAttribute('data-lit'),'false');
    assert.equal(await page.locator('#spin-lamp').getAttribute('data-lit'),'false');
    assert.equal(await page.locator('#b2b-lamp').getAttribute('data-lit'),'false');
    await activate(page.locator('#redo'));
    await metric(page,'ren',1);
    assert.equal(await page.locator('#spin-lamp').getAttribute('data-lit'),'true');
    assert.equal(await page.locator('#b2b-lamp').getAttribute('data-lit'),'true');
    await page.evaluate(async()=>{
      const {create,HIDDEN}=await import('./lines.mjs');
      const state=create(42);
      state.active={kind:0,r:1,x:0,y:HIDDEN};
      for (let y=state.board.length-4;y<state.board.length;y++) {
        state.board[y].fill(1,1);
      }
      localStorage.setItem('saeru.session.v1',JSON.stringify({game:'lines',state,past:[],future:[]}));
    });
    await page.reload();
    await page.keyboard.press('ArrowUp');
    assert.equal(await page.locator('#tetris-lamp').getAttribute('data-lit'),'true');
    assert.equal(await page.locator('#all-clear-lamp').getAttribute('data-lit'),'true');
    assert.equal(await page.locator('#spin-lamp').getAttribute('data-lit'),'false');
    await metric(page,'ren',0);
    await activate(page.locator('#undo'));
    assert.equal(await page.locator('#tetris-lamp').getAttribute('data-lit'),'false');
    assert.equal(await page.locator('#all-clear-lamp').getAttribute('data-lit'),'false');
    const oldLines={game:'lines',state:{seed:12,piece:0,board:Array(49).fill(0)},past:[],future:[]};
    await page.evaluate(saved=>localStorage.setItem('saeru.session.v1',JSON.stringify(saved)),oldLines);
    await page.reload();
    await page.getByRole('dialog',{name:'LINESのルールが変わりました'}).waitFor();
    assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('saeru.lines.placement.archive.v1'))),oldLines);
    await activate(page.getByRole('button',{name:'閉じる'}));
    await metric(page,'turns',0);
    assert.equal(await page.locator('#seed').inputValue(),'0000000C');
    await page.getByRole('link',{name:'MINES'}).click();
    await metric(page,'turns',0);
    await page.getByRole('link',{name:'MERGE'}).click();
    await compactGame(page,'MERGE');
    await helpDialogs(page,viewport.width<600);
    if (viewport.width<600) {
      await mobileSizes(page);
      await sharedZoomPolicy(page,'#research-board');
    }
    const readMerge=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('saeru.session.v1')));
    const initialMerge=await readMerge(),field=page.locator('#research-board');
    await activate(field);
    assert.deepEqual(await readMerge(),initialMerge,'Aiming does not commit');
    await confirmHold(page,context,engine,field,viewport.width<600);
    await metric(page,'turns',1);
    const firstDrop=await readMerge();
    assert.equal(firstDrop.state.bodies.length,1);
    assert.deepEqual(firstDrop.past,[initialMerge.state]);
    await activate(page.locator('#undo'));
    await metric(page,'turns',0);
    await activate(field);
    assert.deepEqual((await readMerge()).future,[firstDrop.state],'Aiming retains redo');
    await activate(page.locator('#redo'));
    await metric(page,'turns',1);
    assert.deepEqual(await readMerge(),firstDrop);
    if (viewport.width<600) {
      const point=await center(field);
      await swipe(page,context,engine,'#research-board',point,{x:point.x+30,y:point.y});
      assert.deepEqual(await readMerge(),firstDrop,'Horizontal drag does not drop');
      await swipe(page,context,engine,'#research-board',point,{x:point.x,y:point.y+40},true);
      assert.deepEqual(await readMerge(),firstDrop,'Cancelled swipe does not drop');
      await swipe(page,context,engine,'#research-board',point,{x:point.x,y:point.y+40});
      await metric(page,'turns',2);
    }
    const legacyState={seed:42,rng:42,piece:1,score:20,turns:2,merges:1,board:Array(25).fill(0)};
    legacyState.board[0]=2;
    const legacyMerge={game:'merge',state:legacyState,past:[{...legacyState,turns:1}],future:[]};
    await page.evaluate(saved=>localStorage.setItem('saeru.session.v1',JSON.stringify(saved)),legacyMerge);
    await page.reload();
    await metric(page,'turns',0);
    assert.equal(await page.locator('#seed').inputValue(),'0000002A');
    assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('saeru.merge.grid.archive.v1'))),legacyMerge);
    assert.deepEqual((await readMerge()).state.bodies,[]);
    await page.evaluate(async()=>{
      const {create,RADII,HEIGHT}=await import('./merge.mjs');
      const state=create(42);
      state.bodies=[{level:state.piece,x:180,y:HEIGHT-RADII[state.piece]}];
      localStorage.setItem('saeru.session.v1',JSON.stringify({game:'merge',state,past:[],future:[]}));
    });
    await page.reload();
    await metric(page,'turns',0);
    await page.keyboard.press('k');
    await metric(page,'turns',1);
    await metric(page,'merges',1);
    const merged=await readMerge();
    assert.equal(merged.state.bodies.length,1);
    await page.goto(URL);
    await page.waitForURL(URL+'merge.html');
    await metric(page,'turns',1);
    assert.deepEqual(await readMerge(),merged);
    await activate(page.locator('#undo'));
    await metric(page,'turns',0);
    assert.deepEqual((await readMerge()).state,merged.past[0]);
    await activate(page.locator('#redo'));
    await metric(page,'turns',1);
    assert.deepEqual(await readMerge(),merged);
    await page.getByRole('link',{name:'MINES'}).click();
    await metric(page,'turns',0);
    console.log('Online input and single resume slot passed: '+engine.name()+' '+viewport.width+'px');
    await page.evaluate(async()=>{
      const {create,commit}=await import('./route.mjs');
      const state=create(42);
      commit(state,[0,1]);
      localStorage.setItem('saeru.session.v1',JSON.stringify({game:'route',state,past:[{...state,steps:[null]}],future:[]}));
    });
    await page.goto(URL+'route.html');
    await metric(page,'turns',1);
    assert.equal(await page.locator('#undo').isDisabled(),true);
    await page.getByRole('link',{name:'MINES'}).click();
    await metric(page,'turns',0);
    await stopServer();
    assert.equal(await fetch(URL).then(()=>true,()=>false),false,'Origin must be unreachable');
    await page.goto(URL);
    await page.waitForURL(URL+'mine.html');
    await metric(page,'turns',0);
    for(const [file,title] of [['index.html','CHAIN'],['route.html','ROUTE'],['mine.html','MINES'],['lines.html','LINES'],['merge.html','MERGE']]) {
      await page.goto(URL+file+'?offline=1');
      await page.locator('#undo').waitFor();
      await compactGame(page,title);
      await helpDialogs(page,viewport.width<600);
      if (viewport.width<600) {
        await fitsViewport(page);
      }
    }
    // Exercise new games with a controlled source of distinct seeds, also offline.
    await page.addInitScript(()=>{
      Object.defineProperty(Crypto.prototype,'getRandomValues',{configurable:true,value(array){
        const seed=Number(sessionStorage.getItem('test.seed')||1000)+1;
        sessionStorage.setItem('test.seed',String(seed));
        array[0]=seed;
        return array;
      }});
    });
    for(const [file,game] of [['index.html','chain'],['route.html','route'],['mine.html','mine'],['lines.html','lines'],['merge.html','merge']]) {
      await page.goto(URL+file+'?offline=1');
      await page.locator('#undo').waitFor();
      const seed=await page.evaluate(()=>JSON.parse(localStorage.getItem('saeru.session.v1')).state.seed);
      assert.equal(await page.locator('#seed').inputValue(),seed.toString(16).toUpperCase().padStart(8,'0'));
      assert.equal(seed,Number(await page.evaluate(()=>sessionStorage.getItem('test.seed'))));
      await page.reload();
      await page.locator('#undo').waitFor();
      assert.equal(await page.locator('#seed').inputValue(),seed.toString(16).toUpperCase().padStart(8,'0'));
      await page.locator('#seed').fill('3039');
      await page.locator('#reset').click();
      assert.equal(await page.locator('#seed').inputValue(),'00003039');
      assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('saeru.session.v1')).state.seed),12345);
      const validSession=await page.evaluate(()=>localStorage.getItem('saeru.session.v1'));
      await page.locator('#seed').fill('G123');
      await page.locator('#reset').click();
      assert.equal(await page.evaluate(()=>localStorage.getItem('saeru.session.v1')),validSession,'Invalid hex seed must not reset the game');
      await page.locator('#seed').fill('');
      await page.locator('#reset').click();
      const fresh=await page.evaluate(()=>JSON.parse(localStorage.getItem('saeru.session.v1')).state.seed);
      assert.notEqual(fresh,12345);
      assert.equal(fresh,Number(await page.evaluate(()=>sessionStorage.getItem('test.seed'))));
      assert.equal(await page.locator('#seed').inputValue(),fresh.toString(16).toUpperCase().padStart(8,'0'));
      assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('saeru.session.v1')).game),game);
    }
    assert.deepEqual(errors,[]);
    for (const file of ['chain.html','mine.html','merge.html','route.html','lines.html']) {
      await page.evaluate(()=>localStorage.setItem('saeru.session.v1','{broken'));
      await page.goto(URL+file);
      await page.waitForFunction(()=>document.querySelector('#storage')?.textContent.includes('開始'));
      assert.equal(await page.evaluate(()=>localStorage.getItem('saeru.session.v1')),'{broken');
      await page.locator('#reset').click();
      assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('saeru.session.v1')).state.turns),0);
    }
    await context.close();
    console.log('Browser smoke passed: '+engine.name()+' '+viewport.width+'px');
    }
    await browser.close();
    browser=undefined;
  }
} finally {
  await browser?.close();
  await stopServer();
}
