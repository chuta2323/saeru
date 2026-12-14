/** @file @brief Deterministic, untimed path-swap puzzle. */
export const WIDTH = 7;
export const HEIGHT = 5;
const KINDS = 6;
const CASCADE_LIMIT = 128;

/**
 * @brief Validate saved tokens, cascade results and reproducible generator state.
 * @param [in] s Deserialized snapshot
 * @retval true The snapshot can be rendered and played
 * @retval false The snapshot is malformed
 */
export function validSnapshot(s) {
  const natural=n=>Number.isSafeInteger(n)&&n>=0;
  return !!s&&[s.seed,s.rng,s.score,s.maxCombos,s.turns].every(natural)&&s.seed<=0xffffffff&&s.rng>0&&s.rng<=0xffffffff&&
    Array.isArray(s.board)&&s.board.length===WIDTH*HEIGHT&&s.board.every(n=>Number.isInteger(n)&&n>=1&&n<=KINDS)&&
    Array.isArray(s.path)&&s.path.every(valid)&&Array.isArray(s.steps)&&s.steps.every(step=>step&&[step.combos,step.count,step.points].every(natural));
}

/**
 * @brief Draw a reproducible token.
 * @param [in,out] state Generator state
 * @return Token ID
 */
function nextToken(state) {
  let n = state.rng >>> 0;
  n ^= n << 13;
  n ^= n >>> 17;
  n ^= n << 5;
  state.rng = n >>> 0;
  return 1 + Math.floor(state.rng / 4294967296 * KINDS);
}

/**
 * @brief Start a board without pre-existing matches.
 * @param [in] seed Unsigned integer seed
 * @return Initial session
 */
export function create(seed = 1) {
  const state = {seed: seed >>> 0, rng: (seed >>> 0) || 1, board: [], turns: 0, score: 0, maxCombos: 0, steps: [], path: []};
  for (let i = 0; i < WIDTH * HEIGHT; i++) {
    const x = i % WIDTH;
    let token;
    do {
      token = nextToken(state);
    } while ((x >= 2 && state.board[i-1] === token && state.board[i-2] === token) ||
             (i >= WIDTH*2 && state.board[i-WIDTH] === token && state.board[i-WIDTH*2] === token));
    state.board.push(token);
  }
  return state;
}

/**
 * @brief Check a token index.
 * @param [in] index Cell index
 * @retval true On the board
 * @retval false Outside the board
 */
export function valid(index) {
  return Number.isInteger(index) && index >= 0 && index < WIDTH*HEIGHT;
}

/**
 * @brief Test adjacency, including diagonal movement.
 * @param [in] a Source index
 * @param [in] b Destination index
 * @retval true Adjacent distinct cells
 * @retval false Otherwise
 */
export function adjacent(a,b) {
  return valid(a) && valid(b) && a !== b && Math.abs(a%WIDTH-b%WIDTH) <= 1 &&
      Math.abs(Math.floor(a/WIDTH)-Math.floor(b/WIDTH)) <= 1;
}

/**
 * @brief Exchange neighboring tokens in a draft board.
 * @param [in,out] board Draft board
 * @param [in] a Source index
 * @param [in] b Destination index
 * @retval true Exchanged
 * @retval false Invalid step
 */
export function swap(board,a,b) {
  if (!adjacent(a,b)) return false;
  [board[a],board[b]] = [board[b],board[a]];
  return true;
}

/**
 * @brief Find maximal horizontal and vertical runs, grouping intersecting or
 * adjacent marked cells of the same kind into one combo.
 * @param [in] board Flat board
 * @return Array of matched index groups
 */
export function matches(board) {
  const marked = new Set();
  for (const [lines,length,index] of [
    [HEIGHT,WIDTH,(line,n)=>line*WIDTH+n],
    [WIDTH,HEIGHT,(line,n)=>n*WIDTH+line],
  ]) {
    for (let line=0;line<lines;line++) {
      for (let start=0;start<length;) {
        const token=board[index(line,start)];
        let end=start+1;
        while (end<length && board[index(line,end)]===token) {
          end++;
        }
        if (token && end-start>=3) {
          for (let n=start;n<end;n++) {
            marked.add(index(line,n));
          }
        }
        start=end;
      }
    }
  }
  const groups=[];
  while (marked.size) {
    const first=marked.values().next().value;
    marked.delete(first);
    const group=[first];
    for (let i=0;i<group.length;i++) {
      const p=group[i],x=p%WIDTH,y=Math.floor(p/WIDTH);
      for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        const nx=x+dx,ny=y+dy,n=ny*WIDTH+nx;
        if (nx<0||nx>=WIDTH||ny<0||ny>=HEIGHT||!marked.has(n)||board[n]!==board[p]) continue;
        marked.delete(n);
        group.push(n);
      }
    }
    groups.push(group);
  }
  return groups;
}

/**
 * @brief Resolve matches and deterministic refills.
 * @param [in,out] state Draft session
 * @return Cascade details
 */
function resolve(state) {
  const steps=[];
  for (let round=0;round<CASCADE_LIMIT;round++) {
    const groups=matches(state.board);
    if (!groups.length) return steps;
    const count=groups.reduce((sum,g)=>sum+g.length,0);
    for (const group of groups) {
      for (const i of group) {
        state.board[i]=0;
      }
    }
    for (let x=0;x<WIDTH;x++) {
      let write=HEIGHT-1;
      for (let y=HEIGHT-1;y>=0;y--) {
        const token=state.board[y*WIDTH+x];
        if (token) {
          state.board[write--*WIDTH+x]=token;
        }
      }
      while (write>=0) {
        state.board[write--*WIDTH+x]=nextToken(state);
      }
    }
    const points=count*10+groups.length*50;
    steps.push({combos:groups.length,count,points});
  }
  throw new Error('Cascade limit exceeded');
}

/**
 * @brief Apply a complete route atomically and resolve the board.
 * @param [in,out] state Committed session
 * @param [in] path Ordered cell indices
 * @retval true Committed a legal route
 * @retval false Invalid route or cascade limit
 */
export function commit(state,path) {
  if (!Array.isArray(path)||path.length<2||!valid(path[0])) return false;
  const draft={...state,board:[...state.board]};
  for (let i=1;i<path.length;i++) {
    if (!swap(draft.board,path[i-1],path[i])) return false;
  }
  try {
    draft.steps=resolve(draft);
  } catch (error) {
    if (error.message!=='Cascade limit exceeded') throw error;
    return false;
  }
  const combos=draft.steps.reduce((sum,step)=>sum+step.combos,0);
  draft.score+=draft.steps.reduce((sum,step)=>sum+step.points,0);
  draft.maxCombos=Math.max(draft.maxCombos,combos);
  draft.turns++;
  draft.path=[...path];
  Object.assign(state,draft);
  return true;
}
