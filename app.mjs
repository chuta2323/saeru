/** @file @brief Browser interface and reversible session history. */
import {create,cells,move,rotate,place,validSnapshot,WIDTH,HEIGHT,HIDDEN} from './chain.mjs';
import {restoreSession,saveSession,randomSeed,startSeed} from './session.mjs';
import {setupHelp,helpOpen,showGameNotice} from './help.mjs';
import {setupGameUI,bindBoardGesture} from './game-ui.mjs';
setupGameUI();
const GAME='chain';
const HISTORY_LIMIT=300;
const SAVE_INTERVAL=250;
const CHAIN_FRAME_MS=320;
const CELL=40;
const PREVIEW_COUNT=2;
// Red, green, blue and yellow; keep the existing numeric color IDs.
const PALETTE=['','#f06b6b','#65c96b','#6ca9f2','#f5d65b'];
const SYMBOLS=['','●','▲','■','◆'];
const byId=(id)=>document.getElementById(id);
const canvas=byId('board');
const context=canvas.getContext('2d');
let state=create(randomSeed());
let turnStart=structuredClone(state);
let past=[];
let future=[];
let pendingSave=false;
let lastSave=0;
let previewKey=null;
let playingChain=false;

let blockedSave=false;

/** @brief Restore the most recent local session. */
function restore() {
  try {
    const saved=restoreSession(GAME,validSnapshot,HISTORY_LIMIT,true);
    if (!saved) return;
    ({state,past,future,turnStart}=saved);
  } catch {
    blockedSave=true;
    byId('storage').textContent='保存データを読み込めませんでした。開始ボタンで新規開始できます。';
  }
}

/** @brief Save current state and bounded history. */
function save() {
  if (blockedSave) return;
  pendingSave=false;
  lastSave=performance.now();
  try {
    saveSession(GAME,{state,past,future,turnStart});
    if (byId('storage').textContent==='端末内保存に失敗しました。') {
      byId('storage').textContent='';
    }
  } catch {
    byId('storage').textContent='端末内保存に失敗しました。';
  }
}

/**
 * @brief Refresh the board or display a transient chain frame.
 * @param [in] frame Optional board snapshot
 */
function render(frame=null) {
  context.fillStyle='#1b2033';
  context.fillRect(0,0,canvas.width,canvas.height);
  context.fillStyle='#15192a';
  context.fillRect(0,0,canvas.width,HIDDEN*CELL);
  context.strokeStyle='#303a53';
  context.beginPath();
  for(let x=0;x<=WIDTH;x++) {
    context.moveTo(x*CELL,0);
    context.lineTo(x*CELL,canvas.height);
  }
  for(let y=0;y<=HEIGHT+HIDDEN;y++) {
    context.moveTo(0,y*CELL);
    context.lineTo(canvas.width,y*CELL);
  }
  context.stroke();
  context.strokeStyle='#8291b4';
  context.beginPath();
  context.moveTo(0,HIDDEN*CELL);
  context.lineTo(canvas.width,HIDDEN*CELL);
  context.stroke();
  if (frame) {
    frame.board.forEach((row,y)=>row.forEach((color,x)=>{
      if (color) {
        token(x,y,color,false);
      }
    }));
    byId('preview').textContent=frame.chain+'連鎖'+(frame.allClear?' / 全消去':'');
    canvas.setAttribute('aria-label','CHAIN盤面、'+frame.label);
    return;
  }
  renderChain();
  renderCommon();
}

/** 
 * @brief Draw a distinct geometric token with a color-independent symbol.
 * @param [in] x Column
 * @param [in] y Row
 * @param [in] color Token ID
 * @param [in] active Whether the token is in the moving pair
 */
function token(x,y,color,active) {
  const left=x*CELL,top=y*CELL;
  context.fillStyle=PALETTE[color];
  context.beginPath();
  context.arc(left+CELL/2,top+CELL/2,CELL/2-3,0,Math.PI*2);
  context.fill();
  if(active) {
    context.strokeStyle='#fff';
    context.lineWidth=2;
    context.stroke();
    context.lineWidth=1;
  }
  context.fillStyle='#1b2033';
  context.font='bold 19px system-ui';
  context.textAlign='center';
  context.textBaseline='middle';
  context.fillText(SYMBOLS[color],left+CELL/2,top+CELL/2);
}

/** @brief Render the color chain board and previous chain breakdown. */
function renderChain() {
  state.board.forEach((row,y)=>row.forEach((color,x)=>{
    if(color) {
      token(x,y,color,false);
    }
  }));
  if(!state.over) {
    for(const [x,y,color] of cells(state.active)) {
      token(x,y,color,true);
    }
  }
  byId('score').textContent=state.score;
  byId('lines').textContent=state.lines;
  byId('turns').textContent=state.turns;
  byId('hold').textContent=state.maxChain;
  const queue=byId('queue');
  const visiblePairs=state.queue.slice(0,PREVIEW_COUNT);
  const key=visiblePairs.map(pair=>pair.join('')).join('/');
  if (key!==previewKey) {
    previewKey=key;
    queue.replaceChildren();
    for(const [index,pair] of visiblePairs.entries()) {
      const group=document.createElement('span');
      group.className='pair';
      group.setAttribute('role','group');
      group.setAttribute('aria-label',(index+1)+'手先');
      for(const color of [pair[1],pair[0]]) {
        const mark=document.createElement('span');
        mark.className='token';
        mark.style.backgroundColor=PALETTE[color];
        mark.textContent=SYMBOLS[color];
        mark.dataset.color=color;
        mark.setAttribute('aria-label',SYMBOLS[color]+' 種類 '+color);
        group.append(mark);
      }
      queue.append(group);
    }
  }
  byId('steps').textContent=state.steps.length?state.steps.map((step,i)=>(i+1)+'連鎖：'+step.count+'個 / +'+step.points+'点').join(' · '):'直前の連鎖なし';
}

/** @brief Refresh shared controls and accessibility status. */
function renderCommon() {
  if (!playingChain) {
    byId('preview').textContent='';
  }
  byId('undo').disabled=playingChain||!past.length;
  byId('redo').disabled=playingChain||!future.length;
  byId('reset').disabled=playingChain;
  document.querySelectorAll('[data-action]').forEach(button=>{
    button.disabled=playingChain||state.over;
  });
  canvas.setAttribute('aria-label','CHAIN盤面、得点 '+state.score+(state.over?'、ゲームオーバー':'、操作中 '+state.active.colors.join('/')));
}

/**
 * @brief Play the resolved chain without modifying the committed session.
 * @param [in] frames Board snapshots in chronological order
 */
function playChain(frames) {
  playingChain=true;
  renderCommon();
  let index=0;
  /** @brief Advance one visible stage, then restore normal controls. */
  function advance() {
    if (index===frames.length) {
      playingChain=false;
      render();
      if (state.over) {
        showGameNotice('ゲームオーバー');
      }
      return;
    }
    render(frames[index++]);
    setTimeout(advance,CHAIN_FRAME_MS);
  }
  advance();
}

/**
 * @brief Perform an action and record only completed placements.
 * @param [in] action Action name
 */
function execute(action) {
  if (playingChain||helpOpen()) return;
  const wasOver=state.over;
  const frames=[];
  const actions={left:()=>move(state,-1,0),right:()=>move(state,1,0),down:()=>move(state,0,1),ccw:()=>rotate(state,-1),cw:()=>rotate(state,1),drop:()=>place(state,frames)};
  if (!actions[action]?.()) return;
  if (action==='drop') {
    past.push(turnStart);
    if (past.length>HISTORY_LIMIT) {
      past.shift();
    }
    turnStart=structuredClone(state);
    future=[];
  }
  if (frames.length) {
    save();
    playChain(frames);
    return;
  }
  render();
  if (state.over&&!wasOver) {
    save();
    showGameNotice('ゲームオーバー');
    return;
  }
  if (repeating!==null && performance.now()-lastSave<SAVE_INTERVAL) {
    pendingSave=true;
  } else {
    save();
  }
}

/**
 * @brief Move backward or forward between committed placements.
 * @param [in] backward True for undo
 */
function history(backward) {
  if (playingChain) return;
  const source=backward?past:future;
  const destination=backward?future:past;
  if (!source.length) return;
  destination.push(turnStart);
  turnStart=source.pop();
  state=structuredClone(turnStart);
  render();
  save();
}

/** @brief Start a new session from the entered seed. */
function reset() {
  if (playingChain) return;
  const input=byId('seed');
  if (!input.checkValidity()) {
    input.reportValidity();
    return;
  }
  if (blockedSave) {
    blockedSave=false;
    byId('storage').textContent='';
  }
  state=create(startSeed(input));
  turnStart=structuredClone(state);
  past=[];
  future=[];
  render();
  save();
}
const KEYS={arrowleft:'left',arrowright:'right',arrowdown:'down',arrowup:'drop',a:'ccw',d:'cw'};
const REPEAT=new Set(['left','right','down']);
let repeating=null;
let timer=null;

/** @brief Cancel held input on release or loss of focus. */
function stop() {
  clearTimeout(timer);
  timer=null;
  repeating=null;
  if (pendingSave) {
    save();
  }
}

/**
 * @brief Begin controlled repeat, independent of operating-system key repeat.
 * @param [in] action Action name
 * @param [in] token Input identity
 */
function start(action,token) {
  if (playingChain||helpOpen()) return;
  stop();
  if (!REPEAT.has(action)) {
    execute(action);
    return;
  }
  repeating=token;
  execute(action);
  /** @brief Advance a held movement at a constant interval. */
  function tick() {
    if (repeating!==token) return;
    execute(action);
    timer=setTimeout(tick,65);
  }
  timer=setTimeout(tick,170);
}
restore();
byId('seed').value=state.seed;
byId('reset').addEventListener('click',()=>{stop();reset();});
byId('undo').addEventListener('click',()=>{stop();history(true);});
byId('redo').addEventListener('click',()=>{stop();history(false);});
document.addEventListener('keydown',event=>{
  if (helpOpen()) return;
  if (event.target instanceof HTMLInputElement) return;
  const key=event.key.toLowerCase();
  if ((event.ctrlKey||event.metaKey)&&['z','y'].includes(key)) {
    event.preventDefault();
    if (!event.repeat) {
      stop();
      history(key==='z'&&!event.shiftKey);
    }
    return;
  }
  if (event.ctrlKey||event.metaKey||event.altKey||!KEYS[key]) return;
  event.preventDefault();
  if (!event.repeat) {
    start(KEYS[key],key);
  }
});
document.addEventListener('keyup',event=>{
  if (repeating===event.key.toLowerCase()) {
    stop();
  }
});
document.querySelectorAll('[data-action]').forEach(button=>{
  const action=button.dataset.action;
  if (!REPEAT.has(action)) {
    // Native click covers mouse, touch and keyboard without a second execution on pointerdown.
    button.addEventListener('click',()=>start(action,null));
    return;
  }
  let pointerHandled=false;
  button.addEventListener('keydown',event=>{
    if (event.key==='Enter'||event.key===' ') {
      pointerHandled=false;
    }
  });
  button.addEventListener('pointerdown',event=>{
    if (event.button!==0) return;
    pointerHandled=true;
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    start(action,event.pointerId);
  });
  for (const type of ['pointerup','pointercancel','lostpointercapture']) {
    button.addEventListener(type,event=>{
      if (repeating===event.pointerId) {
        stop();
      }
    });
  }
  button.addEventListener('click',event=>{
    if (pointerHandled) {
      pointerHandled=false;
      return;
    }
    if (event.detail===0) {
      stop();
      execute(action);
    }
  });
});
bindBoardGesture(byId('board'),direction=>{
  if (helpOpen()) return;
  stop();
  execute(direction==='up'?'drop':direction==='tap'?'cw':direction);
});
window.addEventListener('blur',stop);
window.addEventListener('pagehide',stop);
document.addEventListener('visibilitychange',stop);
setupHelp(stop);
render();
save();
window.addEventListener('pageshow',event=>{
  if (event.persisted) {
    location.reload();
  }
});
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(()=> {
    byId('storage').textContent='オフライン準備に失敗しました。';
  });
}
