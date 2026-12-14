/** @file @brief Mine deduction regression tests. */
import assert from 'node:assert/strict';
import {create,reveal,flag,neighbors,number,LEVELS} from './mine.mjs';
for(const level of Object.keys(LEVELS)) {
  for(let seed=0;seed<32;seed++) {
    const a=create(seed,level),b=create(seed,level);
    const first=seed%a.opened.length;
    assert.equal(reveal(a,first),true);
    assert.equal(reveal(b,first),true);
    assert.deepEqual(a,b);
    assert.equal(a.mines.filter(Boolean).length,a.total);
    assert.equal(a.mines[first],false);
    assert.equal(number(a,first),0);
    assert.equal(neighbors(a,first).every(i=>!a.mines[i]),true);
    assert.equal(a.opened.some((v,i)=>v&&a.mines[i]),false);
    const mine=a.mines.indexOf(true);
    assert.equal(flag(a,mine),true);
    assert.equal(reveal(a,mine),false);
    assert.equal(flag(a,mine),true);
    for(let i=0;i<a.opened.length;i++) {
      if(!a.mines[i]&&!a.opened[i]) reveal(a,i);
    }
    assert.equal(a.status,'won');
    assert.equal(reveal(a,mine),false);
    assert.equal(reveal(b,mine),true);
    assert.equal(b.status,'lost');
    assert.equal(b.exploded,mine);
  }
}
const c=create(1);
assert.equal(neighbors(c,0).length,3);
assert.equal(neighbors(c,10).length,8);
assert.equal(flag(c,0),true);
assert.equal(reveal(c,0),false);
assert.equal(c.mines,null);
assert.equal(flag(c,0),true);
assert.equal(reveal(c,0),true);
const d=create(1);
d.mines=Array(81).fill(false);d.mines[0]=true;d.mines[80]=true;d.total=2;d.status='playing';d.opened[10]=true;
assert.equal(flag(d,0),true);
assert.equal(reveal(d,10),true);
assert.equal(d.status,'won');
const e=create(1);
e.mines=Array(81).fill(false);e.mines[0]=true;e.total=1;e.status='playing';e.opened[10]=true;
assert.equal(flag(e,1),true);
assert.equal(reveal(e,10),true);
assert.equal(e.status,'lost');
console.log('Mine deduction regression tests passed.');
