/** @file @brief Path-swap engine regression tests. */
import assert from 'node:assert/strict';
import {create,valid,validSnapshot,adjacent,swap,matches,commit,WIDTH,HEIGHT} from './route.mjs';
const a=create(42);
assert.ok(validSnapshot(a));
assert.ok(!validSnapshot({...a,steps:[null]}));
assert.ok(!validSnapshot({...a,rng:0}));
assert.deepEqual(a,create(42));
assert.equal(a.board.length,WIDTH*HEIGHT);
assert.equal(matches(a.board).length,0);
assert.equal(valid(-1),false);
assert.equal(valid(1.5),false);
assert.equal(adjacent(WIDTH-1,WIDTH),false);
assert.equal(adjacent(0,WIDTH+1),true);
assert.equal(adjacent(0,0),false);
const b=[...a.board];
assert.equal(swap(b,0,1),true);
assert.equal(swap(b,1,0),true);
assert.deepEqual(b,a.board);
const before=JSON.stringify(a);
assert.equal(commit(a,[0,1,WIDTH-1]),false);
assert.equal(JSON.stringify(a),before);
const cross=Array(WIDTH*HEIGHT).fill(0);
for(const i of [1,WIDTH,WIDTH+1,WIDTH+2,2*WIDTH+1]) cross[i]=2;
assert.equal(matches(cross).length,1);
assert.equal(matches(cross)[0].length,5);
cross[4]=3;cross[5]=3;cross[6]=3;
assert.equal(matches(cross).length,2);
const forced=create(4);
forced.board=Array.from({length:WIDTH*HEIGHT},(_,i)=>1+((i%WIDTH+Math.floor(i/WIDTH)*2)%6));
forced.board[0]=1;forced.board[1]=1;forced.board[2]=2;forced.board[3]=1;
assert.equal(commit(forced,[3,2]),true);
assert.equal(forced.steps[0].count>=3,true);
assert.equal(forced.score>0,true);
assert.equal(matches(forced.board).length,0);
for(let seed=0;seed<32;seed++) {
  const p=create(seed),q=create(seed);
  for(let n=0;n<40;n++) {
    const row=n%HEIGHT;
    const col=n%(WIDTH-1);
    const route=[row*WIDTH+col,row*WIDTH+col+1,((row+1)%HEIGHT)*WIDTH+col+1];
    if(row===HEIGHT-1) route.pop();
    assert.equal(commit(p,route),true);
    assert.equal(commit(q,route),true);
    assert.deepEqual(p,q);
    assert.equal(matches(p.board).length,0);
    assert.equal(p.board.every(x=>x>=1&&x<=6),true);
  }
}
console.log('Path-swap tests passed.');
