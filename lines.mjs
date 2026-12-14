/** @file @brief Deterministic turn-based falling-block puzzle. */
export const WIDTH=10;
export const HEIGHT=20;
export const HIDDEN=2;
export const PREVIEW_COUNT=5;
const ROWS=HEIGHT+HIDDEN;
const SHAPES=[[[0,0],[1,0],[2,0],[3,0]],[[0,0],[1,0],[0,1],[1,1]],[[1,0],[0,1],[1,1],[2,1]],[[1,0],[2,0],[0,1],[1,1]],[[0,0],[1,0],[1,1],[2,1]],[[0,0],[0,1],[1,1],[2,1]],[[2,0],[0,1],[1,1],[2,1]]];
// I-specific rotation transitions, using board coordinates (positive y down).
// Reference: https://tetris.wiki/SRS — I tetromino wall kick data.
const I_KICKS={
  '0:1':[[0,0],[-2,0],[1,0],[-2,1],[1,-2]],
  '1:0':[[0,0],[2,0],[-1,0],[2,-1],[-1,2]],
  '1:2':[[0,0],[-1,0],[2,0],[-1,-2],[2,1]],
  '2:1':[[0,0],[1,0],[-2,0],[1,2],[-2,-1]],
  '2:3':[[0,0],[2,0],[-1,0],[2,-1],[-1,2]],
  '3:2':[[0,0],[-2,0],[1,0],[-2,1],[1,-2]],
  '3:0':[[0,0],[1,0],[-2,0],[1,2],[-2,-1]],
  '0:3':[[0,0],[-1,0],[2,0],[-1,-2],[2,1]]
};
/** @brief Rotate around a fixed center, returning normalized coordinates and their offset.
 * @param [in] kind Shape ID
 * @param [in] r Clockwise quarter turns
 * @return Shape geometry and offset from the fixed rotation box
 */
function geometry(kind,r) {
  const pivot=kind===0?1.5:kind===1?0.5:1;
  let points=SHAPES[kind].map(([x,y])=>[x,y+(kind===0?1:0)]);
  for (let i=0;i<r;i++) {
    points=points.map(([x,y])=>[2*pivot-y,x]);
  }
  const x=Math.min(...points.map(p=>p[0])),y=Math.min(...points.map(p=>p[1]));
  return {x,y,points:points.map(([px,py])=>[px-x,py-y])};
}
/** @brief Return normalized shape coordinates.
 * @param [in] kind Shape ID
 * @param [in] r Clockwise quarter turns
 * @return Relative coordinates
 */
export function shape(kind,r=0) {
  return geometry(kind,r).points;
}
/** @brief Draw the next shape from a seeded shuffled bag.
 * @param [in,out] state Session
 * @return Shape ID
 */
function draw(state) {
  if (!state.bag.length) {
    state.bag=SHAPES.map((_,i)=>i);
    for (let i=6;i>0;i--) {
      let n=state.rng>>>0;
      n^=n<<13;n^=n>>>17;n^=n<<5;
      state.rng=n>>>0;
      const j=Math.floor(state.rng/4294967296*(i+1));
      [state.bag[i],state.bag[j]]=[state.bag[j],state.bag[i]];
    }
  }
  return state.bag.shift();
}
/** @brief Extend a valid saved queue without changing its existing order or random sequence.
 * @param [in,out] s Session
 */
export function extendPreview(s) {
  while (s.queue.length<PREVIEW_COUNT) {
    s.queue.push(draw(s));
  }
}
/** @brief Get absolute cells. @param [in] p Piece @return Coordinates */
export function cells(p) {
  return shape(p.kind,p.r).map(([x,y])=>[x+p.x,y+p.y]);
}
/** @brief Check collision. @param [in] s Session @param [in] p Piece @retval true Fits @retval false Blocked */
export function fits(s,p) {
  return cells(p).every(([x,y])=>x>=0&&x<WIDTH&&y>=0&&y<ROWS&&s.board[y][x]===0);
}
/** @brief Spawn a queued or held shape. @param [in,out] s Session @param [in] kind Held shape or null */
function spawn(s,kind=null) {
  if (kind===null) {
    kind=s.queue.shift();extendPreview(s);
  }
  const width=Math.max(...shape(kind).map(p=>p[0]))+1;
  s.active={kind,r:0,x:Math.floor((WIDTH-width)/2),y:HIDDEN};
  s.rotated=false;
  s.over=!fits(s,s.active);
}
/** @brief Initialize a session. @param [in] seed Seed @return State */
export function create(seed=1) {
  const s={version:2,seed:seed>>>0,rng:(seed>>>0)||1,board:Array.from({length:ROWS},()=>Array(WIDTH).fill(0)),bag:[],queue:[],active:null,held:null,holdUsed:false,score:0,turns:0,cleared:0,over:false,rotated:false,combo:0,backToBack:0,lastClear:null};
  for (let i=0;i<PREVIEW_COUNT;i++) {
    s.queue.push(draw(s));
  }
  spawn(s);return s;
}
/** @brief Translate without locking. @param [in,out] s Session @param [in] dx Horizontal delta @param [in] dy Vertical delta @retval true Moved @retval false Blocked */
export function move(s,dx,dy) {
  if (s.over) return false;
  const p={...s.active,x:s.active.x+dx,y:s.active.y+dy};
  if (!fits(s,p)) return false;
  s.active=p;s.rotated=false;return true;
}
/** @brief Rotate using I-specific kicks or independent collision offsets for other shapes. @param [in,out] s Session @param [in] direction Quarter turn @retval true Rotated @retval false Blocked */
export function rotate(s,direction) {
  if (s.over||(direction!==1&&direction!==-1)) return false;
  const p=s.active,r=(p.r+direction+4)%4;
  const from=geometry(p.kind,p.r),to=geometry(p.kind,r);
  // Preserve the absolute pivot while converting between normalized bounding boxes.
  const base={...p,r,x:p.x+to.x-from.x,y:p.y+to.y-from.y};
  const side=-direction;
  const offsets=p.kind===1?[[0,0]]:[[0,0],[side,0],[-side,0],[0,-1],[side,-1],[-side,-1],[side*2,0],[-side*2,0],[0,-2],[side,-2],[-side,-2],[0,1],[side,1],[-side,1],[0,2],[side,2],[-side,2]];
  const kicks=p.kind===0?I_KICKS[p.r+':'+r]:offsets;
  for (const [dx,dy] of kicks) {
    const next={...base,x:base.x+dx,y:base.y+dy};
    if (fits(s,next)) {
      s.active=next;s.rotated=true;return true;
    }
  }
  return false;
}
/** @brief Find the reachable landing. @param [in] s Session @return Piece */
export function landing(s) {
  const p={...s.active};
  if (s.over) return p;
  while (fits(s,{...p,y:p.y+1})) {
    p.y++;
  }
  return p;
}
/** @brief Exchange a shape once per placement. @param [in,out] s Session @retval true Exchanged @retval false Unavailable */
export function hold(s) {
  if (s.over||s.holdUsed) return false;
  const previous=s.held;
  s.held=s.active.kind;s.holdUsed=true;spawn(s,previous);return true;
}
/** @brief Detect a spin at the final position, before placing the cells.
 * @param [in] s Session
 * @param [in] p Landing piece
 * @return Shape ID or null
 */
export function spin(s,p) {
  if (!s.rotated||p.x!==s.active.x||p.y!==s.active.y) return null;
  if (p.kind===2) {
    const offset=geometry(p.kind,p.r),cx=p.x-offset.x+1,cy=p.y-offset.y+1;
    const blocked=[[-1,-1],[1,-1],[-1,1],[1,1]].filter(([dx,dy])=>{
      const x=cx+dx,y=cy+dy;
      return x<0||x>=WIDTH||y<0||y>=ROWS||s.board[y][x]!==0;
    }).length;
    if (blocked>=3) return p.kind;
  }
  // All seven kinds may spin when rotation is the final action and no translation is possible.
  return [[-1,0],[1,0],[0,-1],[0,1]].every(([dx,dy])=>!fits(s,{...p,x:p.x+dx,y:p.y+dy}))?p.kind:null;
}
/** @brief Lock, clear full rows, and spawn. @param [in,out] s Session @retval true Placed @retval false Ended */
export function place(s) {
  if (s.over) return false;
  const p=landing(s),spun=spin(s,p);
  for (const [x,y] of cells(p)) {
    // 0 is empty, 1 is a legacy cell of unknown shape, and 2–8 encode kind + 2.
    s.board[y][x]=s.active.kind+2;
  }
  const remaining=s.board.filter((row,y)=>y<HIDDEN||!row.every(Boolean));
  const cleared=ROWS-remaining.length;
  s.board=[...Array.from({length:cleared},()=>Array(WIDTH).fill(0)),...remaining];
  s.cleared+=cleared;s.score+=100*cleared*cleared;s.turns++;s.holdUsed=false;
  s.combo=cleared?(s.combo??0)+1:0;
  if (cleared) {
    s.backToBack=cleared===4||spun!==null?(s.backToBack??0)+1:0;
  }
  s.lastClear={lines:cleared,spin:spun,allClear:cleared>0&&s.board.every(row=>row.every(v=>v===0))};
  s.rotated=false;
  if (s.board.slice(0,HIDDEN).some(row=>row.some(Boolean))) {
    s.over=true;
  } else {
    spawn(s);
  }
  return true;
}
/** @brief Validate a saved snapshot. @param [in] s Snapshot @retval true Valid @retval false Invalid */
export function valid(s) {
  const kind=n=>Number.isInteger(n)&&n>=0&&n<7;
  if (!s||s.version!==2||!['seed','rng','score','turns','cleared'].every(k=>Number.isSafeInteger(s[k])&&s[k]>=0)||s.seed>0xffffffff||s.rng===0||s.rng>0xffffffff) return false;
  if (!Array.isArray(s.board)||s.board.length!==ROWS||!s.board.every(row=>Array.isArray(row)&&row.length===WIDTH&&row.every(v=>Number.isInteger(v)&&v>=0&&v<=8))) return false;
  if (!Array.isArray(s.bag)||s.bag.length>7||!s.bag.every(kind)||new Set(s.bag).size!==s.bag.length||!Array.isArray(s.queue)||(s.queue.length!==3&&s.queue.length!==PREVIEW_COUNT)||!s.queue.every(kind)) return false;
  // Older v2 saves lack spin/streak fields; retain all board and history coordinates.
  const count=n=>Number.isSafeInteger(n)&&n>=0;
  if (s.rotated!==undefined&&typeof s.rotated!=='boolean'||s.combo!==undefined&&!count(s.combo)||s.backToBack!==undefined&&!count(s.backToBack)) return false;
  const last=s.lastClear;
  if (last!==undefined&&last!==null&&(!count(last.lines)||last.lines>4||last.spin!==null&&!kind(last.spin)||typeof last.allClear!=='boolean')) return false;
  const p=s.active;
  return (s.held===null||kind(s.held))&&typeof s.holdUsed==='boolean'&&typeof s.over==='boolean'&&!!p&&kind(p.kind)&&Number.isInteger(p.r)&&p.r>=0&&p.r<4&&Number.isInteger(p.x)&&Number.isInteger(p.y)&&cells(p).every(([x,y])=>x>=0&&x<WIDTH&&y>=0&&y<ROWS)&&(s.over||fits(s,p));
}
/**
 * @brief Convert action history into placement checkpoints, keeping the live piece unchanged.
 * @param [in] session Validated state and action/placement history
 * @param [in] checkpoint Previously saved start of the current turn
 * @return Start of current turn and one snapshot per completed turn in each direction
 */
export function placementHistory(session,checkpoint) {
  const {state,past,future}=session;
  const starts=new Map();
  // The old future stack is in reverse chronological order.
  for (const snapshot of [...past,state,...future.slice().reverse()]) {
    if (snapshot.seed===state.seed&&!starts.has(snapshot.turns)) {
      starts.set(snapshot.turns,snapshot);
    }
  }
  const turnStart=valid(checkpoint)&&checkpoint.seed===state.seed&&checkpoint.turns===state.turns
    ? checkpoint : starts.get(state.turns);
  const ordered=[...starts.values()].sort((a,b)=>a.turns-b.turns);
  return {
    turnStart:structuredClone(turnStart),
    past:ordered.filter(s=>s.turns<state.turns),
    future:ordered.filter(s=>s.turns>state.turns).reverse()
  };
}
/** @brief Recognize incompatible previous rules. @param [in] s Snapshot @retval true Legacy @retval false Other */
export function legacy(s) {
  return !!s&&s.version===undefined&&Number.isInteger(s.seed)&&s.seed>=0&&s.seed<=0xffffffff&&Number.isInteger(s.piece)&&s.piece>=0&&s.piece<7&&Array.isArray(s.board)&&s.board.length===49&&s.board.every(v=>v===0||v===1);
}
