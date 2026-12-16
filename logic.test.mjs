/** @file @brief Verify seeded puzzle uniqueness, validation and immutable edits. */
import assert from 'node:assert/strict';
import * as number from './number.mjs';
import * as pixel from './pixel.mjs';
for (const seed of [0,1,2,42,12345,0xffffffff,...Array.from({length:40},(_,i)=>Math.imul(i,1234567)>>>0)]) {
  const n=number.create(seed);
  assert.deepEqual(number.create(seed),n);
  assert.ok(number.valid(n));
  assert.equal(number.countSolutions(n.givens),1);
  assert.equal(n.givens.filter(Boolean).length,36);
  assert.equal(number.ended(n),false);
  const index=n.givens.indexOf(0),given=n.givens.findIndex(Boolean);
  assert.equal(number.commit(n,given,1),null);
  const next=number.commit(n,index,9);
  assert.equal(next.turns,1);
  assert.equal(n.board[index],0);
  assert.equal(number.commit(next,index,9),null);
  assert.equal(number.commit(next,index,0).board[index],0);
  const p=pixel.create(seed);
  assert.deepEqual(pixel.create(seed),p);
  assert.ok(pixel.valid(p));
  assert.equal(pixel.countSolutions(p.rows,p.cols),1);
  const marked=pixel.commit(p,0,1);
  assert.equal(marked.board[0],1);
  assert.equal(p.board[0],0);
  assert.equal(pixel.commit(marked,0,2).board[0],2);
  assert.equal(pixel.commit(marked,0,1).board[0],0);
}
const solved=Array.from({length:81},(_,i)=>(Math.floor(i/9)*3+Math.floor(i/27)+i%9)%9+1);
assert.equal(number.ended({board:solved}),true);
solved[0]=solved[1];
assert.equal(number.ended({board:solved}),false);
const picture=Array.from({length:64},(_,i)=>i<16?1:0),[rows,cols]=pixel.clues(picture);
assert.equal(pixel.ended({rows,cols,board:picture}),true);
assert.equal(pixel.ended({rows,cols,board:picture.map(v=>v||2)}),true);
assert.equal(pixel.ended({rows,cols,board:Array(64).fill(0)}),false);
