/** @file @brief Seeded nine-by-nine number placement. */
export const SIZE=9;
const FULL=0x3fe;
const GROUPS=Array.from({length:81},(_,i)=>[Math.floor(i/9),9+i%9,18+Math.floor(i/27)*3+Math.floor(i%9/3)]);
/** @brief Count solutions up to two using minimum remaining values. @param [in] values Puzzle @return Bounded count */
export function countSolutions(values) {
  const board=values.slice(),masks=Array(27).fill(0);
  for (let i=0;i<81;i++) {
    if (!board[i]) continue;
    const bit=1<<board[i];
    if (GROUPS[i].some(g=>masks[g]&bit)) return 0;
    for (const g of GROUPS[i]) {
      masks[g]|=bit;
    }
  }
  /** @brief Search remaining cells. @return Bounded count */
  function search() {
    let index=-1,best=10,options=0;
    for (let i=0;i<81;i++) {
      if (board[i]) continue;
      const [a,b,c]=GROUPS[i],available=FULL&~(masks[a]|masks[b]|masks[c]);
      let count=0;
      for (let bits=available;bits;bits&=bits-1) {
        count++;
      }
      if (!count) return 0;
      if (count<best) {
        index=i;best=count;options=available;
        if (count===1) break;
      }
    }
    if (index===-1) return 1;
    let total=0;
    for (let bits=options;bits&&total<2;bits&=bits-1) {
      const bit=bits&-bits;
      board[index]=Math.log2(bit);
      for (const g of GROUPS[index]) {
        masks[g]|=bit;
      }
      total+=search();
      for (const g of GROUPS[index]) {
        masks[g]^=bit;
      }
      board[index]=0;
    }
    return Math.min(total,2);
  }
  return search();
}
/** @brief Create a seeded unique puzzle. @param [in] seed Seed @return State */
export function create(seed) {
  let rng=seed>>>0;
  /** @brief Shuffle using a full-period 32-bit generator. @param [in,out] list Values @return Shuffled list */
  function shuffle(list) {
    for (let i=list.length-1;i>0;i--) {
      rng=(Math.imul(rng,1664525)+1013904223)>>>0;
      const j=Math.floor(rng/4294967296*(i+1));
      [list[i],list[j]]=[list[j],list[i]];
    }
    return list;
  }
  const digits=shuffle([1,2,3,4,5,6,7,8,9]);
  const axes=()=>shuffle([0,1,2]).flatMap(g=>shuffle([0,1,2]).map(i=>g*3+i));
  const rows=axes(),cols=axes();
  const givens=rows.flatMap(r=>cols.map(c=>digits[(r*3+Math.floor(r/3)+c)%9]));
  let remaining=81;
  for (const i of shuffle(Array.from({length:81},(_,i)=>i))) {
    const value=givens[i];givens[i]=0;
    if (countSolutions(givens)===1) {
      remaining--;
    } else {
      givens[i]=value;
    }
    if (remaining===36) break;
  }
  return {seed:seed>>>0,givens,board:givens.slice(),turns:0};
}
/** @brief Edit one non-given cell. @param [in] state State @param [in] index Cell @param [in] value Digit or zero @return Snapshot or null */
export function commit(state,index,value) {
  if (!Number.isInteger(index)||index<0||index>=81||state.givens[index]||!Number.isInteger(value)||value<0||value>9||state.board[index]===value) return null;
  const board=state.board.slice();board[index]=value;
  return {...state,board,turns:state.turns+1};
}
/** @brief Check a completed board. @param [in] state State @retval true Solved @retval false Incomplete or conflicting */
export function ended(state) {
  return !state.board.includes(0)&&countSolutions(state.board)===1;
}
/** @brief Validate saved fields and immutable givens. @param [in] s Snapshot @retval true Valid @retval false Invalid */
export function valid(s) {
  const grid=a=>Array.isArray(a)&&a.length===81&&a.every(v=>Number.isInteger(v)&&v>=0&&v<=9);
  return !!s&&Number.isInteger(s.seed)&&s.seed>=0&&s.seed<=0xffffffff&&Number.isSafeInteger(s.turns)&&s.turns>=0&&grid(s.givens)&&grid(s.board)&&s.givens.every((v,i)=>!v||v===s.board[i])&&countSolutions(s.givens)===1;
}
