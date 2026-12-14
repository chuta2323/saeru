/** @file @brief Shared provisional grid input and committed turn history. */
import {restoreSession,saveSession,randomSeed,startSeed} from './session.mjs';
import {setupHelp,helpOpen,showGameNotice} from './help.mjs';
import {setupGameUI} from './game-ui.mjs';
const HISTORY_LIMIT=100;
/** @brief Bind a grid research engine. @param [in] engine Engine module */
export function setupGrid(engine) {
  setupGameUI();
  const game=document.body.dataset.game,byId=id=>document.getElementById(id),board=byId('research-board');
  let state=engine.create(randomSeed()),past=[],future=[],selection=[],cursor=0,candidate=null;
  /** @brief Restore committed state and history. */
  function restore() {
    try {
      const saved=restoreSession(game,engine.valid,HISTORY_LIMIT);
      if (!saved) return;
      ({state,past,future}=saved);
    } catch {
      byId('storage').textContent='保存データを読み込めませんでした。';
    }
  }
  /** @brief Save committed history. */
  function save() {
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
  const buttons=Array.from({length:engine.SIZE**2},(_,i)=>{
    const button=document.createElement('button');
    button.type='button';button.className='research-cell';
    button.addEventListener('click',()=>{
      if (helpOpen()) return;
      cursor=i;selection=engine.select(state,selection,i);render();
    });
    board.append(button);
    return button;
  });
  /** @brief Render without mutating committed state. */
  function render() {
    candidate=engine.commit(state,selection);
    const highlighted=engine.highlight(state,selection);
    if (game==='lines'&&selection.length&&!highlighted.length) {
      highlighted.push(selection[0]);
    }
    buttons.forEach((button,i)=>{
      const value=state.board[i];
      button.textContent=value?(game==='lines'?'●':String(value)):'';
      button.classList.toggle('occupied',!!value);
      button.classList.toggle('selected',highlighted.includes(i));
      button.classList.toggle('invalid',highlighted.includes(i)&&!candidate&&!(game==='merge'&&selection.length===1&&value));
      button.classList.toggle('destination',game==='merge'&&selection.length===2&&selection[1]===i);
      button.setAttribute('aria-label',(Math.floor(i/engine.SIZE)+1)+'行 '+(i%engine.SIZE+1)+'列 '+(value?(game==='lines'?'配置済み':value):'空き'));
      button.setAttribute('aria-pressed',String(highlighted.includes(i)));
      if (game==='merge'&&selection.length===2&&highlighted.includes(i)) {
        button.setAttribute('aria-label',button.getAttribute('aria-label')+(selection[1]===i?' 合成先':' 合成元'));
      }
      button.tabIndex=i===cursor?0:-1;
    });
    for (const key of ['score','turns','cleared','merges']) {
      if (byId(key)) {
        byId(key).textContent=state[key];
      }
    }
    byId('piece').textContent=engine.description(state);
    byId('confirm').disabled=!candidate;byId('cancel').disabled=!selection.length;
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
    selection=[];
    const source=backward?past:future,dest=backward?future:past;
    if (source.length) {
      dest.push(state);state=source.pop();save();
    }
    render();
  }
  byId('confirm').addEventListener('click',confirm);
  byId('cancel').addEventListener('click',cancel);
  byId('undo').addEventListener('click',()=>history(true));
  byId('redo').addEventListener('click',()=>history(false));
  byId('reset').addEventListener('click',()=>{
    const input=byId('seed');
    if (helpOpen()||!input.checkValidity()) {
      input.reportValidity();return;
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
  restore();byId('seed').value=state.seed;render();save();
  window.addEventListener('pageshow',event=>{
    if (event.persisted) {
      location.reload();
    }
  });
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(()=>{byId('storage').textContent='オフライン準備に失敗しました。';});
  }
}
