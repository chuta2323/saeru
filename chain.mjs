/** @file @brief Deterministic turn-based color chain puzzle. */
export const WIDTH=6;
export const HEIGHT=12;
export const HIDDEN=2;
const COLOR_COUNT=4;
const SPAWN_COLUMN=2;
const RESERVE_ROW=1;
const DIRECTIONS=[[0,-1],[1,0],[0,1],[-1,0]];
const CHAIN_BONUS=[0,8,16,32,64,96,128,160,192,224,256,288,320,352,384,416,448,480,512];
const COLOR_BONUS=[0,0,3,6,12];

/**
 * @brief Check the shape of a stored board, falling pair and preview queue before rendering.
 * @param [in] state Deserialized session snapshot
 * @retval true Snapshot can be resumed
 * @retval false Snapshot is malformed
 */
export function validSnapshot(state) {
  const color=value=>Number.isInteger(value)&&value>=1&&value<=COLOR_COUNT;
  const pair=value=>Array.isArray(value)&&value.length===2&&value.every(color);
  const active=state?.active;
  return Array.isArray(state?.board)&&state.board.length===HEIGHT+HIDDEN&&
    [state.seed,state.rng,state.turns,state.score,state.lines,state.maxChain].every(n=>Number.isSafeInteger(n)&&n>=0)&&
    state.seed<=0xffffffff&&state.rng>0&&state.rng<=0xffffffff&&typeof state.over==='boolean'&&
    state.board.every(row=>Array.isArray(row)&&row.length===WIDTH&&row.every(v=>v===0||color(v)))&&
    pair(active?.colors)&&Number.isInteger(active.r)&&active.r>=0&&active.r<DIRECTIONS.length&&
    Number.isInteger(active.x)&&active.x>=0&&active.x<WIDTH&&Number.isInteger(active.y)&&active.y>=0&&active.y<HEIGHT+HIDDEN&&
    cells(active).every(([x,y])=>x>=0&&x<WIDTH&&y>=0&&y<HEIGHT+HIDDEN)&&
    Array.isArray(state.queue)&&state.queue.every(pair)&&Array.isArray(state.steps)&&state.steps.every(step=>step&&Number.isFinite(step.points)&&Number.isInteger(step.count));
}

/**
 * @brief Generate a reproducible random color.
 * @param [in,out] state Random generator state
 * @return Color ID
 */
function randomColor(state) {
  let n=state.rng>>>0;
  n^=n<<13;
  n^=n>>>17;
  n^=n<<5;
  state.rng=n>>>0;
  return 1+Math.floor(state.rng/4294967296*COLOR_COUNT);
}

/**
 * @brief Coordinates and color of the pivot and satellite.
 * @param [in] piece Pair placement
 * @return Array of [x,y,color]
 */
export function cells(piece) {
  const [dx,dy]=DIRECTIONS[piece.r];
  return [[piece.x,piece.y,piece.colors[0]],[piece.x+dx,piece.y+dy,piece.colors[1]]];
}

/**
 * @brief Check whether a candidate pair can occupy both cells.
 * @param [in] state Session
 * @param [in] piece Candidate
 * @retval true Both cells available
 * @retval false Collision or boundary
 */
export function fits(state,piece) {
  return piece.y>=RESERVE_ROW&&cells(piece).every(([x,y])=>x>=0&&x<WIDTH&&y>=0&&y<HEIGHT+HIDDEN&&state.board[y][x]===0);
}

/**
 * @brief Spawn the next pair and fill the preview queue.
 * @param [in,out] state Session
 */
function spawn(state) {
  while(state.queue.length<3) {
    state.queue.push([randomColor(state),randomColor(state)]);
  }
  state.active={colors:state.queue.shift(),x:SPAWN_COLUMN,y:RESERVE_ROW,r:0};
  state.queue.push([randomColor(state),randomColor(state)]);
  // A previously fixed 14th-row token must not end a game with a free entry cell.
  if (!fits(state,state.active)&&!state.board[HIDDEN][SPAWN_COLUMN]) {
    state.active.y=HIDDEN;
  }
  state.over=Boolean(state.board[HIDDEN][SPAWN_COLUMN])||!fits(state,state.active);
}

/**
 * @brief Start an empty session.
 * @param [in] seed Unsigned seed
 * @return Session state
 */
export function create(seed=1) {
  const state={seed:seed>>>0,rng:(seed>>>0)||1,board:Array.from({length:HEIGHT+HIDDEN},()=>Array(WIDTH).fill(0)),queue:[],active:null,score:0,lines:0,turns:0,maxChain:0,steps:[],over:false,event:''};
  const first=[randomColor(state),randomColor(state)];
  let second;
  do {
    second=[randomColor(state),randomColor(state)];
  } while (new Set([...first,...second]).size>3);
  state.queue.push(first,second);
  spawn(state);
  return state;
}

/**
 * @brief Move the pair without auto-drop or auto-lock.
 * @param [in,out] state Session
 * @param [in] dx Horizontal delta
 * @param [in] dy Vertical delta
 * @retval true Moved
 * @retval false Blocked
 */
export function move(state,dx,dy) {
  if(state.over) return false;
  const next={...state.active,x:state.active.x+dx,y:state.active.y+dy};
  if(!fits(state,next)) return false;
  delete next.blockedTurn;
  state.active=next;
  return true;
}

/**
 * @brief Rotate with directional collision compensation or a two-input reversal.
 * @param [in,out] state Session
 * @param [in] direction Rotation increment
 * @retval true Rotation succeeded
 * @retval false Blocked
 */
export function rotate(state,direction) {
  if(state.over) return false;
  const p=state.active;
  const r=(p.r+direction+4)%4;
  const [dx,dy]=DIRECTIONS[r];
  const offsets=dx?[[0,0],[-dx,0]]:dy>0?[[0,0],[0,-1]]:[[0,0]];
  for(const [x,y] of offsets) {
    const next={...p,r,x:p.x+x,y:p.y+y};
    if(fits(state,next)) {
      delete next.blockedTurn;
      state.active=next;
      return true;
    }
  }
  // In a one-column gap, two blocked turns reverse the same two occupied cells.
  // Unlike the real-time game, the second input has no time limit.
  if (p.r%2!==0) return false;
  const reverse={...p,r:(p.r+2)%4,y:p.y+DIRECTIONS[p.r][1]};
  if (!fits(state,reverse)) return false;
  if (p.blockedTurn!==direction) {
    state.active={...p,blockedTurn:direction};
    return true;
  }
  delete reverse.blockedTurn;
  state.active=reverse;
  return true;
}

/**
 * @brief Find the lowest collision-free position of the pair.
 * @param [in] state Session
 * @return Candidate position
 */
export function landing(state) {
  const p={...state.active};
  if(state.over) return p;
  while(fits(state,{...p,y:p.y+1})) {
    p.y++;
  }
  return p;
}

/**
 * @brief Compact the lower 13 rows; fixed 14th-row tokens never fall.
 * @param [in,out] board Grid
 */
export function settle(board) {
  for(let x=0;x<WIDTH;x++) {
    let write=board.length-1;
    for(let y=board.length-1;y>=RESERVE_ROW;y--) {
      if(board[y][x]!==0) {
        board[write--][x]=board[y][x];
      }
    }
    while(write>=RESERVE_ROW) {
      board[write--][x]=0;
    }
  }
}

/**
 * @brief Find all orthogonally connected visible groups of at least four.
 * @param [in] board Grid including preparation rows
 * @return Groups that clear in the same step
 */
export function groups(board) {
  const seen=new Set();
  const result=[];
  for(let y=HIDDEN;y<board.length;y++) {
    for(let x=0;x<WIDTH;x++) {
      const color=board[y][x];
      const id=y*WIDTH+x;
      if(!color||seen.has(id)) continue;
      const group=[[x,y]];
      seen.add(id);
      for(let i=0;i<group.length;i++) {
        const [gx,gy]=group[i];
        for(const [dx,dy] of DIRECTIONS) {
          const nx=gx+dx,ny=gy+dy,key=ny*WIDTH+nx;
          if(nx<0||nx>=WIDTH||ny<HIDDEN||ny>=board.length||seen.has(key)||board[ny][nx]!==color) continue;
          seen.add(key);
          group.push([nx,ny]);
        }
      }
      if(group.length>=4) {
        result.push({color,cells:group});
      }
    }
  }
  return result;
}

/**
 * @brief Calculate the size bonus for one connected group.
 * @param [in] size Group size
 * @return Bonus multiplier component
 */
function groupBonus(size) {
  return size===4?0:size>=11?10:size-3;
}

/**
 * @brief Resolve simultaneous clears and subsequent gravity to stability.
 * @param [in,out] board Grid
 * @param [out] frames Optional transient board snapshots for playback
 * @return Ordered chain steps with score and cleared cells
 */
export function resolve(board,frames=null) {
  settle(board);
  const steps=[];
  while(true) {
    const clearing=groups(board);
    if(!clearing.length) break;
    frames?.push({board:board.map(row=>[...row]),chain:steps.length+1,label:(steps.length+1)+'連鎖：消去前'});
    const count=clearing.reduce((sum,g)=>sum+g.cells.length,0);
    const colors=new Set(clearing.map(g=>g.color)).size;
    const bonus=clearing.reduce((sum,g)=>sum+groupBonus(g.cells.length),0);
    const chain=CHAIN_BONUS[Math.min(steps.length,CHAIN_BONUS.length-1)];
    const points=count*10*Math.min(999,Math.max(1,chain+bonus+COLOR_BONUS[colors]));
    for(const group of clearing) {
      for(const [x,y] of group.cells) {
        board[y][x]=0;
      }
    }
    steps.push({count,colors,points});
    frames?.push({board:board.map(row=>[...row]),chain:steps.length,label:steps.length+'連鎖：'+count+'個消去 / +'+points+'点'});
    settle(board);
    frames?.push({board:board.map(row=>[...row]),chain:steps.length,allClear:board.every(row=>row.every(color=>color===0)),label:steps.length+'連鎖：落下後'});
  }
  return steps;
}

/**
 * @brief Explicitly drop the pair, resolve chains, and update statistics.
 * @param [in,out] state Session
 * @param [out] frames Optional transient playback snapshots
 * @retval true Pair placed
 * @retval false Session ended
 */
export function place(state,frames=null) {
  if(state.over) return false;
  // Drop each half independently, bottom first. Only a token that actually
  // lands on the 14th row becomes fixed; a newly placed half can still fall.
  for(const [x,y,color] of cells(landing(state)).sort((a,b)=>b[1]-a[1])) {
    let destination=y;
    while(destination+1<state.board.length&&state.board[destination+1][x]===0) {
      destination++;
    }
    state.board[destination][x]=color;
  }
  state.steps=resolve(state.board,frames);
  state.lines+=state.steps.reduce((sum,step)=>sum+step.count,0);
  state.score+=state.steps.reduce((sum,step)=>sum+step.points,0);
  state.turns++;
  state.maxChain=Math.max(state.maxChain,state.steps.length);
  const clear=state.board.every(row=>row.every(color=>color===0));
  state.event=state.steps.length?state.steps.length+'連鎖'+(clear?' / 全消去':''):'';
  if(state.board[HIDDEN][SPAWN_COLUMN]) {
    state.over=true;
    return true;
  }
  spawn(state);
  return true;
}
