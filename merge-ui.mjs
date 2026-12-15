/** @file @brief Manual merge selection, board rendering and committed turn history. */
import * as engine from './merge.mjs';
import {restoreSession,saveSession,randomSeed,startSeed,formatSeed} from './session.mjs';
import {setupHelp,helpOpen,showGameNotice} from './help.mjs';
import {setupGameUI,bindBoardGesture,bindDraftCommands} from './game-ui.mjs';
const HISTORY_LIMIT=100;
setupGameUI();
const game='merge',byId=id=>document.getElementById(id),board=byId('research-board');
let state=engine.create(randomSeed()),past=[],future=[],selection=[],cursor=0,candidate=null;
let blockedSave=false;

/** @brief Restore committed state and history. */
function restore() {
  try {
    const saved=restoreSession(game,engine.valid,HISTORY_LIMIT);
    if (!saved) return;
    ({state,past,future}=saved);
  } catch {
    blockedSave=true;
    byId('storage').textContent='保存データを読み込めませんでした。開始ボタンで新規開始できます。';
  }
}
/** @brief Save committed history. */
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
board.style.setProperty('--size',engine.SIZE);
let touchInput=false;
board.addEventListener('pointerdown',event=>{
  touchInput=['touch','pen'].includes(event.pointerType);
},true);
const buttons=Array.from({length:engine.SIZE**2},(_,i)=>{
  const button=document.createElement('button');
  button.type='button';button.className='research-cell';
  button.addEventListener('click',event=>{
    if (helpOpen()||['touch','pen'].includes(event.pointerType)||(touchInput&&event.detail!==0)) return;
    cursor=i;selection=engine.select(state,selection,i);render();
  });
  board.append(button);
  return button;
});
bindBoardGesture(board,(direction,start,end)=>{
  if (helpOpen()) return;
  const source=buttons.indexOf(start?.closest('.research-cell'));
  const destination=buttons.indexOf(end?.closest('.research-cell'));
  if (source<0||destination<0) return;
  if (direction==='tap'&&source===destination) {
    cursor=source;
    selection=engine.select(state,selection,source);
  } else if (engine.canMerge(state,source,destination)) {
    cursor=destination;
    selection=[source,destination];
  } else {
    return;
  }
  render();
});
/** @brief Render without mutating committed state. */
function render() {
  candidate=engine.commit(state,selection);
  buttons.forEach((button,i)=>{
    const value=state.board[i];
    button.textContent=value?String(value):'';
    button.classList.toggle('occupied',!!value);
    button.classList.toggle('selected',selection.includes(i));
    button.classList.toggle('invalid',selection.includes(i)&&!candidate&&!(selection.length===1&&value));
    button.classList.toggle('destination',selection.length===2&&selection[1]===i);
    button.setAttribute('aria-label',(Math.floor(i/engine.SIZE)+1)+'行 '+(i%engine.SIZE+1)+'列 '+(value||'空き'));
    button.setAttribute('aria-pressed',String(selection.includes(i)));
    if (selection.length===2&&selection.includes(i)) {
      button.setAttribute('aria-label',button.getAttribute('aria-label')+(selection[1]===i?' 合成先':' 合成元'));
    }
    button.tabIndex=i===cursor?0:-1;
  });
  for (const key of ['score','turns','merges']) {
    byId(key).textContent=state[key];
  }
  byId('piece').textContent=engine.description(state);
  board.toggleAttribute('data-draft',selection.length>0);
  board.toggleAttribute('data-confirmable',!!candidate);
  byId('undo').disabled=!past.length;byId('redo').disabled=!future.length;
}
/** @brief Discard the provisional selection. */
function cancel() {
  selection=[];render();
}
/** @brief Confirm exactly one action. */
function confirm() {
  if (helpOpen()||!candidate) return;
  past.push(state);
  if (past.length>HISTORY_LIMIT) {
    past.shift();
  }
  state=candidate;future=[];selection=[];render();save();
  if (engine.ended(state)) {
    showGameNotice('ゲームオーバー');
  }
}
/** @brief Restore a previous or next committed turn. @param [in] backward Undo direction */
function history(backward) {
  if (helpOpen()) return;
  const source=backward?past:future,dest=backward?future:past;
  if (!source.length) return;
  selection=[];
  dest.push(state);state=source.pop();save();
  render();
}
bindDraftCommands(board,target=>!!candidate&&buttons.indexOf(target.closest('.research-cell'))===selection[selection.length-1],confirm,cancel,()=>!helpOpen());
byId('undo').addEventListener('click',()=>history(true));
byId('redo').addEventListener('click',()=>history(false));
byId('reset').addEventListener('click',()=>{
  const input=byId('seed');
  if (helpOpen()||!input.checkValidity()) {
    input.reportValidity();return;
  }
  if (blockedSave) {
    blockedSave=false;
    byId('storage').textContent='';
  }
  state=engine.create(startSeed(input));past=[];future=[];selection=[];cursor=0;render();save();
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
    const [dx,dy]=dirs[key],x=cursor%engine.SIZE+dx,y=Math.floor(cursor/engine.SIZE)+dy;
    if (x<0||x>=engine.SIZE||y<0||y>=engine.SIZE) return;
    buttons[cursor].tabIndex=-1;
    cursor=y*engine.SIZE+x;
    buttons[cursor].tabIndex=0;
    buttons[cursor].focus({preventScroll:true});
  } else if (['j','k','escape'].includes(key)) {
    event.preventDefault();
    if (event.repeat) return;
    if (key==='j') {
      buttons[cursor].click();
    } else if (key==='k') {
      confirm();
    } else {
      cancel();
    }
  }
});
setupHelp();
restore();byId('seed').value=formatSeed(state.seed);render();save();
window.addEventListener('pageshow',event=>{
  if (event.persisted) {
    location.reload();
  }
});
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(()=>{byId('storage').textContent='オフライン準備に失敗しました。';});
}
