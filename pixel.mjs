/** @file @brief Seeded monochrome run-length logic puzzles. */
export const SIZE=8;
/** @brief Calculate consecutive filled runs. @param [in] line Binary line @return Run lengths */
export function runs(line) {
  const result=[];let n=0;
  for (const v of [...line,0]) {
    if (v===1) {
      n++;
    } else if (n) {
      result.push(n);n=0;
    }
  }
  return result;
}
/** @brief Derive row and column clues. @param [in] cells Binary grid @return Clues */
export function clues(cells) {
  return [Array.from({length:SIZE},(_,i)=>runs(cells.slice(i*SIZE,(i+1)*SIZE))),Array.from({length:SIZE},(_,i)=>runs(Array.from({length:SIZE},(_,j)=>cells[j*SIZE+i])))];
}
const PATTERNS=Array.from({length:1<<SIZE},(_,i)=>Array.from({length:SIZE},(_,j)=>(i>>j)&1));
/** @brief Count clue solutions, rejecting generation candidates if search exceeds a bound. @param [in] rows Row clues @param [in] cols Column clues @return Count capped at two */
export function countSolutions(rows,cols) {
  const choices=list=>list.map(run=>PATTERNS.filter(p=>String(runs(p))===String(run)));
  const rowChoices=choices(rows);let budget=20000;
  /** @brief Extend compatible column prefixes. @param [in] r Next row @param [in] possible Column candidates @return Count */
  function search(r,possible) {
    if (r===SIZE) return 1;
    let total=0;
    for (const row of rowChoices[r]) {
      if (--budget<0) return 2;
      const next=possible.map((patterns,c)=>patterns.filter(p=>p[r]===row[c]));
      if (next.some(p=>!p.length)) continue;
      total+=search(r+1,next);
      if (total>=2) return 2;
    }
    return total;
  }
  return search(0,choices(cols));
}
/** @brief Generate independent abstract patterns, retaining only unique clue sets. @param [in] seed Seed @return Initial state */
export function create(seed) {
  let rng=seed>>>0;
  const random=()=>{rng=(Math.imul(rng,1664525)+1013904223)>>>0;return rng/4294967296;};
  for (let attempt=0;attempt<64;attempt++) {
    const pattern=Array.from({length:SIZE**2},()=>random()<0.58?1:0),[rows,cols]=clues(pattern);
    if (countSolutions(rows,cols)===1) return {seed:seed>>>0,rows,cols,board:Array(SIZE**2).fill(0),turns:0};
  }
  // A full-width band has a unique solution even in the bounded fallback.
  const height=2+Math.floor(random()*5),start=Math.floor(random()*(SIZE-height+1));
  const [rows,cols]=clues(Array.from({length:SIZE**2},(_,i)=>Math.floor(i/SIZE)>=start&&Math.floor(i/SIZE)<start+height?1:0));
  return {seed:seed>>>0,rows,cols,board:Array(SIZE**2).fill(0),turns:0};
}
/** @brief Toggle a filled or crossed cell. @param [in] state State @param [in] index Cell @param [in] value Filled (1) or crossed (2) @return Snapshot or null */
export function commit(state,index,value) {
  if (!Number.isInteger(index)||index<0||index>=SIZE**2||![1,2].includes(value)) return null;
  const board=state.board.slice();board[index]=board[index]===value?0:value;
  return {...state,board,turns:state.turns+1};
}
/** @brief Check all filled runs against the clues. @param [in] state State @retval true Solved @retval false Unsolved */
export function ended(state) {
  return JSON.stringify(clues(state.board))===JSON.stringify([state.rows,state.cols]);
}
/** @brief Validate persisted state. @param [in] s Snapshot @retval true Valid @retval false Invalid */
export function valid(s) {
  const lists=a=>Array.isArray(a)&&a.length===SIZE&&a.every(r=>Array.isArray(r)&&r.every(n=>Number.isInteger(n)&&n>0)&&r.reduce((sum,n)=>sum+n,0)+Math.max(0,r.length-1)<=SIZE);
  return !!s&&Number.isInteger(s.seed)&&s.seed>=0&&s.seed<=0xffffffff&&Number.isSafeInteger(s.turns)&&s.turns>=0&&lists(s.rows)&&lists(s.cols)&&Array.isArray(s.board)&&s.board.length===SIZE**2&&s.board.every(v=>[0,1,2].includes(v));
}
