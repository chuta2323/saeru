/** @file @brief Physical merge aiming, animation and committed turn history. */
import * as engine from './merge.mjs';
import {loadSession,restoreSession,saveSession,randomSeed,startSeed,formatSeed} from './session.mjs';
import {setupHelp,helpOpen,showGameNotice} from './help.mjs';
import {setupGameUI,setupPageLifecycle} from './game-ui.mjs';
const HISTORY_LIMIT=100;
const ARCHIVE_KEY='saeru.merge.grid.archive.v1';
const COLORS=['#7389ca','#8d77ca','#5397b1','#65a99c','#b18cc8','#ba9564','#b97b92','#6c91c6','#97a76b','#bd8272','#8caac0','#c1b8e8'];
setupGameUI();
const GAME='merge',byId=id=>document.getElementById(id),board=byId('research-board'),ctx=board.getContext('2d');
let state=engine.create(randomSeed()),past=[],future=[],x=engine.WIDTH/2,press=null,frameRequest=0,blockedSave=false;

/** @brief Retain incompatible grid saves before starting a physical session. @param [in] saved Legacy session */
function archive(saved) {
  const serialized=JSON.stringify(saved);
  let key=ARCHIVE_KEY,index=1;
  while (localStorage.getItem(key)!==null&&localStorage.getItem(key)!==serialized) {
    key=ARCHIVE_KEY+'.'+index++;
  }
  localStorage.setItem(key,serialized);
}

/** @brief Restore the physical session or archive a recognized old grid. */
function restore() {
  try {
    const saved=loadSession(GAME);
    if (engine.legacy(saved?.state)) {
      archive(saved);
      state=engine.create(saved.state.seed);
      byId('storage').textContent='旧MERGEの盤面と履歴を端末内に退避しました。同じシードで新ルールを開始します。';
      return;
    }
    const restored=restoreSession(GAME,engine.valid,HISTORY_LIMIT);
    if (restored) {
      ({state,past,future}=restored);
    }
  } catch {
    blockedSave=true;
    byId('storage').textContent='保存データを読み込めませんでした。開始ボタンで新規開始できます。';
  }
}

/** @brief Save only committed turns. */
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

/** @brief Draw a numbered, ringed research token. @param [in] body Circle */
function token(body) {
  const r=engine.RADII[body.level];
  ctx.beginPath();ctx.arc(body.x,body.y,r-.6,0,Math.PI*2);
  ctx.fillStyle=COLORS[body.level-1];ctx.fill();
  ctx.strokeStyle='#dce5ff';ctx.lineWidth=1;ctx.stroke();
  ctx.beginPath();ctx.arc(body.x,body.y,r*.76,0,Math.PI*2);
  ctx.strokeStyle='#253044';ctx.stroke();
  ctx.fillStyle='#101827';ctx.font='bold '+Math.max(12,r*.72)+'px system-ui';
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(String(body.level),body.x,body.y);
}

/** @brief Draw current or sampled physics positions. @param [in] bodies Circles @param [in] preview Display launch token */
function paint(bodies=state.bodies,preview=true) {
  ctx.clearRect(0,0,board.width,board.height);
  ctx.save();ctx.scale(2,2);
  ctx.fillStyle='#161b2d';ctx.fillRect(0,0,engine.WIDTH,engine.HEIGHT);
  ctx.fillStyle='#20283e';ctx.fillRect(0,0,engine.WIDTH,engine.LIMIT_Y);
  ctx.setLineDash([5,5]);ctx.lineWidth=1;ctx.strokeStyle='#a1a9c1';
  ctx.beginPath();ctx.moveTo(0,engine.LIMIT_Y);ctx.lineTo(engine.WIDTH,engine.LIMIT_Y);ctx.stroke();
  if (preview&&!state.over) {
    const r=engine.RADII[state.piece];
    ctx.strokeStyle='#abb8ec';ctx.beginPath();ctx.moveTo(x,2*r+2);ctx.lineTo(x,engine.HEIGHT);ctx.stroke();
    ctx.setLineDash([]);token({level:state.piece,x,y:r+2});
  }
  ctx.setLineDash([]);
  for (const b of bodies) {
    token(b);
  }
  ctx.restore();
}

/** @brief Reflect committed state in the toolbar and accessibility label. */
function render() {
  x=engine.aim(state,x);
  for (const [id,value] of Object.entries({score:state.score,turns:state.turns,merges:state.merges,piece:'次の駒 '+state.piece})) {
    byId(id).textContent=String(value);
  }
  board.setAttribute('aria-label','MERGE盤面。投下位置 '+x+'、駒 '+state.piece+'、盤面の駒 '+state.bodies.length+'個');
  byId('undo').disabled=!past.length;byId('redo').disabled=!future.length;
  paint();
}

/** @brief Stop visual playback without altering the saved result. */
function stop() {
  cancelAnimationFrame(frameRequest);frameRequest=0;press=null;
}

/** @brief Finish presentation and report a terminal field. */
function finish() {
  stop();render();
  if (state.over) {
    showGameNotice('ゲームオーバー');
  }
}

/** @brief Commit a drop and play back its deterministic samples. */
function confirm() {
  if (helpOpen()||frameRequest||state.over) return;
  const animate=!matchMedia('(prefers-reduced-motion: reduce)').matches;
  const result=engine.drop(state,x,animate);
  if (!result) {
    showGameNotice('投下を確定できませんでした','物理状態が安定しませんでした。投下位置を変更してください。');
    return;
  }
  past.push(state);
  if (past.length>HISTORY_LIMIT) {
    past.shift();
  }
  state=result.state;future=[];save();render();
  if (!animate||!result.frames.length) {
    finish();return;
  }
  const started=performance.now();
  /** @brief Render a sampled frame without affecting simulation. @param [in] now Animation timestamp */
  function play(now) {
    const index=Math.floor((now-started)*30/1000);
    if (index>=result.frames.length) {
      finish();return;
    }
    paint(result.frames[Math.max(0,index)],false);
    frameRequest=requestAnimationFrame(play);
  }
  paint(result.frames[0],false);
  frameRequest=requestAnimationFrame(play);
}

/** @brief Navigate committed snapshots. @param [in] backward Undo direction */
function history(backward) {
  if (helpOpen()) return;
  const source=backward?past:future,dest=backward?future:past;
  if (!source.length) return;
  stop();dest.push(state);state=source.pop();render();save();
}

/** @brief Translate screen coordinates into quantized launch position. @param [in] event Pointer sample */
function position(event) {
  const rect=board.getBoundingClientRect();
  x=engine.aim(state,(event.clientX-rect.left)*engine.WIDTH/rect.width);
  paint();
}

board.addEventListener('pointerdown',event=>{
  if (helpOpen()||frameRequest||state.over||event.button!==0) return;
  if (!event.isPrimary||press) {
    press=null;return;
  }
  event.preventDefault();
  board.setPointerCapture(event.pointerId);
  press={id:event.pointerId,x:event.clientX,y:event.clientY,time:event.timeStamp,moved:false};
  position(event);
});
board.addEventListener('pointermove',event=>{
  if (press?.id!==event.pointerId) return;
  if (Math.hypot(event.clientX-press.x,event.clientY-press.y)>10) {
    press.moved=true;
  }
  position(event);
});
board.addEventListener('pointerup',event=>{
  if (press?.id!==event.pointerId) return;
  const start=press;press=null;
  position(event);
  const dx=event.clientX-start.x,dy=event.clientY-start.y;
  if ((dy>=28&&dy>Math.abs(dx)*1.5)||(!start.moved&&Math.hypot(dx,dy)<=10&&event.timeStamp-start.time>=450)) {
    confirm();
  } else {
    render();
  }
});
for (const type of ['pointercancel','lostpointercapture']) {
  board.addEventListener(type,()=>{press=null;});
}
window.addEventListener('blur',()=>{press=null;});
document.addEventListener('visibilitychange',()=>{press=null;});

byId('undo').addEventListener('click',()=>history(true));
byId('redo').addEventListener('click',()=>history(false));
byId('reset').addEventListener('click',()=>{
  const input=byId('seed');
  if (helpOpen()||!input.checkValidity()) {
    input.reportValidity();return;
  }
  stop();blockedSave=false;byId('storage').textContent='';
  state=engine.create(startSeed(input));past=[];future=[];x=engine.WIDTH/2;render();save();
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
  if (event.ctrlKey||event.metaKey||event.altKey||frameRequest||state.over) return;
  if (key==='arrowleft'||key==='arrowright') {
    event.preventDefault();
    x=engine.aim(state,x+(key==='arrowleft'?-4:4));render();
  } else if (['k','arrowup','escape'].includes(key)) {
    event.preventDefault();
    if (event.repeat) return;
    if (key==='escape') {
      x=engine.WIDTH/2;render();
    } else {
      confirm();
    }
  }
});
setupHelp(()=>{press=null;});
restore();byId('seed').value=formatSeed(state.seed);render();save();
setupPageLifecycle();
