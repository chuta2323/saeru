/** @file @brief Shared game chrome, two-row information area and history controls. */
const HEADER="<a href=\"./\" class=\"brand\" aria-label=\"saeru\"><span class=\"prompt\" aria-hidden=\"true\">&gt;</span> saeru<span class=\"period\">.</span></a><span>頭が、冴える。</span><nav class=\"game-tabs\" aria-label=\"ゲーム切り替え\"><a href=\"./mine.html\" aria-label=\"MINES\" title=\"MINES\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\" fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"12\" cy=\"12\" r=\"5.5\" fill=\"currentColor\" stroke=\"none\"/><path d=\"M12 2v4M12 18v4M2 12h4M18 12h4M4.9 4.9l2.8 2.8m8.6 8.6 2.8 2.8M4.9 19.1l2.8-2.8m8.6-8.6 2.8-2.8\" stroke-width=\"2\"/><circle cx=\"10\" cy=\"10\" r=\"1.2\" fill=\"#141827\" stroke=\"none\"/></svg></a><a href=\"./number.html\" aria-label=\"NUMBER\" title=\"NUMBER\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\"><rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"2\"/><path d=\"M9 3v18M15 3v18M3 9h18M3 15h18\"/><path d=\"M11 11l1-1v4\" stroke-width=\"1.2\"/></svg></a><a href=\"./lines.html\" aria-label=\"LINES\" title=\"LINES\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\"><rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"2\"/><path d=\"M3 12h18M12 3v18\"/><circle cx=\"7.5\" cy=\"7.5\" r=\"2\" fill=\"currentColor\" stroke=\"none\"/></svg></a><a href=\"./pixel.html\" aria-label=\"PIXEL\" title=\"PIXEL\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\"><rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"2\"/><path d=\"M9 3v18M15 3v18M3 9h18M3 15h18\"/><path d=\"M3 3h6v6H3zM9 9h6v6H9zM15 15h6v6h-6z\" fill=\"currentColor\"/></svg></a><a href=\"./index.html\" aria-label=\"CHAIN\" title=\"CHAIN\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\" fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M8 2.5 13 7.5 8 12.5 3 7.5Z M16 8.5 21 13.5 16 18.5 11 13.5Z M8 14.5 13 19.5 8 24.5 3 19.5Z\" transform=\"translate(0 -1)\" fill=\"currentColor\" stroke=\"none\"/><path d=\"M18 1v5M15.5 3.5h5\" stroke-width=\"1.7\"/></svg></a><a href=\"./route.html\" aria-label=\"ROUTE\" title=\"ROUTE\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\" fill=\"none\" stroke=\"currentColor\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M4 18 10 12 10 4 20 4 20 14\" stroke-width=\"2.3\"/><circle cx=\"4\" cy=\"18\" r=\"2.3\" fill=\"currentColor\" stroke=\"none\"/><circle cx=\"10\" cy=\"12\" r=\"2.3\" fill=\"currentColor\" stroke=\"none\"/><circle cx=\"10\" cy=\"4\" r=\"2.3\" fill=\"currentColor\" stroke=\"none\"/><circle cx=\"20\" cy=\"4\" r=\"2.3\" fill=\"currentColor\" stroke=\"none\"/><circle cx=\"20\" cy=\"14\" r=\"2.5\" fill=\"currentColor\" stroke=\"none\"/><path d=\"M17 17v4M15 19h4\" opacity=\".5\" stroke-width=\"1.5\"/></svg></a></nav>";
const TOOLBAR="\n<div class=\"help-bar\" role=\"group\" aria-label=\"ゲーム情報\">\n<button type=\"button\" class=\"icon-button\" data-help=\"rules\" aria-label=\"遊び方\" title=\"遊び方\" aria-haspopup=\"dialog\" aria-controls=\"help-rules\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 5c-3-2-6-2-9-1v15c3-1 6-1 9 1 3-2 6-2 9-1V4c-3-1-6-1-9 1v15\"/></svg></button>\n<button type=\"button\" class=\"icon-button\" data-help=\"controls\" aria-label=\"操作方法\" title=\"操作方法\" aria-haspopup=\"dialog\" aria-controls=\"help-controls\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.7\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M7 7h10a4 4 0 0 1 4 3l1 5a3 3 0 0 1-5 3l-3-3h-4l-3 3a3 3 0 0 1-5-3l1-5a4 4 0 0 1 4-3Z M6 12h4m-2-2v4\"/><circle cx=\"16\" cy=\"11\" r=\".8\" fill=\"currentColor\"/><circle cx=\"19\" cy=\"14\" r=\".8\" fill=\"currentColor\"/></svg></button>\n</div>\n<div class=\"seed-bar\" role=\"group\" aria-label=\"ゲーム開始・履歴\"><label for=\"seed\">シード</label><input id=\"seed\" type=\"text\" pattern=\"[0-9A-Fa-f]{1,8}\" maxlength=\"8\" autocomplete=\"off\" autocapitalize=\"characters\" spellcheck=\"false\" placeholder=\"ランダム\" title=\"16進数8桁まで（0–9、A–F）。空欄ならランダムに開始\"><button id=\"reset\" class=\"icon-button\" aria-label=\"シードから開始\" title=\"指定シードで開始（空欄ならランダム）\"><svg viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\" fill=\"currentColor\"><path d=\"M7 4.5 20 12 7 19.5Z\"/></svg></button><div class=\"session-bar\" role=\"group\" aria-label=\"履歴\"><button id=\"undo\" class=\"icon-button\" aria-label=\"元に戻す (Ctrl+Z)\" title=\"元に戻す (Ctrl+Z)\" disabled>↶</button><button id=\"redo\" class=\"icon-button\" aria-label=\"やり直す (Ctrl+Y)\" title=\"やり直す (Ctrl+Y)\" disabled>↷</button></div></div>";
export const VERSION="4.0.0";
const FOOTER="v"+VERSION+" · 独立した研究用パズル・公式作品との互換性なし";
const METRICS={
  number:[["filled","入力済み","Cells",0],["remaining","空欄","Blank",0],["turns","操作数","Turn",0]],
  pixel:[["filled","塗り","Cells",0],["remaining","空白指定","Cross",0],["turns","操作数","Turn",0]],
  lines:[["score","得点","Pt.",0],["turns","配置数","Turn",0],["cleared","消去行数","Lines",0]],
  "chain": [
    [
      "score",
      "得点",
      "Pt.",
      0
    ],
    [
      "lines",
      "消去数",
      "Pcs.",
      0
    ],
    [
      "turns",
      "配置数",
      "Turn",
      0
    ],
    [
      "hold",
      "最大連鎖",
      "Chain",
      0
    ]
  ],
  "mine": [
    [
      "remaining",
      "残り地雷（旗との差）",
      "Mines",
      10
    ],
    [
      "opened",
      "安全マス開放",
      "Cells",
      0
    ],
    [
      "turns",
      "操作数",
      "Turn",
      0
    ]
  ],
  "route": [
    [
      "score",
      "得点",
      "Pt.",
      0
    ],
    [
      "turns",
      "手数",
      "Turn",
      0
    ],
    [
      "best",
      "最大コンボ",
      "Combo",
      0
    ]
  ]
};
const HELP_LABELS={rules:'遊び方',controls:'操作方法'};

/**
 * @brief Produce the common markup for one game, keeping engine-facing IDs stable.
 * @param [in] game Game identifier
 * @return Shared fragments for the game page
 */
export function gameMarkup(game) {
  const definitions=METRICS[game];
  if (!definitions) throw new Error('Unknown game: '+game);
  const name=game==='mine'?'MINES':game.toUpperCase();
  const header=HEADER.replace('title="'+name+'"','title="'+name+'" aria-current="page"');
  const metricClass=definitions.length===4?'metrics metrics-four':'metrics';
  const metrics='<div class="'+metricClass+'">'+definitions.map(([id,label,unit,value])=>'<div role="group" aria-label="'+label+'" title="'+label+'"><strong id="'+id+'">'+value+'</strong><span class="metric-unit">'+unit+'</span></div>').join('')+'</div>';
  const preview=game==='chain'||game==='route'?'<span class="game-progress" id="preview" aria-live="polite"></span>':'';
  const info=metrics+preview+'<p id="storage" class="muted" role="status"></p>';
  const helpHeaders=Object.fromEntries(Object.entries(HELP_LABELS).map(([id,label])=>[id,'<h2 id="help-'+id+'-title">'+label+'</h2><button type="button" class="icon-button" data-help-close aria-label="閉じる" title="閉じる" autofocus>×</button>']));
  const notice='<dialog class="help-dialog game-notice" id="game-notice" aria-labelledby="notice-title"><div class="help-dialog-header"><h2 id="notice-title"></h2><button type="button" class="icon-button" data-help-close aria-label="閉じる" title="閉じる" autofocus>×</button></div><p id="notice-message" class="help-dialog-body"></p></dialog>';
  return {header,toolbar:TOOLBAR,info,footer:FOOTER,helpHeaders,notice};
}

/** @brief Mount shared controls synchronously before a game binds its events. */
export function setupGameUI() {
  const markup=gameMarkup(document.body.dataset.game);
  for (const [selector,content] of [['header',markup.header],['.top-bar',markup.toolbar],['.game-info',markup.info],['footer',markup.footer]]) {
    document.querySelector(selector).innerHTML=content;
  }
  document.querySelector('main').insertAdjacentHTML('beforeend',markup.notice);
  for (const [id,content] of Object.entries(markup.helpHeaders)) {
    document.querySelector('#help-'+id+' .help-dialog-header').innerHTML=content;
  }
  setupDoubleTapGuard();
}


/** @brief Refresh restored pages and register the shared offline shell after game initialization. */
export function setupPageLifecycle() {
  window.addEventListener('pageshow',event=>{
    if (event.persisted) {
      location.reload();
    }
  });
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(()=>{
      document.getElementById('storage').textContent='オフライン準備に失敗しました。';
    });
  }
}

const DOUBLE_TAP_MS=350;
const DOUBLE_TAP_DISTANCE=32;
const TAP_SLOP=10;
const GAME_BOARDS='#board,#mine-board,#route-board,#research-board';
const INTERACTIVE='button,a,input,select,textarea,label,[contenteditable]';

/**
 * @brief Identify direct game input surfaces in every game.
 * @param [in] target Original touch target
 * @retval true Native touch behavior must be cancelled from first contact
 * @retval false Preserve native controls or a required scroll surface
 */
function managedPlayTarget(target) {
  if (!(target instanceof Element)||!target.closest('.workspace,.mine-workspace')||target.closest('.mine-scroll[data-overflow]')) return false;
  return !!target.closest(GAME_BOARDS)||!target.closest(INTERACTIVE);
}

/**
 * @brief Suppress native zoom uniformly across game surfaces and shared controls.
 * @note Direct play surfaces cancel native gestures from first contact. Elsewhere
 * preserve native editing and necessary scrolling, with a double-tap fallback.
 * Game actions already handled by touch or pointer events must not be dispatched twice.
 */
function setupDoubleTapGuard() {
  let start=null,previous=null;
  document.addEventListener('touchstart',event=>{
    const target=event.target;
    if (managedPlayTarget(target)) {
      start=null;previous=null;
      if (event.cancelable) {
        event.preventDefault();
      }
      return;
    }
    if (event.touches.length!==1||!(target instanceof Element)||target.closest('input,select,textarea,label,[contenteditable]')) {
      start=null;previous=null;
      return;
    }
    const point=event.changedTouches[0];
    start={id:point.identifier,x:point.clientX,y:point.clientY,time:performance.now(),target};
  },{passive:false,capture:true});
  document.addEventListener('touchmove',event=>{
    if (managedPlayTarget(event.target)) {
      if (event.cancelable) {
        event.preventDefault();
      }
      return;
    }
    if (!start) return;
    const point=event.touches[0];
    if (event.touches.length!==1||point.identifier!==start.id||Math.hypot(point.clientX-start.x,point.clientY-start.y)>TAP_SLOP) {
      start=null;previous=null;
    }
  },{passive:false,capture:true});
  document.addEventListener('touchcancel',()=>{
    start=null;previous=null;
  },{passive:true,capture:true});
  document.addEventListener('touchend',event=>{
    if (managedPlayTarget(event.target)) {
      start=null;previous=null;
      if (event.cancelable) {
        event.preventDefault();
      }
      return;
    }
    const tap=start;
    start=null;
    const point=event.changedTouches[0],now=performance.now();
    if (!tap||event.touches.length||event.changedTouches.length!==1||point.identifier!==tap.id||now-tap.time>DOUBLE_TAP_MS||Math.hypot(point.clientX-tap.x,point.clientY-tap.y)>TAP_SLOP) {
      previous=null;
      return;
    }
    // A large MINES board must remain scrollable, so cancel only completed
    // short taps here (the cell's pointer handler owns activation).
    if (tap.target.closest('.mine-scroll[data-overflow] #mine-board')) {
      previous=null;
      if (event.cancelable) {
        event.preventDefault();
      }
      return;
    }
    const doubleTap=previous&&now-previous.time<=DOUBLE_TAP_MS&&Math.hypot(point.clientX-previous.x,point.clientY-previous.y)<=DOUBLE_TAP_DISTANCE;
    previous={time:now,x:point.clientX,y:point.clientY};
    if (!doubleTap||!event.cancelable||event.defaultPrevented) return;
    event.preventDefault();
    // Cancelling touchend can suppress the browser-generated click. Restore only
    // native click controls, not actions already handled by pointer events.
    const control=tap.target.closest('button,a[href]');
    if (control?.isConnected&&!control.closest(GAME_BOARDS)&&!control.matches(':disabled')&&document.elementFromPoint(point.clientX,point.clientY)?.closest('button,a[href]')===control) {
      control.click();
    }
  },{passive:false,capture:true});
  window.addEventListener('pagehide',()=>{start=null;previous=null;});
  document.addEventListener('visibilitychange',()=>{start=null;previous=null;});
}

const DRAFT_HOLD_MS=450;
const DRAFT_TAP_SLOP=10;

/**
 * @brief Confirm an existing selection by holding its destination, or cancel by tapping outside.
 * @param [in] board Game board
 * @param [in] canConfirmAt Test whether a target is the current valid destination
 * @param [in] confirm Commit callback
 * @param [in] cancel Discard callback
 * @param [in] canAct Whether input is currently permitted
 * @note A hold must start on an already-selected destination and finish without
 * moving. Normal selection and drag events are left to the game.
 */
export function bindDraftCommands(board,canConfirmAt,confirm,cancel,canAct) {
  const surface=board.closest('.workspace');
  let press=null,suppressClick=false;

  /** @brief Forget a pending command. */
  function clear() {
    press=null;
  }

  surface.addEventListener('pointerdown',event=>{
    clear();
    suppressClick=false;
    if (!event.isPrimary||event.button!==0||!canAct()) return;
    const target=event.target;
    const onBoard=board.contains(target);
    if (onBoard?!canConfirmAt(target):target.closest(INTERACTIVE)) return;
    press={id:event.pointerId,x:event.clientX,y:event.clientY,time:event.timeStamp,onBoard};
  },true);
  surface.addEventListener('pointermove',event=>{
    if (press?.id===event.pointerId&&Math.hypot(event.clientX-press.x,event.clientY-press.y)>DRAFT_TAP_SLOP) {
      clear();
    }
  },true);
  surface.addEventListener('pointerup',event=>{
    if (press?.id!==event.pointerId) return;
    const start=press;
    clear();
    if (!canAct()||Math.hypot(event.clientX-start.x,event.clientY-start.y)>DRAFT_TAP_SLOP) return;
    const target=document.elementFromPoint(event.clientX,event.clientY);
    if (!target) return;
    if (start.onBoard) {
      if (event.timeStamp-start.time<DRAFT_HOLD_MS||!canConfirmAt(target)) return;
      // Prevent the ordinary release and compatibility click from selecting
      // another cell after the confirmed turn.
      event.preventDefault();
      event.stopPropagation();
      suppressClick=true;
      confirm();
    } else if (event.timeStamp-start.time<DRAFT_HOLD_MS&&surface.contains(target)&&!board.contains(target)&&!target.closest(INTERACTIVE)) {
      cancel();
    }
  },true);
  surface.addEventListener('click',event=>{
    if (suppressClick&&board.contains(event.target)) {
      suppressClick=false;
      event.preventDefault();
      event.stopPropagation();
    }
  },true);
  surface.addEventListener('contextmenu',event=>{
    if (board.contains(event.target)&&event.pointerType!=='mouse') {
      event.preventDefault();
    }
  });
  for (const type of ['pointercancel','lostpointercapture']) {
    surface.addEventListener(type,event=>{
      if (press?.id===event.pointerId) {
        clear();
      }
    },true);
  }
  document.addEventListener('pointerdown',clear,true);
  document.addEventListener('keydown',clear,true);
  window.addEventListener('blur',clear);
  window.addEventListener('pagehide',clear);
  document.addEventListener('visibilitychange',clear);
}

const SWIPE_THRESHOLD=18;

/**
 * @brief Handle a single touch/pen gesture without native board panning.
 * @param [in] board Gesture surface
 * @param [in] onGesture Callback receiving the dominant direction (or tap), start and end elements
 * @note Only completed primary gestures invoke the callback. Mouse and keyboard input remain native.
 */
export function bindBoardGesture(board,onGesture) {
  let gesture=null;
  board.addEventListener('pointerdown',event=>{
    if (!['touch','pen'].includes(event.pointerType)||event.button!==0) return;
    if (!event.isPrimary||gesture) {
      gesture=null;
      return;
    }
    event.preventDefault();
    gesture={id:event.pointerId,x:event.clientX,y:event.clientY,target:event.target,moved:false};
    board.setPointerCapture(event.pointerId);
  });
  board.addEventListener('pointermove',event=>{
    if (gesture?.id!==event.pointerId) return;
    if (Math.hypot(event.clientX-gesture.x,event.clientY-gesture.y)>=SWIPE_THRESHOLD) {
      gesture.moved=true;
    }
  });
  board.addEventListener('pointerup',event=>{
    if (gesture?.id!==event.pointerId) return;
    const start=gesture;
    gesture=null;
    const dx=event.clientX-start.x,dy=event.clientY-start.y;
    const distance=Math.max(Math.abs(dx),Math.abs(dy));
    if (distance<SWIPE_THRESHOLD&&start.moved) return;
    const direction=distance<SWIPE_THRESHOLD?'tap':Math.abs(dx)>=Math.abs(dy)?(dx<0?'left':'right'):(dy<0?'up':'down');
    onGesture(direction,start.target,document.elementFromPoint(event.clientX,event.clientY));
  });
  for (const type of ['pointercancel','lostpointercapture']) {
    board.addEventListener(type,event=>{
      if (gesture?.id===event.pointerId) {
        gesture=null;
      }
    });
  }
  window.addEventListener('blur',()=>{gesture=null;});
  window.addEventListener('pagehide',()=>{gesture=null;});
  document.addEventListener('visibilitychange',()=>{gesture=null;});
}


const FLICK_MS=200;
const FLICK_MIN_PX=28;
const FLICK_CELLS=1.25;
const HOLD_DELAY_MS=250;
const HOLD_REPEAT_MS=100;

/**
 * @brief Bind falling-piece touch controls across the non-interactive workspace.
 * @param [in] board Canvas defining the movement scale
 * @param [in] columns Number of field columns
 * @param [in] onAction Existing single-action handler
 * @param [in] canAct Whether the current piece accepts input
 * @param [in] upAction Action for an upward flick, or null if unsupported
 * @note A stationary hold repeats soft descent, never commits. A gesture locks
 * its mode once movement or hold begins. Native controls are excluded.
 */
export function bindFallingGesture(board,columns,onAction,canAct,upAction=null) {
  const surface=board.closest('.workspace');
  let gesture=null,timer=null;

  /** @brief Forget unfinished input and stop any pending descent. */
  function cancel() {
    clearTimeout(timer);
    timer=null;
    gesture=null;
  }

  /** @brief Descend once and schedule the next step while the finger remains held. */
  function descend() {
    if (!gesture||!canAct()||(gesture.axis&&gesture.axis!=='hold')) {
      cancel();
      return;
    }
    gesture.axis='hold';
    onAction('down');
    timer=setTimeout(descend,HOLD_REPEAT_MS);
  }

  /**
   * @brief Classify motion and apply discrete actions.
   * @param [in] event Current pointer sample
   * @param [in] ending Whether this is the last sample
   */
  function advance(event,ending) {
    const g=gesture;
    if (!g||g.id!==event.pointerId) return;
    if (!canAct()) {
      cancel();
      return;
    }
    const dx=event.clientX-g.x,dy=event.clientY-g.y;
    const elapsed=event.timeStamp-g.time;
    const distance=Math.max(Math.abs(dx),Math.abs(dy));
    if (g.axis==='hold') {
      if (ending||distance>=g.slop) {
        cancel();
      }
      return;
    }
    if (!g.axis&&distance>=g.slop) {
      clearTimeout(timer);
      timer=null;
      g.axis=Math.abs(dx)>=Math.abs(dy)?'horizontal':dy>0?'down':'up';
    }
    if (g.axis==='horizontal') {
      const steps=Math.trunc((event.clientX-g.anchor)/g.cell);
      if (steps) {
        g.anchor+=steps*g.cell;
        for (let i=0;i<Math.min(Math.abs(steps),columns)&&canAct();i++) {
          onAction(steps<0?'left':'right');
        }
      }
    } else if (ending&&elapsed<=FLICK_MS&&g.axis==='down'&&dy>=g.flick) {
      cancel();
      onAction('drop');
      return;
    } else if (ending&&elapsed<=FLICK_MS&&g.axis==='up'&&-dy>=g.flick&&upAction) {
      cancel();
      onAction(upAction);
      return;
    } else if (ending&&!g.axis&&elapsed<HOLD_DELAY_MS) {
      cancel();
      onAction(g.x<g.middle?'ccw':'cw');
      return;
    }
    if (ending) {
      cancel();
    }
  }

  /**
   * @brief Begin a gesture at the workspace midpoint and board cell scale.
   * @param [in] event Normalized input sample
   */
  function begin(event) {
    if (!canAct()) return;
    const rect=surface.getBoundingClientRect(),cell=board.clientWidth/columns;
    if (cell<=0) return;
    gesture={id:event.pointerId,x:event.clientX,y:event.clientY,time:event.timeStamp,axis:null,cell,
      slop:Math.min(12,Math.max(5,cell*.35)),flick:Math.max(FLICK_MIN_PX,cell*FLICK_CELLS),
      anchor:event.clientX,middle:rect.left+rect.width/2};
    timer=setTimeout(descend,HOLD_DELAY_MS);
  }

  /**
   * @brief Normalize a touch contact for the shared gesture state machine.
   * @param [in] touch Touch contact
   * @param [in] event Original touch event
   * @return Contact identity, position and timestamp
   */
  function sample(touch,event) {
    return {pointerId:touch.identifier,clientX:touch.clientX,clientY:touch.clientY,timeStamp:event.timeStamp};
  }

  // The common guard cancels native behavior at the first contact. Handle
  // fingers directly rather than relying on compatibility events on iOS.
  const touchOptions={passive:true};
  surface.addEventListener('touchstart',event=>{
    if (event.target.closest(INTERACTIVE)) return;
    if (event.touches.length!==1) return;
    begin(sample(event.changedTouches[0],event));
  },touchOptions);
  surface.addEventListener('touchmove',event=>{
    if (event.target.closest(INTERACTIVE)) return;
    if (!gesture||event.touches.length!==1) {
      cancel();
      return;
    }
    const touch=Array.from(event.changedTouches).find(point=>point.identifier===gesture.id);
    if (touch) {
      advance(sample(touch,event),false);
    }
  },touchOptions);
  surface.addEventListener('touchend',event=>{
    if (event.target.closest(INTERACTIVE)) return;
    if (!gesture) return;
    const touch=Array.from(event.changedTouches).find(point=>point.identifier===gesture.id);
    if (touch) {
      advance(sample(touch,event),true);
    }
  },touchOptions);
  surface.addEventListener('touchcancel',cancel);
  // Pens use pointer events; fingers are handled only by touch events.
  surface.addEventListener('pointerdown',event=>{
    if (event.pointerType!=='pen'||event.button!==0||!event.isPrimary||event.target.closest(INTERACTIVE)) return;
    event.preventDefault();
    begin(event);
    if (gesture) {
      surface.setPointerCapture(event.pointerId);
    }
  });
  surface.addEventListener('pointermove',event=>{
    if (event.pointerType==='pen') {
      advance(event,false);
    }
  });
  surface.addEventListener('pointerup',event=>{
    if (event.pointerType==='pen') {
      advance(event,true);
    }
  });
  surface.addEventListener('contextmenu',event=>{
    if (event.pointerType!=='mouse'&&!event.target.closest(INTERACTIVE)) {
      event.preventDefault();
    }
  });
  for (const type of ['pointercancel','lostpointercapture']) {
    surface.addEventListener(type,event=>{
      if (event.pointerType==='pen'&&gesture?.id===event.pointerId) {
        cancel();
      }
    });
  }
  document.addEventListener('touchstart',cancel,{capture:true,passive:true});
  document.addEventListener('pointerdown',event=>{
    if (event.pointerType!=='touch') {
      cancel();
    }
  },true);
  document.addEventListener('keydown',cancel,true);
  window.addEventListener('blur',cancel);
  window.addEventListener('pagehide',cancel);
  document.addEventListener('visibilitychange',cancel);
}
