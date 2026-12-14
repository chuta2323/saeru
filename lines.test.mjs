/** @file @brief Falling-block regression tests. */
import assert from 'node:assert/strict';
import {WIDTH,HIDDEN,create,shape,fits,move,rotate,landing,hold,place,valid,legacy} from './lines.mjs';
const initial=create(42);
assert.deepEqual(initial,create(42));
assert.ok(valid(initial));
assert.equal(initial.queue.length,3);
for (let k=0;k<7;k++) {
  for (let r=0;r<4;r++) {
    assert.equal(new Set(shape(k,r).map(p=>p.join(','))).size,4);
  }
}
// All seven kinds retain their identity when locked; old occupied cells stay valid.
for (let kind=0;kind<7;kind++) {
  const colored=create(42);
  colored.active={kind,r:0,x:3,y:HIDDEN};
  colored.board.at(-1)[0]=1;
  assert.equal(place(colored),true);
  assert.equal(colored.board.flat().filter(v=>v===kind+2).length,4);
  assert.equal(colored.board.at(-1)[0],1);
  assert.ok(valid(colored));
}
const invalidBoard=create(42);
invalidBoard.board.at(-1)[0]=9;
assert.equal(valid(invalidBoard),false);
const bag=create(72),drawn=[];
for (let i=0;i<14;i++) {
  drawn.push(bag.active.kind);
  bag.board.forEach(row=>row.fill(0));
  assert.equal(place(bag),true);
  assert.ok(valid(bag));
}
assert.equal(new Set(drawn.slice(0,7)).size,7);
assert.equal(new Set(drawn.slice(7)).size,7);
const s=create(1),first=s.active.kind,second=s.queue[0];
assert.equal(hold(s),true);
assert.equal(s.held,first);
assert.equal(s.active.kind,second);
assert.equal(hold(s),false);
assert.equal(place(s),true);
const queue=[...s.queue];
assert.equal(hold(s),true);
assert.equal(s.active.kind,first);
assert.deepEqual(s.queue,queue);
const wall=create(5);
wall.active={kind:0,r:1,x:WIDTH-1,y:HIDDEN};
assert.equal(move(wall,1,0),false);
assert.equal(rotate(wall,1),false);
assert.equal(move(wall,-1,0),true);
assert.equal(rotate(wall,1),true);
assert.ok(fits(wall,wall.active));
const clear=create(7);
clear.active={kind:0,r:1,x:0,y:HIDDEN};
for (let y=clear.board.length-4;y<clear.board.length;y++) {
  clear.board[y].fill(1,1);
}
clear.board[clear.board.length-5][5]=8;
assert.equal(landing(clear).y,clear.board.length-4);
assert.equal(place(clear),true);
assert.equal(clear.cleared,4);
assert.equal(clear.score,1600);
assert.equal(clear.board.at(-1)[5],8);
assert.equal(clear.board.flat().filter(Boolean).length,1);
assert.ok(valid(clear));
const blocked=create(9);
blocked.active={kind:1,r:0,x:0,y:HIDDEN};
blocked.board[HIDDEN+2][0]=1;
blocked.board[HIDDEN].fill(1,3,7);
assert.equal(place(blocked),true);
assert.equal(blocked.over,true);
assert.ok(valid(blocked));
assert.equal(place(blocked),false);
assert.equal(valid({...initial,queue:[99]}),false);
assert.equal(legacy({seed:1,piece:0,board:Array(49).fill(0)}),true);
assert.equal(legacy(initial),false);
