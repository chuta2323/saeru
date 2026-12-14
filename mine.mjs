/** @file @brief Seeded mine deduction with explicit flags and safe opening. */
export const LEVELS={easy:[9,9,10],normal:[16,16,40],hard:[30,16,99]};

/**
 * @brief Check board dimensions, cell arrays and status before restoring a session.
 * @param [in] s Deserialized snapshot
 * @retval true The snapshot can be restored
 * @retval false The snapshot is malformed
 */
export function validSnapshot(s) {
  if (!s||!Object.hasOwn(LEVELS,s.level)) return false;
  const [width,height,total]=LEVELS[s.level];
  const board=a=>Array.isArray(a)&&a.length===width*height&&a.every(v=>typeof v==='boolean');
  return s.width===width&&s.height===height&&s.total===total&&Number.isInteger(s.seed)&&s.seed>=0&&s.seed<=0xffffffff&&
    Number.isSafeInteger(s.turns)&&s.turns>=0&&board(s.opened)&&board(s.flags)&&
    (s.status==='ready'?s.mines===null:['playing','won','lost'].includes(s.status)&&board(s.mines))&&
    (s.status==='lost'?valid(s,s.exploded)&&s.mines[s.exploded]:s.exploded===-1);
}

/**
 * @brief List the eight neighboring cells.
 * @param [in] state Board dimensions
 * @param [in] index Cell index
 * @return Neighbor indices
 */
export function neighbors(state,index) {
  const x=index%state.width,y=Math.floor(index/state.width),result=[];
  for(let dy=-1;dy<=1;dy++) {
    for(let dx=-1;dx<=1;dx++) {
      if((dx||dy)&&x+dx>=0&&x+dx<state.width&&y+dy>=0&&y+dy<state.height) {
        result.push((y+dy)*state.width+x+dx);
      }
    }
  }
  return result;
}

/**
 * @brief Create an ungenerated board with a reproducible seed.
 * @param [in] seed Unsigned seed
 * @param [in] level Difficulty identifier
 * @return Initial state
 */
export function create(seed=1,level='easy') {
  if(!Object.hasOwn(LEVELS,level)) throw new Error('Invalid difficulty');
  const [width,height,total]=LEVELS[level],size=width*height;
  return {seed:seed>>>0,level,width,height,total,mines:null,opened:Array(size).fill(false),flags:Array(size).fill(false),status:'ready',turns:0,exploded:-1};
}

/**
 * @brief Validate a board cell.
 * @param [in] state Session
 * @param [in] index Cell index
 * @retval true Valid index
 * @retval false Invalid index
 */
function valid(state,index) {
  return Number.isInteger(index)&&index>=0&&index<state.width*state.height;
}

/**
 * @brief Generate mines outside the initial opening and its neighbors.
 * @param [in,out] state Session
 * @param [in] first First revealed cell
 */
function generate(state,first) {
  const excluded=new Set([first,...neighbors(state,first)]);
  const candidates=state.opened.map((_,i)=>i).filter(i=>!excluded.has(i));
  let rng=state.seed||1;
  for(let i=candidates.length-1;i>0;i--) {
    rng^=rng<<13; rng^=rng>>>17; rng^=rng<<5;
    const j=Math.floor((rng>>>0)/4294967296*(i+1));
    [candidates[i],candidates[j]]=[candidates[j],candidates[i]];
  }
  state.mines=state.opened.map(()=>false);
  for(const i of candidates.slice(0,state.total)) {
    state.mines[i]=true;
  }
  state.status='playing';
}

/**
 * @brief Count neighboring mines.
 * @param [in] state Session
 * @param [in] index Cell index
 * @return Adjacent mine count
 */
export function number(state,index) {
  return state.mines?neighbors(state,index).filter(i=>state.mines[i]).length:0;
}

/**
 * @brief Reveal a cell and expand adjacent zero regions.
 * @param [in,out] state Session
 * @param [in] index Cell index
 */
function expose(state,index) {
  const pending=[index],seen=new Set();
  while(pending.length) {
    const i=pending.pop();
    if(seen.has(i)||state.flags[i]||state.opened[i]) continue;
    seen.add(i);
    state.opened[i]=true;
    if(state.mines[i]) {
      state.status='lost';state.exploded=i;return;
    }
    if(number(state,i)===0) {
      pending.push(...neighbors(state,i));
    }
  }
}

/**
 * @brief Check victory after revealing safe cells.
 * @param [in,out] state Session
 */
function checkWin(state) {
  if(state.status==='playing'&&state.opened.filter(Boolean).length===state.width*state.height-state.total) {
    state.status='won';
  }
}

/**
 * @brief Reveal or chord a numbered cell.
 * @param [in,out] state Session
 * @param [in] index Target cell
 * @retval true State changed
 * @retval false No legal action
 */
export function reveal(state,index) {
  if(!valid(state,index)||state.flags[index]||['lost','won'].includes(state.status)) return false;
  if(!state.mines) {
    generate(state,index);
  }
  if(state.opened[index]) {
    const adjacent=neighbors(state,index);
    if(adjacent.filter(i=>state.flags[i]).length!==number(state,index)) return false;
    const targets=adjacent.filter(i=>!state.flags[i]&&!state.opened[i]);
    if(!targets.length) return false;
    for(const i of targets) {
      expose(state,i);
      if(state.status==='lost') break;
    }
  } else {
    expose(state,index);
  }
  state.turns++;
  checkWin(state);
  return true;
}

/**
 * @brief Toggle a flag on a covered cell.
 * @param [in,out] state Session
 * @param [in] index Cell index
 * @retval true Flag changed
 * @retval false No legal action
 */
export function flag(state,index) {
  if(!valid(state,index)||state.opened[index]||['lost','won'].includes(state.status)) return false;
  state.flags[index]=!state.flags[index];
  state.turns++;
  return true;
}
