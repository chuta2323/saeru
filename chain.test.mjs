/** @file @brief Color chain engine regression tests. */
import assert from 'node:assert/strict';
import {create,cells,fits,move,rotate,landing,place,settle,groups,resolve,validSnapshot,WIDTH,HEIGHT,HIDDEN} from './chain.mjs';
const saved=create(19);
assert.ok(validSnapshot(JSON.parse(JSON.stringify(saved))));
assert.ok(!validSnapshot({...saved,active:{...saved.active,r:4}}));
assert.ok(!validSnapshot({...saved,queue:[null]}));
assert.ok(!validSnapshot({...saved,steps:[null]}));
assert.ok(!validSnapshot({...saved,board:Array(HEIGHT+HIDDEN).fill(null)}));
const empty=()=>Array.from({length:HEIGHT+HIDDEN},()=>Array(WIDTH).fill(0));
const y=HEIGHT+HIDDEN-1;
const s=create(42);
assert.deepEqual(s,create(42));
assert.equal(s.event,'');
assert.equal(s.queue.length,3);
assert.equal(s.active.colors.length,2);
while(move(s,0,1)) {}
assert.equal(s.turns,0);
assert.equal(s.board.flat().some(Boolean),false);
assert.equal(place(s),true);
assert.equal(s.turns,1);
assert.equal(s.event,'');
const r=create(2);
const p=cells(r.active);
r.active.y=5;
const original=cells(r.active);
for(let i=0;i<4;i++) assert.equal(rotate(r,1),true);
assert.deepEqual(cells(r.active),original);
assert.equal(p.length,2);
const b=empty();
for(let x=0;x<4;x++) b[y][x]=1;
assert.equal(groups(b).length,1);
assert.deepEqual(resolve(b),[{count:4,colors:1,points:40}]);
assert.equal(b.flat().some(Boolean),false);
const c=empty();
for(let x=0;x<4;x++) c[y][x]=1;
c[y-1][0]=2;c[y-1][1]=2;c[y-1][2]=2;c[y-2][3]=2;
c[y-1][3]=3;
const steps=resolve(c);
assert.deepEqual(steps,[{count:4,colors:1,points:40}]);
const d=empty();
for(let x=0;x<4;x++) d[y][x]=1;
d[y-1][0]=2;d[y-1][1]=2;d[y-1][2]=2;
d[y][4]=2;
assert.deepEqual(resolve(d),[{count:4,colors:1,points:40}]);
const e=empty();
for(let x=0;x<4;x++) e[y][x]=1;
e[y-1][0]=2;e[y-1][1]=2;e[y-1][2]=2;
e[y-1][3]=3;e[y-2][3]=2;
e[y][4]=2;
// After the first clear, the three left cells fall and the isolated right color remains separated.
assert.equal(resolve(e).length,1);
const f=empty();
f[y][0]=2;f[y][1]=2;f[y][2]=2;
f[y][3]=1;f[y-1][3]=1;f[y-2][3]=1;f[y-3][3]=1;f[y-4][3]=2;
const frames=[];
assert.deepEqual(resolve(f,frames),[{count:4,colors:1,points:40},{count:4,colors:1,points:320}]);
assert.equal(frames.length,6);
assert.deepEqual(frames.map(frame=>frame.chain),[1,1,1,2,2,2]);
assert.equal(frames[5].allClear,true);
assert.equal(frames[0].board[y][3],1);
assert.equal(frames[1].board[y-4][3],2);
assert.equal(frames[2].board[y][3],2);
assert.equal(frames[3].label,'2連鎖：消去前');
assert.deepEqual(frames[5].board,f);
assert.notEqual(frames[5].board,f);
assert.equal(f.flat().some(Boolean),false);
const g=empty();
for(let x=0;x<4;x++){g[y][x]=1;g[y-1][x]=2;}
assert.deepEqual(resolve(g),[{count:8,colors:2,points:240}]);
const h=empty();
h[y][0]=1;h[y-3][0]=3;settle(h);
assert.equal(h[y-1][0],3);
assert.equal(h[y-3][0],0);
const split=create(15);
split.board[y][2]=3;split.board[y-1][2]=4;
split.active={colors:[1,2],x:2,y:5,r:1};
assert.equal(place(split),true);
assert.equal(split.board[y-2][2],1);
assert.equal(split.board[y][3],2);
for(let seed=1;seed<=32;seed++){
  const a=create(seed),b=create(seed);
  for(let i=0;i<80&&!a.over;i++){
    for(const state of [a,b]){
      rotate(state,i%2?1:-1);
      for(let n=0;n<i%4;n++) move(state,i%3?1:-1,0);
      assert.equal(fits(state,landing(state)),true);
      place(state);
      assert.equal(groups(state.board).length,0);
      assert.equal(Number.isFinite(state.score),true);
    }
    assert.deepEqual(a,b);
  }
}
// Opening generation is deterministic, with at most three distinct colors in two pairs.
for (let seed=0;seed<2048;seed++) {
  const opening=create(seed);
  assert.ok(new Set([...opening.active.colors,...opening.queue[0]]).size<=3);
  assert.deepEqual(opening,create(seed));
}
// Side stacks can reach rows 13 and 14 without ending the game.
const high=create(21);
for (let row=2;row<=y;row++) {
  high.board[row][0]=1+(row%3);
}
high.active={colors:[4,3],x:0,y:1,r:0};
assert.equal(place(high),true);
assert.equal(high.over,false,'side stack must not end the game');
assert.equal(high.board[1][0],4);
assert.equal(high.board[0][0],3);
for (let row=2;row<=y;row++) {
  high.board[row][0]=0;
}
settle(high.board);
assert.equal(high.board[y][0],4);
assert.equal(high.board[0][0],3);
// Row 13 is excluded from matching until it falls into the visible field.
const reserve=empty();
for (let col=0;col<4;col++) {
  for (let row=2;row<=y;row++) {
    reserve[row][col]=2+(row+col)%3;
  }
  reserve[1][col]=1;
}
assert.equal(groups(reserve).length,0);
for (let col=0;col<4;col++) {
  reserve[y][col]=0;
}
settle(reserve);
assert.equal(groups(reserve).length,1);
assert.deepEqual(resolve(reserve),[{count:4,colors:1,points:40}]);
// Only a filled entry cell after all clears ends a normal session.
const loss=create(19);
for (let row=3;row<=y;row++) {
  loss.board[row][2]=1+(row%3);
}
loss.active={colors:[4,3],x:2,y:1,r:0};
assert.equal(place(loss),true);
assert.equal(loss.over,true);
assert.equal(loss.board[2][2],4);
// The entry cell may be temporarily occupied if the placement clears it.
const rescued=create(23);
for (let row=4;row<=y;row++) {
  rescued.board[row][2]=1+(row%3);
}
for (let col=3;col<6;col++) {
  for (let row=3;row<=y;row++) {
    rescued.board[row][col]=1+(row+col)%3;
  }
  rescued.board[2][col]=4;
}
rescued.active={colors:[3,4],x:2,y:1,r:0};
assert.equal(place(rescued),true);
assert.equal(rescued.over,false,'entry clear must precede loss check');
assert.equal(rescued.board[2][2],0);
// A one-column gap supports a deterministic reversal on two blocked rotations.
const gap=create(8);
gap.active={colors:[1,2],x:2,y:7,r:0};
gap.board[7][1]=3;
gap.board[7][3]=4;
assert.equal(rotate(gap,1),true);
assert.equal(gap.active.r,0);
assert.equal(rotate(gap,1),true);
assert.equal(gap.active.r,2);
assert.deepEqual(cells(gap.active),[[2,6,1],[2,7,2]]);
assert.equal(gap.active.blockedTurn,undefined);
// An unobstructed movement resets the first blocked rotation.
gap.active={colors:[1,2],x:2,y:7,r:0};
assert.equal(rotate(gap,-1),true);
assert.equal(move(gap,0,1),true);
assert.equal(gap.active.blockedTurn,undefined);
// A side collision shifts the pivot away from the obstacle without jumping upward.
const kick=create(9);
kick.active={colors:[1,2],x:2,y:7,r:0};
kick.board[7][3]=4;
assert.equal(rotate(kick,1),true);
assert.deepEqual(cells(kick.active),[[1,7,1],[2,7,2]]);
// A fixed top token must not force a false loss when the entry cell is free.
const floating=create(31);
floating.board[0][2]=4;
floating.active={colors:[1,2],x:0,y:4,r:0};
assert.equal(place(floating),true);
assert.equal(floating.over,false,'fixed top must not prevent spawning');
assert.equal(floating.board[0][2],4);
assert.equal(floating.active.y,2);
console.log('Color chain regression tests passed.');
