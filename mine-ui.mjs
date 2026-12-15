/** @file @brief Keyboard, touch and reversible mine deduction interface. */
import {create,reveal,flag,number,validSnapshot} from './mine.mjs';
import {restoreSession,saveSession,randomSeed,startSeed,formatSeed} from './session.mjs';
import {setupHelp,helpOpen,showGameNotice} from './help.mjs';
import {setupGameUI} from './game-ui.mjs';
setupGameUI();
const GAME='mine';
const HISTORY_LIMIT=100;
const LONG_PRESS_MS=500;
const TOUCH_SLOP=10;
const FLAG_ICON='<svg class="mine-symbol" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 3v18M6 4h12l-4 5 4 5H6M3 21h7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const MINE_ICON='<svg class="mine-symbol" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 2l3 4 5 1-1 5 2 4-5 2-4 4-4-4-5-2 2-4-1-5 5-1z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><circle cx="12" cy="12" r="3" fill="currentColor"/></svg>';
const byId=id=>document.getElementById(id);
const grid=byId('mine-board');
const scroll=grid.closest('.mine-scroll');
/** @brief Preserve native board scrolling only when the grid does not fit. */
function updateBoardOverflow() {
  scroll.toggleAttribute('data-overflow',scroll.scrollWidth>scroll.clientWidth+1||scroll.scrollHeight>scroll.clientHeight+1);
}
const boardObserver=new ResizeObserver(updateBoardOverflow);
boardObserver.observe(scroll);
boardObserver.observe(grid);
let state=create(randomSeed()),past=[],future=[],cursor=0,buttons=[];
let press=null;

let blockedSave=false;

/** @brief Restore a saved session. */
function restore() {
  try {
    const saved=restoreSession(GAME,validSnapshot,HISTORY_LIMIT);
    if (!saved) return;
    ({state,past,future}=saved);
  } catch {
    blockedSave=true;
    byId('storage').textContent='保存データを読み込めませんでした。開始ボタンで新規開始できます。';
  }
}

/** @brief Persist the current session and bounded history. */
function save() {
  if (blockedSave) return;
  try {
    saveSession(GAME,{state,past,future});
    if (byId('storage').textContent==='端末内保存に失敗しました。') {
      byId('storage').textContent='';
    }
  } catch {
    byId('storage').textContent='端末内保存に失敗しました。';
  }
}

/** @brief Cancel an unfinished touch gesture without performing an action. */
function cancelPress() {
  if (!press) return;
  clearTimeout(press.timer);
  press=null;
}

/**
 * @brief Bind touch gestures and native mouse/keyboard input to a cell.
 * @param [in] button Cell button
 * @param [in] index Cell index
 */
function bindCell(button,index) {
  let touchInput=false;
  button.addEventListener('pointerdown',event=>{
    const touch=event.pointerType==='touch'||event.pointerType==='pen';
    if (!event.isPrimary) {
      cancelPress();
      return;
    }
    touchInput=touch;
    cancelPress();
    if (!touch||event.button!==0||helpOpen()) return;
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    const gesture={id:event.pointerId,x:event.clientX,y:event.clientY,timer:null,fired:false,moved:false};
    press=gesture;
    gesture.timer=setTimeout(()=>{
      if (press!==gesture||gesture.moved||!button.isConnected||helpOpen()) return;
      gesture.fired=true;
      act(index,true);
    },LONG_PRESS_MS);
  });
  button.addEventListener('pointermove',event=>{
    if (press?.id===event.pointerId&&Math.hypot(event.clientX-press.x,event.clientY-press.y)>TOUCH_SLOP) {
      press.moved=true;
      clearTimeout(press.timer);
    }
  });
  button.addEventListener('pointerup',event=>{
    if (press?.id!==event.pointerId) return;
    const gesture=press;
    cancelPress();
    if (gesture.fired||helpOpen()) return;
    if (!gesture.moved&&Math.hypot(event.clientX-gesture.x,event.clientY-gesture.y)<=TOUCH_SLOP) {
      act(index,false);
      return;
    }
    if (scroll.hasAttribute('data-overflow')) return;
    const target=buttons.indexOf(document.elementFromPoint(event.clientX,event.clientY)?.closest('.mine-cell'));
    if (target<0) return;
    setCursor(target);
    grid.setAttribute('data-swipe-cursor','');
    buttons[target].focus({preventScroll:true});
  });
  for (const type of ['pointercancel','lostpointercapture']) {
    button.addEventListener(type,event=>{
      if (press?.id===event.pointerId) {
        cancelPress();
      }
    });
  }
  button.addEventListener('click',event=>{
    // Touch actions are already handled by pointer events. Keep keyboard clicks.
    if (event.pointerType==='touch'||event.pointerType==='pen'||(touchInput&&event.detail!==0)) return;
    act(index,false);
  });
  button.addEventListener('contextmenu',event=>{
    event.preventDefault();
    // Mobile browsers may dispatch a context menu during a long press.
    if (touchInput||event.pointerType==='touch'||event.pointerType==='pen') return;
    act(index,true);
  });
}

/** @brief Refresh the board without recreating existing focus targets. */
function render() {
  if(buttons.length!==state.opened.length) {
    cancelPress();
    grid.removeAttribute('data-swipe-cursor');
    grid.replaceChildren();
    buttons=[];
    grid.style.setProperty('--columns',state.width);
    grid.style.setProperty('--rows',state.height);
    for(let i=0;i<state.opened.length;i++) {
      const button=document.createElement('button');
      button.type='button';button.className='mine-cell';
      bindCell(button,i);
      buttons.push(button);grid.append(button);
    }
  }
  cursor=Math.min(cursor,buttons.length-1);
  buttons.forEach((button,i)=>{
    const open=state.opened[i],mine=state.mines?.[i],showMine=state.status==='lost'&&mine;
    const count=open&&!mine?number(state,i):0;
    const symbol=showMine?'mine':state.flags[i]?'flag':'';
    const content=open&&count?String(count):'';
    const previous=button.dataset.symbol??'';
    if (symbol) {
      if (previous!==symbol) {
        button.innerHTML=symbol==='mine'?MINE_ICON:FLAG_ICON;
      }
    } else if (previous||button.textContent!==content) {
      button.textContent=content;
    }
    if (previous!==symbol) {
      button.dataset.symbol=symbol;
    }
    const className='mine-cell'+(open?' open':'')+(showMine?' mine':'')+(i===state.exploded?' exploded':'')+(state.flags[i]?' flagged':'');
    if (button.className!==className) {
      button.className=className;
    }
    if (button.dataset.count!==String(count)) {
      button.dataset.count=count;
    }
    const tabIndex=i===cursor?0:-1;
    if (button.tabIndex!==tabIndex) {
      button.tabIndex=tabIndex;
    }
    const label=showMine?'地雷':state.flags[i]?'旗':open?String(count):'未開放';
    const accessibleName=(Math.floor(i/state.width)+1)+'行 '+(i%state.width+1)+'列 '+label;
    if (button.getAttribute('aria-label')!==accessibleName) {
      button.setAttribute('aria-label',accessibleName);
    }
  });
  byId('remaining').textContent=state.total-state.flags.filter(Boolean).length;
  byId('opened').textContent=state.opened.filter((v,i)=>v&&!state.mines?.[i]).length;
  byId('turns').textContent=state.turns;
  grid.setAttribute('aria-label','MINES盤面'+(state.status==='won'?'、クリア':state.status==='lost'?'、ゲームオーバー':''));
  byId('undo').disabled=!past.length;
  byId('redo').disabled=!future.length;
}

/**
 * @brief Update only the old and new keyboard focus targets.
 * @param [in] index New cursor cell
 */
function setCursor(index) {
  grid.removeAttribute('data-swipe-cursor');
  buttons[cursor].tabIndex=-1;
  cursor=index;
  buttons[cursor].tabIndex=0;
}

/**
 * @brief Record a legal reveal or flag action.
 * @param [in] index Target cell
 * @param [in] marking True to toggle a flag
 */
function act(index,marking) {
  if (helpOpen()) return;
  setCursor(index);
  const before=structuredClone(state);
  if(!(marking?flag(state,index):reveal(state,index))) return;
  past.push(before);
  if(past.length>HISTORY_LIMIT) {
    past.shift();
  }
  future=[];render();save();
  if (state.status!==before.status&&(state.status==='won'||state.status==='lost')) {
    showGameNotice(state.status==='won'?'クリア！':'ゲームオーバー');
  }
}

/**
 * @brief Navigate action history.
 * @param [in] backward True for undo
 */
function history(backward) {
  cancelPress();
  grid.removeAttribute('data-swipe-cursor');
  const source=backward?past:future,dest=backward?future:past;
  if(!source.length) return;
  dest.push(state);state=source.pop();render();save();
}
byId('undo').addEventListener('click',()=>history(true));
byId('redo').addEventListener('click',()=>history(false));
byId('reset').addEventListener('click',()=>{
  cancelPress();
  grid.removeAttribute('data-swipe-cursor');
  const input=byId('seed');
  if(!input.checkValidity()) {
    input.reportValidity();return;
  }
  if (blockedSave) {
    blockedSave=false;
    byId('storage').textContent='';
  }
  state=create(startSeed(input),byId('level').value);past=[];future=[];cursor=0;render();save();
});
document.addEventListener('keydown',event=>{
  if (helpOpen()) return;
  if(event.target instanceof HTMLInputElement||event.target instanceof HTMLSelectElement) return;
  const key=event.key.toLowerCase();
  if((event.ctrlKey||event.metaKey)&&['z','y'].includes(key)) {
    event.preventDefault();
    if(!event.repeat) {
      history(key==='z'&&!event.shiftKey);
    }
    return;
  }
  if(event.ctrlKey||event.metaKey||event.altKey) return;
  const dirs={arrowup:[0,-1],arrowleft:[-1,0],arrowdown:[0,1],arrowright:[1,0]};
  if(dirs[key]) {
    event.preventDefault();
    const [dx,dy]=dirs[key],x=cursor%state.width+dx,y=Math.floor(cursor/state.width)+dy;
    if(x<0||x>=state.width||y<0||y>=state.height) return;
    setCursor(y*state.width+x);
    buttons[cursor].focus({preventScroll:true});
    buttons[cursor].scrollIntoView({block:'nearest',inline:'nearest'});
  } else if(key==='j'||key==='k') {
    event.preventDefault();
    if(!event.repeat) {
      act(cursor,key==='k');
    }
  }
});
window.addEventListener('blur',cancelPress);
window.addEventListener('pagehide',cancelPress);
document.addEventListener('visibilitychange',cancelPress);
setupHelp(cancelPress);
restore();
byId('seed').value=formatSeed(state.seed);
byId('level').value=state.level;
render();
save();
window.addEventListener('pageshow',event=>{
  if (event.persisted) {
    location.reload();
  }
});
if('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(()=>{byId('storage').textContent='オフライン準備に失敗しました。';});
}
