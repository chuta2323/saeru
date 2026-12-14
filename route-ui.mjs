/** @file @brief Accessible pointer and keyboard path planning interface. */
import {create,validSnapshot,valid,adjacent,swap,matches,commit,WIDTH,HEIGHT} from './route.mjs';
import {restoreSession,saveSession,randomSeed,startSeed} from './session.mjs';
import {setupHelp,helpOpen,showGameNotice} from './help.mjs';
import {setupGameUI} from './game-ui.mjs';
setupGameUI();
const GAME='route';
const HISTORY_LIMIT=100;
const PATH_LIMIT=2048;
const COLORS=['','#e7aa65','#72c4b1','#a9a2eb','#e7a3c2','#8bb8e8','#d7da8a'];
const byId=id=>document.getElementById(id);
const grid=byId('route-board');
let state=create(randomSeed()),past=[],future=[];
let draft=null,path=[],cursor=0,pointer=null;
const buttons=[];

let blockedSave=false;

/** @brief Restore the last committed session. */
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

/** @brief Save only committed states. */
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

/** @brief Refresh cells, provisional matches and history controls. */
function render() {
  const board=draft??state.board;
  const groups=matches(board);
  for(let i=0;i<buttons.length;i++) {
    const button=buttons[i],token=board[i];
    button.textContent=token;
    button.style.setProperty('--token-color',COLORS[token]);
    button.classList.toggle('cursor',i===cursor);
    button.classList.toggle('carried',draft!==null&&i===path[path.length-1]);
    button.tabIndex=i===cursor?0:-1;
    button.setAttribute('aria-label', (Math.floor(i/WIDTH)+1)+'行 '+(i%WIDTH+1)+'列、種類 '+token);
  }
  byId('score').textContent=state.score;
  byId('turns').textContent=state.turns;
  byId('best').textContent=state.maxCombos;
  byId('preview').textContent=draft?groups.length+'コンボ候補 / '+(path.length-1)+'移動':'';
  byId('steps').textContent=state.steps.length?state.steps.map((s,i)=>(i+1)+'段目：'+s.combos+'コンボ / '+s.count+'個 / +'+s.points+'点').join(' · '):'直前のコンボなし';
  byId('confirm').disabled=!draft||path.length<2;
  byId('cancel').disabled=!draft;
  byId('undo').disabled=!past.length;
  byId('redo').disabled=!future.length;
}

/**
 * @brief Start a draft or extend it by one legal cell.
 * @param [in] index Destination cell
 * @param [in] redraw Refresh immediately if true
 */
function select(index,redraw=true) {
  if (!valid(index)) return;
  if (!draft) {
    draft=[...state.board];
    path=[index];
  } else {
    if(path.length>=PATH_LIMIT||!swap(draft,path[path.length-1],index)) return;
    path.push(index);
  }
  cursor=index;
  if (redraw) {
    render();
  }
}

/** @brief Discard the draft without changing the committed board. */
function cancel() {
  draft=null;
  path=[];
  pointer=null;
  render();
}

/** @brief Commit a path as one reversible turn. */
function confirm() {
  if (!draft||path.length<2) return;
  const previous=structuredClone(state);
  if (!commit(state,path)) {
    showGameNotice('確定できません','経路を取り消して再試行してください。');
    return;
  }
  past.push(previous);
  if(past.length>HISTORY_LIMIT) {
    past.shift();
  }
  future=[];
  cancel();
  save();
}

/**
 * @brief Navigate committed turns, discarding an unconfirmed path.
 * @param [in] backward Direction of history navigation
 */
function history(backward) {
  if (helpOpen()) return;
  const from=backward?past:future,to=backward?future:past;
  if (!from.length) return;
  const captured=pointer;
  draft=null;path=[];pointer=null;
  if (captured!==null&&grid.hasPointerCapture(captured)) {
    grid.releasePointerCapture(captured);
  }
  to.push(state);
  state=from.pop();
  render();
  save();
}

/**
 * @brief Compute a cell under a pointer using the board bounds.
 * @param [in] event Pointer event
 * @return Cell index or -1 outside the grid
 */
function hit(event) {
  const rect=grid.getBoundingClientRect();
  const x=Math.floor((event.clientX-rect.left)/rect.width*WIDTH);
  const y=Math.floor((event.clientY-rect.top)/rect.height*HEIGHT);
  return x>=0&&x<WIDTH&&y>=0&&y<HEIGHT?y*WIDTH+x:-1;
}

/**
 * @brief Extend a drag over intervening cells when pointer samples skip them.
 * @param [in] target Destination index
 */
function drag(target) {
  if(!draft||!valid(target)) return;
  const length=path.length;
  while(path[path.length-1]!==target&&path.length<PATH_LIMIT) {
    const from=path[path.length-1];
    const x=from%WIDTH+Math.sign(target%WIDTH-from%WIDTH);
    const y=Math.floor(from/WIDTH)+Math.sign(Math.floor(target/WIDTH)-Math.floor(from/WIDTH));
    const next=y*WIDTH+x;
    if(!adjacent(from,next)) break;
    select(next,false);
  }
  if (path.length!==length) {
    render();
  }
}
for(let i=0;i<WIDTH*HEIGHT;i++) {
  const button=document.createElement('button');
  button.type='button';
  button.className='route-cell';
  button.addEventListener('click',event=>{
    if(event.detail===0) select(i);
  });
  buttons.push(button);
  grid.append(button);
}
grid.addEventListener('pointerdown',event=>{
  if(event.button!==0||pointer!==null||helpOpen()) return;
  const index=hit(event);
  if(!valid(index)) return;
  if(draft&&index!==path[path.length-1]&&!adjacent(index,path[path.length-1])) return;
  event.preventDefault();
  if(!draft||index!==path[path.length-1]) select(index);
  pointer=event.pointerId;
  grid.setPointerCapture(pointer);
});
grid.addEventListener('pointermove',event=>{
  if(event.pointerId===pointer) drag(hit(event));
});
for(const type of ['pointerup','pointercancel','lostpointercapture']) {
  grid.addEventListener(type,event=>{
    if(event.pointerId===pointer) {
      if(type==='pointerup') drag(hit(event));
      pointer=null;
    }
  });
}
document.addEventListener('keydown',event=>{
  if (helpOpen()) return;
  if(event.target instanceof HTMLInputElement||event.target instanceof HTMLSelectElement||event.target instanceof HTMLTextAreaElement||event.target.isContentEditable) return;
  const key=event.key.toLowerCase();
  if((event.ctrlKey||event.metaKey)&&['z','y'].includes(key)) {
    event.preventDefault();
    if(!event.repeat) history(key==='z'&&!event.shiftKey);
    return;
  }
  if(event.ctrlKey||event.metaKey||event.altKey) return;
  const dirs={arrowup:[0,-1],arrowleft:[-1,0],arrowdown:[0,1],arrowright:[1,0],q:[-1,-1],e:[1,-1],z:[-1,1],c:[1,1]};
  if(dirs[key]) {
    event.preventDefault();
    const [dx,dy]=dirs[key],x=cursor%WIDTH+dx,y=Math.floor(cursor/WIDTH)+dy;
    if(x<0||x>=WIDTH||y<0||y>=HEIGHT) return;
    const index=y*WIDTH+x;
    if(draft) {
      select(index);
    } else {
      cursor=index;
      render();
    }
    buttons[cursor].focus({preventScroll:true});
  } else if(['j','k','escape'].includes(key)) {
    event.preventDefault();
    if(event.repeat) return;
    if(key==='j'&&!draft) {
      select(cursor);
    } else if(key==='k') {
      confirm();
    } else if(key==='escape') {
      cancel();
    }
  }
});
const confirmButton=byId('confirm');
let confirmTouch=null;
confirmButton.addEventListener('pointerdown',event=>{
  if(event.pointerType==='touch'&&event.isPrimary){
    confirmTouch={id:event.pointerId,x:event.clientX,y:event.clientY};
  }
});
confirmButton.addEventListener('pointercancel',()=>{confirmTouch=null;});
confirmButton.addEventListener('pointerup',event=>{
  if(confirmTouch?.id!==event.pointerId)return;
  const start=confirmTouch;
  confirmTouch=null;
  // Some touch browsers omit the compatibility click following a captured board drag.
  if(Math.hypot(event.clientX-start.x,event.clientY-start.y)<=8&&document.elementFromPoint(event.clientX,event.clientY)===confirmButton){
    confirm();
  }
});
// Keyboard, assistive technology and mouse activation. A committed draft cannot run twice.
confirmButton.addEventListener('click',confirm);
byId('cancel').addEventListener('click',cancel);
byId('undo').addEventListener('click',()=>history(true));
byId('redo').addEventListener('click',()=>history(false));
byId('reset').addEventListener('click',()=>{
  const input=byId('seed');
  if(!input.checkValidity()) {
    input.reportValidity();
    return;
  }
  if (blockedSave) {
    blockedSave=false;
    byId('storage').textContent='';
  }
  state=create(startSeed(input));
  past=[];
  future=[];
  cursor=0;
  cancel();
  save();
});
setupHelp(()=>{
  const captured=pointer;
  pointer=null;
  if (captured!==null&&grid.hasPointerCapture(captured)) {
    grid.releasePointerCapture(captured);
  }
});
restore();
byId('seed').value=state.seed;
render();
save();
window.addEventListener('pageshow',event=>{
  if (event.persisted) {
    location.reload();
  }
});
if('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(()=>{
    byId('storage').textContent='オフライン準備に失敗しました。';
  });
}
