/** @file @brief Shared number and pixel puzzle rendering, inputs and turn history. */
import * as number from './number.mjs';
import * as pixel from './pixel.mjs';
import {restoreSession,saveSession,randomSeed,startSeed,formatSeed} from './session.mjs';
import {setupHelp,helpOpen,showGameNotice} from './help.mjs';
import {setupGameUI,setupPageLifecycle} from './game-ui.mjs';
const HISTORY_LIMIT=100;
const game=document.body.dataset.game,isNumber=game==='number',engine=isNumber?number:pixel;
const byId=id=>document.getElementById(id);
setupGameUI();
const board=byId('research-board'),size=engine.SIZE;
let state=engine.create(randomSeed()),past=[],future=[],cursor=-1,blockedSave=false,press=null,lastPointerType=null;
board.style.setProperty('--size',size);
const rowClues=byId('row-clues'),colClues=byId('column-clues');
/** @brief Render clues only when the puzzle changes. */
function renderClues() {
  if (isNumber) return;
  for (const [element,values] of [[rowClues,state.rows],[colClues,state.cols]]) {
    element.replaceChildren(...values.map(run=>{
      const line=document.createElement('span');
      for (const value of run.length?run:[0]) {
        const digit=document.createElement('span');digit.textContent=value;line.append(digit);
      }
      return line;
    }));
  }
}
const buttons=Array.from({length:size**2},(_,i)=>{
  const button=document.createElement('button');
  button.type='button';
  button.addEventListener('click',event=>{
    if (event.detail!==0) return;
    select(i,1);
  });
  board.append(button);
  return button;
});
/** @brief Render current position and selected cell. */
function render() {
  buttons.forEach((button,i)=>{
    const value=state.board[i],given=isNumber&&state.givens[i];
    const className='research-cell'+(given?' given':'')+(i===cursor?' selected':'')+(!isNumber&&value===1?' filled':'')+(!isNumber&&value===2?' crossed':'');
    const content=isNumber?(value||''):(value===2?'×':'');
    const label=Math.floor(i/size)+1+'行 '+(i%size+1)+'列 '+(isNumber?(given?'初期数字 ':'')+(value||'空欄'):['未指定','塗り','空白'][value]);
    if (button.className!==className) {
      button.className=className;
    }
    if (button.textContent!==String(content)) {
      button.textContent=content;
    }
    if (button.getAttribute('aria-label')!==label) {
      button.setAttribute('aria-label',label);
    }
    const tabIndex=i===(cursor<0?0:cursor)?0:-1;
    if (button.tabIndex!==tabIndex) {
      button.tabIndex=tabIndex;
    }
  });
  byId('turns').textContent=state.turns;
  byId('filled').textContent=state.board.filter(v=>v===1||isNumber&&v>1).length;
  byId('remaining').textContent=isNumber?state.board.filter(v=>!v).length:state.board.filter(v=>v===2).length;
  byId('undo').disabled=!past.length;byId('redo').disabled=!future.length;
}
/** @brief Save state unless restoration failed. */
function save() {
  if (blockedSave) return;
  try {
    saveSession(game,{state,past,future});
    if (byId('storage').textContent==='端末内保存に失敗しました。') {
      byId('storage').textContent='';
    }
  } catch {
    byId('storage').textContent='端末内保存に失敗しました。';
  }
}
/** @brief Commit a single edit. @param [in] value Digit or marking */
function edit(value) {
  if (helpOpen()) return;
  const next=engine.commit(state,cursor,value);
  if (!next) return;
  const wasSolved=engine.ended(state);
  past.push(state);
  if (past.length>HISTORY_LIMIT) {
    past.shift();
  }
  state=next;future=[];render();save();
  if (!wasSolved&&engine.ended(state)) {
    showGameNotice('クリア');
  }
}
/** @brief Select or edit a cell. @param [in] i Index @param [in] value Pixel marking */
function select(i,value) {
  if (helpOpen()||i<0) return;
  cursor=i;
  if (isNumber) {
    render();
  } else {
    edit(value);
  }
}
board.addEventListener('pointerdown',event=>{
  press=null;lastPointerType=event.pointerType;
  const index=buttons.indexOf(event.target.closest('.research-cell'));
  if (!event.isPrimary||event.button!==0||index<0) return;
  press={id:event.pointerId,index,x:event.clientX,y:event.clientY,time:event.timeStamp};
  board.setPointerCapture(event.pointerId);
});
board.addEventListener('pointermove',event=>{
  if (press?.id===event.pointerId&&Math.hypot(event.clientX-press.x,event.clientY-press.y)>10) {
    press=null;
  }
});
board.addEventListener('pointerup',event=>{
  if (press?.id!==event.pointerId) return;
  const start=press;press=null;
  if (Math.hypot(event.clientX-start.x,event.clientY-start.y)>10||document.elementFromPoint(event.clientX,event.clientY)!==buttons[start.index]) return;
  select(start.index,event.pointerType!=='mouse'&&event.timeStamp-start.time>=450?2:1);
});
for (const type of ['pointercancel','lostpointercapture']) {
  board.addEventListener(type,()=>{press=null;});
}
for (const type of ['blur','pagehide']) {
  window.addEventListener(type,()=>{press=null;});
}
document.addEventListener('visibilitychange',()=>{press=null;});
board.addEventListener('contextmenu',event=>{
  event.preventDefault();
  if (!isNumber&&(event.pointerType==='mouse'||(!event.pointerType&&lastPointerType!=='touch'&&lastPointerType!=='pen'))) {
    select(buttons.indexOf(event.target.closest('.research-cell')),2);
  }
});
if (isNumber) {
  for (let digit=1;digit<=10;digit++) {
    const button=document.createElement('button');
    button.type='button';button.textContent=digit===10?'×':digit;
    button.setAttribute('aria-label',digit===10?'消去':String(digit));
    button.addEventListener('click',()=>edit(digit%10));
    byId('number-pad').append(button);
  }
}
/** @brief Apply undo or redo. @param [in] backward History direction */
function history(backward) {
  if (helpOpen()) return;
  const source=backward?past:future,dest=backward?future:past;
  if (!source.length) return;
  dest.push(state);state=source.pop();render();save();
}
byId('undo').addEventListener('click',()=>history(true));
byId('redo').addEventListener('click',()=>history(false));
byId('reset').addEventListener('click',()=>{
  const input=byId('seed');
  if (helpOpen()||!input.checkValidity()) {
    input.reportValidity();return;
  }
  blockedSave=false;byId('storage').textContent='';
  state=engine.create(startSeed(input));past=[];future=[];cursor=-1;renderClues();render();save();
});
document.addEventListener('keydown',event=>{
  if (helpOpen()||event.target instanceof HTMLInputElement) return;
  const key=event.key.toLowerCase();
  if ((event.ctrlKey||event.metaKey)&&['z','y'].includes(key)) {
    event.preventDefault();
    if (!event.repeat) {
      history(key==='z'&&!event.shiftKey);
    }
    return;
  }
  if (event.ctrlKey||event.metaKey||event.altKey) return;
  const dirs={arrowup:[0,-1],arrowdown:[0,1],arrowleft:[-1,0],arrowright:[1,0]};
  if (dirs[key]) {
    event.preventDefault();
    const [dx,dy]=dirs[key],i=Math.max(0,cursor),x=i%size+dx,y=Math.floor(i/size)+dy;
    if (cursor<0) {
      cursor=0;
    } else if (x>=0&&x<size&&y>=0&&y<size) {
      cursor=y*size+x;
    }
    render();buttons[cursor].focus({preventScroll:true});
  } else if (isNumber&&/^[0-9]$|^backspace$|^delete$/.test(key)) {
    event.preventDefault();edit(Number(key)||0);
  } else if (!isNumber&&['j','k',' '].includes(key)&&!event.repeat) {
    event.preventDefault();select(Math.max(0,cursor),key==='k'?2:1);
  }
});
setupHelp();
try {
  const saved=restoreSession(game,engine.valid,HISTORY_LIMIT);
  if (saved) {
    ({state,past,future}=saved);
  }
} catch {
  blockedSave=true;byId('storage').textContent='保存データを読み込めませんでした。開始ボタンで新規開始できます。';
}
byId('seed').value=formatSeed(state.seed);renderClues();render();save();
setupPageLifecycle();
