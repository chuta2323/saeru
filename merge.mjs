/** @file @brief Discrete, manually confirmed pair merging without physics. */
export const SIZE=5;
const MAX_LEVEL=12;
/** @brief Draw a low-level token. @param [in,out] state Committed state */
function draw(state) {
  let n=state.rng>>>0;
  n^=n<<13; n^=n>>>17; n^=n<<5;
  state.rng=n>>>0;
  state.piece=1+Math.floor(state.rng/4294967296*2);
}
/** @brief Create a seeded empty grid. @param [in] seed Seed @return Initial state */
export function create(seed=1) {
  const state={seed:seed>>>0,rng:(seed>>>0)||1,board:Array(SIZE**2).fill(0),piece:1,score:0,turns:0,merges:0};
  draw(state);
  return state;
}
/** @brief Validate a grid index. @param [in] i Index @retval true Valid @retval false Invalid */
function inBounds(i) {
  return Number.isInteger(i)&&i>=0&&i<SIZE**2;
}
/** @brief Test orthogonal equal-level neighbors. @param [in] state State @param [in] a Source @param [in] b Destination @retval true Mergeable @retval false Not mergeable */
export function canMerge(state,a,b) {
  return inBounds(a)&&inBounds(b)&&state.board[a]>0&&state.board[a]<MAX_LEVEL&&state.board[a]===state.board[b]&&Math.abs(a%SIZE-b%SIZE)+Math.abs(Math.floor(a/SIZE)-Math.floor(b/SIZE))===1;
}
/** @brief Select empty placement or an ordered pair. @param [in] state State @param [in] selection Prior selection @param [in] index Cell @return Selection */
export function select(state,selection,index) {
  if (!inBounds(index)) return [];
  if (selection.length===1&&selection[0]===index) return [];
  if (selection.length===1&&canMerge(state,selection[0],index)) return [selection[0],index];
  return [index];
}
/** @brief Identify the provisional cells. @param [in] state State @param [in] selection Selection @return Indices */
export function highlight(state,selection) {
  return selection.filter(inBounds);
}
/** @brief Commit one placement or one ordered merge. @param [in] state State @param [in] selection Selection @return New state or null */
export function commit(state,selection) {
  if (selection.length===1&&inBounds(selection[0])&&state.board[selection[0]]===0) {
    const next=structuredClone(state);
    next.board[selection[0]]=next.piece;next.turns++;
    draw(next);
    return next;
  }
  if (selection.length!==2||!canMerge(state,...selection)) return null;
  const [a,b]=selection,next=structuredClone(state);
  next.board[a]=0;next.board[b]++;next.score+=10*next.board[b];next.merges++;next.turns++;
  return next;
}
/** @brief Determine whether placement and merging are both impossible. @param [in] state State @retval true Ended @retval false Playable */
export function ended(state) {
  return !state.board.includes(0)&&!state.board.some((_,i)=>canMerge(state,i,i+1)||canMerge(state,i,i+SIZE));
}
/** @brief Validate the saved state. @param [in] s State @retval true Valid @retval false Invalid */
export function valid(s) {
  return !!s&&['seed','rng','piece','score','turns','merges'].every(k=>Number.isSafeInteger(s[k])&&s[k]>=0)&&s.seed<=4294967295&&s.rng>0&&s.rng<=4294967295&&[1,2].includes(s.piece)&&Array.isArray(s.board)&&s.board.length===SIZE**2&&s.board.every(v=>Number.isInteger(v)&&v>=0&&v<=MAX_LEVEL);
}
/** @brief Describe the available placement token. @param [in] state State @return Text */
export function description(state) {
  return '配置駒 '+state.piece;
}
