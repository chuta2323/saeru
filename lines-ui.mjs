/** @file @brief Falling-block interface and reversible local history. */
import * as engine from './lines.mjs';
import {loadSession,restoreSession,saveSession,randomSeed,startSeed} from './session.mjs';
import {setupHelp,helpOpen,showGameNotice} from './help.mjs';
import {setupGameUI,bindBoardGesture} from './game-ui.mjs';
setupGameUI();
const GAME='lines';
const HISTORY_LIMIT=100;
const LEGACY_KEY='saeru.lines.placement.archive.v1';
const CELL=24;
const NAMES=['I','O','T','S','Z','J','L'];
const PALETTE=['#53c9e4','#efd14e','#a975df','#62c879','#eb666e','#557de1','#ef9b52'];
const LEGACY_COLOR='#647990';
const byId=id=>document.getElementById(id);
const canvas=byId('board'),ctx=canvas.getContext('2d'),heldCanvas=byId('lines-held'),nextCanvas=byId('lines-next'),laterCanvas=byId('lines-later');
const holdButton=document.createElement('button');
holdButton.className='icon-button lines-hold';
holdButton.dataset.action='hold';
holdButton.textContent='HOLD';
holdButton.setAttribute('aria-label','HOLD (W)');
holdButton.title='HOLD (W)';
document.querySelector('.session-bar').append(holdButton);
let state=engine.create(randomSeed()),past=[],future=[],blockedSave=false,migrated=false;
let turnStart=structuredClone(state);
let repeating=null,timer=null;
/** @brief Restore saved state, archiving incompatible earlier rules. */
function restore() {
  try {
    const saved=loadSession(GAME);
    if (engine.legacy(saved?.state)) {
      state=engine.create(saved.state.seed);
      turnStart=structuredClone(state);
      if (!localStorage.getItem(LEGACY_KEY)) {
        localStorage.setItem(LEGACY_KEY,JSON.stringify(saved));
      }
      migrated=true;return;
    }
    const restored=restoreSession(GAME,engine.valid,HISTORY_LIMIT,true);
    if (restored) {
      ({state,turnStart,past,future}=restored);
      for (const snapshot of [state,turnStart,...past,...future]) {
        engine.extendPreview(snapshot);
      }
    }
  } catch {
    blockedSave=true;
    byId('storage').textContent='保存データを読み込めませんでした。開始ボタンで新規開始できます。';
  }
}
/** @brief Persist state and history. */
function save() {
  if (blockedSave) return;
  try {
    saveSession(GAME,{state,past,future,turnStart});
    if (byId('storage').textContent==='端末内保存に失敗しました。') {
      byId('storage').textContent='';
    }
  } catch {
    byId('storage').textContent='端末内保存に失敗しました。';
  }
}
/** @brief Draw independent cell styling.
 * @param [in] c Canvas context
 * @param [in] x Left
 * @param [in] y Top
 * @param [in] size Cell size
 * @param [in] mode Active, locked or ghost
 * @param [in] kind Shape ID or null for legacy cells
 */
function tile(c,x,y,size,mode,kind) {
  if (mode==='ghost') {
    c.strokeStyle='#a7a0ff';c.setLineDash([3,3]);
    c.strokeRect(x+4,y+4,size-8,size-8);c.setLineDash([]);return;
  }
  c.fillStyle=kind===null?LEGACY_COLOR:PALETTE[kind];
  c.fillRect(x+2,y+2,size-4,size-4);
  c.fillStyle='#1b2033';
  c.fillRect(x+size*.4,y+size*.4,size*.2,size*.2);
}
/** @brief Draw a preview. @param [in] context Canvas context @param [in] kind Shape ID or null @param [in] top Top coordinate */
function mini(context,kind,top) {
  if (kind===null) return;
  const points=engine.shape(kind),size=16,width=Math.max(...points.map(p=>p[0]))+1;
  for (const [x,y] of points) {
    tile(context,(context.canvas.width-width*size)/2+x*size,top+y*size,size,'active',kind);
  }
}
/** @brief Draw a separate preview frame. @param [in] canvas Preview canvas @param [in] label Heading @param [in] kinds Piece IDs */
function renderPreview(canvas,label,kinds) {
  const context=canvas.getContext('2d');
  context.fillStyle='#1b2033';context.fillRect(0,0,canvas.width,canvas.height);
  context.font='650 14px system-ui';context.textAlign='center';context.fillStyle='#b2bdd6';
  if (label) {
    context.fillText(label,canvas.width/2,17);
  }
  const top=label?22:0,slot=(canvas.height-top)/kinds.length;
  kinds.forEach((kind,i)=>{
    const height=kind===null?0:16*(Math.max(...engine.shape(kind).map(p=>p[1]))+1);
    mini(context,kind,top+i*slot+(slot-height)/2);
  });
  canvas.setAttribute('aria-label',(label||'以降のNEXT')+' '+kinds.map(kind=>kind===null?'なし':NAMES[kind]).join(' '));
}
/** @brief Update a noninteractive achievement lamp.
 * @param [in] id Element ID
 * @param [in] label Accessible label
 * @param [in] lit Whether the achievement is active
 */
function updateLamp(id,label,lit) {
  const lamp=byId(id);
  lamp.dataset.lit=String(lit);
  lamp.setAttribute('aria-label',label+(lit?' 成立':' 未成立'));
  lamp.title=label+(lit?' 成立':' 未成立');
}
/** @brief Draw the playfield, active piece and landing outline. */
function renderBoard() {
  ctx.fillStyle='#1b2033';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.strokeStyle='#303a53';ctx.beginPath();
  for (let x=0;x<=engine.WIDTH;x++) {
    ctx.moveTo(x*CELL,0);ctx.lineTo(x*CELL,canvas.height);
  }
  for (let y=0;y<=engine.HEIGHT;y++) {
    ctx.moveTo(0,y*CELL);ctx.lineTo(canvas.width,y*CELL);
  }
  ctx.stroke();
  for (let y=engine.HIDDEN;y<state.board.length;y++) {
    for (let x=0;x<engine.WIDTH;x++) {
      if (state.board[y][x]) {
        tile(ctx,x*CELL,(y-engine.HIDDEN)*CELL,CELL,'locked',state.board[y][x]===1?null:state.board[y][x]-2);
      }
    }
  }
  if (!state.over) {
    for (const [mode,piece] of [['ghost',engine.landing(state)],['active',state.active]]) {
      for (const [x,y] of engine.cells(piece)) {
        if (y>=engine.HIDDEN) {
          tile(ctx,x*CELL,(y-engine.HIDDEN)*CELL,CELL,mode,piece.kind);
        }
      }
    }
  }
}
/** @brief Refresh the field and the information changed by a placement, HOLD or history action. */
function render() {
  renderBoard();
  renderPreview(heldCanvas,'HOLD',[state.held]);
  renderPreview(nextCanvas,'NEXT',state.queue.slice(0,1));
  renderPreview(laterCanvas,'',state.queue.slice(1));
  canvas.setAttribute('aria-label','LINES盤面、得点 '+state.score+(state.over?'、ゲームオーバー':'、操作中 '+NAMES[state.active.kind]));
  for (const key of ['score','turns','cleared']) {
    byId(key).textContent=state[key];
  }
  const event=state.lastClear,ren=Math.max(0,(state.combo??0)-1);
  byId('ren').textContent=ren;
  updateLamp('tetris-lamp','TETRIS',event?.lines===4);
  updateLamp('spin-lamp','T-SPIN',event?.spin===2);
  updateLamp('ren-lamp','REN '+ren,ren>0);
  updateLamp('b2b-lamp','BACK-TO-BACK',(state.backToBack??0)>1);
  updateLamp('all-clear-lamp','ALL CLEAR',!!event?.allClear);
  byId('undo').disabled=!past.length;byId('redo').disabled=!future.length;
  document.querySelectorAll('[data-action]').forEach(button=>{
    button.disabled=state.over||(button===holdButton&&state.holdUsed);
  });
}
/** @brief Apply an action, recording only completed placements. @param [in] action Action name */
function execute(action) {
  if (helpOpen()) return;
  const actions={left:()=>engine.move(state,-1,0),right:()=>engine.move(state,1,0),down:()=>engine.move(state,0,1),ccw:()=>engine.rotate(state,-1),cw:()=>engine.rotate(state,1),drop:()=>engine.place(state),hold:()=>engine.hold(state)};
  if (!actions[action]?.()) return;
  if (action==='drop') {
    past.push(turnStart);
    if (past.length>HISTORY_LIMIT) {
      past.shift();
    }
    turnStart=structuredClone(state);
    future=[];
  }
  if (action==='drop'||action==='hold') {
    render();
  } else {
    renderBoard();
  }
  save();
  if (state.over) {
    stop();showGameNotice('ゲームオーバー');
  }
}
/** @brief Traverse history. @param [in] backward Undo direction */
function history(backward) {
  if (helpOpen()) return;
  stop();
  const source=backward?past:future,dest=backward?future:past;
  if (!source.length) return;
  dest.push(turnStart);
  turnStart=source.pop();
  state=structuredClone(turnStart);
  render();save();
}
/** @brief Start from the entered seed. */
function reset() {
  if (helpOpen()) return;
  stop();
  const input=byId('seed');
  if (!input.checkValidity()) {
    input.reportValidity();return;
  }
  if (blockedSave) {
    blockedSave=false;byId('storage').textContent='';
  }
  state=engine.create(startSeed(input));
  turnStart=structuredClone(state);past=[];future=[];render();save();
}
const KEYS={arrowleft:'left',arrowright:'right',arrowdown:'down',arrowup:'drop',a:'ccw',d:'cw',w:'hold'};
const REPEAT=new Set(['left','right','down']);
/** @brief Stop held input. */
function stop() {
  clearTimeout(timer);timer=null;repeating=null;
}
/** @brief Start an action, optionally repeating. @param [in] action Action @param [in] token Input identity */
function start(action,token) {
  if (helpOpen()) return;
  stop();execute(action);
  if (!REPEAT.has(action)||state.over) return;
  repeating=token;
  /** @brief Repeat while the same input remains held. */
  function tick() {
    if (repeating!==token) return;
    execute(action);
    if (repeating===token) {
      timer=setTimeout(tick,65);
    }
  }
  timer=setTimeout(tick,170);
}
byId('undo').addEventListener('click',()=>history(true));
byId('redo').addEventListener('click',()=>history(false));
byId('reset').addEventListener('click',reset);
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
    button.addEventListener('click',()=>start(action,null));return;
  }
  let pointerHandled=false;
  button.addEventListener('keydown',event=>{
    if (event.key==='Enter'||event.key===' ') {
      pointerHandled=false;
    }
  });
  button.addEventListener('pointerdown',event=>{
    if (event.button!==0) return;
    pointerHandled=true;event.preventDefault();button.setPointerCapture(event.pointerId);start(action,event.pointerId);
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
      pointerHandled=false;return;
    }
    if (event.detail===0) {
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
restore();byId('seed').value=state.seed;render();save();
if (migrated) {
  showGameNotice('LINESのルールが変わりました','旧盤面と履歴は端末内に退避し、同じシードで新しいゲームを開始しました。');
}
window.addEventListener('pageshow',event=>{
  if (event.persisted) {
    location.reload();
  }
});
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(()=>{
    byId('storage').textContent='オフライン準備に失敗しました。';
  });
}
