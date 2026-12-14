/** @file @brief Direct grid placement with simultaneous line clearing. */
export const SIZE=7;
const SHAPES=[[[0,0]],[[0,0],[1,0]],[[0,0],[0,1]],[[0,0],[1,0],[2,0]],[[0,0],[0,1],[0,2]],[[0,0],[1,0],[0,1]],[[1,0],[0,1],[1,1],[2,1],[1,2]]];
/** @brief Draw a fixed-orientation piece. @param [in,out] state Session */
function draw(state) {
  let n=state.rng>>>0;
  n^=n<<13; n^=n>>>17; n^=n<<5;
  state.rng=n>>>0;
  state.piece=Math.floor(state.rng/4294967296*SHAPES.length);
}
/** @brief Initialize a deterministic session. @param [in] seed Seed @return State */
export function create(seed=1) {
  const state={seed:seed>>>0,rng:(seed>>>0)||1,board:Array(SIZE**2).fill(0),piece:0,score:0,turns:0,cleared:0};
  draw(state);
  return state;
}
/** @brief Find in-bounds placement cells. @param [in] state State @param [in] index Anchor @return Indices */
export function cells(state,index) {
  if (!Number.isInteger(index)||index<0||index>=SIZE**2) return [];
  const x=index%SIZE,y=Math.floor(index/SIZE);
  const points=SHAPES[state.piece].map(([dx,dy])=>[x+dx,y+dy]);
  return points.some(([a,b])=>a>=SIZE||b>=SIZE)?[]:points.map(([a,b])=>b*SIZE+a);
}
/** @brief Select an anchor. @param [in] state State @param [in] selection Previous selection @param [in] index Anchor @return Selection */
export function select(state,selection,index) {
  return selection[0]===index?[]:[index];
}
/** @brief Identify provisional cells. @param [in] state State @param [in] selection Anchor @return Indices */
export function highlight(state,selection) {
  return cells(state,selection[0]);
}
/** @brief Place and clear without moving survivors. @param [in] state State @param [in] selection Anchor @return New state or null */
export function commit(state,selection) {
  const indices=cells(state,selection[0]);
  if (!indices.length||indices.some(i=>state.board[i])) return null;
  const next=structuredClone(state);
  for (const i of indices) {
    next.board[i]=1;
  }
  const removed=new Set();
  for (let i=0;i<SIZE;i++) {
    for (const line of [Array.from({length:SIZE},(_,j)=>i*SIZE+j),Array.from({length:SIZE},(_,j)=>j*SIZE+i)]) {
      if (line.every(j=>next.board[j])) {
        for (const j of line) {
          removed.add(j);
        }
      }
    }
  }
  for (const i of removed) {
    next.board[i]=0;
  }
  next.score+=indices.length+10*removed.size;next.cleared+=removed.size;next.turns++;
  draw(next);
  return next;
}
/** @brief Check if placement is impossible. @param [in] state State @retval true Ended @retval false Playable */
export function ended(state) {
  return !state.board.some((_,i)=>{
    const indices=cells(state,i);
    return indices.length>0&&indices.every(j=>!state.board[j]);
  });
}
/** @brief Validate a snapshot. @param [in] s State @retval true Valid @retval false Invalid */
export function valid(s) {
  return !!s&&['seed','rng','piece','score','turns','cleared'].every(k=>Number.isSafeInteger(s[k])&&s[k]>=0)&&s.seed<=4294967295&&s.rng>0&&s.rng<=4294967295&&s.piece<SHAPES.length&&Array.isArray(s.board)&&s.board.length===SIZE**2&&s.board.every(v=>v===0||v===1);
}
/** @brief Represent the current piece. @param [in] state State @return Text */
export function description(state) {
  const shape=SHAPES[state.piece];
  return Array.from({length:Math.max(...shape.map(p=>p[1]))+1},(_,y)=>Array.from({length:Math.max(...shape.map(p=>p[0]))+1},(_,x)=>shape.some(p=>p[0]===x&&p[1]===y)?'■':'·').join(' ')).join('\n');
}
